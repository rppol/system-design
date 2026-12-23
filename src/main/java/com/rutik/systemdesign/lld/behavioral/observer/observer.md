# Observer Pattern
## 1. Pattern Name & Category

**Pattern:** Observer
**Category:** Behavioral
**GoF Classification:** Behavioral Design Pattern (Gang of Four)
**Also Known As:** Publish-Subscribe (Pub/Sub), Event-Listener, Dependents

---

## 2. Intent

Define a one-to-many dependency between objects so that when one object (the Subject) changes state, all its dependents (Observers) are notified and updated automatically.

---

## Intuition

> **One-line analogy**: Observer is like a newsletter subscription — when the publisher posts a new issue, all subscribers receive it automatically. Publishers don't know who's subscribed; subscribers don't know about other subscribers.

**Mental model**: An object (Subject/Observable) has a list of dependents (Observers). When the Subject changes state, it iterates the list and notifies each Observer. Observers register/unregister themselves. The Subject never needs to know what Observers do with the notification — they're decoupled. This is the foundation of event-driven programming, reactive systems, and the publish-subscribe pattern.

**Why it matters**: Observer is one of the most widely used patterns in software — Java's EventListener, React's useState hooks, Redux's `store.subscribe`, Kafka consumers, DOM event listeners, and Spring's ApplicationEventPublisher all implement Observer semantics. Event-driven architecture at scale is built on this pattern.

**Key insight**: The key tradeoff is decoupling vs. unpredictability. Observers are decoupled from the Subject, but the order of notification is undefined, and observers can have cascading side effects. In complex systems, use Observable/reactive frameworks (RxJava, Project Reactor) instead of raw Observer implementations.

---

## 3. Problem Statement

### The Core Problem
You have an object whose state changes affect multiple other objects, but you don't want to hard-code those dependencies. The object that changes state (Subject) should not need to know which specific objects depend on it, how many there are, or how they react to the change.

### Concrete Scenario
Consider a **stock price ticker**. A stock price object holds the current price of a stock. Several UI components depend on it: a chart panel, a price label, a buy/sell alert system, and a logging module. Every time the price changes, all four must be updated.

Without a pattern, the stock price object would call each UI component directly:
```
price.setPrice(150.0);
chartPanel.update(150.0);
priceLabel.update(150.0);
alertSystem.check(150.0);
logger.log(150.0);
```
Now the stock price object is coupled to 4 concrete classes. Adding a 5th observer (e.g., a portfolio calculator) requires modifying the stock price class — violating the Open/Closed Principle.

### What Goes Wrong Without the Pattern
- The Subject is coupled to every Observer class it must notify.
- Adding/removing observers requires modifying the Subject.
- The Subject and Observers form a web of hard-coded dependencies that is hard to test.
- Observers cannot be composed or changed at runtime.

---

## 4. Solution

Define two abstractions:
- **Subject (Observable)** — maintains a list of Observers. Provides `attach()`, `detach()`, and `notify()` methods.
- **Observer** — defines an `update()` method that the Subject calls when state changes.

Concrete Subjects hold state. Concrete Observers react to notifications. Neither knows the concrete type of the other — they communicate through the Subject and Observer interfaces.

---

## 5. UML Structure

```mermaid
classDiagram
    class Subject {
        <<interface>>
        +attach(o)
        +detach(o)
        +notifyObservers()
    }
    class Observer {
        <<interface>>
        +update()
    }
    class ConcreteSubject {
        -state
        +getState()
        +setState()
    }
    class ConcreteObserverA {
        +update()
    }
    class ConcreteObserverB {
        +update()
    }

    Subject "1" --> "*" Observer : notifies
    Subject <|.. ConcreteSubject
    Observer <|.. ConcreteObserverA
    Observer <|.. ConcreteObserverB
```

*Subject holds a one-to-many reference to Observer and never learns the concrete type of anyone it notifies; ConcreteSubject realizes Subject to own the state, while ConcreteObserverA and ConcreteObserverB independently realize Observer to react to it.*

**Push vs. Pull Model:**
- **Push model:** Subject sends the changed data to `update(data)` directly.
- **Pull model:** Subject sends only a reference to itself; Observers call `subject.getState()` to pull what they need.

---

## 6. How It Works — Step-by-Step

1. **Observers register** — each Observer calls `subject.attach(this)`, adding itself to the Subject's internal list.
2. **Subject state changes** — some code calls `subject.setState(newValue)`.
3. **Subject notifies** — `setState()` calls `notifyObservers()` internally.
4. **Each Observer is called** — `notifyObservers()` iterates the list and calls `observer.update()` on each.
5. **Observers react** — each Observer reads the relevant state (either from the argument or by calling `getState()`) and updates itself.
6. **Subject is unaware of specifics** — the Subject only knows it has a list of `Observer` objects; it doesn't know their concrete types.

```mermaid
sequenceDiagram
    participant Client
    participant Subject
    participant ObserverA as ConcreteObserverA
    participant ObserverB as ConcreteObserverB

    ObserverA->>Subject: attach(this)
    ObserverB->>Subject: attach(this)
    Client->>Subject: setState(newValue)
    activate Subject
    Subject->>Subject: notifyObservers()
    Subject->>ObserverA: update()
    Subject->>ObserverB: update()
    deactivate Subject
    ObserverA->>Subject: getState()
    Subject-->>ObserverA: state
    Note over Subject,ObserverB: Subject only holds Observer references — it never learns ConcreteObserverA/B's actual type
```

*The six steps above traced as a runtime sequence: both Observers attach before any state change, `setState()` triggers `notifyObservers()` internally, and `update()` fires on each Observer in registration order; the closing note is step 6 — the Subject stays oblivious to who it just notified.*

---

## 7. Key Components

| Role | Responsibility |
|---|---|
| **Subject (Observable)** | Maintains observer list; notifies on state change |
| **ConcreteSubject** | Holds actual state; triggers notifications on change |
| **Observer** | Interface with `update()` method |
| **ConcreteObserver** | Reacts to Subject notifications; maintains reference to Subject if using pull model |

---

## 8. When to Use

- **Event systems** — GUI events (button clicks, text changes) where many components react to one event source.
- **MVC architecture** — the Model is the Subject; Views are Observers. Model state changes propagate to all views automatically.
- **Reactive data binding** — spreadsheet cells that recalculate when a source cell changes.
- **Notification services** — push notifications, email alerts, SMS alerts triggered by a single domain event.
- **Logging and monitoring** — multiple monitoring systems (metrics, logs, traces) need to react to the same application events.
- **Pub/Sub systems** — any broadcast messaging where one publisher has many unknown subscribers.
- **Domain events** — Domain-Driven Design uses domain events (Observer pattern) to decouple aggregates.
- **Change propagation** — any time you have "when X changes, Y and Z should update."

