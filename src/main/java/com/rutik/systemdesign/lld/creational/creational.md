# Creational Patterns — Master Index

---

## 1. Concept Overview

Creational patterns abstract the instantiation process, decoupling client code from how objects are created, composed, and represented. When a system depends on hard-coded `new ConcreteClass()` calls, it becomes rigid: changing the implementation requires changing every call site. Creational patterns centralize and parameterize the creation decision.

| Pattern | Link | Purpose |
|---------|------|---------|
| Singleton | [singleton/](singleton/singleton.md) | Ensure a class has only one instance globally |
| Factory Method | [factory_method/](factory_method/factory_method.md) | Let subclasses decide which class to instantiate |
| Abstract Factory | [abstract_factory/](abstract_factory/abstract_factory.md) | Create families of related objects without specifying concrete classes |
| Builder | [builder/](builder/builder.md) | Construct complex objects step by step with a fluent API |
| Prototype | [prototype/](prototype/prototype.md) | Copy existing objects rather than creating from scratch |

---

## 2. Intuition

**One-line analogy:** "Creational patterns are the manufacturing plant behind your code — they decide what gets built, who builds it, and how the parts fit together, while keeping the shop floor hidden from the rest of the system."

**Mental model:** Every creational pattern answers the question: "Who is responsible for creating this object, and how do we isolate that decision?" The patterns differ in *how much* of the creation process they abstract and *how many* object types they can produce.

- **Singleton** isolates the decision of *how many* instances exist (answer: exactly one).
- **Prototype** isolates the decision of *where the initial state comes from* (answer: an existing object).
- **Builder** isolates the decision of *how a complex object is assembled* (answer: step by step, deferred to `build()`).
- **Factory Method** isolates the decision of *which concrete type to create* (answer: ask a subclass).
- **Abstract Factory** isolates the decision of *which family of types to create* (answer: ask a factory object configured at runtime).

---

## 3. Core Principles

These rules hold for all five patterns. Each pattern applies them to a different part of the creation step.

- **Separate the creation decision from the code that uses the object.** The caller names an interface or a factory. It does not name the concrete class. Then a change of implementation edits one place, not every call site.
- **One place owns each decision.** A factory, a builder or a composition root decides. If the same `if ("pdf".equals(type))` check appears in three services, the decision has no owner.
- **Construction is where invariants are enforced.** A builder's `build()`, a record's compact constructor and a copy constructor are the last point where an invalid object can be stopped. After that point, every reader must trust the object.
- **The number of instances is a deployment decision.** One instance per JVM, per container, per tenant or per request is a scope. Let the DI container own the scope, so a test or a second tenant can change it without an edit to the class.
- **Copy depth is part of the contract.** A copy that shares a mutable `List` with its source is a different operation from a copy that does not. Name the depth in the method name or its Javadoc.

---

## 4. Types / Architectures / Strategies

### Patterns at a glance

| Pattern | Intent | Real Java Example | When to Use | Key Pitfall |
|---------|--------|-------------------|-------------|-------------|
| Singleton | One instance, globally accessible | `Runtime.getRuntime()`, `Collections.emptyList()` | A resource that is one per process by nature (`Runtime`, a hardware handle). A pool or logger gets singleton scope from a DI container instead | Global mutable state; untestable without DI; multi-classloader breaks it |
| Factory Method | Define creation interface; subclasses decide | `Collection.iterator()`, `DocumentBuilderFactory.newDocumentBuilder()` | Creating one of several related types; subclass controls concrete type | "Factory explosion" — too many subclasses for each type |
| Abstract Factory | Create families of related, compatible objects | `SSLContext` (socket factory + engine), `java.sql.Connection` (`createStatement`/`prepareStatement`/`createBlob`) | Cross-platform UIs, pluggable infrastructures | Adding a new product type requires modifying all factories |
| Builder | Construct complex object step by step | `HttpRequest.newBuilder()`, `Stream.Builder`, `Locale.Builder` | Many optional constructor parameters; immutable objects with optional fields | Builder itself becomes complex when the object has required/optional mix |
| Prototype | Copy existing object as creation mechanism | `Object.clone()`, copy constructors, `ArrayList(Collection)` | Expensive initialization (DB query, parsing); config templates | `Cloneable` is broken (shallow copy by default); deep copy is manual |

### Commonly confused patterns

