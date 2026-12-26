# Spring Security — JWT and OAuth2

---

## 1. Concept Overview

Spring Security is the de-facto security framework for Java applications. When combined with JWT (JSON Web Tokens) and OAuth2, it provides a stateless, standards-based authentication and authorization model that scales horizontally without server-side session state.

JWT encodes identity and claims directly into a signed, compact token. OAuth2 defines the delegation protocol that allows a resource owner to grant limited access to a third party. Spring Security's OAuth2 Resource Server support wires these together: every incoming request carries a Bearer token, the framework validates the signature and claims, then populates the SecurityContext — all without touching a session store.

This module covers the full production stack: JWT anatomy, stateless filter chains, OAuth2 authorization flows, social login, token revocation strategies, refresh token rotation, multi-tenancy, and the classic pitfalls that cause production security incidents.

---

## 2. Intuition

One-line analogy: a JWT is a signed hotel key card — the card itself encodes which room you can enter; the door reader verifies the signature without calling the front desk.

Mental model: instead of storing a session in a HashMap on the server, you hand the client a tamper-proof document. Any server instance can verify the document independently, which is why stateless JWT auth scales across pods without sticky sessions.

Why it matters: horizontal scaling, microservices across cloud regions, and mobile clients all become simpler when the authentication state lives in the token, not in a shared session store.

Key insight: the power of JWT is also its biggest risk — once issued, a token cannot be revoked without additional infrastructure. Short expiry windows combined with refresh token rotation are the production answer.

---

## 3. Core Principles

**Stateless authentication.** The server does not store any session. All authentication state is in the token. Every request is self-contained.

**Separation of concerns.** The Authorization Server issues tokens; the Resource Server validates them. These roles can be separate services (Keycloak, Auth0, Okta) or combined in a Spring Boot application.

**Least privilege via scopes and claims.** The token carries only the claims needed. Never embed more privilege than required.

**Defense in depth.** Signature validation alone is insufficient. Validate issuer (iss), audience (aud), expiry (exp), and issued-at (iat) on every request.

**Short-lived access tokens.** Access tokens expire in minutes (typically 5–15 minutes in production). Long-lived sessions are managed via refresh tokens, not long-expiry access tokens.

---

## 4. Types / Architectures / Strategies

### JWT Token Types

| Type | Signing | Verification | Use Case |
|------|---------|-------------|----------|
| HS256 (HMAC-SHA256) | Shared secret | Same shared secret | Single service or tightly controlled internal systems |
| RS256 (RSA-SHA256) | Private key | Public key (JWKS) | Distributed microservices; public key published at /.well-known/jwks.json |
| ES256 (ECDSA-SHA256) | EC private key | EC public key | Same as RS256 but smaller key size and faster operations |

### OAuth2 Grant Types

| Grant | Use Case | PKCE Required |
|-------|----------|---------------|
| Authorization Code | Server-side web apps, SPAs | RFC 9700: MUST for public clients, RECOMMENDED for confidential ones |
| Authorization Code + PKCE | Mobile apps, SPAs | Yes |
| Client Credentials | Machine-to-machine (M2M) | No (no user involved) |
| Refresh Token | Renewing access tokens | N/A |
| Device Code | CLI tools, smart TVs | No |

**This table is the OAuth 2.1 shape.** OAuth 2.1 is the consolidation of OAuth 2.0
plus its accumulated security BCPs into one document, and its headline changes are
exactly what is and is not listed above: the **implicit grant** and the **resource
owner password credentials (ROPC)** grant are removed, PKCE is required for
authorization-code clients, redirect URIs must be compared by **exact string match**
(no wildcards, no prefix matching), and bearer tokens must not travel in a query
string. If your service already follows the table above, it is OAuth 2.1-shaped
whether or not anyone has said the words.

One caveat worth being precise about in an interview: **OAuth 2.1 is still an IETF
draft, not an RFC.** The latest revision is `draft-ietf-oauth-v2-1-17`, dated
2026-10-31, with an IESG state of "I-D Exists" and no assigned RFC number. It is
widely treated as the de-facto target because its content is drawn from already-
published BCPs such as RFC 9700, but "we are OAuth 2.1 compliant" is a statement about
following a draft's guidance, not about conforming to a ratified standard.

### Token Storage Strategies

| Strategy | XSS Risk | CSRF Risk | Recommendation |
|----------|----------|-----------|----------------|
| localStorage | High | None | Avoid for sensitive apps |
| sessionStorage | High | None | Avoid for sensitive apps |
| httpOnly cookie | None | High | Use with CSRF token or SameSite=Strict |
| Memory (JS variable) | Low | None | Best for SPAs; lost on page reload |

### Resource Server Architectures

**Centralized Auth Server + Multiple Resource Servers:** Keycloak or Auth0 issues RS256 tokens. Each microservice is a Resource Server that fetches the JWKS endpoint and validates tokens locally.

**Self-contained Spring Boot Auth + Resource Server:** Single application that both issues and validates tokens. Common in smaller deployments.

**Opaque Token + Introspection:** Token is a random UUID; Resource Server calls the Authorization Server's introspection endpoint on every request. Slower but fully revocable.

---

## 5. Architecture Diagrams

### JWT Structure

```
Header           Payload              Signature
+-------------+  +------------------+  +---------------------------+
| {           |  | {                |  | HMACSHA256(               |
|   "alg":    |  |   "sub": "u123", |  |   base64(header) +        |
|   "HS256",  |  |   "iss": "auth", |  |   "." +                   |
|   "typ":    |  |   "aud": "api",  |  |   base64(payload),        |
|   "JWT"     |  |   "exp": 1700...,|  |   secret                  |
| }           |  |   "iat": 1700...,|  | )                         |
+-------------+  |   "roles": [...] |  +---------------------------+
base64url encoded|  }               |  base64url encoded
                 +------------------+
                 base64url encoded

Final token: <header_b64>.<payload_b64>.<signature_b64>
```

### Authorization Code + PKCE Flow

```mermaid
sequenceDiagram
    participant Client as Client (SPA/Mobile)
    participant AS as Authorization Server
    participant RS as Resource Server

    Note over Client: [1] Generate code_verifier (random)<br/>code_challenge = BASE64URL(SHA256(cv))
    Client->>AS: [2] GET /authorize with response_type=code, client_id, code_challenge, code_challenge_method=S256
    AS-->>Client: [3] redirect with authorization code
    Client->>AS: [4] POST /token with code, code_verifier (no client_secret for public clients)
    AS-->>Client: [5] access_token + refresh_token
    Client->>RS: [6] GET /api/resource, Authorization: Bearer access_token
    Note over RS: [7] validate JWT locally (JWKS cache, no network)
    RS-->>Client: [8] 200 OK + data
```

PKCE closes the gap left by public clients that cannot hold a secret: the authorization code is useless to an attacker who intercepts it, because exchanging it for tokens requires the `code_verifier`, which never crosses the network until step 4.

### Stateless JWT Filter Chain

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    req(["HTTP Request"]) --> chain["SecurityFilterChain"]
    chain --> upf["Form login filter\n(skipped for JWT paths)"]
    upf --> jwtf["JwtAuthenticationFilter\n1. Extract Bearer token\n2. Parse JWT\n3. Validate sig/exp/iss\n4. Set SecurityContext"]
    jwtf --> authf["AuthorizationFilter\n(check roles/scopes)"]
    authf --> ctrl(["Controller"])

    class req,ctrl io
    class chain base
    class upf train
    class jwtf mathOp
    class authf train
```

The JWT filter sits between the skipped form login filter (`UsernamePasswordAuthenticationFilter`) and the authorization check — it is the only place credentials are extracted, so a failure here means every downstream filter sees an unauthenticated request.

### Refresh Token Rotation

```mermaid
sequenceDiagram
    participant Client
    participant AS as Auth Server

    Client->>AS: POST /token/refresh, refresh_token=RT1
    Note over AS: invalidate RT1, issue new AT2 + RT2
    AS-->>Client: access_token=AT2, refresh_token=RT2
    Note over Client,AS: RT1 is now dead — if an attacker replays RT1,<br/>the server detects reuse and revokes the entire token family
