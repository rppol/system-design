# Authorization at Scale - AuthorizationManager, Method Security Cost, and External Policy Engines

Sub-file of [Spring Security Architecture](spring_security_architecture.md), which owns the filter chain, authentication, basic `@PreAuthorize` use, and the self-invocation trap. This page starts where role checks stop: rules that combine, rules that depend on the object, and rules that live in another service.

> Baseline: **Spring Boot 4.2.1**, Spring Security **7.2.1**, JDK 25, OpenFGA Java SDK 0.11.2. Timings marked "measured" come from one busy laptop (Apple M5, macOS). The end-to-end test used an HTTP stub in place of the policy engine, so it shows the behaviour of the Spring side and not the speed of OpenFGA. Engine limits come from the engines' documentation, read on December 22, 2026.

## 1. Concept Overview

Spring Security makes every authorization decision through one interface, `AuthorizationManager<T>`. The URL rules use it with a request. Method security uses it with a method call. Your own rules use it too.

```java
public interface AuthorizationManager<T> {
    @Nullable AuthorizationResult authorize(Supplier<? extends Authentication> authentication, T object);
}
```

Three questions appear when a system grows:

| Question | Small system | Large system |
|---|---|---|
| How do rules combine? | One role for each URL | Scope, tenant, role, and relation together |
| What does a check cost? | Less than a microsecond, in memory | A network call for each object |
| Who owns the rule? | The controller's annotation | A policy that many services share |

The theory of role-based (RBAC), attribute-based (ABAC), and relationship-based (ReBAC) access control is in [Authentication and Authorization Systems](../../backend/auth_and_authorization_systems/auth_and_authorization_systems.md). That page also has the OpenFGA model language, the comparison of `Check` with `ListObjects`, and a Spring client for the AuthZEN standard. This page covers the Spring side: composition, cost, failure behaviour, and lists.

---

## 2. Intuition

**One-line analogy:** a role check reads the badge that the visitor wears. A relation check phones the records office. Read the badge first, and phone only when the badge permits the visitor to ask.

**Mental model.** Every decision has inputs. If all inputs are in the token, the decision is a set lookup. If an input is a row in your database, the decision costs a query. If an input is a relation in another service, the decision costs a network call and gets a new failure mode. The cost of authorization is the cost of getting its inputs.

**Why it matters.** Proxies and expressions get the blame for slow method security, but they cost about one microsecond. The real costs are one remote call for each row of a list, and rows that the database loads only for the application to discard.

**Key insight.** The interface has three answers, not two: granted, denied, and `null`. `null` means "no opinion". For a manager that stands alone, Spring Security treats "no opinion" as permission. An error handler that returns `null` turns an outage of the policy engine into open access.

---

## 3. Core Principles

1. **Return a decision on every path.** Return `null` only from a manager that is always combined with others.
2. **Order checks by cost.** `allOf` stops at the first denial, so put the local check first.
3. **Fail closed, and say why.** Deny when the engine does not answer, and make that denial different from a normal one.
4. **Put a deadline on the decision.** A default client timeout of 10 seconds can hold a request thread for each call.
5. **Decide in the query when you return a list.** Filter after loading only when the list is small and bounded.
6. **Keep coarse checks local.** The engine answers questions about objects. It does not need to answer "is this user logged in".
7. **Deny by default.** End the URL rules with `anyRequest().denyAll()`.

---

## 4. Types / Architectures / Strategies

### 4.1 Where a rule can live

| Level | Mechanism | Inputs available | Good for |
|---|---|---|---|
| Request | `authorizeHttpRequests(...).access(manager)` | Token, URL variables, headers | Scopes, tenant in the path, one object by id |
| Method | `@PreAuthorize`, `@PostAuthorize` | Arguments, return value | Rules close to the business operation |
| Returned object | `@AuthorizeReturnObject` | One field or getter | Hiding a field, for example a salary |
| Query | A `where` clause or an id list | Columns | Lists and search |
| Database | Row-level security | Session variables | A second barrier for tenant isolation. See [Multi-Tenancy](../../backend/multi_tenancy_and_isolation/multi_tenancy_and_isolation.md) |

