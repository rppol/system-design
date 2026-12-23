# Decorator Pattern
## 1. Pattern Name & Category

**Pattern:** Decorator (also known as Wrapper)
**Category:** Structural
**GoF Classification:** Structural Design Pattern (Gang of Four, "Design Patterns: Elements of Reusable Object-Oriented Software", 1994)

---

## 2. Intent

Attach additional responsibilities to an object dynamically at runtime by wrapping it in decorator objects that share the same interface, providing a flexible alternative to subclassing for extending functionality.

---

## Intuition

> **One-line analogy**: Decorator is like adding toppings to a pizza — you start with a base pizza, add cheese (wraps it), add mushrooms (wraps that), add peppers (wraps that). Each layer adds to the previous without changing the interface; the result "is-a" pizza at every step.

**Mental model**: You want to add features to an object without subclassing (which creates a class explosion: LoggedSortedFilteredList, SortedFilteredList, LoggedFilteredList...). Instead, you wrap the object: `new LoggingList(new SortedList(new FilteredList(original)))`. Each wrapper implements the same interface as the wrapped object, adding behavior before/after delegation. You can compose any combination at runtime.

**Why it matters**: Decorator enables open/closed compliance — you add behavior by wrapping, not by modifying. Java's I/O streams (BufferedInputStream, GZIPInputStream) are the canonical example: wrap any InputStream with any combination of compression, buffering, encryption. Spring's AOP, Python's @decorators, and middleware patterns all implement this idea.

**Key insight**: The key requirement is that the Decorator and the wrapped component share the same interface — this is what enables transparent composition. A client using the wrapped object doesn't know or care how many layers of decoration exist.

---

## 3. Problem Statement

### The Core Problem
You want to add behavior to individual objects without affecting other objects of the same class. Using inheritance to add every combination of features creates a subclass explosion. Behaviors need to be mixed, matched, and stacked in various combinations, often at runtime.

### Scenario: I/O Stream Enhancement
You are building a data processing pipeline. You need streams with various optional capabilities:
- Basic file reading
- Buffering (for performance)
- GZIP decompression
- AES encryption/decryption
- Base64 encoding/decoding
- Progress tracking
- Checksum validation

With inheritance, every combination needs its own class:
```
FileInputStream
BufferedFileInputStream
GzipFileInputStream
EncryptedFileInputStream
BufferedGzipFileInputStream
BufferedEncryptedFileInputStream
GzipEncryptedFileInputStream
BufferedGzipEncryptedFileInputStream
... (2^n combinations for n features)
```

With 7 features, you'd need up to 2^7 = 128 classes to cover every combination. Adding one more feature doubles that to 256 — one new subclass for every combination that already exists. This is clearly untenable.

Additionally:
- You can't mix features at runtime with inheritance.
- Each combination class duplicates the logic of its parents.
- You can't add a feature to just one stream instance — it applies to all objects of that class.

---

## 4. Solution

Define a **Decorator base class** that:
1. Implements the same interface as the component it wraps.
2. Holds a reference to a component.
3. Delegates all calls to the wrapped component, optionally adding behavior before or after.

Concrete Decorators extend the base decorator and add specific behavior. You compose them by wrapping:
```java
InputStream in = new CheckedInputStream(
                     new GZIPInputStream(
                         new BufferedInputStream(
                             new FileInputStream("data.gz"))), new CRC32());
```

Each wrapper adds one layer of behavior. The chain is transparent — everything still looks like an `InputStream`.

---

## 5. UML Structure

```mermaid
classDiagram
    class Component {
        <<interface>>
        +operation()
    }
    class FileStream {
        +operation()
    }
    class Decorator {
        <<abstract>>
        -wrapped : Component
        +operation()
    }
    class BufferedDecorator {
        +operation()
    }
    class GzipDecorator {
        +operation()
    }
    class ChecksumDecorator {
        +operation()
    }

    Component <|.. FileStream
    Component <|.. Decorator
    Decorator o-- Component : wraps
    Decorator <|-- BufferedDecorator
    Decorator <|-- GzipDecorator
    Decorator <|-- ChecksumDecorator
```

*`Component` defines the shared interface; `FileStream` is the ConcreteComponent supplying the base behavior. The abstract `Decorator` implements `Component` and aggregates (`wraps`) another `Component`, delegating every call to it — `BufferedDecorator`, `GzipDecorator`, and `ChecksumDecorator` are ConcreteDecorators, each adding exactly one behavior before or after calling `wrapped.operation()`. A fully-wrapped stream's call flow is `Checksum.operation() -> Gzip.operation() -> Buffered.operation() -> FileStream.operation()` — see the sequence diagram in Section 6 for the pre/post-behavior mechanics.*

**The decorator's `operation()` can:**
- Add behavior **before** delegating: `preprocess(); wrapped.operation();`
- Add behavior **after** delegating: `result = wrapped.operation(); postprocess(result);`
- Do both: `pre(); result = wrapped.operation(); post(result);`
- Conditionally delegate: `if (condition) wrapped.operation(); else fallback();`

---

## 6. How It Works

**Step-by-step mechanics:**

1. **Client wraps the base component** in one or more decorators: `new GzipDecorator(new BufferedDecorator(new FileStream()))`.
2. **Client calls `operation()`** on the outermost decorator.
3. **Outermost decorator** adds its pre-behavior, then calls `wrapped.operation()`.
4. **Next decorator** in the chain adds its pre-behavior, delegates further.
5. **Innermost concrete component** executes the base operation.
6. **Results bubble back up** through the chain; each decorator adds post-behavior to the result as it returns.
7. **Client receives** the result after all decorators have processed it.