| Confusion | Resolution |
|-----------|-----------|
| Factory Method vs Abstract Factory | Factory Method creates ONE product type; subclasses decide the concrete type. Abstract Factory creates FAMILIES of related products, ensuring they're compatible (e.g., Linux Button + Linux Checkbox, not Windows Button + Linux Checkbox). |
| Factory Method vs static factory method (Effective Java Item 1) | Static factory method is a coding idiom (e.g., `LocalDate.of()`), not the GoF Factory Method pattern. GoF Factory Method requires subclassing to vary the product type. |
| Builder vs constructor | Use Builder when you have 4+ parameters OR optional parameters OR want immutability. A constructor is simpler and should be preferred for 3 or fewer non-optional parameters. |
| Prototype vs copy constructor | Both copy objects. `Cloneable`/`clone()` is the GoF Prototype mechanism but is considered broken (shallow by default, checked exception, covariant return workaround needed). A copy constructor (`new Foo(Foo other)`) is the idiomatic Java alternative. |
| Singleton vs static class | Singleton can implement interfaces, be injected, be subclassed, and be lazily initialized. A static utility class cannot. Use Singleton when the object needs to be an instance (e.g., injectable). |

---

## 5. Architecture Diagrams

### Decision flowchart

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["Need to create<br/>an object"]) --> D1
    D1{"Only ONE instance should<br/>ever exist across the JVM?"} -->|YES| Singleton["Singleton<br/>(enum preferred, or Holder<br/>idiom; avoid DCL)"]
    D1 -->|NO| D2{"Copying an EXISTING object<br/>cheaper than creating new?"}
    D2 -->|YES| Prototype["Prototype<br/>(copy constructor over<br/>Cloneable)"]
    D2 -->|NO| D3{"Object needs MANY<br/>parameters, some optional?"}
    D3 -->|YES| Builder["Builder<br/>(kills telescoping ctors,<br/>enables immutability)"]
    D3 -->|NO| D4{"Create ONE OF SEVERAL related<br/>types, subclass decides which?"}
    D4 -->|YES| FactoryMethod["Factory Method<br/>(creation interface,<br/>subclass overrides)"]
    D4 -->|NO| D5{"Create FAMILIES of related,<br/>compatible objects?"}
    D5 -->|YES| AbstractFactory["Abstract Factory<br/>(factory of factories,<br/>ensures compatibility)"]

    class Start io
    class D1,D2,D3,D4,D5 mathOp
    class Singleton,Prototype,Builder,FactoryMethod,AbstractFactory train
```

Each decision point resolves one axis of variation — instance count, then copy cost, then parameter count, then single-type vs. family-of-types — and the first `YES` wins; falling through all five means a plain constructor already suffices.

---

## 6. How It Works — Detailed Mechanics

These are the smallest correct implementations of each pattern. Compare them side by side to see what each pattern adds.

### Singleton (enum — preferred)

```java
public enum AppConfig {
    INSTANCE;

    private final String dbUrl = System.getenv("DB_URL");

    public String getDbUrl() { return dbUrl; }
}
// Usage: AppConfig.INSTANCE.getDbUrl()
```

### Singleton (Holder idiom — lazy, no enum)

```java
public final class ConnectionPool {
    private ConnectionPool() {}

    private static final class Holder {
        static final ConnectionPool INSTANCE = new ConnectionPool();
    }

    public static ConnectionPool getInstance() { return Holder.INSTANCE; }
}
```

### Factory Method

```java
// Creator defines the factory method; subclass decides the product
public abstract class Notification {
    public abstract Message createMessage();          // factory method

    public void send(String body) {
        Message msg = createMessage();               // uses factory method
        msg.deliver(body);
    }
}

public class EmailNotification extends Notification {
    @Override
    public Message createMessage() { return new EmailMessage(); }
}
```

### Abstract Factory

```java
public interface WidgetFactory {
    Button  createButton();
    Checkbox createCheckbox();
}

public class WindowsWidgetFactory implements WidgetFactory {
    public Button   createButton()   { return new WindowsButton(); }
    public Checkbox createCheckbox() { return new WindowsCheckbox(); }
}

public class LinuxWidgetFactory implements WidgetFactory {
    public Button   createButton()   { return new LinuxButton(); }
    public Checkbox createCheckbox() { return new LinuxCheckbox(); }
}
// Client receives WidgetFactory at construction — never knows which OS
```

### Builder

```java
public final class ApiRequest {
    private final String url;
    private final String method;
    private final Duration timeout;  // optional

    private ApiRequest(Builder b) {
        this.url     = Objects.requireNonNull(b.url);
        this.method  = b.method;
        this.timeout = b.timeout;
    }

