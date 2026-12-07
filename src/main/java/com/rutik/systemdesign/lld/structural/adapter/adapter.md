# Adapter Pattern
## 1. Pattern Name & Category

**Pattern:** Adapter (also known as Wrapper)
**Category:** Structural
**GoF Classification:** Structural Design Pattern (Gang of Four, "Design Patterns: Elements of Reusable Object-Oriented Software", 1994)

---

## 2. Intent

Convert the interface of a class into another interface that clients expect, enabling classes with incompatible interfaces to work together without modifying their source code.

---

## Intuition

> **One-line analogy**: An Adapter is like a power outlet converter — you plug your US device (client) into the adapter, which plugs into a European outlet (adaptee). The device works without modification; neither side needs to know about the other.

**Mental model**: You have existing code that uses interface A. You have a third-party library that provides interface B. You can't change either. An Adapter class implements A (what the client expects) but internally delegates to B (what the adaptee provides). The client sees interface A; the adapter translates calls to interface B. Two codebases that were incompatible now work together.

**Why it matters**: Adapters are the primary technique for integrating legacy systems, third-party libraries, and external APIs without modifying existing code. Every "wrapper" pattern you write is likely an Adapter. They enable the Open/Closed Principle — extend the system without modifying existing code.

**Key insight**: The Adapter doesn't add business logic — it only translates interfaces. If you're adding logic while adapting, you may be conflating Adapter with Decorator. Keep Adapters thin and focused purely on interface translation.

---

## 3. Problem Statement

### The Core Problem
You have existing client code that depends on a specific interface. You want to integrate a new class (or a third-party library) that provides the same functionality but exposes a completely different interface. You cannot modify either the client or the new class.

### Scenario: Legacy Payment System Integration
Your e-commerce platform has a `PaymentProcessor` interface with a `processPayment(double amount, String currency)` method. All checkout logic is built against this interface.

You now need to integrate a third-party payment gateway (e.g., Stripe SDK) which has a completely different API:
```
stripeClient.charge(long amountInCents, String currencyCode, String token)
```

Problems:
- The Stripe SDK is a third-party library — you cannot modify it.
- Rewriting all checkout code to use Stripe directly violates the Open/Closed Principle.
- You may switch payment providers again in the future.
- You might need multiple payment providers running simultaneously.

Without the Adapter pattern, you'd have messy conditional logic scattered throughout the checkout code, or you'd be forced to create a tight coupling to one specific vendor.

---

## 4. Solution

Introduce an **Adapter** class that:
1. Implements the `PaymentProcessor` interface (what the client expects).
2. Holds a reference to the `StripeClient` (the adaptee).
3. Translates calls from the client's interface into calls the adaptee understands.

The client only ever sees the `PaymentProcessor` interface. The adapter handles all translation — unit conversion, parameter reordering, data transformation — invisibly.

---

## 5. UML Structure

### Class Adapter (using inheritance)
```mermaid
classDiagram
    class Target {
        <<interface>>
        +request()
    }
    class Adaptee {
        +specificRequest()
    }
    class Adapter {
        +request()
    }
    Target <|.. Adapter : implements
    Adaptee <|-- Adapter : extends
    note for Adaptee "e.g., StripeClient"
    note for Adapter "request() delegates internally to specificRequest()"
```

*Adapter inherits from both `Target` and `Adaptee`, so `request()` and `specificRequest()` live in one class. This compiles in Java as `class Adapter extends Adaptee implements Target` because `Target` is an interface; GoF describe it as multiple inheritance because in C++ the Target is a class too. The Java cost is that a class adapter binds to exactly one adaptee class and exposes the adaptee's public API through the adapter.*

### Object Adapter (using composition — preferred)
```mermaid
classDiagram
    class Target {
        <<interface>>
        +request()
    }
    class Adaptee {
        +specificRequest()
    }
    class Client {
        -target: Target
        +doWork()
    }
    class Adapter {
        -adaptee: Adaptee
        +request()
    }
    Client --> Target : uses
    Target <|.. Adapter : implements
    Adapter --> Adaptee : holds reference
    note for Adaptee "e.g., StripeClient"
```

*`Adapter` implements `Target` and merely holds a reference to `Adaptee` (composition, not inheritance), so `Client` only ever depends on `Target` — this is the preferred Java approach because it avoids the multiple-inheritance coupling of the Class Adapter variant.*

### Two-Way (Bidirectional) Adapter
Implements both Target and Adaptee interfaces so objects from either side can use it.

---

## 6. How It Works

**Step-by-step mechanics:**

1. **Client calls** `target.request()` on what it believes is a normal `Target` object.
2. **The Adapter** receives this call. Its `request()` method is the entry point for translation.
3. **Translation happens** inside the adapter:
   - Parameter types are converted (e.g., `double` dollars → `long` cents).
   - Method names are mapped to the correct adaptee method.
   - Return types are converted back if needed.
