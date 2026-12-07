# Dependency Injection

## 1. Concept Overview

Dependency Injection (DI) is the mechanism by which the Spring container supplies a bean's dependencies, rather than the bean creating or fetching them itself. A bean declares what it needs (via constructor parameters, setter methods, or annotated fields), and the container resolves and provides the correct implementations at runtime.

DI is the practical manifestation of the Dependency Inversion Principle: depend on abstractions, not concretions. The container wires concrete implementations to abstract interfaces.

---

## 2. Intuition

Think of a restaurant chef who declares "I need a knife, a cutting board, and fresh vegetables." The kitchen manager (container) supplies these tools without the chef having to go to the storage room. The chef focuses on cooking (business logic), not on sourcing tools (object creation).

**One-line analogy:** DI is like a power outlet — your appliance declares it needs electricity (an interface), and the building wiring (container) delivers the correct voltage and current at the right outlet.

**Why it matters:** Without DI, unit testing requires creating all transitive dependencies manually. A `UserService` that creates its own `UserRepository` which creates its own `DataSource` becomes untestable in isolation. DI allows injecting mock `UserRepository` in tests without touching the production database.

**Key insight:** The three injection types differ in *when* the dependency is available. Constructor injection makes dependencies available immediately (inside the constructor). Setter and field injection both happen during `populateBean()` — after the constructor has returned but before `@PostConstruct` — so the dependency is null in the constructor and non-null everywhere after it.

---

## 3. Core Principles

1. **Depend on interfaces, not implementations:** Inject `UserRepository` (interface), not `JpaUserRepository` (implementation).
2. **Let the container own object creation:** Never `new` a dependency inside a Spring bean.
3. **Fail fast on missing dependencies:** Required injections (`@Autowired`) throw `NoSuchBeanDefinitionException` at startup, not at runtime.
4. **Prefer immutability:** Constructor-injected dependencies can be `final` fields; field-injected ones cannot.
5. **Make dependencies explicit:** Constructor injection documents required dependencies in the method signature; field injection hides them.

---

## 4. Types / Architectures / Strategies

### Three Injection Types

| Type | Mechanism | `final` fields? | Works in tests without Spring? | Circular dep? |
|------|-----------|----------------|-------------------------------|---------------|
| Constructor | Parameters to constructor | Yes | Yes (just call `new`) | Detected immediately |
| Setter | `@Autowired` on setter method | No | Possible (call setter) | Resolvable, but only with `spring.main.allow-circular-references=true` |
| Field | `@Autowired` on field | No | No (requires reflection) | Resolvable, but only with `spring.main.allow-circular-references=true` |

### Resolution Order

When multiple beans match an injection point, `DefaultListableBeanFactory` (Framework 6.2 and 7.0) resolves in this order:
1. **Qualifier filtering first.** `findAutowireCandidates()` narrows the candidate set to beans matching any `@Qualifier` (or custom qualifier annotation) on the injection point. Everything below runs only on what survives.
2. **`@Primary`**: `determinePrimaryCandidate()`; exactly one primary among the survivors wins. Two primaries throw `NoUniqueBeanDefinitionException`.
3. **`@Fallback`** (6.2+): with no primary, the same method makes a second pass; if exactly one survivor is NOT marked `@Fallback`, it wins.
4. **Name match**: the field/parameter name, then a qualifier-suggested name, against the bean names.
5. **`@Priority`**: `determineHighestPriorityCandidate()`; lowest numeric value wins.
6. **Unique default candidate**: if exactly one survivor is a default candidate (beans declared `@Bean(defaultCandidate = false)` are not, 6.2+), it wins.
7. `NoUniqueBeanDefinitionException` if still ambiguous.

This is why `@Qualifier` beats `@Primary`: the qualifier removes the primary bean from the candidate set before the primary check ever runs. It is also why a parameter named after a `@Fallback` bean does not select it: step 3 picks the single non-fallback bean before step 4 compares names.

### Injection Annotations Comparison

| Annotation | Source | Resolution Strategy | Notes |
|------------|--------|---------------------|-------|
| `@Autowired` | Spring | Type first, then name | `required=true` by default |
| `@Qualifier` | Spring | Name qualifier with `@Autowired` | Must pair with `@Autowired` |
| `@Resource` | JSR-250 | Name first, then type | Works standalone (no `@Autowired` needed) |
| `@Inject` | JSR-330 | Type first (like `@Autowired`) | No `required=false` support |
| `@Value` | Spring | Property/SpEL expression | Not for bean injection |

---

## 5. Architecture Diagrams

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Point(["Injection point:<br/>@Autowired PaymentService p"]) --> Find("Find all beans<br/>of the type")
    Find --> Qual{"@Qualifier on the<br/>injection point?"}
    Qual -->|"yes"| Filter("Keep only<br/>qualified beans")
    Qual -->|"no"| Count
    Filter --> Count{"How many<br/>candidates left?"}
    Count -->|"1"| Inject(["Inject"])
    Count -->|"0"| ReqCheck{"required=false?"}
    Count -->|"2+"| Primary{"Exactly one<br/>@Primary?"}
    ReqCheck -->|"yes"| OkNull(["OK, field stays null"])
    ReqCheck -->|"no"| ThrowNSBDE(["throw NoSuchBean-<br/>DefinitionException"])
    Primary -->|"yes"| Inject
    Primary -->|"none"| Fallback{"Exactly one bean<br/>without @Fallback?"}
    Fallback -->|"yes"| Inject
    Fallback -->|"no"| NameMatch{"Param name matches<br/>a bean name?"}
    NameMatch -->|"yes"| Inject
    NameMatch -->|"no"| Priority{"Single highest<br/>@Priority?"}
    Priority -->|"yes"| Inject
    Priority -->|"no"| ThrowNUBDE(["throw NoUniqueBean-<br/>DefinitionException"])

    class Point req
    class Find,Filter base
    class Qual,Count,ReqCheck,Primary,Fallback,NameMatch,Priority mathOp
    class Inject,OkNull io
    class ThrowNSBDE,ThrowNUBDE lossN
