# Singleton Pattern
## 1. Pattern Name & Category

**Name:** Singleton
**Category:** Creational (GoF)
**GoF Classification:** Gang of Four — Creational Design Pattern
**Book Reference:** "Design Patterns: Elements of Reusable Object-Oriented Software" (Gamma et al., 1994)

---

## 2. Intent

Ensure a class has only one instance and provide a global point of access to it.

---

## Intuition

> **One-line analogy**: A Singleton is like the president of a country — there can only be one at a time, and everyone knows how to reach "the president" without needing a personal address.

**Mental model**: Some resources must be shared because creating multiple copies would be wasteful or incorrect — a database connection pool, a logger, a configuration manager. The Singleton ensures the class itself manages "there is only one of me," providing a single global access point without callers needing to know each other.

**Why it matters**: Without Singleton, code relying on shared state either passes the object everywhere (verbose) or creates multiple instances (bugs). The pattern solves the "unique shared resource" problem cleanly at the language level.

**Key insight**: The Singleton's main weakness is hidden global state — it makes code hard to test (can't swap out for a mock) and introduces implicit coupling. Prefer Dependency Injection when testability matters; reserve Singleton for truly global resources like logging.

---

## 3. Problem Statement

### The Problem
Sometimes you need exactly one object of a particular kind in your system — no more, no fewer. Consider these scenarios:

- A **database connection pool** that manages a fixed set of connections. If multiple parts of the application each create their own pool, you waste resources and risk inconsistency.
- A **configuration manager** that reads settings from a file. Multiple instances might read the file at different times and diverge in state.
- A **logging service** that writes to a file. Concurrent instances could corrupt the log file with interleaved writes.
- A **thread pool** or **cache** that must be shared uniformly across the application.

### The Scenario
Imagine you're building an e-commerce application. You have a `DatabaseConnectionPool` class that opens connections to the database. Each instance of this class opens its own set of connections. If the `OrderService`, `InventoryService`, and `UserService` each instantiate their own pool, you now have 3x the expected number of open connections, memory usage, and you've bypassed the pool's limit entirely.

You could pass a single instance around as a constructor argument everywhere (dependency injection), but in deeply nested code, or when dealing with legacy systems, you need a guaranteed single instance with a known access point.

### What We Need
1. The class itself should control that only one instance is ever created.
2. Any caller anywhere in the codebase should get back that same instance.
3. The initialization should be lazy (only when first needed) or eager (at class loading).

---

## 4. Solution

The Singleton pattern solves this with three steps:

1. **Make the constructor private** — prevents external instantiation with `new`.
2. **Hold a static reference** to the single instance inside the class itself.
3. **Expose a static factory method** (e.g., `getInstance()`) that returns the existing instance or creates it on the first call.

This gives the class full control over its lifecycle while providing a well-known global access point.

---

## 5. UML Structure

```mermaid
classDiagram
    class Singleton {
        -instance : Singleton
        -Singleton()
        +getInstance() Singleton
        +businessMethod()
    }
    class Client
    Client ..> Singleton : getInstance()
```

*The private constructor blocks `new Singleton()`; the static `instance` field and the static `getInstance()` factory method are the only path in, so every `Client` that depends on `Singleton` receives the same object back.*

**Relationships:**
- No inheritance or composition — the Singleton manages itself.
- Clients call `Singleton.getInstance()` instead of `new Singleton()`.

---

## 6. How It Works — Step by Step

1. **First call:** Client calls `Singleton.getInstance()`. The static `instance` field is `null`. The method creates a new `Singleton` object, stores it in `instance`, and returns it.
2. **Subsequent calls:** Client calls `Singleton.getInstance()` again. The static `instance` field is already set. The method returns the existing object — no new object is created.
3. **Thread safety (double-checked locking):** In multithreaded environments, two threads could both see `instance == null` and both create objects. The solution is to `synchronize` the creation block and double-check the null condition after acquiring the lock.
4. **Eager initialization:** Alternatively, initialize the instance at class-load time using a static initializer. The JVM guarantees this is thread-safe.
5. **Bill Pugh / Initialization-on-demand holder:** Uses a nested static class whose static field is initialized only when the holder class is loaded (which happens only when `getInstance()` is called). This is the preferred Java idiom.

---

## 7. Key Components

| Component | Role |
|-----------|------|
| `Singleton` class | The class itself — owns the single instance and controls its lifecycle |
| `private static instance` | The static field holding the one-and-only object |
| `private constructor` | Prevents external `new` calls |
| `getInstance()` | The public static factory method — the global access point |

---

## 8. When to Use

- **Shared resource managers:** Database connection pools, thread pools, socket connection managers.
- **Configuration:** Application-wide settings loaded once from a file or environment.
- **Logging:** A single logger that routes all application log entries to the same output.
- **Caches:** An in-memory cache that must be consistent across all callers.
- **Service locators:** A registry that maps interface types to their implementations.
- **Hardware access:** A class wrapping a serial port, GPU, or printer spooler — only one process should control it.
- **Event buses / message brokers:** A central pub-sub hub inside an application.

---

## 9. When NOT to Use

- **Unit testability is important:** Singletons are notoriously hard to mock. If you need to test classes in isolation, the Singleton's global state bleeds across tests.
- **The "single instance" rule is artificial:** If the constraint isn't intrinsic to the domain (e.g., you just want to reuse an object for performance), use a factory or dependency injection instead.
- **Multithreaded correctness is difficult to guarantee:** Naive implementations are not thread-safe. If you can't apply double-checked locking or static initialization correctly, avoid it.
- **Distributed systems:** In a cluster, each JVM/process has its own Singleton — it's not actually a global singleton across nodes. Use a distributed cache or coordination service instead.
- **When the class has mutable state:** Singletons with mutable state are a form of shared global mutable state — a well-known source of subtle bugs.