4. **Adapter delegates** to `adaptee.specificRequest(translatedParams)`.
5. **The adaptee** executes its native logic and returns a result.
6. **The adapter translates** the return value back to the format the client expects.
7. **The client receives** a result in the format it understands — completely unaware of the adaptee.

```mermaid
sequenceDiagram
    participant Client
    participant Adapter
    participant Adaptee as Adaptee (StripeClient)

    Client->>Adapter: request()
    Note over Adapter: translate params<br/>(e.g. double dollars to long cents)
    Adapter->>Adaptee: specificRequest(translatedParams)
    Adaptee-->>Adapter: nativeResult
    Note over Adapter: translate result back<br/>to Target's format
    Adapter-->>Client: result
```

*The client calls `request()` believing it is talking to a plain `Target`; the Adapter silently translates parameters, delegates to `specificRequest()`, then translates the result back — the runtime version of the seven steps above.*

The client is decoupled from the adaptee. Neither needs to know about the other. Only the adapter knows both interfaces.

---

## 7. Key Components

| Component | Role | Description |
|-----------|------|-------------|
| **Target** | Interface the client expects | Defines the domain-specific interface that Client uses |
| **Client** | Consumer of the Target interface | Collaborates with objects conforming to the Target interface |
| **Adaptee** | The class being adapted | Has a useful interface but incompatible with Target |
| **Adapter** | The translator | Implements Target, wraps Adaptee, translates calls |

**Two variants:**
- **Class Adapter:** Adapter extends Adaptee and implements Target (legal in Java whenever Target is an interface; bound to one adaptee class)
- **Object Adapter:** Adapter holds a reference to Adaptee (uses composition — preferred in Java)

---

## 8. When to Use

- **Integrating third-party libraries** whose interfaces don't match your domain model.
- **Legacy system integration** where old code has a different interface than new code.
- **When you want to reuse existing classes** but their interface doesn't match what's needed.
- **When you're building a library** and want to provide a standard interface that works with various implementations.
- **Multiple provider support** (e.g., multiple payment gateways, multiple logging frameworks) where each provider has a different API but you want a unified interface.
- **Migrating gradually** from an old API to a new one without a big-bang rewrite.

### Concrete Examples
- Adapting Java's `Enumeration` to `Iterator`
- Adapting a `Socket` to an `InputStream`
- Adapting XML parsers behind a common `DocumentParser` interface
- Adapting different database drivers behind JDBC's `Connection` interface

---

## 9. When NOT to Use

- **When you can modify the source** — if you own both classes, just refactor instead of wrapping.
- **When the interfaces are too different** — if adapting requires significant business logic, consider a Facade or a service layer.
- **Premature abstraction** — don't create adapters speculatively for providers you haven't integrated yet.
- **When the interface gap is trivial** — a one-line translation doesn't need a full adapter class; a lambda or method reference suffices.
- **When you need object identity** — the adapter is a different object than the adaptee; code checking `instanceof` Adaptee will fail.

---

## 10. Pros

- **Open/Closed Principle:** Add new adaptees without changing client code.
- **Single Responsibility:** Translation logic is isolated in the adapter class.
- **Testability:** Clients are tested against the Target interface; adapters can be mocked.
- **Flexibility:** Swap adaptees by swapping adapters — clients notice nothing.
- **Reusability:** Existing classes (even third-party ones) can be reused without modification.
- **Separation of concerns:** Interface conversion is separated from business logic.
- **Gradual migration:** Can introduce new APIs alongside old ones via adapters.

---

## 11. Cons

- **Increased complexity:** Adds extra classes and indirection for what is sometimes simple delegation.
- **Runtime overhead:** Each call goes through an extra layer of indirection.
- **Transparency issues:** Callers don't know they're talking to an adapter; debugging can be confusing.
- **Not a complete match:** Some features of the adaptee may be impossible to expose through the Target interface.
- **Proliferation risk:** Teams sometimes create adapters for every class, even when unnecessary, leading to an adapter explosion.
- **Adapter debt:** Over time, adapters can accumulate and become a maintenance burden if the underlying APIs change.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Decoupling from specific implementations | A thin extra layer of indirection |
| Ability to swap providers easily | Slight increase in class count |
| Consistency — all providers look the same to clients | Some features of the adaptee may not be expressible through Target |
| Testability via interface-based mocking | Object identity is broken (adapter != adaptee) |
| Open/Closed compliance | Developers must know adapters exist when debugging |

---

## 13. Common Pitfalls

