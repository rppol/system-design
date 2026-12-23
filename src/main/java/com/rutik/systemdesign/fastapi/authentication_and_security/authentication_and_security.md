# Authentication and Security

## 1. Concept Overview

Authentication and security in FastAPI covers the full stack of mechanisms for verifying identity and authorizing requests: OAuth2 password flow, JWT issuance and validation, password hashing, refresh token rotation, scope-based authorization, API key schemes, OIDC integration, CSRF protection, and token blacklisting.

FastAPI ships with first-class OpenAPI security scheme support. Declaring `OAuth2PasswordBearer` or `APIKeyHeader` in a `Depends()` chain does two things at once: it enforces the scheme at runtime and documents it in the auto-generated `/docs` UI with a padlock icon. Security is a dependency — not middleware bolted on the side.

Core capabilities covered in this module:

- `OAuth2PasswordBearer` and the token endpoint (`OAuth2PasswordRequestForm`)
- JWT internals: header, payload, signature; `HS256` vs `RS256`
- `PyJWT` for encode/decode and `PyJWKClient` for OIDC JWKS key discovery
- Password hashing: `pwdlib` + `argon2id` (OWASP primary), `bcrypt`, `scrypt`
- Refresh token rotation: short-lived access (15 min) + long-lived refresh (7 days)
- Scope-based authorization with `SecurityScopes`
- API key authentication: `APIKeyHeader`, `APIKeyQuery`
- OIDC and third-party OAuth2 (Google, GitHub): authorization code flow
- CSRF protection: SameSite cookies, double-submit cookie pattern
- Token blacklisting with Redis for explicit logout
- Passkeys (WebAuthn) for phishing-resistant login with `webauthn` (py_webauthn)
- Sender-constrained tokens: DPoP (RFC 9449) and mTLS-bound tokens (RFC 8705)
- Cross-links: `../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md`, `../configuration_and_settings_management/configuration_and_settings_management.md`

Python version: 3.13/3.14. FastAPI version: 0.140+. Pydantic version: v2.

---

## 2. Intuition

> Authentication is a bouncer checking your ID at the door; authorization is the VIP list determining which rooms you can enter once inside.

**Mental model.** Every HTTP request arrives as an anonymous byte stream. Authentication converts it to a principal — a typed Python object representing the caller. Authorization is a second gate: does this principal hold the required scope or role for this specific operation? FastAPI models both as a dependency DAG: `get_current_user` depends on `get_token`, which depends on `oauth2_scheme`; a protected route depends on `get_current_active_user`, which calls `get_current_user`. The chain executes before the handler body runs.

**Why it matters.** A misconfigured authentication layer is the most common entry point for breaches. Weak secrets, missing expiry checks, and predictable tokens are exploited within hours of exposure. Correct implementation requires choosing algorithms deliberately, storing secrets outside code, and handling token lifecycle explicitly.

**Key insight.** JWTs are stateless by design: once issued, you cannot "un-issue" them without a blocklist. That trade-off — stateless speed vs. revocation complexity — shapes every architectural decision in this module.

---

## 3. Core Principles

**1. Defense in depth.** No single mechanism is sufficient. Layer password hashing, short-lived tokens, refresh rotation, HTTPS enforcement, and rate limiting. Each layer limits the blast radius of a breach at any other layer.

**2. Separation of concerns.** Authentication (who are you?) and authorization (what can you do?) are distinct operations. Conflating them produces brittle code. `get_current_user` verifies the token; `require_scope("items:write")` checks permissions. Never merge the two.

**3. Credentials never in code.** Secrets rotate. Hard-coded strings do not. Load `SECRET_KEY`, database passwords, and OAuth2 client secrets from environment variables via `pydantic-settings`. Use `SecretStr` to prevent accidental logging.

**4. Fail closed.** On any validation error — expired token, wrong signature, missing claim — return HTTP 401. Never return a partially authenticated identity. The default FastAPI behavior of raising `HTTPException(status_code=401)` is correct; don't suppress these exceptions.

**5. Time is a security primitive.** JWT `exp` claims, refresh token TTLs, password-hash cost parameters, and OIDC `nonce` values are all time-bound. Build every timestamp with `datetime.now(tz=timezone.utc)` so it is timezone-aware, and verify `exp` on every decode.

---

## 4. Types / Architectures / Strategies

### 4.1 OAuth2 Password Flow

The simplest shape: the client (typically your own SPA) sends username + password directly to your token endpoint, and the server returns an access token and optionally a refresh token. RFC 9700 (BCP 240, the OAuth 2.0 Security Best Current Practice) states that the resource owner password credentials grant **MUST NOT be used**, because it exposes the resource owner's credentials to the client and rules out multi-factor and federated login. Treat FastAPI's `OAuth2PasswordBearer` / `OAuth2PasswordRequestForm` pair as a first-party login endpoint on a server that owns the user records — never as a grant you expose to a third-party client, and never against someone else's authorization server. For anything crossing a trust boundary, use the authorization code flow with PKCE (Section 4.2).

```mermaid
sequenceDiagram
    participant C as Client (SPA)
    participant S as Token Endpoint

    C->>S: POST /token<br/>username=alice&password=s3cr3t
    S-->>C: access_token, refresh_token<br/>token_type: bearer
```

*The client sends the raw username and password directly to the server's own token endpoint — acceptable only because it is a first-party client the same operator controls.*

### 4.2 Authorization Code Flow with PKCE (OIDC / Third-Party)

Used for Google/GitHub login, and the default choice for every new client including your own SPA. The user is redirected to the provider, authenticates there, and the provider redirects back with a `code`. Your server exchanges the code for tokens at the provider's token endpoint. Never exchange codes client-side. RFC 9700 requires authorization servers to support PKCE and to enforce `code_verifier` at the token endpoint, and requires exact string matching of redirect URIs (the one exception being the port of a `localhost` redirect for a native app).

<!-- clip stolen-code-is-useless -->

### 4.3 API Key Authentication

Static long-lived keys issued per client. Simpler than OAuth2, no token refresh needed. Appropriate for machine-to-machine (M2M) scenarios where the client is a trusted service. Keys should be hashed in storage (SHA-256 of the raw key) and rotatable.

### 4.4 JWT Bearer Tokens

Stateless tokens signed by the server. The payload carries claims (`sub`, `exp`, `iat`, `scopes`). Verification requires only the public key (RS256) or shared secret (HS256) — no database round-trip per request. Trade-off: no revocation without a blocklist.

The same security dependencies (`OAuth2PasswordBearer`, `HTTPBearer`, `APIKeyCookie`, and the rest) work on WebSocket routes since FastAPI 0.144.0. Browsers cannot send an `Authorization` header on a WebSocket upgrade, so see [WebSockets, SSE, and Streaming](../websockets_sse_and_streaming/websockets_sse_and_streaming.md) for the cookie and ticket options.

### 4.5 Session Cookies

Server-side sessions stored in Redis or a database. The cookie carries only a session ID. Full revocation is trivial (delete the session). Higher per-request overhead (one Redis lookup). Appropriate for server-rendered HTML apps.

### 4.6 Passkeys (WebAuthn)

A passkey replaces the password step, not the token. At registration the user's authenticator
(platform authenticator, phone, or security key) creates a key pair scoped to your RP ID (for
example `example.com`) and your server stores the credential ID, public key and signature
counter. At login the server sends a random challenge; the browser builds `clientDataJSON`
containing the challenge and **the origin it is actually on**, and the authenticator signs
`authenticatorData || SHA-256(clientDataJSON)`. The server checks the signature, the challenge,
the origin, the RP ID hash and the user-verification flag, then issues the same session or JWT
pair as any other login.

That is why passkeys resist phishing where TOTP codes and push approvals do not: the user never
types a secret, the browser writes the origin rather than the user, and a credential for
`example.com` is never offered to `examp1e.com`. A real-time phishing proxy cannot replay a
code it never sees. The FastAPI side is two endpoint pairs (registration options/verify, login
options/verify) around the `webauthn` library (py_webauthn, 3.0.1); see Section 6.11.

<!-- clip fake-site-gets-no-signature -->

### 4.7 Sender-Constrained Tokens (DPoP, mTLS)

A bearer token works for whoever holds it, so a token copied from a log, a proxy, a browser
extension or a compromised device is a full credential until it expires. A sender-constrained
token is bound to a key the client holds, and the resource server rejects it without proof of
that key.

- **DPoP** (RFC 9449, September 2023). The client generates a key pair (usually ES256), and every
  request carries a `DPoP` header: a short JWT with `typ: dpop+jwt`, the public key in the `jwk`
  header, and claims `jti`, `htm` (method), `htu` (URL without query), `iat` and `ath` (base64url
  SHA-256 of the access token). The authorization server puts the key's RFC 7638 thumbprint in
  the access token as `cnf.jkt`, and the API sends it as `Authorization: DPoP <token>`. Works at
  the application layer, so it fits browsers and mobile apps behind any proxy.
- **mTLS-bound tokens** (RFC 8705, February 2020). The token carries `cnf["x5t#S256"]`, the
  SHA-256 thumbprint of the client certificate used on the TLS connection. Fits service-to-service
  traffic that already has client certificates; the API must receive the verified certificate
  from whatever terminates TLS, usually as a header your ingress sets and strips from client input.

The FAPI 2.0 Security Profile requires one of the two for access tokens. Section 6.12 shows a DPoP
check as a FastAPI dependency.

---

## 5. Architecture Diagrams

