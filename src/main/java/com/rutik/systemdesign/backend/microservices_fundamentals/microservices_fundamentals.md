# Microservices Fundamentals

---

## 1. Concept Overview

Microservices architecture decomposes a system into small, independently deployable services, each owning a specific business capability and its data. Each service runs in its own process, communicates over a network, and is deployed independently of other services.

The core promise is organizational and operational: teams can develop, deploy, and scale services independently. The cost is distributed systems complexity: network partitions, eventual consistency, distributed tracing, and operational overhead that a monolith avoids entirely.

Understanding microservices means understanding when NOT to use them as much as when to use them.

> **See also:** [Modular Monolith & Service Boundaries](../modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md) for finding and enforcing boundaries inside one deployable, and the extraction steps that keep a split reversible.

---

## 2. Intuition

One-line analogy: a city divided into specialized districts (banking district, hospital district, market district) where each district has its own rules, staff, and storage — versus one giant building that does everything.

Mental model: each microservice is a small application that owns a database, exposes an API, and can be deployed by a team of 6-8 people without coordinating with other teams.

Why it matters: Conway's Law (Melvin Conway, 1968) states that any organization designing a system produces a design whose structure copies the organization's communication structure. If you have 10 independent product teams, a monolith forces all 10 teams to coordinate deployments, schema migrations, and releases. Microservices let each team ship independently.

Key insight: the unit of deployment is the unit of independent scaling and independent team ownership. A payment service that handles Black Friday spikes should scale independently of a user-profile service that has steady traffic.

---

## 3. Core Principles

**Single Responsibility per Service**
Each service owns exactly one bounded context. It does one thing well. The user service manages users, not orders.

**Database Per Service**
Each service owns its data store. No other service queries that database directly. This is the hardest rule to follow and the most important.

**Smart Endpoints, Dumb Pipes**
Services contain business logic. The communication infrastructure (HTTP, message broker) is kept simple. The intelligence lives in the services, not the middleware.

**Decentralized Governance**
Teams choose their own technology stack. One service can use PostgreSQL, another Cassandra, another MongoDB — whichever fits the access pattern.

**Design for Failure**
Every network call can fail. Services must handle downstream failures gracefully via timeouts, retries, circuit breakers, and fallbacks.

**Evolutionary Design**
Services should be designed to be replaced, not just modified. If a service becomes too complex, split it. If two services are always deployed together, merge them.

---

## 4. Types / Architectures / Strategies

### Decomposition Strategies

**By Business Capability**
Identify what the business does and create one service per capability. An e-commerce system has: catalog management, order management, payment processing, inventory management, shipping, notifications. Each is a distinct business capability with clear ownership.

**By Bounded Context (Domain-Driven Design)**
A bounded context is a linguistic boundary where a model applies uniformly. The word "account" means different things in the banking context (balance, transactions) versus the user context (credentials, profile). Each bounded context becomes a service. Bounded contexts communicate via well-defined interfaces, translating between their models at the boundary.

**By Subdomain**
DDD identifies core subdomains (competitive advantage — invest heavily), supporting subdomains (necessary but not differentiating — build simply), and generic subdomains (commodity — buy or use open source). Core subdomains warrant careful microservice design. Generic subdomains should use SaaS (email via SendGrid, payments via Stripe).

**Strangler Fig Pattern**
Incrementally migrate a monolith to microservices. Martin Fowler's formulation only requires some seam you can intercept at; in practice that interception layer is an API gateway or reverse proxy. Route traffic for specific features through it and implement those features as new microservices behind it. Once a feature is fully migrated, remove it from the monolith. Over time, the monolith "strangles" as its responsibilities shrink to zero.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph P1["Phase 1: Monolith Handles Everything"]
        direction LR
        C1(["Client"]) --> M1["Monolith<br/>users · orders · payments · notifications"]
    end

    subgraph P2["Phase 2: Extract Payments"]
        direction LR
        C2(["Client"]) --> G2{"API Gateway"}
        G2 --> M2["Monolith<br/>users · orders · notifications"]
        G2 --> PS2["Payment Service"]
    end

    subgraph P3["Phase 3: Extract Orders"]
        direction LR
        C3(["Client"]) --> G3{"API Gateway"}
        G3 --> M3["Monolith<br/>users · notifications"]
        G3 --> PS3["Payment Service"]
        G3 --> OS3["Order Service"]
    end

    subgraph P4["Phase N: Monolith Fully Replaced"]
        direction LR
        C4(["Client"]) --> G4{"API Gateway"}
        G4 --> US4["User Service"]
        G4 --> PS4["Payment Service"]
        G4 --> OS4["Order Service"]
        G4 --> NS4["Notification Service"]
    end

    P1 --> P2 --> P3 --> P4

    class C1,C2,C3,C4 io
    class M1,M2,M3 frozen
    class G2,G3,G4 mathOp
    class PS2,PS3,PS4,OS3,OS4,US4,NS4 train