---

## 10. Pros

- **Controlled instantiation:** Guarantees exactly one instance — enforced by the class itself, not by convention.
- **Global access:** Provides a well-known access point. No need to thread the object through every method signature.
- **Lazy initialization:** The object is created only when first needed, saving resources if it's never used.
- **Memory efficiency:** A single instance means a single allocation. Useful for heavyweight objects like connection pools.
- **Consistent state:** All callers share the same object, ensuring a consistent view of state (e.g., all callers read the same configuration).
- **Easy to implement:** A few lines of code achieve the pattern.

---

## 11. Cons

- **Global state:** Essentially a global variable in disguise. Global mutable state is a root cause of many hard-to-trace bugs.
- **Tight coupling:** Classes that call `Singleton.getInstance()` are directly coupled to the Singleton class, making them hard to change independently.
- **Testability:** Cannot be easily mocked or replaced in unit tests. Tests can pollute each other through shared singleton state.
- **Hides dependencies:** When a class uses a Singleton internally, the dependency is invisible from the constructor signature, making the API misleading.
- **Concurrency pitfalls:** Naive implementations are not thread-safe. Double-checked locking is subtle and easy to get wrong in languages without proper memory models.
- **Violates Single Responsibility Principle:** The class manages both its business logic and its own lifecycle.
- **Difficult to subclass:** Because the constructor is private and the class controls its own instantiation, inheritance is effectively blocked.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Guaranteed single instance | Testability (hard to mock/reset) |
| Global access point | Dependency transparency |
| Lazy initialization | Easy subclassing |
| Consistent shared state | Freedom from global state issues |
| Simple resource management | Flexibility to have multiple instances later |

**The core tradeoff:** Singletons trade testability and flexibility for convenience and control. In production code with dependency injection frameworks (Spring, Guice), the DI container manages lifecycle, so explicit Singletons are rarely needed.

---

## 13. Common Pitfalls

1. **Not handling thread safety:** The simplest Singleton is not thread-safe. Two threads can simultaneously pass the `null` check and create two instances. Always use double-checked locking, static initialization, or an enum.

2. **Double-checked locking without `volatile`:** DCL is broken on *every* Java version if the field is not `volatile` — this is not a pre-Java-5-only problem. What Java 5 (JSR-133) changed is that a `volatile` field now establishes the happens-before edge that makes DCL correct; before that, even `volatile` did not fix it. You must declare the `instance` field as `volatile` to prevent the JVM or CPU from publishing the reference before the constructor finishes.

3. **Serialization breaks Singleton:** If the Singleton implements `Serializable`, deserialization creates a new instance, defeating the pattern. You must implement `readResolve()` to return the existing instance.

4. **Reflection breaks Singleton:** Using `java.lang.reflect`, any code can call the private constructor and create a second instance. Defend by throwing an exception inside the constructor if the instance already exists, or use an enum. JEP 500 (JDK 26) does not close this hole: it covers `Field.set` on `final` fields, not `Constructor.newInstance`.

5. **Class loader issues:** In complex environments (OSGi, web containers), multiple class loaders can each load the Singleton class independently, creating multiple instances. Scope the Singleton to the right class loader.

6. **Treating Singleton as a substitute for dependency injection:** Singletons hide dependencies. Prefer injecting a single-scoped bean via a DI container over a static Singleton.

7. **Holding long-lived state in tests:** Tests sharing a Singleton's state will interfere with each other. Always reset or stub the Singleton in tests.

---

## 14. Real-World Usage

### Production Scenario: Netflix Archaius Config Registry Under a Read-Heavy Load

Netflix Archaius is an open-source configuration management library for dynamic, typed properties.
Services read feature flags, timeouts, and experiment assignments from one process-wide config registry
instead of constructing their own. In Archaius 1.x (`archaius-core`), that registry is reached through
`com.netflix.config.ConfigurationManager.getConfigInstance()` — a textbook double-checked-locking
singleton over a `static volatile AbstractConfiguration instance` field, returning a
`ConcurrentCompositeConfiguration` (an Apache Commons Configuration `AbstractConfiguration`) by default.
Constructing a new registry per caller would (a) re-run the bootstrap and re-poll every configuration
source, and (b) diverge in-flight reads if an update landed between two constructions.

Archaius refreshes itself through a `PolledConfigurationSource` driven by `FixedDelayPollingScheduler`
(defaults: 30 s initial delay, then every 60 s), with stock sources for URLs, JDBC, and DynamoDB.
The throughput and latency figures used below — 500k reads/sec, p99 in the low microseconds — are an
**illustrative** read-heavy workload chosen to size the argument; they are not published Netflix telemetry.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph JVM["Service JVM (illustrative: 200 request threads)"]
        direction LR
        T1(["Thread-1"])
        T2(["Thread-2"])
        TN(["Thread-N"])
        CM["ConfigurationManager<br/>static volatile instance (DCL)<br/>ConcurrentCompositeConfiguration<br/>illustrative: 500k reads/sec"]
        PS["PolledConfigurationSource<br/>(URL / JDBC / DynamoDB)<br/>FixedDelayPollingScheduler, 60s"]
        DPF["DynamicPropertyFactory<br/>(watches + callbacks)"]
        T1 -->|"getConfigInstance().getString()"| CM
        T2 --> CM
        TN --> CM
        CM --> PS
        CM --> DPF
    end

    class T1,T2,TN req
    class CM base
    class PS frozen
    class DPF mathOp
