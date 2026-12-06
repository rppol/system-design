# Structural Patterns

Structural patterns deal with object composition — how classes and objects are combined to form larger, more capable structures. They answer the question: "How do these pieces fit together?"

---

## 1. Concept Overview

Seven patterns; each solves a different structural problem.

| Pattern | Directory | One-Line Purpose |
|---------|-----------|-----------------|
| Adapter | [adapter/](adapter/adapter.md) | Convert an incompatible interface into the one the client expects |
| Bridge | [bridge/](bridge/bridge.md) | Separate abstraction from implementation so both can vary independently |
| Composite | [composite/](composite/composite.md) | Treat individual objects and tree compositions uniformly via a shared interface |
| Decorator | [decorator/](decorator/decorator.md) | Attach additional responsibilities to an object dynamically at runtime without subclassing |
| Facade | [facade/](facade/facade.md) | Provide a single simplified interface to a complex subsystem of many components |
| Flyweight | [flyweight/](flyweight/flyweight.md) | Share common intrinsic state across many fine-grained objects to reduce memory |
| Proxy | [proxy/](proxy/proxy.md) | Control access to an object — add lazy loading, security checks, logging, or remote forwarding |

---

## 2. Intuition

Structural patterns are the architecture of a building — the load-bearing walls (Composite), the ventilation ducts that adapt incompatible systems (Adapter), the lobby that hides backstage complexity (Facade), and the security desk that controls access (Proxy).

**Mental model:** Structural patterns answer "how do these pieces fit together?" They differ in whether they retrofit an existing system (Adapter), design a new structure (Bridge), add behavior at runtime (Decorator), control access (Proxy), simplify (Facade), compose trees (Composite), or share state (Flyweight).

Key distinction: these patterns operate at the structural level — the relationships between classes and objects — not at the behavioral level (how objects communicate) or the creational level (how objects are made).

---

## 3. Core Principles

These rules hold for all seven patterns. Each pattern applies them to a different joint between objects.

- **Put one object between the caller and the thing it wanted.** Adapter, Decorator, Proxy and Facade all insert a wrapper. The wrapper is where translation, extra behaviour, access control or simplification lives, so the caller and the wrapped object stay unchanged.
- **The caller depends on an interface, not on the wrapped class.** A wrapper can stand in only if the caller holds the interface type. Code that holds `StripeClient` or `ArrayList` cannot receive an adapter, a decorator or a proxy.
- **Prefer composition to inheritance.** Object adapter over class adapter, Bridge over an N x M subclass grid, Decorator over a subclass per feature combination. A field can change at construction time. A superclass cannot.
- **Name the axis that varies.** Bridge exists for two independent axes, Composite for a recursive part-whole axis, Flyweight for many objects that share one immutable part. If you cannot name the axis, you do not need the pattern.
- **Shared or wrapped state must be safe to share.** A flyweight is used by many contexts at once, and a wrapper is often shared between threads. Make shared state immutable, or state clearly that the object is per-thread.

---

## 4. Types / Architectures / Strategies

### Patterns at a glance

| Pattern | Link | Intent | Classic Java Example | Key Pitfall |
|---------|------|--------|---------------------|-------------|
| Adapter | [adapter/](adapter/adapter.md) | Convert one interface to another | `InputStreamReader` wrapping `InputStream`; `Arrays.asList()` | Class adapter (`extends Adaptee implements Target`) is legal in Java but locks you to one adaptee class — prefer the object adapter |
| Bridge | [bridge/](bridge/bridge.md) | Separate abstraction from implementation so both can vary independently | JDBC: `java.sql.Driver` (abstraction) + vendor driver (implementation) | Often mistaken for Adapter — Bridge is designed upfront; Adapter retrofits |
| Composite | [composite/](composite/composite.md) | Treat individual objects and compositions uniformly via a tree | `java.awt.Container` + `Component`; `jakarta.faces.component.UIComponent` | Child-management operations (e.g., `add()`) don't make sense on leaves; breaks type safety |
| Decorator | [decorator/](decorator/decorator.md) | Attach additional responsibilities to an object dynamically | `BufferedReader(new InputStreamReader(socket.getInputStream()))` | Deep stacking makes debugging hard; ordering of decorators affects behavior |
| Facade | [facade/](facade/facade.md) | Provide a simplified interface to a complex subsystem | `jakarta.faces.context.FacesContext`; Spring's `JdbcTemplate` | Facade can become a God Class if it exposes too much; doesn't prevent direct subsystem access |
| Flyweight | [flyweight/](flyweight/flyweight.md) | Share common state across many fine-grained objects | `Integer.valueOf()` cache (-128 to 127); `String.intern()`; `Character` cache | Intrinsic/extrinsic state boundary must be clear; thread-safety of shared state required |
| Proxy | [proxy/](proxy/proxy.md) | Control access to an object — add lazy loading, logging, security, remote access | Spring AOP (JDK dynamic proxy / CGLIB); `java.lang.reflect.Proxy` | Proxy must be type-compatible with the subject (shared interface for JDK proxies, generated subclass for CGLIB); CGLIB cannot proxy `final` classes or advise `final` methods |