```
*Each phase peels one capability out from behind the API Gateway; the monolith's remaining responsibility list shrinks every phase until Phase N replaces it entirely.*

### Communication Patterns

**Synchronous (REST / gRPC)**
Request-response. Caller blocks until response. Use when the caller needs the result immediately to continue processing (e.g., creating an order requires a real-time inventory check).

**Asynchronous (Kafka / RabbitMQ / SQS)**
Fire and forget or consume from queue. Caller does not block. Use for eventual consistency, high throughput, decoupling (e.g., order placed event triggers notifications, analytics, loyalty points — none block the order creation).

---

## 5. Architecture Diagrams

### Microservices vs Monolith

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Mono["Monolith: Single Deployable Unit"]
        direction TD
        MU["Users"]
        MO["Orders"]
        MP["Pay"]
        MN["Notify"]
        MDB[("Single Database")]
        MU --> MDB
        MO --> MDB
        MP --> MDB
        MN --> MDB
    end

    subgraph Micro["Microservices — all communicate via APIs"]
        direction LR
        US(["User Service<br/>:8081"]) --> UDB[("DB")]
        OS(["Order Service<br/>:8082"]) --> ODB[("DB")]
        PS(["Payment Service<br/>:8083"]) --> PDB[("DB")]
    end

    class MU,MO,MP,MN frozen
    class MDB base
    class US,OS,PS train
    class UDB,ODB,PDB base
```
*The monolith bundles every capability behind one process and one shared database; each microservice owns its own port and database, and the two sides talk only through APIs.*

### Database Per Service Pattern

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    OrderSvc(["Order Service"]) --> OrderDB@{ icon: "logos:postgresql", form: "square", label: "Order<br/>Postgres", pos: "b", h: 44 }
    PaymentSvc(["Payment Service"]) --> PaymentDB@{ icon: "logos:postgresql", form: "square", label: "Payment<br/>Postgres", pos: "b", h: 44 }
    UserSvc(["User Service"]) --> UserDB@{ icon: "logos:mysql", form: "square", label: "User<br/>MySQL", pos: "b", h: 44 }
    OrderSvc -.->|"HTTP or event<br/>never direct DB"| PaymentSvc

    class OrderSvc,PaymentSvc,UserSvc train
```
*Rule: Service A never connects to Service B's database directly — it calls Service B's API (or reacts to its events) to get data.*

### Strangler Fig Migration

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Client(["Client"]) --> GW{"API Gateway"}
    GW -->|"new traffic"| Payment["Payment Service<br/>(new, extracted)"]
    GW -.->|"legacy traffic"| Mono["Monolith<br/>users · orders · notifications · ..."]

    class Client io
    class GW mathOp
    class Payment train
    class Mono frozen
```
*The gateway is the single fork point: new, extracted capabilities get solid routes while everything not yet migrated keeps falling through to the monolith.*

### Sync vs Async Communication

**Synchronous (REST/gRPC)**

```mermaid
sequenceDiagram
    participant O as Order Service
    participant P as Payment Service

    O->>P: HTTP POST /payments
    P-->>O: 200 OK (paymentId)
```
*Order Service blocks on the call — it cannot proceed until Payment Service replies.*

**Asynchronous (Event-Driven)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Order(["Order Service"]) -.->|"order.placed event"| Kafka@{ icon: "logos:kafka", form: "square", label: "Kafka Topic", pos: "b", h: 44 }
    Kafka --> Notify["Notification Svc<br/>(sends email)"]
    Kafka --> Analytics["Analytics Svc<br/>(records event)"]
    Kafka --> Loyalty["Loyalty Svc<br/>(adds points)"]

    class Order train
    class Notify,Analytics,Loyalty train
```
*Order Service publishes once and returns immediately; three independent consumers react on their own schedule without blocking order creation.*

---

## 6. How It Works — Detailed Mechanics

### Bounded Context in Practice

```java
// In the Order bounded context, a "Customer" is:
public class Customer {
    private CustomerId id;
    private ShippingAddress defaultAddress;
    private List<OrderId> orderHistory;
    // NO password, NO email preferences — that's the User context's concern
}

// In the User bounded context, a "Customer" is:
public class User {
    private UserId id;
    private String email;
    private String hashedPassword;
    private NotificationPreferences preferences;
    // NO order history — that's the Order context's concern
}

// They share a customer ID (correlation ID) but maintain separate models.
```

### Service Discovery and Communication

```java
// Order Service calling Payment Service via REST
@Service
public class OrderService {

    private final RestClient restClient;
    private final CircuitBreaker circuitBreaker;