```

Rotation turns a stolen refresh token into a detectable event rather than a silent, standing compromise: the first reuse of an already-rotated token counts as theft and triggers a family-wide revocation. The server cannot tell a thief from a second browser tab that sends the same token, so section 14 adds a grace window.

---

## 6. How It Works — Detailed Mechanics

### Maven Dependencies

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-security</artifactId>
</dependency>
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-oauth2-resource-server</artifactId>
</dependency>
<!-- For issuing JWTs with JJWT (the JwtService below); the resource server
     starter already brings Nimbus JOSE + JWT for validation -->
<dependency>
    <groupId>io.jsonwebtoken</groupId>
    <artifactId>jjwt-api</artifactId>
    <version>0.13.0</version>
</dependency>
<dependency>
    <groupId>io.jsonwebtoken</groupId>
    <artifactId>jjwt-impl</artifactId>
    <version>0.13.0</version>
    <scope>runtime</scope>
</dependency>
<dependency>
    <groupId>io.jsonwebtoken</groupId>
    <artifactId>jjwt-jackson</artifactId>
    <version>0.13.0</version>
    <scope>runtime</scope>
</dependency>
```

### Security Configuration — Resource Server (RS256 / JWKS)

```java
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)          // stateless; no CSRF needed
            .sessionManagement(sm ->
                sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/public/**").permitAll()
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated()
            )
            .oauth2ResourceServer(oauth2 -> oauth2
                .jwt(jwt -> jwt
                    .decoder(jwtDecoder())
                    .jwtAuthenticationConverter(jwtAuthConverter())
                )
            );
        return http.build();
    }

    @Bean
    public JwtDecoder jwtDecoder() {
        // NimbusJwtDecoder fetches JWKS from issuer and caches keys
        // Default cache: 5 minutes; keys rotated gracefully
        return NimbusJwtDecoder
            .withJwkSetUri("https://auth.example.com/.well-known/jwks.json")
            .build();
    }

    @Bean
    public JwtAuthenticationConverter jwtAuthConverter() {
        JwtGrantedAuthoritiesConverter grantedAuthConverter =
            new JwtGrantedAuthoritiesConverter();
        // Map custom claim "roles" to Spring GrantedAuthority
        grantedAuthConverter.setAuthoritiesClaimName("roles");
        grantedAuthConverter.setAuthorityPrefix("ROLE_");

        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(grantedAuthConverter);
        return converter;
    }
}
```

### Issuing JWTs (symmetric HS256 for internal use)

```java
@Service
public class JwtService {

    private static final String SECRET_KEY = System.getenv("JWT_SECRET"); // min 256 bits
    private static final long ACCESS_EXPIRY_MS  = 15 * 60 * 1000;        // 15 minutes
    private static final long REFRESH_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

    public String issueAccessToken(UserDetails user) {
        Instant now = Instant.now();
        return Jwts.builder()
            .subject(user.getUsername())
            .issuer("https://auth.example.com")
            .audience().add("https://api.example.com").and()
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plusMillis(ACCESS_EXPIRY_MS)))
            .claim("roles", extractRoles(user))
            .signWith(Keys.hmacShaKeyFor(SECRET_KEY.getBytes()), Jwts.SIG.HS256)
            .compact();
    }

    public Claims parseAndValidate(String token) {
        return Jwts.parser()
            .verifyWith(Keys.hmacShaKeyFor(SECRET_KEY.getBytes()))
            .requireIssuer("https://auth.example.com")
            .requireAudience("https://api.example.com")  // CRITICAL: validate aud
            .build()
            .parseSignedClaims(token)
            .getPayload();
    }
}
```

**In plain terms.** "The access token's lifetime is your blast radius when one leaks, and the refresh token's lifetime is how often a real user has to log in again. The two constants are a single tradeoff written twice."

A stateless JWT cannot be revoked mid-flight — the API accepts it until `exp` passes, because checking a revocation list is exactly the database round-trip statelessness was meant to avoid. So `ACCESS_EXPIRY_MS` *is* the revocation delay.

| Symbol | What it is |
|--------|------------|
| `ACCESS_EXPIRY_MS` | `15 x 60 x 1000` = 900,000 ms = 15 min. Sent on every API call |
| `REFRESH_EXPIRY_MS` | `7 x 24 x 60 x 60 x 1000` = 604,800,000 ms = 7 days. Sent only to the token endpoint |
| `exp` claim | Absolute expiry timestamp baked into the signature — cannot be edited without breaking it |
| worst-case exposure | Equal to `ACCESS_EXPIRY_MS`: how long a stolen access token stays valid |
| "min 256 bits" | The HS256 secret must be at least `256 / 8 = 32` bytes |

**Walk one example.** An account-takeover response at 09:00, attacker holding a token minted at 08:50:

```
  ACCESS_EXPIRY_MS  = 15 x 60 x 1000            =       900,000 ms  = 15 min
  REFRESH_EXPIRY_MS =  7 x 24 x 60 x 60 x 1000  =   604,800,000 ms  = 7 days

  Revocation timeline:
    08:50  attacker's access token issued, exp = 09:05
    09:00  you delete the refresh token from Redis  <- takes effect immediately
    09:00  attacker's ACCESS token still works      <- stateless, no lookup
    09:05  access token expires; refresh is refused -> attacker locked out

    worst-case window = 15 min; average window = 7.5 min

  Ratio of the two lifetimes:
    604,800,000 / 900,000 = 672
    -> one login supports 672 access-token renewals before re-authentication
```

That 672 is the whole point of the split. The user logs in once a week; the credential actually travelling on every request is disposable and self-destructs in 15 minutes. Shorten the access token to 5 minutes and the exposure window shrinks 3x at the cost of 3x more traffic to the token endpoint — that is the only lever, and it is a direct trade.

**Why the 32-byte minimum on the HS256 secret is load-bearing.** HS256 is HMAC-SHA256, whose security ceiling is 256 bits; a shorter secret lowers that ceiling to the secret's own entropy, not the algorithm's. A 10-character passphrase carries roughly 60 bits of real entropy, brute-forceable offline by anyone holding one token, and forging tokens with a recovered symmetric secret means minting any `sub` and any `roles` claim at will. Generate the secret from a CSPRNG at the full 32 bytes — never type one.

### Stateless JWT Filter (custom, no Resource Server auto-config)

```java
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain)
            throws ServletException, IOException {

        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            chain.doFilter(request, response);
            return;
        }

        String token = authHeader.substring(7);
        try {
            Claims claims = jwtService.parseAndValidate(token);
            String username = claims.getSubject();

            if (username != null &&
                SecurityContextHolder.getContext().getAuthentication() == null) {

                UserDetails user = userDetailsService.loadUserByUsername(username);
                UsernamePasswordAuthenticationToken auth =
                    new UsernamePasswordAuthenticationToken(
                        user, null, user.getAuthorities());
                auth.setDetails(
                    new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(auth);
            }
        } catch (JwtException e) {
            // Token invalid — do NOT set auth; request will fail at authorization
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            return;
        }

        chain.doFilter(request, response);
    }
}
```

### Multi-Tenancy: Per-Tenant JwtDecoder

```java
@Component
public class TenantJwtDecoderResolver implements AuthenticationManagerResolver<HttpServletRequest> {

    private final Map<String, JwtDecoder> decoderCache = new ConcurrentHashMap<>();

    @Override
    public AuthenticationManager resolve(HttpServletRequest request) {
        String tenant = resolveTenant(request); // from subdomain, header, or JWT claim
        JwtDecoder decoder = decoderCache.computeIfAbsent(tenant, this::buildDecoder);
        return new JwtAuthenticationProvider(decoder)::authenticate;
    }

    private String resolveTenant(HttpServletRequest req) {
        // Option 1: from Host header subdomain
        String host = req.getServerName(); // tenant1.api.example.com
        return host.split("\\.")[0];
    }

    private JwtDecoder buildDecoder(String tenant) {
        String jwksUri = "https://auth.example.com/" + tenant + "/.well-known/jwks.json";
        return NimbusJwtDecoder.withJwkSetUri(jwksUri).build();
    }
}

// Wire into security config:
// .oauth2ResourceServer(oauth2 -> oauth2.authenticationManagerResolver(tenantResolver))
```

### Social Login Configuration

```yaml
# application.yml
spring:
  security:
    oauth2:
      client:
        registration:
          google:
            client-id: ${GOOGLE_CLIENT_ID}
            client-secret: ${GOOGLE_CLIENT_SECRET}
            scope: openid, email, profile
          github:
            client-id: ${GITHUB_CLIENT_ID}
            client-secret: ${GITHUB_CLIENT_SECRET}
            scope: read:user, user:email
        provider:
          google:
            issuer-uri: https://accounts.google.com
          # GitHub is pre-defined in CommonOAuth2Provider
```

