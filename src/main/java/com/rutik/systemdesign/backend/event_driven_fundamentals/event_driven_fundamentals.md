# Event-Driven Fundamentals

> **See also:** [Kafka Deep Dive](../kafka_deep_dive/kafka_deep_dive.md) and [RabbitMQ Deep Dive](../rabbitmq_deep_dive/rabbitmq_deep_dive.md) for the two brokers; [Messaging Patterns](../messaging_patterns/messaging_patterns.md) for the outbox, the inbox, DLQs and schema evolution in practice.

---

## 1. Concept Overview

Event-driven architecture (EDA) is a software design paradigm in which system components communicate by producing and consuming events — records of things that have already happened. Rather than components calling each other directly (request/response), they emit facts into a shared channel and other components react to those facts independently.

EDA decouples producers from consumers in time, space, and logic. A producer does not know who will consume its event, when, or how many consumers exist. Consumers do not know who produced the event or why.

The paradigm encompasses three distinct message types — events, commands, and queries — each with different semantics, directional intent, and response expectations. Understanding the distinction is prerequisite to designing correct systems.

---

## 2. Intuition

One-line analogy: An event is a newspaper — printed once, read by anyone who picks it up, no response expected. A command is a work order — directed at a specific worker, execution expected. A query is a phone call asking for information — a response is mandatory.

Mental model: Think of events as immutable facts written in past tense. "OrderPlaced", "PaymentProcessed", "UserRegistered". They describe history. Commands are instructions: "PlaceOrder", "ProcessPayment", "RegisterUser". They describe intent.

Why it matters: Conflating events with commands leads to systems that are tightly coupled, brittle under failure, and hard to evolve. A system that treats "OrderPlaced" as a command directed at the inventory service is really synchronous RPC dressed up as messaging.

Key insight: Events transfer ownership of reaction to the consumer. The producer's responsibility ends at emission. This enables systems to scale independently, fail independently, and evolve independently.

---

## 3. Core Principles

**Events describe facts, not instructions.** An event records that something occurred. It carries no expectation of who responds, how quickly, or whether anyone responds at all.

**Commands have a single intended recipient.** A command is directed at a specific service or component. It may or may not be delivered via a message broker, but semantically it targets one handler.

**Queries expect a synchronous or asynchronous response.** Queries are read-only. They do not change state. CQS (Command-Query Separation) and CQRS (Command-Query Responsibility Segregation) formalize this separation at the method and architecture level respectively.

**Consumers are autonomous.** In a choreographed system, each consumer decides how to react to an event based on its own business logic. No central coordinator tells it what to do.

**Temporal decoupling enables resilience.** Because a producer emits and forgets, it does not block on consumer availability. A message broker buffers the event until the consumer is ready.

**Idempotency is mandatory.** Events may be delivered more than once (at-least-once delivery is the norm). Consumers must handle duplicate delivery without side effects.

**Schema evolution must be deliberate.** Events are contracts. Once published to other services, removing fields or changing types breaks consumers. Backward and forward compatibility must be planned from the start.

---

## 4. Types / Architectures / Strategies

### Message Types

**Event (Domain Event)**
- Past tense. Describes a state change that has already occurred within a bounded context.
- No expectation of response.
- Example: `OrderPlaced`, `InventoryReserved`, `PaymentFailed`
- Source of truth for choreography.

**Command**
- Imperative. Instructs a recipient to perform an action.
- Expects execution (and possibly a result event or response).
- Example: `PlaceOrder`, `ReserveInventory`, `ChargeCard`
- Used in orchestration sagas where an orchestrator directs participants.

**Query**
- Read-only request for data.
- Expects a data response.
- Example: `GetOrderById`, `ListUserOrders`
- In CQRS, queries are separated from the write model entirely.

### Event Taxonomy

**Domain Event**
- Internal to a bounded context.
- Rich with domain meaning.
- Never published externally in raw form — an integration event is derived from it.
- Example: `OrderAggregate` emits `OrderPlacedDomainEvent` internally.

**Integration Event**
- Published across bounded context or service boundaries.
- Deliberately designed for external consumers.
- Versioned and schema-stable.
- Example: `OrderPlacedIntegrationEvent` published to Kafka topic `orders.placed`.

**Notification Event (Thin Event)**
- Contains only identifiers, no payload data.
- Consumer must call back to the producer to fetch the current state.
- Advantage: no stale data in event, consumer always gets latest state.
- Disadvantage: introduces coupling back to producer API, chattier.
- Example: `{ "eventType": "OrderUpdated", "orderId": "abc-123" }`

**Event-Carried State Transfer (ECST)**
- Contains full current state of the aggregate at the time of the event.
- Consumer does not need to call back to producer.
- Advantage: fully decoupled, consumer can build its own projection.
- Disadvantage: large payloads, stale state if consumer is slow to process.
- Example: `OrderPlacedEvent` with all order fields, line items, addresses.

### Interaction Patterns

**Choreography**
- Services react to events autonomously.
- No central coordinator.
- Each service subscribes to relevant topics and decides its own reaction.
- Advantages: simple for small flows, no single point of failure.
- Disadvantages: hard to trace end-to-end flow, business logic scattered across services.

**Orchestration**
- A central Saga Orchestrator (or Process Manager) coordinates the flow.
- Orchestrator sends commands to participants and listens for response events.
- Advantages: centralized business logic, easy to trace, compensations explicit.
- Disadvantages: orchestrator is a coordination bottleneck, potential single point of failure if not distributed.

---

## 5. Architecture Diagrams

