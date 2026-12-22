# Spring Security Architecture

## 1. Concept Overview

Spring Security is a comprehensive security framework for Java applications, providing authentication (who are you?) and authorization (what are you allowed to do?) as orthogonal concerns wired together through a servlet filter chain. It integrates with Spring's dependency injection and AOP infrastructure while remaining usable outside Spring MVC.

The core architectural pillars are:

- **FilterChainProxy** — the single entry point from the servlet container; delegates to ordered `SecurityFilterChain` instances
- **SecurityFilterChain** — an ordered list of `jakarta.servlet.Filter` implementations, each responsible for one security concern
- **SecurityContextHolder** — ThreadLocal storage for the authenticated principal; the single source of truth for "who is the current user"
- **AuthenticationManager** — authenticates credentials; delegates to a list of `AuthenticationProvider` implementations
- **AuthorizationManager** — makes access-control decisions using the `Authentication` from `SecurityContextHolder`

All configuration is expressed as `SecurityFilterChain` beans built with the lambda DSL, method security is switched on with `@EnableMethodSecurity`, and every authorization decision — URL-based or method-based — runs through an `AuthorizationManager`.

---

## 2. Intuition

**One-line analogy:** Spring Security is a series of checkpoints at a building entrance — each guard (filter) checks one thing (identity, badge validity, room permissions) in order, and any guard can stop you before the next.

**Mental model:** Every HTTP request passes through an ordered sequence of filters. Filters execute before the servlet/controller. Each filter either sets context (authentication filters), gates access (authorization filters), or handles errors (exception translation filters). The controller is only reached if all relevant filters pass.

**Why it matters:** Security logic scattered across controllers is untestable, inconsistent, and easy to forget on new endpoints. Centralizing it in filters means every request — including those to future endpoints — is automatically covered by the configured rules.

**Key insight:** Configuration is a set of `SecurityFilterChain` beans built with the lambda DSL, and the chain that handles a request is chosen by `securityMatcher` — the first match wins. Understanding filter chain order is essential for diagnosing why security rules are applied (or not applied) to specific requests.

---

## 3. Core Principles

1. **Separation of authentication and authorization.** Authentication determines identity (produces an `Authentication` object). Authorization determines permissions (reads the `Authentication` object). They are completely decoupled.
2. **Filter chain is the integration point.** Spring Security does not require Spring MVC. It integrates at the servlet filter level, making it applicable to any servlet-based application.
3. **SecurityContextHolder is thread-bound.** The authenticated user's identity is stored in a `ThreadLocal` and is automatically available to any code running on the same thread within a request.
4. **Fail-closed by default.** If authorization fails, or a request matches no rule inside `authorizeHttpRequests`, Spring Security denies access. You explicitly open routes rather than explicitly close them. The exception is a request that matches no `SecurityFilterChain` at all: `FilterChainProxy` passes it through with no security filters, so keep one catch-all chain last.
5. **Defense in depth.** Multiple layers (filter chain, method security, URL pattern matching) enforce security independently, so a misconfigured URL pattern cannot bypass method-level checks.
6. **Composable architecture.** Each `AuthenticationProvider` handles one credential type (password, OAuth2 token, SAML assertion). `ProviderManager` composes them; the first successful provider wins.

---

## 4. Types / Architectures / Strategies

### Authentication Mechanisms

| Mechanism | Filter | AuthenticationProvider |
|---|---|---|
| Username/Password (form login) | `UsernamePasswordAuthenticationFilter` | `DaoAuthenticationProvider` |
| HTTP Basic | `BasicAuthenticationFilter` | `DaoAuthenticationProvider` |
| Bearer token (JWT) | `BearerTokenAuthenticationFilter` (`http.oauth2ResourceServer(...)`) | `JwtAuthenticationProvider` |
| OAuth2 login (social) | `OAuth2LoginAuthenticationFilter` | `OidcAuthorizationCodeAuthenticationProvider` |
| SAML 2.0 | `Saml2WebSsoAuthenticationFilter` | `OpenSaml5AuthenticationProvider` |
| Remember-Me | `RememberMeAuthenticationFilter` | `RememberMeAuthenticationProvider` |
| Anonymous | `AnonymousAuthenticationFilter` | (sets `AnonymousAuthenticationToken` if no auth yet) |
| Passkey / WebAuthn | `http.webAuthn(...)` DSL | Built in; endpoints under `/webauthn/**` and `/login/webauthn` |
| One-time token (magic link) | `http.oneTimeTokenLogin(...)` DSL | `OneTimeTokenService` generates, you deliver |

**Factors, not just mechanisms.** Spring Security 7 records *which* mechanisms
authenticated the current user as `FactorGrantedAuthority` values on the
`Authentication` — `PASSWORD_AUTHORITY`, `OTT_AUTHORITY`, `WEBAUTHN_AUTHORITY`,
`X509_AUTHORITY`, `AUTHORIZATION_CODE_AUTHORITY`. That is what makes multi-factor
authorization expressible as authorization rather than as a bespoke filter: see
§6 "Modern authentication" below.

### Authorization Strategies

| Strategy | API | When Used |
|---|---|---|
| URL pattern-based | `http.authorizeHttpRequests(...)` | Coarse-grained, applies before controller |
| Method-level | `@PreAuthorize`, `@PostAuthorize` | Fine-grained, applied via AOP after reaching the service layer |
| Object-level (ACL) | Spring Security ACL module | Per-instance permission (e.g., "user X owns resource Y") |
| Domain-specific | Custom `AuthorizationManager` | Complex business rules not expressible in SpEL |

This page owns the filter chain, authentication, and basic method security. Composed `AuthorizationManager` rules, the cost of method security, and external policy engines belong to [Authorization at Scale](authorization_at_scale.md).

### SecurityContextHolder Strategies

| Strategy | Class Constant | Use Case |
|---|---|---|
| `THREAD_LOCAL` (default) | `SecurityContextHolder.MODE_THREADLOCAL` | Standard web applications; one thread per request |
| `INHERITABLE_THREAD_LOCAL` | `SecurityContextHolder.MODE_INHERITABLETHREADLOCAL` | SecurityContext copied into threads the request thread creates itself; it does NOT reach pooled threads, which were created before the request. For those, use context propagation or a `DelegatingSecurityContext*` wrapper |
| `GLOBAL` | `SecurityContextHolder.MODE_GLOBAL` | Standalone desktop applications; single shared context |

### Session Management Policies

| Policy | Behavior |
|---|---|
| `ALWAYS` | Creates session if one doesn't exist |
| `IF_REQUIRED` (default) | Creates session when needed by Spring Security |
| `NEVER` | Never creates, but uses existing session if present |
| `STATELESS` | Never creates or uses a session; used for REST/JWT APIs |

---

## 5. Architecture Diagrams

### FilterChainProxy Request Pipeline

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    req(["HTTP Request"]) --> dfp["DelegatingFilterProxy\n(springSecurityFilterChain)"]
    dfp --> fcp["FilterChainProxy\npicks the chain by request matcher"]
    fcp --> f1["1. Load the context\nwho is logged in"]
    f1 --> f2["2. Log in\nform, Basic,\nOAuth2 or JWT"]
    f2 --> f3["3. Remember me\nfrom the cookie"]
    f3 --> f4["4. Set anonymous\nif still no login"]
    f4 --> f5["5. Catch exceptions\nto 401, 403 or login"]
    f5 --> f6["6. Authorize\ncheck the rules\nfor this path"]
    f6 --> ctrl(["DispatcherServlet\nthen the controller"])

    class req,ctrl io
    class dfp,fcp base
    class f1,f2,f3,f4,f5,f6 train
```

Every request runs the same ordered gauntlet of filters before reaching a controller; any filter can short-circuit the chain, which is why filter order (not just filter presence) determines behavior.

| Step | Filter class |
|------|--------------|
| 1 | `SecurityContextHolderFilter` |
| 2 | `UsernamePasswordAuthenticationFilter`, `BasicAuthenticationFilter`, `OAuth2LoginAuthenticationFilter` or `BearerTokenAuthenticationFilter` |
| 3 | `RememberMeAuthenticationFilter` |
| 4 | `AnonymousAuthenticationFilter` |
| 5 | `ExceptionTranslationFilter` |
| 6 | `AuthorizationFilter`, which calls `AuthorizationManager.authorize()` |

### Authentication Flow (within step 2)

```mermaid
sequenceDiagram
    participant Filter as UsernamePasswordAuthenticationFilter
    participant PM as ProviderManager
    participant DAP as DaoAuthenticationProvider
    participant UDS as UserDetailsService
    participant SCH as SecurityContextHolder

    Note over Filter,DAP: token = UsernamePasswordAuthenticationToken
    Filter->>PM: authenticate(token)
    PM->>DAP: authenticate(token)
    DAP->>UDS: loadUserByUsername(username)
    UDS-->>DAP: UserDetails
    DAP->>DAP: PasswordEncoder.matches(raw, stored)
    DAP-->>PM: fully authenticated token
    PM-->>Filter: authenticated token
    Filter->>SCH: setAuthentication(token)
    Note over SCH: Session saved / JWT issued
