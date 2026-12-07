# Factory Method Pattern
## 1. Pattern Name & Category

**Name:** Factory Method (also called Virtual Constructor)
**Category:** Creational (GoF)
**GoF Classification:** Gang of Four — Creational Design Pattern
**Book Reference:** "Design Patterns: Elements of Reusable Object-Oriented Software" (Gamma et al., 1994)

---

## 2. Intent

Define an interface for creating an object, but let subclasses decide which class to instantiate. Factory Method lets a class defer instantiation to subclasses.

---

## Intuition

> **One-line analogy**: Factory Method is like a staffing agency — you tell the agency "I need a worker for this role," and they handle finding and sending the right person, without you managing the hiring process.

**Mental model**: When your code needs an object but doesn't (or shouldn't) know which concrete class to use, you delegate the creation decision to a factory method. The client asks for a "Creator" and calls `createProduct()` — the concrete Creator subclass decides what to create. This separates "what you do with an object" from "how you create the object."

**Why it matters**: Factory Method is foundational to extensibility. Adding a new product type means adding a new Creator subclass, not modifying existing code (Open/Closed Principle). Frameworks use this pattern extensively to let users extend behavior without modifying framework internals.

**Key insight**: The power isn't in the factory itself — it's in the inversion: the high-level code depends on abstractions, while concrete classes handle instantiation details. This is the basis for most plugin/extension architectures.

---

## 3. Problem Statement

### The Problem
You're writing a framework or base class that needs to create objects, but you don't know upfront which exact class to instantiate — that decision depends on the context provided by subclasses or the configuration of the running application.

### The Scenario
Imagine you're building a cross-platform notification system. The base `NotificationSender` class has a `send()` method that sends a message. But the concrete type of notification — `EmailNotification`, `SMSNotification`, `PushNotification` — depends on how the app is deployed or configured. You can't hard-code `new EmailNotification()` in the base class because:

1. It tightly couples the base class to a concrete implementation.
2. Changing to a different type requires modifying the base class (violates Open/Closed Principle).
3. A library author can't know which notification type a user will need.

You need a way to say: "I need A notification object — let whoever extends me decide what kind."

### What We Need
1. A stable interface or abstract class for the product (`Notification`).
2. A way for subclasses to specify the concrete product to create.
3. The base class should orchestrate the process of sending without knowing which concrete product it works with.

---

## 4. Solution

The Factory Method pattern introduces:
1. A **Product interface** (`Notification`) that all products implement.
2. A **Creator abstract class** (`NotificationSender`) with a `createNotification()` factory method — abstract or with a default.
3. **Concrete Creators** (`EmailSender`, `SMSSender`) that override the factory method to return specific products.
4. **Concrete Products** (`EmailNotification`, `SMSNotification`) that implement the Product interface.

The Creator calls its own factory method to get the product — it never uses `new ConcreteProduct()` directly.

---

## 5. UML Structure

```mermaid
classDiagram
    direction LR

    class Creator {
        <<abstract>>
        +factoryMethod() Product
        +someOperation()
    }
    class Product {
        <<interface>>
        +operation()
    }
    class ConcreteCreatorA {
        +factoryMethod() Product
    }
    class ConcreteCreatorB {
        +factoryMethod() Product
    }
    class ConcreteProductA {
        +operation()
    }
    class ConcreteProductB {
        +operation()
    }

    Creator <|-- ConcreteCreatorA
    Creator <|-- ConcreteCreatorB
    Product <|.. ConcreteProductA
    Product <|.. ConcreteProductB
    Creator ..> Product : depends on
    ConcreteCreatorA ..> ConcreteProductA : creates
    ConcreteCreatorB ..> ConcreteProductB : creates
```

**Relationships:**
- `Creator` depends on `Product` (via factory method return type).
- `ConcreteCreator` creates `ConcreteProduct` — the only place where `new` is called.
- Client talks to `Creator` and `Product` interfaces only — no coupling to concrete classes.

---

## 6. How It Works — Step by Step

1. **Client** obtains a `ConcreteCreator` (e.g., from config, DI, or by instantiating it directly).
2. **Client** calls `creator.someOperation()` — a method on the base Creator.
3. **`someOperation()`** internally calls `this.factoryMethod()` to get a product.
4. Because `factoryMethod()` is overridden in the ConcreteCreator, the correct ConcreteProduct is returned.
5. **`someOperation()`** uses the product via the `Product` interface — no knowledge of concrete type.
6. The ConcreteProduct does its work and returns the result up the chain.

**Runtime collaboration:**

```mermaid
sequenceDiagram
    participant Client
    participant CC as ConcreteCreator
    participant CP as ConcreteProduct

    Client->>CC: someOperation()
    CC->>CC: factoryMethod()
    CC->>CP: create ConcreteProduct
    CP-->>CC: product instance
    CC->>CP: operation()
    CP-->>CC: result
    CC-->>Client: result
```