```mermaid
sequenceDiagram
    participant Client
    participant Checksum as ChecksumDecorator
    participant Gzip as GzipDecorator
    participant Buffered as BufferedDecorator
    participant File as FileStream

    Client->>Checksum: operation()
    Checksum->>Checksum: pre-behavior
    Checksum->>Gzip: wrapped.operation()
    Gzip->>Gzip: pre-behavior
    Gzip->>Buffered: wrapped.operation()
    Buffered->>Buffered: pre-behavior
    Buffered->>File: wrapped.operation()
    File-->>Buffered: base result
    Buffered-->>Gzip: result (post-behavior applied)
    Gzip-->>Checksum: result (post-behavior applied)
    Checksum-->>Client: result (post-behavior applied)
```

*The same `Checksum -> Gzip -> Buffered -> File` chain from Section 5, seen at runtime: each decorator's pre-behavior fires on the way in, `wrapped.operation()` delegates one layer deeper, and the result bubbles back out through every decorator's post-behavior before reaching the Client — exactly the mechanic steps 3-6 above describe in prose.*

The key insight: every object in the chain sees the same interface. Decorators are stackable because they wrap and expose the same interface. The chain length is variable and chosen at runtime.

---

## 7. Key Components

| Component | Role | Description |
|-----------|------|-------------|
| **Component** | Common interface | Defines the interface for objects that can have responsibilities added dynamically |
| **Concrete Component** | Base object | The object to which additional responsibilities can be attached; provides basic behavior |
| **Decorator** | Abstract wrapper | Implements Component and holds a reference to a Component; delegates all operations |
| **Concrete Decorator** | Feature wrapper | Extends Decorator; adds specific behavior before/after delegating to wrapped component |

---

## 8. When to Use

- **Adding behaviors individually to objects** without affecting others of the same class.
- **Mix-and-match feature sets** — when you need arbitrary combinations of features at runtime.
- **Alternative to subclassing** when subclassing would cause a class explosion.
- **Cross-cutting concerns** — logging, metrics, caching, retries, authentication checks that can be applied to any operation.
- **Open/Closed compliance** — extend behavior without modifying existing classes.
- **Pipeline processing** — when data flows through a sequence of transformations.

### Concrete Examples
- Java I/O streams (`BufferedInputStream`, `GZIPInputStream`, `CipherInputStream`)
- HTTP middleware/filters (each filter wraps the next in the chain)
- GUI component embellishment (scrollable view, border, shadow)
- Coffee/order customization (base coffee + milk + sugar + flavor)
- Spring Security filter chain

---

## 9. When NOT to Use

- **Simple, stable feature sets** — if combinations are known and fixed, subclasses or configuration is simpler.
- **When order matters critically** — decorators are order-sensitive; if callers might apply them in the wrong order, the results can be wrong (e.g., encrypt then compress vs. compress then encrypt gives different sizes).
- **Many decorators on the same object** — deeply nested chains are hard to debug; a long chain can make stack traces cryptic.
- **When you need object identity** — `decorator != concreteComponent`; `instanceof` checks on the concrete type fail on the wrapped object.
- **When decorators share significant state** — if decorators need to share data, the chain design becomes awkward; consider a different pattern.
- **AOP frameworks are available** — in enterprise Java, Spring AOP handles cross-cutting concerns more cleanly than manual decorator chains.

---

## 10. Pros

- **Single Responsibility** — each decorator does one thing well.
- **Open/Closed Principle** — add new behavior by writing new decorators; no existing code changes.
- **Runtime composition** — feature combinations are decided at runtime, not compile-time.
- **No class explosion** — n features = n decorators, not 2^n subclasses.
- **Transparent to clients** — the decorated object is still a Component; client code needs no changes.
- **Stackable** — decorators can be layered in any order, any number of times.
- **Reversible** — (with careful design) decorators can be removed from the chain.

---

## 11. Cons

- **Order sensitivity** — the order in which decorators are applied affects the outcome; callers must know the correct order.
- **Many small objects** — each decorator is a separate object; a deeply decorated object is many objects in memory.
- **Debugging complexity** — stack traces through a long decorator chain are hard to read.
- **Identity problem** — the decorated object is not `instanceof` the concrete component; identity-based comparisons fail.
- **Interface proliferation** — the Component interface must declare all operations upfront; adding new operations later requires changing all decorators.
- **Initialization verbosity** — constructing a deeply nested decorator chain is verbose: `new A(new B(new C(new D(base))))`.
- **Not great for removing behaviors** — once wrapped, removing a specific decorator from the middle of a chain requires rebuilding the chain.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Runtime flexibility — add/compose behaviors dynamically | Order dependency — callers must apply decorators in the right sequence |
| Elimination of subclass explosion | More objects in memory per decorated instance |
| Single Responsibility for each decorator | Harder debugging — deep chains produce complex stack traces |
| Open/Closed compliance | Object identity breaks — the wrapper is not the wrappee |
| Transparent to clients | Component interface must be stable — adding operations breaks all decorators |

---

## 13. Common Pitfalls