```

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Ctor["Constructor Injection (preferred)"]
        CtorSig["OrderService(PaymentService p,\nInventoryService i, NotificationService n)"]
        CtorSig --> CtorReq["all three must exist and be\nnon-null before OrderService is created"]
        CtorSig --> CtorFinal["fields are final; cannot change"]
        CtorSig --> CtorTest["testable: new OrderService(mockPayment,\nmockInventory, mockNotify)"]
    end

    subgraph FieldInj["Field Injection (avoid)"]
        FieldSig["OrderService with @Autowired fields"]
        FieldSig --> FieldHidden["dependencies set via reflection\npost-construction; hidden from signature"]
        FieldSig --> FieldTest["impossible to construct in a plain\nunit test without Spring or @InjectMocks"]
    end

    class CtorSig,CtorReq,CtorFinal,CtorTest train
    class FieldSig,FieldHidden,FieldTest lossN
```

---

## 6. How It Works — Detailed Mechanics

### Constructor Injection (Recommended)

```java
@Service
public class OrderService {
    private final PaymentService paymentService;
    private final InventoryService inventoryService;
    private final NotificationService notificationService;

    // Spring 4.3+: @Autowired optional when single constructor
    public OrderService(PaymentService paymentService,
                        InventoryService inventoryService,
                        NotificationService notificationService) {
        this.paymentService = paymentService;       // final field
        this.inventoryService = inventoryService;   // final field
        this.notificationService = notificationService;
    }
}

// Unit test: no Spring context needed
class OrderServiceTest {
    @Test
    void processOrder_chargesPayment() {
        PaymentService mockPayment = mock(PaymentService.class);
        InventoryService mockInventory = mock(InventoryService.class);
        NotificationService mockNotify = mock(NotificationService.class);

        OrderService service = new OrderService(mockPayment, mockInventory, mockNotify);
        service.processOrder(new Order("item-1"));

        verify(mockPayment).charge(any());
    }
}
```

### Field Injection (Anti-Pattern — Avoid)

```java
// BROKEN: cannot test without Spring; cannot make fields final; hidden dependencies
@Service
public class OrderService {
    @Autowired
    private PaymentService paymentService;    // hidden; appears in no constructor/method

    @Autowired
    private InventoryService inventoryService;

    // To test this: need Spring context or Mockito @InjectMocks (fragile)
}

// FIXED: constructor injection (see above)
```

### @Primary and @Qualifier

```java
// Two beans of the same type
@Component("mysqlPaymentService")
public class MySQLPaymentService implements PaymentService { }

@Component("stripePaymentService")
@Primary  // used when no @Qualifier is specified
public class StripePaymentService implements PaymentService { }

// Injection
@Service
public class OrderService {
    // Gets StripePaymentService (because @Primary)
    @Autowired
    private PaymentService defaultPayment;

    // Gets MySQLPaymentService explicitly
    @Autowired
    @Qualifier("mysqlPaymentService")
    private PaymentService legacyPayment;
}
```

### @Fallback (Framework 6.2+)

`@Fallback` is the inverse of `@Primary`: it marks a bean as the one to use only when no other
candidate of the type exists. The main use is a library or shared configuration that ships a
default implementation and lets the application override it by defining its own bean, with no
`@ConditionalOnMissingBean` and no edits to the library.

```java
// Shared platform library
@Configuration
public class NotifierDefaults {
    @Bean
    @Fallback   // used only when the application defines no other Notifier
    Notifier logNotifier() { return msg -> log.info("notify: {}", msg); }
}

// Application
@Bean
Notifier slackNotifier(SlackClient client) { return client::post; }

@Service
public class AlertService {
    // Two candidates: logNotifier (@Fallback) and slackNotifier.
    // No @Primary -> second pass picks the single non-fallback bean -> slackNotifier.
    AlertService(Notifier logNotifier) { ... }   // parameter name does NOT select the fallback
}
```

| | `@Primary` | `@Fallback` |
|---|---|---|
| Declared on | The bean that should win | The bean that should lose |
| Resolution step | First pass of `determinePrimaryCandidate()` | Second pass, only when no primary exists |
| Two of them among candidates | `NoUniqueBeanDefinitionException` | Fine, as long as exactly one non-fallback bean exists |
| Still injected into `List<T>` / `ObjectProvider.stream()` | Yes | Yes |
| Typical owner | Application overriding a library | Library offering a default |

Compared with `@ConditionalOnMissingBean`: the condition removes the default bean definition at
startup, so it does not exist at all, and it depends on auto-configuration ordering. `@Fallback`
keeps both beans registered and decides at each single-bean injection point, so the default is
still available to collection injection and works in plain Spring without Boot.

### @Resource (Name-First Resolution)

```java
// @Resource resolves by name first, type second (opposite of @Autowired)
@Service
public class OrderService {
    // Looks for bean named "stripePaymentService" first, then type PaymentService
    @Resource(name = "stripePaymentService")
    private PaymentService primaryGateway;

    // When name not specified: uses the FIELD NAME as the bean name
    @Resource
    private PaymentService paymentService;  // looks for bean "paymentService"
}
```

### Injecting Collections of Beans