```

*Every HTTP-handling thread reaches the same `ConfigurationManager`-held configuration (gold) rather than constructing its own — the shared object fans out to the polled configuration source (purple, a URL/JDBC/DynamoDB source on a 60-second fixed-delay schedule) and the callback-driven `DynamicPropertyFactory` (orange), serving the illustrative 500k reads/sec from one in-memory map instead of N per-thread copies.*

### Famous Codebase Usages

| Framework / Library | Class / Method | Version |
|--------------------|---------------|---------|
| `java.lang.Runtime` | `Runtime.getRuntime()` — eager `private static final Runtime currentRuntime = new Runtime();`, initialized at class load (not a holder class) | Java 1.0+ |
| `java.util.logging.LogManager` | `LogManager.getLogManager()` — singleton log manager, loggers cached by name | Java 1.4+ |
| `java.awt.Desktop` | `Desktop.getDesktop()` — singleton desktop bridge, throws if headless/unsupported | Java 6+ |
| Hibernate | `SessionFactory` — one per persistence unit; `EntityManagerFactory` wraps it | Hibernate 6.x / 7.x |
| Spring Framework | All `@Bean` methods with default scope are singleton-scoped — managed by `DefaultListableBeanFactory` | Spring 6.x / 7.x (Spring Boot 3.x / 4.x) |
| Netflix Archaius 1.x (`archaius-core`) | `ConfigurationManager.getConfigInstance()` — double-checked locking over a `static volatile AbstractConfiguration` field | archaius-core 0.x (the 2.x API is different: `com.netflix.archaius.api.Config`, DI-oriented, no static registry) |
| HikariCP | `HikariDataSource` — intended as a singleton; `maximumPoolSize` defaults to 10 (`DEFAULT_POOL_SIZE`), shared across all threads | HikariCP 5.x–7.x |
| SLF4J / Logback | `LoggerFactory.getLogger()` returns cached `Logger` singletons keyed by name — effectively per-name singletons | SLF4J 2.0+ |

### Anti-Pattern 1: DCL Without `volatile` — The Classic Production Bug

The double-checked locking (DCL) pattern is broken without `volatile` — on every Java version, not
just the pre-Java-5 ones. It remains a live source of JVM-level memory visibility bugs today.

```java
// BROKEN: DCL with the volatile modifier missing — broken on every Java version
// Illustrative: this shape still turns up in long-lived enterprise codebases.
public class ConfigRegistry {
    // BUG: without volatile, JVM may reorder:
    //   1. Allocate memory for ConfigRegistry
    //   2. Assign reference to INSTANCE  <-- another thread sees non-null here
    //   3. Execute ConfigRegistry constructor  <-- but object is not yet initialized!
    private static ConfigRegistry INSTANCE; // MISSING volatile

    private final Map<String, String> properties;

    private ConfigRegistry() {
        this.properties = loadFromRemote(); // may take 200ms
    }

    public static ConfigRegistry getInstance() {
        if (INSTANCE == null) {              // Thread A: sees null, enters
            synchronized (ConfigRegistry.class) {
                if (INSTANCE == null) {
                    INSTANCE = new ConfigRegistry(); // Thread A: partially constructed
                    // Thread B: passes first null check, sees non-null INSTANCE
                    // Thread B: reads default/half-initialized fields (properties == null,
                    //           numeric fields 0) -- which can surface as a NullPointerException
                }
            }
        }
        return INSTANCE;
    }
}
```

```mermaid
sequenceDiagram
    participant A as Thread A
    participant F as INSTANCE field
    participant B as Thread B

    A->>F: read INSTANCE (null)
    A->>A: enter synchronized block
    A->>F: 1. allocate memory
    A->>F: 2. assign reference to INSTANCE
    Note over F: missing volatile - JVM/CPU may publish the reference before the constructor runs
    B->>F: read INSTANCE (non-null!)
    F-->>B: return partially-built object
    Note over B: reads default/half-initialized state<br/>(can surface as a NullPointerException)
    A->>F: 3. run constructor body (too late)
```

*Without `volatile`, the JVM/CPU may reorder step 2 (publishing the reference) ahead of step 3 (running the constructor). Thread B's null-check then sees a non-null `INSTANCE` whose fields are still zeroed, reading a half-built object — the exact race the interview answer below asks you to draw out step by step.*

```java
// FIX: add volatile to INSTANCE. volatile was always required; what Java 5's JSR-133
// memory model changed is that volatile is now strong enough to make DCL correct.
// It prevents the JVM from reordering the assignment before full construction.
public class ConfigRegistry {
    private static volatile ConfigRegistry INSTANCE; // volatile guarantees visibility

    private final Map<String, String> properties;

    private ConfigRegistry() {
        this.properties = loadFromRemote();
    }

    public static ConfigRegistry getInstance() {
        if (INSTANCE == null) {
            synchronized (ConfigRegistry.class) {
                if (INSTANCE == null) {
                    INSTANCE = new ConfigRegistry(); // safe: constructor completes before assign
                }
            }
        }
        return INSTANCE;
    }

    private static Map<String, String> loadFromRemote() {
        // Simulates 200ms remote load; only called once
        return Collections.unmodifiableMap(new HashMap<>());
    }
}
```

### Anti-Pattern 2: Serialization Breaks Singleton

```java
// BROKEN: Singleton implements Serializable but missing readResolve()
// Deserialization creates a second instance — seen in distributed caches that
// serialize session objects to Redis and back.
public class TokenCache implements Serializable {
    private static final TokenCache INSTANCE = new TokenCache();
    public static TokenCache getInstance() { return INSTANCE; }

    // Deserializing this object produces a NEW TokenCache — singleton violated.
    // Two microservice nodes could end up with divergent caches after failover.
}
```

```java
// FIX: implement readResolve() to enforce singleton contract during deserialization
public class TokenCache implements Serializable {
    private static final long serialVersionUID = 1L;
    private static final TokenCache INSTANCE = new TokenCache();