    public OrderResult placeOrder(PlaceOrderCommand command) {
        // 1. Validate order
        Order order = Order.create(command);

        // 2. Reserve inventory (sync — need confirmation before proceeding)
        InventoryReservation reservation = inventoryClient.reserve(
            command.getItems(), Duration.ofMinutes(15));

        // 3. Process payment (sync — need payment result)
        PaymentResult payment = circuitBreaker.executeSupplier(
            () -> paymentClient.charge(command.getPaymentDetails(), order.getTotal())
        );

        // 4. Save order
        Order savedOrder = orderRepository.save(order.withPayment(payment));

        // 5. Publish event (async — notifications, analytics don't block order creation)
        eventPublisher.publish(new OrderPlacedEvent(savedOrder.getId(),
            savedOrder.getCustomerId(), savedOrder.getTotal()));

        return OrderResult.success(savedOrder.getId());
    }
}
```

### Event-Driven Decoupling

```java
// Notification Service subscribes to order events — completely decoupled
@KafkaListener(topics = "order.placed", groupId = "notification-service")
public void onOrderPlaced(OrderPlacedEvent event) {
    User user = userServiceClient.getById(event.getCustomerId());
    emailService.sendOrderConfirmation(user.getEmail(), event.getOrderId());
}

// If Notification Service is down, Kafka retains the message.
// Order Service is unaffected.
```

### Distributed Transaction Problem

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Order saved<br/>committed"]) --> B["Payment Service fails"]
    B --> C{"Order exists,<br/>payment never processed"}
    C --> D["DATA<br/>INCONSISTENCY"]

    D -.-> S1["Saga choreography:<br/>compensating events<br/>semantically undo prior steps"]
    D -.-> S2["Saga orchestration:<br/>coordinator sends commands<br/>+ compensation"]
    D -.-> S3["Outbox pattern:<br/>event + domain change,<br/>same DB txn"]

    class A io
    class B lossN
    class C mathOp
    class D lossN
    class S1,S2,S3 train
```
*A partial failure between the order commit and the payment call leaves the system inconsistent; Saga (choreography or orchestration) and the outbox pattern are the three standard fixes. Saga compensation undoes a step semantically — it restores an acceptable approximation of the prior state (Garcia-Molina & Salem, 1987), not an exact rollback — while the outbox gives at-least-once event delivery without a distributed transaction.*

### Outbox Pattern (Prevents Lost Events)

```java
@Transactional
public Order placeOrder(PlaceOrderCommand cmd) {
    Order order = orderRepository.save(Order.create(cmd));

    // Write event to outbox IN THE SAME TRANSACTION as the order save.
    // If this transaction commits, both the order and the outbox entry exist.
    // If it rolls back, neither exists. No lost events.
    OutboxEvent outboxEvent = OutboxEvent.builder()
        .aggregateId(order.getId().toString())
        .eventType("OrderPlaced")
        .payload(serialize(new OrderPlacedEvent(order)))
        .build();
    outboxRepository.save(outboxEvent);

    return order;
}

// Separate relay process (e.g., Debezium CDC or scheduled job)
// reads outbox table and publishes to Kafka, then marks events as published.
```

---

## 7. Real-World Examples

**Amazon**: the Dynamo paper (DeCandia et al., SOSP 2007, §2.2) states that "a page request to one of the e-commerce sites typically requires the rendering engine to construct its response by sending requests to over 150 services." Product info, reviews, pricing, inventory, recommendations — all separate services. A failure in recommendations does not break add-to-cart. Note the date: 150+ is Amazon's *2007* figure, and Amazon has never published a current count.

**Netflix**: migrated its monolithic datacenter application to AWS after an August 2008 incident in which, in Netflix's own words, "we experienced a major database corruption and for three days could not ship DVDs to our members." Netflix describes the result as a move "from a monolithic app to hundreds of micro-services" (Netflix, "Completing the Netflix Cloud Migration", 2016-02-11). Widely repeated counts like "700+" or "1,000+" do not come from Netflix and should not be quoted as such.

**Uber**: ran "primarily two monolithic services" circa 2012-2013, where "a single regression within a monolithic code base can bring the whole system (in this case, all of Uber) down." Uber decomposed by domain and reports having grown to "around 2,200 critical microservices" — enough sprawl that it introduced a domain layer on top to manage it (Adam Gluck, "Introducing Domain-Oriented Microservice Architecture", Uber Engineering, 2020-07-23).

**Shopify**: stayed on a Rails monolith but uses "modular monolith" architecture with strict module boundaries enforced by Packwerk, its open-source static-analysis tool that flags dependency violations between packages (Packwerk 3.0 moved the privacy checks into the separate `packwerk-extensions` gem) ("Enforcing Modularity in Rails Apps with Packwerk", Shopify Engineering, 2020-09-23). Proves microservices are not the only path to maintainability.

---

## 8. Tradeoffs