### 4.2 Composition methods

| Method | Stops at | If all managers abstain |
|---|---|---|
| `AuthorizationManagers.allOf(a, b)` | First denial | Granted |
| `AuthorizationManagers.anyOf(a, b)` | First grant | Denied |
| `AuthorizationManagers.not(a)` | One manager only | Abstains |

`allOf` and `anyOf` have an overload that takes the result for the case where all managers abstain. Pass `new AuthorizationDecision(false)` to `allOf` if any of your managers can abstain.

### 4.3 External engines from a Spring application

| Engine | Model | Where it runs | Java entry point |
|---|---|---|---|
| OPA | Policy as code (Rego), good for attributes | Sidecar or service | `io.github.open-policy-agent.opa:springboot`, class `OPAAuthorizationManager` |
| OpenFGA | Relations | Service with its own store | `dev.openfga:openfga-spring-boot-starter`, bean `fga` |
| SpiceDB | Relations | Service with its own store | `com.authzed.api:authzed` |
| Cedar | Policy as code with typed entities | In the JVM process | `com.cedarpolicy:cedar-java` |

Use a policy language when the decision depends on attributes that the caller can send, such as region, amount, and time. Use a relation store when the decision depends on a path between objects, such as "member of a group that can view the parent folder".

---

## 5. Architecture Diagrams

### Decision path for one object

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    r([GET /documents/42]) --> s{Scope<br/>docs.read?}
    s -->|"no"| d1(403<br/>no engine call)
    s -->|"yes"| c(Check relation<br/>200 ms limit)
    c --> e(OpenFGA)
    e -->|"allowed"| ok([200])
    e -->|"not allowed"| d2(403)
    e -->|"timeout or error"| d3(503<br/>fail closed)

    class r,ok io
    class s,c mathOp
    class e frozen
    class d1,d2,d3 lossN
```

The local scope check is first, so a caller without the scope causes no load on the engine. An outage gives a different status from a denial.

### Cost of each kind of check

```mermaid
xychart-beta
    title "Local authorization cost for one call, microseconds (measured)"
    x-axis ["hasRole", "Bean in SpEL", "Owner SpEL", "Pre + Post", "PostFilter 1000"]
    y-axis "microseconds" 0 --> 450
    bar [0.9, 1.5, 2.0, 2.6, 431]
```

The first four bars are almost invisible beside `@PostFilter` on a list of 1,000 items. A remote check that takes 1 millisecond would be a bar of 1,000 for one object.

### Three ways to authorize a list

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold

    q([List request]) --> a(Load page,<br/>then batch check)
    q --> b(Ask engine for ids,<br/>then query)
    q --> c(Join a local<br/>permission table)
    a --> a1(Most rows<br/>are visible)
    b --> b1(Few ids<br/>for each user)
    c --> c1(Large sets,<br/>search, sort)

    class q io
    class a,b,c mathOp
    class a1,b1,c1 train
```

The right method depends on how many of the candidate rows the user can see.

---

## 6. How It Works - Detailed Mechanics

### 6.1 What `null` means

The caller of an `AuthorizationManager` refuses access only when the result exists and is not granted. The interface's own `verify` method shows the rule: in Spring Security 7.2.1 it throws `AuthorizationDeniedException` for a denied result, and it returns normally for `null`. The lab in section 6.2 shows the same behaviour for URL rules.

This rule makes composition possible. A manager for one tenant type can abstain for the others. It is also the source of the defect in the next section.

### 6.2 An engine-backed manager, broken and fixed

```java
// BROKEN: an engine outage opens every document
@Override
public AuthorizationResult authorize(Supplier<? extends Authentication> authentication,
        RequestAuthorizationContext context) {
    try {
        var response = fga.check(request(authentication.get(), context)).get(200, TimeUnit.MILLISECONDS);
        return new AuthorizationDecision(Boolean.TRUE.equals(response.getAllowed()));
    }
    catch (Exception ex) {
        log.warn("authorization engine unavailable", ex);
        return null;                       // "no opinion", so access is granted
    }
}
```