    private TokenCache() {}
    public static TokenCache getInstance() { return INSTANCE; }

    // Called by ObjectInputStream after deserialization; return the existing instance.
    protected Object readResolve() {
        return INSTANCE;
    }
}
```

### Anti-Pattern 3: Reflection Breaks Singleton

```java
// BROKEN: no reflection guard — attacker/test can create a second instance
public class ApiKeyStore {
    private static final ApiKeyStore INSTANCE = new ApiKeyStore();
    private ApiKeyStore() {} // private but reflection can bypass this
}

// Attack:
Constructor<ApiKeyStore> c = ApiKeyStore.class.getDeclaredConstructor();
c.setAccessible(true);
ApiKeyStore second = c.newInstance(); // singleton violated
```

**What JEP 500 (JDK 26) changes, and what it does not.** JEP 500, "Prepare to Make Final Mean Final", adds `--illegal-final-field-mutation=allow|warn|debug|deny` with `warn` as the JDK 26 default. It governs deep reflection that writes a `final` field: `Field.setAccessible(true)` still succeeds, but the following `Field.set` (or a setter from `MethodHandles.Lookup.unreflectSetter`) prints `WARNING: Final field f in p.C has been mutated by class ...` once per module, `debug` adds a stack trace per mutation, and `deny` makes `Field.set` throw `IllegalAccessException`. The JEP states that a future release makes throwing the default. Code that must keep doing it opts in with `--enable-final-field-mutation=ALL-UNNAMED` (class path) or `=M1,M2` (named modules), or with the `Enable-Final-Field-Mutation: ALL-UNNAMED` manifest attribute on an executable JAR.

Three consequences for a singleton:

| Attack or idiom | Effect of JEP 500 |
|-----------------|-------------------|
| `getDeclaredConstructor().setAccessible(true).newInstance()` (above) | None. Constructor reflection is outside the JEP, so the constructor guard or an enum is still the defense |
| Rewriting a field of the live instance, e.g. swapping `INSTANCE.apiKey` where `apiKey` is `private final` | Warns on JDK 26, throws under `deny` and in the release that makes `deny` the default |
| Resetting `private static final INSTANCE` to `null` in a test teardown | Already blocked: `Field.set` on a `static final` field has always thrown `IllegalAccessException`. Tests that reset a singleton reached for `sun.misc.Unsafe` instead, and JEP 498 (JDK 24) makes those memory-access methods print a warning on first use |

Run the test suite once with `--illegal-final-field-mutation=deny` to find mocking or serialization libraries that write `final` fields; the JEP recommends exactly this.

### Production-Safe Alternative: Enum Singleton (Java 5+; unchanged on the Java 17 / 21 / 25 LTS releases)

Effective Java (3rd ed.) Item 3 is titled "Enforce the singleton property with a private constructor
or an enum type," and concludes that "a single-element enum type is often the best way to implement a
singleton." The JVM guarantees enum constants are instantiated exactly once per class initialization,
serialization is handled natively (no `readResolve()` needed), and reflection is blocked:
`Constructor.newInstance()` throws `IllegalArgumentException("Cannot reflectively create enum objects")`.

```java
// Compiles and behaves identically on Java 17, 21, and 25 LTS
// Production-grade Singleton for a shared config registry
// Enum singleton: thread-safe, serialization-safe, reflection-safe, zero boilerplate.
public enum ArchaiusConfigRegistry {
    INSTANCE;

    // Simulates Archaius ConcurrentCompositeConfiguration
    private final ConcurrentHashMap<String, String> properties = new ConcurrentHashMap<>();
    private final AtomicLong readCount = new AtomicLong(0);

    // Called once by the JVM during enum class initialization
    ArchaiusConfigRegistry() {
        loadFromRemoteSources();
    }

    private void loadFromRemoteSources() {
        // Load from the configured polled sources (Archaius 1.x ships URL / JDBC / DynamoDB)
        // — runs once during enum class initialization, no locking needed
        properties.put("streaming.maxBitrate", "8000");
        properties.put("ab.experiment.v2", "true");
        properties.put("timeout.upstream.ms", "200");
    }

    public String getProperty(String key) {
        readCount.incrementAndGet(); // metrics: track 500k/sec reads
        return properties.getOrDefault(key, "");
    }

    public String getProperty(String key, String defaultValue) {
        readCount.incrementAndGet();
        return properties.getOrDefault(key, defaultValue);
    }

    // Atomic update — called when the polling scheduler reports a changed property
    public void updateProperty(String key, String value) {
        properties.put(key, value);
    }

    public long getTotalReads() {
        return readCount.get();
    }
}