### Commonly confused pairs

| Confusion | How to Resolve |
|-----------|---------------|
| Decorator vs Proxy | Same structure (wrapper), different intent. Decorator adds behavior the client requests — they know the wrapper is there. Proxy controls access transparently — the client doesn't know it's talking to a proxy. Decorator enhances; Proxy controls. |
| Adapter vs Bridge | Adapter retrofits: it makes an existing class work with an incompatible interface — the incompatibility existed before. Bridge is designed upfront: you separate abstraction from implementation proactively to prevent class-hierarchy explosion. |
| Adapter vs Facade | Adapter converts ONE interface to another (1:1). Facade wraps MANY interfaces behind ONE simplified interface (N:1). Facade adds no new behavior; it just delegates. |
| Facade vs Mediator | Both simplify communication, but Facade is one-directional (client to facade to subsystem). Mediator is bidirectional (colleagues communicate through the mediator). Facade subsystem objects don't know the facade exists; Mediator colleagues know the mediator. |
| Composite vs Decorator | Both use recursive composition. Composite's purpose is tree structure (part-whole hierarchy). Decorator's purpose is behavior extension. A Composite can contain many children; a Decorator wraps exactly one component. |

---

## 5. Architecture Diagrams

### Decision flowchart

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Root(["Need to STRUCTURE or<br/>COMPOSE objects?"])
    Root --> Q1{"Two INCOMPATIBLE interfaces?<br/>Retrofit existing code?"}
    Q1 --> Adapter([Adapter])
    Root --> Q2{"Separate abstraction from<br/>implementation? Designed upfront?"}
    Q2 --> Bridge([Bridge])
    Root --> Q3{"Build TREE structures,<br/>leaves and composites uniform?"}
    Q3 --> Composite([Composite])
    Root --> Q4{"Add BEHAVIOR at runtime,<br/>stackably, no subclassing?"}
    Q4 --> Decorator([Decorator])
    Root --> Q5{"Provide a SIMPLE interface<br/>to a complex subsystem?"}
    Q5 --> Facade([Facade])
    Root --> Q6{"Share STATE across many<br/>fine-grained objects?"}
    Q6 --> Flyweight([Flyweight])
    Root --> Q7{"CONTROL ACCESS to an object?<br/>(lazy load, security, remote)"}
    Q7 --> Proxy([Proxy])

    class Root io
    class Q1,Q2,Q3,Q4,Q5,Q6,Q7 mathOp
    class Adapter,Bridge,Composite,Decorator,Facade,Flyweight,Proxy train
```

Each branch asks the deciding question for one of the seven patterns; the leaf it lands on names the pattern to reach for.

### Pattern interaction map

Structural patterns often appear together in real systems:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Client(["Client"])
    Client --> Facade("Facade<br/>(hides subsystem complexity)")
    Facade --> SubA(["Subsystem A<br/>(via Adapter, was incompatible)"])
    Facade --> SubB("Subsystem B<br/>(via Proxy, lazy-loaded or secured)")
    SubB --> RealSubject(["Real Subject<br/>(Decorator chain: logging, compression)"])
    Facade --> SubC("Subsystem C<br/>(Composite tree: files and folders)")
    SubC --> Leaf(["Leaf nodes<br/>(Flyweight: shared glyph/icon state)"])
    Facade --> SubD(["Subsystem D<br/>(Bridge: abstraction decoupled from impl)"])

    class Client io
    class Facade mathOp
    class SubA,SubB,SubC,SubD base
    class RealSubject frozen
    class Leaf train
```

Example: A document rendering system uses Composite (document tree), Flyweight (character glyphs), Decorator (bold/italic wrappers), Facade (one `render()` entry point), and Proxy (lazy image loading). All seven patterns can coexist in a single system.

Common pairings seen in production codebases:

| Pairing | Where It Appears |
|---------|-----------------|
| Proxy + Decorator | Spring AOP wraps a bean (Proxy) that is already wrapped by a security Decorator |
| Composite + Flyweight | GUI component trees where leaf nodes (e.g., text characters) share glyph objects |
| Facade + Adapter | An API gateway (Facade) that integrates legacy services (Adapter) behind a REST surface |
| Bridge + Factory | A factory selects the concrete implementation at runtime, decoupled from the abstraction via Bridge |
| Decorator + Template Method | A template method defines the algorithm skeleton; Decorators add cross-cutting steps around it |

---

## 6. How It Works — Detailed Mechanics