1. **Wrong decoration order:** Encrypting after compressing vs. before compressing produces different (often broken) results. Document the required order.
2. **Forgetting to delegate:** A concrete decorator that handles a method but forgets to call `super.method()` or `wrapped.method()` silently breaks the chain.
3. **State in decorators:** Stateful decorators in multi-threaded environments need synchronization; each decorator instance is a shared mutable object.
4. **Too many decorators on one object:** Twenty-layer decorator chains are a design smell; consider a Builder that applies them in a configured sequence.
5. **Interface bloat:** Adding unrelated methods to the Component interface to support one specific decorator forces all decorators to implement no-op stubs.
6. **Equals/hashCode:** Since the decorator wraps the component, `equals()` on the decorator does not equal `equals()` on the component unless you implement delegation explicitly.
7. **Resource leak in chains:** If one decorator in a chain manages a resource (e.g., a file handle), closing the outermost decorator must propagate the `close()` call all the way down. Forgetting this leaks resources.

---

## 14. Real-World Usage

### Production Anchor: Resilient HTTP Client Stack

*Worked scenario, not a report on a named company. Every figure below (call volumes, error rates, per-layer overhead) is an illustrative number for this one hypothetical setup — not a published benchmark.*

A backend service makes ~100k HTTP calls/day to a flaky third-party payments API. The team needs retries with exponential backoff, a circuit breaker to fail fast during outages, Prometheus metrics on every call, and a mutating header injector for the auth token. Each concern must be independently testable, removable, and orderable — and a junior engineer should be able to disable retries in dev without touching production code. Decorator stack: `MetricsClient -> CircuitBreakerClient -> RetryClient -> AuthClient -> BaseHttpClient`. After deployment, the retry decorator dropped the user-visible error rate from 2.0% to 0.10% (transient 502s now recovered); the circuit breaker cut the caller's wait during an outage from a 30s timeout to a 5ms fast-fail, with the breaker itself staying open for 5s between probes.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Req(["call(req)"]) --> Metrics("MetricsClient<br/>records latency, status")
    Metrics --> CB("CircuitBreakerClient<br/>short-circuits when open")
    CB --> Retry("RetryClient<br/>3 tries, exp backoff")
    Retry --> Auth("AuthClient<br/>adds Authorization header")
    Auth --> BaseHttp(["BaseHttpClient<br/>real network I/O (java.net.http)"])

    class Req req
    class Metrics base
    class CB mathOp
    class Retry mathOp
    class Auth frozen
    class BaseHttp io
```

*The call threads through every decorator in a fixed order before reaching the real network I/O — the retry decorator dropped the user-visible error rate from 2.0% to 0.10%, and the circuit breaker cut the caller's wait during an outage from a 30s timeout to a 5ms fast-fail (numbers from the scenario above).*

```java
public interface HttpClient {
    HttpResponse call(HttpRequest req);
}

// Concrete component — the actual network call
public final class BaseHttpClient implements HttpClient {
    private final java.net.http.HttpClient jdk = java.net.http.HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(2)).build();

    @Override public HttpResponse call(HttpRequest req) {
        try {
            var jdkReq = java.net.http.HttpRequest.newBuilder(URI.create(req.url()))
                .timeout(Duration.ofSeconds(5))
                .method(req.method(), BodyPublishers.ofByteArray(req.body()));
            req.headers().forEach(jdkReq::header);   // the headers that the decorators added
            var resp = jdk.send(jdkReq.build(), BodyHandlers.ofByteArray());
            return new HttpResponse(resp.statusCode(), resp.body());
        } catch (IOException | InterruptedException e) {
            throw new HttpFailure(e);
        }
    }
}

// Abstract decorator
public abstract class HttpClientDecorator implements HttpClient {
    protected final HttpClient delegate;
    protected HttpClientDecorator(HttpClient delegate) {
        this.delegate = Objects.requireNonNull(delegate);
    }
    // Anti-pattern fix #1: delegate identity to the wrapped object
    @Override public boolean equals(Object o)   { return delegate.equals(o); }
    @Override public int hashCode()             { return delegate.hashCode(); }
    @Override public String toString()          { return getClass().getSimpleName() + " -> " + delegate; }
}
```

```java
public final class RetryClient extends HttpClientDecorator {
    private final int maxAttempts; private final Duration baseBackoff;
    public RetryClient(HttpClient d, int maxAttempts, Duration baseBackoff) {
        super(d); this.maxAttempts = maxAttempts; this.baseBackoff = baseBackoff;
    }
    @Override public HttpResponse call(HttpRequest req) {
        HttpFailure last = null;
        for (int i = 0; i < maxAttempts; i++) {
            try {
                HttpResponse r = delegate.call(req);
                if (!retriable(r.status())) return r;
            } catch (HttpFailure f) { last = f; }
            if (i < maxAttempts - 1) sleepBackoff(i);   // no sleep after the final attempt
        }
        throw last != null ? last : new HttpFailure("retries exhausted");
    }
    private boolean retriable(int s) { return s == 502 || s == 503 || s == 504; }
    private void sleepBackoff(int attempt) {
        long ms = baseBackoff.toMillis() * (1L << attempt) + ThreadLocalRandom.current().nextLong(50);
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}

public final class MetricsClient extends HttpClientDecorator {
    private final MeterRegistry reg;
    public MetricsClient(HttpClient d, MeterRegistry reg) { super(d); this.reg = reg; }
    @Override public HttpResponse call(HttpRequest req) {
        Timer.Sample s = Timer.start(reg);
        try {
            HttpResponse r = delegate.call(req);
            s.stop(reg.timer("http.client", "status", String.valueOf(r.status())));
            return r;
        } catch (RuntimeException e) {
            s.stop(reg.timer("http.client", "status", "exception"));
            throw e;
        }
    }
}
```

```java
// Builder enforces the correct decorator ORDER (anti-pattern fix #2)
public final class ResilientHttpClientBuilder {
    private MeterRegistry registry; private int retries = 3;
    private Duration cbWait = Duration.ofSeconds(5); private Supplier<String> tokenSupplier;