// Usage — same instance returned on all 200 threads, zero locking on reads
public class StreamingEdgeService {
    public int getMaxBitrate() {
        // Lock-free read path: a plain static field read plus ConcurrentHashMap.get()
        String val = ArchaiusConfigRegistry.INSTANCE.getProperty("streaming.maxBitrate", "4000");
        return Integer.parseInt(val);
    }
}
```

### Performance and Correctness Numbers

The correctness columns are exact; the latency column is an **order-of-magnitude** guide only — actual
figures depend on JVM, CPU architecture, and contention, and none of these are published benchmark results.

| Approach | Access cost (order of magnitude) | Thread safety | Serialization safe | Reflection safe |
|---|---|---|---|---|
| Eager static field | ~1 ns (plain field read) | Yes | No (needs readResolve) | No |
| Bill Pugh holder idiom | ~1 ns after the one-time class init | Yes | No (needs readResolve) | No |
| DCL + `volatile` | ~1–5 ns (volatile read; free on x86, a load-acquire on ARM) | Yes | No (needs readResolve) | No |
| `synchronized getInstance()` | tens of ns uncontended, hundreds of ns once threads contend | Yes | No | No |
| Enum Singleton | ~1 ns (plain field read) | Yes | Yes (built-in) | Yes (JVM blocks) |

Working the arithmetic on the illustrative 500k reads/sec, using the contended ~200 ns figure from the
row above: a `synchronized getInstance()` burns 500,000 x 200 ns = 0.1 s of CPU per second — roughly
10% of one core, and worse still once threads actually park. At the uncontended end of that row
(~20 ns) the same rate costs 0.01 s/s, about 1% of a core. The lock-free forms (enum, holder idiom,
or DCL with `volatile`) cost a plain field read, so at the same rate their overhead is negligible.
Note that JSR-133's own FAQ recommends the holder idiom over DCL — it is "thread-safe and a lot
easier to understand," and the FAQ argues the performance advantage that originally motivated DCL
no longer exists — even though DCL-with-`volatile` is correct.

### Lazy initialization: holder idiom, DCL with `volatile`, and `LazyConstant`

JEP 531 (Lazy Constants, third preview in JDK 27) compares the two existing lazy idioms with a JDK API that does the same job. It first previewed as `StableValue` in JDK 25 (JEP 502), was renamed `LazyConstant` in JDK 26 (JEP 526), and JEP 547 proposes a fourth preview with no change for JDK 28. It needs `--enable-preview` on `javac` and `java`.

| Approach | Field kinds | JIT constant folding | Cost |
|---|---|---|---|
| Holder idiom | `static` only | Yes, the holder's field is `static final` | One nested holder class per lazy field; JEP 531 notes each extra class slows startup and uses memory |
| DCL with `volatile` | `static` or instance | No, the field is mutable | A `volatile` read on every call; broken if `volatile` is left out |
| `LazyConstant.of(supplier)` | `static` or instance; `List.ofLazy`, `Set.ofLazy`, `Map.ofLazy` for collections | Yes when stored in a `static final` field; instance `final` fields fold only in records and hidden classes, because reflection can still change other instance `final` fields | Preview API; the supplier runs at most once, even when threads race on `get()` |

```java
class AppConfig {
    private static final LazyConstant<AppConfig> INSTANCE = LazyConstant.of(AppConfig::load);

    static AppConfig get() { return INSTANCE.get(); }   // load() runs on the first get() only
}
```

For one singleton per class on a GA JDK, the holder idiom or an enum is still the answer. `LazyConstant` pays off when one class has several lazy fields, or a lazy per-instance field, which the holder idiom cannot express without one class per field.

### Migration Story: When to Move TO Enum Singleton, and When to Move AWAY

**Move TO Enum Singleton** when:
- You have a static field Singleton that is also `Serializable` (distributed cache, session object).
- The class is tested and reflection attacks are a security concern.
- You are upgrading legacy DCL-without-`volatile` code onto a current LTS (Java 17, 21, or 25).

**Move AWAY from Singleton** (toward DI) when:
- Unit tests need to swap the instance with a mock. A Singleton cannot be replaced by a test double
  without reflection hacks or test-specific static setters.
- The application has multiple logical "tenants" (multi-tenant SaaS) that need independent instances.
- The team migrates to Spring Boot 3.x/4.x where the container manages singleton scope via
  `@Bean` or `@Component`, making hand-rolled Singletons redundant and harder to manage.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q1{"Tests must mock it, or<br/>multiple tenants need separate instances?"}
    Q2{"Must survive serialization<br/>or resist reflection attacks?"}
    Q3{"Need lazy init with<br/>zero per-call sync cost?"}
    DI(["Use a DI container instead<br/>(Spring/Guice singleton-scoped bean)"])
    ENUM(["Enum Singleton<br/>thread/serialization/reflection-safe"])
    HOLDER(["Bill Pugh holder idiom<br/>lazy, lock-free reads"])
    EAGER(["Eager static field<br/>simplest, pays init cost at class load"])

    Q1 -->|"yes"| DI
    Q1 -->|"no"| Q2
    Q2 -->|"yes"| ENUM
    Q2 -->|"no"| Q3
    Q3 -->|"yes"| HOLDER
    Q3 -->|"no, eager is fine"| EAGER

    class Q1,Q2,Q3 mathOp
    class DI req
    class ENUM train
    class HOLDER,EAGER base
```

*Reading the migration criteria above as a single decision: testability/multi-tenancy needs route to a DI container, serialization/reflection risk routes to the Enum form, and the remaining lazy-vs-eager choice picks between the holder idiom and a plain static field — the same ordering the "thread-safe Singleton" interview answer walks through.*

---

## 15. Comparison with Similar Patterns

| Pattern | How It Differs from Singleton |
|---------|-------------------------------|
| **Monostate** | Multiple instances exist, but all share the same static state. Avoids the private-constructor trick but achieves similar behavior. |
| **Factory Method** | Controls which type of object is created; does not constrain to one instance. |
| **Prototype** | Creates new instances by cloning; opposite of Singleton's "one only" constraint. |
| **Flyweight** | Shares instances to save memory, but can have many shared instances keyed by data; Singleton has exactly one. |
| **Service Locator** | Often implemented as a Singleton but provides a registry of services rather than a single service. |

---

## 16. Interview Questions with Answers

### Common Questions

**Q: What is the Singleton pattern and when would you use it?**
**Short:** Singleton guarantees exactly one instance with global access, at the cost of testability and hidden global state.

A: State the intent (one instance, global access), give a concrete example (connection pool, config), and immediately mention the trade-off (testability, global state). Show you know when NOT to use it. Concretely: the class has a private constructor and a static accessor, so every caller gets the same object, for example one connection pool per JVM. Use it only when the resource is single by nature, and when a DI framework is present, use the container's singleton scope so a test can replace the instance.