### Events vs Commands vs Queries

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph EV["Events (no response expected)"]
        P(["Producer"]) -->|"event"| BR1("Broker")
        BR1 -->|"event"| CA(["Consumer A"])
        BR1 -->|"event"| CB(["Consumer B"])
        BR1 -.->|"event"| CC(["Consumer C<br/>(may not exist yet)"])
    end

    subgraph CM["Commands (single recipient)"]
        ORC(["Orchestrator"]) -->|"command"| BR2("Broker")
        BR2 -->|"command"| TS(["Target Service"])
        TS -.->|"response event"| ORC
    end

    subgraph QR["Queries (response mandatory)"]
        CL(["Client"]) -->|"query"| QS(["Query Service"])
        QS -.->|"response data"| CL
    end

    class P,CL io
    class BR1,BR2,QS base
    class CA,CB,CC req
    class ORC mathOp
    class TS train
```

Events broadcast to every subscriber with no response expected — a Consumer C that may not exist yet can still be added later without touching the producer; commands target exactly one recipient and expect execution; queries are point-to-point and always return data.

### Choreography vs Orchestration

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    BK1@{ icon: "logos:kafka", form: "square", label: "Kafka", pos: "b", h: 44 }

    subgraph CHORO["Choreography (no service knows the others)"]
        OS(["Order Svc"]) -->|"OrderPlaced"| BK1
        BK1 -->|"OrderPlaced"| IV1(["Inventory Svc"])
        BK1 -->|"OrderPlaced"| PV1(["Payment Svc"])
        IV1 -.->|"InventoryReserved"| BK1
        PV1 -.->|"PaymentCharged"| BK1
    end

    subgraph ORCH["Orchestration (central coordinator)"]
        SO(["Order Saga<br/>Orchestrator"]) -->|"ReserveInventory cmd"| IV2(["Inventory Svc"])
        IV2 -.->|"InventoryReserved event"| BK2("Broker")
        BK2 -.->|"InventoryReserved event"| SO
        SO -->|"ChargeCard cmd"| PV2(["Payment Svc"])
        PV2 -.->|"PaymentCharged event"| BK2
        BK2 -.->|"PaymentCharged event"| SO
    end

    class OS io
    class BK2 base
    class IV1,PV1 req
    class SO mathOp
    class IV2,PV2 train
```

Choreography fans the same event out to every subscriber and no service is aware of the others; orchestration centralizes the flow behind a saga orchestrator that issues commands and blocks on response events, trading autonomy for one place to see the full saga state.

### Event Envelope Structure

```
┌──────────────────────────────────────────────────────────┐
│                     EVENT ENVELOPE                       │
├──────────────────────────────────────────────────────────┤
│ eventId       : UUID (globally unique)                   │
│ eventType     : "com.example.order.OrderPlaced"          │
│ occurredOn    : ISO-8601 timestamp (UTC)                 │
│ aggregateId   : "order-abc-123"                          │
│ aggregateType : "Order"                                  │
│ version       : 1                                        │
│ correlationId : trace ID spanning the whole flow         │
│ causationId   : eventId of the event that caused this    │
├──────────────────────────────────────────────────────────┤
│ payload       : { domain-specific fields }               │
└──────────────────────────────────────────────────────────┘
```

### Event Storming Legend

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph LG["Sticky Note Legend"]
        L1(["Orange<br/>Domain Event"])
        L2(["Blue<br/>Command"])
        L3(["Big Yellow<br/>Aggregate"])
        L4(["Lilac<br/>Policy"])
        L5(["Wide Pink<br/>External System"])
    end

    subgraph TL["Timeline Example"]
        E1(["UserRegistered"]) --> C1(["SendWelcomeEmail cmd"]) --> A1(["Email Aggregate"])
        P1{"When UserRegistered<br/>THEN SendWelcomeEmail"} -.-> C1
    end

    class L1,E1 mathOp
    class L2,C1 io
    class L3,A1 base
    class L4,P1 frozen
    class L5 lossN
```

The legend follows Brandolini's official EventStorming palette (orange domain event, blue command, big yellow aggregate, lilac policy, wide pink external system), and those colors carry straight into the timeline: the orange UserRegistered domain event triggers the blue SendWelcomeEmail command under a lilac policy rule, landing on the yellow Email aggregate.

---

## 6. How It Works — Detailed Mechanics

### Event Envelope in Java

```java
public class EventEnvelope<T> {
    private final String eventId;          // UUID.randomUUID().toString()
    private final String eventType;        // "com.example.order.OrderPlaced"
    private final Instant occurredOn;      // Instant.now() — UTC
    private final String aggregateId;      // business identifier
    private final String aggregateType;    // "Order"
    private final int version;             // schema version, starts at 1
    private final String correlationId;    // MDC trace ID
    private final String causationId;      // eventId of triggering event
    private final T payload;

    // immutable — all fields set via constructor, no setters
    public EventEnvelope(String eventType, String aggregateId,
                         String aggregateType, int version,
                         String correlationId, String causationId,
                         T payload) {
        this.eventId = UUID.randomUUID().toString();
        this.occurredOn = Instant.now();
        this.eventType = Objects.requireNonNull(eventType);
        this.aggregateId = Objects.requireNonNull(aggregateId);
        this.aggregateType = Objects.requireNonNull(aggregateType);
        this.version = version;
        this.correlationId = correlationId;
        this.causationId = causationId;
        this.payload = Objects.requireNonNull(payload);
    }
}
```

### Domain Event vs Integration Event Separation

```java
// DOMAIN EVENT — internal to bounded context, rich
public class OrderPlacedDomainEvent {
    private final Order order;           // full aggregate reference
    private final User user;             // related aggregate reference
    // ... used only within the Order bounded context
}

// INTEGRATION EVENT — published externally, deliberately thin
public class OrderPlacedIntegrationEvent {
    private final String orderId;
    private final String customerId;
    private final BigDecimal totalAmount;
    private final String currency;
    private final List<OrderItemDto> items;  // DTOs, not domain objects
    private final Instant placedAt;
    // schema version explicitly managed
    private final int schemaVersion = 1;
}
```

### Choreography: Simple Order Flow

```java
// Inventory Service — subscribes autonomously, no knowledge of who published
@KafkaListener(topics = "orders.placed", groupId = "inventory-service")
public void onOrderPlaced(OrderPlacedIntegrationEvent event) {
    inventoryService.reserve(event.getOrderId(), event.getItems());
    // publishes InventoryReservedEvent or InventoryFailedEvent
    eventPublisher.publish(new InventoryReservedEvent(event.getOrderId()));
}