```java
// Security config addition for social login
http.oauth2Login(login -> login
    .loginPage("/login")
    .defaultSuccessUrl("/dashboard")
    .failureUrl("/login?error")
    .userInfoEndpoint(ui -> ui
        .userService(customOAuth2UserService) // map OAuth2 user to domain user
    )
);
```

### Refresh Token Rotation Implementation

```java
@Service
@Transactional(noRollbackFor = SecurityException.class)   // else the throw below undoes the family revoke
public class RefreshTokenService {

    private final RefreshTokenRepository repo;
    private final JwtService jwtService;

    public TokenPair rotate(String incomingRefreshToken) {
        RefreshToken stored = repo.findByToken(incomingRefreshToken)
            .orElseThrow(() -> new SecurityException("Refresh token not found"));

        if (stored.isRevoked()) {
            // Reuse detected — revoke entire token family
            repo.revokeAllByFamily(stored.getFamilyId());
            throw new SecurityException("Refresh token reuse detected; all sessions revoked");
        }

        if (stored.getExpiresAt().isBefore(Instant.now())) {
            throw new SecurityException("Refresh token expired");
        }

        // Invalidate old token
        stored.setRevoked(true);
        repo.save(stored);

        // Issue new pair
        String newAccessToken = jwtService.issueAccessToken(stored.getUser());
        RefreshToken newRefresh = new RefreshToken();
        newRefresh.setToken(UUID.randomUUID().toString());
        newRefresh.setFamilyId(stored.getFamilyId()); // same family for reuse detection
        newRefresh.setUser(stored.getUser());
        newRefresh.setExpiresAt(Instant.now().plus(7, ChronoUnit.DAYS));
        repo.save(newRefresh);

        return new TokenPair(newAccessToken, newRefresh.getToken());
    }
}
```

---

### DPoP: Sender-Constrained Access Tokens (RFC 9449)

A bearer token has one property that defines its entire threat model: **whoever holds
it can use it.** Steal it from a log, a proxy, a browser extension or an SSRF response
and you are the user. DPoP — "OAuth 2.0 Demonstrating Proof of Possession", RFC 9449 —
removes that property by binding the token to a key pair the client holds privately.

**How the binding works.** The client generates a key pair and signs a short-lived
**DPoP proof** JWT for every request. The authorization server records the SHA-256
thumbprint of that public key in the access token itself: for a JWT access token it
lands in the `jkt` member of the `cnf` (confirmation method) claim.

```json
{
  "sub": "user@example.com",
  "iss": "https://server.example.com",
  "exp": 1562266216,
  "cnf": { "jkt": "CQMknzRoZ5YUi7vS58jck1q8TmZT8wiIiXrCN1Ny4VU" }
}
```

The proof accompanying a resource request carries `typ: "dpop+jwt"` and the public key
in its `jwk` header, and claims that pin it to this exact call:

```json
{
  "htm": "GET",
  "htu": "https://resource.example.com/resource",
  "ath": "fUHyO2r2Z3DZ53EsNrWBb0xWXoaNy59IiKCAqksmQEo",
  "iat": 1746807138,
  "jti": "3c2ee9bb-03ac-40cf-b812-00bfba341cee"
}
```

`htm` and `htu` bind the proof to one HTTP method and URI, `ath` is the hash of the
access token being presented, `jti` makes the proof replayable at most once, and `iat`
bounds its lifetime.

**What a resource server must do.** Spring Security's documentation is explicit that
resource servers MUST be able to identify a DPoP-bound access token and verify the
binding. In practice that is four checks: verify the proof JWT's signature; take the
public key from the proof's `jwk` header; confirm the key bound into the access token
(`cnf.jkt`) matches that key; and confirm the proof's `ath` claim hashes to the access
token actually presented. Miss the third and the whole scheme is decorative — an
attacker simply attaches their own proof to the stolen token.

**Spring Security runs these checks for you.** The resource server recognises the
`Authorization: DPoP <token>` scheme and decodes the proof with
`DPoPProofJwtDecoderFactory` (since 6.5), whose default validator checks `htm`, `htu`,
`iat`, the `cnf.jkt` thumbprint, `ath` and `jti`. Replay protection is
`DPoPProofReplayValidator`: it accepts a proof only if `iat` is within 30 seconds of now,
and stores a SHA-256 of `jti` in a cache until `iat + 30s`. The default
`InMemoryCache` holds at most 100,000 entries and 1,000 proofs per JWK thumbprint, and
rejects new proofs when either limit is hit. That fail-closed behaviour is the fix for
CVE-2026-41707 (2026-08-20): before 7.1.1 / 7.0.7, an attacker could flood the server to
evict a captured proof's `jti` from the bounded cache and replay the proof. The floor is
Spring Security 7.1.1 (Boot 4.1.1) or 7.0.7 (Boot 4.0.8). The in-memory cache works on one
node only; a fleet behind a load balancer needs a shared `Cache` (Redis, Hazelcast) passed to
`new DPoPProofReplayValidator(cache)`, or a proof can be replayed once per pod.

**Generating a proof on the client side** uses the ordinary Spring Security JWT
encoder:

```java
NimbusJwtEncoder jwtEncoder = new NimbusJwtEncoder(jwkSource);

JwsHeader jwsHeader = JwsHeader.with(SignatureAlgorithm.RS256)
        .type("dpop+jwt")
        .jwk(rsaKey.toPublicJWK().toJSONObject())
        .build();

JwtClaimsSet claims = JwtClaimsSet.builder()
        .issuedAt(Instant.now())
        .claim("htm", "GET")
        .claim("htu", "https://resource.example.com/resource")
        .claim("ath", sha256(accessToken))
        .id(UUID.randomUUID().toString())
        .build();

Jwt proof = jwtEncoder.encode(JwtEncoderParameters.from(jwsHeader, claims));
```