Key insight: `someOperation()` is the template. `factoryMethod()` is the hook that subclasses fill in.

---

## 7. Key Components

| Component | Role |
|-----------|------|
| `Product` | Interface/abstract class that all products implement |
| `ConcreteProduct` | A specific product class (e.g., `EmailNotification`) |
| `Creator` | Abstract class with the factory method and optionally a default implementation |
| `ConcreteCreator` | Overrides the factory method to return a specific ConcreteProduct |

---

## 8. When to Use

- **Framework design:** A framework must create objects but can't know the exact class — let framework users subclass and override the factory method.
- **Pluggable implementations:** Different deployments need different concrete types (email vs. SMS vs. push notifications).
- **When construction logic varies:** Different products have different setup procedures, and centralizing construction in one if-else block becomes unwieldy.
- **When you want to follow Open/Closed Principle:** New product types should be addable without modifying existing code — just add a new ConcreteCreator/ConcreteProduct pair.
- **Testing:** Subclass the Creator in tests to override the factory method and return mock products.
- **Logging, parsers, UI components:** Any context where the exact type to produce varies by subclass or configuration.

---

## 9. When NOT to Use

- **When you have only one product type:** Using Factory Method adds complexity (extra class hierarchy) for no benefit.
- **When the variation is simple:** If you only need to choose between 2-3 implementations and that won't change, a simple `if-else` or static factory method is cleaner.
- **When you don't control the class hierarchy:** Factory Method requires subclassing the Creator, which may not be possible with final classes or third-party libraries.
- **Performance-critical instantiation:** The extra polymorphic dispatch is negligible in most cases, but relevant in extremely tight loops.

---

## 10. Pros

- **Open/Closed Principle:** Add new product types by adding new ConcreteCreator/ConcreteProduct pairs — without touching existing code.
- **Loose coupling:** Creator and client code depend only on the Product interface; never on concrete product classes.
- **Single Responsibility:** Object creation logic is isolated in concrete creators, separate from business logic in the base creator.
- **Flexibility:** Subclasses decide exactly what to create and how to configure it.
- **Testability:** Override the factory method in tests to inject mock/fake products without a DI container.
- **Framework extensibility:** Library provides the Creator; users provide ConcreteCreators to plug in their types.

---

## 11. Cons

- **Class proliferation:** Every new product type requires a new ConcreteProduct and a new ConcreteCreator — the class count grows.
- **Inheritance-based:** Forces you to subclass Creator, which ties you to the class hierarchy. Composition is often preferred over inheritance.
- **Indirection:** Creation logic is spread across multiple classes, making it harder to follow at a glance compared to direct instantiation.
- **Complexity for simple cases:** For trivial use cases, a static factory method in the product class achieves the same result with far less structure.
- **Rigid hierarchy:** Once the Creator hierarchy is established, restructuring it is refactoring work.

---

## 12. Tradeoffs

| You Gain | You Lose |
|----------|----------|
| Open/Closed extensibility | One extra class per product type |
| Decoupling from concrete classes | Inheritance coupling (must subclass Creator) |
| Isolated creation logic | Increased indirection and verbosity |
| Testability via override | Harder to trace "what gets created" at a glance |
| Framework extensibility | Complexity for simple single-product scenarios |

---

## 13. Common Pitfalls

1. **Confusing Factory Method with Simple Factory:** A Simple Factory (a static method with if-else) is NOT the Factory Method pattern. Factory Method uses inheritance and polymorphism — the factory method is overridden by subclasses.

2. **Overusing it:** Not every object creation needs a factory method. Use it when there is a genuine need for extensibility or when the base class must defer instantiation.

3. **Returning concrete types from the factory method:** The factory method should return the Product interface, not the concrete type. Returning a concrete type defeats the decoupling purpose.