All seven patterns are built from two moves. A wrapper holds one object behind an interface and forwards calls to it (Adapter, Decorator, Proxy, and Bridge's abstraction). A container holds many objects and forwards to each of them (Composite, and Facade over its subsystem). Flyweight adds a factory in front of construction, so equal intrinsic state maps to one shared object. The cost of each move is one extra call per layer, plus the memory of the wrapper, as the table below shows.

### Memory footprint and performance characteristics

Most structural patterns have negligible runtime overhead — the cost of one extra method dispatch per call. Flyweight is the exception: it trades CPU (factory lookup on every object creation) for memory (reusing shared instances). Proxy with CGLIB has a slightly higher overhead than JDK dynamic proxy due to bytecode generation at startup (one-time cost, not per-call).

| Pattern | Startup Cost | Per-Call Cost | Memory Impact |
|---------|-------------|--------------|--------------|
| Adapter | None | One delegation | Tiny (one extra reference) |
| Bridge | None | One delegation | One extra reference per abstraction |
| Composite | None | Recursive traversal proportional to tree depth | Tree nodes + children lists |
| Decorator | None | One delegation per layer | One wrapper object per decorator |
| Facade | None | None (just delegation) | Negligible |
| Flyweight | Cache population | Factory map lookup (O(1) typical) | Large saving (shared intrinsic state) |
| Proxy (JDK) | Interface proxy generation | One reflective `InvocationHandler` dispatch (single-digit to low-tens of nanoseconds once JIT-warm) | One proxy object per bean |
| Proxy (CGLIB) | Bytecode generation | One generated-subclass dispatch via a `MethodInterceptor` | One subclass per proxied type |

Per-call figures above are order-of-magnitude only. On modern JDKs the JDK-proxy vs CGLIB per-call gap is small enough to be swamped by whatever the advice itself does (a transaction begin/commit costs microseconds to milliseconds); benchmark your own workload before treating either as "the fast one."

---

## 7. Real-World Examples

### Spring and Java library mapping

| Pattern | Spring / Java Library Usage |
|---------|---------------------------|
| Proxy | Spring AOP: JDK `java.lang.reflect.Proxy` (interface-based), CGLIB (class-based). Spring `@Transactional`, `@Async`, `@Cacheable` all work via proxy. Note: plain Spring Framework picks JDK when the target implements an interface, but Spring Boot has defaulted `spring.aop.proxy-target-class=true` since 2.0, so a Boot app gets CGLIB either way. |
| Decorator | Java I/O: `InputStream` to `FilterInputStream` to `BufferedInputStream` to `GZIPInputStream` is a Decorator chain. |
| Adapter | `HandlerAdapter` in Spring MVC adapts different handler types (Controller, HttpRequestHandler, Servlet) to a single interface. |
| Facade | `JdbcTemplate` is a Facade over JDBC (handles connection, statement, exception translation). `SLF4J` is a Facade over logging implementations. |
| Flyweight | `Integer.valueOf(n)` for -128 to 127 returns cached instances. `String.intern()` returns the pool instance. `Charset.forName()` caches Charset instances. |
| Composite | Spring's `CompositePropertySource`, `CompositeCacheManager`, and Actuator's `CompositeHealthContributor` all use Composite to treat collections of components as a single component. |
| Bridge | JDBC is the canonical Java Bridge: the `java.sql` interfaces (`Driver`, `Connection`, `Statement`) are the abstraction; vendor-specific driver classes are the implementations. `DriverManager` is the registry/factory that binds the two, not the abstraction itself. |

---

## 8. Tradeoffs

Section 6 prices these patterns in CPU and memory. This section prices them in the currency that actually decides whether to use one: comprehension, coupling, and the failure mode you inherit. Every structural pattern inserts an object between a caller and the thing it wanted, and that indirection is the cost.

| Pattern | What you gain | What you give up | The failure it causes when misapplied |
|---------|--------------|------------------|--------------------------------------|
| Adapter | An incompatible type usable behind the interface you already depend on | A translation layer that must be kept correct as either side evolves | A leaky adapter — `Arrays.asList().add()` throwing `UnsupportedOperationException`, or the adaptee's exception types escaping unchanged |
| Bridge | Two dimensions vary independently instead of multiplying into N x M subclasses | Every operation must fit the implementor interface, and one more indirection on every call | A capability only one implementation has, leaking back out through `instanceof` |
| Composite | Leaves and containers handled by one piece of client code | Either leaves throw on child operations (transparency) or callers test the node type (safety) | Unbounded recursion on a deep or cyclic tree — a `StackOverflowError`, not a theory |
| Decorator | Behaviour added at runtime without subclass explosion | Debugging through a stack of wrappers, and an order that silently changes semantics | Retry and circuit breaker stacked in the wrong order, so the breaker counts every retry attempt when it should see one logical call, or the reverse |
| Facade | One call replaces a subsystem's ceremony | A bottleneck the moment a caller needs something the facade did not expose | A facade that grows business logic and quietly becomes a second service layer |
| Flyweight | Large memory savings when duplication is genuine | Mutable state must be split into intrinsic and extrinsic, which complicates every call site | Shared intrinsic state that turned out to be mutable, corrupting every context at once |
| Proxy | Access control, laziness, caching, and remoting added without touching the subject | Behaviour that no longer matches the source you are reading | Self-invocation bypassing the proxy, so `@Transactional` silently does nothing |

Two rules generalise across the table. **Wrappers are invisible in a stack trace but not in a debugger** — a five-deep decorator or proxy chain turns a one-line question into a stepping exercise, so keep the stack shallow and assemble it in one factory rather than at each call site. And **the transparency-versus-safety choice in Composite is the same choice Adapter and Proxy face**: a uniform interface makes clients simpler and pushes the failure to runtime, while a precise interface makes clients branch and catches the error at compile time. Pick deliberately and write down which one you picked.

---

## 9. When to Use / When NOT to Use

| Pattern | Use it when | Do not use it when |
|---------|-------------|--------------------|
| Adapter | A class you cannot change (a vendor SDK, legacy code) must fit an interface your code already depends on | You own both sides. Change one of them instead of adding a translation layer |
| Bridge | Two independent axes of variation both grow, such as channel and message format | Only one axis really varies. Plain inheritance or one interface is enough |
| Composite | The domain is a part-whole tree and clients must treat a leaf and a container the same way | The structure is flat, or the tree has a fixed depth that clients already know |
| Decorator | Optional behaviours must be combined per object at runtime, such as buffering, compression and retry | The set of combinations is small and fixed, or the order of layers is easy to get wrong and nobody owns it |
| Facade | Many callers repeat the same multi-step sequence against a subsystem of several classes | The subsystem is already simple, or most callers need features the facade would hide |
| Flyweight | Measured heap use is dominated by many objects that share a large immutable part | Objects are few, mostly unique, or their shared part is small next to a reference |
| Proxy | Access must be controlled without a change to the subject: lazy loading, permission checks, caching, remoting | The subject is cheap and local, and nothing about access needs control |

The flowchart in §5 asks one question per pattern. The table above adds the case where the answer is "no".

---

## 10. Common Pitfalls

- **Self-invocation past a Spring proxy.** A `@Cacheable` or `@Transactional` method called as `this.method()` from the same bean never reaches the proxy, so no advice runs. In one typical incident the cache hit ratio stayed at 0% and p99 latency stayed at 800ms after `@Cacheable` was added. Fix: move the annotated method to a second bean, or call it through the proxy. See [Proxy](proxy/proxy.md).
- **Leaky adapter.** `Arrays.asList(array)` is a fixed-size view, so `add` throws `UnsupportedOperationException` at run time, often far from the code that made the list. An adapter that lets `SQLException` or a vendor exception escape has the same defect at a module boundary. Fix: document what the adapter cannot do, and translate exceptions into the target's own types. See [Adapter](adapter/adapter.md).
- **Iteration over `Collections.synchronizedList`.** The decorator locks each call, not the loop. A second thread that adds an element during a `for` loop causes `ConcurrentModificationException` or a skipped element. Fix: hold `synchronized (list)` for the whole loop, or use `CopyOnWriteArrayList`. See [Decorator](decorator/decorator.md).
- **Unbounded flyweight pool.** A factory keyed by user input, such as interning request paths or tenant names, adds one permanent entry per new value. A caller who sends distinct values grows the heap until the service runs out of memory. Fix: use flyweights only for a closed set of values, or use weak values or a bounded cache. See [Flyweight](flyweight/flyweight.md).
- **Cycle in a composite tree.** A node that is added under its own descendant turns every recursive operation into a `StackOverflowError` with no useful message. Fix: reject the cycle in `add`, or carry a visited set through the traversal and fail with the node's name. See [Composite](composite/composite.md).
- **Facade that becomes a God Object.** A facade that collects business rules for unrelated workflows becomes a file that every team edits, with merge conflicts on most pull requests. Fix: split it into one thin facade per workflow or bounded context. See [Facade](facade/facade.md).

---

## 11. Technologies and Tools

| Pattern | Java Standard Library | Spring Framework | Third-Party |
|---------|----------------------|-----------------|-------------|
| Adapter | `java.io.InputStreamReader`, `Arrays.asList()`, `Executors.callable(Runnable)` | `HandlerAdapter`, `MessageConverter` | MapStruct (DTO adapters) |
| Bridge | JDBC (`java.sql.Driver`), `java.util.logging.Handler` | N/A — architectural choice | N/A |
| Composite | `java.awt.Container`, `jakarta.faces.component.UIComponent` | `CompositePropertySource`, `CompositeCacheManager`, `CompositeHealthContributor` | Apache Commons Configuration |
| Decorator | `java.io.*` streams, `java.util.Collections.synchronized*` | `BeanDefinitionDecorator` | Lombok `@Delegate` |
| Facade | `jakarta.faces.context.FacesContext` | `JdbcTemplate`, `RestClient`, `RedisTemplate` | SLF4J |
| Flyweight | `Integer.valueOf()`, `String.intern()`, `Boolean.valueOf()` | `SimpleTypeConverter` cache | Guava `Interners` |
| Proxy | `java.lang.reflect.Proxy`, RMI stubs | Spring AOP, `@Transactional`, `@Cacheable` | ByteBuddy, Javassist, Mockito |

---

## 12. Interview Questions with Answers

Q&As are ordered by interview frequency: gotchas and traps first, then internal mechanics, then edge cases.

---

**Q: Decorator vs Proxy: they have exactly the same structure — what distinguishes them?**
**Short:** Proxy controls access transparently for the caller; Decorator adds behavior the caller explicitly composes.

Proxy controls access to the real object transparently: the client doesn't know or care it's talking to a proxy; the proxy decides whether and how to forward the call (lazy init, security check, remote forwarding). Decorator adds behavior the client explicitly requests: the client constructs the decorator stack itself (`new BufferedReader(new FileReader(path))`). Intent is the difference: Proxy = access control; Decorator = behavior extension. In Spring, `@Transactional` adds a transaction Proxy the client is unaware of; wrapping an `OutputStream` in a `GZIPOutputStream` is a Decorator the caller chose.

---

**Q: Adapter vs Bridge: one retrofits, the other is designed upfront — why does it matter?**
**Short:** Adapter retrofits two already-existing incompatible interfaces; Bridge is designed upfront to prevent that need.

If you design an Adapter, it means you already have two incompatible things and you're gluing them together. The existence of an Adapter is often a sign of an architectural seam between legacy and new code. Bridge requires upfront foresight: you recognize that an abstraction (e.g., "rendering") will have multiple implementations (e.g., OpenGL, DirectX) and you architect the hierarchy to avoid N×M subclasses. Adapter = reactive; Bridge = proactive. In practice, most developers reach for Adapter far more often than Bridge.

---

**Q: How does Spring AOP implement the Proxy pattern? What are the two mechanisms?**
**Short:** Spring uses a JDK dynamic proxy when the bean implements an interface, and a CGLIB subclass otherwise.

Spring creates a proxy around the target bean at startup, using a JDK dynamic proxy when the target implements at least one interface and a CGLIB subclass proxy otherwise. With plain Spring Framework, a target implementing at least one interface gets `java.lang.reflect.Proxy` — the proxy implements all of the target's interfaces and delegates every call; a target with no interfaces gets a CGLIB runtime-generated subclass. The gotcha: Spring Boot sets `spring.aop.proxy-target-class=true` by default, so in a Boot application `@Transactional` is proxied by CGLIB regardless of whether the bean implements an interface (and that global default even overrides an explicit `@EnableTransactionManagement(proxyTargetClass = false)`). That matters because CGLIB cannot advise `final` methods or proxy `final` classes — they can't be overridden or extended, so `@Transactional` silently does nothing there. Also note the proxy only intercepts calls arriving from OUTSIDE the bean; `this.someMethod()` bypasses it entirely. Fix: drop `final`, or set `spring.aop.proxy-target-class=false` and proxy through an interface.

---

**Q: What is the difference between Facade and Adapter?**
**Short:** Adapter converts one interface to another one-to-one; Facade simplifies many subsystem calls into one, many-to-one.

Adapter converts one existing interface to another (1:1, fixing an incompatibility). Facade creates a new, simplified interface over multiple subsystem components (N:1, reducing complexity). Adapter doesn't add or remove functionality. Facade hides parts of the subsystem and may combine multiple operations into one call. `Arrays.asList()` is an Adapter (converts array to List). `JdbcTemplate` is a Facade (hides Connection, PreparedStatement, ResultSet, exception handling behind simple `query()` and `update()` methods).

---

**Q: Composite: how do you handle leaf-specific operations like `add()` on a leaf node?**
**Short:** GoF offers two designs: transparency, which puts add() on Component, or safety, which restricts it to Composite.

GoF names two designs here: transparency and safety. Transparency declares `add()`/`remove()` on the Component interface and has Leaf throw `UnsupportedOperationException` — the client uses Component uniformly, but the compiler won't catch the bad call. Safety declares `add()`/`remove()` only on Composite — the compiler prevents the call on Leaf, at the cost of the client having to downcast to Composite to add children. In practice: use safety when the leaf/composite distinction is meaningful to clients, and transparency only when the uniform interface is critical.

---

**Q: Flyweight: what is the intrinsic/extrinsic state distinction and why does it matter?**
**Short:** Intrinsic state is shared and stored inside the Flyweight; extrinsic state is context-specific and passed in per call.

Intrinsic state is shared — it doesn't vary between instances and can be stored in the Flyweight (e.g., a character's glyph bitmap, a bullet sprite image). Extrinsic state is context-specific — it varies per use and must be passed by the client (e.g., the character's position on screen, the bullet's current velocity). The Flyweight only stores intrinsic state; extrinsic state is passed in on each operation. This distinction matters because: (a) shared state must be immutable (thread-safe by design); (b) if you accidentally put extrinsic state into the Flyweight, the shared object reflects one context's state and corrupts all others.