**When it is worth it.** DPoP costs a signature per request on the client and a
verification per request on the server, and it only helps if the private key is
genuinely harder to steal than the token — which is true for a mobile app with a
hardware keystore and much less true for a browser SPA holding the key in JavaScript.
Use it for high-value APIs where token theft is the realistic attack (payments,
admin APIs, anything an AI agent calls on a user's behalf); stay on bearer tokens with
short expiry and rotation where the operational cost is not repaid. Mutual TLS is the
other sender-constraining option and is stronger still, at the price of a certificate
lifecycle you have to run.

---

## 7. Real-World Examples

**Keycloak as Authorization Server:** Large enterprise deployments run Keycloak. Spring Boot microservices configure `spring.security.oauth2.resourceserver.jwt.issuer-uri=https://keycloak.example.com/realms/myrealm`. Spring fetches the OIDC discovery document automatically, resolves the JWKS URI, and caches public keys. Key rotation is handled transparently — Keycloak publishes new keys alongside old ones for a grace period.

**Auth0 with custom claims:** Auth0 supports Actions (JavaScript functions) that add custom claims to tokens under a namespace (e.g., `https://example.com/roles`). The `JwtGrantedAuthoritiesConverter` is configured with the namespaced claim name.

**GitHub OAuth2 for developer tools:** Internal developer portals use GitHub OAuth2 login. The `OAuth2UserService` maps GitHub organization membership to Spring roles, giving team members appropriate access without maintaining a separate user database.

**Short-lived tokens in high-security fintech:** Access tokens expire in 5 minutes. Refresh tokens expire in 8 hours (business day scope). Every refresh rotates the refresh token. The refresh token is stored in a Redis cluster for fast invalidation; on logout, the token entry is deleted.

**Microservice-to-microservice with client credentials:** Service A calls Service B using the OAuth2 Client Credentials grant. On a servlet stack, Spring Security's `OAuth2ClientHttpRequestInterceptor` on a `RestClient` handles token acquisition and caching automatically; a reactive `WebClient` uses `ServerOAuth2AuthorizedClientExchangeFilterFunction` for the same job.

---

## 8. Tradeoffs

### JWT vs Opaque Tokens

| Dimension | JWT (self-contained) | Opaque token |
|-----------|---------------------|--------------|
| Revocation | Requires blacklist or short expiry | Immediate (delete from store) |
| Scalability | Excellent (no network call to validate) | Requires introspection endpoint call |
| Token size | ~200–500 bytes (base64 encoded) | ~20–40 bytes (random UUID) |
| Information exposure | Claims visible to anyone with the token | No information leaked |
| Suitable for | Distributed microservices | Single-service or when immediate revocation is required |

### HS256 vs RS256

| Dimension | HS256 | RS256 |
|-----------|-------|-------|
| Key distribution | All parties share the secret | Private key stays in auth server; public key distributed |
| Microservices | Dangerous (every service knows secret) | Safe (services only need public key) |
| Performance | Slightly faster | Slightly slower |
| Key rotation | Requires coordinated secret change | Auth server rotates independently |

### httpOnly Cookie vs localStorage

| Dimension | httpOnly Cookie | localStorage |
|-----------|----------------|-------------|
| XSS resistance | Immune (JS cannot read it) | Vulnerable |
| CSRF | Must be mitigated (SameSite, CSRF token) | Immune |
| Mobile clients | Awkward | Natural |
| SSR apps | Natural | Less natural |

---

## 9. When to Use / When NOT to Use

**Use JWT stateless auth when:**
- Application is deployed as multiple stateless pods (Kubernetes)
- Microservices need to validate tokens without a shared session store
- Mobile or SPA clients need to authenticate across domains
- You accept the complexity of token refresh and revocation infrastructure

**Do NOT use JWT when:**
- You need immediate revocation (e.g., "logout everywhere" for banking) and cannot afford a blacklist lookup on every request
- Token size is a concern for high-frequency, low-latency APIs (opaque tokens are smaller)
- Your team does not have the operational maturity to handle key rotation and refresh token rotation securely

**Use OAuth2 Authorization Code + PKCE when:**
- The client is a public client (SPA, mobile app) that cannot store a client secret
- Users are humans logging in from a browser

**Use Client Credentials when:**
- Caller is a service, not a human
- No user context is involved

---

## 10. Common Pitfalls

### Pitfall 1: Not validating the audience (aud) claim

```java
// BROKEN: accepts any valid token from this issuer, including tokens meant for other services
public Claims parseToken(String token) {
    return Jwts.parser()
        .verifyWith(publicKey)
        .requireIssuer("https://auth.example.com")
        // MISSING: .requireAudience(...)
        .build()
        .parseSignedClaims(token)
        .getPayload();
}
```

```java
// FIXED: token from payment-service cannot be replayed against user-service
public Claims parseToken(String token) {
    return Jwts.parser()
        .verifyWith(publicKey)
        .requireIssuer("https://auth.example.com")
        .requireAudience("https://user-service.example.com")  // service-specific
        .build()
        .parseSignedClaims(token)
        .getPayload();
}
```

### Pitfall 2: alg:none attack

```java
// BROKEN: trusting the algorithm declared in the token header
// An attacker strips the signature and sets alg: "none"
// Some older libraries would accept this
JwtParser parser = Jwts.parser()
    .keyLocator(new LocatorAdapter<Key>() {
        @Override
        protected Key locate(JwsHeader header) {
            if ("none".equals(header.getAlgorithm())) {
                return null; // DANGEROUS
            }
            return publicKey;
        }
    }).build();
```

```java
// FIXED: always specify expected algorithm explicitly; modern JJWT and Nimbus reject alg:none by default
JwtDecoder decoder = NimbusJwtDecoder
    .withJwkSetUri(jwksUri)
    // NimbusJwtDecoder never accepts alg:none; withJwkSetUri defaults to RS256 only,
    // so pin each algorithm you expect, or call discoverJwsAlgorithms()
    .jwsAlgorithm(SignatureAlgorithm.RS256)
    .build();
```

### Pitfall 3: Storing JWT in localStorage (XSS vulnerable)

```javascript
// BROKEN: any injected script can read the token
localStorage.setItem('access_token', token);
const stored = localStorage.getItem('access_token');
fetch('/api/data', { headers: { Authorization: 'Bearer ' + stored } });
```

```javascript
// FIXED option 1: httpOnly cookie (set by server, JS cannot read it)
// Server sets: Set-Cookie: access_token=<jwt>; HttpOnly; Secure; SameSite=Strict
// Client just makes the request; cookie is sent automatically
fetch('/api/data', { credentials: 'include' });

// FIXED option 2: in-memory storage (cleared on page reload)
let accessToken = null; // module-level variable, never touches DOM storage
function setToken(t) { accessToken = t; }
```

### Pitfall 4: Long expiry access tokens without refresh token rotation

```java
// BROKEN: 24-hour access token with no refresh rotation
// If token is stolen, attacker has 24 hours of access
return Jwts.builder()
    .expiration(Date.from(now.plusHours(24))) // too long
    .compact();
```

```java
// FIXED: short-lived access token + rotating refresh tokens
// Access token: 15 minutes
// Refresh token: 7 days, single-use, rotated on every use
return Jwts.builder()
    .expiration(Date.from(now.plusMinutes(15)))
    .compact();
// See RefreshTokenService for rotation implementation above
```

### Pitfall 5: Clock skew between issuer and validator

```java
// BROKEN: the default 60s skew is fine, but replacing the validator to add a custom
// check silently drops the timestamp check along with its tolerance
NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwksUri).build();
decoder.setJwtValidator(new JwtIssuerValidator(issuer));   // no exp check at all now

// FIXED: skew lives on JwtTimestampValidator, and custom checks are COMPOSED, never substituted
decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
    new JwtTimestampValidator(Duration.ofSeconds(60)),      // explicit tolerance
    new JwtIssuerValidator(issuer)));
```

### Pitfall 6: Leaking sensitive data in JWT payload

```java
// BROKEN: JWT payload is base64url encoded, NOT encrypted
// Anyone can decode it with jwt.io — never put PII or secrets in claims
return Jwts.builder()
    .claim("ssn", user.getSocialSecurityNumber())   // NEVER do this
    .claim("creditCardNumber", user.getCard())       // NEVER do this
    .compact();
```

```java
// FIXED: put only non-sensitive identity and authorization claims
return Jwts.builder()
    .subject(user.getId().toString())   // opaque user ID, not email or name
    .claim("roles", user.getRoles())    // coarse-grained roles only
    .compact();
// For sensitive data, use JWE (JSON Web Encryption) or keep data server-side
```

### Pitfall 7: DPoP replay cache per pod, or one that evicts

A payments API turned on DPoP and ran 12 resource-server pods, each with the default
in-memory replay cache. A captured proof is valid for 30 seconds, so an attacker who
replays it to each pod in turn gets up to 12 uses: every pod has its own `jti` set. On
Spring Security 7.1.0 and earlier, a single pod was also exposed: the cache was size-bounded,
so a flood of dummy proofs evicted the real `jti` and the replay passed (CVE-2026-41707).

```java
// BROKEN: per-pod cache on a multi-node fleet, on a version where a full cache evicts
// spring-security 7.1.0, default DPoPProofJwtDecoderFactory

// FIXED: Spring Security 7.1.1+ (fails closed when full) and one cache for the fleet
DPoPProofReplayValidator replay = new DPoPProofReplayValidator(redisBackedCache);
DPoPProofJwtDecoderFactory factory = new DPoPProofJwtDecoderFactory();
factory.setJwtValidatorFactory(
    DPoPProofJwtDecoderFactory.createDefaultJwtValidatorFactory(List.of(replay)));
```

Size the cache for peak proofs per 30-second window (at 5,000 requests/sec that is 150,000
entries, above the 100,000 default, so the in-memory cache would start rejecting valid
requests). A full cache now returns `invalid_dpop_proof` instead of evicting, so alert on
that error rate.

---

## 11. Technologies & Tools

| Tool / Library | Role | Notes |
|---------------|------|-------|
| Spring Security 7.x | Security filter chain, method security | Ships with Spring Boot 4.x; floor is 7.1.1 (Boot 4.1.1) or 7.0.7 (Boot 4.0.8), which fix DPoP replay (CVE-2026-41707) and consent-page XSS (CVE-2026-47877) |
| spring-boot-starter-oauth2-resource-server | Resource server auto-config | Pulls in Nimbus JOSE+JWT |
| Nimbus JOSE+JWT | JWT parsing, JWKS fetching | Default in Spring Security OAuth2 |
| JJWT (io.jsonwebtoken) | JWT building and parsing | Fluent API; use 0.13.x+ |
| Keycloak | Open-source Authorization Server | Self-hosted; supports OIDC, SAML |
| Auth0 / Okta | Managed Authorization Server | SaaS; Actions for custom claims |
| Redis | Refresh token store, blacklist | Sub-millisecond revocation lookup |
| Spring Authorization Server | Spring-native Authorization Server | Ships inside Spring Security since 7.0 as `org.springframework.security:spring-security-oauth2-authorization-server`, versioned with Spring Security (7.2.x with Boot 4.2); 1.5.x was the last standalone generation. The default consent page is XSS-vulnerable before 7.1.1 / 7.0.7 (CVE-2026-47877); upgrade or set `authorizationEndpoint(c -> c.consentPage("/oauth2/consent"))` |
| DPoP (RFC 9449) | Sender-constrained access tokens | Key thumbprint in `cnf.jkt`; proof JWT carries `htm`/`htu`/`ath`/`jti` |
| `NimbusJwtEncoder` | Signing a DPoP proof client-side | Encodes the proof JWT from a `JwsHeader` and a `JwtClaimsSet` |
| `JwsHeader` | DPoP proof header | `type("dpop+jwt")` plus the public `jwk` |
| `JwtClaimsSet` | DPoP proof claims | `htm`, `htu`, `ath`, `jti`, `iat` |
| `DPoPProofJwtDecoderFactory` | DPoP proof verification on the resource server | Default validator checks `htm`, `htu`, `iat`, `cnf.jkt`, `ath`, `jti` |
| `DPoPProofReplayValidator` | DPoP `jti` replay cache | Keeps `jti` until `iat + 30s`; default `InMemoryCache` is 100,000 entries, 1,000 per key, single-node only |
| jwt.io | Token debugging | Paste token to inspect header/payload |
| OpenSSL | Generate RSA keypairs for RS256 | `openssl genrsa -out private.pem 2048` |

---

## 12. Interview Questions with Answers

**Q: What is the structure of a JWT and what does each part contain?**
**Short:** A JWT has three base64url parts joined by dots: header, payload, and signature.
A JWT consists of three base64url-encoded parts separated by dots: header, payload, and signature. The header declares the token type ("JWT") and signing algorithm (e.g., "RS256"). The payload carries claims: registered claims (sub — subject, iss — issuer, aud — audience, exp — expiry, iat — issued-at), public claims, and private claims. The signature is computed over the encoded header and payload using the specified algorithm and key. Only the signature provides integrity; the header and payload are visible to anyone.

**Q: What is the difference between HS256 and RS256, and when would you choose each?**
**Short:** HS256 shares one secret for signing and verifying; RS256 signs with a private key and verifies with the public key.
HS256 uses a single shared secret for both signing and verification. RS256 uses an RSA private key to sign and the corresponding public key to verify. In a microservices architecture, RS256 is strongly preferred: only the Authorization Server holds the private key, while every Resource Server only needs the public key (fetched from the JWKS endpoint). With HS256, every service that needs to validate tokens must possess the secret, meaning a compromise of any service compromises the signing secret for all services.

**Q: Explain the OAuth2 Authorization Code + PKCE flow and why PKCE is required for public clients.**
**Short:** PKCE binds the token exchange to the client instance that started the request, with no client secret.
The flow has six steps that bind the token exchange to the client instance which started the request, without needing a client secret. (1) client generates a random code_verifier and computes code_challenge = BASE64URL(SHA256(code_verifier)); (2) client redirects user to the authorization endpoint with code_challenge; (3) user authenticates and server returns an authorization code; (4) client sends the code plus the original code_verifier to the token endpoint; (5) server recomputes SHA256(code_verifier) and compares it to the stored code_challenge; (6) if they match, server issues tokens. PKCE prevents authorization code interception attacks: an attacker who intercepts the code cannot exchange it for tokens because they do not know the code_verifier, which was never transmitted over the network.

**Q: How does Spring Security's OAuth2 Resource Server validate JWTs?**
**Short:** A BearerTokenAuthenticationFilter calls the configured JwtDecoder to verify the token against cached JWKS.
When configured with `http.oauth2ResourceServer(oauth2 -> oauth2.jwt(...))`, Spring auto-configures a `BearerTokenAuthenticationFilter`. For each request with a Bearer token, it calls the configured `JwtDecoder` (typically `NimbusJwtDecoder`). Nimbus fetches the JWKS from the configured URI, caches the public keys (default 5-minute TTL), and verifies the token signature and standard claims (exp, nbf). The decoded JWT is then passed to a `JwtAuthenticationConverter` which maps claims to `GrantedAuthority` objects and populates the `SecurityContext`. The order inside the decoder is fixed: signature first, then the timestamps (`JwtTimestampValidator`), then `iss` (`JwtIssuerValidator`, present only when `issuer-uri` is set), then custom validators such as audience. A failed signature check short-circuits, because there is no point reading claims from a token that could have been tampered with. Add checks by composing them with `DelegatingOAuth2TokenValidator` on top of `JwtValidators.createDefaultWithIssuer(...)`. Replacing the default validator with only your custom one silently drops the `exp` and `iss` checks.

**Q: Why can't you simply delete a JWT to revoke it?**
**Short:** A JWT is self-contained and stateless, so no server can make an already-issued token forgotten.
A JWT is self-contained and stateless. The Resource Server validates it locally without contacting any central store. There is no mechanism in the JWT specification for a server to "forget" a token. Once issued, a valid (unexpired) JWT will be accepted by any Resource Server that trusts the issuer. Revocation requires out-of-band infrastructure: a token blacklist (Redis set containing revoked JTI claims, checked on every request) or sufficiently short expiry windows (5–15 minutes) combined with refresh token invalidation.

**Q: What is refresh token rotation and why does it improve security?**
**Short:** Each use of a refresh token invalidates it and issues a new one, exposing stolen-token reuse.
Refresh token rotation means each use of a refresh token invalidates that token and issues a new one. If an attacker steals a refresh token and attempts to use it after the legitimate client has already used it, the server detects the reuse (the token has already been rotated) and can revoke the entire token family — invalidating all active sessions for that user. Without rotation, a stolen refresh token is valid until its expiry date (often days or weeks). Spring Authorization Server does not rotate by default (`TokenSettings.reuseRefreshTokens` is `true`). With `reuseRefreshTokens(false)` it rejects a reused refresh token with `invalid_grant`, but it does not revoke the token family, so family-wide revocation is logic you add yourself.

**Q: How would you implement JWT revocation without a blacklist lookup on every request?**
**Short:** Keep access tokens short-lived and rely on refresh token rotation with a compact blacklist instead.
Several strategies: (1) Maintain short access token expiry (5–15 min) so the window of risk for stolen tokens is small; rely on refresh token rotation and a compact blacklist only for refresh tokens. (2) Store the user's token version (a counter) in the JWT claim and in the database; on token use, check if the JWT version matches the current version in the database — increment the version to invalidate all tokens. (3) Use opaque tokens for endpoints that require immediate revocation (e.g., privileged operations) and JWTs for low-risk endpoints.

**Q: Explain the alg:none vulnerability and how Spring Security protects against it.**
**Short:** Attackers strip a token's signature and set alg to none; Spring's decoder rejects that algorithm outright.
The JWT specification originally allowed `"alg": "none"` to indicate an unsigned token. Vulnerable implementations trusted the algorithm declared in the header and would accept a token with no signature if alg was "none". An attacker could strip the signature from any valid token, set alg to "none", and the server would accept it. Spring Security's `NimbusJwtDecoder` uses a strict allow-list of algorithms (configured via `jwsAlgorithm()`); it does not support the "none" algorithm and will reject any token claiming it.

**Q: What is multi-tenant JWT validation and how would you implement it in Spring?**
**Short:** An AuthenticationManagerResolver picks the right per-tenant JwtDecoder based on the request's tenant ID.
In a multi-tenant SaaS, each tenant typically has its own issuer or JWKS endpoint. An `AuthenticationManagerResolver<HttpServletRequest>` resolves the correct `JwtDecoder` based on a tenant identifier extracted from the request (subdomain, custom header, or unverified claim in the token). The decoder is cached per tenant to avoid re-fetching JWKS on every request. The security config wires this resolver via `.oauth2ResourceServer(oauth2 -> oauth2.authenticationManagerResolver(resolver))`.

**Q: What is the difference between OAuth2 and OIDC?**
**Short:** OAuth2 is an authorization framework for delegated access; OIDC adds an identity layer with an ID token.
OAuth2 is an authorization framework that defines how a resource owner can delegate access to a third party via access tokens. It does not specify anything about identity. OIDC (OpenID Connect) is an identity layer built on top of OAuth2: it adds an ID token (always a JWT) containing identity claims about the authenticated user (sub, name, email, etc.) and defines a UserInfo endpoint. OAuth2 answers "what can this client do?"; OIDC answers "who is this user?".

**Q: How does JwtAuthenticationConverter work and how would you customize it?**
**Short:** It converts a validated JWT's scope claim into GrantedAuthority objects with a SCOPE_ prefix by default.
`JwtAuthenticationConverter` is a `Converter<Jwt, AbstractAuthenticationToken>` called by the security framework after successful JWT validation. Its default behavior extracts the "scope" claim from the JWT and creates `GrantedAuthority` objects with a "SCOPE_" prefix. To customize, you configure a `JwtGrantedAuthoritiesConverter` with a different claims name (e.g., "roles") and a different prefix (e.g., "ROLE_"), or you implement `JwtAuthenticationConverter` directly to handle complex claim structures such as nested role objects or multiple claim sources.

**Q: What is the security implication of storing a JWT in an httpOnly cookie versus localStorage?**
**Short:** localStorage is readable by XSS-injected scripts; an httpOnly cookie trades that risk for CSRF exposure.
localStorage is accessible to JavaScript running on the page. Any successful XSS attack can extract the token, enabling token theft and session hijacking. An httpOnly cookie cannot be read by JavaScript; it is only sent by the browser to the server automatically on requests. The tradeoff is CSRF vulnerability: a malicious site can trick the browser into making a request that includes the httpOnly cookie. Mitigations include `SameSite=Strict` cookies (browser will not send cookie on cross-site navigated requests), CSRF double-submit tokens, or the Synchronizer Token Pattern. For most modern apps with properly configured CORS and SameSite cookies, httpOnly is the safer choice.

**Q: How would you configure Spring Security to trust tokens from multiple issuers?**
**Short:** An AuthenticationManagerResolver routes each request to the JwtDecoder matching its issuer claim.
Use `AuthenticationManagerResolver<HttpServletRequest>`. Each issuer gets its own `JwtDecoder` (typically a `NimbusJwtDecoder` configured with that issuer's JWKS URI or issuer-uri for auto-discovery). The resolver extracts the `iss` claim from the unverified JWT header/payload (NOT trusting it — just routing), looks up the corresponding decoder, and the decoder performs full signature and claims validation. This pattern is also used for federated identity (allow tokens from Google AND Auth0 AND internal issuer).

**Q: What claims must you always validate in a JWT, and what are the security consequences of skipping each?**
**Short:** Always validate exp, iss, and aud at minimum, or expired, foreign, or misdirected tokens get accepted.
`exp` (expiry): skipping allows use of indefinitely old tokens after they should have been invalidated. `iss` (issuer): skipping allows tokens from a different authorization server to be accepted (e.g., a test environment token in production). `aud` (audience): skipping allows a token issued for service A to be replayed against service B. `nbf` (not before, optional): skipping allows tokens to be used before their intended validity window. In production, always validate exp, iss, and aud at minimum.

**Q: How does NimbusJwtDecoder handle JWKS key rotation without downtime?**
**Short:** It re-fetches the JWKS automatically when a token's kid is missing from its cached key set.
NimbusJwtDecoder fetches the JWKS from the configured URI and caches the keys. When a JWT arrives with a `kid` (key ID) header parameter not found in the cache, Nimbus automatically re-fetches the JWKS to pick up new keys. Authorization Servers that rotate keys publish the new key alongside the old key for a grace period (typically 24–48 hours), so tokens signed with the old key continue to validate while clients refresh their JWKS cache. This is why JWKS endpoints should never remove old keys the moment a new key is published.

**Q: What is the difference between an access token and a refresh token, and why does rotating the refresh token matter more?**
**Short:** Access tokens are short-lived and authorize calls directly; refresh tokens are long-lived and far more valuable if stolen.
An access token authorizes API calls directly and is deliberately short-lived (5–15 minutes), while a refresh token only exchanges for a new access token and is long-lived (hours to days). Because the access token rides on every request, its blast radius is bounded purely by its short expiry; the refresh token is used far less often but grants renewable access, so a leaked refresh token is much more valuable to an attacker. This asymmetry is exactly why refresh token rotation — invalidating the old refresh token on every use and issuing a new one — is the primary defense: a single reuse of an already-rotated refresh token is a warning on which the server can end the whole family (a second tab can cause it too, see section 14), whereas a stolen access token simply expires on its own within minutes.

**Q: What is the architectural difference between an OAuth2 Authorization Server and a Resource Server?**
**Short:** The Authorization Server issues tokens and authenticates users; the Resource Server only validates them.
The Authorization Server authenticates the user and issues tokens, while the Resource Server only validates tokens and serves protected data. Spring Security lets a single Boot application play both roles for small deployments, but production systems usually separate them: Keycloak, Auth0, or Spring Authorization Server plays the Authorization Server, and every microservice adds `spring-boot-starter-oauth2-resource-server` to become a Resource Server that trusts that issuer's public keys. A Resource Server has no login forms, consent screens, or credential storage — it only knows how to fetch the JWKS and check claims — which is precisely what makes horizontal scaling of the API tier trivial: any number of Resource Server instances validate the same tokens without ever calling the Authorization Server on the request hot path.

**Q: What does DPoP actually change about a stolen access token?**
**Short:** It binds the token to a key pair the client holds, so a thief with the token but not the private key cannot use it.

It removes the one property that makes a bearer token dangerous: that holding it is sufficient to use it. Under DPoP (RFC 9449) the client generates a key pair, and the authorization server records the SHA-256 thumbprint of the public key inside the access token, in the `jkt` member of the `cnf` confirmation claim for a JWT. Every request then carries a short-lived DPoP proof JWT (`typ: "dpop+jwt"`) whose `jwk` header holds the public key and whose claims pin it to this exact call: `htm` and `htu` fix the method and URI, `ath` hashes the access token being presented, and `jti` makes the proof single-use. An attacker who lifts the token from a log or a proxy now has an object they cannot present, because they cannot sign a matching proof. The resource server's job is four checks: verify the proof signature, extract the key from `jwk`, confirm it matches the token's `cnf.jkt`, and confirm `ath` hashes the token actually presented. Skipping the third check is the failure that makes the whole scheme decorative, since the attacker just attaches their own proof. Spring Security's resource server runs all four, plus `htm`/`htu`/`iat`, through `DPoPProofJwtDecoderFactory`, and enforces single-use `jti` with a replay cache that must be shared across pods and, from 7.1.1 / 7.0.7, rejects proofs when full rather than evicting old `jti`s (CVE-2026-41707).

**Q: When is DPoP not worth it?**
**Short:** When the private key is no harder to steal than the token — a browser SPA holding the key in JavaScript gains little for a per-request signature.

When the key is as stealable as the token it protects. DPoP costs a signature on every client request and a verification on every server request, and it buys security only to the extent that the private key is harder to exfiltrate than the access token was. A mobile app with a hardware-backed keystore gets a real win: the key cannot leave the device, so a stolen token is inert. A browser SPA holding the key in JavaScript gets much less — the same XSS that reaches the token usually reaches the key, and you have paid the per-request cost for a smaller improvement than the ceremony suggests. So use it where token theft is the realistic attack and the platform can protect a key: payment APIs, admin surfaces, and anything an autonomous agent calls on a user's behalf. Elsewhere, short access-token expiry plus refresh-token rotation is the cheaper control. Mutual TLS is the stronger sender-constraining option when you can run the certificate lifecycle; DPoP is the one that works without one.

**Q: Is OAuth 2.1 a published standard, and what does it actually change?**
**Short:** It is still an IETF draft, not an RFC; it removes implicit and ROPC, mandates PKCE, and requires exact-match redirect URIs.

It is a draft (`draft-ietf-oauth-v2-1-17`, 2026-10-31, IESG state "I-D Exists", with no assigned RFC number), so "OAuth 2.1 compliant" means following a draft's guidance, not conforming to a ratified standard. That precision matters in an interview because the substance is nonetheless real: OAuth 2.1 consolidates OAuth 2.0 with the security best-current-practice work that followed it, and almost every clause is already published elsewhere, notably in RFC 9700. The concrete changes are the **removal of the implicit grant** and of **resource owner password credentials**, **PKCE required** for authorization-code clients rather than merely recommended for public ones, **exact string matching of redirect URIs** with no wildcards or prefix matching, and a prohibition on carrying bearer tokens in query strings. The practical test is simple: if your grant table lists only authorization code (with PKCE), client credentials, refresh token and device code, and your redirect-URI comparison is a string equality check, you are already there.

---

## 13. Best Practices

1. Always use RS256 (asymmetric) in production microservices; never share the signing key with Resource Servers.
2. Validate issuer (iss), audience (aud), and expiry (exp) on every request. Never skip aud validation.
3. Keep access token expiry between 5 and 15 minutes. Adjust based on your tolerance for stolen-token risk windows.
4. Implement refresh token rotation with token family tracking. Detect reuse and revoke all sessions in the family on detection.
5. Store the JWT in an httpOnly, Secure, SameSite=Strict cookie for browser clients. Never use localStorage for security-sensitive apps.
6. Never embed PII (names, emails, SSNs) or secrets in JWT claims. The payload is only encoded, not encrypted.
7. Include a `jti` (JWT ID) claim for audit logging and optional revocation via a compact blacklist (store only jti, not the full token).
8. Configure clock skew tolerance (60 seconds is a reasonable value) to prevent false rejections from minor time drift between servers.
9. Use Spring Authorization Server for new Authorization Server implementations, or delegate to a managed provider (Keycloak, Auth0, Okta) and run only resource servers yourself. Run Spring Security 7.1.1+ (or 7.0.7+), or replace the default consent page with your own via `authorizationEndpoint(c -> c.consentPage(...))`: the default page renders request values without HTML encoding before those versions (CVE-2026-47877).
10. Rotate JWKS keys periodically (every 90 days). Use the `kid` header parameter in the JWT header so JWKS consumers can identify which key to use.
11. Monitor token introspection / JWKS fetch latency. A slow auth server is a denial-of-service vector on your authentication pipeline.
12. For the client credentials flow in internal services, cache the access token and reuse it until it is close to expiry. Do not request a new token for every API call.

---

## 14. Case Study

### Scenario: Multi-Tenant SaaS API Secured with JWT + OAuth2 Resource Server

**Context.** A B2B SaaS platform serves 4,000 tenant organizations through a shared API fleet handling **50,000 requests/sec** at peak. Every request carries a bearer JWT issued by a central Authorization Server. Tokens are signed with **RS256** (asymmetric): the AS holds the private key, every resource-server pod validates using the public key fetched from the JWKS endpoint and cached locally for **1 hour**. Refresh tokens use rotation with a Redis-backed revocation list. Access token TTL: 10 minutes. Refresh token TTL: 12 hours, single-use.

### Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    as["Authorization Server (Keycloak)\nsigns JWT with RSA private key (RS256)\npublishes /.well-known/jwks.json\npublic keys, rotated quarterly"]
    pod1["API pod\nJWKS cache 1h,\nchecks the JWT itself"]
    pod2["API pod\nJWKS cache 1h,\nchecks the JWT itself"]
    podn["60 pods in total\n50k rps"]
    redis@{ icon: "logos:redis", form: "square", label: "Redis<br/>revoke list", pos: "b", h: 44 }
    rot["Revocation\nrefresh-token rotation,\njti list (SETEX)"]

    as --> pod1
    as --> pod2
    as --> podn
    pod1 --> rot
    pod2 --> rot
    podn --> rot
    rot --> redis

    class as frozen
    class pod1,pod2,podn train
    class rot mathOp
```

### Resource Server Configuration

```java
@Configuration
@EnableWebSecurity
public class ResourceServerConfig {

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())               // stateless API, no cookies for API path
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/actuator/health").permitAll()
                .anyRequest().authenticated())
            .oauth2ResourceServer(oauth -> oauth
                .jwt(jwt -> jwt.jwtAuthenticationConverter(converter())));
        return http.build();
    }

    private JwtAuthenticationConverter converter() {
        JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
        roles.setAuthoritiesClaimName("roles");          // custom claim, not "scope"
        roles.setAuthorityPrefix("ROLE_");               // roles=["admin"] -> ROLE_admin
        JwtAuthenticationConverter c = new JwtAuthenticationConverter();
        c.setJwtGrantedAuthoritiesConverter(roles);
        return c;
    }
}
```

```yaml
spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://auth.example.com/realms/saas   # drives JWKS + iss validation
          # JWKS cached 1h by the "jwks" cache below; rotated keys discovered on kid miss