1. **Leaking adaptee types:** Exposing `StripeClient`-specific exceptions or return types through the adapter, defeating the abstraction.
2. **Fat adapter:** Putting business logic inside the adapter instead of just translation. Adapters should be dumb translators.
3. **Ignoring bidirectionality:** In some protocols, both sides need to call each other; a one-way adapter breaks the contract.
4. **Not handling exceptions:** The adaptee may throw its own exception types; the adapter must catch and remap them to Target-compatible exceptions.
5. **Stateful adaptees:** If the adaptee is stateful, the adapter must carefully manage that state, especially in concurrent environments.
6. **Forgetting null safety:** When translating parameters, null values from the client may not map naturally to the adaptee's expected types.
7. **Over-adapting:** Creating adapters for every class "just in case" — this adds complexity without corresponding value.

---

## 14. Real-World Usage

### Production Anchor: Legacy LDAP -> OAuth2 Migration

*Worked scenario, not a report on a named company. Every figure below (call-site counts, latencies, the 1.2µs adapter overhead) is an illustrative number for this one hypothetical setup, chosen so the tradeoffs are concrete — not a published benchmark.*

A mid-size SaaS platform has 40 call sites scattered across 12 microservices invoking an in-house `LdapAuthService` running against an aging Active Directory cluster. Scale: ~500 auth requests/sec at peak, p99 latency 80ms, 99.95% availability requirement. Leadership decides to migrate to Okta OAuth2 over 6 months, but a flag-day cutover is impossible — different services have different release trains. Solution: introduce a new `AuthProvider` interface; build `OAuth2AuthProvider` (new) and `LdapAuthProviderAdapter` (wraps the legacy service). Callers depend only on `AuthProvider`; a feature flag routes between the two. Net result: zero changes to the 40 call sites during migration; rollback is a config flip.

```mermaid
classDiagram
    class CallSites
    class AuthProvider {
        <<interface>>
        +authenticate(username, password) AuthResult
        +lookup(username) UserPrincipal
    }
    class OAuth2Provider {
        +authenticate(username, password) AuthResult
        +lookup(username) UserPrincipal
    }
    class LdapAuthProviderAdapter {
        -legacy: LdapAuthService
        +authenticate(username, password) AuthResult
        +lookup(username) UserPrincipal
    }
    class Okta
    class LdapAuthService

    CallSites --> AuthProvider : calls
    AuthProvider <|.. OAuth2Provider : implements
    AuthProvider <|.. LdapAuthProviderAdapter : implements
    OAuth2Provider --> Okta : delegates to
    LdapAuthProviderAdapter --> LdapAuthService : wraps (adaptee)

    note for CallSites "40 call sites across 12 microservices"
    note for OAuth2Provider "new code"
    note for LdapAuthProviderAdapter "translates calls; maps LdapException to AuthException"
    note for LdapAuthService "legacy, untouched"
```

*`AuthProvider` is the Target both implementations realize; `LdapAuthProviderAdapter` is the Adapter wrapping the legacy `LdapAuthService` (Adaptee), while `OAuth2Provider` is a direct, non-adapted implementation — the 40 call sites depend only on `AuthProvider` and a feature flag picks which implementation they get.*

```java
// Target interface — what callers depend on
public interface AuthProvider {
    AuthResult authenticate(String username, String password) throws AuthException;
    UserPrincipal lookup(String username) throws AuthException;
}

// Adapter — wraps legacy LdapAuthService behind the new interface
public final class LdapAuthProviderAdapter implements AuthProvider {
    private final LdapAuthService legacy;          // adaptee
    private final MeterRegistry metrics;

    public LdapAuthProviderAdapter(LdapAuthService legacy, MeterRegistry metrics) {
        this.legacy = Objects.requireNonNull(legacy);
        this.metrics = metrics;
    }

    @Override
    public AuthResult authenticate(String username, String password) throws AuthException {
        Timer.Sample s = Timer.start(metrics);
        try {
            LdapBindResult r = legacy.bind(username, password.toCharArray());
            return new AuthResult(r.getDn(), r.getGroups(), Instant.now().plusSeconds(3600));
        } catch (LdapException e) {
            // anti-pattern fix: do NOT leak LdapException to callers
            throw mapException(e);
        } finally {
            s.stop(metrics.timer("auth.ldap.adapter"));
        }
    }

    @Override
    public UserPrincipal lookup(String username) throws AuthException {
        try {
            LdapEntry entry = legacy.searchByUid(username);
            return new UserPrincipal(entry.getUid(), entry.getEmail(), entry.getGroups());
        } catch (LdapException e) {
            throw mapException(e);
        }
    }

    private AuthException mapException(LdapException e) {
        if (e.getResultCode() == 49) return new InvalidCredentialsException(e);   // LDAP 49 = invalidCredentials
        if (e.getResultCode() == 32) return new UserNotFoundException(e);         // LDAP 32 = noSuchObject
        return new AuthException("LDAP failure", e);
    }
}
```