### JWT Authentication Dependency Chain

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Request<br/>Authorization: Bearer token"]) --> B["oauth2_scheme<br/>extract token from header"]
    B --> C["get_current_user<br/>decode + validate claims<br/>fetch user from DB"]
    C --> D{"token valid?"}
    D -->|"no"| E(["401 Unauthorized"])
    D -->|"yes"| F{"user.is_active?"}
    F -->|"no"| G(["400 Inactive user"])
    F -->|"yes"| H["Route handler<br/>business logic"]

    class A io
    class B,C,D,F mathOp
    class E,G lossN
    class H train
```

*Each dependency runs before the handler body executes; a failed check short-circuits with 401 or 400 rather than letting a partially authenticated identity reach business logic — the fail-closed principle from Section 3.*

### Token Endpoint Flow

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["POST /auth/token<br/>username + password + scope"]) --> B["authenticate_user<br/>fetch by username<br/>verify_password ~250ms"]
    B --> C{"credentials valid?"}
    C -->|"fail"| D(["401 Unauthorized"])
    C -->|"ok"| E["create_access_token,<br/>create_refresh_token"]
    E --> F["store refresh hash<br/>in Redis, TTL 7 days"]
    F --> G(["TokenResponse<br/>access_token, expires_in: 900<br/>refresh_token in a cookie"])

    class A,G io
    class B,C mathOp
    class D lossN
    class E train
    class F base
```

*`verify_password` costs about 250 ms at bcrypt cost 12 — the dominant latency on this path — before the endpoint issues both tokens and persists only the refresh token's hash, never the raw value, in Redis.*

### Refresh Token Rotation

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth Service
    participant R as Redis

    C->>A: POST /auth/refresh (refresh_token)
    A->>A: Hash incoming token to SHA-256
    A->>R: Lookup by hash
    alt not found or expired
        R-->>A: miss
        A-->>C: 401 Log in again
    else already marked as used
        R-->>A: user_id, family_id, used
        A->>R: Revoke entire token family
        A-->>C: 401 Token reuse detected
    else first use
        R-->>A: user_id, family_id
        A->>R: Mark old entry as used (SET NX)
        A->>A: Issue new access_token (15 min)
        A->>A: Issue new refresh_token (7 days)
        A->>R: Store new refresh hash, same family
        A-->>C: New access_token + refresh_token
    end
```

*An unknown or expired hash only gets a 401, because it names no family. A hash that is already marked as used is treated as theft: the endpoint revokes the whole token family.*

### Refresh Token Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active : issued, hash stored in Redis (TTL 7d)
    Active --> Rotated : used once via POST /auth/refresh
    Active --> Expired : TTL elapses unused
    Rotated --> ReuseDetected : same raw token presented again
    Rotated --> [*] : old hash marked used, new token becomes Active
    Expired --> [*]
    ReuseDetected --> FamilyRevoked : theft assumed
    FamilyRevoked --> [*] : entire token family deleted

    classDef lossN fill:#e06c75,stroke:#c0392b,color:#fff
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a
    class ReuseDetected,FamilyRevoked lossN
    class Expired io
```

*Rotation is what makes reuse detectable: a legitimate refresh always retires the old token into a fresh `Active` one, so a second use of the same raw value can only mean the token already leaked (see Q5 and Q22).*

### Scope-Based Authorization

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["GET /admin/users"]) --> B["Depends<br/>require_scope: admin:read"]
    B --> C["SecurityScopes<br/>scopes: admin:read"]
    C --> D["get_current_user<br/>decode JWT"]
    D --> E{"all required scopes<br/>present in token?"}
    E -->|"missing"| F(["403 Forbidden<br/>WWW-Authenticate<br/>lists the scopes"])
    E -->|"present"| G(["Handler executes"])

    class A io
    class B,C,D,E mathOp
    class F lossN
    class G train
```

*A missing scope returns 403, not 401 — the token itself is valid, but the principal lacks permission for this operation (see Pitfall 6).*

---

## 6. How It Works — Detailed Mechanics

### 6.1 JWT Structure

A JWT is three base64url-encoded JSON objects joined by dots:

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9   <- header: {"alg": "HS256", "typ": "JWT"}
.
eyJzdWIiOiIxMjMiLCJleHAiOjE3MDAwMDAwMDAsImlhdCI6MTcwMDAwMDAwMCwic2NvcGVzIjpbIml0ZW1zOnJlYWQiXX0
                                          <- payload: {"sub": "123", "exp": ..., "iat": ..., "scopes": [...]}
.
SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c  <- signature: HMAC-SHA256(header.payload, secret)
```

The signature is verified on decode. If the payload or header is tampered with, the signature check fails and `jwt.decode()` raises `jwt.InvalidSignatureError`.

Standard claims:
- `sub` (subject): unique identifier, typically user ID or email
- `exp` (expiry): Unix timestamp; `jwt.decode()` raises if current time > exp
- `iat` (issued at): Unix timestamp of creation; use to detect replayed tokens
- `jti` (JWT ID): unique token ID; used for blacklisting individual tokens

### 6.2 HS256 vs RS256

`HS256` (HMAC-SHA256): symmetric — same secret signs and verifies. Simple to set up. Every service that needs to verify tokens must have the secret. Leaked secret compromises all tokens.

`RS256` (RSA-SHA256): asymmetric — private key signs, public key verifies. Services verify with the public key only; the private key stays on the auth server. Required for multi-service architectures and OIDC. Key rotation is possible without service downtime by publishing a JWKS endpoint.

### 6.3 PyJWT and JWKS

`PyJWT` (the `jwt` import name) is the library FastAPI's own security tutorial uses. It supports HS256, RS256 and ES256, and ships `PyJWKClient`, which fetches an OIDC provider's JWKS document, caches the keys, and selects the right one by the token's `kid` header — so no separate JWKS library is needed.

```python
import jwt
from datetime import datetime, timezone, timedelta

payload = {
    "sub": "user:123",
    "exp": datetime.now(tz=timezone.utc) + timedelta(minutes=15),
    "iat": datetime.now(tz=timezone.utc),
    "scopes": ["items:read"],
}
token = jwt.encode(payload, secret, algorithm="HS256")
decoded = jwt.decode(token, secret, algorithms=["HS256"])

# RS256 against a third-party OIDC provider: resolve the signing key by `kid`
# jwks_uri comes from the provider's /.well-known/openid-configuration document
jwks_client = jwt.PyJWKClient(
    "https://www.googleapis.com/oauth2/v3/certs", cache_keys=True
)
signing_key = jwks_client.get_signing_key_from_jwt(id_token)
claims = jwt.decode(
    id_token,
    signing_key.key,
    algorithms=["RS256"],
    audience=CLIENT_ID,
    issuer="https://accounts.google.com",
)
```

Since PyJWT 2.14.0 `PyJWKClient` refuses HTTP redirects when it fetches the JWKS (a redirect target is not a trusted key source) and limits how often an unknown `kid` can force a refetch, so a stream of tokens with random `kid` values can no longer turn your API into a load generator against the identity provider.

With a JWKS, take the algorithm from the key, not from the token header:
`algorithms=[signing_key.algorithm_name]`. `PyJWK.algorithm_name` comes from the key's `alg`
member (or its key type), so a token whose header claims a different algorithm than the key it
names fails, which closes the mixed-allowlist form of key confusion described in Pitfall 1.

Decoding raises `jwt.ExpiredSignatureError` on an expired token and `jwt.InvalidSignatureError` on a tampered one; both subclass `jwt.PyJWTError`, so catch that at the dependency boundary and translate to a single generic 401.

### 6.4 Password Hashing

`argon2id` is the default choice. It is memory-hard as well as CPU-bound, so a GPU or ASIC cannot amortise an attack across thousands of parallel guesses the way it can against a purely CPU-bound hash. OWASP's Password Storage Cheat Sheet gives a floor of 19 MiB of memory, 2 iterations and 1 degree of parallelism; `argon2-cffi`'s own defaults are RFC 9106's second recommended profile, `m=65536` (64 MiB), `t=3`, `p=4`, comfortably above that floor.

`bcrypt` remains acceptable, particularly for an existing store you are migrating. OWASP's floor is a work factor of 10, tuned upward to whatever verification latency the server can absorb. Its one sharp edge is a **72-byte input limit**: Python's `bcrypt` since 5.0 raises `ValueError: password cannot be longer than 72 bytes` rather than truncating, which is safer but turns a long passphrase into a 500 on your signup route. Validate and reject above 72 bytes at the schema layer so the error surfaces as a 422, and never "fix" it by pre-hashing naively — OWASP warns that raw pre-hashing reintroduces null-byte and password-shucking risks.

`scrypt` is built into Python's stdlib (`hashlib.scrypt`) and is the accepted substitute where argon2id is unavailable; OWASP's minimum is `N=2^17` (128 MiB), `r=8`, `p=1`.

`pwdlib` is the maintained hashing front end FastAPI's own security tutorial uses. `PasswordHash.recommended()` returns an argon2id hasher with `argon2-cffi`'s defaults.

```python
from pwdlib import PasswordHash

# Create once at module level — construction is not free
password_hash = PasswordHash.recommended()      # argon2id

def hash_password(plain: str) -> str:
    return password_hash.hash(plain)

def verify_password(plain: str, hashed: str) -> bool:
    return password_hash.verify(plain, hashed)
    # Digest comparison is constant-time inside argon2-cffi — no timing oracle
```

Tune the parameters so one verification costs roughly 200–300 ms of CPU on your production hardware, then hold that budget as the machine gets faster. Argon2's knobs are linear — doubling `m` or `t` roughly doubles the work — which makes them easy to dial to a latency target. bcrypt's knob is not:

**In plain terms.** "The bcrypt cost factor is an exponent, not a dial — each `+1` doubles the work
for everyone, the attacker and your own login endpoint alike." That symmetry is the whole design: you
cannot slow an attacker down without paying the identical tax on every legitimate login.