```

The decoder keeps the JWK Set in a Spring `Cache` named `jwks`, because the built-in in-memory cache holds it for only 5 minutes. Tenant isolation is enforced with a validator that asserts the `tenant_id` claim matches the routed tenant:

```java
@Bean
CacheManager cacheManager() {
    CaffeineCacheManager manager = new CaffeineCacheManager("jwks");
    manager.setCaffeine(Caffeine.newBuilder().expireAfterWrite(Duration.ofHours(1)));
    return manager;
}

@Bean
JwtDecoder tenantAwareDecoder(OAuth2ResourceServerProperties props, CacheManager cacheManager) {
    NimbusJwtDecoder decoder = NimbusJwtDecoder.withIssuerLocation(props.getJwt().getIssuerUri())
        .cache(cacheManager.getCache("jwks"))   // overrides the 5-minute default
        .build();
    OAuth2TokenValidator<Jwt> withDefaults =
        JwtValidators.createDefaultWithIssuer(props.getJwt().getIssuerUri()); // checks exp + iss
    OAuth2TokenValidator<Jwt> tenant = jwt ->
        jwt.getClaimAsString("tenant_id") != null
            ? OAuth2TokenValidatorResult.success()
            : OAuth2TokenValidatorResult.failure(
                new OAuth2Error("missing_tenant", "tenant_id claim required", null));
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(withDefaults, tenant));
    return decoder;
}
```

### Metrics

- Token validation latency: **0.4ms p50, 0.9ms p99** (pure crypto, JWKS cached, zero network on hot path).
- JWKS endpoint load: **~1 request/pod/hour** = 60 req/hr total against the AS, instead of 50k/sec.
- Refresh-token Redis revocation lookup: **0.3ms** (SISMEMBER on revoked-jti set).
- Quarterly key rotation: zero downtime — old `kid` retained 24h, decoder refetches JWKS on unknown `kid`.

**Put simply.** "Caching the public keys converts a per-request call to the authorization server into a per-pod-per-hour one — the load on the auth server stops scaling with traffic entirely and starts scaling with fleet size instead."

This is the single reason local JWT validation beats token introspection at scale. Introspection asks the auth server about every request; JWKS caching asks it about every *key rotation*.

| Symbol | What it is |
|--------|------------|
| JWKS | The auth server's public keys, fetched over HTTP and cached in the pod |
| `kid` | Key id in the token header; a miss triggers a JWKS refetch, which is how rotation stays seamless |
| introspection | The alternative: one network call to the AS per incoming request |
| cache TTL | 1 hour here — sets the refetch rate, independent of request volume |
| 60 pods | The fleet. The only thing AS load now scales with |

**Walk one example.** Compare the two designs at the stated 50k req/sec:

```
  Introspection (one AS call per request):
    50,000 req/sec x 3,600 sec = 180,000,000 AS calls per hour

  Local validation with a 1-hour JWKS cache:
    60 pods x 1 fetch/hour     =          60 AS calls per hour

  Reduction: 180,000,000 / 60 = 3,000,000x

  And the hot path loses its network hop entirely:
    introspection  ~5-20 ms   (network round-trip to the AS)
    local verify     0.4 ms p50 / 0.9 ms p99   (pure crypto, in-process)