```java
// Wiring — feature flag selects implementation; callers never know
@Configuration
class AuthConfig {
    @Bean
    AuthProvider authProvider(@Value("${auth.provider}") String which,
                              LdapAuthService ldap, OktaClient okta, MeterRegistry m) {
        return switch (which) {
            case "ldap"   -> new LdapAuthProviderAdapter(ldap, m);
            case "oauth2" -> new OAuth2AuthProvider(okta, m);
            default       -> throw new IllegalStateException("Unknown provider: " + which);
        };
    }
}
```

### Famous Codebase Usages

- `java.io.InputStreamReader` — adapts a byte `InputStream` to a character `Reader` using a `Charset`. Constructor: `new InputStreamReader(in, StandardCharsets.UTF_8)`.
- `java.io.OutputStreamWriter` — symmetric `OutputStream` to `Writer` adapter.
- `java.util.Arrays.asList(T...)` — adapts a varargs array to a fixed-size `List` view backed by the array (mutations write through; `add`/`remove` throw `UnsupportedOperationException`).
- `java.nio.channels.Channels.newInputStream(ReadableByteChannel)` / `Channels.newChannel(InputStream)` — bidirectional adapters between the stream API and the NIO channel API.
- `Enumeration.asIterator()` plus `Collections.list(Enumeration)` and `Collections.enumeration(Collection)` — adapters between `Enumeration` and `Iterator`/`Collection`.
- `org.apache.logging.slf4j.Log4jLogger` (in `log4j-slf4j2-impl`) — adapts a Log4j 2 `ExtendedLogger` to the SLF4J `Logger` interface, so application code can stay on SLF4J while the backend is Log4j 2. `org.slf4j.bridge.SLF4JBridgeHandler` is the mirror image: a `java.util.logging.Handler` that routes JUL records into SLF4J.
- Spring MVC `org.springframework.web.servlet.HandlerAdapter` with implementations `RequestMappingHandlerAdapter`, `HttpRequestHandlerAdapter`, `SimpleControllerHandlerAdapter` — lets `DispatcherServlet` invoke any handler type through one `handle(req, resp, handler)` method.
- Android `RecyclerView.Adapter` — adapts arbitrary backing data (List, Cursor, Room paging source) to `RecyclerView`'s `onBindViewHolder` contract.

### Anti-patterns

**1. Adapter doing business logic, not translation**
```java
// BROKEN — adapter validates, charges fees, logs audit events
public class LegacyPaymentAdapter implements PaymentGateway {
    public PaymentResult charge(Money amount, Card card) {
        if (amount.isNegative()) throw new IllegalArgumentException();    // validation
        Money withFee = amount.add(amount.multiply(0.029));               // business logic
        auditLog.record("CHARGE", card.last4(), withFee);                 // cross-cutting
        return legacy.doCharge(card.pan(), withFee.cents());
    }
}
// FIX — adapter ONLY translates the interface; business stays where it belongs
public class LegacyPaymentAdapter implements PaymentGateway {
    private final LegacyPaymentClient legacy;
    public PaymentResult charge(Money amount, Card card) {
        LegacyTxn t = legacy.doCharge(card.pan(), amount.cents());
        return new PaymentResult(t.id(), t.status() == 0 ? OK : DECLINED);
    }
}
// Validation, fees, and auditing belong in PaymentService, which calls the adapter.
```

**2. Two-way adapter creating a circular dependency**
```java
// BROKEN — one class implements BOTH interfaces and translates each way
public class BiDirAdapter implements NewApi, OldApi {
    private NewApi newSide; private OldApi oldSide;     // both sides depend on this class
    // Now NewApi callers and OldApi callers both transit the same hub; any change cascades both ways.
}
// FIX — two one-way adapters plus a pure mapper
public class OldToNewAdapter implements NewApi { private final OldApi target; ... }
public class NewToOldAdapter implements OldApi { private final NewApi target; ... }
public final class PayloadMapper { static NewDto toNew(OldDto o) {...} static OldDto toOld(NewDto n) {...} }
```

**3. Adapter leaking adaptee exceptions**
```java
// BROKEN — LdapException propagates; every caller now transitively depends on the LDAP SDK
public AuthResult authenticate(String u, String p) throws LdapException {   // <- leak
    return new AuthResult(legacy.bind(u, p.toCharArray()).getDn());
}
// FIX — catch adaptee-specific exceptions, rethrow as domain exceptions
public AuthResult authenticate(String u, String p) throws AuthException {
    try { return new AuthResult(legacy.bind(u, p.toCharArray()).getDn()); }
    catch (LdapException e) { throw mapException(e); }
}
```

### Performance and Correctness Numbers