**Q: How do you make a Singleton thread-safe in Java?**
**Short:** Enum Singleton is safest; Holder idiom, synchronized getInstance, and DCL with volatile are the alternatives.

A: Mention four approaches in order of preference:
- Enum-based Singleton (best — JVM guarantees thread safety, handles serialization)
- Initialization-on-demand holder (lazy + thread-safe + no synchronization overhead)
- `synchronized getInstance()` (simple, but locks on every call)
- Double-checked locking with `volatile` (good performance, but subtle)

**Q: How does an Enum Singleton work?**
**Short:** Java's classloader instantiates each enum value exactly once, making it serialization-safe and reflection-safe automatically.

A: Java guarantees each enum value is instantiated once by the classloader. It's serialization-safe and reflection-safe out of the box.

**Q: Can you break a Singleton?**
**Short:** Yes, reflection, deserialization, and multiple class loaders can all create a second instance of a classic Singleton.

A: Yes — via reflection (calling private constructor), serialization (deserializing creates a new instance), or multiple class loaders. Explain the defenses.

**Q: Does JEP 500 in JDK 26 stop reflection from creating a second Singleton instance?**
**Short:** No, JEP 500 restricts writes to final fields via Field.set, not private constructor calls, so the newInstance attack still needs a constructor guard or an enum.

A: No. JEP 500 adds `--illegal-final-field-mutation` (default `warn` in JDK 26, `deny` planned as a later default) and it only covers deep-reflective writes to `final` fields through `Field.set` and `Lookup.unreflectSetter`. `getDeclaredConstructor()`, `setAccessible(true)` and `newInstance()` are untouched, so a class-based singleton is still breakable that way; the enum form stays immune because `Constructor.newInstance` refuses enum types. What JEP 500 does protect is the state of the one instance: rewriting a `private final` field of `INSTANCE` now prints a warning naming the caller, and throws `IllegalAccessException` under `deny`. Writing a `static final` field such as `INSTANCE` itself was never allowed through `Field.set`. Run tests with `--illegal-final-field-mutation=deny` to flush out libraries that still mutate `final` fields.

**Q: What's wrong with Singletons?**
**Short:** Singletons introduce global state, hide dependencies, hurt testability, and violate the Single Responsibility Principle.

A: Global state, hidden dependencies, testability issues, SRP violation. Mention that modern apps use DI containers instead.

**Q: Walk through why DCL without `volatile` is broken — what exactly can go wrong at the bytecode/JMM level?**
**Short:** Without volatile, the JMM can reorder construction and reference assignment, exposing a partially-built instance to another thread.

A: `new ConfigRegistry()` compiles to three JVM steps — allocate memory, run the constructor, assign the reference to `INSTANCE` — and without `volatile`, the JMM allows the compiler or CPU to reorder steps 2 and 3. A second thread can then see a non-null `INSTANCE` whose constructor hasn't finished running, and read default-valued (zeroed) fields, causing subtle `NullPointerException`s or garbage values that appear only under load. Under the Java 5 memory model (JSR-133), a `volatile` write has release semantics and a `volatile` read has acquire semantics, so every write in the constructor happens-before any read that sees the non-null reference, and the reordering is forbidden. In an interview, draw the three-step breakdown explicitly — it's the detail that separates "I memorized the fix" from "I understand the JMM."

**Q: Is a Spring `@Component`/`@Bean` with default scope the same as a GoF Singleton?**
**Short:** No, a GoF Singleton is self-enforcing via a private constructor, while a Spring singleton bean is only container-enforced.

A: No — they solve a related but distinct problem. A GoF Singleton is *self-enforcing*: the class itself guarantees only one instance can ever exist (private constructor, static field), even against `new` calls anywhere in the codebase. A Spring singleton-scoped bean is *container-enforced*: Spring's `DefaultListableBeanFactory` caches one instance per bean definition per `ApplicationContext`, but nothing stops you from calling `new MyService()` directly and getting a second, un-managed instance. The practical guidance: in DI-based applications, rely on the container's singleton scope and avoid the GoF private-constructor pattern — it actively fights the framework's ability to create test doubles or multiple contexts (e.g., parallel test contexts each need their own bean instance).

**Q: How would you unit-test a class that depends on a classic `getInstance()` Singleton?**
**Short:** Classic getInstance() Singletons are hard to mock directly; the durable fix is refactoring to inject the dependency via constructor.

A: Directly, you mostly can't — the dependency is hard-coded and invisible from the constructor, so standard mocking (Mockito `@Mock` + constructor injection) has nothing to inject into. Workarounds include: making the Singleton implement an interface and adding a package-private setter/reset method for tests (`ConfigRegistry.setInstanceForTesting(mock)`), using Mockito's `mockStatic(ConfigRegistry.class)` to stub `getInstance()` inside a try-with-resources block (works with the inline mock maker, the default since Mockito 5, but it is thread-local, easy to leak between tests, and often a code smell), or — the durable fix — refactoring to inject the dependency via constructor and letting a DI container supply the singleton-scoped instance in production while tests supply a mock. The practical guidance: treat "this class is hard to test" as a signal to refactor toward DI rather than reach for a static-mocking framework.

**Q: What happens to a Singleton in an application server with multiple class loaders (e.g., Tomcat, OSGi)?**
**Short:** Each class loader creates its own independent static INSTANCE field, so multiple "singletons" can silently coexist.