---

## 9. When NOT to Use

- **When you have only one observer** — plain dependency injection and a direct call is simpler.
- **When notification order matters critically** — the Observer pattern does not guarantee notification order by default.
- **When the Subject and Observer are in a tight feedback loop** — an Observer that modifies the Subject during `update()` can cause infinite loops or unexpected re-entrant calls.
- **When observers need transactional guarantees** — if some observers must succeed and others must not be notified on failure, you need a more robust event bus with rollback support.
- **When observers are in different threads** — naive Observer implementations are not thread-safe. Use a container-managed or reactive mechanism instead (Spring `ApplicationEventPublisher` with `@Async`, Project Reactor, RxJava 3).

---

## 10. Pros

- **Loose coupling** — Subject and Observers are decoupled; they interact only through interfaces.
- **Open/Closed Principle** — new Observers can be added without modifying the Subject.
- **Dynamic relationships** — Observers can attach/detach at runtime.
- **Broadcast communication** — one state change notifies all registered observers simultaneously.
- **Supports MVC** — the backbone of the Model-View-Controller architecture.
- **Composable** — Observers can themselves be Subjects, enabling event chains.
- **Testable** — mock Observers can verify that the Subject notifies correctly.

---

## 11. Cons

- **Unexpected update order** — Observers are notified in registration order by default; relying on this is fragile.
- **Memory leaks (Lapsed Listener Problem)** — if an Observer is not detached before being garbage-collected (or goes out of scope), it leaks. Common in Java with anonymous inner classes.
- **Cascading updates** — an Observer modifying the Subject triggers another round of notifications, which can cause infinite loops or hard-to-trace update storms.
- **Performance overhead** — notifying many Observers on every state change can be costly, especially if some Observers don't care about most changes.
- **Debugging difficulty** — tracing why an Observer received a notification requires understanding the full Subject/Observer graph, which can be complex.
- **No context in basic `update()`** — Observers may not know *what* changed, only that *something* changed, leading to unnecessary recomputation.

---

## 12. Tradeoffs

| You Gain | You Lose |
|---|---|
| Loose coupling between Subject and Observers | Predictable, explicit call order |
| Extensibility without modifying Subject | Easy debuggability of notification chains |
| Runtime-dynamic observer registration | Simple memory management (lapsed listener risk) |
| Broadcast semantics | Performance on high-frequency changes |

---

## 13. Common Pitfalls

1. **Lapsed Listener (memory leak)** — an Observer that is no longer needed is not detached. It continues to receive updates and cannot be GC'd because the Subject holds a reference to it. Fix: always detach in the Observer's cleanup/destroy lifecycle.

2. **Notifying inside a setter without guard** — calling `notifyObservers()` every time a setter is called, even when the value didn't change. Always check if the value actually changed before notifying.

3. **Thread safety** — iterating the observer list while another thread is calling `attach()` or `detach()` causes `ConcurrentModificationException`. Use a `CopyOnWriteArrayList` for the observer list.

4. **Circular notifications** — Observer A updates Subject B; Subject B notifies Observer C which updates Subject A, creating a cycle. Guard against re-entrant notification with a flag.

5. **God Subject** — dumping every possible event into one Subject/Observer channel. Use typed events or separate channels for separate concerns.

6. **Not passing enough context** — calling `update()` with no arguments forces Observers to pull state, but they then receive the *current* state, not the state *at the time of the event*. Use event objects with enough context.

---

## 14. Real-World Usage

### Production Scenario: Payment Processing Fan-Out with Guava EventBus (50k events/sec)

A payment processing service at fintech scale handles 50,000 payment events per second at peak.
Each payment event must fan out to 8 downstream subscribers: audit log, fraud check, ledger update,
notification service, analytics pipeline, compliance recorder, retry queue, and dead-letter handler.
The naive approach calls each subscriber inline on the payment thread, so a 300ms fraud-check timeout
blocks the payment response and causes P99 latency to spike to 2.4 seconds.

The solution uses Guava `EventBus` (synchronous, single-threaded) for in-process fan-out in
development/staging, then promotes to `AsyncEventBus` backed by a bounded `ThreadPoolExecutor`
for production. The payment thread posts the event and returns at once while the queue has room. The
subscribers run on the shared threads of the executor.

Guava's own `EventBus` Javadoc says "We recommend against using EventBus": no backpressure, little
thread control or monitoring, reflection that breaks under minifiers, and producer-subscriber links
that are hard to trace. The scenario keeps it because it shows the async fan-out mechanics in a few
lines. For a new service, build the same shape on Spring `ApplicationEventPublisher` with an
`@Async` listener executor, or on a Reactor `Sinks.Many` when the subscribers need backpressure.

**Scale numbers** — illustrative for this one hypothetical service (order-of-magnitude, not a
published benchmark; Guava ships no official `EventBus` JMH numbers):
- 50,000 payment events/sec peak throughput
- Guava `EventBus` (sync, no I/O): ~1M dispatches/sec, single-threaded
- `AsyncEventBus` with 8 core threads (16 max): payment thread post latency drops from 800ms to <1ms
- Bounded queue (capacity 10,000): back-pressure prevents OOM during subscriber lag spikes
- Memory: each `@Subscribe` registration costs ~80 bytes (a `Subscriber` holding a reflective `Method` plus a STRONG reference to the target — Guava never wraps subscribers in a `WeakReference`)
- Fraud subscriber SLA: 200ms; the async executor keeps this wait off the payment thread while the queue has room

**Production Architecture — Payment Event Fan-Out via AsyncEventBus**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PT(["Payment API Thread"]) -->|"post(PaymentEvent)<br/>returns under 1ms"| BUS("AsyncEventBus<br/>Guava, 8-16 threads,<br/>queue=10000")
    BUS -->|"fan-out to 8<br/>@Subscribe handlers"| H1("Audit Log")
    BUS --> H2("Fraud Check")
    BUS --> H3("Ledger Update")
    BUS --> H4("Notify Svc")
    BUS --> H5("Analytics Pipeline")
    BUS --> H6("Compliance Rcrdr")
    BUS --> H7("Retry Queue")
    BUS --> H8("DLQ Handler")
    H1 --> B1(["DB"])
    H2 --> B2(["HTTP"])
    H3 --> B3(["DB"])
    H4 --> B4(["SMTP"])
    H5 --> B5
    H6 --> B6
    H7 --> B7
    H8 --> B8

    B5@{ icon: "logos:kafka", form: "square", label: "Kafka", pos: "b", h: 44 }
    B6@{ icon: "logos:aws-s3", form: "square", label: "S3", pos: "b", h: 44 }
    B7@{ icon: "logos:redis", form: "square", label: "Redis", pos: "b", h: 44 }
    B8@{ icon: "logos:aws-sqs", form: "square", label: "SQS", pos: "b", h: 44 }

    class PT io
    class BUS base
    class H1,H2,H3,H4,H5,H6,H7,H8 req
    class B1,B2,B3,B4 frozen