- Adapter call overhead in the LDAP scenario: 1.2µs added per call (one virtual dispatch + exception mapping table lookup) — negligible vs. the 80ms LDAP bind latency.
- The 40 call sites required zero edits during migration; the cutover PR changed only `application.yml` (`auth.provider: oauth2`).
- Post-migration, removing the adapter and the legacy service was a 1-day cleanup with no behavior risk because the new provider had been exercised in production for 8 weeks behind the flag.

### Migration Story

Month 1: introduce `AuthProvider` interface; ship `LdapAuthProviderAdapter` as the default — production behavior unchanged. Month 2-3: add `OAuth2AuthProvider`; enable for 1% of internal users via flag; compare results in shadow mode (call both, log mismatches). Month 4: ramp OAuth2 to 50%, then 100%. Month 5: legacy LDAP routes deprecated, alarms removed. Month 6: delete adapter, delete `LdapAuthService`, remove `org.springframework.ldap` dependency. The Adapter pattern made the migration reversible at every step — a property worth far more than the 1.2µs of overhead.

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Adapter vs Bridge vs Facade](../../pattern_comparisons/Adapter_vs_Bridge_vs_Facade.md).

| Pattern | Intent | Key Difference |
|---------|--------|----------------|
| **Adapter** | Make incompatible interfaces work together | Changes the interface of an existing object |
| **Decorator** | Add responsibilities to an object | Same interface in and out; wraps to add behavior |
| **Facade** | Provide a simplified interface to a subsystem | Defines a new simplified interface; doesn't make two existing ones compatible |
| **Proxy** | Control access to an object | Same interface; focus is access control, not interface translation |
| **Bridge** | Decouple abstraction from implementation | Separates a hierarchy into two dimensions designed to vary independently |

**Adapter vs. Decorator:** Adapter changes the interface; Decorator keeps the same interface but adds behavior.
**Adapter vs. Facade:** Facade simplifies a subsystem's interface from scratch; Adapter translates between two existing interfaces.
**Adapter vs. Proxy:** Proxy preserves the exact interface; Adapter changes it.

---

## 16. Interview Questions with Answers

### Common Questions

**Q: What is the Adapter pattern and when would you use it?**
**Short:** Adapter converts one interface into another that a client expects, letting incompatible interfaces work together.

A: The Adapter pattern converts one interface to another that a client expects. Use it when integrating third-party libraries or legacy systems whose interfaces differ from your domain model.

**Q: What's the difference between Class Adapter and Object Adapter?**
**Short:** Class Adapter uses inheritance to extend the adaptee; Object Adapter uses composition and is preferred in Java.

A: Class Adapter uses inheritance — `class Adapter extends Adaptee implements Target`, which does compile in Java whenever Target is an interface (the common Java case); GoF call it multiple inheritance because in C++ Target is a class as well. Object Adapter uses composition, holding an Adaptee reference — the preferred approach in Java because one adapter works for every adaptee subclass, the adaptee can be swapped or mocked at runtime, and the adaptee's public API is not re-exported through the adapter. A class adapter also cannot adapt a `Target` that is itself a class. Reach for it only when you also want to override some of the adaptee's behavior.

**Q: How does Adapter differ from Facade?**
**Short:** Adapter reconciles two incompatible interfaces; Facade creates a new simplified interface over a complex subsystem.

A: Adapter makes two existing incompatible interfaces work together. Facade creates a new simplified interface to a complex subsystem. Adapter is about compatibility; Facade is about simplification.

**Q: How does Adapter differ from Decorator?**
**Short:** Adapter changes an object's interface, while Decorator preserves the interface and only adds behavior.

A: The key difference is the interface: Adapter changes it, Decorator preserves it. A Decorator wraps an object to add behavior while keeping the same interface; an Adapter wraps to translate between interfaces.

**Q: Give a real-world example from the Java SDK.**
**Short:** InputStreamReader adapts the byte-based InputStream interface to the character-based Reader interface.

A: `InputStreamReader` is a classic example — it adapts the byte-stream `InputStream` interface to the character-stream `Reader` interface, translating bytes to characters using a specified charset.

**Q: How does Adapter differ from Bridge — they both wrap an object behind an interface?**
**Short:** Adapter retrofits an existing incompatible interface; Bridge is designed upfront so two hierarchies can vary independently.

A: The structural shape is similar (an object holding a reference to another and delegating), but the intent and timing differ. Adapter is retrofitted after the fact to make an already-existing, incompatible interface work with code that wasn't designed with it in mind — the Adaptee's interface is fixed and "wrong" from the client's perspective. Bridge is designed upfront, before either hierarchy has incompatible code, specifically so an abstraction hierarchy and an implementation hierarchy can each evolve and vary independently. In short: reach for Adapter when integrating something that already exists and doesn't fit; reach for Bridge when you're designing two axes of variation from day one.

**Q: What is a two-way (bidirectional) adapter and when is it needed?**
**Short:** A two-way adapter implements both Target and Adaptee interfaces so either side can be passed to the other's code.

