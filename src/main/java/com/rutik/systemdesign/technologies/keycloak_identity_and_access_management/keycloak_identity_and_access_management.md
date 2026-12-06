# Keycloak Identity and Access Management

> **Version anchor (2026-12-06).** **Keycloak 26.8.2** (released **2026-11-05**) is the current
> patch release of **Keycloak 26.8.0**, which shipped on **2026-10-01**. The project ships a
> feature release on the 26.x line every few months and patch releases in between. The 26.x
> releases this page leans on: **26.0** made Organizations supported and persisted user
> sessions to the database by default, **26.1** made `jdbc-ping` the default cluster transport,
> **26.2** made standard token exchange (RFC 8693) supported, **26.4** made DPoP, passkeys and
> FAPI 2 Final supported, **26.6** made federated client authentication and the JWT
> authorization grant supported, and **26.8** made multi-cluster v2 (the `stateless` feature),
> SCIM and client secret rotation supported and added token exchange delegation for AI agents
> as a preview. Version-gated behavior is tagged inline as `[26.2]`, `[26.8 preview]` and so
> on. Anything untagged holds across the 26.x line.

Keycloak is an open-source identity and access management server: one Java process that is
an OpenID Connect and OAuth 2.0 authorization server, a SAML 2.0 identity provider, an
identity broker for external providers, a user store with LDAP and Kerberos federation, and
the admin plane for all of it. This page does not restate OAuth 2.0 and OIDC protocol theory,
which belongs to
[auth and authorization systems](../../backend/auth_and_authorization_systems/auth_and_authorization_systems.md)
and [security and auth](../../hld/security_and_auth/security_and_auth.md). It does not restate
secrets management, which belongs to [HashiCorp Vault](../hashicorp_vault/hashicorp_vault.md),
or Spring's client and resource-server wiring, which belongs to
[Spring Security JWT and OAuth](../../spring/spring_security_jwt_oauth/spring_security_jwt_oauth.md).
It goes deep on what only Keycloak owns: realms, flows, sessions and their caches, token
exchange, Organizations, the Operator, and how the product now issues tokens to workloads
and agents as well as people.

---

## 1. Concept Overview

### What one Keycloak server does

A login looks like one feature. Keycloak splits it into five jobs, and most production
problems come from mixing two of them up.

| Job | What Keycloak does | Standard |
|---|---|---|
| **Authorization server** | Issues access, refresh and ID tokens to clients | OAuth 2.0, OIDC, RFC 8693 token exchange, RFC 7523 JWT grant, RFC 8628 device grant, CIBA, DPoP |
| **Identity provider** | Asserts a user's identity to service providers | SAML 2.0, OIDC |
| **Identity broker** | Sends the user to an external provider (Google, Entra ID, another SAML IdP) and maps the result to a local user | OIDC, SAML, social providers |
| **User store and federation** | Stores users and credentials, or reads them from LDAP, Active Directory or Kerberos | LDAP, SPNEGO, custom User Storage SPI |
| **Admin plane** | Admin console, Admin REST API, events, fine-grained admin permissions | Keycloak REST API, SCIM `[26.8]` |

Brokering and federation sound alike and are different mechanisms. **Brokering** hands the
whole authentication step to another identity provider and receives a token or assertion
back. **Federation** keeps authentication inside Keycloak and only looks up the user record
and checks the password against an external directory. An Entra ID login button is
brokering. An LDAP-backed username and password form is federation.

### Vendor, licence and governance

Keycloak started at Red Hat (JBoss) and is Apache 2.0 licensed. It joined the CNCF as an
**incubating** project on **2023-04-10** and is still incubating. Red Hat ships a downstream,
separately supported distribution called the **Red Hat build of Keycloak**, the successor of
Red Hat Single Sign-On. The upstream server runs on **Quarkus**. The older WildFly-based
distribution is gone, so any guide that edits `standalone.xml` describes a product that no
longer ships.

### Where Keycloak sits next to its neighbours

| System | What it issues | Who it is for | Runs where |
|---|---|---|---|
| **Keycloak** | OIDC/OAuth tokens and SAML assertions | Humans, services, agents | Self-hosted |
| **Okta, Auth0, Microsoft Entra ID** | The same token types | The same audiences | Vendor SaaS |
| **HashiCorp Vault** | Secrets, dynamic credentials, certificates | Workloads | Self-hosted or HCP |
| **SPIFFE / SPIRE** | X.509 and JWT SVIDs (workload identity documents) | Workloads | Self-hosted |
| **Open Policy Agent, OpenFGA** | Authorization decisions, not tokens | Any caller | Self-hosted |

Keycloak and Vault meet at workload identity. Vault answers "give this workload a database
password". Keycloak answers "give this workload or user an OAuth token that an API will
accept". Since `[26.6]` Keycloak accepts a SPIFFE JWT SVID or a Kubernetes service account
token as client authentication, so a workload can get a Keycloak token with no stored client
secret. See §6.8 and
[workload identity and the end of stored secrets](../hashicorp_vault/workload_identity_and_the_end_of_stored_secrets.md).

---

## 2. Intuition

**One-line analogy.** A Keycloak realm is a passport office. The SSO session is the passport
it keeps on file. Each access token is a short-lived visa stamped for one destination, and the
destination checks the stamp without phoning the office.

**Mental model.** Two kinds of state live in two places. Keycloak holds **sessions**: the SSO
session (a cookie in the browser that points at a server-side record) and one client session
per application. Applications hold **tokens**: signed JWTs that an API validates offline with
the realm's public keys from the JWKS endpoint. The session is revocable at once. The access
token is not. It stays valid until it expires, whatever happens to the session behind it.

**Why it matters.** Almost every Keycloak design argument is about the gap between those two
kinds of state. The access token lifespan (5 minutes by default) is the longest time a
disabled user keeps API access. The SSO session lifetime (30 minutes idle, 10 hours max by
default) decides how often a user types a password. Refresh tokens bridge the two, and every
refresh is a database and cache operation on Keycloak.

**Key insight.** Keycloak is a stateful service that issues stateless credentials. Scale and
availability work is about the stateful half: sessions, caches and the database. Security work
is about the stateless half: token lifetimes, audiences, signing keys and what goes into
the claims.

---

## 3. Core Principles

1. **The realm is the isolation boundary.** Users, clients, roles, signing keys, flows and
   identity providers all belong to one realm. Two realms share nothing but the server
   process. The `master` realm exists to administer the server and should hold no application
   users.
2. **Clients, not applications, are the security principal.** A client is a registration that
   can ask for tokens. One application can have several clients (a public SPA client and a
   confidential backend client) and each has its own redirect URIs, scopes and secrets.
3. **Client scopes and protocol mappers decide what a token says.** A token carries only the
   claims that the client's default and requested optional client scopes map into it. Token
   size, audience and role leakage are all configured here.
4. **Authentication is a configurable flow, not code.** A flow is a tree of executions
   (authenticators, sub-flows, conditions) with requirement levels. Step-up, passkeys,
   identity-first login and organization routing are flow changes.
5. **The database is the source of truth.** Since `[26.0]` user sessions persist to the
   database by default. The embedded Infinispan caches hold copies. With `stateless` `[26.8]`
   even login failures and authentication sessions live in the database.
6. **Access tokens are not revocable in practice.** Logout ends the session. Introspection
   sees that. A resource server that validates JWTs offline does not, until the token expires.
7. **Everything extends through SPIs.** Authenticators, user storage, event listeners,
   protocol mappers, password hashing and themes are Service Provider Interfaces. A custom
   provider is a JAR in `providers/` followed by `kc.sh build`.

---

## 4. Types / Architectures / Strategies

### 4.1 The object model

| Object | Scope | What it is |
|---|---|---|
| Realm | Server | Isolation boundary with its own keys, users, clients and settings |
| Client | Realm | A registration that requests tokens. Confidential (has credentials) or public (SPA, mobile, CLI) |
| Client scope | Realm | A named bundle of protocol mappers and role scope. Default scopes always apply, optional scopes apply when requested |
| Protocol mapper | Client or client scope | Maps a user attribute, role, group or constant into a token claim or SAML attribute |
| Role | Realm or client | A named permission. Composite roles contain other roles |
| Group | Realm | A tree of users that inherit role mappings and attributes |
| User | Realm | Local record, or a record linked to a federation provider or a brokered identity |
| Identity provider | Realm | An external OIDC, SAML or social provider for brokering |
| User federation provider | Realm | LDAP, Kerberos or a custom User Storage SPI |
| Organization `[26.0]` | Realm | A tenant inside a realm: members, internet domains, linked identity providers, groups `[26.6]` |
| Authentication flow | Realm | Ordered tree of executions for browser, direct grant, registration, reset credentials, client authentication, first broker login |
| Required action | Realm | A step forced on a user after login: verify email, configure OTP, update password, accept terms |
| Client policy | Realm | Conditions plus executors that enforce rules on clients and requests, used for FAPI and DPoP enforcement |