```

*Guava's `AsyncEventBus` decouples the payment thread from all eight subscribers — `post()` returns in under 1ms while the queue has room, and the handlers run on the executor's shared pool. The pool is also the weak point: 8 threads with 200 ms for each fraud call do 40 calls per second, so at peak the queue fills. The pool then grows to 16 threads, and when those are busy too, `CallerRunsPolicy` makes the payment thread run handlers itself. Give a slow subscriber its own pool and queue.*

<!-- clip slow-subscriber-holds-the-payment -->

```java
// Java 25 LTS — Guava AsyncEventBus with bounded executor
// Production payment event fan-out

import com.google.common.eventbus.AsyncEventBus;
import com.google.common.eventbus.EventBus;
import com.google.common.eventbus.Subscribe;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

public record PaymentEvent(
    String paymentId,
    String merchantId,
    long amountCents,
    String currency,
    String status,       // AUTHORISED, SETTLED, DECLINED, REFUNDED
    long epochMillis
) {}

// --- EventBus configuration (Spring @Configuration bean) ---
@Configuration
public class PaymentEventBusConfig {

    @Bean
    public AsyncEventBus paymentEventBus() {
        ThreadPoolExecutor executor = new ThreadPoolExecutor(
            8,                              // corePoolSize
            16,                             // maximumPoolSize — NOTE: ThreadPoolExecutor only
                                            // grows past the core size once the queue is FULL,
                                            // so with a 10k-deep queue this runs 8 threads in
                                            // practice. Shrink the queue if you want 16 sooner.
            60, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(10_000),  // bounded — back-pressure
            new ThreadPoolExecutor.CallerRunsPolicy()  // slow payment thread if queue full and all 16 busy
        );
        return new AsyncEventBus("payment-bus", executor);
    }
}

// --- Payment service posts events ---
@Service
public class PaymentService {

    private final AsyncEventBus eventBus;

    public PaymentService(AsyncEventBus eventBus) {
        this.eventBus = eventBus;
    }

    public PaymentResult process(PaymentRequest req) {
        PaymentResult result = chargeProcessor(req);
        // post() returns at once while the queue has room; the subscribers run on executor threads
        eventBus.post(new PaymentEvent(
            result.id(), req.merchantId(), req.amountCents(),
            req.currency(), result.status(), System.currentTimeMillis()
        ));
        return result;  // the response does not wait for the subscribers
    }
}

// --- One of 8 subscribers (fraud check) ---
@Component
public class FraudCheckSubscriber {

    private final AsyncEventBus eventBus;
    private final FraudClient fraudClient;

    public FraudCheckSubscriber(AsyncEventBus eventBus, FraudClient fraudClient) {
        this.eventBus = eventBus;
        this.fraudClient = fraudClient;
        eventBus.register(this);  // explicit registration — must match explicit unregister
    }

    @Subscribe
    public void onPayment(PaymentEvent event) {
        // Runs on an executor thread, or on the payment thread when the queue is full and all threads are busy
        fraudClient.score(event.paymentId(), event.amountCents());
    }

    @PreDestroy    // must be no-arg — the container invokes it reflectively
    public void destroy() {
        eventBus.unregister(this);  // prevents memory leak
    }
}
```

### Famous Codebase Usages

- **Guava `EventBus` / `AsyncEventBus`** (`com.google.common.eventbus`): annotation-driven subscriber
  registration via `@Subscribe`; `AsyncEventBus` wraps any `Executor`; found in many older Android apps
  and backend services. Guava's Javadoc now recommends against it in favor of DI frameworks,
  Reactor or RxJava, and Kotlin coroutines.
- **Spring `ApplicationEventPublisher`**: `AbstractApplicationContext.publishEvent()` dispatches
  `ApplicationEvent` objects to all `ApplicationListener<E>` beans; `@TransactionalEventListener`
  guarantees delivery only after the surrounding transaction commits (eliminates phantom events).
- **Java Swing `EventListenerList`** (`javax.swing.event`): stores `(type, listener)` pairs in a flat
  `Object[]`, so iteration is O(n) with zero per-notification allocation; `fireStateChanged()` in
  `AbstractButton` walks that array backwards directly.
- **Java `PropertyChangeSupport`** (`java.beans`): `firePropertyChange(name, old, new)` is the JDK's
  built-in observer for JavaBeans; used by Swing `JComponent` for bound properties.
- **RxJava 3 `Observable` / `Flowable`**: reactive push-based observers with error channels and
  completion signals; only `Flowable` supports backpressure, `Observable` does not. `Subject`
  classes (`PublishSubject`, `BehaviorSubject`) act as both Observable and Observer.
- **Reactor `Flux.subscribe(CoreSubscriber)`**: Project Reactor's reactive Observer; `publishOn` /
  `subscribeOn` decide which scheduler each subscriber runs on.
- **JPA `@EntityListeners` with `@PrePersist` / `@PreUpdate`**: entity-lifecycle Observer; Spring
  Data's `AuditingEntityListener` uses it to fill `@CreatedDate` and `@LastModifiedDate`.
- **Android `LiveData.observe(LifecycleOwner, Observer)`**: lifecycle-aware Observer that
  auto-unregisters when the owner reaches DESTROYED — the framework's built-in answer to the
  never-unregistered leak below.

---

### Anti-Pattern 1: Synchronous Observer Exception Blocks Subject Thread

```java
// BROKEN — Java 25 LTS
// If FraudCheckObserver throws a RuntimeException, the payment thread propagates it
// and the remaining 7 subscribers (ledger, notification, analytics...) never run.

public class PaymentSubject {
    private final List<PaymentObserver> observers = new ArrayList<>();

    public void notifyObservers(PaymentEvent event) {
        for (PaymentObserver observer : observers) {
            observer.onPayment(event);  // throws => loop aborts, partial notification
        }
    }
}
```

```java
// FIX — defensive notification with per-observer try/catch and structured logging
// Java 25 LTS