    public static final class Builder {
        private final String url;
        private String method   = "GET";
        private Duration timeout = Duration.ofSeconds(30);

        public Builder(String url) { this.url = url; }
        public Builder method(String m)   { this.method  = m; return this; }
        public Builder timeout(Duration t){ this.timeout = t; return this; }
        public ApiRequest build()        { return new ApiRequest(this); }
    }
}
// Usage: new ApiRequest.Builder("https://api.example.com").method("POST").build()
```

### Prototype (copy constructor — preferred over Cloneable)

```java
public final class QueryTemplate {
    private final String sql;
    private final List<Object> params;   // mutable — must deep copy

    public QueryTemplate(String sql, List<Object> params) {
        this.sql    = sql;
        this.params = new ArrayList<>(params);   // defensive copy
    }

    // Copy constructor — explicit deep copy
    public QueryTemplate(QueryTemplate other) {
        this.sql    = other.sql;
        this.params = new ArrayList<>(other.params);
    }
}
// Usage: QueryTemplate copy = new QueryTemplate(template);
```

---

## 7. Real-World Examples

The §4 table names a JDK example for each pattern. Spring uses four of the five inside the container:

### Spring's use of creational patterns

| Spring Concept | Creational Pattern | Notes |
|---------------|-------------------|-------|
| `BeanFactory` / `ApplicationContext` | Factory Method + Registry | `getBean()` is a factory call; context is the registry |
| `@Scope("prototype")` | Prototype (name only) | Each `getBean()` call re-runs construction from the bean definition — nothing is cloned from an existing instance |
| `@Bean` methods | Factory Method | The method is the factory; Spring calls it to create the bean |
| `FactoryBean<T>` | Factory Method | `getObject()` is the overridable factory method; it returns an object of a different type than the bean itself |
| Singleton scope (default) | Singleton | Spring manages one instance per container |
| `RestClient.builder()`, `WebClient.builder()` | Builder | Fluent API for complex HTTP client configuration |

---

## 8. Tradeoffs

```mermaid
quadrantChart
    title Complexity vs Flexibility Trade-offs
    x-axis Low Flexibility --> High Flexibility
    y-axis Low Complexity --> High Complexity
    quadrant-1 High complexity, high flexibility
    quadrant-2 High complexity, low flexibility
    quadrant-3 Low complexity, low flexibility
    quadrant-4 Low complexity, high flexibility
    Static factory method: [0.15, 0.15]
    Factory Method: [0.85, 0.2]
    Builder: [0.2, 0.8]
    Abstract Factory: [0.85, 0.85]
    Prototype: [0.5, 0.5]