| Dimension | Monolith | Microservices |
|---|---|---|
| Operational complexity | Low — one deployment unit | High — dozens of services, infra per service |
| Development speed (early) | Fast — no network, shared code | Slow — need service contracts, infra |
| Development speed (at scale) | Slow — coordination overhead | Fast — teams deploy independently |
| Data consistency | Easy — single DB ACID | Hard — eventual consistency, sagas |
| Distributed tracing | Not needed | Required — correlation IDs, Jaeger/Zipkin |
| Technology flexibility | Low — one stack | High — polyglot persistence and languages |
| Testing | Simpler — single process | Complex — contract tests, integration environments |
| Latency | In-process calls (ns) | Network calls (ms) — adds up with deep call chains |
| Fault isolation | One bug can crash all | Failure in one service contained |
| Team autonomy | Low — shared codebase | High — team owns service end-to-end |

---

## 9. When to Use / When NOT to Use

**Use microservices when:**
- You have multiple teams (10+ engineers) who need to deploy independently.
- You have clear, stable domain boundaries — the domain is well-understood.
- Different parts of your system have drastically different scaling requirements.
- You need technology flexibility (e.g., ML inference service in Python, API in Java).
- You can tolerate eventual consistency in most workflows.

**Do NOT use microservices when:**
- You are in early-stage product development: domain boundaries are not yet clear. Microservices carved from an unclear domain will be wrong and expensive to fix.
- You have a small team (fewer than 10 engineers): the operational overhead of running 20 services consumes engineering time that should go toward product.
- Your domain requires strong consistency across multiple business entities: distributed transactions are expensive and complex.
- You lack DevOps maturity: Kubernetes, service mesh, distributed tracing, and log aggregation are prerequisites. Without them, microservices become a debugging nightmare.
- You are migrating from a monolith without a clear strangler fig plan: a "big bang" rewrite to microservices almost always fails.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["New system or<br/>scaling pain"]) --> Q1{"10+ engineers,<br/>multiple teams?"}
    Q1 -->|"Yes"| Q2{"Domain boundaries<br/>well understood?"}
    Q2 -->|"Yes"| Q3{"DevOps maturity:<br/>k8s, tracing, log agg?"}
    Q3 -->|"Yes"| Q4{"Can tolerate<br/>eventual consistency?"}
    Q4 -->|"Yes"| Micro["Extract microservices"]

    Q1 -->|"No"| Mono["Modular monolith"]
    Q2 -->|"No"| Mono
    Q3 -->|"No"| Mono
    Q4 -->|"No"| Mono

    class Start io
    class Q1,Q2,Q3,Q4 mathOp
    class Mono frozen
    class Micro train
```
*Each gate mirrors one bullet from the lists above; failing any single gate routes to a modular monolith rather than a premature microservices split.*

**Start with a modular monolith**: enforce module boundaries (clear interfaces, no cross-module DB access) from day one. When a module consistently needs independent scaling or a separate team, extract it as a service with a clear boundary already established.

---

## 10. Common Pitfalls

**The Distributed Monolith**
The most dangerous anti-pattern. Services are deployed separately but are tightly coupled: ServiceA calls ServiceB synchronously, which calls ServiceC synchronously, which calls ServiceD. All share a database via a common library. You get all the complexity of microservices (network failures, distributed tracing, deployment coordination) with none of the benefits (independent deployment, team autonomy). Symptoms: you must deploy all services together; a schema change requires coordinating five teams; a timeout in ServiceD takes down ServiceA.

Production war story (illustrative composite — not a published, attributable incident): a financial services company split their monolith into 12 "microservices" over 18 months. Each service called three others synchronously. Average call chain depth was 6 hops. A database query optimization in ServiceH required changes in ServiceA through ServiceG because all services shared the same "shared-models" library. Deployments still required coordinating all 12 teams. They had built a distributed monolith with 10x the operational complexity.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SA["Service A"] --> SB["Service B"]
    SB --> SC["Service C"]
    SC -->|"...avg 6 hops deep"| SH["Service H"]

    SA -.-> Lib[("shared-models<br/>library")]
    SB -.-> Lib
    SC -.-> Lib
    SH -.-> Lib

    SA --> DB[("shared database")]
    SB --> DB
    SC --> DB
    SH --> DB

    SH --> Fail{"ServiceH<br/>schema change"}
    Fail --> Result["ServiceA-G all<br/>redeploy together"]

    class SA,SB,SC,SH frozen
    class Lib,DB base
    class Fail mathOp
    class Result lossN
```
*Deployed separately but wired together by synchronous chains, a shared database, and a shared library — this 12-service system had all the network complexity of microservices with none of the independent-deployment benefit; one team's schema change forced seven other teams to redeploy.*

**Premature Decomposition**
Splitting services before domain boundaries are understood. Six months later you need to move a field from ServiceA to ServiceB, but now you have 200 consumers of ServiceA's API and a database migration that requires coordinating two teams. A monolith refactoring would have been a two-hour PR.