public class PaymentSubject {
    private final List<PaymentObserver> observers = new CopyOnWriteArrayList<>();
    private static final Logger log = LoggerFactory.getLogger(PaymentSubject.class);

    public void notifyObservers(PaymentEvent event) {
        for (PaymentObserver observer : observers) {
            try {
                observer.onPayment(event);
            } catch (Exception e) {
                // Log and continue — one broken subscriber must not block others
                log.error("Observer {} failed for payment {}: {}",
                    observer.getClass().getSimpleName(), event.paymentId(), e.getMessage(), e);
            }
        }
    }
}
// Guava's EventBus and AsyncEventBus give the same isolation: a subscriber's exception
// goes to the SubscriberExceptionHandler (default: LoggingHandler) instead of aborting
// the dispatch loop. Spring's multicaster does NOT isolate unless setErrorHandler(...) is set.
```

---

### Anti-Pattern 2: Observer Registered but Never Unregistered (Memory Leak)

```java
// BROKEN — observer registered in constructor, never deregistered
// The EventBus holds a strong reference; the subscriber object is never GC'd
// even after the screen/component it belongs to is "gone".
// In a payment service redeploying config at runtime, this leaks 8 MB/hour.

@Component
public class AnalyticsSubscriber {
    public AnalyticsSubscriber(EventBus bus) {
        bus.register(this);  // strong reference stored in EventBus.subscribers map
        // no corresponding bus.unregister(this) anywhere
    }
}
```

```java
// FIX Option A — explicit lifecycle with @PreDestroy (Spring beans)
@Component
public class AnalyticsSubscriber {
    private final EventBus bus;

    public AnalyticsSubscriber(EventBus bus) {
        this.bus = bus;
        bus.register(this);
    }

    @PreDestroy
    public void cleanup() {
        bus.unregister(this);
    }
}

// FIX Option B: scope the registration with AutoCloseable (non-Spring contexts).
// A WeakReference wrapper would not help: EventBus holds every subscriber strongly
// and has no weak mode, so the bus alone keeps the object alive.
public final class Registration implements AutoCloseable {
    private final EventBus bus;
    private final Object subscriber;

    public Registration(EventBus bus, Object subscriber) {
        this.bus = bus;
        this.subscriber = subscriber;
        bus.register(subscriber);
    }

    @Override
    public void close() {
        bus.unregister(subscriber);
    }
}
// try (var reg = new Registration(bus, screenListener)) { ... }   // unregistered on exit
```

---

### Anti-Pattern 3: Stale Snapshot — Observer Reads Current State Instead of Event State

```java
// BROKEN — pull model: observer captures a reference to the subject,
// then calls subject.getStatus() in the handler.
// Between the event fire and the handler execution (async gap), the subject
// status may have changed: SETTLED -> REFUNDED.
// The fraud observer records the wrong state.

public class FraudObserver implements PaymentObserver {
    private final PaymentSubject subject;  // reference to live object

    public FraudObserver(PaymentSubject subject) { this.subject = subject; }

    @Override
    public void onPayment() {
        // WRONG: reads *current* state, not state at event-fire time
        String status = subject.getStatus();
        fraudClient.record(subject.getPaymentId(), status);
    }
}
```

```java
// FIX — push model: carry all required state inside the event object (record/value object).
// The observer receives a snapshot of state at event-fire time; no subject reference needed.

public record PaymentEvent(
    String paymentId,
    String status,         // state AT THE MOMENT OF PUBLISHING — immutable snapshot
    long amountCents,
    long epochMillis
) {}

public class FraudObserver {
    @Subscribe
    public void onPayment(PaymentEvent event) {
        // event.status() is the status when the event was published — always correct
        fraudClient.record(event.paymentId(), event.status());
    }
    // No subject reference, no stale-read risk, fully testable with just a record instance.
}
```

<!-- clip handler-reads-a-newer-status -->

---

### Performance and Correctness Numbers

| Approach | Post latency | Subscriber isolation | Memory per subscriber |
|---|---|---|---|
| Synchronous EventBus (no I/O) | ~1 us | Per-subscriber — `Subscriber.dispatchEvent` catches and routes to the `SubscriberExceptionHandler` | ~80 bytes |
| Synchronous EventBus (with DB write) | 200-800 ms | Exceptions isolated, but latency is not — the poster's thread runs every subscriber | ~80 bytes |
| AsyncEventBus, 8 core / 16 max threads | < 1 ms | Full — exception caught by handler | ~80 bytes + thread stack |
| Spring @TransactionalEventListener | < 1 ms (post-commit) | None by default — `SimpleApplicationEventMulticaster` only wraps listeners when an `ErrorHandler` is configured | ~200 bytes (proxy) |
| RxJava Observable.subscribe() | < 1 ms | Full per stream | ~300 bytes (subscription) |

### Migration Story

**Move TO Observer when:**
- A single domain event triggers 3 or more downstream actions and you want to add/remove
  subscribers without touching the publisher.
- You need transactional event delivery (Spring `@TransactionalEventListener`).
- Fan-out count grows over time — each new subscriber should be a separate class, not another
  method call added to a growing `processPayment()` method.

**Move AWAY FROM Observer (to a message broker) when:**
- Subscribers are in different processes or services — use Kafka or RabbitMQ instead of
  in-process EventBus.
- You need at-least-once delivery, exactly-once semantics, or guaranteed ordering across
  restarts — an in-process EventBus loses events on JVM crash; use a durable queue, and an
  outbox table if the events must be atomic with a database write.
- The number of event types exceeds ~20 — Guava EventBus uses runtime type dispatch which
  becomes hard to audit; switch to explicit Kafka topics with schema registry.
- The observer graph becomes cyclic (A notifies B, B notifies A) — switch to a Mediator or an
  explicit event-driven state machine before the reentrancy bites.

---

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    OS(["OrderService"]) -->|"publishEvent<br/>(OrderPlacedEvent)"| BUS("Spring ApplicationContext<br/>Event Bus")
    BUS -->|"@TransactionalEventListener<br/>AFTER_COMMIT only"| S1("Inventory svc")
    BUS --> S2("Billing svc")
    BUS --> S3("Email svc")
    BUS --> S4("Shipping svc")
    BUS --> S5("Analytics svc")
    S1 --> D1(["DB"])
    S2 --> D2(["PSP"])
    S3 --> D3(["SMTP"])
    S4 --> D4(["3PL"])
    S5 --> D5(["DWH"])

    class OS io
    class BUS base
    class S1,S2,S3,S4,S5 req
    class D1,D2,D3,D4,D5 frozen
```