```

- **Singleton** sits outside this grid — its dimension is *instance count*, not creation complexity or runtime variation.
- **Factory Method** is the lowest-overhead way to add runtime variation: one interface method, one subclass.
- **Abstract Factory** adds flexibility for entire product families but multiplies the number of classes linearly with each new product type.
- **Builder** adds complexity (extra class, fluent API) but not runtime variation — the type is known at compile time.
- **Prototype** complexity scales with object graph depth; flat objects are trivial to copy, deeply nested graphs require manual recursive deep copy.

The same trade stated as costs you can count before writing any code:

| Pattern | What you gain | Structural cost | Runtime cost | What you give up |
|---------|--------------|-----------------|--------------|------------------|
| Singleton | Exactly one instance, and a single place to hold shared state | 1 type | None | Testability and per-tenant scoping, unless a DI container owns the instance rather than a static field |
| Factory Method | The caller names an interface, never a concrete class | 1 creator interface + 1 concrete creator per product | One virtual call | Almost nothing — the cheapest of the five, which is why it is the usual starting point |
| Abstract Factory | A whole family that cannot be mixed with another family by accident | 1 factory interface + N concrete factories + M product interfaces; a new **product type** edits all N factories | One virtual call | Cheap addition of product types, traded for cheap addition of families |
| Builder | Readable construction of an object with many optional parts, and validation in one place | 1 nested type, roughly 1 method per field | One extra object per construction | Compile-time detection of a missing required field: a hand-written builder checks only in `build()`, an Immutables staged builder restores the compile-time check, and Lombok checks nothing |
| Prototype | A new object from an existing configured one, without knowing its concrete class | 1 copy method per type, applied recursively for a deep graph | Proportional to the object graph size | Safety around cycles and shared mutable references — `Object.clone()` is shallow, and a naive recursive deep copy overflows the stack on a cycle |

Two decisions dominate in practice. **Records (Java 16+) removed the need for most small builders and much prototype code** — an immutable carrier of four fields or fewer usually needs neither. And **Singleton is the only pattern here whose modern answer is "do not implement it"**: let the container hold the instance, so it can be replaced in a test and rescoped later without touching the class.

---

## 9. When to Use / When NOT to Use

| Pattern | Use it when | Do not use it when |
|---------|-------------|--------------------|
| Singleton | The resource is one per process by nature (a `Runtime`, a hardware handle) and no test needs a second one | A DI container is present. Use the container's singleton scope, which a test can replace |
| Factory Method | A base class or framework must create an object whose type a subclass or plugin chooses | There is one product type. A constructor or a static factory method (`of`, `from`) is enough |
| Abstract Factory | Several product types must come from the same family (one cloud, one UI theme, one wire format) | The products do not depend on each other, or new product types arrive more often than new families |
| Builder | The object has four or more parameters, several are optional, or the object must be immutable and validated | The object has two or three required parameters. A constructor or a record reads better |
| Prototype | Construction is expensive (I/O, parsing, compilation) and many copies differ in a few fields | Construction is cheap, the object is immutable, or the object owns a socket, file handle or connection |

The flowchart in §5 asks the same questions in a fixed order. The table above adds the case where each answer is wrong.

---

## 10. Common Pitfalls

- **Prototype-scoped bean injected into a singleton.** Spring injects a `@Scope("prototype")` dependency once, when the singleton is built, so every request shares that one instance. A per-request `ShoppingCart` injected into a singleton controller leaks items between users. Fix: inject `ObjectProvider<ShoppingCart>` and call `getObject()` per use, or use a `@Lookup` method.

<!-- clip fresh-bean-handed-over-only-once -->

- **Static singleton across class loaders.** A `static` instance is one per class loader, not one per JVM. In a servlet container that redeploys a web app, the old class loader stays reachable through the static field (and through any thread or `ThreadLocal` it started), and each redeploy leaks a copy of every loaded class until Metaspace runs out. Fix: let the container own the instance and release it on shutdown.
- **Builder that skips validation in `build()`.** Lombok `@Builder` does not enforce required fields, so a missing `customerId` becomes a `NullPointerException` far from the code that forgot it. Fix: check invariants in `build()` or in the target's constructor (a record's compact constructor is the usual place), or use a generator such as Immutables that rejects missing mandatory attributes.
- **Factory that switches on a type string.** `if ("pdf".equals(type)) ... else if ("csv" ...)` turns every new product into an edit of the factory and its tests. Fix: register creators in a `Map<String, Supplier<Exporter>>`, populated from Spring beans or `ServiceLoader`, so a new product is a new class plus one registration.
- **Shallow copy in a Prototype.** `Object.clone()` and `new ArrayList<>(other.items)` copy references, so two clones share the same mutable nested objects. Fix: copy every mutable field in a copy constructor, or make the nested types immutable so sharing them is safe.

---

## 11. Technologies and Tools

| Pattern | Java Standard Library | Spring Framework | Third-Party |
|---------|----------------------|-----------------|-------------|
| Singleton | `enum` singleton, holder idiom, `Runtime.getRuntime()`, `ProcessHandle.current()`, `LazyConstant` (preview, JEP 531 in JDK 27) | Default singleton bean scope (one per `ApplicationContext`, not per JVM), `@MockitoBean` for tests | Guice `@Singleton`, Jakarta CDI `@ApplicationScoped`, Guava `Suppliers.memoize` |
| Factory Method | `List.of`, `Optional.of`, `LocalDate.of`, `Executors.newVirtualThreadPerTaskExecutor()` (Java 21+), `ServiceLoader`, `ThreadFactory` | `@Bean` methods, `FactoryBean<T>`, `ObjectProvider<T>` | SLF4J `LoggerFactory.getLogger` |
| Abstract Factory | `DocumentBuilderFactory`, `TransformerFactory`, `FileSystems`, `SSLContext`, `EntityManagerFactory` | `BeanFactory`, `@Profile` and `@ConditionalOnProperty` for family selection | Jackson `JsonFactory` / `YAMLFactory`, Testcontainers per-backend fixtures |
| Builder | `StringBuilder`, `HttpRequest.newBuilder()` (JDK 11+), `Stream.builder()`, `Locale.Builder` | `UriComponentsBuilder`, `MockMvcRequestBuilders` | Lombok `@Builder`, Immutables, AutoValue, protobuf builders, Caffeine and OkHttp builders |
| Prototype | Copy constructors and static copy factories, records with wither methods | `@Scope("prototype")` — a new bean per lookup, **not** a clone (a standard interview trap) | Commons Lang `SerializationUtils.clone`, Jackson deep copy, Kryo `copy`, MapStruct, Vavr persistent collections |

Two cross-cutting notes. **Records (Java 16+) removed the need for many small builders and most prototype code** — an immutable carrier with four fields or fewer usually needs neither. And the modern Java answer for Singleton is not `getInstance()` at all: let the DI container own the instance, so it can be scoped, replaced in a test, and made per-tenant later without touching the class.

---

## 12. Interview Questions with Answers

Questions ordered by interview frequency — gotchas and traps first, then internals, then edge cases.

---

**Q: Why is Singleton considered an anti-pattern in modern Java?**
**Short:** Singleton introduces global mutable state that hides a class's dependencies, making code hard to test and reason about.

Singleton introduces global mutable state that any class can reach without declaring the dependency. That makes code hard to test (you can't inject a test double), hard to reason about (hidden coupling), and thread-unsafe if the state is mutable. The fix is dependency injection — inject the single instance via constructor, letting the DI container manage its lifecycle. The instance is still effectively singleton in scope, but the dependency is now explicit and injectable.

**Q: You need to control how many instances of a class exist. When is a static factory with cached instances a better fit than a Singleton?**
**Short:** A static factory that returns cached instances controls the count without promising exactly one, so callers keep working when one becomes several.

Effective Java Item 1 calls these instance-controlled classes: the class decides how many objects exist, and a static factory is the gate. A Singleton is the strict case of exactly one, with callers that depend on that promise. `Boolean.valueOf` returns one of two cached objects, and `Integer.valueOf` caches the values from -128 to 127 and builds new objects for the rest. Callers only depend on the method, so the class can later return one instance per tenant, or a new instance, and no caller changes. Pick a Singleton only when a second instance would be a bug, such as one `Runtime` per JVM. If you do, the enum form is the default (Item 3), and the [Singleton page](singleton/singleton.md) shows the idioms.

**Q: What is the "Cloneable problem" in Java, and how does Prototype avoid it?**
**Short:** Cloneable is a marker interface with no real contract; Object.clone() does a shallow copy and throws a checked exception.

`Cloneable` is a marker interface that changes the behavior of `Object.clone()` — but `clone()` is defined on `Object`, not `Cloneable`, so there's no type contract. `clone()` performs a shallow copy by default (references are copied, not objects), throws `CloneNotSupportedException` (a checked exception on a `protected` method), and requires covariant return type overriding to be usable. The idiomatic Java fix: use a copy constructor (`new Foo(Foo other)`) or a static factory (`Foo.copyOf(Foo other)`). Both give explicit control over deep vs shallow copy without the `Cloneable` contract problems.

**Q: Factory Method vs Abstract Factory — when does a factory of factories make sense?**
**Short:** Abstract Factory creates families of related, compatible objects; Factory Method creates just one product type.

Use Abstract Factory when you need to create families of related objects that must be compatible with each other. Example: a UI library with `Button`, `Checkbox`, and `Dialog` — you want either all Windows-style or all Linux-style widgets, never a mix. Factory Method creates ONE type of product; the subclass decides the concrete class. Abstract Factory creates MULTIPLE types of products that belong to the same family. Abstract Factory is often implemented by composing multiple Factory Methods.

**Q: Builder vs telescoping constructors — what's the Effective Java argument?**
**Short:** Telescoping constructors turn unreadable and error-prone past a few optional parameters, which Builder fixes at the cost of verbosity.

Effective Java Item 2 argues that the telescoping constructor pattern — one constructor per combination of parameters — is hard to read and easy to get wrong once a class has many optional parameters. Two adjacent parameters of the same type are silently swappable at the call site. The JavaBeans pattern (no-arg constructor + setters) is readable but leaves the object in an inconsistent intermediate state and prevents immutability. Builder gives you: readable construction, validation at `build()` time, and an immutable product. Cost: more verbose code (extra Builder class); worth it for 4+ parameters.

**Q: What is the static factory method idiom (Effective Java Item 1) and how does it differ from GoF Factory Method?**
**Short:** Item 1's static factory method is a naming idiom like of() or from(); GoF Factory Method is an unrelated class-hierarchy pattern.

Static factory method (Item 1) is naming a static method `of()`, `from()`, `valueOf()`, `newInstance()`, etc. to create instances — `LocalDate.of(2024, 1, 1)`, `Optional.of(x)`, `List.of(...)`. Benefits: descriptive names, ability to return cached instances, can return a subtype. GoF Factory Method is a class-hierarchy pattern: a base class defines a `createProduct()` method that subclasses override to vary the concrete product type. These are unrelated patterns that share a naming similarity.

**Q: A singleton bean needs a fresh stateful helper on every call. Why does injecting a prototype-scoped bean not work, and what do you use instead?**
**Short:** The singleton gets one prototype instance at injection time and keeps it, so inject ObjectProvider<T> and call getObject() for each use.

Spring borrows the name but not the mechanism: `@Scope("prototype")` re-runs construction from the bean definition on every `getBean()` call rather than cloning an existing instance. Beans are singleton-scoped by default. This is used for stateful beans that must not be shared (e.g., a per-request helper with mutable state). Gotcha: injecting a prototype bean into a singleton bean breaks the prototype behavior — the singleton holds one reference, so the prototype is only created once. Fix: inject `ObjectProvider<T>` and call `getObject()` each time, or use `@Lookup` method injection. Injecting the whole `ApplicationContext` also works, but it turns the class into a service locator.

**Q: Abstract Factory vs Strategy — both select an implementation at runtime. What's different?**
**Short:** Strategy selects an algorithm to run on existing objects; Abstract Factory selects which family of object creators to use.

Strategy selects an algorithm (behavior). Abstract Factory selects a family of object creators (construction). A Strategy doesn't create objects — it performs an operation on objects that already exist. An Abstract Factory creates objects but doesn't define what to do with them. The confusion arises because Abstract Factory is often selected at runtime based on configuration (e.g., "Linux" vs "Windows") — which looks like Strategy's algorithm selection — but the output is factories, not computed results.

**Q: When does a Builder become over-engineering?**
**Short:** Builder is over-engineering for 2-3 non-optional parameters, where a plain constructor stays more readable.

When the object has 2–3 non-optional parameters and no future extensibility requirement. A plain constructor is more readable and avoids the boilerplate of a separate Builder class. Builder shines for: 4+ parameters (especially optional ones), immutable objects, objects requiring validation across fields at construction time, and objects where construction order matters. Lombok's `@Builder` annotation generates the Builder class automatically, which makes it low-overhead when using Lombok.

**Q: How does the Prototype pattern relate to the "object pool" pattern?**
**Short:** Prototype copies a template into a fresh object, while an object pool instead recycles and resets the same pre-built instances.

They share a motivation but not a mechanism: both avoid re-paying expensive initialization, yet a pool recycles the same instances while Prototype copies a template into a fresh object. An object pool keeps pre-initialized objects, leases them to callers, and resets each one to a known baseline state on return. `HikariCP` connection pooling, thread pool reuse, and Netty `ByteBuf` pooling all work this way — none of them clone a prototype. Where the patterns meet is that "reset to baseline" needs a definition of the baseline, and a prototype instance is one way to express it.

**Q: When do you pick the Holder idiom over the enum Singleton, and why does it need no synchronization?**
**Short:** Pick Holder when the class must extend another class or take constructor arguments; the JVM's class-init lock then makes it thread-safe.

An enum cannot extend a class, so Holder is the choice when the singleton must extend a base class, or when its constructor takes arguments read from configuration. Otherwise the enum is the default (Effective Java Item 3). Holder puts the instance in a private static nested class, so the JVM's own class-initialization guarantees provide laziness and thread safety for free.

```java
public class Singleton {
    private Singleton() {}
    private static class Holder {
        static final Singleton INSTANCE = new Singleton();
    }
    public static Singleton getInstance() { return Holder.INSTANCE; }
}
```

The JVM guarantees that a class's static initializers run exactly once, on first active use, under a per-class initialization lock (JLS §12.4.2). `Holder` is not initialized until `getInstance()` first reads `Holder.INSTANCE` — providing lazy initialization. Because the JVM takes that initialization lock for you and the completed initialization happens-before every later read, no explicit synchronization and no `volatile` are needed.

**Q: Prototype deep copy vs shallow copy — what breaks with shallow?**
**Short:** Shallow copy shares mutable field references between original and copy, so mutating one silently mutates the other.

Shallow copy copies references, not the referenced objects. If the original and the copy share a `List<Order>` reference, modifying one's list modifies both. This is a classic defensive copy failure. Fix: implement deep copy manually — clone each mutable field recursively, or serialize/deserialize the object. Immutable fields (String, Integer, LocalDate) are safe to share. Mutable fields (List, Map, Date, arrays) must be deep-copied. The alternative: make the shared state immutable by design, making shallow copy safe.

**Q: How does Java's enum-based Singleton handle serialization?**
**Short:** Enum serialization is handled entirely by the JVM, always deserializing back to the existing instance via Enum.valueOf().

`Enum` serialization is handled by the JVM itself — the serialized form is just the enum name, and deserialization always returns the existing instance via `Enum.valueOf()`. You never get a second instance through deserialization. With a traditional Singleton, you must implement `readResolve()` to return the existing instance after deserialization, or a deserialized copy breaks the single-instance guarantee. Enum eliminates this requirement entirely.

**Q: When would you choose Abstract Factory over a dependency injection framework?**
**Short:** Choose Abstract Factory when the factory itself must be swappable at runtime, or when no DI framework is available at all.

Reach for Abstract Factory when the factory itself must be swappable at runtime, when creation logic belongs in the domain layer rather than the container's scope, or when there is no DI framework at all. Concretely, that covers switching between a mock factory in tests and a real factory in production, and keeping complex construction rules next to the domain model they encode. In practice, most modern Java applications use Spring's DI container as the Abstract Factory — `@Profile("test")` selects the test factory, `@Profile("prod")` selects the prod factory. Pure Abstract Factory code is more common in library design (where you can't assume a DI framework).

**Q: Why does adding a new product type require modifying all Abstract Factories?**
**Short:** Adding a new product type requires updating the factory interface and every concrete factory implementing it.

Abstract Factory defines the set of products it creates (e.g., `createButton()`, `createCheckbox()`). Adding a new product (e.g., `createDialog()`) requires adding that method to the factory interface AND to every concrete factory. This is the "Open/Closed Principle violation" in Abstract Factory — it's closed to modification (you can add new concrete factories freely) but not open to new product types without modifying the interface. Mitigation: use a generic factory (`create(Class<T> type)`) or accept that product type extension is rare and the modification cost is justified.

---

## 13. Best Practices

- Prefer **enum Singleton** over DCL or synchronized methods — serialization-safe, reflection-safe, concise.
- Prefer **copy constructors** over `Cloneable` for Prototype — explicit, type-safe, deep-copy-friendly.
- Use **Builder** when you have 4+ parameters; prefer Java records for simple value objects with no optional fields.
- Treat **Factory Method** as the default choice when you need one layer of variation; escalate to **Abstract Factory** only when compatibility between product families is a hard requirement.
- Avoid letting **Abstract Factory** interfaces grow unbounded — each new product type breaks all existing concrete factories. Design the product set upfront or use a generic `create(Class<T>)` escape hatch.
- In Spring applications, prefer `@Bean` factory methods and `@Profile` over hand-rolled Abstract Factory implementations — the container is already a factory registry.
- Document the **copy depth** (shallow vs deep) on any Prototype implementation — treat it as part of the public contract.

---

## 14. Case Study

### Payment client construction in an order service

**The starting point.** An order service calls four payment providers. The client for each one is reached through a static singleton, configured by a constructor with nine positional parameters, and chosen by a string switch. The numbers below are an illustrative workload, not measured data.

```java
// BROKEN: three creation problems in one class
public final class PaymentClients {
    private static PaymentClient instance;          // one client per JVM, set on first call