| Symbol | What it is |
|--------|------------|
| cost | The bcrypt work factor, `12`. Stored inside the hash string, so it travels with it |
| `2^cost` | Key-setup rounds bcrypt performs — `2^12 = 4096` |
| cost `+1` | Exactly 2x the time. `+2` is 4x. The scale is logarithmic in the number you type |
| hash time | Wall-clock per verify, ~250 ms at cost 12 on a modern server CPU |
| `1 / hash_time` | Logins per second one CPU core can complete — the ceiling this imposes |

**Walk one example.** Read the cost ladder off the exponent, anchored to the module's ~250 ms:

```
                 2^cost    relative work    hash time (from 250 ms at cost 12)
  cost 10         1024          1x                 62.5 ms
  cost 11         2048          2x                125   ms
  cost 12         4096          4x                250   ms      <- the recommendation
  cost 13         8192          8x                500   ms
  cost 14        16384         16x               1000   ms      <- users notice this
```

**The throughput ceiling nobody budgets for.** bcrypt is deliberately CPU-bound and cannot be
`await`ed away — it burns a core for the full 250 ms:

```
  one core at 250 ms/hash   ->   1 / 0.250   =   4 logins/second
   4 workers                ->   4 x 4       =  16 logins/second   =    960 logins/minute
   8 workers                ->   8 x 4       =  32 logins/second   =  1,920 logins/minute
  16 workers                ->  16 x 4       =  64 logins/second   =  3,840 logins/minute
```

Two consequences follow directly. First, `/auth/token` is a denial-of-service amplifier: 16 bogus
login attempts per second saturate a 4-worker deployment with garbage passwords, which is the real
reason Best Practice 13 rate-limits that one endpoint rather than trusting bcrypt to absorb it.
Second, moving from cost 12 to cost 14 does not cost "a bit more latency" — it cuts your login
throughput by 4x, from 16 logins/second to 4. Raise the cost factor and re-check the worker count
in the same change.

### 6.5 Broken Secret Storage → Fix

```python
# BROKEN: storing JWT secret in code
SECRET_KEY = "secret"  # In source code — rotatable? No. Guessable? Yes.
ALGORITHM = "HS256"

def create_token(user_id: int) -> str:
    return jwt.encode({"sub": str(user_id)}, SECRET_KEY, algorithm=ALGORITHM)


# FIX: load from settings, use a cryptographically random secret
# Generate a proper secret once:  python -c "import secrets; print(secrets.token_hex(32))"
# Store in environment variable: JWT_SECRET_KEY=<64-char hex>

import uuid
from datetime import datetime, timezone, timedelta
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import SecretStr
import jwt

class Settings(BaseSettings):
    jwt_secret_key: SecretStr      # loaded from JWT_SECRET_KEY env var
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15

    model_config = SettingsConfigDict(env_file=".env")

def create_access_token(
    subject: str, settings: Settings, scopes: list[str] | None = None
) -> str:
    now = datetime.now(tz=timezone.utc)
    expire = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": subject,
        "exp": expire,
        "iat": now,
        "jti": str(uuid.uuid4()),        # logout blocks this ID (Section 6.9)
        "scopes": scopes or [],          # checked in Section 6.7
    }
    return jwt.encode(
        payload,
        settings.jwt_secret_key.get_secret_value(),  # SecretStr prevents logging
        algorithm=settings.jwt_algorithm,
    )
```

**Read it like this.** "`exp = iat + lifetime` is not a config value, it is your worst-case breach
window — the maximum time a stolen token keeps working after you have already noticed." Every
argument about 15 minutes versus 7 days is really an argument about that one number.

| Symbol | What it is |
|--------|------------|
| `iat` | Issued-at, a Unix timestamp. Where the window opens |
| `exp` | Expiry, a Unix timestamp. Where the window closes and `jwt.decode()` starts raising |
| `exp - iat` | Token lifetime in seconds — and the exposure window for a stolen copy |
| `leeway` | Clock-skew tolerance the verifier allows, widening the effective window on both ends |
| refresh TTL | The refresh token's own lifetime, `7 days`. Each rotation starts a new 7 days, so the limit on the whole session is the separate family TTL of Section 6.8 |

**Walk one example.** The module's `15 min` access + `7 day` refresh pair, in seconds:

```
  access  : 15 min x 60           =       900 s
  refresh :  7 x 24 x 3600        =   604,800 s

  ratio   : 604,800 / 900         =       672x
```

That `672x` is the number to say out loud. It is why the two tokens get different storage rules and
different transport rules — an attacker who steals the access token owns 900 seconds; one who steals
the refresh token owns 672 times that or more, unless rotation catches the reuse first.

```
  stolen access token  : usable for at most 900 s, then dead. No action required.
  stolen refresh token : usable for up to 604,800 s -- unless rotation detects the
                         second use and revokes the family (Section 6.8)

  With one-time use, one refresh token mints one access token. A client that refreshes
  every 900 s rotates 672 times in 7 days (604,800 / 900), and after a theft the next
  rotation by the other side is the one that shows the reuse.
```

**Why clock skew has to be small.** Verifiers commonly allow ~30 s of `leeway` so a server whose
clock drifts does not reject valid tokens. Against a 900-second lifetime that is `30 / 900 = 3.3%`
of extra window — negligible. Against a 60-second token it would be 50%, which is why very short
expiries stop being meaningful once skew tolerance is a large fraction of the lifetime. Run NTP and
keep `leeway` under a few percent of `exp - iat`.

### 6.6 Full OAuth2 Password Flow Implementation

```python
from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from functools import lru_cache
import jwt

router = APIRouter(prefix="/auth", tags=["auth"])

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/token")

@lru_cache
def get_settings() -> Settings:
    return Settings()

# Token endpoint
@router.post("/token")
async def login(
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    user = await authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    granted = [s for s in form_data.scopes if s in user.scopes]   # never more than the user has
    access_token = create_access_token(str(user.id), settings, granted)
    refresh_token = await create_and_store_refresh_token(user.id, granted, redis_client)
    response.set_cookie(                      # not in the body: scripts cannot read it (Pitfall 3)
        "refresh_token", refresh_token, httponly=True, secure=True, samesite="strict",
        path="/auth", max_age=7 * 24 * 3600,
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
    }

# Auth dependency
async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key.get_secret_value(),
            algorithms=[settings.jwt_algorithm],
        )
        subject: str | None = payload.get("sub")
        if subject is None:
            raise credentials_exception
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError:
        raise credentials_exception

    user = await get_user_by_id(db, int(subject))
    if user is None:
        raise credentials_exception
    return user

async def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user
```

### 6.7 Scope-Based Authorization

```python
from fastapi.security import SecurityScopes

async def get_current_user(
    security_scopes: SecurityScopes,
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    if security_scopes.scopes:
        authenticate_value = f'Bearer scope="{security_scopes.scope_str}"'
    else:
        authenticate_value = "Bearer"

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": authenticate_value},
    )
    try:
        payload = jwt.decode(token, settings.jwt_secret_key.get_secret_value(),
                             algorithms=[settings.jwt_algorithm])
        subject: str | None = payload.get("sub")
        token_scopes: list[str] = payload.get("scopes", [])
        if subject is None:
            raise credentials_exception
    except jwt.PyJWTError:
        raise credentials_exception

    # Verify all required scopes are present
    for scope in security_scopes.scopes:
        if scope not in token_scopes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Not enough permissions. Required: {security_scopes.scope_str}",
                headers={"WWW-Authenticate": authenticate_value},
            )
    user = await get_user_by_id(db, int(subject))
    if user is None or not user.is_active:
        raise credentials_exception
    return user

# Usage: protect a route with specific scopes
from fastapi import Security

@router.get("/admin/users")
async def list_users(
    current_user: User = Security(get_current_user, scopes=["admin:read"]),
) -> list[UserOut]:
    ...
```

### 6.8 Refresh Token Rotation with Redis

```python
import hashlib
import json
import secrets
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 3600   # 7 days, new for each token
FAMILY_TTL_SECONDS = 30 * 24 * 3600         # 30 days from login, never extended

def sha256_hex(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()

async def create_and_store_refresh_token(
    user_id: int, scopes: list[str], redis: Redis, family: str | None = None
) -> str:
    if family is None:                              # login starts a new family
        family = secrets.token_urlsafe(16)
        await redis.setex(f"family:{family}", FAMILY_TTL_SECONDS, str(user_id))
    raw_token = secrets.token_urlsafe(32)           # 256 bits of entropy
    record = json.dumps({"user_id": user_id, "scopes": scopes, "family": family})
    await redis.setex(f"refresh:{sha256_hex(raw_token)}", REFRESH_TOKEN_TTL_SECONDS, record)
    return raw_token                                 # return raw; store only hash

async def revoke_family(raw: str, redis: Redis) -> None:
    record = await redis.get(f"refresh:{sha256_hex(raw)}")
    if record is not None:
        await redis.delete(f"family:{json.loads(record)['family']}")

async def rotate_refresh_token(
    incoming_raw: str, redis: Redis, db: AsyncSession, settings: Settings
) -> tuple[str, str]:  # (new_access, new_refresh)
    invalid = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or reused refresh token",
    )
    token_hash = sha256_hex(incoming_raw)
    raw_record: bytes | None = await redis.get(f"refresh:{token_hash}")
    if raw_record is None:                           # unknown or expired: no family to revoke
        raise invalid
    record = json.loads(raw_record)

    # One atomic command marks the token as used, so of two requests only one gets True.
    first_use = await redis.set(
        f"used:{token_hash}", 1, nx=True, ex=REFRESH_TOKEN_TTL_SECONDS
    )
    if not first_use:                                # reuse: end the whole session
        await redis.delete(f"family:{record['family']}")
        raise invalid
    if not await redis.exists(f"family:{record['family']}"):   # revoked, or 30 days are over
        raise invalid

    # Rights can change after the login, so read the user again at each refresh.
    user = await get_user_by_id(db, record["user_id"])
    if user is None or not user.is_active:
        raise invalid
    scopes = [s for s in record["scopes"] if s in user.scopes]

    new_access = create_access_token(str(user.id), settings, scopes)
    new_refresh = await create_and_store_refresh_token(user.id, scopes, redis, record["family"])
    return new_access, new_refresh      # the route sets new_refresh in the same cookie as login
```