**Chatty Services (Nano-Services)**
Services so small that a single user action requires 20 sequential service calls. Budget 5-20ms per hop of network and serialization cost. Be clear about what that band is: a deliberately conservative **planning rule of thumb**, not a measured figure — nobody publishes a per-hop RPC latency band, plain intra-AZ gRPC often lands at 1-10ms, and if you run a service mesh the sidecar pair adds its own hardware-dependent cost on top (Istio publishes its own sidecar benchmarks, and even they caution that different hardware gives different values). Measure your own p50 and p99 per hop and substitute them. With the rule of thumb, a checkout flow that calls inventory, pricing, coupon, tax, payment, fraud, shipping, notification, loyalty, analytics — 10 sequential hops — adds 50-200ms to every checkout. Merge cohesive nano-services or use async/parallel calls.

**Stated plainly.** "Split a call chain in series and the latencies add up; but the availabilities multiply — and multiplying numbers below 1 drives the product down fast."

Those are two different arithmetic operations on the same decomposition, and the second one surprises people. Latency degrades linearly with hop count. Availability degrades *exponentially*.

| Symbol | What it is |
|--------|------------|
| hop | One synchronous service-to-service call in the chain |
| per-hop latency | 5-20 ms of network and serialization cost, before any business logic. A planning band, not a measurement — replace it with your own |
| chain latency | `hops × per-hop latency` when sequential; `max(hops)` when parallel |
| per-service availability | Probability one service answers correctly, e.g. `0.999` |
| chain availability | `per-service ^ hops`. Every dependency is a multiplication |

**Walk one example.** The 10-hop checkout above, on both axes:

```
  LATENCY -- addition
    sequential, 10 hops x  5 ms  =   50 ms  (best case)
    sequential, 10 hops x 20 ms  =  200 ms  (worst case)
    fully parallel, 10 hops      =   20 ms  (bounded by the slowest single hop)
                                   -------
    restructuring serial -> parallel saves 180 ms  (90% of the overhead)

  AVAILABILITY -- multiplication, each service a "three nines" 99.9%
     1 service   0.999^1  = 99.900%    ->    526 min/year down
     3 services  0.999^3  = 99.700%    ->  1,575 min/year down
     5 services  0.999^5  = 99.501%    ->  2,623 min/year down
    10 services  0.999^10 = 99.004%    ->  5,232 min/year down

    ten 99.9% services in series = 99.0%, barely "two nines"
    downtime multiplied by 5,232 / 526 = 10x
```

**This is the number that kills naive decomposition.** Every team ships a 99.9% service and believes the system is 99.9% available; chained ten deep it is 99.0%, which is 87 hours of downtime a year instead of 8.8. And the arithmetic only gets worse — a 20-hop chain of the same services lands at 98.0%.

There are exactly three ways to fight the exponent, and all three appear elsewhere in this module: **reduce the exponent** (merge cohesive services so there are fewer hops), **remove hops from the critical path** (make non-essential calls async, so a notification-service outage cannot fail a checkout), or **stop a failed hop from counting as a failure** (circuit breakers with fallbacks, so a degraded response beats no response). Retries help too, but note they trade the availability problem for a latency one — each retry adds a full hop's timeout to the chain.

**Shared Database**
Two services reading and writing the same database. This is a shared deployment unit pretending to be microservices. Schema changes become a cross-team coordination event. One service's heavy query degrades another service's performance. The database becomes the monolith.

**Missing Correlation IDs**
A bug is reported: "the payment page is slow sometimes." You have 15 services. Without correlation IDs propagated through every log line and trace, you cannot find which service is slow. Every service's logs show successful calls. You spend two days bisecting the call chain manually.

---

## 11. Technologies & Tools

| Category | Tools |
|---|---|
| Service framework | Spring Boot, Quarkus, Micronaut, Dropwizard |
| Sync communication | REST (HTTP/1.1, HTTP/2), gRPC (Protocol Buffers, HTTP/2 streaming) |
| Async messaging | Apache Kafka, RabbitMQ, AWS SQS, AWS SNS, Google Pub/Sub |
| Service discovery | Kubernetes Services (CoreDNS), Consul, Eureka (Spring Cloud Netflix) |
| API gateway | Spring Cloud Gateway, Kong, AWS API Gateway, Nginx, Envoy |
| Distributed tracing | Micrometer Tracing + OpenTelemetry, Jaeger, Zipkin, AWS X-Ray |
| Log aggregation | ELK stack (Elasticsearch, Logstash, Kibana), Grafana Loki, Splunk |
| Circuit breaker | Resilience4j (via the Spring Cloud CircuitBreaker SPI), Envoy/Istio outlier detection (service mesh level) |
| Saga orchestration | Temporal, Apache Camel, custom Kafka-based state machine |
| Container orchestration | Kubernetes, AWS ECS, Nomad |
| Service mesh | Istio (sidecar or ambient), Linkerd, Consul service mesh |

---

## 12. Interview Questions with Answers