    public ResilientHttpClientBuilder withRetries(int n) { this.retries = n; return this; }
    public ResilientHttpClientBuilder withMetrics(MeterRegistry r) { this.registry = r; return this; }
    public ResilientHttpClientBuilder withAuth(Supplier<String> t) { this.tokenSupplier = t; return this; }
    public ResilientHttpClientBuilder withCircuitBreaker(Duration w) { this.cbWait = w; return this; }

    public HttpClient build() {
        // ORDER MATTERS — auth must be innermost (applied per request);
        // retry wraps auth so each retry re-adds a fresh token;
        // circuit breaker wraps retry so total time is bounded;
        // metrics wraps everything to time the whole call.
        HttpClient c = new BaseHttpClient();
        if (tokenSupplier != null)  c = new AuthClient(c, tokenSupplier);
        c = new RetryClient(c, retries, Duration.ofMillis(100));
        c = new CircuitBreakerClient(c, cbWait);
        if (registry != null)       c = new MetricsClient(c, registry);
        return c;
    }
}
```

### Famous Codebase Usages

- `java.io.InputStream` chain — `new DataInputStream(new BufferedInputStream(new GZIPInputStream(new FileInputStream("data.gz"))))`. `FilterInputStream` is the abstract decorator base; `BufferedInputStream`, `CipherInputStream` are concrete decorators.
- `java.util.Collections.synchronizedList(list)` — returns `SynchronizedList`, a thread-safe decorator.
- `java.util.Collections.unmodifiableList(list)` — returns `UnmodifiableList`, which throws on mutation.
- `Collections.checkedList(list, Class)` — enforces element type at runtime.
- `jakarta.servlet.http.HttpServletRequestWrapper` / `HttpServletResponseWrapper` — designed for decoration in `Filter` implementations (e.g., a request that reads the body twice by buffering it on first read).
- Spring Security `FilterChainProxy` invokes a chain of `Filter` decorators; each filter conditionally calls `chain.doFilter(req, resp)` to delegate to the next.
- Spring's `TransactionAwareDataSourceProxy` decorates a `DataSource` to participate in Spring-managed transactions.
- Caffeine's `Caffeine.newBuilder()...build(loader)` returns a `LoadingCache` that decorates the loader function with caching, eviction, and stats.

### Anti-patterns

**1. Decorator breaking identity equality**
```java
// BROKEN — Set membership silently fails
Set<HttpClient> seen = new HashSet<>();
HttpClient base = new BaseHttpClient();
seen.add(base);
HttpClient wrapped = new MetricsClient(base, registry);
seen.contains(wrapped);   // false — decorator has default Object.equals
// Callers expecting the decorator to "behave like" the wrapped client get surprising results.

// FIX — delegate equals/hashCode in the abstract decorator
public abstract class HttpClientDecorator implements HttpClient {
    protected final HttpClient delegate;
    @Override public boolean equals(Object o) { return delegate.equals(o); }
    @Override public int hashCode()           { return delegate.hashCode(); }
}
// Caveat: this is ASYMMETRIC — wrapped.equals(base) is true but base.equals(wrapped) is false,
// so seen.contains(wrapped) works only because `base` went into the set first. Insert the
// wrapper first and contains(base) is false again. Symmetry needs BOTH sides to unwrap
// (e.g. a shared `unwrap()` and equals comparing unwrapped identities), or accept that
// decorated and undecorated forms are simply different keys.
```

**2. Wrong decorator order, silently incorrect behavior**
```java
// BROKEN — retry wraps metrics; metrics records each retry as a separate call,
// blowing up call counts and skewing dashboards. Worse: AuthClient is outside RetryClient, so it
// runs once per call. Each retry sends the same token, even when it expired during the backoff,
// and the 401 that comes back is not retried.
HttpClient c = new BaseHttpClient();
c = new MetricsClient(c, registry);                // innermost
c = new RetryClient(c, 3, Duration.ofMillis(100));
c = new AuthClient(c, tokenSupplier);              // outermost — token added once, never refreshed on retry

// FIX — document and enforce order via builder (see ResilientHttpClientBuilder above).
// Auth innermost (per attempt), retry next, circuit breaker outside retry, metrics outermost.
// The supplier must return a valid token: one that hands out a stored, expired token does not help.
```

<!-- clip retry-picks-up-a-fresh-token -->

**3. Decorator depth turning stack traces into a nightmare**
```java
// BROKEN — 8 single-purpose decorators stacked
HttpClient c = new BaseHttpClient();
c = new RequestIdInjector(c);
c = new UserAgentDecorator(c);
c = new AcceptEncodingDecorator(c);
c = new ContentTypeDecorator(c);
c = new TimingHeaderDecorator(c);
c = new TracingDecorator(c);
c = new AuthClient(c, tokenSupplier);
c = new RetryClient(c, 3, Duration.ofMillis(100));
// Stack traces span 40 frames; toString() is unreadable; debugging takes 3x longer.

// FIX — group cohesive concerns into a single decorator
public final class StandardHeadersDecorator extends HttpClientDecorator {   // merges 5 of the above
    public HttpResponse call(HttpRequest req) {
        HttpRequest enriched = req.toBuilder()
            .header("X-Request-Id", UUID.randomUUID().toString())
            .header("User-Agent", "payments-svc/1.0")
            .header("Accept-Encoding", "gzip")
            .header("Content-Type", "application/json")
            .header("X-Request-Start", String.valueOf(System.currentTimeMillis()))
            .build();
        return delegate.call(enriched);
    }
}
// Plus: implement toString() walking the chain — "Metrics -> CB -> Retry -> Auth -> Base" — for fast triage.
```

### Performance and Correctness Numbers

- Per-call decorator overhead (5-layer stack): ~3µs total — negligible vs. typical 50-200ms HTTP round trips.
- Retry decorator: dropped the user-visible error rate from 2.0% to 0.10% on a flaky upstream; cost 1.2x extra outbound bandwidth during incident windows.
- Circuit breaker (sliding window of 100 calls, open at 50% failure rate, half-open after 5s): cut p99 latency during a downstream outage from 30s (timeout) to 5ms (fast-fail) — a 6000x improvement that prevented thread-pool exhaustion in the upstream service.
- Metrics decorator: records 1 timer sample per call, tagged with the status (the timer also keeps the call count); ~800ns overhead with Micrometer + Prometheus registry.

### Migration Story

The original implementation embedded retry and metrics directly inside `BaseHttpClient` — about 200 LoC of mixed concerns. When the team needed to add the circuit breaker, the inline approach would have pushed `BaseHttpClient` past 400 LoC and made unit testing the breaker logic require mocking the network. The refactor extracted each concern into a decorator (1 day per concern, including tests), introduced the abstract `HttpClientDecorator` with identity delegation, and replaced the constructor-spaghetti at call sites with the `ResilientHttpClientBuilder`. A surprising win: a dev-mode flag now disables retrying with `.withRetries(1)` — `maxAttempts` counts total attempts, so 1 means "send it once, surface the failure" (0 would send nothing at all and fail every call) — making it possible to reproduce upstream failures locally without exponential-backoff hiding them.

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Composite vs Decorator](../../pattern_comparisons/Composite_vs_Decorator.md) and [Decorator vs Proxy](../../pattern_comparisons/Decorator_vs_Proxy.md).

| Pattern | Intent | Key Difference |
|---------|--------|----------------|
| **Decorator** | Add responsibilities dynamically | Same interface in and out; wraps a single object to add behavior |
| **Adapter** | Make incompatible interfaces work together | Changes the interface; not about adding behavior |
| **Composite** | Represent part-whole hierarchies | Tree structure (1-to-many children); not about adding behavior to a single object |
| **Proxy** | Control access to an object | Same interface; focus is on access control/lazy loading, not behavior extension |
| **Strategy** | Define interchangeable algorithms | Replaces behavior; Decorator adds to behavior |
| **Chain of Responsibility** | Pass request along a chain | Not all handlers in the chain process the request; focus on handler selection |

**Decorator vs. Proxy:** Both wrap an object and implement the same interface. The intent differs: Proxy controls access (lazy init, security, remote); Decorator adds behavior. In practice, AOP proxies in Spring blend both.

**Decorator vs. Strategy:** Strategy replaces the core algorithm; Decorator adds behavior around an algorithm. You can have decorators wrapping strategies.

**Decorator vs. Composite:** Composite has zero-to-many children; Decorator has exactly one wrapped object. Both use recursive composition.

---

## 16. Interview Questions with Answers

### Common Questions

**Q: What is the Decorator pattern and how does it differ from inheritance?**
**Short:** Decorator adds behavior to one object instance at runtime via composition; inheritance affects all instances at compile time.

A: Decorator adds behavior to an object instance at runtime by wrapping it in another object with the same interface. Inheritance adds behavior to all instances of a class at compile-time. Decorator avoids subclass explosion by composing behaviors rather than inheriting them, and allows mixing and matching at runtime.

**Q: Decorator and Proxy have the same structure. How do you tell from the code alone which one a wrapper is?**
**Short:** A Decorator always forwards the call and changes what it does, while a Proxy may skip, delay or block the call but returns what the real object would.

A: Read the forwarding method. If it always calls the wrapped object and adds work around the result, such as buffering or encryption, it is a Decorator. If it can return without calling the real object (a cache hit, a failed permission check) or delays creating it (lazy loading), it is a Proxy. Both wrap an object implementing the same interface. The intent differs: Decorator adds new behavior (I/O buffering, encryption); Proxy controls access (lazy loading, security, remote delegation). In practice the structural difference is identical; intent is what separates them. The full comparison is in [Decorator vs Proxy](../../pattern_comparisons/Decorator_vs_Proxy.md).

**Q: Give a real example of Decorator in the Java SDK.**
**Short:** BufferedInputStream and DataInputStream are Decorators wrapping InputStream, each layering one added responsibility.

A: The `java.io` package. `BufferedInputStream` and `DataInputStream` are both decorators wrapping `InputStream`. `new DataInputStream(new BufferedInputStream(new FileInputStream("f")))` is three layers: file reading, buffering, and typed data reading, each a separate decorator.

**Q: What's the difference between Decorator and Composite?**
**Short:** Composite represents a part-whole tree with many children; Decorator wraps exactly one object to add behavior.

A: Composite represents part-whole hierarchies (tree structure; a composite has many children). Decorator wraps exactly one object to add behavior. Both use recursive composition and the same interface, but their structural and semantic intent are different.

**Q: What's the order problem with Decorator?**
**Short:** Decorator order matters and isn't enforced by the type system, so callers can silently assemble a stack in the wrong sequence.

A: The order in which decorators are applied matters. For example, in I/O: compressing before encrypting shrinks the data, while compressing after encrypting achieves almost nothing, because encrypted data doesn't compress. Callers must apply decorators in the correct order, and this dependency is not enforced by the type system.

**Q: Give a concrete numeric example of the subclass explosion Decorator avoids.**
**Short:** Three optional add-ons need 8 subclasses via inheritance but only 4 classes via Decorator, and the gap grows exponentially.

A: Suppose a `Coffee` can independently have Milk, Sugar, and Whip added. With inheritance, you'd need a subclass for every combination — `Coffee`, `CoffeeWithMilk`, `CoffeeWithSugar`, `CoffeeWithWhip`, `CoffeeWithMilkAndSugar`, `CoffeeWithMilkAndWhip`, ... — for 3 optional add-ons that's 2^3 = 8 classes, and a 4th add-on doubles it to 16. With Decorator, you write 1 base `Coffee` class plus 3 decorator classes (`MilkDecorator`, `SugarDecorator`, `WhipDecorator`) — 4 classes total — and any combination is achieved by wrapping at runtime (`new WhipDecorator(new MilkDecorator(new Coffee()))`), with a 4th add-on only adding 1 more class (5 total). The exponential-vs-linear framing (2^n vs n+1) is the sharpest way to make this point in an interview, mirroring the multiplicative argument used for Bridge but driven by combinations rather than two independent axes.

**Q: Does wrapping an object in a Decorator break `equals()` and `hashCode()` semantics?**
**Short:** Yes, a Decorator inherits identity-based equals and hashCode by default, so it never equals the object it wraps.

A: Yes, by default — if `Decorator` doesn't override `equals()`/`hashCode()`, it inherits `Object`'s identity-based implementation, so a decorated object will never be `.equals()` to the underlying object it wraps, and two different decorator instances wrapping equal underlying objects won't be equal to each other either. This becomes a real bug when decorated objects are placed in a `HashSet`/`HashMap` or compared after passing through different decoration paths — e.g., caching a `Service` instance keyed by equality, then later receiving a freshly-wrapped `LoggingServiceDecorator` around an equal underlying service, gets treated as a different key. The usual fix, if identity-through-wrapping matters, is to override `equals()`/`hashCode()` on the decorator to delegate to the wrapped component's — but note that delegating only on the wrapper's side is asymmetric (`wrapped.equals(base)` is `true` while `base.equals(wrapped)` is `false`), which breaks the `Object.equals` contract and makes `HashSet` membership depend on which form you inserted first; genuine symmetry requires both sides to unwrap before comparing. The practical guidance is therefore to avoid relying on equality across decorated and undecorated forms of the same object unless you've explicitly designed for it.

**Q: Name Decorator examples in `java.util.Collections` beyond the I/O package.**
**Short:** Collections.unmodifiableList and synchronizedList are Decorators adding read-only or synchronization responsibilities.

A: `Collections.unmodifiableList(list)`, `unmodifiableMap`, `unmodifiableSet`, etc. return a decorator that wraps the given collection and throws `UnsupportedOperationException` on any mutating call while delegating all read operations to the wrapped collection — adding a "read-only" responsibility without changing the underlying type. `Collections.synchronizedList(list)` similarly wraps a `List` and adds a synchronization responsibility by wrapping every method in a `synchronized` block on the wrapper object itself (its `mutex` field), delegating the actual work to the wrapped list. Both are textbook Decorators: same `List`/`Collection` interface as what they wrap, composable (you can do `synchronizedList(unmodifiableList(list))`), and each adds exactly one orthogonal responsibility. These are useful answers when an interviewer asks for Decorator examples "beyond `java.io`," since they show the pattern isn't limited to streams.

**Q: How do you unit-test a chain of decorators?**
**Short:** Test each decorator in isolation against a mocked Component, then add a few integration tests for the full chain's ordering.

A: Test each decorator in isolation using a mock or stub of the wrapped `Component` interface, verifying that the decorator both delegates correctly to the mock and adds its specific behavior (e.g., a `LoggingDecorator` test verifies the underlying method is called exactly once AND that a log line was produced). Separately, write a small number of integration tests on realistic chains (e.g., `new EncryptionDecorator(new CompressionDecorator(new RawChannel()))`) to verify the composed behavior end-to-end, since per-decorator unit tests can't catch ordering bugs (like the compression-after-encryption issue) that only manifest when decorators interact. A common pitfall is testing only the fully-assembled chain, which makes it hard to pinpoint which decorator introduced a regression — the practical guidance is unit tests per decorator for correctness-in-isolation, plus a handful of chain-level tests for ordering and interaction correctness.

**Q: What happens if you add a new method to the `Component` interface after several Decorators already exist?**
**Short:** Adding a method to Component forces every Decorator to update, unless a BaseDecorator delegates it for them centrally.

A: Every concrete `Decorator` subclass that doesn't already extend a base `Decorator` implementing all `Component` methods by delegation will fail to compile (for abstract methods) or silently provide the default `Object`/inherited behavior for the new method (if using a default method), and any decorator that forgets to override the new method will not delegate to it — calls will either fail or hit the wrong implementation. This is why the standard Decorator structure includes an abstract `BaseDecorator` (or `ComponentDecorator`) that implements `Component` by delegating every method to a wrapped `Component` field; adding a new interface method only requires updating that one base class, and concrete decorators only need to override methods whose behavior they actually change. The broader lesson is the same fragile-interface problem seen with Bridge's `Implementor` — design the `Component` interface to be as stable as possible, since every interface change ripples through every decorator and every class implementing the original component.

**Q: How does Decorator relate to the Open/Closed Principle?**
**Short:** Decorator implements Open/Closed by extending behavior through wrapping rather than modifying the original component's source.

A: Decorator is one of the canonical implementations of OCP — you extend an object's behavior (open for extension) by wrapping it in a new decorator class, without modifying the original component's source code (closed for modification). Contrast this with adding a boolean flag and an `if` branch inside the original class to support a new behavior variant, which requires modifying and re-testing the existing class for every new variant. The OCP framing is a strong way to justify Decorator when an interviewer asks "why not just add a parameter/flag to the existing class" — the answer is that flags accumulate, create combinatorial branching inside one class, and require re-touching tested code, whereas decorators are additive, independently testable, and never require modifying the base.

**Q: What breaks in client code that uses instanceof or getClass on a decorated object?**
**Short:** Type-based checks fail, because the wrapper is a different class and only implements the shared interface, hiding any capability the target had.
A: Any logic that asks what the object *is* rather than what it *does*. A client checking `if (x instanceof Closeable)` gets false when the decorator implements only `Component`, a framework that reads annotations off `getClass()` sees the wrapper's class with none of the target's annotations, and a registry keyed by concrete class misses entirely. There is no general fix, only three partial ones: have the decorator implement every interface it wraps, which does not scale; provide an explicit unwrap escape hatch, the approach JDBC standardised with `Wrapper.unwrap` and `isWrapperFor`; or design the interface so callers never need the concrete type. The last is the real answer, and the reason a capability that clients must detect belongs on the interface as a query method rather than being inferred from a class. Expect this to be the first thing that breaks when you introduce decoration into an existing codebase.

**Q: When you close the outermost decorator in a stream chain, what happens to the ones underneath?**
**Short:** A well-behaved decorator flushes and closes its delegate, which is why you must close the outermost wrapper and never the underlying stream.
A: Each decorator's `close()` releases its own resources and then closes the object it wraps, so closing the outermost one cascades down the whole chain — this is why `try (var out = new BufferedOutputStream(new FileOutputStream(f)))` is correct and closing the `FileOutputStream` yourself is not. Get it backwards and you lose data: closing the inner stream leaves the buffer unflushed, so the last few kilobytes written are silently discarded, and abandoning the outer wrapper without closing it does the same at garbage-collection time with no error anywhere. The rule for writing a decorator is that it must delegate `close` and, if it buffers, flush before delegating; the rule for using one is that the outermost object owns the chain. Watch for decorators that deliberately break the chain, such as a wrapper that must not close a shared stream, and name that behaviour in the class documentation because callers cannot see it.

**Q: Does wrapping a collection with Collections.synchronizedList make iteration thread-safe?**
**Short:** No, each method call is synchronized individually, so iterating still requires the caller to hold the wrapper's lock manually.
A: No, and this is the JDK's most-cited decorator gotcha. The wrapper synchronizes each individual method, so `add` and `get` are atomic, but an iteration is many calls, and another thread can mutate the list between two of them, producing `ConcurrentModificationException` or a skipped element. The documented requirement is that the caller manually synchronizes on the wrapper object for the whole loop, `synchronized (list) { for (var e : list) ... }`, which is easy to forget and impossible for the wrapper to enforce. The general lesson is that a decorator can only add behaviour at the granularity of the methods it intercepts, so any invariant spanning multiple calls has to be the caller's responsibility or needs a different design — which is why `CopyOnWriteArrayList` and `ConcurrentHashMap` exist as purpose-built classes rather than as wrappers. Prefer those concurrent collections and keep the synchronized wrappers for legacy interop.

**Q: Can you add or remove a decorator from an object after clients already hold a reference to it?**
**Short:** No, the chain is fixed at construction, so reconfiguring it means rebuilding the stack and replacing every reference clients already hold.
A: No. Each decorator holds its delegate in a field set at construction, and clients hold a reference to the outermost object, so inserting a layer means building a new chain and somehow swapping every existing reference — which you cannot do for references already handed out. This is the practical limit of "add behaviour at runtime": you choose the composition when you create the object, not afterwards. The workarounds each cost something: hand clients a stable holder or proxy whose delegate can be replaced, which adds a level of indirection to every call; make a decorator's behaviour conditional on a mutable flag, which is really a feature toggle rather than a decoration; or recreate objects at a natural boundary such as a request or a reload. Decide the composition point up front, and if runtime reconfiguration is a requirement, a proxy with a swappable target is the honest structure.

**Q: How do you apply a Decorator to a bean managed by a dependency-injection container?**
**Short:** Register the decorator as the injected bean and give it the raw implementation as its delegate, marking one primary so injection stays unambiguous.
A: You make the decorator the bean that everyone else receives and pass it the real implementation as a constructor argument, so no client is aware of the layering. In Spring that means two beans of the same interface plus a disambiguation strategy — the decorator marked `@Primary` and the delegate injected by `@Qualifier` — or a `@Bean` method that constructs the chain explicitly, which is clearer once there are several layers. The failure mode to avoid is a decorator that also injects the interface it implements without qualification, which either fails at startup as an ambiguous dependency or, worse, self-injects and recurses infinitely on the first call. Prefer explicit `@Bean` wiring for anything more than one layer, since the ordering of decorators is significant and an annotation-scattered chain hides it; and remember that framework-generated proxies for concerns like transactions are applied around whichever bean is registered, so their position relative to your decorators is decided by how you wire them.

---

### What Interviewers Look For
- Clear articulation of the subclass explosion problem
- Real Java I/O example — this is expected for senior roles
- Distinction from Proxy (intent vs. structure)
- Order-sensitivity awareness
- Understanding of the interface stability requirement

---

## Cross-Perspective: HLD Connections

**HLD View — Where Decorator Appears in Distributed Systems**

- **Middleware pipeline** — HTTP server middleware is Decorator at the framework level: auth, rate limiting, request logging, distributed tracing, and compression each wrap the core handler as a decorator, adding behavior before and after the delegate call.
- **HTTP client interceptors** — Client-side interceptors (OkHttp `Interceptor`, gRPC `ClientInterceptor`) decorate outbound requests: adding auth headers, correlation IDs, retry logic, and metrics without modifying callers.
- **Repository caching** — A `CachingRepository` decorator wraps the real repository, checking a cache layer before delegating to the database. The service layer depends only on the `Repository` interface and is unaware of the caching layer.
- **Feature flag injection** — A `FeatureFlagDecorator` wraps a service and routes calls to either the old or new implementation based on a feature flag — adding behavior toggleability without modifying the wrapped service.

**Worked in LLD problems:** [Car Rental](../../system_design_problems/CarRental.md) builds a price from decorator line items and fixes their order with a builder, because a percentage discount gives a different total depending on where it sits in the chain. [URL Shortener](../../system_design_problems/UrlShortener.md) wraps its repository in a caching decorator, the repository-caching bullet above in one class.

---

## 17. Best Practices

1. **Keep decorators focused** — each decorator should do exactly one thing (single responsibility).
2. **Delegate everything by default** — the base Decorator class should delegate all methods to the wrapped component; concrete decorators override only the methods they enhance.
3. **Use abstract Decorator base class** — avoid duplicating delegation boilerplate in every concrete decorator.
4. **Make Component interface stable** — adding new methods to the interface requires updating all decorators; minimize the interface.
5. **Document required order** — when decorator order matters, document it clearly at the interface and factory level.
6. **Use Builder or Factory for complex chains** — `new A(new B(new C(new D(base))))` is hard to read; provide a fluent builder.
7. **Propagate resource management** — if any decorator manages a resource, ensure `close()/release()` propagates through the chain via delegation.
8. **Avoid stateful decorators where possible** — state in decorators creates threading and lifecycle complications; keep decorators as stateless transformers.
9. **Consider AOP for cross-cutting concerns** — in Spring applications, `@Transactional`, `@Cacheable` are cleaner than manual decorator chains for cross-cutting concerns.
10. **Test each decorator in isolation** — because decorators implement the same interface, they can be tested with a mock wrapped component.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| `java.io` streams — `BufferedInputStream`, `GZIPInputStream`, `CipherInputStream`, `DataInputStream` | The reference implementation of the pattern: each wrapper adds one behaviour and delegates, so any stack composes | The example to name in an interview, and the model for your own wrappers |
| `java.util.Collections.unmodifiableList` / `synchronizedList` / `checkedList` | Read-only, synchronised, and runtime type-checked views over any collection | Hardening a collection you hand to a caller; note `unmodifiable*` is a **view**, so the backing list can still change underneath it |
| Guava `ForwardingList` / `ForwardingMap` / `ForwardingCollection` | Abstract decorator bases that delegate every method, so you override only what you change | Writing a decorator over a wide interface without hand-writing 30 pass-through methods |
| Lombok `@Delegate` | Generated pass-through methods for a wrapped field | Removing delegation boilerplate, at the cost of an annotation processor |
| `jakarta.servlet.http.HttpServletRequestWrapper` / `HttpServletResponseWrapper` | Standard decorators for the servlet request and response, which is how a filter can rewrite a body or cache it for re-reading | Filters that need to modify, not just observe, the request or response |
| Resilience4j `Decorators.ofSupplier(...).withRetry(...).withCircuitBreaker(...).withBulkhead(...)` | Composable resilience decorators over any call, with the wrapping order made explicit in the fluent chain | Adding retry, circuit breaking, and rate limiting around a remote call |
| Spring AOP proxies (`@Transactional`, `@Cacheable`, `@Async`) | Container-applied decoration, ordered by `@Order` on the advisors | Cross-cutting behaviour you do not want to write into every call site |
| Caffeine | A `LoadingCache` built with `build(loader)`: caching added around an existing function without changing it | Memoisation of an expensive call |

**Order is behaviour, not style.** Retry outside a circuit breaker means each attempt is a separate call against the breaker's window, and an open breaker stops the remaining attempts at once; retry inside it means one logical failure counts once. Compression before encryption compresses plaintext; after it, it compresses ciphertext and achieves nothing. Build the stack in one factory method rather than letting callers assemble it, and assert the order in a test — decorator ordering bugs are silent and only surface under failure.