---

**Q: When does a Decorator stack become a maintenance problem?**
**Short:** A Decorator stack becomes unmanageable once it grows deep, order-sensitive, or is assembled conditionally at runtime.

A Decorator stack turns into a maintenance problem when it gets deep, order-sensitive, or assembled conditionally at runtime. Specifically: (a) five or more layers means debugging a `NullPointerException` requires unwrapping every one of them, (b) decorator ordering carries undocumented semantic constraints (`GZIPOutputStream` must wrap `CipherOutputStream` so data is compressed before it is encrypted, because ciphertext does not compress), (c) decorators added conditionally at runtime leave no single place to read the effective stack. Fix: document the canonical stack order, make ordering constraints part of a factory method or builder, and avoid deep stacks by merging related concerns into one decorator.

---

**Q: What is the "self-invocation problem" with Spring Proxy, and how do you fix it?**
**Short:** Calling this.method() inside a bean bypasses the Spring proxy entirely, so transactional advice never runs.

When a Spring bean calls one of its own `@Transactional` methods directly (`this.someMethod()`), it calls the real object, not the proxy — so the transaction advice never runs. This is because the proxy wraps the bean externally; internal calls bypass it. Fix options: (a) inject the bean into itself (`@Autowired MyService self` — works but looks odd), (b) fetch the proxy from `ApplicationContext` at call time, (c) extract the method to a separate bean, (d) use AspectJ weaving instead of proxy-based AOP (which applies advice at the bytecode level, not the proxy level).