**Q: What is the difference between a microservice and a monolith, and when would you choose one over the other?**
**Short:** A monolith runs all logic in one process sharing a database; microservices decompose into independently deployable, data-owning services.

A monolith is a single deployable unit where all business logic runs in one process sharing a database. A microservice architecture decomposes the system into independently deployable services, each owning its data. Choose a monolith for early-stage products, small teams (under 10 engineers), or when domain boundaries are not yet clear. Choose microservices when you have multiple teams needing independent deployments, well-understood domain boundaries, and varying scaling requirements. The modular monolith is a pragmatic middle ground.

**Q: What is the database-per-service pattern and why is it critical?**
**Short:** Database-per-service means each service owns its data exclusively, so a schema change cannot silently break another team.

Each service owns its own database and no other service accesses it directly. This is critical because it enforces loose coupling at the data layer. Without it, a schema change in one team's database breaks another team's queries, creating de facto deployment coupling. It is the hardest microservices rule to follow because it forces you to handle data aggregation at the API level, deal with eventual consistency, and implement patterns like sagas for cross-service transactions.

**Q: What is a distributed monolith and how do you avoid it?**
**Short:** A distributed monolith is deployed as separate services but stays tightly coupled by synchronous calls or a shared database.

A distributed monolith is a system deployed as separate services but tightly coupled via synchronous call chains, shared databases, or shared code libraries. It has the worst properties of both architectures: the complexity of distributed systems with the coupling of a monolith. Avoid it by enforcing database-per-service, preferring asynchronous communication for non-blocking workflows, keeping shared libraries to pure utilities (no domain logic), and measuring actual deployment independence (can a team deploy without coordinating with another team?).

**Q: Explain the strangler fig pattern.**
**Short:** The strangler fig pattern routes extracted features to new services through an interception seam while the monolith serves the rest.

The strangler fig pattern migrates a monolith incrementally by routing new or extracted features behind an API gateway to new microservices, while the monolith handles remaining features. Over time, features are extracted one by one until the monolith is fully replaced. This avoids the risk of a big-bang rewrite. Fowler's original formulation does not mandate a gateway — it needs only a seam you can intercept at — but a gateway or reverse proxy is the usual choice. The key is to put that interception layer in place before the first extraction; retroactively adding one to a tightly coupled monolith is itself a large project.

**Q: How do you handle data consistency across services when you cannot use a single ACID transaction?**
**Short:** The Saga pattern chains local transactions across services, using semantic compensating actions instead of a rollback on failure.

Use the Saga pattern. In a choreography-based saga, each service publishes an event on success; downstream services listen and react, publishing their own events or compensation events on failure. In an orchestration-based saga, a central coordinator sends commands to services and handles compensation. Compensation is semantic, not a rollback: it restores an acceptable approximation of the prior state (Garcia-Molina & Salem, 1987), so a shipped item is returned or refunded rather than un-shipped. The outbox pattern ensures events are reliably published: write the event to a local outbox table in the same transaction as the domain change, then relay the outbox to the message broker asynchronously. This guarantees at-least-once delivery without distributed transactions.

**Q: What is a bounded context in DDD and how does it map to a microservice?**
**Short:** A bounded context is a boundary where a domain model stays consistent, and it should map to one microservice.

A bounded context is a boundary within which a domain model is consistent and unambiguous. The word "order" in the order context means one thing (items, shipping address, status); in the inventory context it may mean something else. Each bounded context should map to one microservice (or a small cluster of services). The mapping ensures teams have clear ownership and domain models do not bleed across service boundaries.

**Q: What is the difference between REST and gRPC for inter-service communication?**
**Short:** gRPC uses HTTP/2 with binary Protobuf for fast internal calls; REST uses JSON and is easier to debug and integrate widely.

REST uses HTTP/1.1 or HTTP/2 with JSON. gRPC uses HTTP/2 with Protocol Buffers (binary serialization). gRPC is faster (binary encoding, header compression, multiplexing) and supports streaming. REST is easier to debug and more universally supported. Use gRPC for internal, high-throughput service-to-service calls where you control both sides. Use REST for public APIs or when client libraries in all languages are required. gRPC requires a schema (proto file), which enforces API contracts and enables code generation.

**Q: How do you decompose a monolith using business capabilities?**
**Short:** Decompose a monolith by identifying business capabilities like catalog or payments, each becoming an independently ownable service.

Identify what the business does, not how the code is organized. A typical e-commerce system has capabilities: product catalog, order management, payment processing, inventory, shipping, customer management, notifications, search. Each capability becomes a service candidate. Validate by asking: does this capability have a clear owner? Does it have well-defined inputs and outputs? Can it be deployed independently? Would different teams reasonably own it? If yes to all, it is a valid service boundary.

**Q: What is the two-pizza team rule and why does it matter for microservices?**
**Short:** The two-pizza rule keeps a team, roughly 5 to 10 people, small enough to fully own one microservice end to end.