```java
// Inject ALL implementations of an interface
@Service
public class NotificationService {
    private final List<NotificationChannel> channels;      // ordered by @Order
    private final Map<String, NotificationChannel> byName;  // bean name -> bean instance

    // One constructor only — a Spring bean with two candidate constructors and no
    // @Autowired on either fails with "No default constructor found".
    public NotificationService(List<NotificationChannel> channels,
                               Map<String, NotificationChannel> byName) {
        this.channels = channels;  // [EmailChannel, SmsChannel, PushChannel]
        this.byName = byName;      // {"emailChannel" -> EmailChannel, "smsChannel" -> SmsChannel}
    }
}

// Order the list with @Order
@Component
@Order(1)  // lower value = earlier in list
public class EmailChannel implements NotificationChannel { }

@Component
@Order(2)
public class SmsChannel implements NotificationChannel { }
```

### ObjectProvider — Lazy and Optional Injection

```java
@Service
public class ReportService {
    private final ObjectProvider<CacheService> cacheProvider;
    private final ObjectProvider<ReportSender> senderProvider;  // ReportSender is a prototype

    public ReportService(ObjectProvider<CacheService> cacheProvider,
                         ObjectProvider<ReportSender> senderProvider) {
        this.cacheProvider = cacheProvider;
        this.senderProvider = senderProvider;
    }

    public Report generateReport(String type) {
        // Optional: get cache only if available
        CacheService cache = cacheProvider.getIfAvailable();
        if (cache != null) {
            return cache.getReport(type);
        }
        return buildReport(type);  // expensive operation
    }

    // For prototype beans: get new instance each call
    public void sendReport(Report report) {
        ReportSender sender = senderProvider.getObject();  // new instance each call
        sender.send(report);
    }
}
```

### @Value Injection

```java
@Component
public class AppConfig {
    // Property placeholder
    @Value("${app.max-connections:10}")  // default = 10
    private int maxConnections;

    // SpEL expression
    @Value("#{systemProperties['user.home']}")
    private String userHome;

    // Environment variable
    @Value("${DB_PASSWORD}")
    private String dbPassword;

    // SpEL with bean reference
    @Value("#{configService.getTimeout()}")
    private Duration timeout;

    // List from comma-separated property
    @Value("${allowed.hosts}")  // allowed.hosts=host1,host2,host3
    private List<String> allowedHosts;
}
```

### Circular References and the Three-Level Singleton Cache

`DefaultSingletonBeanRegistry` holds three maps. Together they let a field or setter cycle resolve:

| Map | Holds | Filled when |
|-----|-------|-------------|
| `singletonObjects` | Fully initialized singletons | After init callbacks and every `BeanPostProcessor` ran |
| `earlySingletonObjects` | Early references that another bean already received | The first time a bean in creation is requested |
| `singletonFactories` | An `ObjectFactory` per bean in creation: `() -> getEarlyBeanReference(name, mbd, bean)` | Right after the constructor returns, before field injection |

For a cycle where `A` has an `@Autowired B` field and `B` has an `@Autowired A` field:

1. The container calls `A`'s constructor and puts a factory for `A` in `singletonFactories`.
2. It injects `A`'s fields, so it creates `B`.
3. `B` needs `A`. `getSingleton("a")` misses `singletonObjects`, misses `earlySingletonObjects`, finds the factory, calls it, and moves the result to `earlySingletonObjects`.
4. `B` finishes with a reference to the early `A`, then `A` finishes with the complete `B`.

The third level exists because of proxies. The factory calls `getEarlyBeanReference()` on each `SmartInstantiationAwareBeanPostProcessor`. `AbstractAutoProxyCreator` uses that hook to create the `@Transactional` proxy early, so `B` receives the proxy and not the raw `A`, and it records the bean so it does not proxy it twice after init. A factory, and not a stored object, means the container makes that early proxy only when a cycle asks for it. Most beans never need one.

The cache cannot help in two cases:

- **Constructor cycles.** No instance exists until a constructor returns, so there is nothing to put in the cache. The result is `BeanCurrentlyInCreationException`.
- **A post-processor that wraps the bean after init without the early hook.** `@Async` is the usual case: `AsyncAnnotationBeanPostProcessor` wraps `A` after `B` already holds the raw `A`. Startup fails with "Bean with name 'a' has been injected into other beans [b] in its raw version as part of a circular reference, but has eventually been wrapped".

Since Spring Boot 2.6, `spring.main.allow-circular-references` defaults to `false`, so a field or setter cycle also fails at startup unless you set it to `true`. The cache still exists in the Framework. Boot turns it off for cycles because a cycle is almost always a design fault: extract the shared logic into a third bean, publish an event, or inject `@Lazy`/`ObjectProvider` on one side.

---

## 7. Real-World Examples

**Payment service routing:** An `OrderService` injects a `Map<String, PaymentGateway>` where each key is the gateway name. At runtime, orders route to Stripe, PayPal, or Braintree by looking up the gateway name in the map — all wired by Spring with zero conditional logic in `OrderService`.

**Feature flags with @Conditional:** Two `FeatureToggleService` beans: a `DatabaseFeatureToggle` (reads from DB) and a `HardcodedFeatureToggle` (reads from properties). The `@ConditionalOnProperty(name="features.store", havingValue="database")` controls which is active. Switching feature backends requires only a property change.

**Multi-notification channels:** A `List<NotificationChannel>` injection collects all active channels (Email, SMS, Push) registered in the context. Adding a new channel requires only creating a new `@Component` — no changes to `NotificationService`. This is the Open/Closed Principle in action.

---

## 8. Tradeoffs

| Injection Type | Testability | Immutability | Verbosity | Circular Dep Detection | IDE Support |
|----------------|-------------|--------------|-----------|------------------------|-------------|
| Constructor | Excellent | Yes (final) | More verbose for many deps | Immediate | Full |
| Setter | Good | No | Medium | Deferred | Full |
| Field | Poor | No | Least verbose | Deferred | Full (but warns) |