```

The measured 0.4 ms p50 is achievable only because nothing on that path touches the network. Add one introspection call and validation latency is dominated by the AS round-trip, the AS becomes a hard availability dependency of every API call, and its capacity has to be provisioned against your peak traffic rather than your pod count.

**Why the `kid`-miss refetch is what makes this safe.** A 1-hour cache would normally mean up to an hour of downtime after an emergency key rotation, since pods would keep rejecting tokens signed by the new key. Refetching JWKS on an unrecognized `kid` collapses that to a single request's latency: the first token bearing the new `kid` triggers one fetch, and every subsequent token validates from cache. That is why the old `kid` only needs to be retained for 24 hours rather than indefinitely — the fleet converges on the new key within one request of seeing it.

### Pitfalls

**Pitfall 1 — Symmetric HS256 key leaked in the config repo.**
```yaml
# BROKEN: HS256 shared secret committed to Git; anyone with repo read access can forge tokens
spring.security.oauth2.resourceserver.jwt.secret-key: c3VwZXItc2VjcmV0LWtleQ==
```
```yaml
# FIXED: RS256 asymmetric — resource servers only ever hold the PUBLIC key; private key never leaves the AS
spring.security.oauth2.resourceserver.jwt.issuer-uri: https://auth.example.com/realms/saas
```

**Pitfall 2 — `exp` claim not validated, tokens valid forever.**
```java
// BROKEN: replacing the default validator dropped the timestamp check
decoder.setJwtValidator(new JwtIssuerValidator(issuer)); // no exp validation -> stolen tokens never expire
```
```java
// FIXED: compose with the framework default which includes JwtTimestampValidator (exp + nbf)
decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
    JwtValidators.createDefaultWithIssuer(issuer), tenantValidator));