```

`ProviderManager` never talks to the database directly — it delegates to `DaoAuthenticationProvider`, which is the only component that knows about `UserDetailsService` and the password encoder.

### Authorization Flow (step 6)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    af["AuthorizationFilter"] --> am["AuthorizationManager\npicks the rule by\nrequest matcher"]
    am -->|"matches /api/admin/**"| ade["Not an admin\nhasRole('ADMIN') fails"]
    am -->|"matches /api/public/**"| pa["permitAll()\nrequest proceeds"]
    ade --> exc["Access denied\nAccessDeniedException"]
    exc --> etf["Translate the exception\nExceptionTranslationFilter"]
    etf --> anon{"caller anonymous?"}
    anon -->|"yes"| r401(["401 / redirect to login"])
    anon -->|"no (authenticated)"| r403(["403 Forbidden"])

    class af train
    class am,anon mathOp
    class pa io
    class ade,exc,r401,r403 lossN
    class etf train
```

`ExceptionTranslationFilter` is the piece that turns a thrown `AccessDeniedException` into the right HTTP status: 401 for anonymous callers who never authenticated, 403 for authenticated callers who lack permission.

### Method Security (orthogonal layer)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ctrl["Controller"] --> svc["Service method\nsomeMethod()"]
    svc --> proxy["AOP Proxy\n(created by @EnableMethodSecurity)"]
    proxy --> pam["Check @PreAuthorize\nbefore the method runs"]
    pam --> spel{"SpEL expression\nhasRole('ADMIN') and\n#user.tenantId ==\nauthentication.tenantId"}
    spel -->|"false"| ade["Access denied"]
    spel -->|"true"| ok(["Real method runs"])

    class ctrl io
    class svc train
    class proxy base
    class pam,spel mathOp
    class ade lossN
    class ok io