### 4.2 The process

One Keycloak node is one Quarkus JVM:

| Port | Default | Serves |
|---|---|---|
| HTTPS | 8443 | Login pages, OIDC and SAML endpoints, admin console, Admin REST API |
| HTTP | 8080 | The same, only when `http-enabled=true` (TLS terminated at a proxy) |
| Management | 9000 | `/health/ready`, `/health/live`, `/metrics` (since 25, off the public port) |

Inside the node, embedded **Infinispan** holds local caches (`realms`, `users`,
`authorization`, `keys`, `crl`), one replicated cache (`work`, which carries invalidation
messages) and distributed caches (`authenticationSessions`, `sessions`, `clientSessions`,
`offlineSessions`, `offlineClientSessions`, `loginFailures`, `actionTokens`). Nodes find each
other through JGroups. The default stack `[26.1]` is `jdbc-ping`, which uses the Keycloak
database itself for discovery, so a cluster needs no multicast and no Kubernetes API access.

### 4.3 Deployment topologies

| Topology | Shape | State | Status |
|---|---|---|---|
| Development | `kc.sh start-dev`, one node | Local cache, dev-file database | Never for production |
| Single cluster | N nodes in one Kubernetes cluster or VM group, spread across availability zones | Embedded Infinispan plus one database | Supported default |
| Multi-cluster v2 `[26.8]` | Two or more clusters sharing one database, `--features=stateless` | Database is the truth. User entities are not cached. Invalidation between clusters through a database outbox table | Supported |
| Multi-cluster v1 | Clusters plus an external Infinispan cluster, `--features=multi-site` | External Infinispan holds sessions | Deprecated in 26.8 |

### 4.4 The grants it serves

| Grant | Use | Note |
|---|---|---|
| Authorization code + PKCE | Browser and native apps | The default for every interactive client |
| Client credentials | Service to service | Client authenticates with secret, signed JWT, mTLS, or a federated token `[26.6]` |
| Refresh token | Renew access without login | Optional rotation with "Revoke Refresh Token" |
| Device authorization (RFC 8628) | TVs, CLIs | User approves on a second device |
| CIBA | Decoupled approval | Bank-style push approval |
| Token exchange (RFC 8693) | Swap one token for another | Standard V2 supported since `[26.2]` |
| JWT authorization grant (RFC 7523) | Trade an external JWT for a Keycloak token | Supported since `[26.6]` |
| Resource owner password | Legacy only | Removed from OAuth 2.1. Bypasses MFA and brokering |

---

## 5. Architecture Diagrams

```mermaid
flowchart LR
    classDef client fill:#3d4451,stroke:#61afef,color:#e6e6e6
    classDef ctrl fill:#3d4451,stroke:#c678dd,color:#e6e6e6
    classDef store fill:#3d4451,stroke:#e5c07b,color:#e6e6e6
    classDef ext fill:#3d4451,stroke:#56b6c2,color:#e6e6e6

    B(["Browser"]):::client --> LB(["Proxy / Ingress"]):::client
    APP(["App backend"]):::client --> LB
    LB --> K1
    LB --> K2
    subgraph KC["Keycloak cluster"]
        K1(["Node 1<br/>Infinispan"]):::ctrl
        K2(["Node 2<br/>Infinispan"]):::ctrl
    end
    K1 <-->|"JGroups"| K2
    K1 --> DB[("PostgreSQL<br/>source of truth")]:::store
    K2 --> DB
    K1 --> LDAP(["LDAP / AD<br/>federation"]):::ext
    K1 --> IDP(["External IdP<br/>brokering"]):::ext
    API(["Resource API"]):::client -.->|"JWKS, cached"| LB
```

*The proxy forwards to any node. Nodes share distributed caches over JGroups and persist
sessions to the database. A resource API fetches the realm's JWKS once and validates every
token offline after that.*

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as App
    participant K as Keycloak
    participant R as API
    U->>A: GET /dashboard
    A->>U: 302 to /auth with PKCE challenge
    U->>K: authorization request
    K->>K: no SSO cookie, run browser flow
    K->>U: login form
    U->>K: credentials, then OTP
    K->>K: create SSO session and client session
    K->>U: 302 back with code, set SSO cookie
    U->>A: callback with code
    A->>K: POST /token with code and PKCE verifier
    K->>A: access, refresh and ID tokens
    A->>R: request with Bearer access token
    R->>R: verify signature, exp, aud with cached JWKS
```

*The second app the user opens skips the login form: the SSO cookie finds the existing SSO
session, and Keycloak only creates a new client session.*

```mermaid
sequenceDiagram
    participant F as Frontend client
    participant G as Gateway client
    participant K as Keycloak
    participant O as Orders API
    F->>G: Bearer token, aud includes gateway
    G->>K: token exchange, subject_token, audience orders-api
    K->>K: check gateway is in token aud, apply client policies
    K->>G: new access token, aud orders-api only
    G->>O: Bearer narrowed token
```

*Standard token exchange V2 `[26.2]`: the gateway must be a confidential client and must
appear in the subject token's audience. The new token keeps the user's identity and is
narrowed to one audience.*

```mermaid
flowchart LR
    classDef ctrl fill:#3d4451,stroke:#c678dd,color:#e6e6e6
    classDef store fill:#3d4451,stroke:#e5c07b,color:#e6e6e6
    classDef client fill:#3d4451,stroke:#61afef,color:#e6e6e6

    GLB(["Global load balancer"]):::client --> C1
    GLB --> C2
    subgraph S1["Site A cluster"]
        C1(["Keycloak nodes<br/>cluster-name a"]):::ctrl
    end
    subgraph S2["Site B cluster"]
        C2(["Keycloak nodes<br/>cluster-name b"]):::ctrl
    end
    C1 --> DB[("Shared database<br/>sessions, login failures,<br/>outbox table")]:::store
    C2 --> DB
```

*Multi-cluster v2 `[26.8]`: no external Infinispan. Each cluster needs a unique
`--cache-embedded-cluster-name`, and the database carries both the state and the cross-cluster
invalidation messages, so its replication design decides the failover story.*

---

## 6. How It Works - Detailed Mechanics

### 6.1 Starting a production node

Keycloak separates **build options** (features, database vendor, enabled providers) from
**runtime options** (hostnames, credentials, cache sizes). `kc.sh build` bakes the build
options into an optimized server image. `kc.sh start --optimized` then skips that work at boot.
A container image built this way starts in seconds, and a changed build option needs a new
image.

```properties
# conf/keycloak.conf  (runtime and build options, one file)
db=postgres                               # build option: database vendor
db-url=jdbc:postgresql://pg:5432/keycloak
db-username=keycloak
db-password=${KC_DB_PASSWORD}             # from env, never in the file

hostname=https://login.example.com        # full URL fixes the issuer (iss) claim
proxy-headers=xforwarded                  # trust X-Forwarded-* from the ingress only
http-enabled=true                         # TLS ends at the proxy

health-enabled=true                       # /health/* on management port 9000
metrics-enabled=true                      # /metrics on management port 9000

cache=ispn                                # production default. start-dev forces local
cache-stack=jdbc-ping                     # default since 26.1, discovery through the DB
```

```bash
# Build once in the image, then start optimized on every pod
/opt/keycloak/bin/kc.sh build
/opt/keycloak/bin/kc.sh start --optimized
```

`hostname` is the option that matters most in that file. The value becomes the `iss` claim
of every token. A resource server compares `iss` with its configured issuer URL. If the proxy
headers are wrong, or `hostname` is missing, Keycloak builds the issuer from the request,
and the same token reads `http://10.0.3.7:8080/realms/acme` on one path and
`https://login.example.com/realms/acme` on another.

### 6.2 Session and token timeouts: the defaults and the arithmetic