// Payment Service — also subscribes, fully independent
@KafkaListener(topics = "orders.placed", groupId = "payment-service")
public void onOrderPlaced(OrderPlacedIntegrationEvent event) {
    // payment service reacts independently — no coupling to inventory
    paymentService.initiatePayment(event.getOrderId(), event.getTotalAmount());
}
```

### Backward and Forward Compatibility

```
BACKWARD COMPATIBILITY (new schema can read data written with old schema)
  Old schema:  { "orderId": "123", "amount": 100 }
  New schema:  { "orderId": "123", "amount": 100, "currency": "USD" }  ← added with default
  Rule: you may add optional fields with defaults and delete fields.
        Deploy consumers first (Schema Registry default mode).

FORWARD COMPATIBILITY (old schema can read data written with new schema)
  New schema produces: { "orderId": "123", "amount": 100, "currency": "USD", "region": "US" }
  Old consumer reads:  { "orderId": "123", "amount": 100 }  ← ignores unknown "region" field
  Rule: consumers must tolerate and IGNORE unknown fields.
        Never delete a field that has no default. Deploy producers first.

FULL COMPATIBILITY (both directions)
  Rule: add or delete only optional fields with defaults.
        Producers and consumers can deploy in any order.
```

```java
// Jackson configuration for forward compatibility (ignore unknown fields)
@JsonIgnoreProperties(ignoreUnknown = true)
public class OrderPlacedIntegrationEvent {
    private String orderId;
    private BigDecimal amount;
    // new field added by producer — old consumers won't break
    // private String currency;  // old consumers just ignore this
}
```

### Documenting the Contract — AsyncAPI 3.1

Compatibility rules only bind if the contract is written down somewhere a machine can check.
[API Contracts & Schema Governance](../api_contracts_and_schema_governance/api_contracts_and_schema_governance.md)
owns AsyncAPI and the CI gates that check it; this section gives the event-side summary.
OpenAPI describes a request/response API; **AsyncAPI** is its event-driven counterpart, and the
current release is **3.1.0** (2026-01-31), a non-breaking minor over 3.0.0 whose one specification
change is a **ROS 2 protocol binding**. The version to know is 3.0, because that is where the
model changed: **channels, operations and messages became three separate things**. In 2.x a
channel carried `publish`/`subscribe` verbs, which were chronically ambiguous — "publish" meant the
opposite thing depending on whether you were the application or its client. In 3.x a channel is
just an address, and an `operation` states, from the documented application's point of view,
whether it `send`s or `receive`s over it.

```yaml
asyncapi: 3.1.0
info:
  title: Order Service
  version: 1.4.0

servers:
  production:
    host: kafka.internal:9092
    protocol: kafka

channels:                                     # a channel is an ADDRESS, no verb
  orderPlaced:
    address: orders.placed.v1
    messages:
      OrderPlaced:
        $ref: '#/components/messages/OrderPlaced'
    bindings:
      kafka:
        partitions: 24
        replicas: 3

operations:                                   # the verb lives HERE, from the app's viewpoint
  publishOrderPlaced:
    action: send                              # this application SENDS on that channel
    channel:
      $ref: '#/channels/orderPlaced'

components:
  messages:
    OrderPlaced:
      contentType: application/json
      headers:
        type: object
        properties:
          correlationId: { type: string, format: uuid }
      payload:
        $ref: '#/components/schemas/OrderPlacedPayload'
  schemas:
    OrderPlacedPayload:
      type: object
      required: [eventId, eventType, occurredAt, orderId, amount]
      properties:
        eventId:    { type: string, format: uuid }
        eventType:  { type: string, const: OrderPlaced }
        occurredAt: { type: string, format: date-time }
        orderId:    { type: string }
        amount:     { type: number }
        currency:   { type: string, default: USD }   # added later, with a default -> BACKWARD-compatible
```

The reason to write this rather than a wiki page is that it is **checkable**: `spectral lint`
enforces house rules over it, and the same additive-only discipline above becomes a CI gate
instead of a code-review convention. The trap to avoid is generating the document from your
producer's classes and calling it a contract — a generated spec describes what one implementation
currently does, which is precisely the thing that drifts; the contract is the input to the
producer, not its output.

### Event Storming Process

```
1. CHAOTIC EXPLORATION (60 min)
   - Everyone writes Domain Events on orange stickies (past tense, verb-noun)
   - No discussion, no order, just dump all events onto the wall
   - "OrderPlaced", "PaymentFailed", "ItemShipped", "AccountBlocked"

2. ENFORCE THE TIMELINE (30 min)
   - Arrange events left-to-right in rough chronological order
   - Identify parallel flows (multiple columns)
   - Surface duplicates and synonyms

3. MARK PAIN POINTS (15 min)
   - Hot spots: neon-pink stickies turned 45 degrees, placed on events that are
     unclear, controversial, or problematic
   - These are the most valuable discovery points

4. ADD COMMANDS (30 min)
   - Blue stickies: what triggered each event?
   - PlaceOrder → OrderPlaced
   - ProcessPayment → PaymentProcessed or PaymentFailed

5. ADD AGGREGATES (20 min)
   - Big yellow stickies: group commands and events by the aggregate that owns them
   - Order aggregate owns: PlaceOrder, ConfirmOrder, CancelOrder

6. ADD POLICIES (20 min)
   - Lilac stickies: "When [event] THEN [command]" — automation rules
   - "When PaymentFailed THEN NotifyCustomer"
   - "When InventoryReserved AND PaymentCharged THEN ShipOrder"