A disabled user, or a scope that an admin took away, therefore stops working at the next refresh, after
15 minutes at most. Without the second read, the rights of the login day would live on for 30 days.

The used token stays in Redis until its own 7 days end. If it were deleted, a second use would look
like an unknown token, and nothing would name the family to revoke. The price is that a client that
sends the same token twice, from two tabs or after a lost answer, also ends its session, so let one tab
do the refresh.

**What this actually says.** "A token's strength is `log2(alphabet^length)` bits, and 256 of them
means guessing is not an attack you need to defend against — theft is." The `32` in
`secrets.token_urlsafe(32)` is bytes of raw entropy, not output characters, which is the detail that
trips people up.

| Symbol | What it is |
|--------|------------|
| `32` | Bytes requested from the OS CSPRNG — the entropy source, before encoding |
| `alphabet^length` | Size of the space a guesser must search |
| `log2(...)` | That size expressed in bits, so it fits on a page: `32 x 8 = 256` bits |
| `G` | Attacker guess rate, in attempts per second the API will actually accept |
| `2^(bits-1) / G` | Expected wall-clock time to one successful guess |

**Walk one example.** Where the 256 bits comes from, and what it buys:

```
  raw entropy   : 32 bytes x 8            = 256 bits
  encoded form  : base64url, 6 bits/char  = ceil(256 / 6) = 43 characters
                  ^ the STRING is 43 chars; the ENTROPY is 256 bits. Not the same number.

  search space  : 2^256
  guesses to hit: 2^255
  at G = 10^9 guesses/second (a billion -- no API serves this):
                  2^255 / 1e9  ->  ~1.8e60 years

  stored form   : sha256(raw).hexdigest() = 64 hex chars = 256 bits, one-way
```

**Why the hash, if guessing is already impossible.** The entropy defends against an attacker
*outside* the system; the SHA-256 defends against one *inside* it. A leaked Redis snapshot, a
replica dump, or a debug log of the token store hands over raw tokens if you stored them raw —
storing `sha256(raw)` means the dump is inert, because the lookup path hashes the incoming token and
compares. Note that a plain SHA-256 is correct here and would be wrong for passwords: 256 bits of
CSPRNG output has no dictionary to attack, so the slow-hash reasoning of Section 6.4 does not apply.

### 6.9 Token Blacklisting for Logout

```python
from typing import Annotated
from fastapi import Cookie

@router.post("/logout")                              # below /auth, so the login cookie is sent
async def logout(
    response: Response,
    refresh_token: Annotated[str | None, Cookie()] = None,
    token: str = Depends(oauth2_scheme),
    redis: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
) -> dict:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key.get_secret_value(),
            algorithms=[settings.jwt_algorithm],
        )
        jti: str | None = payload.get("jti")
        exp: int | None = payload.get("exp")
        if jti and exp:
            ttl = exp - int(datetime.now(tz=timezone.utc).timestamp())
            if ttl > 0:
                # Store JTI until natural expiry so it cannot be reused
                await redis.setex(f"blacklist:{jti}", ttl, "1")
    except jwt.PyJWTError:
        pass  # already invalid, nothing to blacklist
    if refresh_token:
        await revoke_family(refresh_token, redis)    # no new access tokens (Section 6.8)
    response.delete_cookie("refresh_token", path="/auth")
    return {"detail": "Successfully logged out"}

# Add blacklist check inside get_current_user:
jti = payload.get("jti")
if jti and await redis.exists(f"blacklist:{jti}"):
    raise credentials_exception
```

### 6.10 API Key Authentication

```python
from fastapi.security import APIKeyHeader

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)

async def get_api_key(
    api_key: str | None = Depends(api_key_header),
    db: AsyncSession = Depends(get_db),
) -> APIClient:
    if api_key is None:
        raise HTTPException(status_code=403, detail="API key required")

    # Store SHA-256 of keys in DB, never the raw key
    key_hash = hashlib.sha256(api_key.encode()).hexdigest()
    client = await get_client_by_key_hash(db, key_hash)
    if client is None or not client.is_active:
        raise HTTPException(status_code=403, detail="Invalid or revoked API key")
    return client
```

### 6.11 Passkey Login Endpoints with `webauthn`

The challenge is the replay defense, so it must be random, stored server-side, bound to the
browser that asked for it, and usable once. Redis `GETDEL` (Redis 6.2+) gives the single use:

```python
import secrets
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from webauthn import (
    generate_authentication_options,
    options_to_json,
    verify_authentication_response,
)
from webauthn.helpers.structs import UserVerificationRequirement

RP_ID = "example.com"
ORIGIN = "https://example.com"
router = APIRouter(prefix="/passkeys")


@router.post("/login/options")
async def login_options(redis: Redis = Depends(get_redis)) -> Response:
    opts = generate_authentication_options(
        rp_id=RP_ID, user_verification=UserVerificationRequirement.REQUIRED
    )
    challenge_id = secrets.token_urlsafe(16)
    await redis.set(f"webauthn:chal:{challenge_id}", opts.challenge, ex=300)
    resp = Response(options_to_json(opts), media_type="application/json")
    resp.set_cookie("chal_id", challenge_id, httponly=True, secure=True,
                    samesite="strict", max_age=300)
    return resp


@router.post("/login/verify")
async def login_verify(
    credential: dict,
    chal_id: Annotated[str, Cookie()],
    redis: Redis = Depends(get_redis),
    db: AsyncSession = Depends(get_db),
) -> TokenPair:
    challenge = await redis.getdel(f"webauthn:chal:{chal_id}")      # single use
    stored = await get_passkey(db, credential["id"])                 # by credential ID
    if challenge is None or stored is None:
        raise HTTPException(status_code=401, detail="Login failed")
    verified = verify_authentication_response(
        credential=credential,
        expected_challenge=challenge,
        expected_rp_id=RP_ID,
        expected_origin=ORIGIN,
        credential_public_key=stored.public_key,
        credential_current_sign_count=stored.sign_count,
        require_user_verification=True,      # library default is False
    )
    stored.sign_count = verified.new_sign_count
    await db.commit()
    return issue_token_pair(stored.user_id)   # the same access + refresh pair as Section 6.6
```

Three details carry the security. `require_user_verification` defaults to `False` in
`verify_authentication_response`, which accepts a touch without PIN or biometric; for a
passwordless login that makes the passkey a single possession factor, so set it to `True`.
`expected_origin` is compared exactly, so list every real origin (web and any
`android:apk-key-hash:` origin for an Android app) and nothing else. The sign counter is checked
only when it is non-zero: synced passkeys usually report 0 every time, and the library accepts
that, while a hardware key whose counter goes backwards raises, which flags a cloned key.

### 6.12 DPoP Check as a FastAPI Dependency

The resource-server half of RFC 9449, using PyJWT and Redis for `jti` replay protection (tested
on PyJWT 2.15.1: a valid proof returns 200; a replayed proof, a stolen token with the attacker's
own key, and the same token sent as `Bearer` each return 401):

```python
import base64, hashlib, json, time
from typing import Annotated

import jwt
from fastapi import Depends, Header, HTTPException, Request

DPOP_ALGS = {"ES256", "EdDSA", "PS256"}
THUMBPRINT_MEMBERS = {"EC": ("crv", "kty", "x", "y"), "RSA": ("e", "kty", "n"),
                      "OKP": ("crv", "kty", "x")}
PRIVATE_MEMBERS = {"d", "p", "q", "dp", "dq", "qi"}


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def jwk_thumbprint(jwk: dict) -> str:                    # RFC 7638
    members = {k: jwk[k] for k in THUMBPRINT_MEMBERS[jwk["kty"]]}
    canonical = json.dumps(members, separators=(",", ":"), sort_keys=True)
    return b64url(hashlib.sha256(canonical.encode()).digest())


def reject(error: str) -> HTTPException:
    return HTTPException(401, detail=error,
                         headers={"WWW-Authenticate": f'DPoP error="{error}"'})


async def dpop_claims(
    request: Request,
    authorization: Annotated[str, Header()],
    dpop: Annotated[str, Header()],
    redis: Redis = Depends(get_redis),
) -> dict:
    scheme, _, access_token = authorization.partition(" ")
    if scheme != "DPoP":
        raise reject("invalid_token")                    # a bound token sent as Bearer
    header = jwt.get_unverified_header(dpop)
    jwk = header.get("jwk", {})
    if (header.get("typ") != "dpop+jwt" or header.get("alg") not in DPOP_ALGS
            or not jwk or PRIVATE_MEMBERS & jwk.keys()):
        raise reject("invalid_dpop_proof")
    try:
        proof = jwt.decode(dpop, jwt.PyJWK(jwk).key, algorithms=[header["alg"]],
                           options={"require": ["jti", "htm", "htu", "iat"]})
    except jwt.PyJWTError:
        raise reject("invalid_dpop_proof")
    htu = str(request.url.replace(query="", fragment=""))
    ath = b64url(hashlib.sha256(access_token.encode("ascii")).digest())
    if (proof["htm"] != request.method or proof["htu"] != htu
            or abs(time.time() - proof["iat"]) > 60 or proof.get("ath") != ath):
        raise reject("invalid_dpop_proof")
    if not await redis.set(f"dpop:jti:{proof['jti']}", 1, nx=True, ex=120):
        raise reject("invalid_dpop_proof")               # replayed proof
    claims = verify_access_token(access_token)           # normal RS256/ES256 verification
    if claims.get("cnf", {}).get("jkt") != jwk_thumbprint(jwk):
        raise reject("invalid_token")                    # token bound to another key
    return claims
```