A: A two-way adapter implements both the Target and Adaptee interfaces so objects on either side can be passed to code expecting the other interface, without either side knowing an adapter is involved. It's needed when two systems need to call into each other symmetrically — for example, adapting between `java.util.Iterator` and an older `Enumeration`-based API where code on both sides may hand objects back and forth. The risk is that a single class implementing both interfaces becomes a hub that couples both hierarchies together, so changes to either interface can ripple through the shared adapter. In practice, prefer two separate one-way adapter classes (`OldToNewAdapter` and `NewToOldAdapter`) plus a shared mapper, unless the bidirectional case is simple and stable.

**Q: How would you adapt a single-method interface using a lambda instead of writing a full adapter class?**
**Short:** A functional-interface Target can be adapted directly with a lambda or method reference, skipping a dedicated class.

A: When the Target is a functional interface (a single abstract method), you can often skip the adapter class entirely and use a lambda or method reference that calls the adaptee directly. For example, if `Target` is `interface Validator { boolean isValid(String s); }` and the adaptee is a third-party `LegacyStringChecker` with a `check(String)` method, you can write `Validator v = legacyChecker::check` instead of a dedicated `LegacyCheckerAdapter` class. This works because Java's functional interfaces let any compatible method reference or lambda serve as an implicit adapter at the call site. Use this lightweight approach for one-off, single-method translations; switch to a full adapter class once you need to adapt multiple methods, hold state, or translate exceptions.

**Q: How does the Adapter pattern relate to the Dependency Inversion Principle?**
**Short:** Adapter satisfies DIP by letting high-level code depend on a Target interface it owns, not on the low-level detail.

A: Adapter is one of the primary mechanisms for satisfying DIP in practice — high-level code depends on an abstraction (the Target interface) that it owns, and the Adapter, not the high-level code, depends on the low-level concrete adaptee. Without the adapter, the high-level checkout logic would directly depend on `StripeClient`, a low-level detail, inverting the desired dependency direction. With the adapter, `PaymentProcessor` is owned by the domain layer, and `StripeAdapter` implements it while depending downward on the Stripe SDK — dependencies point toward the abstraction, not away from it. This is why Adapter is so common at architectural boundaries (ports and adapters / hexagonal architecture): the "port" is the Target interface and the "adapter" is literally this pattern.

**Q: What other adapter examples exist in the Java standard library besides `InputStreamReader`?**
**Short:** Arrays.asList, Executors.callable, and Channels.newInputStream are all Object Adapters built into the JDK.

A: `Arrays.asList(T...)`, `Executors.callable(Runnable)`, `Channels.newInputStream(...)` and `Enumeration.asIterator()` are all Object Adapters in the JDK. `Arrays.asList` adapts a fixed-size array to the `List<T>` interface: mutations write through to the backing array, but structural operations like `add`/`remove` throw `UnsupportedOperationException` because the array can't be resized. `Executors.callable(Runnable)` adapts a `Runnable` (which returns nothing) to a `Callable<Object>` (which returns a value), letting a `Runnable` be submitted where a `Callable` is required. `java.nio.channels.Channels` adapts in both directions between the blocking stream API and the NIO channel API — `newInputStream(ReadableByteChannel)` and `newChannel(InputStream)` — and `Enumeration.asIterator()` is a one-call default-method adapter from the old enumeration protocol to `Iterator`. These examples illustrate that adapters are everywhere once you start treating "wrap a thing in an interface my code expects" as the pattern's signature.

**Q: How do you unit test an adapter in isolation?**
**Short:** Test the adapter against a mocked Adaptee, asserting Target calls translate into correct Adaptee calls and back.

A: Test the adapter against a mock or stub of the Adaptee, asserting that calls to the Target interface translate into the correct Adaptee calls with correctly transformed parameters, and that Adaptee responses (including exceptions) are correctly translated back. For the `LdapAuthProviderAdapter` example, you'd mock `LdapAuthService` to throw an `LdapException` with result code 49 and assert the adapter throws `InvalidCredentialsException`, without needing a real LDAP server. Because the adapter's only job is translation, its tests should be pure unit tests with no I/O — if a test needs a real database or network call, that logic probably belongs in the adaptee or a higher layer, not the adapter. Keep a separate, smaller suite of integration tests that exercise the adapter against the real adaptee to catch interface drift (e.g., the third-party SDK changing its method signatures).

**Q: Does the extra indirection layer in an Adapter cause a meaningful performance hit?**
**Short:** The indirection from an Adapter is almost always negligible, typically costing well under a microsecond per call.