---

**Q: How does Java's `Integer.valueOf()` implement the Flyweight pattern?**
**Short:** Integer.valueOf caches Integer instances for values -128 to 127 and reuses them as shared Flyweight objects.

`Integer.valueOf(n)` caches `Integer` instances for values -128 to 127, with the upper bound raisable via the `-XX:AutoBoxCacheMax=<size>` JVM flag. The -128 lower bound and the 127 minimum upper bound are mandated by the JLS autoboxing identity rules, so only the top of the range is tunable. Calls with values in this range return the same cached instance; calls outside the range create a new instance each time. This is the Flyweight: the `Integer` objects in the cache are the shared flyweights (intrinsic state = the integer value). The extrinsic state is the calling context — the same `Integer(42)` instance is returned to every caller who asks for 42. Pitfall (at default cache settings): `Integer a = 200; Integer b = 200; a == b` is `false` (outside cache range); `Integer a = 100; Integer b = 100; a == b` is `true`. Always use `.equals()`, not `==`, for Integer comparison.

---

**Q: How does the Bridge pattern prevent class-hierarchy explosion?**
**Short:** Bridge replaces N times M subclasses with N plus M by separating an abstraction from its implementation.

Without Bridge: N abstractions x M implementations = N×M subclasses. Example: `Shape` with `Circle`, `Square`, `Triangle` (3) x `OpenGL`, `DirectX`, `Metal` (3) = 9 concrete classes. With Bridge: Shape has a reference to a `Renderer` (the implementation). `Circle`, `Square`, `Triangle` extend `Shape` (3 classes). `OpenGL`, `DirectX`, `Metal` implement `Renderer` (3 classes). Total: 6 classes, not 9. For 5 shapes x 5 renderers: 25 classes without Bridge; 10 with Bridge. The saving grows quadratically.