These are the realm defaults in the Keycloak source (`Constants.java`):

| Setting | Default | What it bounds |
|---|---|---|
| Access Token Lifespan | 5 minutes | How long an API accepts a token after logout or disable |
| Access Token Lifespan For Implicit Flow | 15 minutes | Legacy implicit flow only |
| SSO Session Idle | 30 minutes | Inactivity before the user must log in again |
| SSO Session Max | 10 hours | Absolute session length, activity or not |
| Offline Session Idle | 30 days | Inactivity before an offline token dies |
| Offline Session Max | 60 days | Only enforced when "Offline Session Max Limited" is on |
| Client Login Timeout | 1 minute | Time to redeem an authorization code |
| Login Timeout | 30 minutes | Time to finish the whole login |
| Login Action Timeout | 5 minutes | Time for one step, such as entering an OTP |
| Revoke Refresh Token | Off | Refresh token rotation. When on, each refresh token works once (Max Reuse 0) |

The refresh token's own expiry is the earliest of the SSO session idle and max limits and any
client session limits. A client can override Access Token Lifespan and set shorter Client
Session Idle and Max values in its advanced settings, never longer than the realm's SSO
limits.

The arithmetic that drives load: with a 5-minute access token, an active SPA user refreshes
about 12 times an hour. Ten thousand concurrent active users produce about 33 refreshes per
second. Raise the lifespan to 60 minutes and the refresh rate falls by 12x, but a disabled
employee keeps API access for up to an hour. That trade is the main token-lifetime decision,
and it is a security decision, not a performance setting.

### 6.3 Persistent sessions and the caches

Since `[26.0]` every user session, online or offline, writes to the database. The embedded
`sessions` and `offlineSessions` caches keep up to **10,000 entries per node** each by default
and load the rest on demand. Three consequences:

- A full cluster restart no longer logs everyone out, which was the main pain of the older
  in-memory model.
- Every login, refresh and logout is now a database write. The project's sizing guide budgets
  **1,400 write IOPS per 100 login, logout or refresh requests per second** on Aurora
  PostgreSQL.
- Memory per node stays flat as sessions grow, because the cache is capped. Raise
  `--cache-embedded-sessions-max-count` only if the database read rate for sessions shows
  up in profiles.

Volatile, memory-only user sessions are **deprecated since 26.8**. In 26.8 login failures also
move to the database by default, and the older in-memory behavior survives as the deprecated
`login-failures:v1`.

### 6.4 Authentication flows

The built-in **browser** flow is a tree. Each execution has a requirement: Required,
Alternative, Conditional or Disabled.

```text
browser (top-level flow)
├── Cookie                                   ALTERNATIVE  existing SSO session ends the flow
├── Kerberos                                 DISABLED     SPNEGO, for intranet AD
├── Identity Provider Redirector             ALTERNATIVE  kc_idp_hint skips straight to an IdP
├── Organization                             ALTERNATIVE  identity-first, routes by email domain
└── forms                                    ALTERNATIVE
    ├── Username Password Form               REQUIRED
    └── Browser - Conditional 2FA            CONDITIONAL
        ├── Condition - user configured      REQUIRED
        └── OTP Form / WebAuthn / passkey    ALTERNATIVE
```

Three flows cause most surprises:

- **First broker login** runs the first time a brokered identity arrives. It decides whether
  to create a new local user or link to an existing one with the same email. Linking on an
  email the external provider did not verify is an account-takeover path. Keep the default
  "confirm link and re-authenticate" steps unless the external provider is trusted to
  verify email.
- **Direct grant** backs the password grant. It skips browser-only steps, so it bypasses
  WebAuthn and most brokering. Disable it on every client that does not need it.
- **Step-up** maps flow levels to ACR values (Level of Authentication). A client asks for
  `acr_values=gold`. Keycloak runs only the conditions for levels the session has not reached
  yet, and records the level in the `acr` claim.

### 6.5 Tokens, keys and what goes into a claim

Each realm gets an RSA key provider at creation and signs tokens with **RS256** by default.
Resource servers fetch `/realms/{realm}/protocol/openid-connect/certs`, cache the JWKS, and
match the token's `kid` header to a key.

**Key rotation without an outage:**

1. Add a new RSA key provider with a higher priority than the current one. New tokens are
   now signed with the new key. The JWKS publishes both keys.
2. Set the old provider to **passive**. It no longer signs but still verifies, and the JWKS
   still lists it.
3. Wait longer than the longest token lifetime that the old key signed, which means the
   offline session max if offline tokens are in use, not only the access token lifespan.
4. Disable, then delete, the old provider.

Deleting the old key in step 1 invalidates every token and every refresh token at once, and
every user is logged out in the middle of their work.

**What goes into the token.** A client's token holds the claims mapped by its default client
scopes, plus the optional scopes it asked for in `scope`. Role claims include only roles in the
client's role scope. "Full Scope Allowed" is on by default for a new client, which puts every
realm role and every client role of the user into every token. Turn it off and map only the
roles the client needs. Use an **audience mapper** so `aud` names the APIs this token is for,
and make every API reject a token whose `aud` lacks it.

### 6.6 Token exchange: standard V2 against legacy V1

Keycloak has two implementations of RFC 8693, and they differ in ways that change security.

| Capability | Standard token exchange V2 `[26.2]` | Legacy token exchange V1 (preview) |
|---|---|---|
| Internal to internal | Supported, per RFC 8693 | Loose implementation |
| `subject_token_type` | Access token only | Access token, or JWT for external to internal |
| `requested_token_type` | Access token (default), refresh token, ID token | Access token, refresh token (default), SAML 2.0 assertion |
| `scope` | Optional client scopes of the requesting client, same as other grants | Scopes of the target client named in `audience` |
| `audience` | Several values allowed, narrows `aud` to those values | One value, token issued to that client |
| Public clients | Not allowed | Only for the client's own token |
| Authorization | Requester must be in the subject token's `aud`, plus client policies | Fine-grained admin permissions V1 |
| Sender-constrained tokens | DPoP and mTLS supported | Not supported |
| External to internal | Through the JWT authorization grant `[26.6]` | Preview |
| Impersonation | Not implemented | Preview |
| Delegation (`act` claim) | Preview through token exchange delegation `[26.8]` | Not supported |

The request a gateway sends to narrow a user's token to one downstream API:

```bash
curl -s https://login.example.com/realms/acme/protocol/openid-connect/token \
  -u gateway:${GATEWAY_SECRET} \
  -d grant_type=urn:ietf:params:oauth:grant-type:token-exchange \
  -d subject_token="${USER_ACCESS_TOKEN}" \
  -d subject_token_type=urn:ietf:params:oauth:token-type:access_token \
  -d requested_token_type=urn:ietf:params:oauth:token-type:access_token \
  -d audience=orders-api
```

The V2 `scope` rule is the trap for teams moving from V1. In V1, scopes came from the target
client, so exchange could only narrow. In V2, the requesting client's optional scopes apply,
so exchange can **add** scopes and audiences that the subject token did not have. If the
exchange must only narrow, add the `downscope-assertion-grant-enforcer` client policy.

### 6.7 Organizations

Organizations `[26.0]` model B2B tenants inside one realm instead of one realm per customer.
An organization has members, one or more internet domains, linked identity providers and,
since `[26.6]`, its own groups. With the Organization authenticator in the browser flow, the
login page asks for the email first, matches its domain to an organization, and redirects to
that organization's identity provider. The `organization` client scope puts the user's
organizations into the token as the `organization` claim.

`[26.7]` added the `manage-organizations`, `view-organizations` and `query-organizations`
realm roles so a support team can manage tenants without `manage-realm`. `[26.8]` lets one
identity provider link to several organizations, moves domain routing from the identity
provider to the domain entity, and makes new links **unmanaged** by default (existing links
migrate as managed).

Realm-per-tenant still has a place when tenants need different signing keys, different
password policies or a hard data boundary. It does not scale to thousands of tenants:
every realm adds cache entries, admin console load and per-realm configuration to manage.

### 6.8 Workload and agent identity

Keycloak issued tokens mostly to people and to services with stored client secrets. The 26.x
line added the pieces for workloads and AI agents to get tokens without a stored secret.

**Federated client authentication `[26.6]`.** An identity provider in the realm can
authenticate *clients*, not only users. A client can authenticate with a SPIFFE JWT SVID, a
Kubernetes service account token, or a token from an OIDC provider. A pod mounts a projected
service account token with the right audience and uses it as the client assertion:

```bash
curl -s https://login.example.com/realms/acme/protocol/openid-connect/token \
  --data-urlencode grant_type=client_credentials \
  --data-urlencode client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer \
  --data-urlencode client_assertion="$(cat /var/run/secrets/tokens/keycloak-aud-token)"
```

The Kubernetes API server is the issuer, Keycloak verifies the token against the cluster's
JWKS, and no client secret exists to leak or rotate.

**JWT authorization grant (RFC 7523) `[26.6]`.** A client trades a JWT from a trusted external
issuer for a Keycloak access token with
`grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer`. This covers the external to internal
case that V1 token exchange handled as a preview. `[26.7]` added experimental support for the
receiving side of the Identity Assertion JWT grant (ID-JAG), for cross-domain chains.

**Token exchange delegation `[26.8 preview]`.** A user consents to let a client act for them
through the `delegation:client:<client-id>` scope. The exchanged token carries an `act` claim
naming the acting client, so an API sees both "on behalf of Alice" and "acting: the
scheduling agent". Delegated tokens cannot reach the Admin API, standard token exchange
rejects subject tokens that already carry delegation claims, and a client policy can restrict
the `may_act` claim. This is the mechanism to reach for when an agent calls APIs for a user.
The agent should not hold the user's own token.

**MCP.** Keycloak documents itself as an authorization server for Model Context Protocol
servers from `[26.4]`. `[26.6]` added the OAuth Client ID Metadata Document as an experimental
feature, which lets an MCP client identify itself by a URL instead of pre-registration. See
[MCP security](../../llm/mcp_model_context_protocol/mcp_security.md) and
[agent identity and authorization](../../llm/llm_security/agent_identity_and_authorization.md).

### 6.9 The Operator and configuration as code

The Keycloak Operator manages two main resources: `Keycloak` (the server StatefulSet) and
`KeycloakRealmImport` (a one-shot realm import). `[26.8]` promoted the `KeycloakOIDCClient`
and `KeycloakSAMLClient` resources to preview.

```yaml
apiVersion: k8s.keycloak.org/v2beta1
kind: Keycloak
metadata:
  name: login
spec:
  instances: 3                       # spread across zones with topology spread rules
  db:
    vendor: postgres
    host: pg-primary
    usernameSecret: { name: keycloak-db, key: username }
    passwordSecret: { name: keycloak-db, key: password }
  hostname:
    hostname: https://login.example.com
  proxy:
    headers: xforwarded
  http:
    tlsSecret: login-tls
  update:
    strategy: Auto                   # rolling when compatible, recreate when not
  additionalOptions:
    - name: metrics-enabled
      value: "true"
```

`spec.update.strategy` has three values. `RecreateOnImageChange` (the default) scales the
StatefulSet to zero on any image change. `Auto` runs a Job that compares the old and new
configuration and version and does a rolling update when they are compatible, which in
practice means a patch release in the same `major.minor` stream. `Explicit` rolls only when
`spec.update.revision` is unchanged. A minor upgrade such as 26.7 to 26.8 still needs all
nodes stopped, and logins in progress are lost.

`KeycloakRealmImport`, and startup import with `--import-realm`, use the `IGNORE_EXISTING`
strategy: if the realm exists, the import is skipped and the log says so. A team that edits
the realm JSON in Git and re-applies the CR changes nothing in a running realm. For
continuous configuration as code, use `keycloak-config-cli` or the Terraform provider, both of
which call the Admin REST API and apply changes to existing realms.

### 6.10 Sizing: why password logins are the expensive request

The project's single-cluster sizing guide gives these rules:

| Load | CPU budget |
|---|---|
| Password-based logins | 1 vCPU per 15 logins per second |
| Client credentials grants | 1 vCPU per 120 grants per second |
| Refresh token requests | 1 vCPU per 120 refreshes per second |
| Headroom | Add 150% for spikes, startup and failover |

| Memory | Budget |
|---|---|
| Base per pod | About 1,250 MB, with realm caches and 10,000 cached sessions |
| Container limit | About 1,360 MB (heap is 70% of the limit, about 300 MB non-heap) |