```

**Pitfall 3 — Storing the JWT in `localStorage` (XSS exfiltration risk).**
```javascript
// BROKEN: any injected script can read localStorage and steal the bearer token
localStorage.setItem("access_token", token);
```
```java
// FIXED: server sets the token in an HttpOnly, Secure, SameSite cookie — unreadable by JS
ResponseCookie cookie = ResponseCookie.from("access_token", jwt)
    .httpOnly(true).secure(true).sameSite("Strict").path("/").maxAge(Duration.ofMinutes(10)).build();
response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
```

### Interview Q&A

**Why RS256 over HS256 for a multi-service fleet?** RS256 is asymmetric: only the Authorization Server holds the private signing key, while every resource server validates with the public key. A leaked public key cannot forge tokens. HS256 uses one shared secret for both signing and validation, so every service that can validate can also forge, and the secret must be distributed to every pod.

**How does a resource server validate a token without calling the AS on every request?** It fetches the JWKS (public keys) once and caches them locally, here for one hour. Validation is pure local crypto plus claim checks (signature, `exp`, `iss`, audience, custom claims), so the hot path makes zero network calls and runs in under 1ms.

**What happens during key rotation if a pod has a stale JWKS cache?** When a token arrives with a `kid` not present in the cache, Nimbus triggers a forced JWKS refetch. Retaining the old key for an overlap window (24h here) means tokens signed before rotation keep validating until they naturally expire.

**Why is refresh-token rotation with a revocation list necessary?** Refresh tokens are long-lived and high-value. Single-use rotation issues a new refresh token on each use and revokes the old one; if a stolen token is replayed, the reuse is detected and the whole token family is revoked via the Redis revocation set, limiting blast radius.

**How do you enforce tenant isolation with shared JWT infrastructure?** Embed a `tenant_id` claim in the token and add a custom `OAuth2TokenValidator` that rejects tokens whose tenant claim does not match the routed tenant. This prevents a valid token for tenant A from being replayed against tenant B's data.

**Why disable CSRF for this API but not for a cookie-based browser app?** CSRF protection guards against the browser auto-attaching credentials (cookies) to forged cross-site requests. A pure bearer-token API where the client explicitly sets the Authorization header is not vulnerable. Once you move the token into an HttpOnly cookie, CSRF protection must be re-enabled for the cookie-authenticated paths.

---

**Additional war stories and interview Q&As:**

**Pitfall: JWT validated by signature but audience claim ignored.**

```java
// BROKEN: resource server validates signature + expiry only
// Any service's token works on any other service (confused deputy)
@Bean
public JwtDecoder jwtDecoder() {
    return NimbusJwtDecoder.withPublicKey(rsaPublicKey).build();
    // No audience validation — token for "orders-service" works on "payment-service"!
}