---

**Q: What is a remote proxy, and how does it relate to Java RMI?**
**Short:** A remote proxy represents an object living in another JVM and marshals calls to it over the network, as RMI stubs do.

A remote proxy represents an object that lives in a different JVM or address space. The proxy exposes the same interface as the real object; method calls on the proxy are serialized, transmitted to the remote JVM, executed on the real object, and the result is serialized back. Java RMI (`java.rmi.Remote`) is the classic implementation: a stub (proxy) on the client side implements the remote interface and marshals the call to the server. RMI generates that stub dynamically at runtime — there is no stub-compilation step and no server-side skeleton class; the server dispatches reflectively. Modern equivalents: gRPC stubs and Spring Cloud OpenFeign's `@FeignClient` are remote proxies at the HTTP/protobuf level.

---

**Q: When is Facade the wrong pattern to reach for?**
**Short:** Facade is the wrong choice when clients still need full, unrestricted access to the underlying subsystem.

When the subsystem needs to remain fully accessible to some clients. Facade simplifies for the common case but doesn't prevent direct access — so you end up with two APIs (the facade and the raw subsystem). If different clients need different subsets of the subsystem, a Facade that tries to serve all of them becomes a God Class. Alternative: use distinct Facades for distinct client types (a `CustomerFacade` vs `AdminFacade`), or use Adapter per client type to present exactly the right interface.

---

**Q: Object adapter vs class adapter in Java — which do you use and why?**
**Short:** Object adapter, which delegates via composition, is preferred in Java over the more restrictive class adapter.

Use the object adapter: it holds a reference to an adaptee instance and delegates, so it can adapt any subclass of the adaptee. Both variants compile in Java — a class adapter is written `class Adapter extends Adaptee implements Target`, which is legal because `Target` is an interface (Java only forbids inheriting from two *classes*). What Java's single class inheritance costs you is flexibility, not legality: a class adapter is bound to exactly one adaptee class, cannot adapt a subclass instance handed to it at runtime, cannot adapt a `Target` that is itself a class, and leaks the adaptee's whole public API through the adapter. In Java, default to object adapter; reach for a class adapter only when you also want to override adaptee behaviour.

---

**Q: How does `JdbcTemplate` implement Facade, and what complexity does it hide?**
**Short:** JdbcTemplate hides the entire JDBC resource-and-exception boilerplate behind simple query and update calls.

`JdbcTemplate.query(sql, mapper)` hides the whole JDBC resource-and-exception dance behind one call. It acquires a connection from the pool, creates a `PreparedStatement`, sets parameters, executes the query, iterates the `ResultSet`, maps each row, closes the `ResultSet`, closes the statement, releases the connection back to the pool, and translates `SQLException` into Spring's `DataAccessException` hierarchy. Without `JdbcTemplate`, each operation requires 10–15 lines of boilerplate with try-with-resources nesting. The facade reduces this to 1–3 lines. The subsystem (JDBC API) remains directly accessible for edge cases that need it.