Amazon's rule, in Jeff Bezos's words, is to "create teams that are no larger than can be fed by two pizzas" — commonly read as roughly 5 to 10 people. Amazon has never published a fixed headcount, so treat any specific number as a gloss rather than the rule itself. In microservices, this means one team owns one service end-to-end: development, deployment, on-call. Too many people on one service creates coordination overhead. Too few and you cannot sustain the operational burden. The rule enforces that each service is small enough for a small team to own completely, driving autonomous deployment and clear accountability.

**Q: How do you handle a scenario where Service A needs data owned by Service B?**
**Short:** Use a synchronous call when the data must be real-time, or an async event-driven local read-model for reference-only data.

Option 1: Service A calls Service B's API at request time (synchronous). Simple but creates a runtime dependency — if B is down, A is degraded. Option 2: Service A subscribes to events from Service B and maintains a read-model (local cache of B's data). A is independent at request time but data is eventually consistent. Option 3: API composition at the gateway level aggregates data from A and B for the client. The right choice depends on consistency requirements: if A needs real-time data from B for a critical operation, use synchronous; if A needs reference data for display, use async with local read-model.

**Q: What are the main challenges when testing microservices?**
**Short:** Integration testing is the hardest layer, which consumer-driven contract tests like Pact verify without deploying both services.

Unit testing individual services is straightforward. Integration testing is harder: you need contract tests (Pact) to verify service A's API calls match service B's contract without standing up both services. End-to-end testing requires a full environment with all services running. Consumer-driven contract testing (Pact) addresses the integration test problem: the consumer defines the contract, the provider verifies it, without both needing to be deployed simultaneously. Testcontainers enables integration tests with real databases and message brokers.

**Q: What is the purpose of an API gateway in a microservices architecture?**
**Short:** An API gateway is the single client entry point handling routing, auth, rate limiting, and observability for every service.

The API gateway is the single entry point for all clients. It handles cross-cutting concerns: routing (path to service mapping), authentication and authorization (JWT validation before requests reach services), rate limiting, SSL termination, request/response transformation, and observability. It prevents each individual service from re-implementing auth, rate limiting, and logging. A gateway also enables the BFF pattern (Backend For Frontend) where separate gateway instances serve mobile, web, and partner clients with tailored request/response shapes.

**Q: How do synchronous call chains cause latency problems in microservices?**
**Short:** Chained synchronous calls sum every hop's latency, so a ten-hop chain at 20ms each adds 200ms before any business logic runs.

If Service A calls B, B calls C, C calls D, all synchronously, the total latency is the sum of all hops: 20ms + 15ms + 30ms + 25ms = 90ms plus overhead. A ten-hop chain with 20ms average per hop adds 200ms to every request — before any business logic. Solutions: fan-out parallel calls where possible (A calls B and C simultaneously if they are independent), use async messaging to decouple non-critical downstream processing, aggregate at the gateway level, or co-locate services that are always called together (which may indicate they belong in the same bounded context).

**Q: What is the outbox pattern and why is it needed?**
**Short:** The outbox pattern writes the event to the same local transaction as the data change, so a crash cannot lose the event.

Without the outbox pattern, a service might save data to the database and then publish an event to Kafka. If the application crashes between the two operations, the data is saved but the event is never published — downstream services never learn of the change. The outbox pattern solves this by writing the event to an "outbox" table in the same local database transaction as the domain change. A separate relay process reads the outbox and publishes to Kafka. The relay guarantees at-least-once delivery. Consumers must be idempotent. Database-per-service makes this problem part of almost every service that publishes events. [Messaging Patterns](../messaging_patterns/messaging_patterns.md) has the table schema, the polling and CDC relays and the consumer-side inbox.

**Q: How do you observe and debug a microservices system in production?**
**Short:** Observability rests on logs, metrics, and traces correlated by a shared ID, since any one alone cannot diagnose cross-service latency.

Three pillars: logs, metrics, traces. Logs: structured JSON logs with correlation ID (X-Correlation-ID) and service name in every line, aggregated to a central store (ELK, Loki). Metrics: each service exposes /actuator/prometheus; Prometheus scrapes and Grafana dashboards show latency, error rate, and throughput per service. Traces: Micrometer Tracing or OpenTelemetry generates a trace ID for each request, propagated to all downstream services via headers. Jaeger or Zipkin visualizes the full call tree with timing. Without all three, debugging a multi-service latency issue is nearly impossible.

---

## 13. Best Practices