---

## 9. When to Use / When NOT to Use

**Use constructor injection for:**
- All required dependencies (the vast majority)
- Any bean you want to unit-test without Spring
- Libraries and shared components

**Use setter injection for:**
- Truly optional dependencies (though `ObjectProvider` is better)
- Circular dependencies that cannot be redesigned (last resort)

**Use @Qualifier when:**
- Multiple beans of the same type exist and different injection points need different ones

**Do NOT use field injection because:**
- Cannot declare fields `final` → bean is mutable
- Hidden dependencies (no constructor/method signature reveals them)
- Cannot instantiate bean in tests without reflection or Spring context
- IntelliJ and SonarQube both warn about it

---

## 10. Common Pitfalls

### Pitfall 1: NoUniqueBeanDefinitionException — Multiple Matching Beans

```java
// BROKEN: two beans of type DataSource, Spring doesn't know which to inject
@Bean
public DataSource primaryDataSource() { return new HikariDataSource(primaryConfig); }

@Bean
public DataSource auditDataSource() { return new HikariDataSource(auditConfig); }

@Service
public class UserService {
    @Autowired
    private DataSource dataSource;  // NoUniqueBeanDefinitionException!
}

// FIX: Mark one as @Primary or use @Qualifier
@Bean
@Primary
public DataSource primaryDataSource() { ... }

// OR explicit qualifier at injection point
@Service
public class UserService {
    @Autowired
    @Qualifier("primaryDataSource")
    private DataSource dataSource;
}
```

### Pitfall 2: @Autowired on Static Field (Silently Does Nothing)

```java
// BROKEN: Spring does not inject static fields
@Component
public class ConfigHolder {
    @Autowired
    private static AppProperties props;  // props remains null!

    public static String getTimeout() {
        return props.getTimeout();  // NullPointerException
    }
}

// FIX: use instance field or @PostConstruct to initialize static from instance
@Component
public class ConfigHolder {
    private static AppProperties staticProps;

    @Autowired
    private AppProperties props;

    @PostConstruct
    public void init() {
        ConfigHolder.staticProps = this.props;
    }

    public static String getTimeout() {
        return staticProps.getTimeout();  // safe after init
    }
}
```

### Pitfall 3: @Autowired in @Configuration Lite Mode (No Proxy)

```java
// BROKEN: @Component (lite mode) @Bean methods are NOT proxied
// calling another @Bean method returns a NEW instance, not the singleton
@Component  // <- lite mode, not @Configuration
public class AppConfig {
    @Bean
    public DataSource dataSource() { return new HikariDataSource(); }

    @Bean
    public TransactionManager txManager() {
        return new DataSourceTransactionManager(dataSource());  // NEW DataSource created!
        // dataSource() is called as a regular method, not through the proxy
    }
}

// FIX: use @Configuration (full mode — CGLIB-proxied, inter-@Bean calls return singletons)
@Configuration  // <- full mode, CGLIB proxy ensures singleton semantics
public class AppConfig {
    @Bean
    public DataSource dataSource() { return new HikariDataSource(); }

    @Bean
    public TransactionManager txManager() {
        return new DataSourceTransactionManager(dataSource());  // returns same singleton
    }
}
```

### Pitfall 4: Injecting Value Annotation with Wrong Default

```java
// BROKEN: missing property causes startup failure with cryptic message
@Value("${max.retries}")  // property not defined anywhere
private int maxRetries;
// PlaceholderResolutionException (an IllegalArgumentException, Framework 6.2+):
//   Could not resolve placeholder 'max.retries'

// FIX: provide a default value
@Value("${max.retries:3}")  // defaults to 3 if not configured
private int maxRetries;

// ALSO BROKEN: type mismatch
@Value("${timeout.seconds}")  // property = "five"
private int timeoutSeconds;
// ConversionFailedException: "five" cannot be converted to int

// FIX: use proper property value ("5" not "five")
```

---

## 11. Technologies & Tools

| Component | Role |
|-----------|------|
| `AutowiredAnnotationBeanPostProcessor` | Processes `@Autowired`, `@Value`, `@Inject` |
| `CommonAnnotationBeanPostProcessor` | Processes `@Resource` (JSR-250) |
| `ObjectProvider<T>` | Lazy, optional, multi-bean injection |
| `@Primary` | Mark default bean when multiple candidates exist |
| `@Qualifier` | Disambiguate bean selection by name |
| `@Fallback` | Mark a default bean that loses to any other candidate (Framework 6.2+) |
| `@Resource` | JSR-250 name-first injection |
| `@Inject` | JSR-330 type-first injection (no `required=false`) |
| `@Value` | Property/SpEL injection |
| `ConfigurableBeanFactory` | Programmatic bean retrieval (avoid in app code) |

---

## 12. Interview Questions with Answers

**Q: What are the three types of dependency injection in Spring and which is preferred?**
**Short:** Constructor injection is preferred because it makes dependencies explicit, allows final fields, and fails fast at startup.

Constructor injection (via constructor parameters), setter injection (via `@Autowired` setter methods), and field injection (via `@Autowired` on instance fields). Constructor injection is strongly preferred because it makes dependencies explicit (visible in method signature), allows `final` fields (immutability), enables testing without Spring (just call `new`), and provides fail-fast behavior when a required dependency is missing. Field injection is an anti-pattern despite its convenience.

**Q: How does Spring resolve ambiguity when multiple beans of the same type exist?**
**Short:** @Qualifier filters candidates first; among survivors Spring tries @Primary, then a sole non-@Fallback bean, then name match, then @Priority.