A: Each class loader that loads the Singleton's `.class` file creates an independent `Class` object, and therefore an independent static `INSTANCE` field — so you can end up with multiple "singletons," one per class loader, silently violating the "exactly one instance" guarantee. This commonly bites when a JAR containing the Singleton is bundled inside multiple WARs deployed to the same Tomcat instance, or when an OSGi bundle is reloaded and re-instantiates its singletons. The fix is architectural: place shared Singleton classes in a parent/shared class loader (e.g., Tomcat's `common` or `shared` lib directory) so all child class loaders delegate to the same loaded class, or avoid the assumption entirely and use an external shared store (Redis, a database row) for state that must truly be process-wide.

**Q: Walk through the Bill Pugh holder idiom — why is it thread-safe without any explicit synchronization?**
**Short:** The Holder idiom is thread-safe because the JVM's own class-initialization lock guarantees lazy, once-only setup.

A: The idiom declares a `private static class Holder { static final Singleton INSTANCE = new Singleton(); }` and has `getInstance()` return `Holder.INSTANCE`. The JVM specification guarantees that a class is initialized — and its static fields assigned — only on first active use, and that class initialization runs under a per-class initialization lock and happens-before any subsequent access (JLS §12.4.2). So `Holder` is not initialized (and `INSTANCE` is not created) until the first call to `getInstance()`, giving lazy initialization, but every subsequent read of `Holder.INSTANCE` is a plain field access with no lock — giving the same near-zero overhead as eager initialization. This is why it's the preferred idiom over `synchronized getInstance()` or DCL: it gets laziness, thread safety, and zero per-call synchronization cost simultaneously, with no `volatile` needed.

**Q: Who shuts a Singleton down, and why does a static instance leak memory on redeploy?**
**Short:** Nobody does by default, so a singleton holding threads or connections keeps running and its static field pins the class loader after undeploy.
A: Nothing calls it, because the pattern gives you creation and access and says nothing about disposal — a singleton that starts a thread pool, opens a connection pool, or registers a JMX bean keeps all of it alive for the life of the JVM. In an application server that is a concrete leak: undeploying the web application discards the context, but a live non-daemon thread or a static reference held from a container-level class keeps the web application's class loader reachable, so every redeploy retains another copy of the application's classes until the metaspace fills. The same shape appears with a `ThreadLocal` populated on a pooled container thread and never cleared. Give any resource-holding singleton an explicit lifecycle — a `close()` invoked from a shutdown hook or a servlet context listener, or better, let a DI container own it, since container-managed singletons have destruction callbacks the GoF version lacks.

**Q: When is a static utility class the better choice over a Singleton instance?**
**Short:** When the behaviour is pure and will never need substituting, since a static class cannot implement an interface, be injected, or be swapped in a test.
A: When the class holds no state and its behaviour is genuinely fixed — `Math`, `Objects`, `Collections` — a final class with a private constructor and static methods says exactly that, and adding an instance buys nothing. Choose a singleton instance the moment the thing has state, holds resources, or could plausibly need a second implementation, because an instance can implement an interface, be passed as a parameter, be replaced by a test double, and later become a container-managed bean without changing its callers. Static methods can do none of those, and converting a widely used static utility into an injected dependency later means touching every call site. The practical rule is that statics are for pure functions and singletons are for objects with a lifetime, and if you are unsure, the injectable instance costs almost nothing and keeps the option open.

**Q: Can two Singletons deadlock while initializing?**
**Short:** Yes, class initialization takes a per-class lock, so two classes whose static initializers reference each other can deadlock across two threads.
A: Yes, and it is one of the hardest production hangs to diagnose. The JVM guards each class's initialization with a lock held for the duration of its static initializer, so if class A's initializer touches B while B's touches A, one thread initializing A and another initializing B each hold one lock and wait for the other, and the process hangs with no exception and no obvious culprit — the thread dump shows threads blocked in class initialization rather than in your code. Single-threaded startup hides it, because one thread re-entering its own initialization is permitted and simply proceeds with a partially initialized class, which produces a different bug: a mysterious null in a static field. Keep static initializers trivial, do not have one singleton's initializer reach for another's `getInstance()`, and move cross-singleton wiring into an explicit start-up step or a DI container that can order construction.

**Q: What does Singleton guarantee in a cluster of several JVMs?**
**Short:** Nothing beyond one instance per JVM, so cluster-wide uniqueness needs an external lock or leader election, not a static field.
A: Only one instance per class loader per JVM, which means a service scaled to six pods has six of them, each with its own counters, caches, and scheduled jobs. That is fine for a stateless helper and actively harmful for anything that assumed uniqueness — an in-memory sequence generator now issues duplicate ids, a cache holds six divergent copies, and a scheduled task that should run once runs six times. Cluster-wide single execution is a distributed-systems problem, solved with leader election or a lease in a coordination service, a database advisory lock or unique-constraint claim, or a scheduler that itself guarantees one execution. Say explicitly in an interview that the pattern's scope is one JVM, then name the mechanism you would use for the distributed case, because the interviewer is usually probing whether you conflate the two.

**Q: Is lazy initialization actually worth it for a Singleton?**
**Short:** Usually not, because class initialization is already lazy, so an eager static final field costs nothing until the class is first touched.
A: Usually not. A `private static final Instance INSTANCE = new Instance();` is only executed when the class is first actively used, so the "eager" version is already lazy at class-loading granularity and needs no synchronization, no `volatile`, and no double-checked locking to reason about. Laziness only buys something in narrow cases: construction is genuinely expensive or has side effects such as opening a connection, and the class is touched for some other reason first — a static constant or a static helper method — which triggers initialization earlier than you want. That is exactly the case the holder idiom exists for, since it moves the instance into a nested class that is initialized only by the call to `getInstance()`. Start with the eager static final field or an enum, and reach for the holder idiom only when you can name the early touch that forces initialization too soon.