---

**Q: Composite: can a Composite contain other Composites? Show the design.**
**Short:** Yes, a Composite can contain other Composites, modeling a recursive part-whole hierarchy like a file system.

Yes — that's the point. A `FileSystem` Composite: `FileSystemComponent` is the interface with `getName()`, `getSize()`, `print()`. `File` is a Leaf implementing it. `Directory` is a Composite holding `List<FileSystemComponent>` — it can contain both `File` and other `Directory` objects recursively. `getSize()` on a `Directory` sums `getSize()` across all children recursively. This models the part-whole hierarchy. In Spring: `CompositeCacheManager` holds a `List<CacheManager>`, each of which might itself be a `CompositeCacheManager`.

---

**Q: Which structural patterns are most commonly tested in senior-level interviews, and why?**
**Short:** Proxy, Decorator-vs-Proxy, and Adapter-vs-Bridge are tested most because each combines mechanics with a real framework.

Proxy, Decorator-vs-Proxy, and Adapter-vs-Bridge come up most, because each needs both the pattern mechanics and a real framework implementation. Proxy is asked as Spring AOP mechanics and the self-invocation trap; Decorator vs Proxy is the classic gotcha of identical structure with different intent; Adapter vs Bridge is retrofit versus upfront design. Flyweight appears in performance-focused interviews (Java memory model, caching). Composite appears when tree structures or recursive algorithms are discussed. Facade and Adapter are often used as warm-up questions before the harder ones.

---

## 13. Best Practices

- **Adapter**: prefer object adapter over class adapter in Java — it supports adaptee subclass substitution and keeps the adaptee's API out of the adapter's public surface, neither of which a class adapter can do.
- **Bridge**: introduce Bridge early in design, not as a refactor — adding it later when N×M subclasses already exist is painful. Use when you can see two independent dimensions of variation.
- **Composite**: decide the transparency vs safety tradeoff explicitly and document it — don't let it be an accident. Prefer safety (option b) unless the uniform API is a hard requirement.
- **Decorator**: define a canonical decorator order in a factory method. Never let callers construct arbitrary stacks — ordering bugs are silent and hard to reproduce.
- **Facade**: keep the Facade thin. If it starts accumulating business logic, it has become a service layer, not a Facade. One Facade per client archetype, not one Facade for all.
- **Flyweight**: make intrinsic state immutable (`final` fields). Use a `ConcurrentHashMap` as the factory cache for thread safety. Profile before applying — premature Flyweight adds complexity without measurable gain.
- **Proxy**: know which proxy you actually get — Spring Boot defaults `spring.aop.proxy-target-class=true`, so CGLIB is used even for beans that implement interfaces; set it to `false` only if you deliberately want JDK interface proxies everywhere. Either way, never mark a proxied method or class `final`. Document all proxied methods and test them through the Spring context, not via `new`, to catch self-invocation and final-method failures early.

---

## 14. Case Study

### Payment provider integration in a checkout service

**The starting point.** A checkout service calls two payment providers, Stripe and Adyen, through their SDKs. The SDK types appear in the checkout code itself. The numbers below are an illustrative workload, not measured data: about 40 payment calls per second at peak, and a provider p99 of about 300ms.

```java
// BROKEN: SDK types, retry and metrics are mixed into the business code
public class CheckoutService {
    private final StripeClient stripe;
    private final PaymentsApi adyen;                  // Adyen Checkout API client
    private final MeterRegistry meters;

    public Receipt pay(Order order, String provider) {
        for (int attempt = 0; attempt < 3; attempt++) {           // retry copied into every branch
            try {
                if ("stripe".equals(provider)) {
                    PaymentIntent pi = stripe.v1().paymentIntents().create(stripeParams(order));
                    meters.counter("pay", "provider", "stripe").increment();
                    return new Receipt(pi.getId());
                } else {
                    PaymentResponse r = adyen.payments(toAdyen(order));   // amount in minor units
                    meters.counter("pay", "provider", "adyen").increment();
                    return new Receipt(r.getPspReference());
                }
            } catch (StripeException | ApiException e) {   // vendor types leak in (ApiException is Adyen's)
                if (attempt == 2) throw new IllegalStateException(e);
            }
        }
        throw new AssertionError();
    }
}
```

Three defects come out of this shape:

1. **No boundary.** `CheckoutService` imports both SDKs. A third provider edits this class, its tests and every `catch` clause.
2. **Cross-cutting code repeated per branch.** Retry and metrics are written once per provider. A fix to the backoff has to be made in each branch.
3. **One method does orchestration and plumbing.** Fraud check, payment and ledger write are not visible as steps, so nobody can see where the transaction boundary belongs.

**Move 1: Adapter per provider.** The checkout domain owns a port. Each adapter translates one SDK, including its exceptions.