A `@Qualifier` on the injection point is applied first, as a filter on the candidate set, and only the survivors go through the rest of the resolution. Within that filtered set Spring checks `@Primary`, then (Framework 6.2+) picks the single candidate not marked `@Fallback` if exactly one exists, then matches the field/parameter name (and any qualifier-suggested name) against bean names, then falls back to `@Priority` (lowest numeric value wins). If nothing selects a single candidate, `NoUniqueBeanDefinitionException` is thrown at startup. This filter-then-select ordering is exactly why `@Qualifier` beats `@Primary`: the qualifier has already removed the primary bean from consideration before `determinePrimaryCandidate()` runs. Best practice: use `@Primary` for the default implementation, `@Qualifier` for explicit overrides.

**Q: What is the difference between @Autowired, @Resource, and @Inject?**
**Short:** @Autowired resolves by type first; @Resource resolves by name first; @Inject is the most portable JSR-330 standard.

`@Autowired` (Spring) resolves by type first, then by name if ambiguous; supports `required=false`. `@Resource` (JSR-250) resolves by name first, then by type; no `required` attribute. `@Inject` (JSR-330) resolves by type like `@Autowired` but without `required=false` support. For maximum portability, use `@Inject` (JSR-330). For Spring-specific features like `required=false`, use `@Autowired`. For name-based lookup, use `@Resource`.

**Q: Why is field injection considered an anti-pattern?**
**Short:** Field injection hides dependencies, prevents final fields, and makes unit testing without a Spring context fragile.

Four reasons: (1) fields cannot be `final` — the bean is mutable; (2) dependencies are hidden — no constructor/method reveals them; (3) unit testing requires Spring context or Mockito `@InjectMocks` (fragile, breaks with multiple same-type dependencies); (4) violates the explicit dependency principle. IntelliJ IDEA, SonarQube, and the Spring team all recommend constructor injection. The only acceptable use of field injection is in `@SpringBootTest` integration tests where the test class itself is not a Spring bean.

**Q: What happens when @Autowired cannot find a required bean?**
**Short:** A required @Autowired dependency that cannot be found throws NoSuchBeanDefinitionException and fails the context refresh.

With `required=true` (default), Spring throws `NoSuchBeanDefinitionException` at startup during `finishBeanFactoryInitialization`, immediately failing the context refresh. With `required=false` or `@Autowired(required=false)`, the field is left `null` and the application starts. `ObjectProvider<T>` is the preferred alternative to `required=false` because it is explicit about optionality and provides null-safe methods like `getIfAvailable()`.

**Q: How do you inject all beans of a given type into one injection point?**
**Short:** Declaring an injection point as List<T> collects every matching bean in the context, ordered by @Order.

Declare the injection point as `List<T>` to get all matching beans in `@Order` order, or as `Map<String, T>` to get a map of bean name to bean instance. Spring automatically collects all beans of type `T` from the context and injects them. This is extremely useful for plugin patterns (strategy pattern), notification channels, validators, or processing pipelines where adding a new bean automatically plugs it in.

**Q: What happens when a bean class has several constructors and none carries `@Autowired`?**
**Short:** Spring uses the no-arg constructor if one exists and otherwise fails; only a class with exactly one constructor gets implicit injection.

Spring falls back to the no-argument constructor, and if there is no no-arg constructor the context fails to start with a `BeanInstantiationException`. The rule people half-remember is that `@Autowired` is optional on a constructor — true, but only when the class has **exactly one** constructor, which is why single-constructor injection looks like magic and works without annotations. Add a second constructor for a test fixture or a legacy call site and that implicit resolution disappears: Spring will not guess between them, so it takes the no-arg one and leaves every dependency null, or refuses to instantiate the bean at all. The failure is loud when there is no no-arg constructor and quiet when there is, which is the dangerous case — you get a fully constructed bean with null collaborators and an NPE on first request. If you genuinely need several constructors, annotate exactly one with `@Autowired`; you cannot annotate two, since Spring rejects more than one required autowired constructor. This is also the reason Lombok's `@AllArgsConstructor` plus a hand-written convenience constructor is a recurring incident: the class silently crosses from one constructor to two.

**Q: What does `@Fallback` do, and why does a parameter named after a fallback bean still not receive it?**
**Short:** @Fallback (Framework 6.2) marks a bean to use only when no other candidate exists; the non-fallback check runs before name matching, so the name is ignored.

`@Fallback` is the opposite of `@Primary`. When several beans match and none is `@Primary`, `determinePrimaryCandidate()` makes a second pass and returns the single candidate that is not `@Fallback`. That step runs before the field or parameter name is compared with bean names, and the early name-match shortcut in `doResolveDependency()` also skips fallback beans, so `AlertService(Notifier logNotifier)` receives the application's `slackNotifier` even though a bean named `logNotifier` exists. Only `@Qualifier("logNotifier")` selects it, because qualifier filtering removes the other candidate first. Fallback beans still appear in `List<Notifier>` and `ObjectProvider.stream()`. The intended use is a shared library that ships a default bean the application can replace by declaring its own, without `@ConditionalOnMissingBean`, which deletes the default definition entirely and depends on auto-configuration ordering.

**Q: What is the difference between @Primary and @Qualifier?**
**Short:** @Primary sets a global default candidate on the bean itself; @Qualifier overrides it locally at one injection point.

`@Primary` is declared on the bean class/method and makes that bean the default whenever type resolution is ambiguous — it is a global preference. `@Qualifier` is declared at the injection point and overrides the default for that specific injection — it is a local override. Use `@Primary` for "this is the main implementation"; use `@Qualifier` to explicitly select a specific non-primary bean at a specific injection point. Both can coexist: `@Primary` wins when no `@Qualifier` is specified.

**Q: How does @Value injection work and what are its limitations?**
**Short:** @Value resolves ${...} placeholders and #{...} SpEL but cannot inject complex bean graphs or reload at runtime.