*Every listener is registered with `phase = AFTER_COMMIT`, so inventory, billing, email, shipping, and analytics only fire once the order transaction actually commits — a rollback produces zero phantom events.*

### Code 1: Spring `@TransactionalEventListener` (Java 25 LTS, Spring Boot 4)

```java
// Event record — immutable value object
public record OrderPlacedEvent(
    String orderId,
    String customerId,
    BigDecimal amount,
    String currency,
    Instant occurredAt
) {}

// Publisher — OrderService fires the event INSIDE the transaction
@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public Order placeOrder(PlaceOrderRequest request) {
        Order order = Order.create(request);
        orderRepository.save(order);  // persisted but TX not yet committed

        // Event published to ApplicationContext; AFTER_COMMIT listeners
        // will not receive this if the TX rolls back.
        eventPublisher.publishEvent(new OrderPlacedEvent(
            order.getId(),
            order.getCustomerId(),
            order.getAmount(),
            order.getCurrency(),
            Instant.now()
        ));

        return order;
    }
}

// Inventory listener — fires AFTER DB commit, so order is visible to all readers
@Component
@Slf4j
public class InventoryReservationListener {

    private final InventoryService inventoryService;

    public InventoryReservationListener(InventoryService inventoryService) {
        this.inventoryService = inventoryService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Async("orderEventExecutor")   // off the main request thread
    public void onOrderPlaced(OrderPlacedEvent event) {
        log.info("Reserving inventory for order={}", event.orderId());
        inventoryService.reserve(event.orderId());
    }
}

// Analytics listener — also AFTER_COMMIT, separate thread pool
@Component
public class AnalyticsListener {

    private final AnalyticsClient analyticsClient;

    public AnalyticsListener(AnalyticsClient analyticsClient) {
        this.analyticsClient = analyticsClient;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Async("analyticsExecutor")
    public void onOrderPlaced(OrderPlacedEvent event) {
        analyticsClient.track("order_placed", Map.of(
            "order_id", event.orderId(),
            "amount",   event.amount(),
            "currency", event.currency()
        ));
    }
}

// Async executor configuration
@Configuration
public class AsyncConfig {

    @Bean("orderEventExecutor")
    public Executor orderEventExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(4);
        executor.setMaxPoolSize(20);
        executor.setQueueCapacity(500);
        executor.setThreadNamePrefix("order-event-");
        executor.setRejectedExecutionHandler(new CallerRunsPolicy());
        executor.initialize();
        return executor;
    }
}
```

### Code 2: Guava `EventBus` with `@Subscribe` and Dead-Event Handling

```java
// Guava EventBus — synchronous in-process event bus
// Use AsyncEventBus for async dispatch to an Executor
@Configuration
public class EventBusConfig {

    @Bean
    public EventBus orderEventBus() {
        return new EventBus(
            // SubscriberExceptionHandler: catches anything a @Subscribe method throws,
            // so one failing subscriber never aborts the dispatch loop.
            // (Unhandled event TYPES are a different thing — see the DeadEvent subscriber below.)
            (exception, context) -> log.error(
                "EventBus exception in subscriber={} on event={}",
                context.getSubscriber(),
                context.getEvent(),
                exception
            )
        );
    }
}

// Subscriber — register with the EventBus
@Component
public class BillingSubscriber {

    private final BillingService billingService;
    private final EventBus eventBus;

    public BillingSubscriber(BillingService billingService, EventBus eventBus) {
        this.billingService = billingService;
        this.eventBus = eventBus;
        // Register on construction; Spring manages lifecycle
        this.eventBus.register(this);
    }

    @PreDestroy
    public void destroy() {
        // Critical: unregister on bean destruction to avoid memory leak
        eventBus.unregister(this);
    }

    @Subscribe  // Guava routes events by parameter type
    public void onOrderPlaced(OrderPlacedEvent event) {
        billingService.charge(event.orderId(), event.amount(), event.currency());
    }

    // Dead-event handler: catches any unhandled event type
    @Subscribe
    public void onDeadEvent(DeadEvent deadEvent) {
        log.warn("No subscriber for event type={}", deadEvent.getEvent().getClass().getName());
    }
}
```

### Anti-Patterns with Broken and Fix

**Anti-Pattern 1: Observer Never Unregistered (Memory Leak)**

```java
// BROKEN: Subject holds a strong reference to Observer.
// If Observer is a UI component or short-lived bean, it will never be GC'd
// as long as Subject (long-lived singleton) holds the reference.
public class MetricsSubject {
    private final List<MetricsObserver> observers = new ArrayList<>();

    public void addObserver(MetricsObserver o) {
        observers.add(o);   // strong reference — Observer is never GC'd
    }
    // No removeObserver() method provided
}

// FIX 1: Provide removeObserver() and call it in the component's lifecycle hook
public class MetricsSubject {
    private final List<MetricsObserver> observers = new CopyOnWriteArrayList<>();

    public void addObserver(MetricsObserver o)    { observers.add(o); }
    public void removeObserver(MetricsObserver o) { observers.remove(o); }
}

// In the Observer (Spring bean):
@Component
public class DashboardWidget implements MetricsObserver, DisposableBean {
    private final MetricsSubject subject;

    public DashboardWidget(MetricsSubject subject) {
        this.subject = subject;
        subject.addObserver(this);
    }

    @Override
    public void destroy() {
        subject.removeObserver(this);  // explicit cleanup on Spring context shutdown
    }
}

// FIX 2: WeakReference in the observer list so GC can collect unreachable Observers
private final List<WeakReference<MetricsObserver>> observers = new CopyOnWriteArrayList<>();

public void notifyAll(Metric m) {
    observers.removeIf(ref -> ref.get() == null);  // purge dead refs
    observers.stream()
             .map(WeakReference::get)
             .filter(Objects::nonNull)
             .forEach(o -> o.onMetric(m));
}
```

**Anti-Pattern 2: Observer Modifies Subject State Mid-Notification (`ConcurrentModificationException`)**

```java
// BROKEN: notifyObservers iterates observers list; one Observer calls
// subject.removeObserver(itself) inside update() => ConcurrentModificationException
public void notifyObservers() {
    for (Observer o : observers) {   // plain ArrayList — not thread-safe
        o.update(this);              // Observer calls removeObserver() here => CME
    }
}

// FIX: Copy the list before iterating (snapshot), or use CopyOnWriteArrayList
// Option A — snapshot copy
public void notifyObservers() {
    List<Observer> snapshot = new ArrayList<>(observers);  // O(n) copy
    for (Observer o : snapshot) {
        o.update(this);   // safe: iterating the snapshot, not the live list
    }
}

// Option B — CopyOnWriteArrayList (zero-copy read, O(n) write)
// Best when reads (notifications) far outnumber writes (register/unregister)
private final List<Observer> observers = new CopyOnWriteArrayList<>();
// No change needed in notifyObservers(); COW guarantees safe iteration
```