`htu` must equal the URL the client called, so behind a proxy run Uvicorn with
`--proxy-headers` and the right `--forwarded-allow-ips` (and `root_path` for a path prefix), or
every proof fails on scheme or host. The `jti` store needs a TTL a little longer than the `iat`
window (120 s against 60 s here) and must be shared by all replicas, which is why it is Redis and
not process memory. To make clients use fresh server-chosen values instead of their own clock,
answer with `WWW-Authenticate: DPoP error="use_dpop_nonce"` and a `DPoP-Nonce` header, and then
require the `nonce` claim.

---

## 7. Real-World Examples

**GitHub REST API.** Uses static API keys (`ghp_...` personal access tokens) for M2M and CLI tooling. Fine-grained tokens (2022) added per-repo scopes. Key storage: SHA-256 hash in the database, never the raw bytes. Each token has a fixed prefix (`ghp_`) and ends in a 6-character checksum, so secret scanning can find a leaked token and rule out random strings without a database lookup.

**Stripe.** Live/test mode secret keys (`sk_live_...` / `sk_test_...`). Keys are not JWT — they are opaque random strings. Scoped to resources via restricted keys. Stripe's backend validates against a hash in their store. Rotation is handled by creating a new key before revoking the old one to avoid downtime.

**Google OAuth2 / OIDC.** Authorization code flow with PKCE. Returns an ID token (JWT, RS256) signed with Google's rotating public key published at `https://accounts.google.com/.well-known/openid-configuration`. Short-lived access tokens (1 hour) + long-lived refresh tokens. Your FastAPI app fetches the JWKS URL, caches public keys with a TTL, and verifies the ID token locally — no round-trip to Google per request.

**Auth0 / Okta.** Managed OIDC providers that issue RS256 JWTs. FastAPI apps configure `ALGORITHMS = ["RS256"]` and point PyJWT or python-jose at the JWKS endpoint. The provider handles user storage, MFA, session management. Common pattern in SaaS startups to avoid building auth from scratch.

**Discord Bot API.** Bot tokens are static, per-bot credentials. Rate-limited by IP and token. Scoped via OAuth2 bot permissions bitmask, not scopes strings. Rotatable via the developer portal. Demonstrates that OAuth2 "scopes" and permission models vary significantly across providers.

---

## 8. Tradeoffs

| Dimension | JWT (Stateless) | Session Cookie (Stateful) |
|---|---|---|
| Revocation | Requires blocklist (Redis) | Instant (delete session) |
| Scalability | No shared state between nodes | Requires sticky sessions or shared store |
| Token size | ~200-600 bytes in header | ~32 bytes (session ID) |
| DB lookup per request | Zero (stateless verify) | One (session store lookup) |
| Logout complexity | Must track JTI until exp | Delete session row |
| Best for | APIs, SPAs, microservices | Server-rendered HTML, strict logout |

| Algorithm | HS256 | RS256 |
|---|---|---|
| Key type | Shared secret (symmetric) | Public/private key pair (asymmetric) |
| Verification | Any service with the secret | Any service with the public key |
| Key distribution | Secret must stay secret everywhere | Public key distributable freely |
| Rotation | New secret invalidates all tokens | Key rotation without downtime (JWKS) |
| Use case | Single service, internal | Multi-service, OIDC, external consumers |

| Password Algorithm | Work factor | Memory-hard | Recommended cost |
|---|---|---|---|
| bcrypt | CPU-bound | No | 12 (~250 ms) |
| argon2id | CPU + memory | Yes | m=65536, t=3, p=4 |
| scrypt | CPU + memory | Yes | N=2^17, r=8, p=1 |
| PBKDF2-SHA256 | CPU-bound | No | 600,000 iterations (OWASP Password Storage Cheat Sheet) |

---

## 9. When to Use / When NOT to Use

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q1{"who is the client?"} -->|"human user"| Q2{"third-party login<br/>needed?"}
    Q1 -->|"service or script"| R5(["API Keys<br/>M2M"])

    Q2 -->|"yes"| R1(["Authorization Code Flow<br/>+ PKCE"])
    Q2 -->|"no"| Q3{"server-rendered<br/>HTML app?"}

    Q3 -->|"yes"| R2(["Session Cookies"])
    Q3 -->|"no"| Q4{"need horizontal scaling,<br/>no shared session state?"}

    Q4 -->|"yes"| R3(["JWT Access Tokens"])
    Q4 -->|"no"| R4(["OAuth2 Password Flow<br/>first-party only"])

    class Q1,Q2,Q3,Q4 mathOp
    class R1 frozen
    class R2 base
    class R3 train
    class R4 io
    class R5 req
```

*This traversal distills the Use / Do-not-use guidance below into one path: third-party login always routes to authorization-code-plus-PKCE, server-rendered apps keep session cookies, and the deciding factor between JWT and the password flow is whether the deployment needs to scale horizontally without shared state.*

**Use OAuth2 password flow when:**
- It is only the login endpoint of your own app: you own the form, the server and the user records (Section 4.1)
- You need no third-party login, no federated login and no separate authorization server

**Do NOT use OAuth2 password flow when:**
- Any other party is involved: a third-party client, or an authorization server that is not yours. RFC 9700 forbids the grant there, so use the authorization code flow with PKCE
- You start a new SPA or mobile app and can use an authorization server: the code flow with PKCE is the default choice (Section 4.2)

**Use JWT access tokens when:**
- Building stateless microservices where shared session state is undesirable
- The API is consumed by third parties who need to verify tokens independently
- Horizontal scaling across many nodes without sticky sessions

**Do NOT use JWT when:**
- You need instant revocation without a Redis blocklist (prefer sessions)
- The token payload carries sensitive PII (JWTs are encoded, not encrypted — use JWE)
- Token size is a concern in header-limited environments

**Use API keys when:**
- The consumer is a server-to-server integration (M2M), not a human user
- Long-lived credentials are acceptable and rotation can be managed by the operator
- Simplicity outweighs fine-grained token claims

**Do NOT use API keys when:**
- End users are authenticating interactively — use OAuth2
- Fine-grained per-request authorization is needed — JWT scopes are more expressive

---

## 10. Common Pitfalls

### Pitfall 1: Algorithm confusion: accepting "none" or mixing HS and RS

```python
# BROKEN: no algorithm allowlist — the shape that lets an attacker send alg: "none"
decoded = jwt.decode(token, secret)

# FIX: always pass explicit algorithms list
decoded = jwt.decode(
    token,
    settings.jwt_secret_key.get_secret_value(),
    algorithms=["HS256"],              # whitelist only — "none" rejected
    options={"require": ["exp", "iat", "sub"]},  # enforce required claims
)
```

The `alg: none` attack: an attacker strips the signature and sets `"alg": "none"` in the header. A library that does not enforce an algorithm allowlist will accept the unsigned token. PyJWT 2.x refuses to guess — the broken call above raises `jwt.exceptions.DecodeError: It is required that you pass in a value for the "algorithms" argument when calling decode()`, and once you pass `algorithms=["HS256"]`, an `alg: none` token raises `InvalidAlgorithmError`. Pass the allowlist explicitly on every decode; other JWT libraries are less strict.

The second form is HS/RS key confusion:

```python
# BROKEN: one decode call accepts both families, keyed with the RSA public key
claims = jwt.decode(token, PUBLIC_KEY_PEM, algorithms=["RS256", "HS256"])
# The public key is public. An attacker signs a token with HMAC-SHA256 using the
# PEM bytes as the HMAC secret, sets "alg": "HS256", and it verifies.

# FIX: one algorithm family per key; the allowlist matches the key type
claims = jwt.decode(token, PUBLIC_KEY_PEM, algorithms=["RS256"])
```

<!-- clip public-key-signs-the-forged-token -->

PyJWT refuses PEM and SSH public keys as HMAC secrets, and 2.13.0 and 2.14.0 (2026-09-11) closed bypasses where the public key arrived as a JWK, a JWKS, DER, an encoded string, or a BOM-prefixed PEM (GHSA-xgmm-8j9v-c9wx, GHSA-r6x4-923q-g947 and others). Do not rely on that guard: the bug is the mixed allowlist, and the library check is the second line. Pin `PyJWT>=2.14`.

### Pitfall 2: Timing oracle in password comparison

```python
# BROKEN: direct string comparison leaks timing information
def verify_password_broken(plain: str, hashed: str) -> bool:
    import hashlib
    return hashlib.sha256(plain.encode()).hexdigest() == hashed
    # SHA-256 is fast (< 1 ms), vulnerable to brute force AND timing attacks

# FIX: use a slow, salted KDF via pwdlib (Section 6.4)
from pwdlib import PasswordHash

password_hash = PasswordHash.recommended()      # argon2id

def verify_password(plain: str, hashed: str) -> bool:
    return password_hash.verify(plain, hashed)
    # argon2/bcrypt digest comparison is constant-time by design