`@Value` is processed by `AutowiredAnnotationBeanPostProcessor`: `${...}` placeholders go through the embedded value resolvers that `PropertySourcesPlaceholderConfigurer` registers, and `#{...}` SpEL expressions go through the bean factory's `StandardBeanExpressionResolver`. Limitations: (1) cannot inject complex bean graphs (only primitives, Strings, and simple collections); (2) if a property is missing without a default, context fails to start; (3) type conversion happens automatically but fails with cryptic errors for malformed values; (4) `@Value` does not support reloading at runtime (use `@ConfigurationProperties` with `@RefreshScope` for that).

**Q: Can you inject a Spring bean into a non-Spring-managed object?**
**Short:** Injecting Spring beans into a non-Spring object requires @Configurable weaving or having a Spring factory create the object.

Not directly via `@Autowired`. Options: (1) use `@Configurable` with AspectJ load-time weaving (complex setup); (2) call `SpringBeanAutowiringSupport.processInjectionBasedOnCurrentContext(this)` in the object's constructor (legacy); (3) redesign so the non-Spring object is created by a Spring-managed factory; (4) use `ApplicationContext.getBean()` (service locator, anti-pattern). The cleanest solution is usually option 3 — make the factory a Spring bean and have it create the instances.

**Q: What is the effect of @Autowired on a constructor with multiple parameters?**
**Short:** With multiple constructors, @Autowired must be placed explicitly on the one Spring should use to resolve dependencies.

Since Spring 4.3, `@Autowired` is implicit on a class with a single constructor. With multiple constructors, `@Autowired` must be placed explicitly on the preferred constructor. If no constructor is annotated and there is no no-arg form, Spring falls back to the default constructor and fails with `BeanInstantiationException: No default constructor found`, wrapping a `NoSuchMethodException: <init>()`. Each constructor parameter is resolved as a separate injection point. This is why constructor injection is explicit about all required dependencies — missing one fails with a clear error at context startup.

**Q: How does Spring handle circular dependencies with constructor injection?**
**Short:** Constructor-injection circular dependencies throw BeanCurrentlyInCreationException immediately, with no automatic resolution.

It throws `BeanCurrentlyInCreationException` immediately at startup. Spring tracks in-progress beans in `singletonsCurrentlyInCreation`. When bean A's constructor requires B, and B's constructor requires A, Spring detects the cycle and fails. Spring cannot resolve a constructor cycle on its own, because neither object can exist before the other. Common fixes: extract a third bean with shared logic, use events, put `@Lazy` on one constructor parameter so Spring injects a proxy, or change one injection to setter/field injection (which Spring can resolve via early references, though this is still a design smell). In Spring Boot 2.6 and later the setter/field route also needs `spring.main.allow-circular-references=true`, because Boot rejects every cycle by default.

**Q: What are the three singleton caches, and why does Spring need the third one to resolve a field-injection cycle?**
**Short:** singletonObjects holds finished beans, earlySingletonObjects holds handed-out early references, and singletonFactories defers the early proxy decision until a cycle needs it.

`DefaultSingletonBeanRegistry` keeps `singletonObjects` (fully initialized beans), `earlySingletonObjects` (early references already given to another bean), and `singletonFactories` (an `ObjectFactory` per bean in creation, registered right after its constructor returns). When `B` asks for `A` while `A` is still in field injection, `getSingleton()` misses the first two maps, calls `A`'s factory, and moves the result into `earlySingletonObjects`. The factory calls `getEarlyBeanReference()`, which lets `AbstractAutoProxyCreator` return the `@Transactional` proxy instead of the raw object, so `B` holds the same object the container will publish. Storing a factory and not an object means the container builds that early proxy only when a cycle needs it. Two gotchas: a constructor cycle never resolves, because no instance exists yet, and a post-processor that wraps after init without the early hook (`@Async`) fails with "injected into other beans in its raw version". Since Spring Boot 2.6 every cycle fails at startup unless `spring.main.allow-circular-references=true`, so treat the caches as a fallback for legacy code, not a design tool.

**Q: What is the difference between @Autowired on a field vs @Autowired on a constructor when a dependency is null?**
**Short:** Constructor injection fails fast on a missing dependency, while field injection can silently leave the field null.

With field injection, if the bean is not available and `required=false`, the field stays `null` — your code must null-check everywhere. With constructor injection, a plain parameter is either resolved or startup fails; optionality must be declared in the parameter type (`Optional<T>`, `ObjectProvider<T>`, or a `@Nullable` annotation). This makes constructor injection safer: a missing required dependency causes an informative startup failure rather than a silent `null` that causes a `NullPointerException` during a production request at 2am.

**Q: What is `ObjectProvider<T>` and when should you use it over `@Autowired(required=false)`?**
**Short:** Use ObjectProvider for optional, lazy, or multi-bean access, because getIfAvailable and ifAvailable make absence explicit instead of leaving a null field.

`ObjectProvider<T>` (Spring 4.3) is an injection point that provides lazy, on-demand access to a bean with safe handling of optional and multiple-bean scenarios. Unlike `@Autowired(required=false)` which silently injects null when the bean is absent, `ObjectProvider` exposes `getIfAvailable()`, `getIfUnique()`, and `stream()`. Use cases: (1) **Optional dependency** — `provider.getIfAvailable()` returns null cleanly without `NullPointerException` surprises. (2) **Deferred resolution** — `provider.getObject()` resolves the bean lazily on first call, avoiding circular dependency issues, and throws if no matching bean exists. For a prototype bean, each `getObject()` call returns a new instance. (3) **Multiple candidates** — `provider.orderedStream()` iterates all matching beans in `@Order` order; plain `stream()` gives no ordering guarantee (in practice, registration order). `ObjectProvider` is preferred over `@Autowired(required=false)` and `Optional<T>` because it works for both single and multiple beans and resolves the bean at the call, not at injection time.