The author wanted "we do not know". Spring Security reads "no objection". In the lab, with an engine that answered after 3 seconds, this version returned **200** to a user with no relation to the document.

```java
// FIX: deny, and mark the denial as an outage
final class EngineUnavailable extends AuthorizationDecision {
    EngineUnavailable() { super(false); }
}

final class RelationAuthorizationManager implements AuthorizationManager<RequestAuthorizationContext> {

    private final OpenFgaClient fga;
    private final String type;
    private final String relation;

    RelationAuthorizationManager(OpenFgaClient fga, String type, String relation) {
        this.fga = fga;
        this.type = type;
        this.relation = relation;
    }

    @Override
    public AuthorizationResult authorize(Supplier<? extends Authentication> authentication,
            RequestAuthorizationContext context) {
        Authentication user = authentication.get();
        String id = context.getVariables().get("id");
        if (user == null || !user.isAuthenticated() || id == null) {
            return new AuthorizationDecision(false);
        }
        try {
            var response = fga.check(new ClientCheckRequest()
                    .user("user:" + user.getName())
                    .relation(relation)
                    ._object(type + ":" + id)).get(200, TimeUnit.MILLISECONDS);
            return new AuthorizationDecision(Boolean.TRUE.equals(response.getAllowed()));
        }
        catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return new EngineUnavailable();
        }
        catch (Exception ex) {
            return new EngineUnavailable();
        }
    }
}
```

The configuration combines the local check with the remote check:

```java
@Bean
SecurityFilterChain api(HttpSecurity http, OpenFgaClient fga) throws Exception {
    var viewer = new RelationAuthorizationManager(fga, "document", "viewer");
    http.authorizeHttpRequests(a -> a
            .requestMatchers("/documents/{id}")
                .access(allOf(AuthorityAuthorizationManager.hasAuthority("docs.read"), viewer))
            .anyRequest().denyAll());
    http.exceptionHandling(e -> e.accessDeniedHandler((req, res, ex) -> {
        boolean outage = ex instanceof AuthorizationDeniedException d
                && d.getAuthorizationResult() instanceof EngineUnavailable;
        res.setStatus(outage ? 503 : 403);
    }));
    return http.build();                   // authentication configuration omitted
}
```

`allOf` returns the result object of the manager that denied. That is why the handler can see `EngineUnavailable`. The lab results are:

| Case | Status | Engine calls |
|---|---|---|
| Scope present, relation present | 200 | 1 |
| Scope absent | 403 | 0 |
| Scope present, relation absent | 403 | 1 |
| Engine slow (3 s), fixed version | 503 after about 265 ms | 1 |
| Engine slow (3 s), broken version | 200 | 1 |

Use `setStatus(503)` in the handler and not `sendError(503)`. `sendError` starts an error dispatch to `/error`. Spring Security applies the URL rules to that dispatch as well, so `anyRequest().denyAll()` refused it, and the client received 403 in the lab.

### 6.3 What method security costs

`@EnableMethodSecurity` puts a proxy around the bean and one interceptor in the chain for each annotation type. Spring Security parses an expression once for each method and target class, then keeps it in a map. It builds the evaluation context on each call.

JMH results on JDK 25, for one call:

| Method | Time |
|---|---|
| No security | below 1 ns |
| `@PreAuthorize("hasRole('USER')")` | 0.6 to 0.9 µs |
| `@PreAuthorize("@authz.canRead(#id)")` with a trivial bean | 1.5 µs |
| `@PreAuthorize("#owner == authentication.name")` | about 2 µs |
| `@PreAuthorize` and `@PostAuthorize` together | 2.3 to 2.6 µs |
| `@PostFilter` on 1,000 items | 365 to 431 µs |
| The same filter as a Java loop | about 3 µs |

The machine was busy and the error bars are wide, so use only the orders of magnitude. They support three decisions:

- Do not remove method security from normal service methods for speed. One JDBC query costs far more than one microsecond.
- Do not put it on a method that runs in a tight loop. Check once at the entry point.
- Do not use `@PostFilter` on large lists. It evaluates the expression for each element, and the rows are already loaded.

The Spring Security documentation gives matching advice: grant authorities at login instead of writing complex expressions.

### 6.4 One rule set for the whole application

`AuthorizationManagerFactory` creates the managers behind `hasRole`, `hasAuthority`, and `authenticated`, for both URL rules and expressions. If you publish one as a bean, the change applies to all of them. The parent page shows its use for multi-factor authentication.

For a rule that repeats, define an annotation and a template:

```java
@Bean
static AnnotationTemplateExpressionDefaults templates() {
    return new AnnotationTemplateExpressionDefaults();
}

@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
@PreAuthorize("@fga.check('document', #id, '{relation}', 'user')")
@interface DocumentRelation {
    String relation();
}

@DocumentRelation(relation = "viewer")
Document read(String id) { ... }
```

The `fga` bean comes from the OpenFGA starter. It takes the user id from the current `Authentication`. On an engine error it throws an exception instead of returning `false`. Access is still refused, but the caller gets a server error unless you map the exception.

### 6.5 Transactions and `@PostAuthorize`

`@PostAuthorize` runs after the method. If the method writes, the write already happened. Whether it rolls back depends on the order of the two interceptors:

```java
// BROKEN: the transaction can commit before the check refuses the caller
@Transactional
@PostAuthorize("returnObject.owner == authentication.name")
Account close(long id) { ... }
```

```java
// FIX: decide before the write
@Transactional
public Account close(long id) {
    Account account = accounts.findById(id).orElseThrow();
    access.requireOwner(account);          // a @PreAuthorize method on another bean
    account.close();
    return account;
}
```

The Spring Security documentation describes a second way: set the order of the transaction interceptor so that it is outside the security interceptor. The explicit check is easier to review. `requireOwner` must be on a different bean, because a call on `this` does not go through the proxy.

### 6.6 Lists

A detail page needs one decision. A list page of 50 rows needs 50. There are three methods.

**Load a page, then check it.** This works when the user can see most rows.

```java
List<Document> visible(String user, List<Document> page) throws Exception {
    var checks = page.stream().map(d -> new ClientBatchCheckItem()
            .user("user:" + user)
            .relation("viewer")
            ._object("document:" + d.id())
            .correlationId(d.id())).toList();
    Set<String> allowed = fga.batchCheck(ClientBatchCheckRequest.ofChecks(checks))
            .get(300, TimeUnit.MILLISECONDS)
            .getResult().stream()
            .filter(r -> r.isAllowed())
            .map(r -> r.getCorrelationId())
            .collect(Collectors.toSet());
    return page.stream().filter(d -> allowed.contains(d.id())).toList();
}
```

This method compiles against SDK 0.11.2. It was not run against a real engine. The OpenFGA server accepts at most 50 checks in one batch by default. The page can also have fewer rows than the client asked for, so return a cursor and not a page count. A total count would reveal how many hidden rows exist.

**Ask the engine for the ids, then query.** This works when each user can see few objects. OpenFGA's `ListObjects` returns at most 1,000 results and stops after 3 seconds by default, and in both cases the answer can be partial. If you treat a partial list as complete, users lose sight of documents with no error.

**Keep a permission table beside the data.** Consume the engine's changes into a table of `(user or group, document)`, then join to it. The database can then filter, sort, and count in one query. The cost is a second copy that lags the engine. Check again with the engine when the user opens the object.

### 6.7 Caches and revoked access

A cached "yes" remains a "yes" after the access is removed. There are three caches to think about:

| Cache | Bound on stale access | Control |
|---|---|---|
| Authorities in a token | Token lifetime | Short tokens |
| OpenFGA check cache | Its configured lifetime. It is off by default | `HIGHER_CONSISTENCY` skips it for one call |
| A cache in your service | Your setting | Do not cache grants for sensitive actions |