A password login costs 8x a client credentials grant because of the password hash. Keycloak
hashes with **Argon2** by default in non-FIPS deployments since 25 (5 iterations, about 7 MB of
memory per hash, parallel hashing capped at the JVM's core count) and with **PBKDF2-SHA512**
at 210,000 iterations in FIPS deployments. A realm that raises the iteration count or
switches algorithms changes its login capacity, and existing hashes only change when each user
next logs in.

Worked example: a peak of 60 password logins per second, 600 client credentials grants per
second and 900 refreshes per second needs 60/15 + 600/120 + 900/120 = 4 + 5 + 7.5 = 16.5 vCPU,
plus 150% headroom = about 41 vCPU across the cluster. On the database side, 960 login and
refresh requests per second is 9.6 x 1,400 = about 13,400 write IOPS.

### 6.11 Brute force detection

Brute force detection is **off** by default. When enabled, the realm defaults from the source
are:

| Setting | Default |
|---|---|
| Strategy | Multiple (wait time grows with each lockout) |
| Max login failures | 30 |
| Wait increment | 60 seconds |
| Max wait | 900 seconds (15 minutes) |
| Quick login check | 1,000 ms, with a 60-second minimum wait |
| Failure reset time | 12 hours |
| Permanent lockout | Off |

Permanent lockout turns a password-spraying attack into a denial of service against every
targeted account. Temporary lockout with growing waits, plus a rate limit at the edge, is the
usual production choice.

### 6.12 Observability and events

The management port serves `/health/ready` and `/health/live` (for Kubernetes probes) and
`/metrics` when `metrics-enabled=true`. OpenTelemetry tracing is supported from `[26.1]`, so
a login span links to its database calls. Keycloak also emits two event streams: **user
events** (LOGIN, LOGIN_ERROR, CODE_TO_TOKEN, REFRESH_TOKEN, LOGOUT and more) and **admin
events** (every Admin API change, optionally with the representation). The default listener
is `jboss-logging`, which writes events to the server log. Storing events in the database is a
per-realm option with an expiration, and it adds write load. Ship events through a listener or
the logs to your SIEM instead of keeping months of them in the Keycloak database.

---

## 7. Real-World Examples

**BRZ, Austrian Business Service Portal.** The Austrian Federal Computing Center (BRZ)
replaced the portal's legacy, monolithic access management system, whose architecture had
barely changed since 2012 and which had no OpenID Connect support, with Keycloak. The portal
serves about 650,000 organizations and more than 2 million users, with roughly 50,000 logins a
day across more than 130 public services. Per the CNCF and Keycloak case studies, BRZ runs
Keycloak as a StatefulSet on Kubernetes deployed with Helm, keeps realm configuration as JSON
in Git and applies it through the Admin REST API from Tekton pipelines, and traces with
OpenTelemetry into Tempo. A custom extension lets users switch between companies inside one
session without logging in again. Deployments went from about one a month to more than 30 in
the reporting period, with near-zero downtime.

**CERN.** CERN's Single Sign-On service is based on Keycloak, per CERN's own authentication
documentation. It fronts the laboratory's web applications for a user population spread
across many member institutes.

**Japanese healthcare platform (Infosys, CNCF case study).** A CNCF case study describes a
Keycloak deployment on Azure that onboarded more than 200,000 healthcare users over four years
and serves more than 2 million users across the wider ecosystem.

**The project's own load tests.** The Keycloak high-availability guide states the server is
regularly tested with 1,000,000 users at 300 requests per second and has been scaled to
30,000,000 users. The sizing rules in §6.10 come from that benchmark work, run on AWS with
Aurora PostgreSQL.

The common shape: these deployments use Keycloak where the organization must self-host
identity, either for data-residency reasons (public sector, healthcare, research) or because
the user population makes per-user SaaS pricing expensive. None of them uses it as a thin
login page. Each one relies on extensions, flows or configuration-as-code that a closed SaaS
product would not allow.

---

## 8. Tradeoffs

| System | Model | Where it wins | Where it costs you |
|---|---|---|---|
| **Keycloak** | Self-hosted Java server plus relational database, Apache 2.0 | Full protocol surface (OIDC, SAML, token exchange, CIBA, FAPI 2), SPIs for any custom step, no per-user licence, data stays in your database | You run it: database sizing, upgrades every few months, cache tuning, CVE patching. A minor upgrade needs a full stop |
| **Okta / Auth0** | Vendor SaaS | No servers to run, mature admin UX, vendor-run security operations, large integration catalog | Per-user or per-MAU pricing, data residency follows the vendor's regions, extensibility limited to their hooks and actions |
| **Microsoft Entra ID** | Vendor SaaS | The default for Microsoft 365 workforces, conditional access, device posture | Workforce-first. Customer identity is a separate product. Little control over flows |
| **Amazon Cognito** | AWS managed service | Cheap at small scale, native AWS integration | Narrower protocol surface, user pool migration is hard, limited flow customization |
| **Ory Hydra** | Self-hosted Go OAuth2/OIDC server | Small footprint, headless: you own the login and consent UI | No user store or admin UI in Hydra itself. You assemble Ory Kratos or your own identity layer |
| **Dex** | Self-hosted OIDC shim | Lightweight federation for Kubernetes and Argo CD style tools | Not a full IAM server: no user management or rich flows |

Keycloak's cost is operational, not capability. Every row above issues standard OIDC tokens.
The question is who runs the stateful service and who carries the patch cadence. Self-hosting
pays off when the user count makes SaaS pricing expensive, when data residency forbids a
vendor tenant, or when the login flow needs custom steps a vendor's hooks cannot express.

**Keycloak is not a replacement for [HashiCorp Vault](../hashicorp_vault/hashicorp_vault.md)
or an authorization engine.** Vault issues secrets and dynamic credentials. Open Policy Agent
or OpenFGA decide "can this caller do this to that object". Keycloak issues identity tokens,
and its Authorization Services are best kept to coarse checks. Fine-grained, relationship-based
authorization belongs in a dedicated engine that reads the Keycloak token's claims as input.

---

## 9. When to Use / When NOT to Use

**Reach for Keycloak when:**
- You need single sign-on across many internal or customer apps, with OIDC and SAML both in
  play.
- Identity data must stay in your own database or region, or a regulator asks where it lives.
- The user count (hundreds of thousands to millions) makes per-MAU SaaS pricing a large line
  item.
- The login flow needs custom steps: a legacy credential check, a regional identity scheme, a
  tenant router, a consent screen with your own rules.
- You need token exchange between services, or delegated tokens for agents, and want the
  issuer under your control.

**Do NOT reach for Keycloak when:**
- One app with a few thousand users needs a login page. A managed service or your
  framework's built-in auth costs less to run than a Keycloak cluster and its upgrade
  cadence.
- Nobody on the team will own patching. Keycloak ships security fixes in patch releases
  (26.8.1 was a security release twelve days after 26.8.0), and an unpatched identity
  server is the worst server to leave behind.
- The real need is service-to-service mTLS inside a mesh. SPIFFE/SPIRE or the mesh's own CA
  issues workload certificates without an OAuth server in the path.
- The real need is secrets for workloads. Use Vault or the cloud's secret manager.
- You want fine-grained, per-object authorization. Use a policy or relationship engine and
  keep Keycloak to identity and coarse roles.

---

## 10. Common Pitfalls (Production War Stories)

### 10.1 The 60-minute access token that outlived a fired contractor

**Symptom.** A contractor's account was disabled at 14:00. Audit logs show API calls from the
same user until 14:52.

**Cause.** The team raised Access Token Lifespan from 5 to 60 minutes to cut refresh traffic.
The APIs validate JWTs offline. Disabling the user ended the session, but every access token
already issued stayed valid until its `exp`.

**Fix.** Lifespan back to 5 minutes. The refresh load the team feared was 12 refreshes per
active user per hour, which at their peak was 40 requests per second, well inside 1 vCPU by
the sizing guide. For the two high-risk APIs, the team added token introspection with a
30-second cache, which sees session revocation. The standing rule: access token lifespan is
the revocation SLA, so it is set by the security owner, not tuned for load.

### 10.2 The key "rotation" that logged out every user

**Symptom.** At 09:10 every user in the realm is sent back to the login page, and every
service client gets `invalid_grant` on refresh.

**Cause.** A runbook said "rotate the signing key" and the operator deleted the old RSA
provider after adding a new one. Every outstanding access, refresh and offline token was
signed with the deleted key, so all of them failed verification at once.

**Fix.** The rotation runbook now follows §6.5: add the new key at higher priority, set the
old one passive, wait out the offline session max, then disable and delete. Resource servers
were checked to refresh their JWKS cache on an unknown `kid`, not only on a timer, so a new
key works within one request.

### 10.3 Realm changes in Git that never reached production

**Symptom.** A redirect URI added in the realm JSON in Git, and applied through a
`KeycloakRealmImport` CR, does not exist in the running realm. Logins from the new domain fail
with `Invalid parameter: redirect_uri`.

**Cause.** Realm import, through the Operator CR or `--import-realm`, uses the
`IGNORE_EXISTING` strategy. The realm already existed, so the import logged "already exists.
Import skipped" and changed nothing. The CR showed success because the import Job finished.

**Fix.** The team moved realm configuration to `keycloak-config-cli` in the deploy pipeline,
which applies differences to an existing realm, and kept `KeycloakRealmImport` only for
bootstrapping an empty environment. A drift check exports the realm nightly and diffs it with
Git.

### 10.4 The issuer that changed with the network path

**Symptom.** Tokens work from the browser. A backend job calling Keycloak through an internal
service DNS name gets tokens that every API rejects with "invalid issuer".

**Cause.** `hostname` was unset and `proxy-headers` was not configured. Keycloak built the
issuer from each request, so browser traffic got `https://login.example.com/realms/acme` and
internal traffic got `http://keycloak.iam.svc:8080/realms/acme` in `iss`.

**Fix.** `hostname=https://login.example.com` fixes the issuer for every request, and
`proxy-headers=xforwarded` lets the ingress pass scheme and port. Internal callers now reach
the same hostname. A smoke test compares `iss` across both paths after every deploy.

### 10.5 Token headers larger than the proxy limit

**Symptom.** Some users, all long-tenured admins, get HTTP 400 or 431 from the API gateway.
New users are fine.

**Cause.** Every client had Full Scope Allowed on, so every token carried every realm and
client role of the user. Long-tenured admins had hundreds of roles, and their access tokens
grew past 8 KB, larger than the gateway's header buffer.

**Fix.** Full Scope Allowed off on every client, with only the needed roles in scope, and an
audience mapper per API. The worst token fell from 11 KB to under 2 KB. Group membership moved
behind a lookup instead of a claim. A CI check on the realm export now fails any client with
full scope on.

### 10.6 The minor upgrade planned as a rolling restart

**Symptom.** An upgrade from 26.7.x to 26.8.0 was scheduled as a rolling update in a business
window. The Operator recreated the StatefulSet instead, and logins in progress failed for the
whole restart.

**Cause.** Rolling updates are supported only within one `major.minor` stream. The Operator
with `strategy: Auto` ran its compatibility check, found a minor version change, and chose
recreate. That was correct behavior, but the plan assumed otherwise.

**Fix.** Minor upgrades now go in a maintenance window with a status-page notice, after a
staging run that times the full stop and database migration. Patch releases use `Auto` and
roll during business hours.

---

## 11. Technologies & Tools

### 11.1 Server, Distribution & Runtime

| Tool | What it does |
|---|---|
| Keycloak | The open-source IAM server this page covers. |
| Red Hat build of Keycloak | Red Hat's supported downstream distribution, the successor of Red Hat Single Sign-On. |
| Quarkus | The Java framework the Keycloak server runs on since the WildFly distribution was retired. |
| Infinispan | Embedded distributed cache that holds sessions, realm data and invalidation messages. |
| PostgreSQL | The most common production database and the source of truth for persisted sessions. |
| Kubernetes | The usual runtime, through the Keycloak Operator or a Helm chart. |

### 11.2 Deployment & Configuration as Code

| Tool | What it does |
|---|---|
| Keycloak Operator | Manages the Keycloak StatefulSet, rolling updates and realm imports on Kubernetes. |
| keycloak-config-cli | Applies realm JSON or YAML to an existing realm through the Admin REST API. |
| Terraform | Manages realms, clients and identity providers through the Keycloak Terraform provider. |
| Helm | Packages the server for teams that deploy without the Operator. |
| kcadm.sh | The admin CLI shipped with the server, a thin wrapper over the Admin REST API. |

### 11.3 Identity Sources & Protocols

| Tool | What it does |
|---|---|
| OIDC | The token protocol Keycloak serves to clients and consumes from brokered providers. |
| Microsoft Entra ID | A common brokered workforce identity provider. |
| OpenLDAP | Directory server Keycloak federates for user lookup and password checks. |
| Microsoft Active Directory | Directory Keycloak federates through LDAP and Kerberos SPNEGO. |
| SPIFFE | Workload identity standard whose JWT SVIDs Keycloak accepts as client authentication. |
| SPIRE | The SPIFFE reference implementation that issues those SVIDs. |
| Argon2 | The default password hashing algorithm in non-FIPS deployments since Keycloak 25. |

### 11.4 Adjacent Security Systems

| Tool | What it does |
|---|---|
| HashiCorp Vault | Issues secrets and dynamic credentials, the job Keycloak does not do. |
| Open Policy Agent | Makes authorization decisions from Keycloak token claims. |
| OpenFGA | Relationship-based authorization engine for per-object checks. |
| oauth2-proxy | Reverse proxy that adds Keycloak login in front of apps with no OIDC support. |
| Envoy | Validates Keycloak JWTs at the edge with its JWT authentication filter. |
| Okta | SaaS alternative for the same identity provider role. |
| Auth0 | SaaS customer-identity alternative. |

### 11.5 Observability & Testing

| Tool | What it does |
|---|---|
| Prometheus | Scrapes `/metrics` from the management port. |
| Grafana | Dashboards for login rate, errors and cache behavior. |
| OpenTelemetry | Tracing that Keycloak supports since 26.1, linking login spans to database calls. |
| Testcontainers | Runs a throwaway Keycloak in integration tests. |

### 11.6 Related reading

Related reading: [auth and authorization systems](../../backend/auth_and_authorization_systems/auth_and_authorization_systems.md),
[security and auth](../../hld/security_and_auth/security_and_auth.md),
[Spring Security JWT and OAuth](../../spring/spring_security_jwt_oauth/spring_security_jwt_oauth.md),
[auth in the browser](../../frontend_platform/auth_in_the_browser/auth_in_the_browser.md),
[HashiCorp Vault](../hashicorp_vault/hashicorp_vault.md),
[MCP security](../../llm/mcp_model_context_protocol/mcp_security.md),
[Kubernetes operators and CRDs](../../devops/kubernetes_operators_and_crds/kubernetes_operators_and_crds.md).

---

## 12. Interview Questions with Answers

**Q: A user is disabled in Keycloak, but they can still call your APIs for several more minutes. Why, and how do you shorten that window?**
**Short:** APIs validate access tokens offline until they expire, so revocation latency equals the access token lifespan, which you keep short or back with introspection.
Disabling a user ends their SSO session, and no new token or refresh succeeds after that. An access token already issued is a signed JWT, and a resource server that checks it against the cached JWKS has no way to learn about the session. It accepts the token until `exp`. The default lifespan of 5 minutes is the window. Raising it to cut refresh traffic widens the window by the same amount. Where minutes are too long, the API can call the introspection endpoint (with a short cache), which reports the token inactive once the session is gone. Treat the access token lifespan as the revocation SLA and set it with the security owner.

**Q: You rotate the realm signing key and every user is logged out at once. What went wrong?**
**Short:** The old key was deleted while tokens it signed were still live, but rotation must keep it passive until the longest token it signed has expired.
Keycloak signs each token with the active key of highest priority and publishes every enabled key in the JWKS. Deleting the old key removes it from the JWKS, so every access, refresh and offline token it signed fails verification at the same moment. The safe order is: add the new key with higher priority, set the old key passive so it verifies but no longer signs, wait longer than the offline session max (or the SSO session max if there are no offline tokens), then disable and delete it. Resource servers should also refetch the JWKS on an unknown `kid`, so the new key works without waiting for a cache timer.

**Q: Your team edits the realm JSON in Git and re-applies the KeycloakRealmImport resource, but the running realm does not change. Why?**
**Short:** Realm import skips realms that already exist, so it only bootstraps empty environments and ongoing changes need keycloak-config-cli or the Terraform provider.
Both the Operator's `KeycloakRealmImport` and `--import-realm` at startup use the `IGNORE_EXISTING` strategy. When the realm exists, the import logs that it was skipped and returns without touching it, while the import Job still reports success. Teams read that as "applied". Tools that call the Admin REST API, such as `keycloak-config-cli` or the Keycloak Terraform provider, compare the desired state with the live realm and apply changes. Use import to seed a new environment, use one of those tools for every change after that, and run a drift check that diffs a realm export against Git.

**Q: Tokens from Keycloak are rejected as "invalid issuer" by some services but not others. What is the usual cause?**
**Short:** The hostname option is unset, so Keycloak builds the iss claim from each request and tokens issued through different network paths carry different issuers.
The `iss` claim is the realm URL Keycloak believes it is reached at. With no `hostname` set, and with proxy headers not trusted, that URL comes from the incoming request, so a browser path and an internal service path produce two different issuers for the same realm. A resource server configured with one issuer rejects tokens with the other. Set `hostname` to the full public URL, set `proxy-headers` to `xforwarded` or `forwarded` to match the ingress, and route internal callers to the same hostname. Add a post-deploy check that compares `iss` from every path.

**Q: Why does a password login cost so much more Keycloak CPU than a client credentials grant?**
**Short:** Each password login runs a deliberately slow password hash, so the sizing guide budgets 1 vCPU per 15 logins per second against 120 client grants per second.
Keycloak hashes passwords with Argon2 by default in non-FIPS deployments since version 25, and with PBKDF2-SHA512 at 210,000 iterations in FIPS mode. The hash is meant to be expensive so that a stolen database is slow to crack, and that same cost hits the server on every login. A client credentials grant only checks a client secret or a signed assertion. The project's sizing guide turns this into 15 password logins per second per vCPU and 120 client credentials grants per second per vCPU, with 150% headroom on top. Size login capacity from the peak password-login rate (often a Monday 09:00 spike), not from the average request rate.

**Q: What is the difference between identity brokering and user federation in Keycloak?**
**Short:** Brokering hands the whole authentication to an external identity provider, while federation keeps authentication in Keycloak and only reads the user and checks the password in LDAP or AD.
With brokering, the user is redirected to Google, Entra ID or another OIDC or SAML provider, authenticates there, and Keycloak maps the returned token or assertion to a local user through the first broker login flow. With federation, the user types a password into Keycloak's own form, and Keycloak looks the user up in LDAP or Active Directory and validates the password there (or uses Kerberos SPNEGO). The choice decides where MFA runs, whether Keycloak ever sees the password, and which system is the source of truth for the user. A workforce on Entra ID is usually brokered. An on-premises directory with no OIDC front end is usually federated.

**Q: How does standard token exchange V2 differ from the legacy V1 implementation, and what is the security trap when migrating?**
**Short:** V2 follows RFC 8693, requires a confidential client in the subject token's audience, and takes scopes from the requesting client, so an exchange can add scopes unless a downscope policy forbids it.
V2, supported since 26.2, accepts only access tokens as subject tokens, refuses public clients, checks that the requester appears in the subject token's `aud`, supports several `audience` values to narrow the result, and supports DPoP-bound tokens. V1 based the `scope` parameter on the target client named in `audience`, so it could only narrow. In V2 the `scope` parameter means optional client scopes of the requesting client, same as any other grant, so an exchange can return scopes and audiences the original token did not have. If exchanges must only narrow, add the `downscope-assertion-grant-enforcer` client policy. V2 also returns an access token with no refresh token by default.

**Q: Why should a new client have "Full Scope Allowed" turned off?**
**Short:** With full scope on, every token carries every realm and client role of the user, which leaks permissions to every client and can grow tokens past proxy header limits.
A client's role scope decides which of the user's roles appear in its tokens. Full Scope Allowed is on by default for a new client, so a token issued to a low-trust SPA carries admin roles from unrelated clients. Any API that trusts the token now sees those roles, and a user with hundreds of roles can produce a token larger than a gateway's 8 KB header buffer, which fails as HTTP 400 or 431 for only some users. Turn it off, add only the roles each client needs to its scope, and put an audience mapper on each client so `aud` lists the APIs the token is meant for.

**Q: What does persisting user sessions to the database change for a Keycloak cluster?**
**Short:** Since 26.0 sessions survive full restarts and memory stays capped at 10,000 cached sessions per node, but every login, refresh and logout becomes a database write.
Before 26.0, online sessions lived only in distributed Infinispan caches, so a full cluster restart logged everyone out and memory grew with active users. With persistent sessions, the database is the source of truth and the `sessions` and `offlineSessions` caches hold at most 10,000 entries per node each by default, loading others on demand. The cost moves to the database: the sizing guide budgets 1,400 write IOPS per 100 login, logout or refresh requests per second. Size the database for the refresh rate, which with 5-minute tokens is about 12 per active user per hour, and treat database latency as a login latency metric.

**Q: When do you use one realm per tenant, and when do you use Organizations in one realm?**
**Short:** Use Organizations for many B2B tenants that share policies, and keep separate realms only when tenants need different keys, password policies or a hard data boundary.
Organizations, supported since 26.0, give each tenant members, internet domains, linked identity providers and groups inside one realm. Identity-first login matches the email domain to the organization and redirects to that tenant's identity provider, and the `organization` scope puts membership in the token. A realm per tenant gives full isolation, including separate signing keys and flows, but each realm adds cache entries, admin load and configuration, and thousands of realms become hard to run. Default to Organizations, and reserve separate realms for the few tenants with regulatory or key-isolation requirements.

**Q: How can a Kubernetes workload get a Keycloak token without storing a client secret?**
**Short:** Since 26.6 federated client authentication lets the pod present its projected service account token, or a SPIFFE JWT SVID, as the client assertion in a client credentials request.
An identity provider in the realm can be configured to authenticate clients, with the Kubernetes API server (or a SPIFFE trust domain) as the trusted issuer. The pod mounts a projected service account token with an audience that Keycloak expects, then sends a client credentials request with `client_assertion_type` set to the JWT bearer type and the token as `client_assertion`. Keycloak verifies the token against the cluster's keys and maps it to a client. No secret exists to leak, rotate or inject, and the token rotates automatically with the projected volume. This is the Keycloak side of the workload identity pattern Vault uses with its Kubernetes and JWT auth methods.

**Q: An AI agent needs to call APIs on behalf of a user. How should Keycloak issue its token?**
**Short:** Use token exchange delegation, preview in 26.8, so the user consents and the agent gets its own token with an act claim naming it, instead of reusing the user's token.
Handing the agent the user's access token makes the agent indistinguishable from the user in every API log and gives it every scope the user has. With delegation, the user grants consent through a `delegation:client:<client-id>` scope, and the exchanged token carries an `act` claim naming the acting client. An API can then authorize "agent X acting for Alice" separately from "Alice". Delegated tokens cannot reach the Admin API, standard exchange rejects subject tokens that already carry delegation claims, and a client policy can restrict `may_act`. Keep the agent's scopes narrow and its token lifespan short, since agents act without a human checking each call.

**Q: Why should you not use the master realm for your applications?**
**Short:** The master realm administers the whole server, so any compromise of an app user or client there can reach admin rights over every realm.
Admin users and the clients that manage other realms live in `master`. Mixing application users and clients into it means a password-spray, a misconfigured client or a leaked client secret sits next to server-wide administrative roles, and fine-grained boundaries become hard to reason about. Create one realm per trust domain for applications, keep `master` for a handful of break-glass admins with strong MFA, and expose the admin console only on an internal hostname. Admin events from `master` should go to your SIEM.

**Q: How do you rotate client secrets for a confidential client without downtime?**
**Short:** Since 26.8 client secret rotation is supported through client policies, which keep up to two secrets valid at once so callers can switch before the old one expires.
Without rotation support, changing a client secret breaks every caller until each one is redeployed with the new value. With the rotation executor configured in a client policy, Keycloak issues a new secret while the previous one stays valid for a set period, so callers move over during that overlap. Better still, remove the secret: use signed JWT client authentication with a key pair, mTLS, or federated client authentication with a workload token. Secret rotation is the fallback for clients that cannot do any of those.

**Q: What does the browser flow look like, and where do you add step-up or passkeys?**
**Short:** It is a tree of alternatives: SSO cookie, Kerberos, identity provider redirector, organization routing, then a forms sub-flow with username and password and a conditional second factor.
Each execution has a requirement of Required, Alternative, Conditional or Disabled, and the first Alternative that succeeds ends its branch. The Cookie execution ends the flow when a valid SSO session exists, which is why the second app a user opens shows no login page. Passkeys, supported in the default username forms since 26.4, go into the forms sub-flow. Step-up maps flow levels to ACR values: a client sends `acr_values`, Keycloak runs only the conditions for levels the session has not reached, and records the result in the `acr` claim. Copy the built-in flow and edit the copy, so upgrades do not overwrite your changes.

**Q: Why disable the direct access grant (password grant) on most clients?**
**Short:** The password grant sends the user's password to the client and skips browser-only steps, so it bypasses passkeys, most MFA and identity brokering, and OAuth 2.1 removed it.
With the resource owner password grant, the client collects the password and posts it to the token endpoint, which runs the direct grant flow. That flow cannot show a WebAuthn prompt, cannot redirect to an external identity provider, and trains users to type passwords into apps that are not the identity provider. It survives for legacy scripts and some test setups. Turn it off on every client that does not need it, and move scripts to client credentials (for machines) or the device grant (for CLIs used by people).

**Q: How does brute force detection behave by default, and why avoid permanent lockout?**
**Short:** It is off by default, locks after 30 failures with waits from 60 seconds up to 15 minutes when enabled, and permanent lockout lets an attacker lock out any targeted account.
The realm defaults are 30 maximum failures, a 60-second wait increment, a 900-second maximum wait, a quick-login check of 1,000 ms, and a 12-hour failure reset. A password-spraying attacker who knows usernames can turn permanent lockout into a denial of service against those users, and the help desk pays for it. Use temporary lockout with growing waits, add rate limiting at the edge, and encourage passkeys so there is no password to guess. Since 26.8 login failures are stored in the database by default, so lockout state survives a restart.

**Q: What changed with multi-cluster v2 in Keycloak 26.8?**
**Short:** Multi-cluster v2 runs clusters on one shared database with no external Infinispan, using the stateless feature, and the older external-Infinispan multi-site setup is deprecated.
With `--features=stateless`, user entities are not cached, login failures, authentication sessions and action tokens persist to the database, and realm cache invalidation between clusters runs through a database outbox table. Each cluster needs a unique `--cache-embedded-cluster-name`. This removes a whole tier, the external Infinispan cluster with its cross-site replication, from the multi-site design. The trade is that the database carries all state and all cross-cluster coordination, so its replication and failover design now decides availability for every site. Plan the database topology first, then the Keycloak clusters on top.

**Q: How does the Keycloak Operator decide between a rolling update and a full restart?**
**Short:** With update strategy Auto it runs a compatibility check Job and rolls only when the change stays in the same major.minor stream, otherwise it recreates the StatefulSet.
The default strategy, `RecreateOnImageChange`, scales the StatefulSet down on any image change, which matches behavior from 26.1 and earlier. `Auto` starts a Job that compares the old and new configuration, image and version, and rolls the pods when they are compatible, which in practice covers patch releases. `Explicit` rolls only when `spec.update.revision` matches the previous deployment. A minor upgrade such as 26.7 to 26.8 still needs every node stopped, and logins in progress are lost. Schedule minor upgrades in a window and let patch upgrades roll during the day.

**Q: What are build options and runtime options, and why does it matter for container images?**
**Short:** Build options such as features and the database vendor are baked in by kc.sh build, and runtime options such as hostnames and credentials are read at each start.
`kc.sh build` processes build options once and produces an optimized server, and `kc.sh start --optimized` then boots fast because it skips that step. If an image is started without `--optimized`, or with a build option that differs from the one it was built with, Keycloak rebuilds at boot, which slows every pod start and every autoscaling event. Build a custom image per environment shape with your providers and features baked in, start it optimized, and pass only runtime options through environment variables or the Operator's `additionalOptions`.

**Q: How should a resource server validate a Keycloak access token?**
**Short:** Verify the signature against the realm JWKS by kid, then check exp, iss against the configured issuer, aud for this API, and any required scopes or roles.
Fetch `/realms/{realm}/protocol/openid-connect/certs` once and cache it, refetching when a token arrives with an unknown `kid`. Check the signature algorithm against an allowlist so a token cannot downgrade it. Check `exp` with small clock skew, `iss` against the exact realm URL, and `aud` against this API's client id, since a token for another API should not work here. Then check scopes or roles. Introspection is the alternative when the API must see revocation at once, at the cost of a call to Keycloak per token (cache the result briefly).

**Q: What does Keycloak use JGroups jdbc-ping for, and why is it the default?**
**Short:** It is how nodes discover each other to form the Infinispan cluster, and since 26.1 it uses the Keycloak database itself, so no multicast or Kubernetes API access is needed.
Embedded Infinispan nodes must find each other to share distributed caches and invalidation messages. The `jdbc-ping` stack writes each node's address into a table in the database Keycloak already uses, and other nodes read it to join over TCP. Older stacks relied on UDP multicast, which most clouds block, or on Kubernetes DNS discovery, which needs a headless service. Using the database removes one more dependency. Make sure the JGroups port is open between pods and that each node gets a stable name, which the Operator sets to the pod name since 26.8.

**Q: How do you get Keycloak events into your security monitoring without overloading the database?**
**Short:** Ship user and admin events through an event listener or the server log to your SIEM, and keep database event storage off or short-lived.
Keycloak emits user events (LOGIN, LOGIN_ERROR, REFRESH_TOKEN, LOGOUT and others) and admin events for every Admin API change. The default `jboss-logging` listener writes them to the log, where a log shipper can forward them. Storing events in the Keycloak database is a per-realm option with an expiration, and at high login rates it adds a write per event to the same database that holds sessions. Forward events off the box, alert on LOGIN_ERROR spikes per IP and per user, and alert on admin events in the `master` realm.

---

## 13. Best Practices

- **One realm per trust domain.** Keep `master` for a few break-glass admins with strong MFA.
  Put applications in their own realms, and use Organizations for B2B tenants inside one realm.
- **Set `hostname` to the full public URL** and `proxy-headers` to match the ingress. Expose
  the admin console only on an internal hostname.
- **Treat Access Token Lifespan as a security setting.** Keep 5 minutes unless the security
  owner accepts a longer revocation window in writing. Use introspection on the few APIs that
  need instant revocation.
- **Turn off Full Scope Allowed** on every client, add an audience mapper per API, and keep
  tokens small.
- **Rotate signing keys in four steps**: add at higher priority, set the old key passive, wait
  out the longest token lifetime, then disable and delete.
- **Remove client secrets where you can.** Prefer signed JWT client authentication, mTLS or
  federated client authentication with Kubernetes service account tokens or SPIFFE SVIDs.
- **Use standard token exchange V2** for service chains, with the downscope policy when an
  exchange must only narrow. Use delegation, not the user's token, for agents.
- **Disable the password grant** on every client that does not need it.
- **Manage realms as code** with `keycloak-config-cli` or Terraform. Use realm import only to
  bootstrap empty environments, and run a nightly drift check.
- **Size from the peak password-login rate**: 1 vCPU per 15 logins per second, 1 vCPU per 120
  client credentials or refreshes per second, plus 150% headroom. Size the database for
  write IOPS from the refresh rate.
- **Build an optimized image** with `kc.sh build` and start with `--optimized`.
- **Patch quickly.** Track the security advisories, roll patch releases with the Operator's
  `Auto` strategy, and schedule minor upgrades in a window after a timed staging run.
- **Enable brute force detection** with temporary lockout and growing waits. Do not use
  permanent lockout.
- **Ship events off the database** to your SIEM and alert on admin changes in `master`.

---

## 14. Case Study

### The situation

A B2B software company sells a project-management product to about 4,000 customer companies,
with 1.8 million named users. Each large customer wants its staff to log in with its own
identity provider (Entra ID, Okta or a SAML IdP). Small customers use email and password. The
product has 40 internal services, a public API, and a new assistant feature where an AI agent
files and updates tickets for a user. Identity runs on a SaaS provider whose per-MAU bill grew
past the cost of a small team, and an EU customer requires that identity data stay in the EU.
The team moves identity to self-hosted Keycloak 26.8 in an EU region.

### The design

**Realms and tenants.** One `customers` realm with one Organization per customer company, plus
an `internal` realm for staff and a `master` realm with three break-glass admins. Each
enterprise customer's identity provider links to its Organization, and identity-first login
routes users by email domain. Small customers log in with passkeys or email and password with
conditional OTP. Twelve regulated customers that need a separate signing key get their own
realms, and that is the full list of exceptions.

**Clients.** The web app is a public client using authorization code with PKCE. Each of the 40
services is a confidential client that authenticates with its Kubernetes service account token
through federated client authentication, so the platform holds no client secrets. Every client
has Full Scope Allowed off and an audience mapper.

**Service chains.** The API gateway receives the user's token and uses standard token exchange
to get a token narrowed to the one service it calls, with the downscope policy on so an
exchange can never add scopes.

**The agent.** The assistant is a confidential client. When a user turns the assistant on,
they consent to the `delegation:client:assistant` scope. The assistant exchanges for a token
with an `act` claim, scoped to `tickets:write` only, with a 5-minute lifespan. The ticket
service logs both the subject and the actor, and its policy refuses deletes when an actor is
present.

**Deployment.** Three Keycloak pods per availability zone across three zones, managed by the
Operator with `strategy: Auto`, on Aurora PostgreSQL in the same region. Realm configuration
lives in Git and `keycloak-config-cli` applies it from the deploy pipeline.

### Sizing arithmetic

Peak load was measured on the old provider at Monday 09:00 Central European Time:

| Load | Peak rate | vCPU rule | vCPU |
|---|---|---|---|
| Password logins | 75 per second | 15 per vCPU | 5.0 |
| Brokered logins (hash runs at the customer IdP) | 120 per second | treated as 60 per vCPU | 2.0 |
| Client credentials grants from 40 services | 240 per second | 120 per vCPU | 2.0 |
| Token exchanges at the gateway | 600 per second | treated like client grants, 120 per vCPU | 5.0 |
| Refresh requests (5-minute tokens) | 1,100 per second | 120 per vCPU | 9.2 |
| **Subtotal** | | | **23.2** |
| Plus 150% headroom | | | **58** |

The brokered and token-exchange rows are the team's own estimates, since the sizing guide does
not publish those rates. They load-tested both before go-live. Nine pods at 7 vCPU each give
63 vCPU, which covers the total with one zone lost (six pods, 42 vCPU, still above the
23-vCPU subtotal). Memory is 1,250 MB requested and 1,360 MB limit per pod per the guide.

On the database, logins, logouts and refreshes peak at about 1,350 requests per second, so
13.5 x 1,400 = about 18,900 write IOPS and 4.7 to 9.5 vCPU of database compute. The team picks
an Aurora instance with 16 vCPU and a reader in a second zone for failover.

### Operational playbook

- **Revocation.** Disabling a user takes effect within 5 minutes everywhere and at once on the
  billing and admin APIs, which use introspection with a 30-second cache.
- **Key rotation.** Every 90 days, by the four-step procedure. The offline session max is 60
  days, so the old key stays passive for 61 days before it is disabled.
- **Upgrades.** Patch releases roll during business hours with `Auto`. Minor releases go in a
  Sunday window after a timed staging run.
- **Monitoring.** Login p99 latency, LOGIN_ERROR rate per IP and per Organization, refresh rate,
  database write latency, and admin events in `master` all page the on-call engineer.

### The failure drill

The team kills one zone during a load test at 1.5x peak. The six remaining pods hold, login
p99 rises from 180 ms to 410 ms, and no user sees an error because sessions are in the
database. A second drill fails over Aurora to the reader: logins fail for about 40 seconds
during the failover, and the runbook now shows a status banner when the database writer is
unavailable.

### What we deliberately did not do

- **No realm per customer.** Four thousand realms would multiply caches and configuration, and
  Organizations cover the routing and branding needs.
- **No multi-cluster v2 yet.** One region with three zones meets the availability target. A
  second region would also need a cross-region database design, which the team will take on
  with the next residency requirement.
- **No fine-grained authorization in Keycloak.** Per-project permissions live in an OpenFGA
  store that reads the token's subject and organization claims. Keycloak stays the identity
  source.