    public static synchronized PaymentClient get(String provider) {
        if (instance == null) {
            if ("stripe".equals(provider)) {
                instance = new StripeClient(System.getenv("STRIPE_KEY"), "https://api.stripe.com",
                        5_000, 30_000, 3, true, false, "EUR", 200);   // which int is which?
            } else if ("adyen".equals(provider)) {
                instance = new AdyenClient(/* nine more positional arguments */);
            } // two more branches
        }
        return instance;                             // BUG: the second provider gets the first client
    }
}
```

Three defects come out of this shape:

1. **Telescoping constructor.** Nine parameters, six of them `int` or `boolean`. A swap of `connectTimeoutMs` and `readTimeoutMs` compiles and ships.
2. **Hard-coded switch.** A fifth provider edits this class and its tests. Every service that imports `PaymentClients` is rebuilt.
3. **Static singleton with the wrong scope.** The static field holds one client, so a request for `"adyen"` after `"stripe"` returns the Stripe client. A test cannot replace the client without reflection.

**Move 1: Builder for the configuration.** A record holds the values. Its builder applies defaults, and the compact constructor rejects bad combinations.

```java
public record PaymentClientConfig(String apiKey, URI baseUri, Duration connectTimeout,
                                  Duration readTimeout, int maxRetries, String currency) {
    public PaymentClientConfig {
        Objects.requireNonNull(apiKey, "apiKey");
        if (readTimeout.compareTo(connectTimeout) < 0)
            throw new IllegalArgumentException("readTimeout must be >= connectTimeout");
        if (maxRetries < 0 || maxRetries > 5)
            throw new IllegalArgumentException("maxRetries must be 0-5, got " + maxRetries);
    }

    public static Builder builder(String apiKey, URI baseUri) { return new Builder(apiKey, baseUri); }

    public static final class Builder {
        private final String apiKey; private final URI baseUri;
        private Duration connectTimeout = Duration.ofSeconds(5);
        private Duration readTimeout = Duration.ofSeconds(30);
        private int maxRetries = 3;
        private String currency = "EUR";

        private Builder(String apiKey, URI baseUri) { this.apiKey = apiKey; this.baseUri = baseUri; }
        public Builder readTimeout(Duration d) { this.readTimeout = d; return this; }
        public Builder maxRetries(int n)       { this.maxRetries = n; return this; }
        public PaymentClientConfig build() {
            return new PaymentClientConfig(apiKey, baseUri, connectTimeout, readTimeout, maxRetries, currency);
        }
    }
}
```

**Move 2: a factory registry in place of the switch.** Each provider registers one factory. A new provider is a new class plus one registration line.

```java
public interface PaymentClientFactory {
    String provider();                                  // "stripe", "adyen", ...
    PaymentClient create(PaymentClientConfig config);
}