A: In almost all cases, no — the cost is one additional virtual method call plus whatever lightweight transformation (unit conversion, field mapping) the adapter performs, typically sub-microsecond. In the LDAP-to-OAuth2 migration example, the adapter added about 1.2 microseconds per call against an 80ms LDAP bind latency — utterly negligible. The exception is adapters that perform expensive translation on every call (e.g., full object graph serialization/deserialization, reflection-based mapping per invocation) — in those cases, cache the mapping logic or precompute reusable converters rather than rebuilding them per call. As a practical guideline, profile before assuming the adapter is a bottleneck; the interface mismatch it solves is almost always worth far more than the translation cost.

**Q: Should an adapter let the adaptee's exceptions escape to the client?**
**Short:** No, it must translate them into the target's exception vocabulary, or callers end up coupled to the very implementation the adapter hides.
A: No — an adapter that converts the method signatures but lets a `SQLException` or a vendor SDK's error type propagate has only half-adapted, because every caller must now catch a type that belongs to the implementation you were isolating them from, and swapping the adaptee breaks all of them. The adapter is the correct and only place for that translation: catch the adaptee's exceptions, map them to the target's declared exceptions, and preserve the original as the cause so nothing is lost for debugging. Spring's data access layer is the reference example, translating vendor-specific `SQLException` error codes into a single unchecked `DataAccessException` hierarchy so application code expresses "duplicate key" once rather than per database. Map deliberately rather than blanket-wrapping everything into one type, since collapsing a retryable timeout and a permanent constraint violation into the same exception destroys the caller's ability to react.

**Q: What do you do when the adaptee simply cannot do something the target interface requires?**
**Short:** Fail loudly with UnsupportedOperationException or narrow the target interface; never fake success, which turns a missing feature into silent data loss.
A: You have three honest options and one dishonest one. Throw `UnsupportedOperationException` from that method, which is what the JDK does when `Arrays.asList` produces a fixed-size view whose `add` cannot work — the caller finds out immediately and loudly. Narrow the target interface so the unsupported operation is not part of the contract, splitting a read-write port into a read-only one when some adaptees are read-only, which is Interface Segregation applied to the problem. Or emulate the behaviour in the adapter when it is genuinely feasible, accepting that the adapter now holds logic and needs its own tests. The dishonest option is a silent no-op that returns success, which converts a missing capability into corrupted data discovered weeks later. If more than one or two methods need stubbing out, the interfaces are too far apart and you should question the abstraction rather than the adapter.

**Q: How do you adapt a push-based callback API to a pull-based interface?**
**Short:** You need a buffer between them, because the producer decides when data arrives and the consumer decides when to read, so the queue must be bounded.
A: With a queue and a handoff, because the two styles disagree about who controls timing: the callback API calls you whenever it likes, while an `Iterator` or `InputStream` is read on the consumer's schedule. The adapter registers a listener that enqueues, and `next()` blocks on the queue until an element or an end-of-stream sentinel arrives, which also means propagating a producer-side error as a poison entry so the consumer sees an exception rather than hanging forever. The critical design decision is the queue bound, since an unbounded queue turns a fast producer into an out-of-memory error and a bounded one forces you to choose whether to block the producer's callback thread, drop, or fail. This is by far the most expensive adapter shape — it introduces a thread boundary, a buffer, and a shutdown protocol — so before writing it, check whether the library already offers a pull-style or reactive API.

**Q: Is an adapter instance safe to share between threads?**
**Short:** Only if the adapter holds no state of its own and the adaptee is thread-safe; a buffering adapter carries state between calls and must not be shared.
A: Only if it holds no state of its own and the adaptee is itself thread-safe. Many useful adapters are stateful by nature. `java.util.Scanner` adapts an `InputStream` or `Readable` to a token API and keeps a buffer and a match position between calls, and its Javadoc says it is not safe for multithreaded use without external synchronization. `InputStreamReader` keeps a charset decoder that holds the leading bytes of a partly read multi-byte character; it takes an internal lock on each read, so no character is corrupted, but two threads that share it each get an arbitrary slice of the text. A pure signature-translating adapter with only a `final` adaptee field is fine to share, and is the shape to aim for. Where the adapter must buffer, treat it as a per-thread or per-operation object exactly as you would the stream itself, and say so in its documentation, because callers reasonably assume a thin wrapper inherits the adaptee's thread-safety and it usually does not.

**Q: In a ports-and-adapters architecture, which module owns the adapter and which way do the dependencies point?**
**Short:** The domain owns the port interface and depends on nothing; the adapter lives in an outer module that depends inward and implements it.
A: The domain defines the port — an interface written in the domain's own vocabulary, such as `PaymentGateway` with domain types and domain exceptions — and knows nothing about who implements it. The adapter lives in an infrastructure module that depends on both the domain and the third-party SDK, implements the port, and is wired in at the composition root. That direction is the whole point, and it is Dependency Inversion made concrete: the arrow points inward, so replacing the vendor changes one outer module and recompiles nothing in the core. The mistake that undoes it is letting vendor types appear in the port's signature, at which point the domain depends on the SDK through the interface and the adapter is decoration. Check by asking whether the domain module still compiles with the vendor jar removed; if not, the boundary is in the wrong place.