**Anti-Pattern 3: Synchronous Observer Doing Slow I/O Blocks Notification Thread**

```java
// BROKEN: Email observer sends SMTP inline; a 500ms SMTP handshake stalls
// every other observer and blocks the caller's thread for the duration.
@Component
public class EmailObserver implements OrderObserver {
    @Override
    public void onOrderPlaced(OrderPlacedEvent event) {
        emailService.sendConfirmation(event.customerId()); // ~500ms blocking SMTP call
    }
}

// FIX: Use @Async so the email dispatch runs in a separate thread pool.
// The main notification loop returns in <1ms; email is fire-and-forget.
@Component
public class EmailObserver implements OrderObserver {

    @Async("orderEventExecutor")   // Spring Boot 4 thread pool bean
    @Override
    public void onOrderPlaced(OrderPlacedEvent event) {
        emailService.sendConfirmation(event.customerId());
        // runs in orderEventExecutor thread pool; caller returns immediately
    }
}
// Result: notification latency drops from ~800ms to ~2ms
// Email failures do not affect inventory or billing observers
```

### Throughput Reference Numbers

(The latency/isolation table earlier in this section covers post latency and subscriber isolation;
this one covers raw dispatch throughput and the cost of the data structures behind it.)

| Measurement | Value | Notes |
|---|---|---|
| Guava `EventBus.post()` throughput | ~1M dispatches/sec | Single-threaded, no I/O; order-of-magnitude, Guava publishes no official EventBus benchmark |
| Spring `ApplicationEventPublisher.publishEvent()` | ~500,000 events/sec | Synchronous multicaster, no async executor |
| `@Async` dispatch overhead | ~2ms | Thread pool handoff latency at low contention |
| Synchronous SMTP observer latency | ~800ms | Blocks entire notification chain |
| `CopyOnWriteArrayList` read (no lock) | ~10ns | Best for read-heavy observer lists |
| `CopyOnWriteArrayList` write (copy) | O(n) | ~1µs for 100 observers — acceptable for infrequent register/unregister |
| `WeakReference.get()` overhead | ~1ns | Negligible; use when Observers may be GC'd |

---

## 15. Comparison with Similar Patterns

Side-by-side comparison: [Observer vs Mediator](../../pattern_comparisons/Observer_vs_Mediator.md).