public final class PaymentClientRegistry {
    private final Map<String, PaymentClientFactory> factories;

    public PaymentClientRegistry(List<PaymentClientFactory> all) {    // Spring injects every bean
        this.factories = all.stream()
            .collect(Collectors.toUnmodifiableMap(PaymentClientFactory::provider, f -> f));
    }

    public PaymentClient create(String provider, PaymentClientConfig config) {
        PaymentClientFactory f = factories.get(provider);
        if (f == null) throw new IllegalArgumentException("Unknown payment provider: " + provider);
        return f.create(config);
    }
}
```

`Collectors.toUnmodifiableMap` throws `IllegalStateException` at startup if two factories claim the same provider name. A duplicate registration fails at boot, not on the first payment.

**Move 3: let the container own the instance count.** One client per provider, each a singleton-scoped bean. The order service receives the clients through its constructor.

```java
@Configuration
class PaymentConfig {
    @Bean PaymentClient stripeClient(PaymentClientRegistry registry, StripeProperties p) {
        return registry.create("stripe", PaymentClientConfig.builder(p.apiKey(), p.baseUri()).build());
    }
}

// In a unit test: no container, no static state to reset
OrderService service = new OrderService(new FakePaymentClient());
```

**Result.**

| Measure | Before | After |
|---------|--------|-------|
| Files edited to add a fifth provider | 1 shared class plus its tests, every importer rebuilt | 1 new `PaymentClientFactory` class |
| Wrong-client bug (second provider gets the first client) | Present | Not possible: one bean per provider |
| Swapped timeout arguments | Compiles | Named setters, and `build()` rejects `readTimeout < connectTimeout` |
| Unit test of `OrderService` | Needs the provider sandbox, about 2 s per test | Fake client, under 50 ms per test |

The three moves map one to one onto three patterns: Builder fixes construction, a factory registry fixes selection, and container scope replaces the hand-written Singleton. [Dependency Injection and Testability](../dependency_injection_and_testability/dependency_injection_and_testability.md) covers the third move in depth.

---

## Related / See Also

| Pattern | See Also |
|---------|---------|
| Singleton | [Thread-safe singleton](../concurrency_patterns/ThreadSafeSingleton.md) for thread-safe implementations; [Java memory model](../../java/java_memory_model/java_memory_model.md) for why DCL needs `volatile` |
| Singleton | [Dependency Injection and Testability](../dependency_injection_and_testability/dependency_injection_and_testability.md) for container-owned scope in place of `getInstance()` |
| Builder | [Java core language](../../java/core_language/core_language.md) for records as immutable value objects (alternative to Builder) |
| Factory Method | [Spring IoC container](../../spring/ioc_container/ioc_container.md) for Spring `BeanFactory` as Factory Method at scale |
| Abstract Factory | [Spring Boot autoconfiguration](../../spring/spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) for how autoconfiguration selects factory implementations |
| Prototype | [Java core language](../../java/core_language/core_language.md) for copy constructors, records and `Object.clone()` |
| All five | [Pattern comparisons](../pattern_comparisons/pattern_comparisons.md) for side-by-side tables across GoF patterns |