- Start with a well-structured monolith or modular monolith. Extract services only when domain boundaries are proven and team ownership is clear.
- Enforce database-per-service from day one. Shared databases are the hardest coupling to undo.
- Define service contracts explicitly using OpenAPI (REST) or Protocol Buffers (gRPC). Version your APIs.
- Implement correlation IDs at the API gateway. Every log line in every service must include the correlation ID.
- Prefer asynchronous communication for operations that do not require an immediate response: notifications, analytics, audit logs, loyalty points.
- Implement the circuit breaker pattern on all synchronous downstream calls. Use Resilience4j with timeouts, retries with exponential backoff, and fallbacks.
- Use the outbox pattern for reliable event publishing. Never fire-and-forget to a message broker in the same transaction as a DB write.
- Apply the strangler fig pattern for monolith migration. Never attempt a big-bang rewrite.
- Size services by team, not by lines of code. A service should be owned by one team of 6-8 people.
- Instrument services with health endpoints: /actuator/health/readiness and /actuator/health/liveness for Kubernetes probes.
- Test with consumer-driven contract tests (Pact) to catch API breaking changes before deployment.

---

## 14. Case Study

### E-Commerce Platform Migration: Monolith to Microservices via Strangler Fig

This walkthrough is an **illustrative composite**, not a public record of a named company — the timings, instance counts, and deploy frequencies are representative figures chosen to make the arithmetic concrete.

**Context**: A retail platform with 50 engineers running on a 6-year-old Rails monolith. The monolith has 400k lines of code, 15-minute test suites, and requires all teams to coordinate releases. Black Friday requires vertically scaling the entire monolith because the product catalog and checkout have different peak times.

**Phase 1: Identify bounded contexts**
Domain workshop with business and engineering identifies: product catalog, order management, payment processing, inventory, customer, notifications, search, shipping. Payment processing is the highest-risk and highest-value extraction — it also has the clearest boundary and its own compliance team.

**Phase 2: Extract Payment Service (3 months)**
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Before["Before"]
        direction LR
        C1(["Client"]) --> M1["Rails Monolith"]
        M1 --> DB1[("payments_db")]
    end

    subgraph After["After"]
        direction LR
        C2(["Client"]) --> N2@{ icon: "logos:nginx", form: "square", label: "Nginx", pos: "b", h: 44 }
        N2 --> M2["Rails Monolith<br/>(other routes)"]
        N2 -->|"/api/v1/payments"| PS2["Spring Boot<br/>Payment Service"]
        PS2 --> DB2[("payments_postgres")]
    end

    class C1,C2 io
    class M1,M2 frozen
    class PS2 train
    class DB1,DB2 base
```

A Nginx routing rule forwards `/api/v1/payments/**` to the new Spring Boot Payment Service. The monolith's payment code is removed over two weeks. The payment team now deploys independently.

**Phase 3: Extract Order Service (2 months)**
Order Service calls Payment Service synchronously (needs payment result to confirm order). Order Service publishes `order.placed` events to Kafka. The Notification Service (still in monolith initially) subscribes to these events.

**Phase 4: Event-driven Notification extraction (1 month)**
Notification Service extracted, subscribes to Kafka events from Order, Payment, Shipping services. Monolith no longer sends emails directly.

**Architecture after 12 months**:
```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Client(["Client"]) --> GW{"API Gateway"}
    GW --> Catalog["Catalog Svc<br/>(Go)"]
    GW --> Order["Order Svc<br/>(Spring Boot)"]
    GW --> Payment["Payment Svc<br/>(Spring Boot)"]
    GW --> Customer["Customer Svc<br/>(Spring Boot)"]

    Catalog --> CatalogDB[("catalog_pg")]
    Order --> OrderDB[("orders_pg")]
    Payment --> PaymentDB[("payments_pg")]
    Customer --> CustomerDB[("users_pg")]

    Order -.->|"order.placed"| Kafka@{ icon: "logos:kafka", form: "square", label: "Kafka", pos: "b", h: 44 }
    Kafka --> Notify["Notification<br/>Service"]
    Kafka --> Inventory["Inventory Svc<br/>(reserve stock)"]

    class Client io
    class GW mathOp
    class Catalog,Order,Payment,Customer train
    class CatalogDB,OrderDB,PaymentDB,CustomerDB base
    class Notify,Inventory train
```
*Twelve months in: four gateway-routed services each own their database, and the order.placed event fans out to two more downstream consumers — the monolith is gone from this path entirely.*

**Results**:
- Payment team deploys 4 times per day independently (was once per week).
- Product catalog scaled to 40 instances during Black Friday; order service to 20; notification to 5. Previously the entire monolith had to scale uniformly.
- Deployment time per service: 8 minutes (was 45 minutes for full monolith release).
- Remaining monolith: search and shipping — scheduled for extraction in next quarter.

**Lessons**:
- The outbox pattern was essential for order-to-notification reliability. The first implementation used direct Kafka publish after DB save; a crash during load testing lost 300 events.
- Shared "common-models" library was a mistake. It became a coupling point: a change in OrderStatus required deploying three services simultaneously. Domain models are now owned by each service.
- API contract tests (Pact) caught three breaking API changes before they reached production.