```java
fga.check(request, new ClientCheckOptions()
        .consistency(ConsistencyPreference.HIGHER_CONSISTENCY));
```

Use the stronger setting for actions such as export, delete, and share, and directly after your own code changes a relation. Use the default for normal reads.

### 6.8 Audit and metrics

A denial is a security event, and a grant can be one too. Spring Security publishes events only if you add a publisher:

```java
@Bean
AuthorizationEventPublisher authorizationEvents(ApplicationEventPublisher publisher) {
    var events = new SpringAuthorizationEventPublisher(publisher);
    events.setShouldPublishResult(result -> result != null
            && (!result.isGranted() || result instanceof SensitiveGrant));
    return events;
}
```

`SensitiveGrant` stands for your own subclass of `AuthorizationDecision`. By default, the publisher sends only `AuthorizationDeniedEvent`. Grants are frequent, so select them with the predicate.

For metrics, record the engine latency and count three results separately: allowed, denied, and unavailable. If you add outages to denials, an engine failure looks like an attack. [Observability and Tracing](../observability_and_tracing/observability_and_tracing.md) covers the instrumentation.

---

## 7. Real-World Examples

- **Google Zanzibar.** The [2019 USENIX paper](https://www.usenix.org/conference/atc19/presentation/pang) describes one relation system for Calendar, Cloud, Drive, Maps, Photos, and YouTube. It reports trillions of access control lists, millions of checks per second, a 95th percentile below 10 milliseconds, and availability above 99.999 percent over 3 years. OpenFGA and SpiceDB follow its model. Note the latency: even Google's figure is about 10,000 times the cost of a local role check.
- **OpenFGA Spring Boot starter.** Version 0.5.x supports Boot 4.1 and later. Its `fga` bean is made for `@PreAuthorize`. Its default client timeouts are 10 seconds, which is much too long for a check inside a request.
- **OPA Spring Boot SDK.** The OPA project publishes an `AuthorizationManager` that sends subject, resource, action, and context to a policy path. You connect it with `.access(opaAuthorizationManager)`.

---

## 8. Tradeoffs

### Local rules against an external engine

| Dimension | Rules in the application | External engine |
|---|---|---|
| Latency for one check | About 1 µs | A network call |
| Availability | Same as the application | A new dependency for each request |
| Rule change | Code review and deployment | Policy release, for all services at once |
| Consistency across services | Each service has its own copy | One definition |
| Rules on deep relations | Recursive queries that you write | Built in |
| Tests | Unit tests | Policy tests plus integration tests |

### Methods for lists

| Method | Extra calls | Correct paging | Fresh |
|---|---|---|---|
| `@PostFilter` with a local rule | None | No | Yes |
| Batch check of a page | 1 for each 50 rows | With a cursor | Yes |
| Ids first, then query | 1 | Yes, inside the id limit | Yes |
| Local permission table | None on read | Yes | Lags the engine |

---

## 9. When to Use / When NOT to Use

**Use a composed `AuthorizationManager` when** a request rule needs more than one condition, or when you need to know which condition refused.

**Use method security when** the rule belongs to a business operation that more than one entry point calls, such as a controller and a message listener.

**Use an external engine when** several services share the same rules, users share objects with each other, or an auditor must read the policy.

**Do not use an external engine when** the rules are "role X can call endpoint Y" and a single service applies them. Authorities in the token are enough.

**Do not use `@PostFilter` when** the source can return an unbounded list.

**Do not use a permission cache when** the business cannot accept a delay after a revocation.

---

## 10. Common Pitfalls

**1. `null` as an error value.** See section 6.2. Test it: stop the engine in an integration test and assert that the response is not 200.

**2. The remote check comes first.** `allOf(viewer, hasAuthority("docs.read"))` is correct and slow. Each unauthorized caller costs an engine call, so a scanner that has no scope can still load the engine.

**3. The default timeout.** With a 10 second timeout, a slow engine holds each request thread for up to 10 seconds. The service then fails for routes that need no engine. Set a limit of a few hundred milliseconds on the future, and also set `openfga.read-timeout` and `openfga.connect-timeout`.

**4. One check for each row.** A list of 50 rows with `@PostFilter("@fga.check(...)")` makes 50 sequential calls. At 2 milliseconds for each call, that is 100 milliseconds on every page.

**5. An object id that the caller controls.** The check uses the id from the URL, and the handler then loads an object with an id from the body. The decision was correct for the wrong object. Load the object once, and check the id of the object that you loaded.

**6. A rule on the interface that nobody proxies.** Method security needs a Spring proxy. A call inside the same bean, or an object made with `new`, has no check. The parent page explains the cause, and [Spring Proxies](../spring_proxies/spring_proxies.md) explains the mechanism.

**7. Security context lost in parallel checks.** If you run checks on another thread, `authentication.get()` can find no user. Read the user first, then start the parallel work. See [Concurrency and Context Propagation](../spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md).

---

## 11. Technologies & Tools

| Tool | Version checked | Use |
|---|---|---|
| Spring Security | 7.2.1 | `AuthorizationManager`, method security, events |
| OpenFGA Java SDK | 0.11.2 | `check`, `batchCheck`, `listObjects` |
| OpenFGA Spring Boot starter | 0.5.1 | Client auto-configuration, the `fga` bean, Testcontainers support |
| OPA Spring Boot SDK | 2.0.1 | `OPAAuthorizationManager`. It is built on Boot 4.0.3 |
| SpiceDB Java client | 1.6.0 | gRPC client for SpiceDB |
| Cedar Java | 4.11.0 | Policy evaluation in the process |
| `spring-security-test` | 7.2.1 | `@WithMockUser` for method rules |

For the policy side, [Policy as Code and Compliance](../../devops/policy_as_code_and_compliance/policy_as_code_and_compliance.md) covers policy tests and releases.

---

## 12. Interview Questions with Answers

**Q: What happens when a custom AuthorizationManager returns null?**
**Short:** Null means abstain, and a manager that stands alone then lets the request through. Only a non-null result that is not granted causes a denial.

This lets managers with different scopes combine without conflict. It is dangerous in an error handler, because "the engine did not answer" becomes permission. In a lab test, a manager that returned `null` on a timeout gave 200 to a user with no access. Return `new AuthorizationDecision(false)` on every error path, and test with the engine stopped.

**Q: The policy engine is down. What should the API return?**
**Short:** Deny the request, but return 503 and not 403, so that clients retry and operators see an outage instead of a wave of permission errors.

Create a subclass of `AuthorizationDecision` for the outage and return it from the manager. The `AccessDeniedHandler` reads it from `AuthorizationDeniedException.getAuthorizationResult()`. A 403 is a final answer that clients can cache or show to the user. Some read-only routes can accept a different policy, but make that a written decision for each route.

**Q: Is method security slow?**
**Short:** No. A role check through the proxy takes about one microsecond. Remote checks and filters on large lists are what make authorization slow.

In a JMH test, `hasRole` took below 1 microsecond and a pre and post pair took below 3. A database query takes hundreds of times longer. The expression is parsed once and cached. Look for calls to a policy engine inside expressions, and for `@PostFilter` on long lists.

**Q: Why is @PostFilter a poor choice for a list endpoint?**
**Short:** It loads every row, then evaluates an expression for each one. It also breaks paging, because the page size is applied before the filter.

On 1,000 items it took about 400 microseconds against 3 for a Java loop, before any remote call. The larger cost is the query that returned rows only to discard them. A page of 20 rows can come back with 3. Put the condition in the query, or use an id list from the engine.

**Q: How do you authorize a list with a relationship-based engine?**
**Short:** Batch check one page if users see most rows, ask the engine for ids if they see few, and join a local permission table for large or searchable sets.

A batch check in OpenFGA takes 50 items by default, so it matches a page. `ListObjects` returns at most 1,000 ids and has a 3 second deadline, so check for a truncated answer. A local table supports sort and search, but it lags. In all cases, check the object again when the user opens it.

**Q: In what order do you combine a scope check and a relation check?**
**Short:** Put the scope check first. It reads the token in memory, and allOf stops at the first denial, so a caller without the scope never reaches the engine.

The final decision is the same in both orders. The load is not. With the local check first, a client with no scope caused zero engine calls in the lab. This also protects the engine from unauthenticated scans.

**Q: What does allOf return if every manager abstains?**
**Short:** It grants access by default, while anyOf denies by default. Pass an explicit denied decision to allOf when any of its managers can abstain.

The defaults follow the meaning of the words: no manager objected, and no manager agreed. The overload `allOf(new AuthorizationDecision(false), a, b)` changes the first case. Use it for each composition with a custom manager. It costs nothing and removes a class of open-access defects.

**Q: When do you choose OPA and when OpenFGA?**
**Short:** Choose OPA when the decision uses attributes that the caller can send. Choose OpenFGA when it depends on stored relations such as group membership and folder inheritance.

OPA evaluates a policy over an input document, so it suits rules on amount, region, or time. It has no natural store for millions of user-to-object relations. OpenFGA stores those relations and walks them. Some systems use both, with OPA for coarse rules at the gateway and OpenFGA for objects.

**Q: How can a @PostAuthorize method commit a write that it then refuses?**
**Short:** The check runs after the method. If the transaction interceptor is inside the security interceptor, the transaction commits before the check throws.

The client gets 403, but the row has changed. Read the object first, check it, and then write. As an alternative, order the transaction outside the security interceptor so that the exception causes a rollback. Use `@PostAuthorize` only for reads, where a refused result has no side effect.

**Q: A user lost access five minutes ago but can still open the file. Where do you look?**
**Short:** Look at each cached grant: authorities inside the token, the engine's check cache, a cache in the service, and a permission table that lags.

Start with the token, because its authorities stay valid until it expires. Then ask the engine directly with `HIGHER_CONSISTENCY`. If the engine says no, the stale answer is in your service. Define the acceptable delay for each action, and skip caches for sensitive ones.

**Q: Why not put all permissions into the JWT?**
**Short:** Object permissions change often and can number in the thousands, so the token gets large and stale. Keep coarse scopes in it and check objects at request time.

Each request carries the token, and many proxies limit the header size to a few kilobytes. A revocation has no effect until the token expires. Scopes such as `docs.read` are small and stable, so they fit. A rule such as "can view document 42" does not.

**Q: Why did sendError(503) in an AccessDeniedHandler reach the client as 403?**
**Short:** sendError starts an error dispatch to /error, and the URL rules apply to that dispatch too. With anyRequest().denyAll(), the dispatch is refused.

The lab showed this with Boot 4.2.1. Call `setStatus` and write the body yourself, which needs no dispatch. The other option is to permit the error dispatch explicitly. Test the status code from outside the application, because a unit test of the handler does not show the second dispatch.

**Q: How do you change what hasRole means across an application?**
**Short:** Publish an AuthorizationManagerFactory bean. Spring Security uses it to create the managers for URL rules and for method expressions.

Before you write a custom factory, check whether a role hierarchy or a role prefix setting does the job. The factory suits a condition that every rule must include, such as a second factor. One bean is easier to audit than an extra clause in 200 annotations.

**Q: How do you audit authorization decisions?**
**Short:** Publish a SpringAuthorizationEventPublisher bean. It sends an event for each denial by default, and a predicate selects which grants to publish too.

Grants are frequent, so do not publish all of them. Select sensitive actions, such as an export or a change of permission. Record the user, the object, the rule, and the result. Keep "engine unavailable" separate from "denied", or an outage will look like an attack.

**Q: What timeout do you give a policy check?**
**Short:** Give it a few hundred milliseconds at most, and less than the time budget of the endpoint. The OpenFGA client default of 10 seconds is too long inside a request.

With a 200 millisecond limit, the lab request failed closed in about 265 milliseconds. With the default, each slow check holds a thread and a connection for up to 10 seconds. Add a circuit breaker if the engine fails for long periods, and make the open state deny.

**Q: How do you test an application that uses an external policy engine?**
**Short:** Use a stub engine for allow, deny, timeout, and error in fast tests, and a real engine in a container for the model and the relation data.

The stub proves the Spring side, including the fail-closed path. The real engine proves that the model gives the answers you expect. Count engine calls in the stub, so that a change of check order fails a test. Keep the policy's own tests with the policy, not in each service.

---

## 13. Best Practices

1. Return a non-null decision from each custom manager that calls another system.
2. Combine with `allOf`, with the cheapest manager first, and pass an explicit result for the all-abstain case.
3. Give outages their own decision type and a 503 response.
4. Set a deadline on the future and on the HTTP client.
5. End URL rules with `denyAll()`.
6. Put list rules in the query. Use `@PostFilter` only for short, bounded lists.
7. Use meta-annotations for rules that repeat.
8. Check before you write. Keep `@PostAuthorize` for reads.
9. Write down the maximum delay after a revocation for each type of action.
10. Count allowed, denied, and unavailable as three separate metrics.
11. Test with the engine stopped.

---

## 14. Case Study

### Scenario: document sharing outgrows owner checks

This is a constructed exercise. The per-check costs come from section 6. The other numbers are assumptions.

**Start.** A document service uses `@PreAuthorize("#doc.owner == authentication.name")`. Then the product adds shared folders, groups, and link sharing. The team writes `@PostFilter("@access.canView(filterObject)")`, where `canView` runs two queries.

**Problem.** The list endpoint returns 50 documents. Each needs 2 queries of about 1 millisecond, so authorization adds about 100 milliseconds. Pages have uneven sizes, and a second service has its own copy of `canView` with a different rule for link sharing.

**Design.**

| Route | Method | Reason |
|---|---|---|
| `GET /documents/{id}` | Scope, then `Check` | One object |
| `GET /folders/{id}/documents` | Check the folder, then no check for each file | Files inherit from the folder in this product |
| `GET /documents?shared=me` | Ids from the engine, then a query | Few shared documents for each user |
| `GET /search` | Local permission table | Needs sort, rank, and count |
| `POST /documents/{id}/share` | `Check` with `HIGHER_CONSISTENCY` | Sensitive action |

The folder route has the largest gain. The model already says that a folder viewer can view its files, so one check replaces 50. Look for such a parent before you add a batch call.

**Migration in four steps:**

1. Write relations to the engine on each share, and backfill the old ones. The old rule still decides.
2. Run both rules and compare. Log each difference with the object id. The old rule still decides.
3. Fix the differences. Expect defects in both rules.
4. Let the engine decide, one route at a time. Keep the old rule behind a flag until the difference count stays at zero for a week.

**Failure test before each step 4.** Block the engine and send requests as a user without access. The expected result is 503 on engine routes and 200 on routes that need no engine. A 200 on an engine route is the `null` defect.

### Discussion points

- **Dual writes.** The share row and the relation are in two systems. If the second write fails, they disagree. Use an outbox, so that the relation follows the committed row.
- **New object, no relation yet.** A user creates a document and opens it at once. If the relation arrives by a queue, the first read can get 403. Write the owner relation in the request, or let the owner column answer for the owner.
- **Who can change the model?** One change applies to every service. Give the model an owner, tests, and a pinned version id in each service.

---

## Related / See Also

- [Spring Security Architecture](spring_security_architecture.md): the parent page
- [Spring Security with JWT and OAuth2](../spring_security_jwt_oauth/spring_security_jwt_oauth.md): where the scopes come from
- [Authentication and Authorization Systems](../../backend/auth_and_authorization_systems/auth_and_authorization_systems.md): RBAC, ABAC, ReBAC, and AuthZEN
- [Spring AOP](../spring_aop/spring_aop.md): interceptor order
- [Spring Transactions](../spring_transactions/spring_transactions.md): transaction interceptors and rollback
- [Multi-Tenancy and Isolation](../../backend/multi_tenancy_and_isolation/multi_tenancy_and_isolation.md): tenant boundaries below the application