**Q: How does `LazyConstant` (JEP 531) compare with the holder idiom and DCL for lazy initialization?**
**Short:** Like the holder idiom it is lazy, once-only, and constant-folded in a static final field, but it needs no holder class per field and also works for instance fields.
A: The holder idiom gets constant folding because its field is `static final`, but it works only for static fields and needs one nested class per lazy field. DCL works for instance fields too, but the `volatile` field is mutable, so the JIT cannot fold it, and leaving out `volatile` breaks it. `LazyConstant.of(supplier)` runs the supplier at most once under concurrent `get()` calls and is folded when held in a `static final` field; instance `final` fields fold only in records and hidden classes until reflection stops changing `final` fields. `List.ofLazy`, `Set.ofLazy`, and `Map.ofLazy` give per-element laziness, which DCL can only do with a `VarHandle` and one lock per slot. The catch: it is a preview API in JDK 27 (third preview, JEP 531, after `StableValue` in JDK 25 and the rename in JDK 26), so production code on a GA JDK without `--enable-preview` stays on the holder idiom or an enum.

---

### Key Phrases
- "Lazy vs. eager initialization"
- "Thread safety — double-checked locking, `volatile`"
- "Enum Singleton is the safest in Java"
- "Bill Pugh / Initialization-on-demand holder idiom"

---

## Cross-Perspective: HLD Connections

**HLD View — Where Singleton Appears in Distributed Systems**

- **Connection pools** — Every microservice has a singleton database connection pool (HikariCP, c3p0). Creating a new pool per request would exhaust DB connections; the singleton lifecycle matches the service lifetime.
- **API gateway rate-limiter registry** — The per-client token bucket store is a singleton: one shared structure tracks quotas across all request-handling threads. Backed by Redis in distributed deployments.
- **Config managers** — Distributed config clients (Consul, etcd client, Spring Cloud Config) are singletons that hold the live config snapshot and propagate changes to all in-process consumers.
- **Distributed caveat** — A JVM Singleton only guarantees one instance per process. Across N microservice replicas, there are N singletons. State that must be globally unique requires distributed coordination (ZooKeeper, Redis locks), not a local Singleton.

---

## 17. Best Practices

1. **Prefer enum-based Singleton in Java** — it's the simplest, safest (thread-safe, serialization-safe, reflection-safe) implementation.

2. **Use the Initialization-on-demand holder idiom** for lazy initialization without synchronization overhead:
   ```java
   private static class Holder {
       static final Singleton INSTANCE = new Singleton();
   }
   public static Singleton getInstance() { return Holder.INSTANCE; }
   ```

3. **Declare `instance` as `volatile`** if using double-checked locking — DCL is incorrect without it on any Java version, and it is Java 5's JSR-133 memory model that made `volatile` strong enough to fix it.

4. **Implement `readResolve()`** if the Singleton is serializable — return the existing instance to prevent deserialization from creating a second object.

5. **Prefer dependency injection over static access** — let a DI container (Spring, Guice) manage the singleton scope. Your classes declare `@Autowired` dependencies instead of calling `getInstance()`.

6. **Document clearly that the class is a Singleton** — future maintainers need to understand lifecycle assumptions.

7. **Reset the Singleton in tests** using a package-private or reflection-based reset method — or better, inject the instance so it can be mocked.

8. **Do not use Singleton for objects with complex initialization that can fail** — failure inside a static initializer causes `ExceptionInInitializerError`, which is hard to recover from.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| `enum` singleton | One instance guaranteed by the JVM, free thread safety, and immunity to both serialization and reflection attacks (Effective Java Item 3) | The single-JVM singleton you actually want, when no lazy initialisation is needed |
| Initialization-on-demand holder idiom (a private static nested class) | Lazy initialisation with no synchronisation cost, using the JVM's class-initialisation lock | Lazy singletons — it beats double-checked locking on both correctness and simplicity |
| Spring `@Component` / `@Bean` (default singleton scope) | One instance **per `ApplicationContext`**, injected rather than looked up, and trivially replaceable in tests | Every singleton in a Spring application; the per-context (not per-JVM) scope is a standard interview trap |
| Jakarta CDI `@ApplicationScoped` | A container-managed single instance with proxy-based injection | Jakarta EE applications |
| Google Guice `@Singleton` / `Scopes.SINGLETON` | Container-managed single instance outside Spring | Guice-based applications |
| `LazyConstant.of(Supplier)`, `List.ofLazy`, `Set.ofLazy`, `Map.ofLazy` (preview, JEP 531 in JDK 27) | At-most-once lazy init that the JIT can constant-fold, for static or instance fields, with no holder class | Several lazy fields in one class on a JDK run with `--enable-preview`; not a GA option |
| Guava `Suppliers.memoize(Supplier)` | Thread-safe lazy single computation without writing any locking | A lazily created value rather than a lazily created *class* |
| `AtomicReference.compareAndSet` | Lock-free lazy init where a rare duplicate construction is acceptable | Cheap-to-construct values in a very hot path |
| JDK singletons — `Runtime.getRuntime()`, `ProcessHandle.current()`, `Collections.emptyList()` | Concrete examples in the standard library, including the flyweight-style shared empty collections | Naming real instances in an interview |
| Spring Boot `@MockitoBean` (3.4+) | Replacing a singleton bean in a slice test without static state surgery | Testing code that depends on a singleton — the standard argument for DI over `getInstance()` |

The practical guidance is unchanged whichever mechanism you pick: **prefer a container-managed singleton to a static one**, because a static `getInstance()` is a hidden global dependency that cannot be substituted in a test and cannot be scoped per tenant later. If you must write one by hand, use an enum, and if it must be lazy, use the holder idiom — double-checked locking without `volatile` is broken on any JVM, and with `volatile` it is still more code than the holder for no benefit.