7. ADD EXTERNAL SYSTEMS (15 min)
   - Wide pink stickies: external systems that trigger commands or receive events
   - "Stripe" → PaymentCharged event
   - "SendGrid" receives NotifyCustomer command
```

---

## 7. Real-World Examples

**Netflix — orchestration, adopted precisely because choreography stopped scaling**: Netflix built and open-sourced Conductor, a microservices orchestration engine, for its content pipeline. The engineering blog is explicit about the motivation: "With peer to peer task choreography, we found it was harder to scale with growing business needs and complexities. Pub/sub model worked for simplest of the flows, but quickly highlighted some of the issues associated with the approach" — process flows embedded in the code of multiple applications, tight coupling around input/output and SLAs, and no systematic visibility into a flow's completion status. The workflows it lists as orchestrated include studio partner integration and IMF content ingestion, setting up new titles, and content ingestion, encoding, and deployment to CDN. Treat this as the counter-example to assuming a large event-driven shop must be choreographed end to end. (Netflix archived the Conductor OSS repository in December 2023; the community `conductor-oss` fork continues development.)

**Uber — durable orchestration for long-running workflows**: Uber built Cadence, a distributed, durable workflow orchestration engine, and open-sourced it in 2017 (v1.0 announced June 2023). Uber describes it as powering over 1,000 services across T0 to T5 criticality tiers, for long-running workflows, microservice orchestration, batch processing, distributed cron, data pipelines, and model training. Multi-step flows with compensation — sign-up, order fulfillment — are the shape an orchestrator suits; real-time ride matching (DISCO) is a matching service, not a saga.

**Event-Carried State Transfer as a pattern**: Martin Fowler defines ECST as the pattern that "shows up when you want to update clients of a system in such a way that they don't need to contact the source system in order to do further work". The stated benefits are resilience (recipients keep working when the source is unavailable), lower latency, and reduced load on the source; the stated costs are "lots of data schlepped around and lots of copies" plus more complexity on the receiver, which now maintains its own state. A fulfillment pipeline is the canonical illustration: order events carry full item details, shipping addresses, and pricing so warehouse, logistics, and notification services can build their own projections — this is a worked example of the pattern, not a description of any specific company's internal design.

**Zalando — choreography, and the honest asymmetry in this section**: Zalando's engineering blog describes building its Fashion Platform event-first rather than as request/response services, with no coordinator in the loop: the shift is "from a top-down, request oriented system to one where data flows from the bottom up, with changes to data causing new snapshot events to be published", so that "clients requiring the data in question can process it appropriately for their own needs, at their own pace". Notice what is being choreographed, though — data distribution, not a multi-step business transaction with compensations. That distinction is worth sitting with, because it explains why the two examples above are both orchestrators. Choreography at scale is real and common, but it leaves behind no engine to open-source and no state machine to draw, so it is systematically under-represented in public engineering writing. Do not read the shortage of write-ups as evidence that nobody does it.

**Capital One — event storming for service decomposition**: Andrew Bonham (Distinguished Engineer, Capital One) documented using event storming to decompose a monolith into microservices, published on the Capital One Tech blog in November 2019. The method identifies bounded contexts — clusters of related events — as the basis for service boundaries, on the principle "if it changes together it should go together"; a shift in the language used between event clusters signals a different bounded context, and therefore a different service.

---

## 8. Tradeoffs

| Dimension | Choreography | Orchestration |
|-----------|-------------|---------------|
| Coupling | Low — services don't know each other | Medium — orchestrator knows all participants |
| Traceability | Difficult — flow spans many services | Easy — one place to see full saga state |
| Coordination failure | Distributed — no single point | Orchestrator is a single coordination concern |
| Business logic location | Scattered across consumers | Centralized in orchestrator |
| Suitable for | Simple, stable flows (3 services) | Complex flows with many compensations |
| Testing | Hard to test end-to-end | Easier — test orchestrator directly |

| Event Type | Data in Payload | Consumer Coupling | Staleness Risk |
|------------|-----------------|-------------------|----------------|
| Notification (thin) | ID only | High (must call back) | None |
| Domain event | Rich domain data | Low | Low (immediate) |
| ECST (fat event) | Full state | Very low | Medium (consumer lag) |

```mermaid
quadrantChart
    title Event Type Tradeoff Space
    x-axis Thin Payload --> Fat Payload
    y-axis Low Coupling --> High Coupling
    quadrant-1 Fat and tightly coupled
    quadrant-2 Thin and tightly coupled
    quadrant-3 Thin and loosely coupled
    quadrant-4 Fat and loosely coupled
    Notification: [0.12, 0.85]
    Domain Event: [0.48, 0.32]
    ECST: [0.85, 0.08]
```

Payload size and consumer coupling move in opposite directions: thin notification events keep consumers coupled to the producer's API (a call-back is mandatory), while fat ECST events decouple consumers at the cost of larger, staler payloads — domain events sit in between.

| Message Type | Direction | Response Expected | State Change |
|--------------|-----------|-------------------|--------------|
| Event | Broadcast | No | Already happened |
| Command | Targeted | Execution | Requested |
| Query | Point-to-point | Data | No |

---

## 9. When to Use / When NOT to Use

**Use event-driven architecture when:**
- Services need to be independently deployable and scalable.
- Multiple downstream systems must react to the same business fact.
- You need an audit log of all state changes.
- You want to decouple the rate of production from the rate of consumption.
- Business processes naturally model as workflows with long-running compensation.

**Do NOT use event-driven architecture when:**
- You need a synchronous response within the same user request (use request/response).
- Your flow has only two services and will never grow (synchronous HTTP is simpler).
- The team lacks experience with eventual consistency and will not invest in observability (distributed tracing, consumer lag monitoring).
- Transactions must be strictly serializable across services (EDA does not provide this — use a monolith or a distributed transaction protocol with full understanding of its costs).
- The problem is simple CRUD with no real domain logic (event sourcing CQRS on a to-do app is massive accidental complexity).

**Use choreography when:**
- The flow has 2–3 services and is well-understood and stable.
- You want maximum autonomy and fault tolerance.
- You can invest in distributed tracing (Jaeger, Zipkin) to recover observability.

**Use orchestration when:**
- The flow spans 5+ services.
- Compensation logic is complex.
- Business requirements demand a clear audit of saga progress.
- Regulatory compliance requires explicit workflow state storage.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q{"How many services<br/>react to the flow"} -->|"2-3, stable"| CHO(["Choreography"])
    Q -->|"4-5, still growing"| WARN{"Tipping point:<br/>refactor before it grows"}
    Q -->|"5+, complex<br/>compensations"| ORC(["Orchestration"])
    WARN -.-> ORC

    class Q mathOp
    class CHO train
    class WARN lossN
    class ORC base
```