**Q: What is `@Lazy` and how does it interact with circular dependencies?**
**Short:** @Lazy injected as a proxy can break a constructor circular dependency by deferring the real bean until first access.

`@Lazy` on a bean definition (class or `@Bean` method) skips eager creation at startup, so the bean is created the first time something requests it; no proxy is involved, and an eager bean that injects it still triggers creation at startup. On an injection point (`@Autowired @Lazy`), Spring injects a lazy-resolution proxy instead of the real bean (a JDK proxy for an interface type, CGLIB for a class), and the target is resolved on the first method call. `spring.main.lazy-initialization=true` makes every bean lazy. That cuts startup time, which helps fast test runs, but a Kubernetes readiness probe can then pass on a context that fails at its first request. To find the slow beans without lazy init, use the `/actuator/startup` endpoint (Boot 2.4+, with a `BufferingApplicationStartup`). This can break circular dependency cycles: if A requires B (constructor) and B requires A (constructor), add `@Lazy` to one constructor parameter. Spring injects a proxy for A into B's constructor — B is fully created, then A's constructor completes using the real B, then the proxy for A in B's dependency resolves to the real A on first call. Caution: `@Lazy` on a class means it is not initialized during application startup, so startup-time validation (e.g., configuration binding errors) won't be caught until the first access. Use `@Lazy` only for genuinely expensive optional beans and circular dependency resolution of last resort.

---

## 13. Best Practices

1. **Use constructor injection for all required dependencies** — it is the Spring team's recommendation and makes code testable without the container.
2. **Declare injected fields `final`** with constructor injection — enforces immutability.
3. **Use `@Primary` on default implementations** and `@Qualifier` only where a non-default is needed.
4. **Prefer `ObjectProvider<T>` over `@Autowired(required=false)`** — more explicit and null-safe.
5. **Use `@Value` with default values** — `${property.key:defaultValue}` prevents startup failures for optional configuration.
6. **Use `@ConfigurationProperties` instead of `@Value` for complex config** — better binding, validation, and IDE support.
7. **Avoid injecting `ApplicationContext`** — it is the Service Locator anti-pattern.
8. **Avoid field injection in production code** — restrict it to test classes where `@MockitoBean` or `@Autowired` on test fields is acceptable.
9. **Use `Map<String, T>` injection for plugin patterns** — extensible without modifying the injection point.
10. **Limit the number of constructor parameters to ~4** — if you need more, it is a signal that the class has too many responsibilities.

---

## 14. Case Study

### Scenario: Multi-Strategy Notification Service

A SaaS platform (Spring Boot 4.1 / Java 25) sends transactional notifications across Email, SMS, and Push. Requirements:

- Fan-out to all enabled channels for some events, single channel for others
- Email is the default channel when no preference is specified
- A user can opt into a specific channel by name
- An expensive, optional `TemplatePreviewService` is only present in some deployments and must not be a hard dependency
- ~8,000 notifications/sec at peak; channel set must be extensible without editing the dispatcher

DI features — collection injection, `@Primary`, `@Qualifier`, and `ObjectProvider` — make this clean and testable.

### Architecture Overview

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Event(["event"]) -->|"dispatch"| Svc["NotificationService\nList of NotificationChannel: fan-out\n@Primary EmailChannel: default\n@Qualifier(sms): opt-in\nObjectProvider of TemplatePreview: optional"]

    Svc --> Email["EmailChannel\n(@Primary)"]
    Svc --> Sms["SmsChannel\n(@Qualifier sms)"]
    Svc --> Push["PushChannel"]
    Svc --> Preview["TemplatePreviewService\n(maybe absent)"]

    class Event req
    class Svc base
    class Email,Sms,Push train
    class Preview frozen
```

### Implementation

All implementations are collected via `List<NotificationChannel>`; `@Primary` marks the default; a custom qualifier annotation selects a specific channel.

```java
public interface NotificationChannel {
    void send(String recipient, String message);
    ChannelType type();
}

@Component
@Primary                                   // default when injecting a single NotificationChannel
public class EmailChannel implements NotificationChannel {
    private final JavaMailSender mail;
    public EmailChannel(JavaMailSender mail) { this.mail = mail; }   // required dep, constructor
    public void send(String to, String msg) { /* ... */ }
    public ChannelType type() { return ChannelType.EMAIL; }
}

@Component
@Qualifier("sms")
public class SmsChannel implements NotificationChannel {
    private final SmsGateway gateway;
    public SmsChannel(SmsGateway gateway) { this.gateway = gateway; }
    public void send(String to, String msg) { /* ... */ }
    public ChannelType type() { return ChannelType.SMS; }
}
```

The dispatcher uses constructor injection for required collaborators and `ObjectProvider` for the optional preview service.

```java
@Service
public class NotificationService {
    private final List<NotificationChannel> channels;          // all implementations
    private final NotificationChannel defaultChannel;          // @Primary -> EmailChannel
    private final ObjectProvider<TemplatePreviewService> previewProvider;

    public NotificationService(List<NotificationChannel> channels,
                               NotificationChannel defaultChannel,
                               ObjectProvider<TemplatePreviewService> previewProvider) {
        this.channels = channels;
        this.defaultChannel = defaultChannel;
        this.previewProvider = previewProvider;
    }

    public void broadcast(String recipient, String message) {
        // optional dependency: only used if a bean exists in this deployment
        previewProvider.ifAvailable(p -> p.validate(message));
        channels.forEach(c -> c.send(recipient, message));
    }