---

### What Interviewers Look For
- Clear articulation of the interface mismatch problem
- Understanding of composition over inheritance
- Ability to distinguish from Decorator, Facade, and Proxy
- Concrete real-world example (not just textbook)
- Awareness of exception translation as a real concern

---

## Cross-Perspective: HLD Connections

**HLD View — Where Adapter Appears in Distributed Systems**

- **Third-party API integration** — Wrapping a legacy payment gateway's SOAP/XML API behind a clean JSON interface that matches your internal `PaymentProvider` contract. The adapter absorbs the translation; your code never sees the external format.
- **Protocol adapters** — API gateways translate between REST (HTTP/JSON) and gRPC (HTTP/2 + Protobuf). The adapter wraps the gRPC stub and exposes a REST interface to external clients.
- **Event format normalization** — In event-driven systems, events from multiple third-party sources arrive in different schemas. An adapter normalizes each source to a canonical internal event format before publishing to the internal bus.
- **Storage abstraction** — A `BlobStorageAdapter` wraps AWS S3, GCS, and Azure Blob Storage behind a common `BlobStorage` interface. Switching cloud providers means deploying a different adapter, not touching application code.

---

## 17. Best Practices

1. **Prefer Object Adapter over Class Adapter** in Java — composition is more flexible than inheritance.
2. **Keep adapters thin** — only translate; no business logic inside.
3. **Translate exceptions** — don't let adaptee-specific exceptions leak through; catch and remap to domain exceptions.
4. **Name clearly** — use the `XxxAdapter` naming convention so the role is obvious.
5. **Consider interfaces on both sides** — program the adapter to the Target interface and the Adaptee's narrowest useful interface to minimize coupling.
6. **One adapter per adaptee** — don't try to make a single adapter translate multiple incompatible adaptees; use separate adapters.
7. **Handle null and edge cases** — translate empty results, null values, and error conditions explicitly.
8. **Document the translation** — comment why each translation step exists, especially non-obvious type conversions.
9. **Use dependency injection** — inject the adaptee into the adapter rather than constructing it internally, for testability.
10. **Consider using Factory or Registry** — when you have many adapters for different providers, use a factory to select the right adapter at runtime.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| `java.io.InputStreamReader` / `OutputStreamWriter` | The JDK's canonical adapter: a byte stream presented as a character stream, with the charset as the conversion rule | Any byte-to-text boundary; the textbook example to name in an interview |
| `java.util.Arrays.asList(array)` | An array adapted to the `List` interface — fixed size, and writes pass through to the backing array | Reading an array through collection APIs; note it is a **view**, not a copy |
| `java.util.Collections.enumeration` | Adaptation between the legacy `Enumeration` and `Iterator` / `List`, in both directions with its partner `Collections.list` | Bridging old APIs that still return `Enumeration` |
| `java.util.concurrent.Executors.callable(Runnable)` | A `Runnable` adapted to `Callable<Object>` so it can be submitted where a result type is required | Mixing task shapes in one executor API |
| MapStruct | Compile-time generated adapters between entity and DTO types, with unmapped properties reported at build time | DTO conversion at scale — reflection-free and checked by the compiler |
| SLF4J / Logback | SLF4J providers (`logback-classic`, `log4j-slf4j2-impl`, `slf4j-simple`) adapt the SLF4J API to a backend chosen at deploy time by what is on the classpath; `jul-to-slf4j` adapts `java.util.logging` into SLF4J | Unifying logging across libraries that each picked a different API |
| PrometheusMeterRegistry / OtlpMeterRegistry | Micrometer registry implementations: one instrumentation API adapted to each monitoring backend's wire format | Instrumenting once and exporting anywhere |
| HttpMessageConverter / RequestMappingHandlerAdapter | Adaptation between HTTP bodies and Java types, and between the DispatcherServlet and heterogeneous handler kinds | Extending Spring MVC to a new content type or handler style |
| `jakarta.xml.bind.annotation.adapters.XmlAdapter` | A declarative adapter between a bound Java type and its XML representation | JAXB marshalling of types the framework cannot map directly |

Prefer the **object adapter** (delegation) over the class adapter (inheritance) in Java: it works with `final` adaptees, allows one adapter to wrap several adaptees, and keeps the adaptee's methods out of the adapter's public surface — and Java's single inheritance often makes the class adapter impossible anyway. The recurring bug is the leaky adapter: `Arrays.asList` throwing `UnsupportedOperationException` on `add`, or an adapter that translates the happy path but lets the adaptee's exception types escape unchanged.