Service count is the practical signal for picking a pattern: 2-3 stable services favor choreography, 5+ services with real compensation logic favor orchestration, and 4-5 growing services is the tipping point Pitfall 4 warns about — refactor before the flow becomes unreadable.

---

## 10. Common Pitfalls

The incidents below are anonymized illustrative composites of recurring failure patterns, not citable public post-mortems; the failure mechanism in each is the part to learn, not the specific figures.

**Pitfall 1 — Commands disguised as events.**
A team named their Kafka messages "PlaceOrderEvent" and "SendEmailEvent". These are commands, not events. Consumers treated them as facts and did not validate pre-conditions. Result: emails were sent for orders that were subsequently rejected in the same millisecond by a validation race. Fix: events describe what happened; validate invariants before emitting.

**Pitfall 2 — Fat events with stale data causing ghost writes.**
A logistics team published ECST events containing full order state including the shipping address. The notification service consumed events asynchronously with up to 30 seconds of lag. In that window, the customer updated the shipping address. The notification service sent a confirmation email with the old address. Fix: for address-critical flows, use notification events and fetch current state, or use optimistic locking with event timestamps to detect staleness.

**Pitfall 3 — Missing correlationId / causationId.**
An e-commerce platform had a production incident where a payment was charged twice. The investigation required reconstructing which `OrderPlaced` event triggered which `ChargeCard` command. Without correlationId and causationId in the event envelope, the tracing was impossible. The incident took 6 hours to diagnose. Fix: always propagate correlationId from the triggering context; set causationId to the eventId of the parent event.

**Pitfall 4 — Choreography spaghetti in complex flows.**
A team started with a choreographed flow of 3 services. Over 18 months it grew to 11 services. Each service subscribed to 4–6 topics. No engineer could draw the complete flow from memory. When a business rule changed, 4 different services needed updating with no single place to reason about correctness. Fix: refactor complex choreographed flows into orchestrated sagas once the number of participants exceeds 4–5.

**Pitfall 5 — No dead-letter handling.**
A team deployed consumers with no DLQ configuration. When a downstream database went down, consumers threw exceptions and auto-committed offsets anyway (misconfigured). 4,000 events were silently dropped. Fix: never auto-commit until processing succeeds. Always configure DLQ for failed messages.

**Pitfall 6 — Schema changes without backward compatibility.**
A producer team renamed the field `customerId` to `userId` in an integration event. They versioned the Avro schema but forgot to check BACKWARD compatibility in Schema Registry. Old consumer versions broke immediately on deploy. Fix: enforce Schema Registry compatibility checks in CI/CD pipeline before any schema change is merged.

---

## 11. Technologies and Tools