    public void sendDefault(String recipient, String message) {
        defaultChannel.send(recipient, message);               // EmailChannel via @Primary
    }
}
```

Specific-channel selection uses `@Qualifier`, and tests need no Spring container at all.

```java
@Service
public class OtpService {
    private final NotificationChannel sms;
    public OtpService(@Qualifier("sms") NotificationChannel sms) { this.sms = sms; }
    public void sendOtp(String phone, String code) { sms.send(phone, "OTP: " + code); }
}

@Test
void broadcast_hitsAllChannels() {
    NotificationChannel email = mock(NotificationChannel.class);
    NotificationChannel push  = mock(NotificationChannel.class);
    var svc = new NotificationService(List.of(email, push), email,
                                      mock(ObjectProvider.class));
    svc.broadcast("u@x.com", "hi");
    verify(email).send(eq("u@x.com"), eq("hi"));
    verify(push).send(eq("u@x.com"), eq("hi"));
}
```

### Metrics

| Metric | Before (hard-coded) | After (DI) |
|--------|---------------------|------------|
| Files changed to add a channel | 5 | 1 (new `@Component`) |
| Dispatcher unit test setup | full Spring context (~3s) | plain `new` (~5ms) |
| Optional-dependency NPEs | 4/quarter | 0 (`ObjectProvider`) |
| Channel-selection ambiguity errors at startup | recurring | 0 (`@Primary`/`@Qualifier`) |

### Common Pitfalls

**Pitfall 1 — field injection inside a `@Configuration` class breaks `@Bean` ordering.**

```java
// BROKEN: field injected dep may be null when a @Bean method runs during context bootstrap
@Configuration
public class AppConfig {
    @Autowired private MeterRegistry registry;     // null if this config is created early,
    @Bean public Stats stats() { return new Stats(registry); }   // e.g. it also declares a BPP
}
```

```java
// FIX: declare the dependency as a @Bean method parameter — Spring orders creation correctly
@Configuration
public class AppConfig {
    @Bean public Stats stats(MeterRegistry registry) { return new Stats(registry); }
}
```

**Pitfall 2 — `@Autowired(required=false)` silently leaves a null, NPE later.**

```java
// BROKEN: no bean present -> field stays null -> NPE at first use, far from the cause
@Autowired(required = false)
private AuditClient auditClient;
public void record(Event e) { auditClient.send(e); }   // NPE in production
```

```java
// FIX: model optionality explicitly with ObjectProvider
private final ObjectProvider<AuditClient> auditProvider;
public void record(Event e) {
    auditProvider.ifAvailable(c -> c.send(e));          // no-op when absent
}
```

**Pitfall 3 — circular dependency: setter injection "works", constructor injection fails fast.**

```java
// BROKEN: A and B require each other via constructor -> BeanCurrentlyInCreationException
@Component class A { A(B b){} }
@Component class B { B(A a){} }
```

```java
// FIX: break the cycle (extract shared logic) or, if unavoidable, use @Lazy on one side
@Component class A { A(@Lazy B b){} }   // injects a proxy, deferring B's full creation
@Component class B { B(A a){} }
```

### Interview Discussion Points

**How does injecting `List<NotificationChannel>` work, and how is order controlled?** Spring collects every bean implementing the interface into the list automatically, so adding a new `@Component` extends behavior with no dispatcher change (Open/Closed). Ordering follows `@Order`/`Ordered` or `@Priority`; without them order is undefined, so never rely on collection position for correctness.

**When do `@Primary` and `@Qualifier` apply, and which wins?** `@Primary` designates the default bean chosen when a single instance of a type is injected without further qualification. `@Qualifier` names a specific bean at the injection point and takes precedence over `@Primary` when both are present, letting most callers get the default while specific callers opt into another implementation.

**Why use `ObjectProvider` instead of `@Autowired(required=false)`?** `ObjectProvider` gives lazy, null-safe access via `getIfAvailable()`/`ifAvailable()`/`getIfUnique()`, so optionality and ambiguity are handled explicitly at the call site. `required=false` leaves a raw null field that defers the failure to first use, producing NPEs far from the missing-bean cause.

**Why is constructor injection preferred over field injection?** It makes dependencies explicit and final (immutable, thread-safe), allows the object to be constructed and unit-tested without Spring, and surfaces unresolvable or circular dependencies at startup rather than at runtime. Field injection hides dependencies, prevents `final`, and complicates testing.

**Why does field injection in a `@Configuration` class cause subtle bugs?** `@Bean` methods can be invoked during context bootstrap before field injection on the configuration instance has completed, so an injected field may still be null when the bean method reads it. Declaring the dependency as a method parameter lets the container resolve and order creation correctly.

**How do you resolve a genuine circular dependency safely?** First try to remove it by extracting the shared behavior into a third collaborator, since a cycle usually signals a design smell. If it is truly required, switch one side to setter injection or annotate one constructor parameter with `@Lazy` so Spring injects a proxy and defers full creation, breaking the construction-time cycle.

---

## Related / See Also

- [IoC Container](../ioc_container/ioc_container.md) — ApplicationContext and bean registration
- [Spring Configuration](../spring_configuration/spring_configuration.md) — @Bean methods
- [Spring Boot Auto-Configuration](../spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) — auto-wiring
- [Case Study: DI Container (Java)](../../java/case_studies/design_di_container_java.md) — reflection-based IoC
- [LLD: SOLID Principles](../../lld/solid_principles/solid_principles.md) — the Dependency Inversion Principle DI frameworks exist to satisfy
- [LLD: Dependency Inversion Principle](../../lld/solid_principles/DependencyInversion.md) — deep dive on the specific principle
- [LLD: Factory Method Pattern](../../lld/creational/factory_method/factory_method.md) — `BeanFactory` is a Factory Method at framework scale