```java
public interface PaymentGateway {                      // the port, in domain types only
    PaymentResult charge(Money amount, PaymentMethod method) throws PaymentDeclined;
}

public final class StripeGateway implements PaymentGateway {
    private final StripeClient stripe;
    public StripeGateway(StripeClient stripe) { this.stripe = stripe; }

    @Override public PaymentResult charge(Money amount, PaymentMethod method) throws PaymentDeclined {
        try {
            PaymentIntent pi = stripe.v1().paymentIntents().create(PaymentIntentCreateParams.builder()
                .setAmount(amount.minorUnits())
                .setCurrency(amount.currency().getCurrencyCode().toLowerCase(Locale.ROOT))
                .setPaymentMethod(method.token())
                .setConfirm(true)
                .build());
            return new PaymentResult(pi.getId());
        } catch (CardException e) {
            throw new PaymentDeclined(e.getDeclineCode(), e);    // declined: never retried
        } catch (StripeException e) {
            throw new GatewayUnavailable(e);                     // transient: safe to retry
        }
    }
}
// AdyenGateway has the same shape around the Adyen PaymentsApi client.
```

**Move 2: Decorators assembled in one factory.** Retry and metrics wrap any gateway. The factory owns the order, so no caller builds a stack by hand.

```java
public final class Gateways {
    public static PaymentGateway resilient(PaymentGateway raw, MeterRegistry meters) {
        PaymentGateway g = new RetryingGateway(raw, 3, Duration.ofMillis(100)); // retries GatewayUnavailable only
        return new MeteredGateway(g, meters);                                   // outermost: times the whole call
    }
}
```

**Move 3: Facade for the checkout workflow.** The facade owns the sequence and the transaction boundary. Controllers depend on it and on nothing below it.

```java
@Service
public class CheckoutPayments {
    private final FraudCheck fraud;
    private final Map<Provider, PaymentGateway> gateways;   // built with Gateways.resilient(...)
    private final Ledger ledger;

    @Transactional
    public Receipt pay(Order order) throws PaymentDeclined {
        fraud.assertAllowed(order);
        PaymentResult r = gateways.get(order.provider()).charge(order.total(), order.method());
        ledger.recordCapture(order.id(), r.reference(), order.total());
        return new Receipt(r.reference());
    }
}
```

The `@Transactional` annotation works because Spring wraps `CheckoutPayments` in a proxy. Two cautions follow from that. A call to `pay` from another method of the same class skips the proxy, so it runs without a transaction. And the provider call sits inside the database transaction, which holds a connection for up to the provider's p99. A real system moves the charge before the transaction, or records an intent row and confirms it after the call.

| Concern | Before | After |
|---------|--------|-------|
| Files edited to add a third provider | `CheckoutService`, its tests, every `catch` | One new adapter class and one map entry |
| Places the retry policy lives | One copy per provider branch | `RetryingGateway`, once |
| Vendor types visible to the domain | Both SDKs | None. The port uses `Money`, `PaymentResult` and `PaymentDeclined` |
| Declined card retried | Yes, three times | No. `PaymentDeclined` is not retryable |

The three moves map onto three structural patterns: Adapter draws the boundary, Decorator removes the repeated cross-cutting code, and Facade gives the workflow one entry point. Proxy is already present through Spring, and its limits decide where the transaction boundary can go.

---

## Related / See Also

### Cross-references

| Pattern | See Also |
|---------|---------|
| Proxy | [Spring proxies](../../spring/spring_proxies/spring_proxies.md) — JDK dynamic proxy vs CGLIB mechanics in depth |
| Decorator | [Java 8 features](../../java/java8_features/java8_features.md) — `Function.andThen()` / `Function.compose()` as functional Decorator |
| Adapter | [Microservices fundamentals](../../backend/microservices_fundamentals/microservices_fundamentals.md) — anti-corruption layer as distributed Adapter |
| Facade | [HLD microservices](../../hld/microservices/microservices.md) — API Gateway is a system-level Facade |
| Flyweight | [Collections internals](../../java/collections_internals/collections_internals.md) — `Integer` cache, `String` pool implementation details |
| Composite | [Java streams](../../java/java_streams/java_streams.md) — Stream pipeline as composable Composite-like structure |

### Learning path

Recommended study order — each module builds context for the next:

1. **Adapter** — most practically needed; easy to understand; start here
2. **Facade** — extremely common; understand after Adapter; see how N:1 differs from 1:1
3. **Proxy** — builds on interface concept; critical for Spring understanding
4. **Decorator** — builds on Proxy concept; Java I/O makes it concrete
5. **Composite** — tree structures; needs understanding of recursive design
6. **Bridge** — most abstract; study after Decorator/Adapter to see the upfront-vs-retrofit contrast
7. **Flyweight** — most specialized; study when memory optimization is a concern

**Interview preparation priority** (time-boxed to one week):

| Day | Focus | Why |
|-----|-------|-----|
| Day 1 | Adapter + Facade | Highest frequency; practical daily use |
| Day 2 | Proxy (JDK + CGLIB) | Spring internals; `@Transactional` self-invocation trap |
| Day 3 | Decorator | Java I/O chain; compare to Proxy |
| Day 4 | Composite | Tree recursion; Composite vs Decorator |
| Day 5 | Bridge + Flyweight | Class explosion; memory optimization |
| Day 6–7 | Confused-pairs drill | Adapter/Bridge, Decorator/Proxy, Facade/Mediator |