**Message Brokers**
- **Apache Kafka** — high-throughput, durable, replay-capable. De facto standard for integration events at scale. KRaft (Kafka's own Raft-based metadata quorum) removes the ZooKeeper dependency: production-ready for new clusters since 3.3, and the ONLY supported mode since Kafka 4.0 (18 March 2025), which shipped without ZooKeeper entirely. A 3.x cluster must migrate to KRaft on 3.9 before it can upgrade to 4.x.
- **RabbitMQ** — smart broker with routing, exchange types (direct, topic, fanout, headers). Better for complex routing logic. Classic and quorum queues are destructive-read (a consumed message is gone), but stream queues, added in RabbitMQ 3.9, are an append-only log with non-destructive consumption: consumers attach at an absolute offset or a timestamp and can re-read the same data, so replay is available if you choose that queue type.
- **AWS SQS**, **AWS SNS** — managed and serverless: SQS for point-to-point queuing, SNS for fan-out. Neither offers Kafka-style consumer groups. SQS has no replay — a message is gone once deleted. SNS replay exists only for FIFO topics with an archive policy (retention 1 to 365 days, launched October 2023); a subscriber then sets a replay policy over a start/end point in that archive.
- **EventBridge** — AWS event bus with schema registry, archive, replay, and cross-account routing.
- **Apache Pulsar** — multi-tenant, geo-replication, tiered storage. Suitable for multi-region event streaming.

**Schema Management**
- **Confluent Schema Registry** — Avro, Protobuf, JSON Schema. Compatibility modes: BACKWARD (the default), BACKWARD_TRANSITIVE, FORWARD, FORWARD_TRANSITIVE, FULL, FULL_TRANSITIVE, NONE. The non-transitive modes check a new schema only against the latest registered version; the `_TRANSITIVE` variants check it against every previous version.
- **AWS Glue Schema Registry** — managed schema registry for AWS ecosystem.
- **AsyncAPI** — the specification for documenting event-driven APIs; current release **3.1.0** (2026-01-31). Since 3.0 a channel is an address and the `send`/`receive` verb lives on an `operation`, removing 2.x's `publish`/`subscribe` ambiguity. Bindings exist for Kafka, AMQP, MQTT, WebSocket, NATS and (new in 3.1.0) ROS 2.
- **Spectral** — lints OpenAPI *and* AsyncAPI documents against a ruleset you own, so the additive-only compatibility rules above become a CI gate rather than a review convention.
- **CloudEvents** — CNCF specification for a vendor-neutral event envelope (`id`, `source`, `specversion`, `type`, plus optional `subject`, `time`, `datacontenttype`), with defined bindings for HTTP, Kafka, AMQP and MQTT. Use it when events cross an organisational or vendor boundary and the envelope has to survive a broker change; a bespoke envelope is fine inside one system you own end to end.

**Event Storming**
- **Collaboration boards:** **Miro**, **MURAL** — remote boards for digital event storming.
- Physical sticky notes, preferred by co-located teams for tactile engagement.
- Alberto Brandolini's original methodology documentation lives at eventstorming.com.

**Observability**
- **Tracing:** **Jaeger**, **Zipkin** — propagate the correlationId as the trace ID.
- **Consumer lag:** **Confluent Control Center**, **Kafdrop**.
- **Dashboards:** **Datadog**, **Grafana** — consumer lag, DLQ depth, event processing latency.

**Frameworks**
- **Axon Framework** — Java framework for event-driven microservices, CQRS, event sourcing.
- **Spring Cloud Stream** — abstraction over Kafka/RabbitMQ with binder model.
- **MassTransit** — .NET saga orchestration and choreography with RabbitMQ/Azure Service Bus.

---

## 12. Interview Questions with Answers

**Q: What is the difference between an event, a command, and a query?**
**Short:** Events are past-tense facts with no fixed recipient, commands target one service, and queries return data without changing state.

An event is a record of something that has already happened — it is past tense, has no single intended recipient, and expects no response. A command is an instruction directed at a specific service — it expects execution. A query is a read-only request for data — it expects a data response and must not change state. This distinction is the foundation of CQS (Command-Query Separation) at the method level and CQRS at the architectural level.

**Q: What are the four types of events in event taxonomy?**
**Short:** Domain, integration, notification, and event-carried state transfer events differ by scope and payload richness.

Domain events are internal to a bounded context and carry rich domain meaning. Integration events are published across service boundaries and are deliberately schema-stable for external consumers. Notification events (thin events) carry only identifiers and require consumers to call back for current state. Event-Carried State Transfer events carry the full current state of the aggregate and eliminate the need to call back, at the cost of larger payloads and potential staleness under consumer lag.

**Q: What is the difference between choreography and orchestration?**
**Short:** Choreography has services react to events autonomously with no coordinator, while orchestration uses a central saga to direct participants via commands.

In choreography, services react autonomously to events with no central coordinator — each service subscribes to relevant topics and decides its reaction independently. In orchestration, a central saga orchestrator sends commands to participant services and listens for response events to drive the flow forward. Choreography is simpler for small stable flows; orchestration is preferable for complex multi-step flows where compensation logic is significant and traceability is required.

**Q: What fields must an event envelope contain?**
**Short:** An event envelope needs eventId, eventType, occurredOn, aggregateId, aggregateType, version, correlationId, causationId, and payload.

An envelope must carry an identity, a type, a timestamp, the subject aggregate, a schema version, the causal trace fields, and the payload. Concretely: eventId (UUID, used for deduplication), eventType (fully qualified string), occurredOn (UTC timestamp), aggregateId (the business identifier of the aggregate that changed), aggregateType, version (schema version), correlationId (trace ID spanning the entire distributed flow), causationId (eventId of the event that caused this one to be emitted), and payload (domain-specific content). The correlationId and causationId are frequently omitted in early implementations and cause severe debugging pain in production incidents.

**Q: Why must event consumers tolerate unknown fields?**
**Short:** Tolerating unknown fields preserves forward compatibility so old consumers keep working after producers add new fields.

This is the principle of forward compatibility. When a producer adds a new field to an event schema, old consumers that have not yet been deployed with the new schema must not break. Jackson's `@JsonIgnoreProperties(ignoreUnknown = true)` and Avro's schema evolution rules both support this. If consumers throw on unknown fields, every schema change requires coordinated simultaneous deployment of all consumers before the producer, which defeats the purpose of decoupled services.

**Q: What is the difference between backward and forward schema compatibility?**
**Short:** Backward lets a consumer on the new schema read old data, so consumers deploy first; forward lets an old consumer read new data, so producers deploy first.

Backward compatibility means the new version of a schema can read data written with the old schema. In Confluent Schema Registry, BACKWARD allows you to delete fields and to add optional fields with defaults, and you deploy consumers before producers. Forward compatibility means the old version of a schema can read data written with the new schema, achieved because consumers ignore unknown fields. FORWARD allows you to add fields and to delete only optional fields, and you deploy producers first. Full compatibility (FULL mode in Schema Registry) requires both, so you can add or delete only optional fields with defaults, and producers and consumers can deploy in any order. In practice, use BACKWARD (the registry default) when you control the rollout and deploy consumers first, and use FULL for an integration event whose producers and consumers deploy in no fixed order.

**Q: What is event storming and when do you use it?**
**Short:** Event storming is a collaborative workshop where teams map domain events on a timeline using color-coded sticky notes.

Event storming is a collaborative workshop technique invented by Alberto Brandolini where business and technical stakeholders collaboratively map domain events on a timeline using color-coded sticky notes. The official palette is orange for domain events, blue for commands, big yellow for aggregates, lilac for policies, wide pink for external systems, green for read models, small yellow for actors, and neon pink for hot spots. It is used when designing new services, decomposing a monolith, or aligning business and technical understanding of a complex domain. A well-run event storming session can surface bounded context boundaries and aggregate designs in a day that would take weeks of documentation-only analysis.

**Q: What is the notification event pattern and when should you use it over ECST?**
**Short:** A notification event carries only an identifier and forces the consumer to call back for the current state, unlike a full ECST payload.

A notification event carries only the aggregate identifier (and event type), no payload data. The consumer must call back to the producer's API to fetch current state. Use it when the consumer always needs the absolute latest state (not the state at the time of the event), when events are high-frequency and payload size matters, or when multiple events for the same aggregate may be batched and only the final state matters. Use ECST (Event-Carried State Transfer) when you want maximum consumer autonomy and can tolerate slight staleness.

**Q: How do you handle long-running choreographed flows that span many services?**
**Short:** Add a process manager that tracks flow state via events, or refactor to an orchestrated saga once participants exceed 4 to 5 services.

You add a Process Manager (also called a Saga) that listens to events and tracks the overall flow state, but still communicates via events rather than direct commands. At the point where a choreographed flow has grown beyond 4–5 services, the alternative is to refactor to an orchestrated saga with an explicit state machine. The key signal is when engineers can no longer confidently describe the full flow without reading multiple codebases — that is the tipping point for orchestration.

**Q: What is the causationId and why is it important?**
**Short:** The causationId is the eventId of the event that triggered the current one, forming a traceable causal chain.

The causationId is the eventId of the event that caused the current event to be emitted. It creates a causal chain: `UserRegistered` (causationId: null) → `WelcomeEmailSent` (causationId: UserRegistered.eventId) → `EmailDeliveryConfirmed` (causationId: WelcomeEmailSent.eventId). Combined with correlationId (which spans the entire flow), this allows you to reconstruct exactly what happened and why during incident investigation. Without causationId, you know what happened but not why.

**Q: How do you trace an end-to-end event flow in a choreographed system?**
**Short:** Propagate the correlationId as the distributed trace ID so tools like Jaeger can reconstruct the entire flow across services.

Inject the correlationId as the distributed trace ID in every event envelope. Configure your message consumers to extract the correlationId and set it as the active span in your distributed tracing system (Jaeger, Zipkin, OpenTelemetry). All log statements, database queries, and outgoing events in that consumer execution are tagged with the same correlationId. In Jaeger, you can then search by correlationId and see the entire trace spanning all services, topics, and time delays.

**Q: What is the risk of publishing domain events as integration events directly?**
**Short:** Publishing domain events directly as integration events couples external consumers to internal models that change frequently.

Domain events are optimized for internal bounded context semantics. They may reference domain objects, use internal identifiers, carry fields meaningful only within the context, or change structure frequently as the domain evolves. Publishing them directly to external consumers creates tight coupling between your internal model and external contracts. The fix is the anti-corruption layer: internal domain events are translated to explicitly versioned, deliberately designed integration events at the boundary of the context.

**Q: How do you decide event granularity — fine-grained vs coarse-grained events?**
**Short:** Fine-grained events give consumers precise reactions at the cost of volume, while coarse-grained events simplify consumption but waste processing.

Fine-grained events (`OrderItemAdded`, `ShippingAddressUpdated`) give consumers maximum flexibility to react only to what changed, but increase event volume and complexity. Coarse-grained events (`OrderUpdated` carrying full state) are simpler to consume but trigger unnecessary processing when consumers only care about specific changes. The rule of thumb: use fine-grained events for high-value business facts that many consumers react to differently; use coarse-grained ECST events when most consumers need the full state anyway.

**Q: What is the difference between a policy and a reaction in event storming?**
**Short:** A policy is a business automation rule pairing an event with a command, while a reaction is its technical implementation in consumer code.

A policy (lilac sticky) is an automation rule: "When [event] THEN [command]". It is a business rule, not a technical one. "When PaymentFailed THEN NotifyCustomer AND CancelOrder." A reaction is the technical implementation of a policy — the consumer code that executes when the event arrives. The distinction matters in event storming because policies belong on the business level and should be validated with domain experts, not assumed by engineers.

**Q: How does CQRS relate to events, commands, and queries?**
**Short:** CQRS routes commands to a write model that emits events, which projectors use to build read models that serve queries.

CQRS separates the write model (command side) from the read model (query side) at the architectural level. Commands flow to the write model which validates business invariants, changes state, and emits domain events. Those events are consumed by projectors that build denormalized read models optimized for specific query patterns. Queries flow only to the read models and never touch the write model. This enables the write side to be strongly consistent and the read side to be eventually consistent, independently scalable, and freely denormalized.

**Q: How do you document an event-driven API so consumers can build against it without reading your producer's code?**
**Short:** Write an AsyncAPI document — the event-driven counterpart to OpenAPI — describing channels, operations and message schemas, and lint it in CI.

Write an AsyncAPI document and treat it the way you treat an OpenAPI document: as the input to the producer, not a report generated from it. The current release is 3.1.0 (31 January 2026), a non-breaking minor over 3.0.0 whose only specification change is a ROS 2 protocol binding. The version worth understanding is 3.0, because that is where the model changed: channels, operations and messages became three separate objects. In 2.x a channel carried `publish`/`subscribe` verbs and they were chronically ambiguous, since "publish" meant the opposite thing depending on whether you were reading as the application or as its client; in 3.x a channel is only an address, and an `operation` declares `send` or `receive` from the documented application's point of view, which removes the ambiguity entirely. The payoff is that the document is machine-checkable — `spectral lint` runs over AsyncAPI as well as OpenAPI, so your additive-only compatibility discipline becomes a CI gate instead of a code-review habit. The trap is generating the spec from your producer's classes and calling it a contract: a generated document describes what one implementation happens to do today, which is exactly the thing that drifts.

**Q: Your events cross into a partner's system and you may swap brokers next year. What should the envelope look like?**
**Short:** Use the CNCF CloudEvents envelope, whose required attributes and per-protocol bindings survive a broker change and are understood outside your organisation.

Use CloudEvents, the CNCF specification for a vendor-neutral event envelope, rather than the bespoke envelope you would design for internal use. It defines four required attributes — `id`, `source`, `specversion` and `type` — plus optional ones including `subject`, `time` and `datacontenttype`, and, crucially, defines **bindings** that say exactly how those attributes map onto HTTP headers, Kafka record headers, AMQP properties and MQTT, in both structured mode (envelope inside the body) and binary mode (attributes in headers, payload untouched). That binding layer is what makes it worth the ceremony: the same event survives a move from Kafka to an HTTP push or to a managed bus without every consumer rewriting its parsing. The `source` + `id` pair is also the natural idempotency key, which saves your partner from inventing one. Do not adopt it reflexively for events that never leave a system you own end to end — there the envelope is pure overhead and a domain-shaped envelope reads better. The rule is the boundary: the moment another organisation or another vendor's broker is on the far side, standardise the envelope.

---

## 13. Best Practices

- **Name events in past tense**: `OrderPlaced` not `PlaceOrder`. Past tense signals a fact; imperative signals a command. This single naming rule prevents the most common confusion in event-driven systems.

- **Include schema version in every event**: embed `schemaVersion: 1` in the envelope. When you evolve the schema, increment the version. Consumers can branch on version if needed during migration periods.

- **Always set correlationId from the incoming request**: in REST handlers, generate a UUID if none is present in the request headers. Propagate it into every event emitted during that request lifecycle. This is the single most valuable observability practice.

- **Never delete events from an event log**: events are immutable facts. If a business error occurred (fraudulent order), emit a compensating event (`OrderCancelled`) rather than deleting the original `OrderPlaced` event.

- **Design integration events with external consumers as the primary concern**: run an internal event storming with the consuming teams before finalizing the integration event schema. Their query patterns determine what fields must be in the event.

- **Enforce Schema Registry compatibility checks in CI**: block PRs that introduce non-compatible schema changes. The schema is a contract; breaking it without coordination is equivalent to changing a REST API without versioning.

- **Configure DLQ on every consumer from day one**: never deploy a consumer without a dead-letter destination. Unprocessable messages must be captured, not silently discarded.

- **Test consumers for idempotency explicitly**: write unit tests that deliver the same event twice and assert that the business outcome occurs exactly once. This catches the majority of at-least-once delivery bugs before production.

- **Prefer choreography for 2–3 service flows, orchestration for 5+ service flows**: this threshold is not absolute, but the traceability cost of choreography grows super-linearly with the number of participants.

- **Separate domain events from integration events in your codebase**: have a `domain.events` package for internal events and an `integration.events` package for external events. Add a translation layer at the boundary.

---

## 14. Case Study

### Event-Driven Order Fulfillment Platform

**Scenario**: A mid-size e-commerce company processes 50,000 orders per day. The monolithic order service is being decomposed into microservices. The business requires that when an order is placed, inventory must be reserved, payment must be charged, and the customer must be notified — all reliably, even if any single service is temporarily unavailable.

**Architecture Decision**: The team chose a hybrid model: choreography for the notification flow (simple, fire-and-forget) and orchestration for the inventory-payment saga (compensations are complex, must track saga state).

**Event Flow Design**:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    KFK@{ icon: "logos:kafka", form: "square", label: "Kafka:<br/>orders.placed", pos: "b", h: 44 }

    CUST(["Customer"]) --> OSVC(["Order Service"]) --> KFK

    KFK --> ISO(["Inventory Saga<br/>Orchestrator"])
    KFK --> NSV(["Notification Svc<br/>(choreography)"])
    KFK --> ASV(["Analytics Svc<br/>(choreography)"])

    ISO --> INV(["Inventory Svc<br/>(Reserved or Failed)"])
    ISO --> PAY(["Payment Svc<br/>(Charged or Failed)"])

    INV --> SSM{"Saga State Machine<br/>(compensate if needed)"}
    PAY --> SSM

    class CUST io
    class OSVC,ISO mathOp
    class NSV,ASV req
    class INV,PAY train
    class SSM lossN
```

The order event fans out to three independent consumers; only the inventory-payment branch funnels back into a saga state machine that can trigger compensation, while notification and analytics stay fire-and-forget.

**Event Envelope Design**:
```java
// Integration event published to orders.placed
public class OrderPlacedIntegrationEvent {
    private final String eventId;
    private final String eventType = "OrderPlaced";
    private final int schemaVersion = 1;
    private final Instant occurredOn;
    private final String correlationId;
    private final String orderId;
    private final String customerId;
    private final BigDecimal totalAmount;
    private final String currency;
    private final List<OrderItemDto> items;
}
```

**Outcomes**:
- Inventory service outages no longer affect order placement — orders queue in Kafka, inventory reserves when it recovers.
- Consumer lag monitoring (Grafana dashboard on Kafka consumer group lag) alerts the team when any consumer falls behind by more than 1,000 messages. Size the threshold against the arrival rate, not by feel: 50,000 orders/day is ~0.58 orders/sec averaged over 24 hours, so 1,000 messages of lag is already about 29 minutes of backlog at the daily mean — a 10,000-message threshold on this volume would let a consumer sit nearly 5 hours behind before anyone was paged.
- The notification service is independently deployable and scalable — during peak season, it scales to 10 instances consuming from `orders.placed` in parallel. That only helps because the topic is partitioned 12 ways: a Kafka consumer group cannot use more consumers than the topic has partitions, so instances beyond the partition count sit idle.
- Schema Registry with FULL compatibility mode prevents any engineer from accidentally publishing a schema change that breaks consumers — the CI pipeline rejects non-compatible changes before merge.
- The first major incident: a developer removed the `currency` field from the integration event (considered it redundant). Schema Registry rejected the change in CI. The field was retained with a default of `"USD"` for backward compatibility. Estimated production impact if it had shipped: payment service failures for all non-USD orders.