4. **Putting too much logic in the factory method:** The factory method should just create and return the product. Complex configuration should be done elsewhere (e.g., a builder or the product's constructor).

5. **Mixing Factory Method with Abstract Factory:** Factory Method deals with ONE product family dimension (one type of object). Abstract Factory creates FAMILIES of related objects. They are different patterns.

---

## 14. Real-World Usage

### Production Scenario: JDBC DriverManager and High-Throughput Connection Pools

JDBC is the canonical Factory Method in the Java platform, though the factory method itself is
`java.sql.Driver.connect()`, not `DriverManager.getConnection()`. The caller provides a JDBC URL
string; `DriverManager` is a registry that finds the first registered driver whose `acceptsURL()`
accepts that URL, then delegates construction of the `Connection` to that driver's `connect()` —
the one method each driver overrides to decide the concrete product. `DriverManager.getConnection()`
is the dispatching entry point, not the polymorphic hook. At no point does the caller reference
`MySQLConnection`, `PgConnection`, or any concrete class.

HikariCP — the most widely used JDBC connection pool (default in Spring Boot) — uses this pattern
to create new physical connections when the pool is exhausted. The workload sized below (10,000
transactions per second against a pool of 10, with new-connection latency budgeted under 50ms) is
**illustrative**, not published benchmark data; the durable point is that the factory is called only
on pool growth, so its cost is amortized to near zero on the steady-state request path.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    App(["Application<br/>(10,000 TPS)"])
    Pool("HikariCP Pool<br/>(size: 10)")
    Exhausted{"pool exhausted?"}
    Reuse(["reuse pooled connection<br/>(no factory call)"])
    DM("DriverManager.getConnection<br/>(jdbcUrl, props) — registry/dispatch")
    Pick{"first driver where<br/>acceptsURL(url) is true"}
    MysqlDriver("com.mysql.cj.jdbc.Driver<br/>.connect(url, props) — factory method")
    PgDriver("org.postgresql.Driver<br/>.connect(url, props) — factory method")
    MysqlConn("MySQLConnection<br/>(concrete)")
    PgConn("PgConnection<br/>(concrete)")
    Iface(["returned as<br/>java.sql.Connection (interface)"])

    App --> Pool --> Exhausted
    Exhausted -->|no| Reuse
    Exhausted -->|yes| DM --> Pick
    Pick -->|mysql| MysqlDriver --> MysqlConn --> Iface
    Pick -->|postgres| PgDriver --> PgConn --> Iface

    class App,Iface io
    class Pool req
    class DM base
    class Reuse,MysqlConn,PgConn train
    class MysqlDriver,PgDriver frozen
    class Exhausted,Pick mathOp
```

*DriverManager.getConnection() hides driver selection behind one call, and the overridden `Driver.connect()` it lands on is the actual factory method; as the illustrative throughput numbers above show, HikariCP only invokes it when the pool of 10 connections is exhausted, so most requests take the green "reuse" path with no factory call at all.*

### Famous Codebase Usages

| Framework / Library | Class / Method | Pattern Role | Version |
|--------------------|---------------|-------------|---------|
| `java.sql.DriverManager` | `getConnection(url, props)` | Registry/dispatcher; delegates to the `Driver.connect()` factory method | Java 1.1+ |
| `java.util.Collection` | `iterator()` — declared in Collection, overridden in ArrayList, LinkedList, HashSet | Factory Method; returns concrete iterator | Java 2+ |
| `javax.xml.parsers.DocumentBuilderFactory` | `newDocumentBuilder()` — abstract; the JAXP implementation on the classpath (Xerces in the JDK) overrides it | GoF textbook Factory Method | Java 1.4+ |
| Spring Framework | `FactoryBean<T>.getObject()` — bean implements this to produce another bean via factory method | Factory Method for bean construction | Spring 6.x / 7.x |
| Hibernate ORM | `SessionFactory.openSession()` — returns `SessionImpl`; caller sees `Session` interface | Factory Method for session lifecycle | Hibernate 6.x / 7.x |
| `java.nio.charset.Charset` | `newDecoder()` / `newEncoder()` — each Charset subclass returns its own coder | Factory Method for codec creation | Java 1.4+ |
| Android SDK | `Fragment.onCreateView()` — framework calls; subclass returns the Fragment's view | Framework-level Factory Method | Android API 11+ |

### Production-Grade Code: JDBC Factory Method with HikariCP (Java 25 LTS, Spring Boot 4.x)

```java
// Java 25 LTS — demonstrating how the JDBC driver's connect() acts as a factory method.
// This is the actual pattern HikariCP uses internally when growing the pool.
// See: com.zaxxer.hikari.pool.PoolBase#newConnection in HikariCP 7.x source.

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Properties;

// AbstractConnectionCreator = Creator
// JDBC Driver implementations = ConcreteCreators
// java.sql.Connection = Product interface
// MySQLConnection / PgConnection = ConcreteProducts (never referenced by caller)

public abstract class AbstractConnectionCreator {
    // Template Method that calls the Factory Method
    public Connection createAndValidate() throws SQLException {
        Connection conn = createConnection(); // factory method call
        if (!conn.isValid(2)) {
            conn.close();
            throw new SQLException("Connection validation failed within 2s");
        }
        return conn;
    }

    // Factory Method — subclasses decide which concrete Connection to produce
    protected abstract Connection createConnection() throws SQLException;
}

// ConcreteCreator A — MySQL via DriverManager (delegates to mysql.cj.jdbc.Driver internally)
public class MysqlConnectionCreator extends AbstractConnectionCreator {
    private final String url;
    private final Properties props;

    public MysqlConnectionCreator(String host, int port, String db, String user, String pass) {
        this.url = String.format("jdbc:mysql://%s:%d/%s?sslMode=REQUIRED&connectionTimeZone=UTC", host, port, db);
        this.props = new Properties();
        this.props.setProperty("user", user);
        this.props.setProperty("password", pass);
        this.props.setProperty("connectTimeout", "5000");
        this.props.setProperty("socketTimeout", "30000");
    }

    @Override
    protected Connection createConnection() throws SQLException {
        // DriverManager dispatches to the matching Driver.connect(), the real factory method
        return DriverManager.getConnection(url, props);
    }
}

// ConcreteCreator B — PostgreSQL
public class PostgresConnectionCreator extends AbstractConnectionCreator {
    private final String url;
    private final Properties props;

    public PostgresConnectionCreator(String host, int port, String db, String user, String pass) {
        this.url = String.format("jdbc:postgresql://%s:%d/%s?ssl=true", host, port, db);
        this.props = new Properties();
        this.props.setProperty("user", user);
        this.props.setProperty("password", pass);
        this.props.setProperty("loginTimeout", "5");
        this.props.setProperty("socketTimeout", "30");
    }

    @Override
    protected Connection createConnection() throws SQLException {
        return DriverManager.getConnection(url, props);
    }
}
```

### Anti-Pattern 1: Using `new` Instead of Factory — Breaks Dependency Injection and Testability

```java
// BROKEN: the driver's concrete class named directly inside business logic.
// This was the dominant pattern in pre-Spring enterprise Java (2000-2005).
// Still seen in legacy codebases and junior code.
public class OrderService {
    public void processOrder(Order order) throws SQLException {
        // Direct instantiation: OrderService is now coupled to the MySQL driver forever.
        // You cannot test OrderService without a live MySQL instance.
        // Switching to PostgreSQL requires editing OrderService.
        HostInfo hostInfo = new HostInfo(null, "db-host", 3306, "app", "secret");
        Connection conn = com.mysql.cj.jdbc.ConnectionImpl.getInstance(hostInfo); // WRONG
        // ... use conn
    }
}
```

```java
// FIX: accept the factory method (or a DataSource) via constructor injection
// Now OrderService is testable with any Connection implementation.
public class OrderService {
    private final AbstractConnectionCreator connectionCreator;

    // Injection via constructor (preferred over field injection)
    public OrderService(AbstractConnectionCreator connectionCreator) {
        this.connectionCreator = connectionCreator;
    }

    public void processOrder(Order order) throws SQLException {
        try (Connection conn = connectionCreator.createAndValidate()) {
            // business logic — completely decoupled from MySQL/PostgreSQL
        }
    }
}

// In production:
OrderService svc = new OrderService(new MysqlConnectionCreator(host, port, db, user, pass));

// In unit tests:
OrderService testSvc = new OrderService(new FakeConnectionCreator()); // no database needed
```

### Anti-Pattern 2: Static if-else "Factory" — Violates Open/Closed Principle

```java
// BROKEN: static factory with if-else — adding a new database type requires editing this class.
// Every new database type forces a modification. This is O(n) maintenance pain.
public class BadConnectionFactory {
    public static Connection create(String dbType, String host, int port) throws SQLException {
        if ("mysql".equals(dbType)) {
            return DriverManager.getConnection("jdbc:mysql://" + host + ":" + port + "/app");
        } else if ("postgres".equals(dbType)) {
            return DriverManager.getConnection("jdbc:postgresql://" + host + ":" + port + "/app");
        } else if ("oracle".equals(dbType)) {
            return DriverManager.getConnection("jdbc:oracle:thin:@" + host + ":" + port + ":app");
        }
        // Adding SQLite requires editing this class — violates Open/Closed Principle
        throw new IllegalArgumentException("Unknown DB type: " + dbType);
    }
}
```

```java
// FIX: Factory Method via polymorphism — adding SQLite = adding one new class, not editing existing.
public class SqliteConnectionCreator extends AbstractConnectionCreator {
    private final String filePath;

    public SqliteConnectionCreator(String filePath) {
        this.filePath = filePath;
    }

    @Override
    protected Connection createConnection() throws SQLException {
        return DriverManager.getConnection("jdbc:sqlite:" + filePath);
    }
}
// Zero changes to AbstractConnectionCreator, MysqlConnectionCreator, or OrderService.
```

### Anti-Pattern 3: Factory Method Returns a Concrete Type

```java
// BROKEN: factory method leaks concrete type — callers now depend on MySQLConnection
public class BadMysqlCreator {
    public com.mysql.cj.jdbc.ConnectionImpl createConnection() throws SQLException { // WRONG return type
        return (com.mysql.cj.jdbc.ConnectionImpl) DriverManager.getConnection(url, props);
    }
    // Callers that import ConnectionImpl cannot switch to PostgreSQL without a rewrite.
}
```

```java
// FIX: always return the Product interface (java.sql.Connection)
public class CorrectMysqlCreator extends AbstractConnectionCreator {
    @Override
    protected Connection createConnection() throws SQLException { // returns interface
        return DriverManager.getConnection(url, props);
    }
}
```

### Performance Numbers

The latency figures here are **illustrative** orders of magnitude, not published benchmarks; the
JIT thresholds are the JVM's own documented defaults.

- HikariCP 7.x pool growth (one driver `connect()` per new physical connection): tens of
  milliseconds typically, more once a TLS handshake to a remote DB is included — acceptable
  because pool growth is rare.
- `Collection.iterator()` factory method dispatch: ~1–2 ns. Under the default tiered compilation
  C2 kicks in at `Tier4InvocationThreshold` = 5,000 invocations (`CompileThreshold` = 10,000
  applies only with `-XX:-TieredCompilation`), and C2 can then inline the virtual call outright
  *if the call site is monomorphic or bimorphic* — a site that sees many `Collection`
  implementations goes megamorphic and keeps the dispatch.
- `FactoryBean.getObject()` in Spring Boot 4.x: called once at startup per singleton-scoped
  FactoryBean; result is cached. Prototype-scoped FactoryBeans pay the factory method cost per
  `getBean()` call — typically well under a microsecond for simple construction.

### Migration Story: Moving from `new` to Factory Method for Testability

A common migration path in enterprise Java teams (2018-2023):

Phase 1 (legacy, common before 2010): `new ConcreteClass()` scattered throughout service classes.
Integration tests require a running database; unit tests do not exist or use in-memory H2 with
schema compatibility bugs.

Phase 2 (extract factory method): Identify all `new` calls that produce swappable objects.
Extract to a protected factory method in the same class. Subclass in tests to return fakes.
This is the minimal refactoring — no new classes required.

Phase 3 (introduce Creator hierarchy): If multiple strategies are genuinely needed in production
(MySQL in prod, SQLite for embedded analytics, H2 for testing), formalize AbstractConnectionCreator.
At this point, dependency injection (a Spring Boot `@Bean` method = factory method) is usually
the cleaner path.

Phase 4 (move to DI framework): Once the team has Spring Boot 4.x, `@Bean` methods on
`@Configuration` classes ARE factory methods: they are overridable in test slices via
`@TestConfiguration`, satisfying Open/Closed without any hand-rolled Creator hierarchy.

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Factory Method vs Abstract Factory vs Builder](../../pattern_comparisons/Factory_vs_AbstractFactory_vs_Builder.md).

| Pattern | How It Differs from Factory Method |
|---------|------------------------------------|
| **Abstract Factory** | Creates families of related objects; Factory Method creates one type of object. Abstract Factory often uses Factory Methods internally. |
| **Template Method** | Factory Method IS a specialization of Template Method — the factory method is the "hook" step. |
| **Simple Factory** | Not a GoF pattern. A static method with conditionals. No subclassing, no polymorphism — just a helper. |
| **Builder** | Constructs a complex object step-by-step; Factory Method creates it in one call. Builder focuses on the construction process, Factory Method on which type to create. |
| **Prototype** | Creates a new object by cloning an existing one; Factory Method creates fresh. |

---

## 16. Interview Questions with Answers

### Common Questions

**Q: Explain Factory Method and how it differs from Abstract Factory.**
**Short:** Factory Method creates one product type via inheritance; Abstract Factory creates families of related products via composition.

A: Factory Method creates one product type, uses inheritance (subclass overrides the method). Abstract Factory creates families of related products, uses composition (the factory object is passed in or referenced). State: "Factory Method is about one dimension; Abstract Factory is about multiple related dimensions."

**Q: Why not just use `new` or a static if-else?**
**Short:** new couples the caller to a concrete type, and a static if-else violates Open/Closed by forcing edits for every new type.

A: `new` couples the caller to the concrete type. A static if-else violates Open/Closed — adding a new type means editing the factory. Factory Method lets you add new creators without changing existing code.

**Q: Is `java.util.Iterator` an example of Factory Method?**
**Short:** Yes, Collection.iterator() is a Factory Method, with each implementation overriding it to return its own concrete Iterator.

A: Yes — `Collection.iterator()` is declared in the Collection interface, and each implementation (ArrayList, LinkedList, HashSet) overrides it to return its own concrete Iterator.

**Q: What's the relationship between Factory Method and Template Method?**
**Short:** Factory Method is Template Method specialized for object creation, with the factory method as the overridable hook.

A: Factory Method IS Template Method specialized for object creation. The factory method is the "primitive operation" (hook) that subclasses override; the creator's main business method is the "template" that calls it.

**Q: How does Factory Method differ from a simple static factory method (Effective Java Item 1)?**
**Short:** A static factory method is one method on the product class itself; GoF Factory Method uses a separate, overridable Creator hierarchy.

A: A static factory method (e.g., `Optional.of(value)`, `BigInteger.valueOf(long)`) is a single static method on the product class itself that returns an instance — it does not use inheritance or a Creator hierarchy, and it can return cached instances, subtypes, or `null`-safe wrappers without the caller knowing. The GoF Factory Method pattern, by contrast, is defined on a separate Creator class/hierarchy: a base Creator declares the factory method, and subclasses override it to vary the concrete product. In practice, give a concrete example: `Calendar.getInstance()` is a static factory method (one class, one method, picks a `GregorianCalendar` or `BuddhistCalendar` based on locale internally) — it has no Creator subclass hierarchy — whereas a `NotificationSender` base class with `EmailSender`/`SMSSender` subclasses overriding `createNotification()` is the textbook GoF pattern. Use static factory methods for the common case (Effective Java Item 1 — they're simpler, support caching, and avoid constructor overload explosion); reach for GoF Factory Method only when you need subclasses to control instantiation polymorphically.

**Q: How do `Calendar.getInstance()` and `NumberFormat.getInstance()` use this pattern?**
**Short:** Both are static factory methods that internally pick a locale-specific concrete subclass behind a stable abstract return type.

A: Both are static factory methods that internally select a concrete subclass based on the JVM's default locale — `Calendar.getInstance()` typically returns a `GregorianCalendar`, but returns a `BuddhistCalendar` for a Thai locale or a `JapaneseImperialCalendar` for the Japanese imperial calendar locale (`ja-JP-u-ca-japanese`, or `ja_JP_JP` in the legacy form), all while the caller's declared type remains `Calendar`. `NumberFormat.getInstance()` similarly returns a `DecimalFormat` configured with locale-specific grouping separators and decimal symbols. Note this is technically closer to the "static factory method" idiom (Item 1) than a strict GoF Factory Method, since there's no public Creator subclass the caller interacts with — but it demonstrates the same core value: the caller depends only on the abstract type (`Calendar`, `NumberFormat`) and the concrete subtype is an implementation detail that can change across JVM versions or locales without breaking client code.

**Q: How does Factory Method support the Open/Closed Principle in practice — walk through adding a new product type?**
**Short:** Adding a new product type means adding one new product and one new Creator subclass, with zero changes to existing classes.

A: To add a new notification channel (say, push notifications), you create one new `PushNotification` class implementing the `Notification` interface and one new `PushNotificationSender` subclass overriding `createNotification()` to return it — zero existing classes are modified. Contrast this with a switch/if-else "factory" function: `createSender(String type)` with a `switch(type)` block requires editing that single method's body every time a new type is added, which means re-testing and re-deploying the shared factory function for every new product, and risks merge conflicts when multiple teams add types concurrently. The Factory Method version is "closed for modification" — `NotificationSender` and all existing senders compile and behave identically — but "open for extension" via new subclasses. In an interview, explicitly name this as the dividing line between the GoF pattern and the "Simple Factory" anti-pattern.

**Q: What does a generic factory method with a bounded type parameter look like, and why use one?**
**Short:** A bounded generic factory method like create(Class<T> type) returns the exact requested Product subtype without an explicit cast.

A: A bounded generic factory method has the form `<T extends Product> T create(Class<T> type)`, constrained so the return type is statically known to be a `Product` subtype while still being the exact requested type — e.g., `<T extends Notification> T createNotification(Class<T> type)` lets a caller write `EmailNotification e = factory.createNotification(EmailNotification.class)` without an explicit cast. Internally this is usually implemented via `type.getDeclaredConstructor().newInstance()` (reflection) or a `Map<Class<?>, Supplier<? extends Notification>>` registry keyed by `Class` object, the latter being far more common in production because it avoids reflection's performance cost and checked-exception noise. The practical guidance: prefer the `Supplier`-registry approach (`registry.put(EmailNotification.class, EmailNotification::new)`) — it gives you compile-time-checked constructors, no reflection overhead, and the same type-safe call-site ergonomics.

**Q: How does Spring's `FactoryBean` interface relate to the Factory Method pattern?**
**Short:** FactoryBean is Spring's Factory Method: the container calls getObject() instead of a constructor to build the actual bean.

A: `FactoryBean<T>` is Spring's first-class embodiment of Factory Method — you implement `getObject()` to construct and return the actual bean, `getObjectType()` to declare its type, and Spring's container calls `getObject()` (the factory method) instead of invoking a constructor directly when that bean is requested. This is how Spring integrates third-party objects that require complex construction logic (e.g., `SqlSessionFactoryBean` for MyBatis, or `JndiObjectFactoryBean` for JNDI lookups) without those objects needing a no-arg constructor or Spring annotations. The more common modern equivalent is an `@Bean`-annotated method inside an `@Configuration` class — each `@Bean` method IS a factory method, called by the container instead of `new`, and overridable in tests via `@TestConfiguration` for the same "swap the creator, not the client" benefit that GoF Factory Method provides.

**Q: What's the 'static if-else factory' anti-pattern and how do you refactor it to true Factory Method?**
**Short:** The static if-else factory anti-pattern requires editing one shared method for every new type; extracting a Creator subclass per type fixes it.

A: The anti-pattern is a single static method (often misleadingly named `XxxFactory.create(String type)`) containing a long `if-else` or `switch` over a type discriminator string, each branch calling `new ConcreteProduct(...)` directly — it compiles and works, but every new product type requires editing this shared method, and the method accumulates import dependencies on every concrete product class it can create. The refactor: extract each branch into its own `ConcreteCreator` subclass with an overridden factory method returning just that one product, and have client code depend on an injected `Creator` reference rather than calling the static method. The before/after test is simple: in the anti-pattern, adding SQLite support means modifying and re-testing `BadConnectionFactory`; in true Factory Method, it means adding one new `SqliteConnectionCreator` class with zero changes to any existing file — that's the concrete, demonstrable difference an interviewer is listening for.

**Q: How does a factory discover implementations added by another module without editing the factory?**
**Short:** Through the service-provider mechanism, where implementations declare themselves and ServiceLoader finds them at runtime with no edit to the factory.
A: With Java's service-provider interface mechanism: implementations declare themselves in `META-INF/services` or with a `provides` clause in `module-info.java`, and `ServiceLoader.load(PaymentProvider.class)` discovers every one on the classpath at runtime, so the factory never names a concrete type. This is how JDBC works today — a driver jar registers itself when it is loaded, and `DriverManager.getConnection(url)` picks the driver whose `acceptsURL` matches, which is why adding a database means adding a dependency and not editing code. The costs are worth stating: discovery is a classpath concern, so a missing or shaded provider file produces an empty iterator rather than a clear error, ordering among providers is not guaranteed, and each provider needs a no-argument constructor. Validate at startup that the expected providers were found and fail loudly if not, because an empty `ServiceLoader` is otherwise silent.

**Q: When should you write a factory instead of just injecting the dependency?**
**Short:** Only when creation depends on data known at call time; if the choice is fixed at startup, inject the object and skip the factory entirely.
A: Only when something at call time decides what to create or how — a request field selects the implementation, a new instance must exist per invocation, or a constructor argument is only available then. If the implementation is decided by configuration at startup, injecting the object itself is simpler, and injecting a factory just to call `factory.create()` once per bean is an extra indirection that hides the dependency graph and makes the wiring untestable at compile time. The tell for a needless factory is a create method with no parameters whose result is always the same type. When you do need per-call creation with runtime data, prefer injecting a narrowly typed factory interface, which some DI frameworks can generate for you, over injecting the whole container or a static locator.

**Q: What should a factory do when it cannot create the requested object?**
**Short:** Throw a specific exception naming the unsupported input; returning null pushes a null check onto every caller and fails far from the cause.
A: Throw, with an exception that names the input it could not handle, because a factory returning `null` produces a `NullPointerException` at some later, unrelated line and forces every call site into a defensive check that most will forget. `Optional<T>` is defensible only when absence is an expected, routine outcome the caller must branch on, such as a lookup among optional plugins; for "this type code is not one we support", absence is a programming or configuration error and an exception carries the diagnostic. Distinguish the two failure kinds in the exception type: an unknown discriminator is an `IllegalArgumentException`, while a known type whose construction failed for an environmental reason deserves a checked or domain-specific exception the caller can act on. Whichever you choose, document it on the factory method, since callers cannot infer it from a signature returning `T`.

**Q: What can a factory method do that a constructor cannot?**
**Short:** It can return a cached instance, a subtype, or a different implementation per input, because it is not required to create a new object at all.
A: A constructor must return a brand-new instance of exactly its own class; a factory method is free to do otherwise, and the JDK relies on this heavily. `Integer.valueOf` returns a cached instance for values in the range the specification requires to be interned rather than allocating, `Boolean.valueOf` returns one of two constants, and `List.of` picks a different internal class depending on the number of elements. That instance control is what enables singletons, flyweights, and pooling, and the subtype freedom lets the return type stay an interface while the implementation changes release to release without touching callers. The tradeoff, and the reason not to make everything a factory, is that a class with no public constructor cannot be subclassed, and factories are harder to find than constructors, which is why the JDK sticks to conventional names such as `of`, `valueOf`, `getInstance`, and `newInstance`.

**Q: Should a factory method return the interface or the concrete type?**
**Short:** Return the most abstract type callers need; a caller that has to downcast the result means the factory published the wrong type.
A: Return the abstraction the caller programs against, because the whole point is that callers stop depending on concrete classes — if code does `((PdfDocument) factory.create(type)).setPdfVersion(...)`, the factory has failed and you have coupling plus an unchecked cast that will eventually throw. Java's covariant return types give you a middle path in the Creator hierarchy: the abstract creator declares `Document create()` while a concrete `PdfCreator` narrows it to `PdfDocument create()`, so code holding the concrete creator gets the specific type with no cast while code holding the abstract one stays decoupled. When callers genuinely need type-specific behaviour, prefer adding it to the interface, or use a generic factory `<T extends Document> T create(Class<T> type)` so the type is requested explicitly rather than recovered by a cast. A downcast at the call site is the signal to revisit the interface, not to add a cast helper.

---

### Key Phrases
- "Defers instantiation to subclasses"
- "Open/Closed Principle — open for extension, closed for modification"
- "Product interface, ConcreteProduct, Creator, ConcreteCreator"
- "Virtual constructor"

---

## Cross-Perspective: HLD Connections

**HLD View — Where Factory Method Appears in Distributed Systems**

- **Cloud SDK clients** — AWS SDK uses factories to create service clients (`S3Client.create()`, `DynamoDbClient.builder().build()`). The factory hides region resolution, credential chain loading, and HTTP client configuration from callers.
- **Database connection factories** — Connection pools use a factory to create new physical connections when the pool is exhausted. The factory encapsulates driver class loading, URL parsing, and SSL certificate setup.
- **Service mesh upstream handlers** — Envoy's filter chain uses factory methods to instantiate per-request filter instances, allowing per-request state while sharing filter configuration.
- **Load balancer endpoint objects** — When backends register with a load balancer, a factory creates backend endpoint objects with the correct health check type, circuit breaker config, and connection pool settings.

---

## 17. Best Practices

1. **Always return the Product interface** from the factory method — never a concrete type. This preserves the decoupling.

2. **Give the factory method a meaningful name** — `createTransport()`, `buildParser()`, `makeButton()` — not just `create()`.

3. **Provide a default implementation** in the Creator if there is a sensible default product, making it optional to override.

4. **Keep the factory method focused** — it should just create and return the product, not configure or use it. Let `someOperation()` do the orchestration.

5. **Consider a static factory method as a simpler alternative** for cases where you don't need the full subclass-override flexibility.

6. **Document what the factory method is expected to return** — especially the invariants the returned Product must satisfy.

7. **Avoid returning null** from a factory method. Prefer a Null Object pattern or throw a meaningful exception.

8. **Pair with an interface for the product** — even if you only have one concrete product today, using an interface leaves the door open for extensibility.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| JDK static factory methods | `List.of`, `Map.of`, `Optional.ofNullable`, `Stream.of`, `LocalDate.now`, `Instant.now`: a named creation point that can return a cached instance, a subtype, or a specialised implementation the caller never sees (Effective Java Item 1) | Almost every value type you write; `List.of` returning a size-specialised immutable class is the standard illustration |
| `java.util.concurrent.Executors` (`newFixedThreadPool`, `newVirtualThreadPerTaskExecutor` on Java 21+) | A factory whose return type is `ExecutorService` while the concrete class varies by method | Naming a current JDK factory that hides real implementation choice |
| `java.util.ServiceLoader.load(Class)` | Creation of implementations declared in `META-INF/services` or a module's `provides ... with` clause | Products shipped in separate JARs or modules |
| Spring `@Bean` methods | A factory method the container calls once per scope, with dependencies supplied as parameters | The normal way to construct anything non-trivial in Spring |
| Spring `FactoryBean<T>` and `ObjectProvider<T>` | Deferred and conditional creation — `ObjectProvider.getIfAvailable()` avoids a hard dependency | Beans whose creation depends on runtime state |
| `java.util.concurrent.ThreadFactory` | The factory itself as an injectable object, so naming, daemon status, and uncaught-exception handling are set in one place | Any custom thread pool — unnamed threads are a production debugging tax |
| SLF4J `LoggerFactory.getLogger(Class)` | Instance lookup that may return a cached logger per name | Every class; also a clean example of a factory that caches |
| `java.nio.charset.Charset.forName` | Lookup-by-name creation with a registry behind it | String-keyed product selection |

Naming carries real information, so use the JDK conventions: `of` / `from` for conversion, `valueOf` for a canonical mapping, `getInstance` when an existing instance may be returned, `newInstance` when a fresh one is guaranteed. The failure mode to watch is the factory that grows a `switch` over a string key — push the decision into a `Map<String, Supplier<Product>>` or `ServiceLoader` so adding a product stops meaning editing the factory.