```

### Pitfall 3: Refresh token stored in localStorage

Refresh tokens stored in `localStorage` are accessible to any JavaScript on the page, including injected XSS payloads. A single XSS vulnerability allows an attacker to steal the refresh token and maintain persistent access.

Fix: store refresh tokens in `HttpOnly; Secure; SameSite=Strict` cookies. The browser sends them automatically, but JavaScript cannot read them. The trade-off is CSRF exposure — mitigate with the double-submit cookie pattern or CSRF tokens on mutation endpoints.

<!-- clip foreign-page-uses-your-cookie -->

### Pitfall 4: Missing `exp` claim validation

```python
# BROKEN: decoding without exp check (only relevant for some JWT libs pre-2020)
payload = jwt.decode(token, secret, algorithms=["HS256"],
                     options={"verify_exp": False})  # Never do this in production

# FIX: let the library enforce exp (default behavior in PyJWT 2.x)
payload = jwt.decode(token, secret, algorithms=["HS256"])
# jwt.ExpiredSignatureError raised automatically if exp is in the past
```

### Pitfall 5: Logging tokens or secrets

```python
# BROKEN: logging the Authorization header unredacted
import logging
logger = logging.getLogger(__name__)

@app.middleware("http")
async def log_requests(request: Request, call_next):
    logger.info(f"Headers: {dict(request.headers)}")  # logs Authorization: Bearer <token>
    return await call_next(request)

# FIX: redact security headers before logging
SENSITIVE_HEADERS = {"authorization", "cookie", "x-api-key"}

@app.middleware("http")
async def log_requests(request: Request, call_next):
    safe_headers = {
        k: "***REDACTED***" if k.lower() in SENSITIVE_HEADERS else v
        for k, v in request.headers.items()
    }
    logger.info(f"Headers: {safe_headers}")
    return await call_next(request)