```

`PreAuthorizeAuthorizationManager` evaluates the expression, and a false result ends in an `AccessDeniedException`. Method security is orthogonal to the filter chain: it runs at the AOP proxy boundary, not the servlet boundary, which is exactly why self-invocation (calling `this.method()` instead of going through the proxy) silently bypasses it.

---

## 6. How It Works — Detailed Mechanics

### SecurityFilterChain Configuration

```java
@Configuration
@EnableWebSecurity
@EnableMethodSecurity  // activates @PreAuthorize, @PostAuthorize, @PreFilter, @PostFilter
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health", "/api/public/**").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/products/**").hasAnyRole("USER", "ADMIN")
                .anyRequest().authenticated()
            )
            .formLogin(form -> form
                .loginPage("/login")
                .defaultSuccessUrl("/dashboard", true)
                .permitAll()
            )
            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessUrl("/login?logout")
                .invalidateHttpSession(true)
                .deleteCookies("JSESSIONID")
            )
            .csrf(csrf -> csrf
                .ignoringRequestMatchers("/api/**")  // disable CSRF for stateless REST
            )
            .sessionManagement(session -> session
                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                .sessionFixation().migrateSession()  // new session ID on login
                .maximumSessions(1)                  // prevent concurrent logins
            );

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        // DelegatingPasswordEncoder: stores {bcrypt}hash, {argon2}hash, etc.
        // Supports multiple algorithms simultaneously — critical for password migration
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }
}
```

### Stateless JWT Configuration

```java
@Bean
public SecurityFilterChain jwtFilterChain(HttpSecurity http, JwtAuthenticationFilter jwtFilter)
        throws Exception {
    http
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(csrf -> csrf.disable())  // no session, no CSRF risk
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/api/auth/**").permitAll()
            .anyRequest().authenticated()
        )
        .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

    return http.build();
}

// Custom JWT filter
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }
        String token = header.substring(7);
        if (jwtService.isValid(token)) {
            String username = jwtService.extractUsername(token);
            UserDetails userDetails = userDetailsService.loadUserByUsername(username);
            UsernamePasswordAuthenticationToken auth =
                new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities());
            auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
            SecurityContextHolder.getContext().setAuthentication(auth);
        }
        filterChain.doFilter(request, response);
    }
}
```

### UserDetailsService and PasswordEncoder

```java
@Service
public class CustomUserDetailsService implements UserDetailsService {

    @Autowired
    private UserRepository userRepository;

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        return userRepository.findByEmail(username)
            .map(user -> User.builder()
                .username(user.getEmail())
                .password(user.getPasswordHash())  // already encoded; Spring verifies
                .roles(user.getRoles().toArray(new String[0]))
                .accountExpired(!user.isActive())
                .credentialsExpired(user.isPasswordExpired())
                .build())
            .orElseThrow(() -> new UsernameNotFoundException("User not found: " + username));
    }
}

// Encoding passwords
@Service
public class RegistrationService {

    @Autowired
    private PasswordEncoder passwordEncoder;

    public void register(String email, String rawPassword) {
        // BCrypt with cost factor 12: ~300ms encode time (intentionally slow)
        String hash = passwordEncoder.encode(rawPassword);
        // stored as: {bcrypt}$2a$12$...
        userRepository.save(new User(email, hash));
    }
}
```

### Method Security with SpEL

```java
@Service
public class DocumentService {

    // Only ADMIN or the owner can delete
    @PreAuthorize("hasRole('ADMIN') or #document.ownerEmail == authentication.name")
    public void deleteDocument(Document document) {
        documentRepository.delete(document);
    }

    // Filter return collection: only return documents owned by current user
    @PostFilter("filterObject.ownerEmail == authentication.name")
    public List<Document> findAll() {
        return documentRepository.findAll();
    }

    // Filter input collection before method receives it
    @PreFilter("filterObject.ownerEmail == authentication.name")
    public void archiveDocuments(List<Document> documents) {
        documentRepository.archiveAll(documents);
    }

    // Verify return value satisfies condition
    @PostAuthorize("returnObject.ownerEmail == authentication.name")
    public Document findById(Long id) {
        return documentRepository.findById(id).orElseThrow();
    }
}
```

### Modern Authentication: Passkeys, One-Time Tokens, and MFA

Three mechanisms that used to be somebody's hand-rolled filter are now DSL calls.

**Passkeys (WebAuthn).** A passkey is a key pair bound to the user's device, so there
is no shared secret to phish, replay, or leak in a breach. The `webAuthn()` DSL
registers the whole ceremony:

```java
@Bean
SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http
        .formLogin(withDefaults())
        .webAuthn(webAuthn -> webAuthn
            .rpId("example.com")                       // the relying-party id
            .allowedOrigins("https://example.com")     // exact origins that may authenticate
        );
    return http.build();
}
```

That registers `POST /webauthn/register/options`, `POST /webauthn/register`,
`POST /webauthn/authenticate/options` and `POST /login/webauthn`, plus a default
registration page at `/webauthn/register`.

**The production trap is persistence, and it is silent.** Two SPIs hold your
credentials — `PublicKeyCredentialUserEntityRepository` and `UserCredentialRepository`
— and **both default to in-memory implementations**. Everything works in development
and in a single-instance test; then you scale to two pods and half the assertions fail
because the credential was registered on the other one, or you deploy and every
passkey in the estate evaporates. Wire the JDBC implementations before you ship:

```java
@Bean
PublicKeyCredentialUserEntityRepository userEntities(JdbcOperations jdbc) {
    return new JdbcPublicKeyCredentialUserEntityRepository(jdbc);
}

@Bean
UserCredentialRepository userCredentials(JdbcOperations jdbc) {
    return new JdbcUserCredentialRepository(jdbc);
}
```

The third repository, `PublicKeyCredentialCreationOptionsRepository`, holds the
in-flight challenge and defaults to the `HttpSession` — which is correct if your
session is shared (see [Spring Session](../spring_session/spring_session.md)) and
broken if it is per-JVM. `rpId` is the other thing people get wrong: it identifies
the relying party and a credential registered under one `rpId` will not authenticate
against another, so an `app.example.com` / `example.com` inconsistency across
environments locks users out of their own passkeys.

Sharing that session has its own trap. Spring Security 7.1.0 and earlier compared the
`UserVerificationRequirement` by object identity, and a session restored from Redis, JDBC
or Hazelcast holds a new instance, not the `REQUIRED` constant. The check failed open: a
relying party that demanded user verification silently stopped asking for the PIN or
biometric, so a stolen authenticator was enough to sign in (CVE-2026-47841, 2026-08-20).
The default `PREFERRED` is not affected. Passkeys with user verification set to `REQUIRED`
on a distributed session store need Spring Security 7.1.1 (Boot 4.1.1) or 7.0.7 (Boot 4.0.8).

WebAuthn Level 3 is a **W3C Recommendation dated 25 August 2026**, so the passkey
flows Spring Security implements rest on a finished standard.

**One-time token login.** The magic-link pattern, without the hand-rolled token table:

```java
http.oneTimeTokenLogin(withDefaults());
```

`GenerateOneTimeTokenFilter` listens on `POST /ott/generate`, the submit page is served
at `GET /login/ott`, and `OneTimeTokenService` (`InMemoryOneTimeTokenService` or
`JdbcOneTimeTokenService`) generates and consumes tokens with a five-minute default
expiry. The one thing Spring Security cannot decide for you is delivery — it has no
idea whether your token goes by email, SMS or push — so a
`OneTimeTokenGenerationSuccessHandler` bean is **mandatory**, not optional.

**Multi-factor as authorization, not as a filter.** The old approach chained a second
`AuthenticationProvider` and hoped nothing bypassed it. Spring Security 7 instead
records each factor on the `Authentication` and lets you *require* factors the same
way you require a role:

```java
@Configuration
@EnableMultiFactorAuthentication(authorities = {
        FactorGrantedAuthority.PASSWORD_AUTHORITY,
        FactorGrantedAuthority.OTT_AUTHORITY })
class MfaConfig {}
```

Rolling MFA out to an existing password estate is the realistic version of this, and
`when` is what makes it possible without a flag day — require the second factor only
from users who have actually registered a passkey:

```java
@Configuration
@EnableMultiFactorAuthentication(
        authorities = { FactorGrantedAuthority.PASSWORD_AUTHORITY,
                        FactorGrantedAuthority.WEBAUTHN_AUTHORITY },
        when = MultiFactorCondition.WEBAUTHN_REGISTERED)
class ProgressiveMfaConfig {}
```

Programmatically the same thing is an `AuthorizationManagerFactory`, which adds
per-factor freshness and arbitrary conditions:

```java
@Bean
AuthorizationManagerFactory<Object> authz() {
    return AuthorizationManagerFactories.multiFactor()
            .requireFactors(FactorGrantedAuthority.PASSWORD_AUTHORITY,
                            FactorGrantedAuthority.OTT_AUTHORITY)
            .when(auth -> "admin".equals(auth.getName()))   // only for admins
            .build();
}

// "A password, but one entered in the last 30 minutes" -- step-up for a sensitive action.
var recentPassword = AuthorizationManagerFactories.multiFactor()
        .requireFactor(factor -> factor.passwordAuthority().validDuration(Duration.ofMinutes(30)))
        .build();
```

When two different combinations are equally acceptable — a passkey alone, *or* a
password plus a one-time token — compose them with `anyOf`:

```java
var webauthn = AllRequiredFactorsAuthorizationManager.<Object>builder()
        .requireFactor(factor -> factor.webauthnAuthority()).build();
var passwordAndOtt = AllRequiredFactorsAuthorizationManager.<Object>builder()
        .requireFactor(factor -> factor.passwordAuthority())
        .requireFactor(factor -> factor.ottAuthority()).build();

var mfa = new DefaultAuthorizationManagerFactory<>();
mfa.setAdditionalAuthorization(AllRequiredFactorsAuthorizationManager.anyOf(webauthn, passwordAndOtt));
```

The factor list lives on the `Authentication`, which means it lives in the
`SecurityContext` — so it is subject to exactly the same replication concerns as
everything else there. A factor list that does not survive session replication silently
demotes a fully-authenticated user mid-session.

### CORS Configuration

```java
@Bean
public CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration config = new CorsConfiguration();
    config.setAllowedOrigins(List.of("https://app.example.com"));
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
    config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With"));
    config.setAllowCredentials(true);
    config.setMaxAge(3600L);  // pre-flight cache for 1 hour

    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", config);
    return source;
}

// Wire into security config:
http.cors(cors -> cors.configurationSource(corsConfigurationSource()));
// The position of cors() in the DSL does not matter: CorsFilter has a fixed slot ahead of
// the authentication filters, so a pre-flight OPTIONS (no credentials) gets its CORS answer
```

### SecurityContext with @Async

By default an `@Async` method runs on another thread with an empty `SecurityContextHolder`, because
`MODE_THREADLOCAL` binds the context to one thread. `@PreAuthorize` on that method then throws
`AuthenticationCredentialsNotFoundException`.

For Boot's auto-configured executor, one property carries the context across:

```yaml
spring:
  task:
    execution:
      propagate-context: true   # default false
```

Spring Security 6.5 and later register a `ThreadLocalAccessor` for the `SecurityContext`, so
Micrometer's context propagation copies it together with the trace and the MDC. The library
`io.micrometer:context-propagation` must be on the classpath.

The property does not reach an executor that you build yourself. Set the decorator there:

```java
@Configuration
@EnableAsync
public class AsyncConfig implements AsyncConfigurer {

    @Override
    public Executor getAsyncExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(10);
        executor.setMaxPoolSize(50);
        executor.setTaskDecorator(new ContextPropagatingTaskDecorator());
        executor.initialize();
        return executor;
    }
}
```

`new DelegatingSecurityContextAsyncTaskExecutor(executor)` is the alternative. It copies the
`SecurityContext` and nothing else, and it needs no Micrometer dependency.
[Concurrency and Context Propagation](../spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md)
compares the two.

### DelegatingPasswordEncoder for Migration

```java
// During migration from plain MD5 to BCrypt:
// Existing stored passwords: "{MD5}hash", new passwords: "{bcrypt}hash"
// DelegatingPasswordEncoder handles both, as long as every stored prefix has an encoder

Map<String, PasswordEncoder> encoders = new HashMap<>();
encoders.put("MD5", new MessageDigestPasswordEncoder("MD5"));  // legacy: verify only, never default
encoders.put("bcrypt", new BCryptPasswordEncoder(12));  // cost factor 12 = ~300ms
encoders.put("argon2", new Argon2PasswordEncoder(16, 32, 1, 65536, 10));
encoders.put("pbkdf2", new Pbkdf2PasswordEncoder("secret", 16, 185000, SecretKeyFactoryAlgorithm.PBKDF2WithHmacSHA256));

// "bcrypt" is the default encoder for new passwords
PasswordEncoder delegating = new DelegatingPasswordEncoder("bcrypt", encoders);

// Verification: reads the prefix {bcrypt}, {argon2} to select the right encoder
boolean matches = delegating.matches(rawPassword, "{bcrypt}$2a$12$...");
```

---

## 7. Real-World Examples

### Multi-Tenant SaaS Application

Each request carries a JWT with a `tenantId` claim. A custom `JwtAuthenticationFilter` extracts the tenant and sets it on the `Authentication` object. Method security uses `@PreAuthorize("authentication.details.tenantId == #resource.tenantId")` to enforce tenant isolation at the service layer, independent of URL patterns.

### Microservices with OAuth2 Resource Server

Each microservice configures `http.oauth2ResourceServer(oauth2 -> oauth2.jwt(...))`. The API gateway issues JWTs; downstream services validate the signature against the public key fetched from `/.well-known/jwks.json`. No session, no database lookup per request — stateless validation at ~0.5ms per token.

### Admin Portal with Role Hierarchy

`ROLE_SUPER_ADMIN` implicitly includes `ROLE_ADMIN` which includes `ROLE_USER`. Configure with `RoleHierarchyImpl`. Method security `@PreAuthorize("hasRole('ADMIN')")` passes for `SUPER_ADMIN` users without listing all roles explicitly.

### Legacy Application Password Migration

10 million users have SHA-1 hashed passwords. `DelegatingPasswordEncoder` stores `{sha1}{hash}` for existing users. On successful login, `DaoAuthenticationProvider` re-encodes the verified raw password with BCrypt and updates the stored hash, but only when the application provides a `UserDetailsPasswordService` bean that writes the new hash back. After 6 months, force-reset remaining SHA-1 accounts.

---

## 8. Tradeoffs

### Session-Based vs Stateless JWT

| Dimension | Session-Based | Stateless JWT |
|---|---|---|
| Server memory | O(active sessions) | O(1) |
| Revocation | Instant (delete session) | Requires blacklist or short expiry |
| Horizontal scaling | Requires session replication or sticky sessions | Trivially horizontal |
| CSRF risk | Yes (mitigated by SameSite + CSRF token) | No (no cookie, Bearer header) |
| Network overhead | Session ID cookie only | Full JWT payload each request |
| Token size | ~50 bytes (session ID) | 500–2000 bytes (JWT) |
| Suitable for | Traditional web apps, SSO with IdP | REST APIs, microservices |

### BCrypt Cost Factor

| Cost Factor | Encode Time (approx.) | Security Level |
|---|---|---|
| 10 (Spring default) | ~100ms | Acceptable for most apps |
| 12 (recommended) | ~300ms | Production recommendation |
| 14 | ~1200ms | High-security (consider Argon2) |

```
rounds         = 2^cost
relative work  = 2^cost_a / 2^cost_b     <- work ratio between two cost factors
```

**What the formula is telling you.** "The cost factor is an exponent, not a dial — each `+1` doubles the work, so the small-looking step from 10 to 12 makes an attacker's password-cracking rig four times slower."

The number in `BCryptPasswordEncoder(12)` is `log2` of the iteration count. Reading it as a linear 1-to-14 scale is the standard misinterpretation, and it makes the security difference between 10 and 12 look trivial when it is 4x.

| Symbol | What it is |
|--------|------------|
| cost factor | The exponent stored in the hash (`$2a$12$...`). Range 4-31 |
| `2^cost` | Actual key-expansion rounds BCrypt performs |
| encode time | Wall-clock cost of one hash, roughly proportional to `2^cost` |
| `+1` to cost | Doubles both defender cost and attacker cost. The whole design |
| the salt | 16 random bytes per password, stored in the hash — defeats rainbow tables |

**Walk one example.** Expand the three rows of the table into their true round counts:

```
  cost    2^cost rounds    relative work    table's measured time
    10          1,024           1x               ~100 ms
    12          4,096           4x               ~300 ms
    14         16,384          16x              ~1200 ms

  Step arithmetic:
    10 -> 12  =  2^12 / 2^10  =  4096 / 1024  =  4x the work
    12 -> 14  =  2^14 / 2^12  = 16384 / 4096  =  4x the work

  What it costs an attacker with a stolen password table:
    at cost 10, cracking 1 million candidate passwords takes T
    at cost 12, the same 1 million candidates take 4T
    at cost 14, the same 1 million candidates take 16T
```

The published times track the doubling law loosely rather than exactly — 12 to 14 lands on a clean 4x (300 to 1200 ms) while 10 to 12 is quoted as 3x (100 to 300 ms), since these are rounded measurements on real hardware, not derived figures. Trust the `2^cost` ratio as the invariant; treat the millisecond column as hardware-specific and re-measure it on your own machines.

**Why the defender's 300 ms is the real constraint.** BCrypt is deliberately slow, so the cost factor is bounded by your own login throughput, not by how much security you want. At cost 12, one core completes about `1 / 0.3 = 3.3` logins per second. A login storm of 300 concurrent sign-ins needs roughly 90 cores of headroom, which is why raising the cost factor is a capacity decision as much as a security one — and why an unthrottled login endpoint at cost 14 is itself a denial-of-service vector.

Argon2id is the current OWASP recommendation for new systems, offering memory-hardness that resists GPU/ASIC attacks better than BCrypt.

### URL Pattern vs Method Security

| | URL Pattern Security | Method Security |
|---|---|---|
| Layer | Filter chain (before servlet) | AOP (at service method) |
| Granularity | Coarse (URL path + HTTP method) | Fine (method parameters, return values) |
| Bypass risk | Misconfigured patterns | Self-invocation bypasses proxy |
| Performance | Minimal (string matching) | AOP proxy overhead per call |
| Recommended for | Public/private endpoint separation | Business rule authorization |

---

## 9. When to Use / When NOT to Use

### Use Spring Security When

- The application has authentication and authorization requirements of any complexity.
- You need defense-in-depth: URL-level and method-level access control independently enforced.
- Multiple authentication mechanisms are needed (form login + OAuth2 + API key).
- Password storage, CSRF protection, CORS, session management, and clickjacking protection are needed out of the box.
- You need to integrate with an OAuth2 authorization server or SAML IdP.

### Do NOT Use Spring Security (or be aware of limitations) When

- Building a stateless microservice that only validates JWTs — consider a lightweight filter without the full Spring Security infrastructure if startup time and memory are critical.
- The "security" is entirely delegated to an API gateway (Nginx, Kong, AWS API Gateway) — you may still want `@PreAuthorize` at the service layer, but the filter chain can be minimal.
- You need per-object (ACL) security at scale — Spring Security ACL uses a database table per ACE and can become a query bottleneck at millions of objects; consider a dedicated authorization service (OPA, Casbin).

---

## 10. Common Pitfalls

### Pitfall 1: CORS Filter Must Run Before Spring Security Filters

```java
// BROKEN: CORS configured only in Spring MVC, never wired into Spring Security.
// MVC applies CORS inside DispatcherServlet, which runs AFTER FilterChainProxy.
// The browser's OPTIONS pre-flight carries no credentials, so Spring Security rejects
// it with 401 before MVC can add the CORS headers, and the browser blocks the call.

@Configuration
public class WebConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**").allowedOrigins("https://app.example.com");
    }
}
```

```java
// FIX: configure CORS through HttpSecurity.cors()
// This adds CorsFilter to Spring Security's own chain, ahead of the authentication filters

@Bean
public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
    http
        .cors(cors -> cors.configurationSource(corsConfigurationSource()))  // DSL position does not matter
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(auth -> auth.anyRequest().authenticated());
    return http.build();
}

@Bean
public CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration config = new CorsConfiguration();
    config.setAllowedOrigins(List.of("https://app.example.com"));
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
    config.setAllowCredentials(true);
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", config);
    return source;
}
```

### Pitfall 2: @PreAuthorize Not Working — Missing @EnableMethodSecurity

```java
// BROKEN: @PreAuthorize annotated but never enforced
// No exception, no error, but access is granted to everyone

@Service
public class AdminService {

    @PreAuthorize("hasRole('ADMIN')")
    public void deleteUser(Long id) {  // called by any authenticated user without restriction
        userRepository.deleteById(id);
    }
}

// Root cause: @EnableMethodSecurity was not added to any @Configuration class
```

```java
// FIX: add @EnableMethodSecurity to the security configuration class

@Configuration
@EnableWebSecurity
@EnableMethodSecurity  // @PreAuthorize, @PostAuthorize, @PreFilter, @PostFilter are on by default
public class SecurityConfig {
    // ...
}

// Note: @EnableMethodSecurity uses AuthorizationManagerBeforeMethodInterceptor (AOP),
// which requires the service bean to be called through a Spring proxy.
// Direct instantiation or self-invocation bypasses the check.
```

### Pitfall 3: Self-Invocation Bypasses @PreAuthorize

```java
// BROKEN: internal call bypasses AOP proxy; @PreAuthorize never evaluated
@Service
public class ReportService {

    public void generateAllReports() {
        generateAdminReport();  // 'this.generateAdminReport()' — no proxy, no security check
    }

    @PreAuthorize("hasRole('ADMIN')")
    public void generateAdminReport() {
        // should only run for admins, but self-invocation bypasses the check
    }
}
```

```java
// FIX: inject the bean into itself or split into separate beans
@Service
public class ReportService {

    @Autowired
    @Lazy
    private ReportService self;

    public void generateAllReports() {
        self.generateAdminReport();  // goes through proxy — @PreAuthorize is evaluated
    }

    @PreAuthorize("hasRole('ADMIN')")
    public void generateAdminReport() { ... }
}
```

### Pitfall 4: A Second SecurityFilterChain That Never Runs

```java
// BROKEN: the API chain declares no securityMatcher, so it matches ANY request.
// It is ordered first, so the admin chain below it is unreachable.

@Bean
@Order(1)
public SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
    http                                            // no securityMatcher -> matches everything
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
        .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()));
    return http.build();
}

@Bean
@Order(2)
public SecurityFilterChain adminChain(HttpSecurity http) throws Exception {
    http
        .securityMatcher("/admin/**")               // dead code: chain 1 already claimed the request
        .authorizeHttpRequests(auth -> auth.anyRequest().hasRole("ADMIN"))
        .formLogin(Customizer.withDefaults());
    return http.build();
}
```

Spring Security refuses to start and reports it precisely: *"A filter chain that matches any
request \[...\] has already been configured, which means that this filter chain \[...\] will never
get invoked. Please use `HttpSecurity#securityMatcher` to ensure that there is only one filter
chain configured for 'any request' and that the 'any request' filter chain is published last."*

```java
// FIX: give every chain but the last an explicit securityMatcher,
// and publish the catch-all chain last.

@Bean
@Order(1)
public SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
    http
        .securityMatcher("/api/**")                 // this chain only claims /api/**
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(AbstractHttpConfigurer::disable)
        .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
        .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()));
    return http.build();
}

@Bean
@Order(2)
public SecurityFilterChain webChain(HttpSecurity http) throws Exception {
    http                                            // catch-all, declared last
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/public/**").permitAll()
            .anyRequest().authenticated()
        )
        .formLogin(Customizer.withDefaults());
    return http.build();
}
```

### Pitfall 5: SecurityContext Lost in @Async Methods

```java
// BROKEN: @Async method cannot see authenticated user
@Service
public class NotificationService {

    @Async
    public void sendWelcomeEmail(Long userId) {
        // SecurityContextHolder.getContext().getAuthentication() returns null here
        // because @Async runs on a thread pool thread; ThreadLocal is not inherited
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        log.info("Sending email on behalf of: {}", auth.getName());  // NullPointerException
    }
}
```

```java
// FIX: give the executor a decorator that carries the SecurityContext.
// With Boot's own executor, spring.task.execution.propagate-context=true does the same.
@Configuration
@EnableAsync
public class AsyncConfig {

    @Bean("securityAwareExecutor")
    public ThreadPoolTaskExecutor securityAwareExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(5);
        executor.setTaskDecorator(new ContextPropagatingTaskDecorator());
        return executor;
    }
}

@Async("securityAwareExecutor")
public void sendWelcomeEmail(Long userId) {
    Authentication auth = SecurityContextHolder.getContext().getAuthentication();
    log.info("Sending email on behalf of: {}", auth.getName());  // works correctly
}
```

### Pitfall 6: Storing Roles Without ROLE_ Prefix

```java
// BROKEN: role stored as "ADMIN", but hasRole('ADMIN') checks for "ROLE_ADMIN"
// hasRole() automatically prepends "ROLE_" — if stored without prefix, check always fails
UserDetails user = User.builder()
    .username("admin@example.com")
    .password(encodedPassword)
    .authorities("ADMIN")  // stored as "ADMIN", not "ROLE_ADMIN"
    .build();
// http.authorizeHttpRequests(auth -> auth.requestMatchers("/admin").hasRole("ADMIN"))
// translates to: check for authority "ROLE_ADMIN" — never matches
```

```java
// FIX option 1: use roles() which adds ROLE_ prefix automatically
UserDetails user = User.builder()
    .username("admin@example.com")
    .password(encodedPassword)
    .roles("ADMIN")  // stores as "ROLE_ADMIN"
    .build();

// FIX option 2: use hasAuthority() which does NOT add prefix
http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/admin").hasAuthority("ADMIN")  // exact match, no prefix added
);
```

---

## 11. Technologies & Tools

| Technology | Role | Notes |
|---|---|---|
| `spring-boot-starter-security` | Auto-configures Spring Security with sensible defaults | Enables HTTP Basic, generates random password on startup if no config |
| Spring Security 7.x | Core framework | Ships with Spring Boot 4.x (7.2 with Boot 4.2); Java 17 minimum; floor is 7.1.1 (Boot 4.1.1) or 7.0.7 (Boot 4.0.8) for the August 2026 WebAuthn, DPoP and `AesBytesEncryptor` fixes |
| `spring-security-oauth2-resource-server` | JWT/opaque token validation for APIs | `http.oauth2ResourceServer(...)` |
| `spring-security-oauth2-client` | OAuth2 login (social login, SSO) | Handles authorization code flow |
| `spring-security-test` | `@WithMockUser`, `@WithUserDetails`, `MockMvc` security testing | `SecurityMockMvcRequestPostProcessors.csrf()` |
| `http.webAuthn(...)` | Passkey registration and assertion | Endpoints under `/webauthn/**` and `/login/webauthn`; the credential repositories default to in-memory |
| `JdbcPublicKeyCredentialUserEntityRepository` | Persists WebAuthn user entities | Required in production; the default is in-memory |
| `JdbcUserCredentialRepository` | Persists WebAuthn credentials | Required in production; the default is in-memory |
| `http.oneTimeTokenLogin(...)` | Magic-link login | `JdbcOneTimeTokenService`; a `OneTimeTokenGenerationSuccessHandler` is mandatory for delivery |
| `@EnableMultiFactorAuthentication` | Factor-aware authorization | `authorities = {...}`, `when = MultiFactorCondition.WEBAUTHN_REGISTERED` |
| `AuthorizationManagerFactories.multiFactor()` | Programmatic MFA rules | `requireFactors`, `when`, per-factor `validDuration` for step-up |
| `AllRequiredFactorsAuthorizationManager.anyOf(...)` | Alternative factor combinations | "Passkey alone, or password plus one-time token" |
| Nimbus JOSE + JWT | JWT parsing and validation | Used internally by Spring Security OAuth2 Resource Server |
| `AesGcmBytesEncryptor` / `AesCbcBytesEncryptor` | Field-level encryption in `spring-security-crypto` | `AesGcmBytesEncryptor.withSecretKey(key).build()`; replace the deprecated `AesBytesEncryptor` and `Encryptors` factory methods (CVE-2026-47842: the two-argument `AesBytesEncryptor` constructor used an all-zero CBC IV) |
| Argon2 | Memory-hard password hashing (OWASP recommended) | `spring-security-crypto`; requires Bouncy Castle |
| BCrypt | Default password hashing; cost factor 10–12 | ~100ms–300ms encode time intentionally |
| Redisson / Spring Session | Distributed session storage | Enables horizontal scaling without sticky sessions |
| Spring Security ACL | Per-object permission management | Separate module; use `spring-security-acl` |
| Keycloak / Okta / Auth0 | External OAuth2/OIDC authorization servers | Spring Security acts as resource server validating their JWTs |
| Micrometer + Spring Boot Actuator | Security event metrics | Failed logins, session events via `ApplicationEventPublisher` |

---

## 12. Interview Questions with Answers

**Q: What is FilterChainProxy and how does it differ from a regular servlet filter?**
**Short:** `FilterChainProxy` is one servlet filter that delegates to multiple `SecurityFilterChain`s matched by URL pattern.

`FilterChainProxy` is a single `jakarta.servlet.Filter` registered in the servlet container that internally delegates to one or more `SecurityFilterChain` instances based on request matching. Unlike a regular filter registered directly in the container, `FilterChainProxy` allows multiple independent filter chains, each with different URL matchers. Only the first matching chain processes the request. This enables distinct security configurations for, say, `/api/**` (stateless JWT) and `/admin/**` (form login with session).

**Q: Walk through a successful username/password authentication in Spring Security.**
**Short:** The filter builds an unauthenticated token, `ProviderManager` delegates to `DaoAuthenticationProvider`, and success stores it in the `SecurityContextHolder`.

The request hits `UsernamePasswordAuthenticationFilter`, which extracts credentials and creates an unauthenticated `UsernamePasswordAuthenticationToken`. This token is passed to `ProviderManager.authenticate()`, which iterates its list of `AuthenticationProvider`s. `DaoAuthenticationProvider` calls `UserDetailsService.loadUserByUsername()` to retrieve the `UserDetails`, then calls `PasswordEncoder.matches(rawPassword, storedHash)`. On success, a fully authenticated token is created with granted authorities. `SecurityContextHolder.getContext().setAuthentication(token)` stores it. `AuthenticationSuccessHandler` redirects or returns a response.

**Q: What is the difference between `hasRole()` and `hasAuthority()` in Spring Security?**
**Short:** `hasRole('ADMIN')` prepends `ROLE_` automatically, while `hasAuthority('ADMIN')` matches the exact authority string.

`hasRole('ADMIN')` automatically prepends the `ROLE_` prefix and checks for the authority `ROLE_ADMIN`. `hasAuthority('ADMIN')` checks for the exact string `ADMIN` without any prefix manipulation. When using `User.builder().roles("ADMIN")`, the authority is stored as `ROLE_ADMIN`, so `hasRole('ADMIN')` is the correct match. When using `User.builder().authorities("ADMIN")`, use `hasAuthority('ADMIN')`. Mixing them (e.g., storing with `authorities("ADMIN")` but checking with `hasRole("ADMIN")`) results in authorization always failing silently.

**Q: How do you make `ROLE_ADMIN` automatically imply `ROLE_USER` across the whole application?**
**Short:** Publish a `RoleHierarchy` bean built with `RoleHierarchyImpl` so higher roles automatically imply lower ones.

Publish a `RoleHierarchy` bean built with `RoleHierarchyImpl.withDefaultRolePrefix()`. The builder reads as `.role("ADMIN").implies("STAFF").role("STAFF").implies("USER").build()`, and `RoleHierarchyImpl.fromHierarchy("ROLE_ADMIN > ROLE_STAFF")` accepts the same graph as a single string. A published `RoleHierarchy` bean is picked up automatically by both `authorizeHttpRequests` and `@EnableMethodSecurity` (its expression handler autowires the bean), so no custom `DefaultMethodSecurityExpressionHandler` is needed. Declare the `@Bean` method `static` so the bean is instantiated before the security infrastructure that consumes it.

**Q: How does `ProviderManager` work when multiple `AuthenticationProvider`s are registered?**
**Short:** `ProviderManager` tries each supporting provider in turn and returns the first fully authenticated token it gets back.

`ProviderManager` iterates its `List<AuthenticationProvider>` and calls `supports(Class)` on each to find compatible providers. For each compatible provider, it calls `authenticate(authentication)`. If the provider returns a non-null fully authenticated token, iteration stops and that result is returned. If the provider throws `AuthenticationException`, it is recorded but iteration continues to the next provider. If all providers fail or abstain, `ProviderManager` throws the last `AuthenticationException` or delegates to a parent `ProviderManager` if configured.

**Q: How does Spring Security protect against CSRF attacks?**
**Short:** `CsrfFilter` compares a session-stored token against the one submitted with each state-changing request and rejects a mismatch.

By default, Spring Security generates a CSRF token per session stored in `HttpSession` and expects it in subsequent state-changing requests (POST, PUT, DELETE, PATCH) as either the `_csrf` form field or the `X-CSRF-TOKEN` request header. On each request, `CsrfFilter` compares the submitted token with the session-stored token; mismatch results in 403. For REST APIs using stateless JWT (no session, no cookies), CSRF is not a risk and `csrf.disable()` is appropriate. `SameSite=Strict` cookies are an alternative protection that prevents cross-origin form submissions.

**Q: What is session fixation and how does Spring Security prevent it?**
**Short:** Session fixation reuses a known session ID after login; Spring Security defends by migrating to a new ID on authentication.

Session fixation is an attack where an attacker establishes a known session ID (e.g., via URL parameter or pre-authentication), tricks the victim into authenticating with that ID, and then uses the now-authenticated session. Spring Security's default `sessionFixation().migrateSession()` creates a new session with a new ID upon successful authentication and migrates all session attributes, invalidating the attacker's known ID. `newSession()` creates a new session without migrating attributes. `none()` disables the protection.

**Q: What is `DelegatingPasswordEncoder` and when is it necessary?**
**Short:** It reads an algorithm prefix stored with each hash to pick the right `PasswordEncoder`, letting old and new hashes coexist.

`DelegatingPasswordEncoder` stores a prefix with each hashed password indicating which algorithm was used (e.g., `{bcrypt}$2a$12$...`, `{argon2}...`). On `matches()`, it reads the prefix, selects the appropriate `PasswordEncoder`, and delegates. It is essential for password migration — existing hashed passwords stored with an older algorithm (MD5, SHA-1, plain BCrypt cost 4) continue to work while new passwords are stored with the current preferred algorithm. `PasswordEncoderFactories.createDelegatingPasswordEncoder()` provides a production-ready instance with BCrypt as the default.

**Q: Explain the role of `ExceptionTranslationFilter` in the security filter chain.**
**Short:** It catches `AuthenticationException` and `AccessDeniedException` from later filters and turns them into 401/403 responses.

`ExceptionTranslationFilter` wraps the remaining filter chain (primarily `AuthorizationFilter`) in a try-catch block. It catches two exception types: `AuthenticationException` triggers `AuthenticationEntryPoint` (which redirects to login or returns 401 for APIs) and `AccessDeniedException` checks whether the current user is anonymous — if anonymous, triggers `AuthenticationEntryPoint`; if authenticated, triggers `AccessDeniedHandler` (returns 403). Without this filter, `AccessDeniedException` from the authorization layer would propagate as a 500 error instead of a meaningful 403/401.

**Q: How does `@PostAuthorize` differ from `@PreAuthorize` in terms of execution timing and use case?**
**Short:** `@PreAuthorize` checks before the method runs; `@PostAuthorize` checks after, with access to the returned object.

`@PreAuthorize` evaluates its SpEL expression before the method executes; if the expression returns false, `AccessDeniedException` is thrown immediately and the method body never runs. `@PostAuthorize` evaluates after the method returns, with access to the return value as `returnObject`; this allows authorizing based on the returned data (e.g., verifying the fetched document belongs to the current user). The method always executes for `@PostAuthorize`; the side effect (e.g., a database read) already occurred even if access is subsequently denied.

**Q: How do you implement multiple SecurityFilterChain instances for different URL prefixes?**
**Short:** Give each `SecurityFilterChain` bean an `@Order` and a `securityMatcher()`, and the first matching chain handles the request.

Annotate each `SecurityFilterChain` `@Bean` with `@Order` to set priority. Attach a `securityMatcher()` to each chain to restrict which requests it handles. Spring Security selects the first matching chain. `FilterChainProxy` holds the ordered list and, per request, runs only the filters of that first chain. Make the most specific matcher first. A chain with no `securityMatcher` matches everything and must come last: publish it anywhere earlier and startup fails with "a filter chain that matches any request has already been configured". This is how one application applies different security models to different parts of itself, such as a stateless JWT API next to a form-login web UI.

```java
@Bean
@Order(1)
public SecurityFilterChain apiChain(HttpSecurity http) throws Exception {
    http
        .securityMatcher("/api/**")
        .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
        .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
    return http.build();
}

@Bean
@Order(2)
public SecurityFilterChain webChain(HttpSecurity http) throws Exception {
    http
        .authorizeHttpRequests(auth -> auth
            .requestMatchers("/public/**").permitAll()
            .anyRequest().authenticated())
        .formLogin(Customizer.withDefaults());
    return http.build();
}
```

**Q: What is the `AuthorizationManager` API and how is an authorization decision made?**
**Short:** `AuthorizationManager<T>` is a single SPI method, `authorize`, that returns an `AuthorizationResult` from a lazily-supplied `Authentication`.

`AuthorizationManager<T>` is the single authorization SPI: one `authorize(Supplier<Authentication>, T object)` method that returns an `AuthorizationResult`. For HTTP requests, `RequestMatcherDelegatingAuthorizationManager` maps URL patterns to `AuthorizationManager` instances. For method security, `PreAuthorizeAuthorizationManager` evaluates SpEL. The API is lazy — `Authentication` arrives as a `Supplier` and is not resolved unless a rule actually needs it — has no voter-aggregation logic, and a custom implementation is a plain unit-testable class.

**Q: How does Spring Security handle OAuth2 JWT validation in a resource server?**
**Short:** It checks each JWT's signature against keys from the JWK Set URI plus exp and nbf, checks iss only when issuer-uri is set, and needs extra configuration to check aud.

Configure `http.oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))`. Spring Security fetches the authorization server's public keys from the JWK Set URI (`spring.security.oauth2.resourceserver.jwt.jwk-set-uri`), caches them, and validates each incoming JWT's signature plus its `exp` and `nbf` claims, with 60 seconds of clock skew. It checks `iss` only when you set `issuer-uri`, which also lets Spring discover the JWK Set URI from the issuer. It never checks `aud` by default: set `spring.security.oauth2.resourceserver.jwt.audiences` or add a custom `OAuth2TokenValidator`, or a token issued for another API of the same authorization server is accepted. [Spring Security JWT and OAuth2](../spring_security_jwt_oauth/spring_security_jwt_oauth.md) covers the validators and key rotation. A valid JWT results in a `JwtAuthenticationToken` placed in the `SecurityContextHolder`. By default, authorities come from the `scope` or `scp` claim as `SCOPE_` authorities; a custom `JwtAuthenticationConverter` reads another claim, such as `roles`. No session is required.

**Q: What are `@PreFilter` and `@PostFilter` and when do you use them?**
**Short:** `@PreFilter` strips elements from an input collection before the method runs; `@PostFilter` strips them from the returned collection.

`@PreFilter` filters elements of an input collection before the method receives it; only elements where the SpEL expression returns true are passed to the method. `@PostFilter` filters elements of the returned collection after execution; only elements where the expression is true remain in the returned list. Use them to enforce row-level security on collection parameters or results — e.g., `@PostFilter("filterObject.tenantId == authentication.details.tenantId")` ensures a service method can only return objects belonging to the caller's tenant, regardless of what the underlying query returns.

**Q: How do you write an integration test for a Spring Security-protected endpoint?**
**Short:** Use `@SpringBootTest` with `MockMvc` and `@WithMockUser` to simulate an authenticated principal with specific roles.

Use `@SpringBootTest` with `MockMvc`. Import `SecurityMockMvcRequestPostProcessors` for helpers. [Spring Testing](../spring_testing/spring_testing.md) compares this full-context test with a faster `@WebMvcTest` slice.

```java
@SpringBootTest
@AutoConfigureMockMvc
class AdminControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    @WithMockUser(roles = "ADMIN")       // sets up SecurityContext with ROLE_ADMIN
    void adminEndpoint_shouldReturn200() throws Exception {
        mockMvc.perform(get("/admin/dashboard"))
               .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "USER")
    void adminEndpoint_asUser_shouldReturn403() throws Exception {
        mockMvc.perform(get("/admin/dashboard"))
               .andExpect(status().isForbidden());
    }

    @Test
    void adminEndpoint_unauthenticated_shouldReturn401() throws Exception {
        mockMvc.perform(get("/admin/dashboard"))
               .andExpect(status().isUnauthorized());
    }
}
```

**Q: What is the security implication of using `SessionCreationPolicy.STATELESS` and when is it safe?**
**Short:** `STATELESS` never creates or reads a session, requiring every request to re-authenticate itself, safe for token-based APIs.

`STATELESS` instructs Spring Security to never create or read an `HttpSession`. On each request, authentication must be re-established from the request itself (e.g., JWT Bearer token, API key). This is safe for purely machine-to-machine APIs or mobile/SPA clients that send a token on every request. It eliminates CSRF risk (no session cookie), enables horizontal scaling without session replication, but also eliminates automatic logout via session invalidation — token expiry and token blacklisting must be managed explicitly.

**Q: What is the difference between `authenticated()`, `permitAll()`, `denyAll()`, and `anonymous()` in the authorization DSL?**
**Short:** They require full authentication, allow everyone, deny everyone, or match only the anonymous token, respectively.

`authenticated()` requires a fully authenticated principal (anonymous tokens fail); `permitAll()` allows everyone, including unauthenticated requests, and short-circuits without running further authorization; `denyAll()` rejects everyone unconditionally (useful to lock down a path explicitly); `anonymous()` matches *only* requests carrying the anonymous authentication token, i.e. not-logged-in users, which is rarely needed directly. The subtle trap is that `permitAll()` still runs the filter chain — it does not skip authentication filters — so a JWT filter still validates a token if present; it only skips the final authorization check. Order matters: the first matching matcher wins, so place specific rules before broad ones and end with `anyRequest().authenticated()`.

**Q: Why is the order of security matchers significant, and what is the "first match wins" trap?**
**Short:** Spring Security applies only the first matching rule, so a broad rule placed before a specific one silently overrides it.

Spring Security evaluates authorization matchers top-to-bottom and applies the *first* one that matches the request, ignoring the rest. If you put `anyRequest().permitAll()` (or a broad `/**` pattern) before a specific `/admin/**` rule, every request matches the broad rule first and the admin restriction never applies — a silent privilege-escalation hole. The fix is to order from most-specific to least-specific and finish with a catch-all `anyRequest()`. This is a frequent real-world misconfiguration because the app still "works" — it just authorizes too much.

**Q: What is the single most likely way a passkey rollout breaks in production?**
**Short:** The credential repositories default to in-memory, so passkeys work on one instance and vanish on the next deploy or the second pod.

Persistence, and it fails silently. The `webAuthn()` DSL gives you registration and assertion for free, but the two SPIs that hold the credentials, `PublicKeyCredentialUserEntityRepository` and `UserCredentialRepository`, default to in-memory implementations. Everything passes locally and in a single-instance test, then you scale to two pods and roughly half of all assertions fail because the credential was registered against the other one, and every deploy wipes the estate's passkeys entirely. Wire `JdbcPublicKeyCredentialUserEntityRepository` and `JdbcUserCredentialRepository` before you ship. The near miss is the third repository, `PublicKeyCredentialCreationOptionsRepository`, which holds the in-flight challenge and defaults to the `HttpSession`: correct if your session is shared through Spring Session, broken if it is per-JVM. Sharing it has a version floor too: before Spring Security 7.1.1 / 7.0.7, a session restored from Redis, JDBC or Hazelcast silently dropped a `REQUIRED` user-verification setting, because the check compared `UserVerificationRequirement` by object identity (CVE-2026-47841). The other classic is `rpId` drift: a credential registered under `app.example.com` will not authenticate against `example.com`, so an inconsistency between environments locks users out of their own passkeys with no useful error.

**Q: How does Spring Security 7 express "require a second factor" as authorization rather than as another filter?**
**Short:** It records each mechanism as a FactorGrantedAuthority on the Authentication, so you require factors the way you require roles.

By making the factor a first-class part of the `Authentication`. Every mechanism that authenticates the user contributes a `FactorGrantedAuthority` — `PASSWORD_AUTHORITY`, `OTT_AUTHORITY`, `WEBAUTHN_AUTHORITY`, `X509_AUTHORITY`, `AUTHORIZATION_CODE_AUTHORITY` — so "this endpoint needs two factors" becomes an authorization rule instead of a hand-chained `AuthenticationProvider` that any new filter chain might bypass. Declaratively that is `@EnableMultiFactorAuthentication(authorities = { PASSWORD_AUTHORITY, OTT_AUTHORITY })`; programmatically it is `AuthorizationManagerFactories.multiFactor().requireFactors(...)`, which also supports `.when(auth -> ...)` for conditional application and a per-factor `validDuration` so you can demand "a password entered in the last 30 minutes" for a sensitive action. `AllRequiredFactorsAuthorizationManager.anyOf(...)` composes alternatives — a passkey alone, or a password plus a one-time token. The architectural payoff is that MFA now sits in the same place as every other access decision, so it is enforced by `AuthorizationManager` rather than by the ordering of your filter chain.

**Q: How do you add MFA to an existing password-based estate without a flag day?**
**Short:** Use @EnableMultiFactorAuthentication's when attribute to demand the second factor only from users who have already registered a passkey.

You gate the requirement on the user's own state rather than on a date. `@EnableMultiFactorAuthentication(authorities = { PASSWORD_AUTHORITY, WEBAUTHN_AUTHORITY }, when = MultiFactorCondition.WEBAUTHN_REGISTERED)` requires the second factor only from users who have actually registered a passkey, so day one changes nothing for anyone: existing users keep signing in with a password, and each user who enrolls a passkey is upgraded to two factors the moment they do. That inverts the usual migration risk — instead of a cutover where you find out at 09:00 which fraction of your users cannot get in, adoption drives enforcement one user at a time, and the blast radius of a mistake is the users who opted in most recently. Pair it with a `when` predicate on the programmatic factory for populations you want to move faster, such as `.when(auth -> isAdmin(auth))` to make MFA unconditional for privileged accounts while everyone else migrates voluntarily. The remaining work is the boring part: an enrollment page, a recovery path for a lost device, and confirming that the factor list survives session replication.

**Q: Why does one-time-token login require a bean from you when passkeys do not?**
**Short:** Spring Security can generate and consume the token but has no idea how to deliver it, so a OneTimeTokenGenerationSuccessHandler is mandatory.

Because delivery is the one part of the flow that is entirely your infrastructure. `oneTimeTokenLogin()` wires the mechanics — `GenerateOneTimeTokenFilter` on `POST /ott/generate`, a submit page at `GET /login/ott`, and an `OneTimeTokenService` (in-memory or `JdbcOneTimeTokenService`) that generates and consumes tokens with a five-minute default expiry — but Spring Security has no way to know whether your token travels by email, SMS, push notification, or a chat message, so it requires a `OneTimeTokenGenerationSuccessHandler` bean and refuses to guess. Passkeys need no such hook because the credential never leaves the user's device: the browser and authenticator handle the ceremony, so there is nothing to deliver. The practical consequence is that a one-time-token rollout is mostly a deliverability project — bounce handling, rate limiting on `/ott/generate` so it cannot be used to spam an address, and short expiry — while the Spring Security configuration is a single line.

---

## 13. Best Practices

1. **Express all configuration as `SecurityFilterChain` beans with the lambda DSL.** Each chain is an ordinary bean, so it can be sliced per URL space with `securityMatcher` and asserted directly in tests.

2. **Always configure `permitAll()` for public endpoints explicitly.** The fail-closed default means any unconfigured endpoint is implicitly protected. Never rely on "I'll add security later."

3. **Use `DelegatingPasswordEncoder` for all new applications.** This future-proofs password storage and enables zero-downtime algorithm migration.

4. **Set BCrypt cost factor to 12 in production.** Cost 10 (Spring default) is acceptable but cost 12 provides meaningfully better resistance to offline brute-force at ~300ms per hash, which is imperceptible to users.

5. **Disable CSRF only for stateless APIs.** Stateless JWT-based APIs (no cookies) are not vulnerable to CSRF. Traditional web apps with session cookies must keep CSRF enabled.

6. **Configure `cors()` through `HttpSecurity`, not as a separate `FilterRegistrationBean`.** This guarantees CORS headers are set before Spring Security's authentication filters reject OPTIONS pre-flight requests.

7. **Apply defense in depth: URL patterns AND method security.** URL patterns are coarse and can be misconfigured. Method-level `@PreAuthorize` on service methods provides a second independent enforcement layer.

8. **Use `@WithMockUser` and `@WithUserDetails` in tests.** Never test security by manually populating `SecurityContextHolder` — use the test support to ensure your `UserDetailsService` integration is also tested.

9. **Propagate `SecurityContext` explicitly in async code.** Set `spring.task.execution.propagate-context=true` for Boot's executor. On an executor you build yourself, set a `ContextPropagatingTaskDecorator` or wrap it in `DelegatingSecurityContextAsyncTaskExecutor`. Reactive pipelines do not use `ThreadLocal` at all: WebFlux carries the context in the Reactor `Context` through `ReactiveSecurityContextHolder`.

10. **Log authentication events, not credentials.** Use `@EventListener` methods for `AuthenticationSuccessEvent`, `AbstractAuthenticationFailureEvent`, and `AuthorizationDeniedEvent` for audit trails. Authorization events are published only when you declare an `AuthorizationEventPublisher` bean (for example `SpringAuthorizationEventPublisher`). Never log raw passwords or full JWT tokens.

11. **Review `requestMatchers` order carefully.** Rules are evaluated in declaration order; the first match wins. Place more specific rules (exact paths, specific HTTP methods) before more general rules (`anyRequest()`).

12. **Validate JWT `iss` and `aud` claims.** Accepting a JWT signed by a trusted key is insufficient — a token issued to one service must not be accepted by another. Configure `JwtDecoder` with issuer validation and audience validation.

13. **Encrypt fields with `AesGcmBytesEncryptor`.** `AesBytesEncryptor` and `Encryptors.standard()`, `stronger()`, `text()` and `delux()` are deprecated from 7.1.1 / 7.0.7 (CVE-2026-47842): with the two-argument constructor, or CBC with a null IV generator, `AesBytesEncryptor` used an all-zero IV, so equal plaintexts gave equal ciphertext. `AesCbcBytesEncryptor` is the CBC replacement (`Encryptors.standard()` maps to `AesCbcBytesEncryptor.withPassword`), and the new encryptors return raw bytes, so code that stored the hex strings from `text()` or `delux()` must hex-encode itself. Data written through the password-based `Encryptors` API must be re-encrypted, since the new encryptors derive keys with PBKDF2-HMAC-SHA256 at 600,000 iterations instead of PBKDF2-HMAC-SHA1 at 1,024; data encrypted with your own `SecretKey` and a real IV generator needs no migration.

---

## 14. Case Study

### Problem: Securing a Multi-Tenant SaaS Platform with Mixed Authentication Mechanisms

A SaaS platform serves two client types: a browser-based React SPA (uses OAuth2 login via Google, then receives a short-lived JWT) and a B2B partner API (uses long-lived API keys). The platform has admin users (Spring form login to an internal admin portal), regular tenant users (JWT from SPA), and service accounts (API key). All three must be handled by the same Spring Boot application.

**Requirements:**
- `/admin/**` — form login, session-based, MFA enforced
- `/api/v1/**` — stateless JWT; roles from JWT claims; tenant isolation enforced
- `/partner/v1/**` — stateless API key; rate-limited per key
- CORS enabled for SPA origin `https://app.example.com`
- `@PreAuthorize` for fine-grained method-level authorization
- Full audit log of authentication events

**Architecture:**

```
Three SecurityFilterChain beans with @Order:

  Order 1: /admin/**
    - Form login, session-based
    - SessionCreationPolicy.IF_REQUIRED
    - CSRF enabled
    - MFA: password + one-time token, required per chain

  Order 2: /partner/v1/**
    - Custom ApiKeyAuthenticationFilter
    - SessionCreationPolicy.STATELESS
    - CSRF disabled
    - Rate limiting via filter before authentication

  Order 3: /api/v1/** and default
    - JWT Bearer validation (oauth2ResourceServer)
    - SessionCreationPolicy.STATELESS
    - CSRF disabled
    - CORS enabled
```

**Implementation Highlights:**

```java
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@EnableMultiFactorAuthentication(authorities = {})   // MFA rules are set per chain below
public class MultiChainSecurityConfig {

    @Bean
    @Order(1)
    public SecurityFilterChain adminChain(HttpSecurity http) throws Exception {
        var mfa = AuthorizationManagerFactories.multiFactor()
                .requireFactors(FactorGrantedAuthority.PASSWORD_AUTHORITY,
                                FactorGrantedAuthority.OTT_AUTHORITY)
                .build();
        http
            .securityMatcher("/admin/**")
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/admin/login").permitAll()
                .anyRequest().access(mfa.hasRole("ADMIN"))
            )
            .formLogin(form -> form.loginPage("/admin/login").defaultSuccessUrl("/admin/dashboard"))
            .oneTimeTokenLogin(Customizer.withDefaults())
            .sessionManagement(sm -> sm
                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                .sessionFixation().newSession()
                .maximumSessions(1));
        return http.build();
    }

    @Bean
    @Order(2)
    public SecurityFilterChain partnerChain(HttpSecurity http, ApiKeyFilter apiKeyFilter)
            throws Exception {
        http
            .securityMatcher("/partner/v1/**")
            .addFilterBefore(apiKeyFilter, UsernamePasswordAuthenticationFilter.class)
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())
            .authorizeHttpRequests(auth -> auth.anyRequest().authenticated());
        return http.build();
    }

    @Bean
    @Order(3)
    public SecurityFilterChain apiChain(HttpSecurity http, JwtDecoder jwtDecoder)
            throws Exception {
        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .csrf(csrf -> csrf.disable())
            .oauth2ResourceServer(oauth2 -> oauth2
                .jwt(jwt -> jwt
                    .decoder(jwtDecoder)
                    .jwtAuthenticationConverter(tenantAwareJwtConverter())
                )
            )
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/v1/public/**").permitAll()
                .anyRequest().authenticated()
            );
        return http.build();
    }
}

// Tenant-aware JWT converter: extracts tenantId claim into Authentication details
public class TenantAwareJwtAuthenticationConverter
        implements Converter<Jwt, AbstractAuthenticationToken> {

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        Collection<GrantedAuthority> authorities = extractAuthorities(jwt);
        JwtAuthenticationToken token = new JwtAuthenticationToken(jwt, authorities, jwt.getSubject());
        // Store tenantId for @PreAuthorize SpEL: authentication.details.tenantId
        token.setDetails(Map.of("tenantId", jwt.getClaimAsString("tenantId")));
        return token;
    }
}

// Method-level tenant isolation
@Service
public class DocumentService {

    @PreAuthorize("authentication.details['tenantId'] == #document.tenantId")
    public Document update(Document document) {
        return documentRepository.save(document);
    }
}
```

**Audit Logging:**

```java
@Component
public class SecurityAuditListener {

    @EventListener
    public void onSuccess(AuthenticationSuccessEvent event) {
        log.info("AUTH_SUCCESS user={} ip={}",
            event.getAuthentication().getName(),
            extractIp(event));
    }

    @EventListener
    public void onFailure(AbstractAuthenticationFailureEvent event) {
        log.warn("AUTH_FAILURE user={} reason={}",
            event.getAuthentication().getName(),
            event.getException().getMessage());
    }
}
```

**Results:**
- Three independent security domains coexist in one application without interference.
- Tenant isolation is enforced at the service layer via `@PreAuthorize`, independent of JWT parsing bugs.
- Admin portal uses sessions (supports forced logout, concurrent session control) while APIs remain fully stateless.
- All authentication events feed a centralized audit log without polluting business logic.
- Integration tests use `@WithMockUser(roles = "ADMIN")`, `@WithUserDetails`, and custom `SecurityMockMvcRequestPostProcessors` for API key headers, covering all three chains.

---

## Related / See Also

- [Authorization at Scale](authorization_at_scale.md): composed rules, per-object checks, and OPA, OpenFGA, or SpiceDB behind an `AuthorizationManager`
- [Concurrency and Context Propagation](../spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md): how `SecurityContext` reaches `@Async` methods, executors, and virtual threads
- [Filters & Interceptors](../filters_and_interceptors/filters_and_interceptors.md) — security filter chain
- [Spring Security JWT & OAuth2](../spring_security_jwt_oauth/spring_security_jwt_oauth.md) — JWT resource server
- [Case Study: OAuth2 Authorization Server](../case_studies/design_oauth2_authorization_server.md) — Spring Auth Server
- [Auth & Authorization Systems](../../backend/auth_and_authorization_systems/auth_and_authorization_systems.md) — OAuth2/OIDC flows, session vs token tradeoffs at the systems level
- [Backend Security / OWASP](../../backend/backend_security_owasp/backend_security_owasp.md) — CSRF, injection, and the broader web-app threat model behind these filters
- [Security & Auth (HLD)](../../hld/security_and_auth/security_and_auth.md) — authn/authz at the distributed-systems architecture level