// FIX: validate audience claim — each service accepts only its own audience
@Bean
public JwtDecoder jwtDecoder(@Value("${app.issuer}") String issuer) {
    NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(rsaPublicKey).build();
    // createDefault() covers typ, exp and nbf but NOT iss — use the WithIssuer variant
    OAuth2TokenValidator<Jwt> validator = new DelegatingOAuth2TokenValidator<>(
        JwtValidators.createDefaultWithIssuer(issuer),
        new JwtClaimValidator<>("aud",
            aud -> aud != null && aud.contains("payment-service"))
    );
    decoder.setJwtValidator(validator);
    return decoder;
}
```

**Pitfall: Refresh token rotation race condition with multiple tabs.**

```java
// BROKEN: user opens 3 tabs, all detect token expiry simultaneously
// Tab 1 refreshes → server rotates refresh token → old token invalidated
// Tabs 2 and 3 present the now-invalid old refresh token → forced logout
// User loses all sessions unexpectedly

// FIX: refresh token grace window (accept old token for 30s after rotation)
// Server stores: {old_token_hash, new token pair (encrypted), rotated_at}
// During grace window, old token is accepted and returns the new token
// After grace window, old token is rejected (compromised signal)

public TokenPair refresh(String refreshToken) {
    TokenRecord record = refreshTokenRepo.findByToken(refreshToken)
        .orElseThrow(() -> new InvalidTokenException("Token not found or revoked"));

    if (record.isRotated() &&
        record.getRotatedAt().plusSeconds(30).isAfter(Instant.now())) {
        // Grace window: return the already-rotated new token pair
        return record.getNewTokenPair();
    } else if (record.isRotated()) {
        // Outside grace window with old token = potential replay attack
        // If this method is @Transactional, it needs noRollbackFor = SecurityException.class
        revokeAllUserTokens(record.getUserId());
        throw new SecurityException("Potential token replay detected — all sessions revoked");
    }

    return rotateToken(record);
}
```

<!-- clip three-tabs-one-refresh-token -->

**Token revocation via Redis:**

```java
// Stateless JWT problem: token is valid until expiry even after logout
// FIX: maintain a Redis blocklist with TTL matching token expiry

@Component
public class JwtBlocklist {
    private final RedisTemplate<String, String> redis;

    public void block(String jti, Duration ttl) {
        redis.opsForValue().set("jwt:blocked:" + jti, "1", ttl);
    }

    public boolean isBlocked(String jti) {
        return Boolean.TRUE.equals(redis.hasKey("jwt:blocked:" + jti));
    }
}

// In JwtDecoder customizer or SecurityFilterChain:
// After decoding JWT, check: if (blocklist.isBlocked(jwt.getId())) throw 401
```

**Additional interview Q&As:**

**How do you implement fine-grained authorization beyond role-based access?** Use Spring Security method security with `@PreAuthorize` and Spring Expression Language to check ownership or resource-level permissions: `@PreAuthorize("@permissionEvaluator.canAccess(authentication, #orderId, 'READ_ORDER')")`. Implement a custom `PermissionEvaluator` that resolves the permission check against a policy store (database, OPA, Casbin). This keeps authorization logic out of business code.

**What is PKCE and why is it required for public clients?** PKCE (Proof Key for Code Exchange) prevents authorization code interception attacks. A public client (mobile app, SPA) generates a random `code_verifier` and sends its SHA-256 hash (`code_challenge`) in the authorization request. The token endpoint verifies the original `code_verifier` — an attacker who intercepts the authorization code cannot exchange it without the `code_verifier` that never left the legitimate client. Spring Authorization Server supports PKCE natively; RFC 9700, the OAuth 2.0 Security Best Current Practice, makes PKCE a MUST for public clients and a RECOMMENDED for confidential ones.

**How do you propagate the JWT to downstream microservices?** Use a `WebClient` `ExchangeFilterFunction` (or Feign `RequestInterceptor`) that reads the current `SecurityContext`, extracts the Bearer token, and adds it to the outbound `Authorization` header. Never store the token in a thread-local that spans reactive pipelines — in WebFlux, use `ReactiveSecurityContextHolder` and read the token in a `.flatMap` operator.

---

## Related / See Also

- [Spring Security Architecture](../spring_security_architecture/spring_security_architecture.md) — FilterChainProxy
- [Spring Session](../spring_session/spring_session.md): the stateful alternative to stateless JWTs (Principal path)
- [Case Study: OAuth2 Authorization Server](../case_studies/design_oauth2_authorization_server.md) — PKCE, rotation
- [Case Study: Multi-Tenant API](../case_studies/design_multitenant_api.md) — tenant isolation via JWT
- [Auth & Authorization Systems](../../backend/auth_and_authorization_systems/auth_and_authorization_systems.md) — OAuth2/OIDC flows and token revocation at the systems level
- [Security & Auth (HLD)](../../hld/security_and_auth/security_and_auth.md) — authn/authz tradeoffs in distributed system design