| Pattern | Similarity | Key Difference |
|---|---|---|
| **Mediator** | Both decouple objects | Mediator centralizes all communication through one object; Observer distributes notification directly from Subject to all Observers. |
| **Command** | Both support action triggering | Command encapsulates a specific action with parameters; Observer is about broadcasting state-change notifications. |
| **Event Bus / Pub-Sub** | Both broadcast events | Pub-Sub adds an intermediary broker; Subject and Subscriber are fully decoupled (don't know about each other). Observer has a direct Subject reference. |
| **Chain of Responsibility** | Both pass information to multiple objects | CoR passes a request along a chain until one handler handles it; Observer notifies all registered observers. |

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    START(["One state change must<br/>reach several objects —<br/>which pattern?"]) --> Q1{"Every receiver reacts,<br/>or just one handler<br/>in a chain?"}
    Q1 -->|"One handler,<br/>chain of candidates"| CHAIN("Chain of<br/>Responsibility")
    Q1 -->|"Every receiver reacts"| Q2{"Independent reactors,<br/>or one central<br/>orchestrator?"}
    Q2 -->|"Central orchestrator"| MEDIATOR("Mediator")
    Q2 -->|"Independent reactors"| Q3{"State-change notice,<br/>or encapsulating ONE<br/>action with params?"}
    Q3 -->|"Encapsulated action"| COMMAND("Command<br/>(specific action,<br/>not a broadcast)")
    Q3 -->|"State-change<br/>notification"| Q4{"Publisher & subscriber<br/>fully decoupled, maybe<br/>cross-process?"}
    Q4 -->|"Yes — via broker"| PUBSUB("Event Bus / Pub-Sub")
    Q4 -->|"No — direct<br/>in-process reference"| OBSERVER("Observer")

    class START io
    class Q1,Q2,Q3,Q4 mathOp
    class CHAIN,MEDIATOR,COMMAND,PUBSUB,OBSERVER train
```

*The table above compares Observer pairwise against each neighbor; this tree turns those same distinctions into one routing decision for picking a pattern from a scenario.*

---

## 16. Interview Questions with Answers

**Q: Explain the Observer pattern.**
**Short:** A Subject maintains a list of Observers and calls their update() method whenever its state changes.
A: One Subject maintains a list of Observers. When the Subject changes state, it notifies all Observers by calling their `update()` method. This decouples the Subject from knowing which specific objects depend on it. Classic example: MVC where the Model is the Subject and Views are Observers.

**Q: What is the lapsed listener problem?**
**Short:** It's a memory leak where a Subject holds a strong reference to an Observer that was never detached.
A: When an Observer registers with a Subject but is never detached, the Subject holds a strong reference to it. Even if no other code references the Observer, it cannot be GC'd. This is a memory leak. Fix: always call `detach()` in the Observer's cleanup method.

**Q: Push vs. Pull model — which do you prefer?**
**Short:** Push an immutable event by default, because an observer that pulls later reads the current state, not the state at notification time.
A: Push is the safer default. With pull, the Observer calls `subject.getState()` after it is notified, and with asynchronous or delayed delivery it reads the *current* state, not the state at the moment of the change. That is the stale-read bug in Anti-Pattern 3 above. Pushing an immutable event object, such as a record that carries the changed values, gives every Observer the same snapshot and removes the back-reference to the Subject. Pull still fits when the payload is large and most Observers need only a small part of it, and when delivery is synchronous, so the Subject cannot change between `notify()` and `getState()`. Pull also requires the Observer to hold a reference to the Subject, which adds coupling. The right choice depends on whether Observers need the exact state at the moment of notification; if they do, push.

**Q: How do you make Observer thread-safe?**
**Short:** Use a CopyOnWriteArrayList for the observer list and synchronize attach/detach to make Observer thread-safe.
A: Use `CopyOnWriteArrayList` for the observer list (snapshot on write, lock-free reads), synchronize `attach`/`detach`, and be careful about re-entrant calls. Alternatively, dispatch notifications on a single-threaded event loop (like Android's main thread handler).

**Q: How is Observer different from Pub/Sub?**
**Short:** Observer's Subject holds direct references to Observers, while Pub/Sub routes through a broker that decouples both sides.
A: In Observer, the Subject knows its Observers (holds references). In Pub/Sub, there's an intermediary broker; publishers and subscribers don't know about each other. Pub/Sub scales better across processes/machines.

**Q: Should notification be synchronous or asynchronous?**
**Short:** Synchronous notification guarantees completion but lets one slow Observer stall the rest; asynchronous isolates that risk.
A: Synchronous notification is simple and gives the Subject a guarantee that all Observers have processed the event before `notify()` returns, but a slow or blocked Observer stalls the Subject and every other Observer behind it. Asynchronous notification — dispatching to an executor, queue, or event bus — isolates failures and latency spikes in one Observer from the rest, at the cost of weaker ordering and harder-to-debug causality. Pick synchronous for in-process invariant updates (e.g., recalculating a derived field) and asynchronous for side effects like sending emails or writing audit logs.

**Q: If one Observer throws an exception during notification, should it block the others?**
**Short:** No, wrap each Observer's update() call in its own try/catch so one failure cannot block the rest from being notified.
A: No — wrap each Observer's `update()` call in its own try/catch so one misbehaving Observer cannot prevent the rest from being notified. Log or collect the exception (e.g., into a list of `Throwable` to report after the loop) rather than letting it propagate from inside the iteration. Note that frameworks differ here: Guava's `EventBus` isolates by default (a subscriber's exception goes to the `SubscriberExceptionHandler`), whereas Spring's `SimpleApplicationEventMulticaster` propagates by default and aborts the remaining listeners — it only isolates once you call `setErrorHandler(...)`, so configure one explicitly if you rely on isolation.

**Q: What does the JDK itself give you for Observer, and when do you use each?**
**Short:** The JDK offers a hand-written listener interface, `PropertyChangeSupport` for beans, and `java.util.concurrent.Flow` for async streams.
A: Three options: your own listener interface, `java.beans.PropertyChangeSupport` for bean-style property notification, and `java.util.concurrent.Flow` for async streams. A hand-written interface (`interface PriceListener { void onPriceChanged(PriceChangedEvent e); }`) plus a `CopyOnWriteArrayList` is the default choice — it is typed, testable, and has no framework coupling. `PropertyChangeSupport` does the bookkeeping for you (`addPropertyChangeListener`, `removePropertyChangeListener`, and a `firePropertyChange(name, old, new)` that skips the notification when the value did not actually change), so a Subject just delegates to an instance of it. `java.util.concurrent.Flow` (JEP 266) is the Reactive Streams contract in the JDK — `Publisher`, `Subscriber`, `Subscription`, `Processor` with `request(n)` backpressure; use it when the producer can outrun the consumer, and reach for Reactor or RxJava rather than implementing `Flow` by hand. At application level, Spring's `ApplicationEventPublisher` plus `@TransactionalEventListener` covers most in-process fan-out.

**Q: Does the order in which Observers are notified matter?**
**Short:** It can, since the GoF pattern makes no ordering guarantee, so any real dependency on order should be made explicit.
A: It can, and the GoF pattern makes no guarantee about ordering — it depends on the iteration order of the underlying collection (e.g., a `List` preserves insertion order, a `Set` may not). If ordering matters — for example, a logging Observer must run before a cache-invalidation Observer — either use an ordered collection and document the dependency, or assign explicit priorities (Spring's `@Order` / `Ordered` interface on `ApplicationListener`). Avoid designs where correctness silently depends on registration order; make ordering explicit if it's required.

**Q: How do you avoid the lapsed listener problem without requiring callers to remember `detach()`?**
**Short:** Use weak references for the observer registry so the garbage collector reclaims an Observer that was never detached.
A: Use weak references for the observer list (e.g., `WeakHashMap`-backed registration or `WeakReference<Observer>`) so the garbage collector can reclaim an Observer even if it was never explicitly detached — the Subject then just skips stale entries during notification. This trades a small runtime check for eliminating an entire class of memory-leak bugs, which is why JavaFX ships `WeakChangeListener`/`WeakInvalidationListener` and Android's `LiveData` auto-unregisters on `DESTROYED`. The tradeoff is that the Observer might disappear "silently" mid-lifecycle, so this is best for UI/cache-style listeners, not for Observers whose absence would be a correctness bug.

**Q: What happens if an Observer attaches or detaches itself while the Subject is notifying?**
**Short:** With a plain list it throws ConcurrentModificationException; with a copy-on-write snapshot it survives, but the change takes effect only next round.
A: With an `ArrayList` iterated directly it throws `ConcurrentModificationException`, because the observer's `update()` runs inside the subject's loop and structurally modifies the list under the iterator. The usual fix is to iterate a snapshot — `CopyOnWriteArrayList`, or copying the list before the loop — which stops the exception but changes the semantics in a way people forget: a newly attached observer does not receive the event currently being dispatched, and a just-detached observer still does, because the snapshot was taken first. A self-detaching "notify me once" observer therefore fires exactly once, which is what you wanted, while an observer that attaches a child observer will see that child miss the triggering event. Decide which semantics you need and write it in the subject's contract, since both are defensible and callers cannot infer it.

**Q: Why does a weak-reference listener registry silently drop lambda observers?**
**Short:** A lambda has no other strong reference, so a weak registry lets the collector reclaim it and the listener stops firing at an unpredictable time.
A: Because the only reference to `subject.addListener(e -> repaint())` is the weak one you just stored — the lambda is an anonymous object nobody else holds, so the next garbage collection reclaims it and notifications stop, at a moment that depends on heap pressure and is therefore unreproducible in tests. The same trap catches any inline anonymous class and, in JavaFX, bindings whose intermediate objects are only weakly held. Weak registries only work when the observer's lifetime is anchored elsewhere, typically because it is a field of a longer-lived object such as a view or controller. Either keep a strong field for every registered listener and detach it explicitly, or accept strong references plus a mandatory `detach()` in a `finally` or lifecycle hook — a weak registry that quietly stops working is worse than a leak, because a leak is at least visible in a heap dump.

**Q: How do you stop cascading updates from looping or from observing a half-updated state?**
**Short:** Update all subject state before notifying, and either guard against reentrancy or batch changes so observers never see an intermediate value.
A: Two separate problems, both caused by notifying too eagerly. Looping happens when observer B's reaction mutates subject A, which notifies B again; the defences are the same as in Mediator — suppress a notification when the value did not change, and add a reentrancy flag for genuine round trips. Observing a half-updated state, sometimes called a glitch, happens when a subject notifies after mutating field one but before mutating field two, so an observer that reads both sees an inconsistent pair, or when an observer derived from two subjects is notified twice per logical change and computes nonsense in between. The fixes are to complete all state changes before the notify call, and for multi-source dependencies to batch changes into one transaction that notifies once at commit, which is exactly what reactive frameworks buy you with their topological update ordering. Do not paper over it with an `if (updating) return;` at the top of every observer.

**Q: What is the backpressure risk in an asynchronous Observer, and how does the Flow API address it?**
**Short:** A slow observer behind an unbounded queue grows until the heap dies, which is why Flow makes the subscriber request n items.
A: If notifications are handed to an executor or queue so the subject never blocks, a subscriber that consumes slower than the subject produces makes that queue grow without bound until the process runs out of memory — and because the subject is decoupled, nothing signals the problem until the heap does. `java.util.concurrent.Flow` inverts this by making demand explicit: the subscriber calls `subscription.request(n)` and the publisher may only emit that many items, so the slowest consumer sets the pace. Without a reactive library the equivalent controls are a bounded queue plus an explicit overflow policy — block the producer, drop oldest, drop newest, or shed the subscriber — chosen per observer rather than globally. Always bound the queue and name the drop policy; an unbounded `LinkedBlockingQueue` in a notification path is a latent outage.

**Q: Why is registering an Observer from the Subject's constructor dangerous?**
**Short:** It publishes this before construction finishes, so another thread can call the observer's methods while final fields are still unset.
A: Because it lets `this` escape before the object is fully constructed: once the subject hands itself to a registry or an observer inside its own constructor, any other thread can reach a partially initialised object whose subclass fields and even `final` fields are not yet guaranteed visible. The same hazard applies in reverse — an observer that registers itself in its own constructor can receive an `update()` callback before its fields are assigned, and reads a null collaborator. It is also a subclass trap in a single thread: a superclass constructor that registers and fires a notification runs before the subclass constructor body, so the subclass observes itself in a zeroed state. Register after construction, either from a factory method that constructs and then subscribes, or from an explicit lifecycle hook such as Spring's `@PostConstruct`.

---

## Cross-Perspective: HLD Connections

**HLD View — Where Observer Appears in Distributed Systems**

- **Event-driven microservices** — Kafka, SNS/SQS, and RabbitMQ implement Observer at infrastructure scale. Services publish domain events (OrderPlaced, UserRegistered) without knowing who consumes them; consumers subscribe independently. This enables loose coupling and independent deployability.
- **Service health monitoring** — Health check systems observe service state. When a service's health check fails, observer subscribers (load balancer, alert manager, auto-scaler) react without the health check system knowing about each subscriber.
- **Config change propagation** — Distributed config systems (Consul, etcd, Spring Cloud Config) push config changes to all service instances as observer notifications. Services update their live config without restarting.
- **WebSocket / SSE push** — Real-time feeds (stock prices, sports scores, order tracking) subscribe clients as observers. When underlying data changes, all subscribed clients receive the push — Observer at the client-facing transport layer.

---

## 17. Best Practices

1. **Use `CopyOnWriteArrayList`** for the observer list to avoid `ConcurrentModificationException` when observers add/remove themselves during notification.

2. **Always provide `detach()`** and document that callers are responsible for calling it when an Observer goes out of scope.

3. **Use typed event objects** instead of a generic `update()` — `update(StockPriceChangedEvent event)` is far more descriptive and allows Observers to filter events.

4. **Check for value equality before notifying** — `if (!newValue.equals(this.state)) { this.state = newValue; notifyObservers(); }`.

5. **Consider weak references** for long-lived Subjects with short-lived Observers to mitigate lapsed listener leaks.

6. **Prefer Spring's `ApplicationEventPublisher`** or a reactive library (Project Reactor, RxJava 3) in production code over rolling your own Observer implementation. Guava's `EventBus` Javadoc recommends against using it for new code.

7. **Avoid notifying from a constructor** — Observers attached before the Subject is fully initialized may receive notifications in an inconsistent state.

8. **Document the notification contract** — specify which thread notifications occur on, the order guarantees (if any), and whether re-entrant calls are safe.

---

## 18. Technologies and Tools

| Technology | What it gives you | When to reach for it |
|-----------|-------------------|---------------------|
| Spring `ApplicationEventPublisher` + `@EventListener` | Container-managed observers with type-based dispatch, ordering via `@Order`, and `@Async` for off-thread delivery | The default inside a Spring application |
| `@TransactionalEventListener(phase = AFTER_COMMIT)` | Delivery deferred until the publishing transaction commits, so observers never react to work that gets rolled back | Any side effect (email, outbound message, cache invalidation) triggered by a database change |
| Guava `EventBus` / `AsyncEventBus` | A standalone bus with `@Subscribe` handlers and `DeadEvent` for events nobody listened to | Existing code that already uses it; Guava's Javadoc recommends against it for new code (no backpressure, reflection-based dispatch), so start new non-Spring code on Reactor, RxJava 3, or plain listener interfaces |
| `java.beans.PropertyChangeSupport` + `PropertyChangeListener` | The JDK's bound-property mechanism: add/remove listeners and fire only when the value actually changed | Fine-grained per-property notification on a mutable object |
| `java.util.concurrent.Flow` (JDK 9+) | The Reactive Streams contract in the JDK — `Publisher`, `Subscriber`, `Subscription.request(n)` — i.e. Observer with backpressure | A fast subject would otherwise overwhelm a slow observer |
| Project Reactor `Flux` / `Sinks`, RxJava 3 `Observable` / `Flowable` | Composable observation: filter, map, buffer, retry, and switch schedulers between subject and observer | Streams of events that need operators rather than a single callback |
| Apache Kafka / Redis Pub/Sub / AWS SNS | Cross-process observation with durability (Kafka) or fire-and-forget fan-out (Redis, SNS) | Observers live in other services |
| Micrometer `MeterRegistry` | Instrumentation of listener count and dispatch latency | Proving in production that a listener is slow or leaking |

Two things reliably go wrong. **Listener leaks**: a subject holding strong references keeps every registered observer alive, so a long-lived subject plus short-lived observers is a heap leak — deregister in the same scope you register, or hold `WeakReference`s. And **exception propagation**: a synchronous observer that throws will, by default, abort the subject's notify loop and every observer after it, so wrap each dispatch or hand delivery to an executor.