```

### Pitfall 6: Insufficient scope validation raises 401 instead of 403

Returning 401 (Unauthenticated) when the user is authenticated but lacks permission is semantically incorrect and confuses clients. Authentication failed → 401. Authenticated but not authorized → 403. FastAPI's `HTTPException` with `status_code=403` is the correct response when `SecurityScopes` check fails. See Section 6.7 for the correct implementation.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|---|---|---|
| `PyJWT` (jwt 2.x) | JWT encode/decode + JWKS | What FastAPI's own security tutorial uses; ships `PyJWKClient`, so OIDC needs no extra library. Pin `>=2.14` for the HMAC key-confusion and JWKS redirect fixes; 2.15.1 released 2026-09-28 |
| `python-jose` | JWT + JWK + JWE | Reach for it only when you need JWE (encrypted tokens); PyJWT covers signing and JWKS |
| `pwdlib[argon2,bcrypt]` | Password hashing | The maintained front end FastAPI's tutorial uses; `PasswordHash.recommended()` is argon2id, `verify_and_update()` rehashes legacy hashes |
| `argon2-cffi` | argon2 hashing | Lower-level argon2id binding; defaults `m=65536, t=3, p=4`; used by pwdlib under the hood |
| `cryptography` | RSA/EC key ops | Needed for RS256 key generation and JWKS endpoint |
| `fastapi.security` | OAuth2/APIKey schemes | Built-in — `OAuth2PasswordBearer`, `APIKeyHeader`, `HTTPBearer` |
| `redis.asyncio` | Refresh token store, blocklist | Sub-millisecond TTL operations; the async client ships inside `redis-py` itself (no separate `aioredis`) |
| `authlib` | OAuth2 client / OIDC | Full OAuth2/OIDC client for third-party login flows |
| `webauthn` (py_webauthn) | Passkey registration and login | 3.0.1 (2026-09-25), Python 3.10+; `generate_*_options` and `verify_*_response`; set `require_user_verification=True` |
| `joserfc` | JOSE / JWK toolkit | JWK thumbprints and JWE when you would otherwise hand-roll them, for example in a DPoP verifier |
| `Starlette CORS middleware` | CORS | Already in FastAPI; list `allow_origins` explicitly — browsers reject `allow_origins=["*"]` together with `allow_credentials=True` |

---

## 12. Interview Questions with Answers

**Q1: What is the difference between authentication and authorization?**
**Short:** Authentication verifies who you are; authorization checks what the authenticated identity is allowed to do.
Authentication answers "who are you?" — it verifies identity by validating a credential (password, token, certificate). Authorization answers "what can you do?" — it checks whether the authenticated principal has permission to perform a specific action. In FastAPI, `get_current_user` handles authentication; scope checks or role checks handle authorization. Never conflate them in a single dependency.

**Q2: Why use JWTs instead of opaque tokens?**
**Short:** JWTs are self-contained so verification needs no database round trip, unlike opaque tokens which require a store lookup.
JWTs are self-contained: the payload carries the user ID, expiry, and scopes, so the verifier needs only the public key or shared secret — no database round-trip per request. Opaque tokens require a lookup against a token store on every request. JWTs are preferred for stateless microservices and high-throughput APIs. The trade-off is revocation: you cannot revoke a JWT without a blocklist, whereas opaque tokens can simply be deleted from the store.

**Q3: What claims should a production access token always include?**
**Short:** A production access token should always carry sub, exp, iat, and jti, and never embed passwords or raw PII.
At minimum: `sub` (subject, the user identifier), `exp` (expiry as Unix timestamp), `iat` (issued-at, for detecting replayed tokens), and `jti` (unique token ID, for blacklisting). Optionally `scopes` (a list of granted permissions). Never embed passwords, raw emails, or other PII — JWT payloads are base64-encoded but not encrypted, visible to anyone who intercepts the token.

**Q4: Why is OWASP's bcrypt floor of work factor 10 a floor rather than a target?**
**Short:** The cost-10 floor is a minimum that must be re-tuned upward as CPUs get faster, not a target to stop at.
Because the cost factor is an exponent that must be re-tuned as CPUs get faster, and 10 is only the point below which bcrypt stops being defensible. Measured on a current server core, cost 10 is roughly 60 ms per verification while cost 12 is roughly 200–250 ms — so the same "minimum" that cost real time in 2015 is now cheap for an attacker. OWASP's rule is to raise the factor until verification latency reaches the highest budget your login path can absorb; Python's `bcrypt` already defaults `gensalt()` to 12. Even so, bcrypt is CPU-hard only, so a well-funded attacker parallelises it across GPUs; argon2id is memory-hard as well and is the primary OWASP recommendation for new systems, at m=19456 KiB, t=2, p=1 or above.

**Q5: Explain refresh token rotation and why it detects token theft.**
**Short:** Refresh token rotation invalidates the old token on each use, so a stolen token's reuse creates a detectable mismatch.
On each use of a refresh token, the server marks the old token as used and issues a new one. If an attacker steals the refresh token and uses it first, it is marked as used. When the legitimate client later presents the same token, the server sees a second use, which signals a theft, and revokes the entire token family (all refresh tokens of that login session). The used token must stay in the store: a deleted one looks like an unknown token and names no family. This is the "refresh token rotation with reuse detection" pattern. Without rotation, a stolen refresh token grants indefinite access.

**Q6: What is the `alg: none` JWT attack and how does PyJWT 2.x prevent it?**
**Short:** PyJWT 2.x blocks the alg:none attack by requiring an explicit algorithms allowlist and rejecting mismatched algorithms.
An attacker strips the JWT signature, sets `"alg": "none"` in the header, and sends it. JWT libraries that do not enforce an algorithm allowlist may accept the unsigned token as valid. PyJWT 2.x closes this two ways: omitting `algorithms` raises `DecodeError` ("It is required that you pass in a value for the 'algorithms' argument"), and presenting an `alg: none` token against `algorithms=["HS256"]` raises `InvalidAlgorithmError`. Always pass `algorithms=["HS256"]` (or `["RS256"]` for asymmetric). Never pass `algorithms=jwt.algorithms.get_default_algorithms()` unless you fully understand what it includes.

**Q7: A verifier accepts `algorithms=["RS256", "HS256"]` and passes the RSA public key as the key. How can an attacker forge a token?**
**Short:** They HMAC-sign a token using the public key bytes as the secret and set alg to HS256; the verifier runs HMAC with that same public key, so the forgery verifies.

This is HS/RS key confusion. The public key is published, often on a JWKS endpoint. With HS256
allowed, the verifier treats whatever key it was given as a shared HMAC secret, so a token
whose header says `"alg": "HS256"` and whose signature is HMAC-SHA256 over the PEM bytes
verifies as genuine, with any `sub` or `scopes` the attacker likes. The fix is one algorithm
family per key: an RSA key gets `algorithms=["RS256"]` and nothing else. PyJWT also refuses
public-key material as an HMAC secret, and 2.14.0 (2026-09-11) closed bypasses where the key
was supplied as JWK, JWKS, DER, or a BOM-prefixed PEM, so pin `PyJWT>=2.14`. Treat the
library check as the backstop and the allowlist as the real fix.

**Q8: When should you use RS256 instead of HS256?**
**Short:** Use RS256 when multiple services must verify tokens without holding the signing secret, and HS256 only within a single trusted service.
Use RS256 when multiple independent services need to verify tokens, or when tokens are consumed by third parties. With RS256, the private key stays on the auth server; services fetch the public key from a JWKS endpoint. A compromised microservice cannot forge tokens because it only has the public key. Use HS256 for single-service applications where the secret can be kept on one server. Never share HS256 secrets across untrusted boundaries.

**Q9: What is `SecurityScopes` and why use it over a plain `Depends`?**
**Short:** SecurityScopes lets one get_current_user dependency enforce different per-route scopes and emit correct WWW-Authenticate headers.
`SecurityScopes` is a FastAPI-specific class injected into dependencies declared via `Security()`. It carries the list of scopes required by the current route, allowing a single `get_current_user` function to handle different permission requirements across routes without duplicating the function. It also generates correct `WWW-Authenticate` response headers listing required scopes, which is part of the RFC 6750 Bearer token spec. A plain `Depends` cannot carry this route-specific scope metadata.

**Q10: How would you implement explicit logout for a JWT-based API?**
**Short:** Explicit JWT logout blacklists the token's jti in Redis with a TTL matching its remaining expiry.
Add a `jti` (JWT ID) claim — a UUID — to every issued access token. On logout, compute the remaining TTL from the `exp` claim and store the `jti` in Redis with that TTL as the key expiry. On every authenticated request, check whether the `jti` exists in the Redis blacklist before completing auth. The Redis key auto-expires when the token would have expired naturally, so the blocklist does not grow unboundedly. Logout also revokes the refresh token family, or the client could get a new access token at once.

**Q11: What is the difference between `OAuth2PasswordBearer` and `HTTPBearer`?**
**Short:** OAuth2PasswordBearer renders an interactive login form in /docs, while HTTPBearer just extracts a raw bearer token.
Both extract a Bearer token from the `Authorization` header. `OAuth2PasswordBearer` declares an OAuth2 password flow in the OpenAPI spec, which renders a username/password form in `/docs`. `HTTPBearer` is a simpler scheme that just extracts the token and declares a generic HTTP Bearer scheme in OpenAPI — it shows a raw token field in `/docs`. Use `OAuth2PasswordBearer` when you want the interactive `/docs` login form. Use `HTTPBearer` for API key or custom token schemes where the token acquisition flow is external.

**Q12: How do you store API keys securely?**
**Short:** Store only a SHA-256 hash of an API key and compare incoming keys with a constant-time comparison.
Never store the raw API key. On issuance, return the raw key to the user once (it will not be shown again — like GitHub personal access tokens). Immediately compute and store `SHA-256(raw_key)`. On each request, compute `SHA-256(incoming_key)` and compare against stored hashes. Use a constant-time comparison (`hmac.compare_digest`) to prevent timing attacks. For rotation: issue a new key, allow a grace period where both are valid, then revoke the old one.

**Q13: Explain the CSRF risk with cookie-based auth and how to mitigate it.**
**Short:** Cookie-based auth is vulnerable to CSRF because browsers auto-attach cookies; mitigate with SameSite cookies or a double-submit token.
When using `HttpOnly` cookies for session IDs or refresh tokens, the browser automatically attaches the cookie to same-origin and cross-origin requests. A malicious site can craft a form that submits to your API — the browser includes the cookie, so the request appears authenticated. Mitigation: set `SameSite=Strict` (or `Lax` for OAuth flows requiring redirects). For APIs consumed by SPAs on different origins, use the double-submit cookie pattern: the server sets a non-HttpOnly CSRF token cookie; the client reads it via JavaScript and sends it in a header; the server validates header matches cookie. CSRF does not apply to JWT-in-Authorization-header flows because browsers do not auto-attach custom headers.

**Q14: What is PKCE and when is it required?**
**Short:** PKCE prevents authorization-code interception for public clients that can't hold a secret, and is mandatory for SPAs and mobile apps.
PKCE (Proof Key for Code Exchange, RFC 7636) prevents authorization code interception attacks in public clients (SPAs, mobile apps) that cannot safely store a client secret. The client generates a random `code_verifier`, computes `code_challenge = SHA-256(code_verifier)`, and sends the challenge with the authorization request. When exchanging the code for tokens, the client sends the raw `code_verifier`; the server verifies the hash matches. An attacker who intercepts the code cannot exchange it without the verifier. PKCE is mandatory for SPAs and mobile apps per OAuth 2.1 draft.

**Q15: How does OIDC differ from plain OAuth2?**
**Short:** OAuth2 issues access tokens for API authorization, while OIDC adds an id_token carrying verified user identity claims.
OAuth2 is an authorization framework — it issues access tokens that say "you may call this API." It does not define how to get user identity. OIDC (OpenID Connect) is a thin identity layer on top of OAuth2: the token response includes an `id_token` (JWT) containing user claims (`sub`, `email`, `name`, `picture`). Your app verifies the `id_token` signature using the provider's public key from its JWKS endpoint. OIDC also standardizes the discovery endpoint (`/.well-known/openid-configuration`) so you can fetch all configuration automatically.

**Q16: Why should you use `SecretStr` from pydantic for secrets?**
**Short:** SecretStr masks a secret's value in str() and repr(), preventing accidental exposure in logs or serialized output.
`SecretStr` stores the underlying string value but masks it in both `str()` (which returns `**********`) and `repr()` (which returns `SecretStr('**********')`). This means that if a `Settings` object is accidentally logged, printed in a traceback, or serialized to JSON, the secret value is never exposed. The raw value is only accessible via `.get_secret_value()`, which forces an explicit intent to use the secret. This provides a thin but effective defence-in-depth layer against accidental secret leakage in logs.

**Q17: What are the security implications of long-lived JWTs?**
**Short:** Long-lived JWTs widen a stolen token's exposure window; short-lived tokens with refresh rotation limit it to minutes.
A stolen JWT with a 24-hour or 7-day expiry gives an attacker a large window of access. If you use short-lived access tokens (15 min) with refresh token rotation, the maximum exposure window for a stolen access token is 15 minutes. The attacker cannot silently extend access via the refresh endpoint because they do not have the refresh token (or if they do, rotation detects reuse). Long-lived JWTs are never appropriate for user-facing APIs. Use them only for inter-service calls where the services are in the same trust boundary.

**Q18: How do you migrate a password store from bcrypt to argon2id without logging anyone out?**
**Short:** Migrate hashes on successful login by calling verify_and_update and persisting the returned rehash whenever it is not None.
Rehash on successful login, using a hasher list whose first entry is the new algorithm. In `pwdlib`, construct `PasswordHash((Argon2Hasher(), BcryptHasher()))` — the first hasher is the one used for new hashes, and the rest are kept only so old hashes still verify. Then call `verify_and_update(plain, stored)` instead of `verify()`: it returns a `(valid, new_hash)` tuple where `new_hash` is a fresh argon2id hash when the stored one used a legacy hasher, and `None` when the stored hash is already current. Persist `new_hash` whenever it is not `None`, and the store converts itself one login at a time. Note the split: `verify()` returns a plain bool, so a migration that calls it will silently never upgrade anything.

**Q19: How do you prevent JWT secret leakage via error messages?**
**Short:** Keep JWT error responses generic and log detailed decode failure reasons only server-side, never in the response body.
Never include token decoding details in HTTP error responses. The response body should be generic (`"detail": "Could not validate credentials"`) regardless of whether the failure was an expired token, wrong signature, or missing claim. Detailed JWT errors belong in server-side structured logs at DEBUG level — and even then, log the failure reason (e.g., `"jwt_error": "ExpiredSignatureError"`) without logging the raw token. Include a correlation ID in the response so operators can trace the specific request in logs if needed.

**Q20: Why are passkeys phishing-resistant when TOTP codes and push approvals are not, and what must the FastAPI verify endpoint check?**
**Short:** The browser writes the real origin into the signed clientDataJSON and the key is scoped to the RP ID, so a look-alike site cannot obtain a usable assertion.

With TOTP or push MFA the user hands a secret or an approval to whatever page is in front of
them, so a real-time phishing proxy relays it to the real site. With a passkey the authenticator
signs `authenticatorData || SHA-256(clientDataJSON)`, and the browser, not the user, puts the
origin it is on and the server's challenge into `clientDataJSON`; the credential is also bound
to an RP ID, so the browser never offers it on a different domain. The verify endpoint must
check: a server-issued, single-use challenge (store it with a TTL and delete it on read),
`expected_origin` and `expected_rp_id` exactly, the signature against the stored public key, and
the user-verification flag. py_webauthn's `verify_authentication_response` defaults
`require_user_verification` to `False`, which accepts a touch without PIN or biometric, so set
it to `True` for passwordless login. Then issue the normal session or token pair.

**Q21: What is a sender-constrained access token, and how does a FastAPI API verify a DPoP-bound one?**
**Short:** It is bound to a client key; with DPoP the API checks a per-request signed proof and that the token's cnf.jkt equals the thumbprint of the proof's key.

A bearer token is usable by anyone who copies it. A sender-constrained token is unusable without
proof of a key the client holds: DPoP (RFC 9449) proves it per request at the application layer,
and mTLS-bound tokens (RFC 8705) prove it with the TLS client certificate (`cnf["x5t#S256"]`).
For DPoP the request carries `Authorization: DPoP <token>` and a `DPoP` header JWT with
`typ: dpop+jwt` and the public `jwk`. The dependency verifies the proof's signature with that
`jwk`, checks `htm` and `htu` against the request method and URL, a short `iat` window, `ath`
(base64url SHA-256 of the access token) and a never-seen `jti` stored in Redis with a TTL, then
verifies the access token itself and compares `cnf.jkt` with the RFC 7638 thumbprint of the
proof key. A token stolen without the private key fails that last check. Behind a proxy, set
Uvicorn's proxy headers so `request.url` matches the `htu` the client signed.

**Q22: What is token family tracking and why does it matter for refresh tokens?**
**Short:** Token family tracking revokes every refresh token from a login session at once when reuse of any one of them is detected.
Token family tracking groups all refresh tokens issued in a single login session under a family ID. When a refresh token is presented that has already been used (indicating potential theft), the server invalidates the entire family — all refresh tokens from that login session. Without family tracking, an attacker who steals a refresh token can keep rotating it independently of the legitimate client. With family tracking, the first detected reuse triggers a full session revocation, forcing the legitimate user to log in again. Implement it by storing a `family_id` with each refresh token in Redis and marking a used token with `SET used:{hash} 1 NX`: Redis runs the command as one step, so of two requests only one is the first use.

---

## 13. Best Practices

1. **Use `SecretStr` for all secrets in `pydantic-settings`.** Prevents accidental logging. Load from environment variables, never from `.env` files committed to version control.

2. **Always pass `algorithms=["HS256"]` explicitly to `jwt.decode()`.** Prevents algorithm confusion attacks including `alg: none`. List one algorithm family per key, never `["RS256", "HS256"]` together, and pin `PyJWT>=2.14`.

3. **Use argon2id via `pwdlib[argon2]`, or bcrypt at cost 12 or above if you must.** Measure hash time in your production environment — aim for 200–300 ms for interactive login.

4. **Issue short-lived access tokens (15 min) with refresh rotation.** Never issue access tokens longer than 1 hour for user-facing APIs. Long-lived tokens shift the security model toward API keys and require explicit revocation infrastructure.

5. **Hash API keys before storage using SHA-256.** Return the raw key once on creation; store only the hash. Implement constant-time comparison.

6. **Store refresh tokens in `HttpOnly; Secure; SameSite=Strict` cookies** when the client is a browser SPA. Use Authorization header tokens for mobile/native clients.

7. **Include `jti` in access tokens and implement a Redis blacklist** for logout. Set the Redis key TTL to the remaining `exp` - `now` so the store self-cleans.

8. **Separate 401 from 403 responses clearly.** 401: authentication failure (bad/missing/expired token). 403: authorization failure (valid token, insufficient permissions). This distinction helps clients handle errors correctly.

9. **Enforce HTTPS at the infrastructure level**, not the application level. TLS is required — OAuth2 over plain HTTP is explicitly prohibited by RFC 6749. In FastAPI, add `TrustedHostMiddleware` and redirect HTTP to HTTPS at the load balancer.

10. **Use `require=["exp", "iat", "sub"]` in `jwt.decode` options** to reject tokens missing mandatory claims, even if they have valid signatures.

11. **Rotate signing keys without downtime using JWKS.** For RS256, publish the public key set at a discoverable URL. Maintain `kid` (key ID) in the JWT header. Keep the old public key in the JWKS set for the duration of the longest-lived token after rotation.

12. **Use passkeys for interactive login and sender-constrained tokens for high-value APIs.** Verify WebAuthn assertions with `require_user_verification=True` and single-use challenges; bind access tokens with DPoP for public clients and mTLS for services that already hold certificates.

13. **Rate-limit the `/auth/token` endpoint.** Brute-force protection is not optional. Even with bcrypt at cost 12, an attacker with a botnet can try common passwords. Use `slowapi` (Redis-backed rate limiter for FastAPI) or a reverse proxy rate limit of 5 requests/minute per IP on auth endpoints.

---

## 14. Case Study

### Secure Multi-Tenant SaaS API Authentication

**Context.** A B2B SaaS platform serves 500 enterprise tenants. Each tenant has multiple user accounts. Users authenticate via the web app (OAuth2 password flow). Internal microservices communicate using API keys. Tenant admins need scoped access to tenant-specific resources. The ops team requires explicit logout (session revocation) for security incident response.

**Architecture.**

```mermaid
sequenceDiagram
    participant B as Browser SPA
    participant Auth as FastAPI Auth Service
    participant Res as FastAPI Resource Service
    participant W as Worker Service

    B->>Auth: POST /token
    Auth->>Auth: Verify password (argon2id)
    Auth->>Auth: Issue access token (15 min)
    Auth->>Auth: Issue refresh token (7 days)
    Note over Auth: Store SHA-256 hash in Redis
    Auth-->>B: access_token, refresh_token in a cookie

    B->>Res: GET /api/items<br/>Authorization: Bearer access_token
    Note over Res: get_current_user dependency<br/>1. Extract token from header<br/>2. jwt.decode RS256, JWKS<br/>3. Check jti blacklist in Redis<br/>4. Verify scope items:read<br/>5. Return TenantUser object
    Res-->>B: 200 OK

    W->>Res: X-API-Key: raw_key
    Note over Res: get_api_key dependency<br/>1. SHA-256 of incoming key<br/>2. Lookup in DB<br/>3. Check tenant_id scope
    Res-->>W: 200 OK
```

*Two independent trust paths converge on the same resource service: the browser presents a short-lived RS256 JWT verified via JWKS, while the worker presents a hashed API key checked against the database — each dependency enforces tenant isolation its own way.*

**Settings module.**

```python
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

class AuthSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AUTH_", env_file=".env")

    jwt_private_key: SecretStr          # AUTH_JWT_PRIVATE_KEY (PEM, RS256)
    jwt_public_key: str                 # AUTH_JWT_PUBLIC_KEY
    jwt_algorithm: str = "RS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    argon2_time_cost: int = 3
    argon2_memory_cost: int = 65536     # 64 MB
    argon2_parallelism: int = 4
```

**Token creation with RS256.**

```python
import jwt
from cryptography.hazmat.primitives.serialization import load_pem_private_key

def create_access_token(
    subject: str,
    tenant_id: str,
    scopes: list[str],
    settings: AuthSettings,
) -> str:
    now = datetime.now(tz=timezone.utc)
    jti = str(uuid.uuid4())
    payload = {
        "sub": subject,
        "tenant": tenant_id,
        "scopes": scopes,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
        "iat": now,
        "jti": jti,
    }
    private_key_bytes = settings.jwt_private_key.get_secret_value().encode()
    return jwt.encode(payload, private_key_bytes, algorithm="RS256")
```

**Broken dependency with fix — missing tenant scope isolation.**

```python
# BROKEN: scope check does not verify tenant context
async def get_current_user_broken(
    token: str = Depends(oauth2_scheme),
    settings: AuthSettings = Depends(get_auth_settings),
) -> User:
    payload = jwt.decode(token, settings.jwt_public_key, algorithms=["RS256"])
    user = await get_user(payload["sub"])
    return user
    # BUG: user from tenant A could call tenant B's endpoints if they guess the URL

# FIX: inject tenant context and verify match
async def get_current_user(
    security_scopes: SecurityScopes,
    token: str = Depends(oauth2_scheme),
    settings: AuthSettings = Depends(get_auth_settings),
    redis: Redis = Depends(get_redis),
) -> TenantUser:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": f'Bearer scope="{security_scopes.scope_str}"'},
    )
    try:
        payload = jwt.decode(
            token,
            settings.jwt_public_key,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["exp", "iat", "sub", "tenant", "jti"]},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired",
                            headers={"WWW-Authenticate": "Bearer"})
    except jwt.PyJWTError:
        raise credentials_exception

    jti = payload["jti"]
    if await redis.exists(f"blacklist:{jti}"):
        raise credentials_exception

    for scope in security_scopes.scopes:
        if scope not in payload.get("scopes", []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Scope required: {scope}",
            )

    user = await get_user_by_id(payload["sub"])
    if user is None or not user.is_active or str(user.tenant_id) != payload["tenant"]:
        raise credentials_exception              # disabled, or moved to another tenant
    return user

# The check above only ties the user to the token. The tenant of the requested object
# must be compared too, so every query filters by the caller's tenant.
@router.get("/api/items/{item_id}")
async def read_item(
    item_id: int,
    user: TenantUser = Security(get_current_user, scopes=["items:read"]),
) -> ItemOut:
    item = await get_item(item_id, tenant_id=user.tenant_id)  # WHERE id = ... AND tenant_id = ...
    if item is None:
        raise HTTPException(status_code=404, detail="Item not found")
    return item
```

**Interview discussion questions:**

1. Why use RS256 over HS256 when you control all services?
   RS256 allows independent services to verify tokens without sharing a secret. If one service is compromised, the attacker cannot forge tokens. HS256 would require distributing the shared secret to every service — a single breach compromises all of them.

2. How would you handle key rotation for RS256 without downtime?
   Publish a JWKS endpoint with both the old and new public keys, differentiated by `kid`. New tokens are signed with the new private key and carry the new `kid`. Existing tokens (max 15 min TTL) are still valid because verifiers check `kid` against the JWKS and find the old key. Remove the old public key from JWKS only after all old tokens have expired.

3. What happens if Redis is unavailable during token validation?
   The `jti` blacklist check and refresh token lookup both fail. Choose: fail open (accept the token, risk replayed tokens) or fail closed (return 503). For security-sensitive APIs, fail closed with a circuit breaker. Add a Redis replica and use `redis.asyncio.Sentinel` for HA to reduce the probability of this scenario.

4. How do you scale the token blacklist in a high-traffic scenario?
   Redis with in-memory storage handles millions of `EXISTS` checks per second with sub-millisecond latency. The blacklist stays bounded because keys auto-expire with the token TTL. For extreme scale, add a Bloom filter in front: check the Bloom filter first (possible false positives but zero false negatives); only query Redis on a positive hit. A 10-million-entry Bloom filter takes ~12 MB of memory and adds < 1 µs per check.

---

*Cross-links:*
- Dependency patterns: [`../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md`](../dependency_injection_in_fastapi/dependency_injection_in_fastapi.md)
- Settings management: [`../configuration_and_settings_management/configuration_and_settings_management.md`](../configuration_and_settings_management/configuration_and_settings_management.md)
- Security hardening: [`../security_hardening_and_owasp/security_hardening_and_owasp.md`](../security_hardening_and_owasp/security_hardening_and_owasp.md)
