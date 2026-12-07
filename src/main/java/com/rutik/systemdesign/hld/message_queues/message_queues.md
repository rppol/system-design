# Message Queues — High-Level Design

## 1. Concept Overview

A **message queue** is a form of asynchronous inter-service communication. A producer places a message on the queue; one or more consumers pick it up and process it independently. The producer does not wait for a response — it fires and continues.

### Why use them?

| Problem (without queues)           | Solution (with queues)                          |
|------------------------------------|-------------------------------------------------|
| Tight coupling between services    | Producer and consumer evolve independently      |
| Downstream slowness causes backpressure | Queue absorbs spikes; consumers drain at their own pace |
| Retry logic scattered in every caller | Queue handles redelivery centrally              |
| Hard to fan out to multiple systems | Pub-Sub: one message, many consumers            |
| Synchronous chains amplify latency | Async processing keeps p99 latency low          |

Message queues are a foundational building block in large distributed systems. They shift the system from **request-response** to **event-driven** architecture, unlocking independent scalability, fault isolation, and temporal decoupling.

---

## 2. Intuition

> **One-line analogy**: A message queue is like a postal system — the sender drops a letter in the mailbox (doesn't wait for delivery), the postal service guarantees delivery, and the recipient picks it up when ready.

**Mental model**: Synchronous systems are fragile — if Service B is slow or down, Service A waits or fails. A message queue decouples them: A drops a message into the queue and moves on. B processes messages at its own pace. If B is down, messages queue up; when B recovers, it processes the backlog. This enables services to scale independently and tolerates downstream failures gracefully.

**Why it matters**: Message queues are the backbone of asynchronous, event-driven architectures. They enable microservices to communicate without tight coupling, enable fan-out (one message → many consumers), and provide durability (messages survive crashes). Kafka's log-based design enables replaying events — crucial for stream processing and event sourcing.

**Key insight**: The choice between exactly-once, at-least-once, and at-most-once delivery determines your complexity. Exactly-once is very hard to implement; at-least-once with idempotent consumers is the practical standard for most systems.

---

## 3. Core Principles

### Core Concepts

### Producer
The service or application that creates and publishes messages. Producers are only responsible for getting the message onto the queue; they do not know who will consume it or when.

### Consumer
The service that reads and processes messages from a queue or topic. Consumers can be scaled independently of producers.

### Queue
A named buffer that holds messages until they are consumed. In point-to-point queuing, each message is delivered to exactly one consumer.

### Topic
A logical channel used in pub-sub systems. Multiple consumer groups can independently subscribe to the same topic and receive every message.

### Message
The unit of data transmitted. A message typically has:
- **Body**: the payload (JSON, Avro, Protobuf, raw bytes)
- **Headers / Metadata**: routing keys, timestamp, correlation ID, content-type
- **Message ID**: unique identifier to detect duplicates

### Acknowledgment (ACK)
A signal sent by the consumer to the broker after successful processing. Without an ACK the broker may redeliver the message. The ACK is the mechanism that separates "at-most-once" from "at-least-once" delivery.

### Offset
In log-based systems (Kafka), the position of a message within a partition. Consumers track their own offset, allowing replay and independent progress.

### Broker
The server (or cluster) that stores and routes messages between producers and consumers.

---

### Message Queue vs Message Broker vs Event Streaming

These terms are often used interchangeably, but they represent distinct models:

```
Traditional Queue          Message Broker             Event Streaming
------------------         ---------------            ---------------
- Simple FIFO buffer       - Routes messages          - Append-only log
- Messages deleted         - Supports routing         - Messages retained
  after consumption          rules, exchanges           for configurable period
- Point-to-point           - Pub-Sub + P2P            - Replay from any offset
- Examples: SQS,           - Examples:                - Consumers maintain
  ActiveMQ                   RabbitMQ, ActiveMQ         own read position
                                                      - Examples: Kafka,
                                                        Kinesis, Pulsar
```

| Dimension            | Queue (SQS)         | Message Broker (RabbitMQ) | Event Stream (Kafka)  |
|----------------------|---------------------|---------------------------|-----------------------|
| Storage model        | Delete on consume   | Delete on ACK             | Persistent log        |
| Replay messages      | No                  | Streams only              | Yes                   |
| Consumer model       | Competing consumers | Routing-based             | Consumer groups       |
| Ordering             | FIFO (optional)     | Per-queue                 | Per-partition         |
| Throughput           | Moderate            | Moderate                  | Very high             |
| Primary use case     | Task queues         | Complex routing           | Event sourcing, CDC   |

---

### Delivery Guarantees

Choosing the right guarantee is a direct tradeoff between loss-tolerance and consumer complexity:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start{"Tolerate occasional<br/>message loss?"} -->|"yes"| amo(["At-Most-Once<br/>ACK before processing"])
    start -->|"no"| dup{"Can consumers<br/>handle duplicates?"}
    dup -->|"yes (idempotent)"| alo(["At-Least-Once<br/>ACK after processing"])
    dup -->|"no, exactly 1"| eo(["Exactly-Once<br/>txn or dedup table"])

    class start,dup mathOp
    class amo lossN
    class alo train
    class eo frozen
```
*Most production systems land on at-least-once with idempotent consumers — the practical middle ground between the two extremes below; exactly-once is reserved for cases (like payments) where duplicates or loss are both unacceptable.*

### At-Most-Once (Fire and Forget)
The message is sent once. If the consumer crashes before processing, the message is lost. No retries.

- ACK is sent before processing begins (or not used at all).
- Suitable for: metrics, logs where occasional loss is acceptable.

```mermaid
sequenceDiagram
    participant P as Producer
    participant B as Broker
    participant C as Consumer
    P->>B: publish message
    B->>C: deliver message
    C-->>B: ACK sent immediately on receipt
    Note over C: Consumer crashes before processing
    Note over C: Message LOST — not redelivered
```
*The ACK fires on receipt, not after processing, so a crash between the two loses the message with no redelivery.*

### At-Least-Once (With Retries)
The broker holds the message until the consumer ACKs after processing. If processing fails or times out, the broker redelivers. The same message may arrive more than once.

- Consumers MUST be idempotent (processing the same message twice produces the same result).
- Most systems default to this.

```mermaid
sequenceDiagram
    participant P as Producer
    participant B as Broker
    participant C as Consumer
    P->>B: publish message
    B->>C: deliver message
    Note over C: Consumer crashes before ACK
    B->>B: re-enqueues message
    B->>C: redeliver message
    C->>C: re-processes message
    C-->>B: ACK
    Note over B: Broker deletes message
```
*The broker keeps the message until it sees an ACK, so a crash before ACK triggers redelivery — the same message can arrive twice, which is why consumers must be idempotent.*

### Exactly-Once
Each message is processed exactly once, even in the presence of failures. This is the hardest guarantee to achieve.

Two approaches:
1. **Idempotent producers + transactional consumers**: Kafka supports this within one cluster (the idempotent producer is on by default since Kafka 3.0; transactions cover read-process-write between Kafka topics).
2. **Application-level deduplication**: consumers store processed message IDs in a database and skip duplicates.

True exactly-once across heterogeneous systems (queue + database) requires distributed transactions or the outbox pattern.

---

## 4. Types / Architectures / Strategies

### Messaging Patterns

### 1. Point-to-Point (Queue)
One producer, one consumer per message. Used for task distribution — work items are load-balanced across a pool of workers.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prod([Producer]) --> q(Queue)
    q --> c1(["Consumer-1<br/>gets message A"])
    q --> c2(["Consumer-2<br/>gets message B"])
    q --> c3(["Consumer-3<br/>gets message C"])

    class prod io
    class q base
    class c1,c2,c3 req
```
*One message goes to exactly one consumer — the queue load-balances work items across the pool instead of broadcasting them.*

Use case: order processing, email sending, background jobs.

### 2. Publish-Subscribe (Topic)
One producer, many consumer groups. Every group gets a full copy of every message.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prod([Producer]) --> top(Topic)
    top -->|"sees all messages"| cgA(["Consumer Group A<br/>analytics service"])
    top -->|"sees all messages"| cgB(["Consumer Group B<br/>notification service"])
    top -->|"sees all messages"| cgC(["Consumer Group C<br/>audit log service"])

    class prod io
    class top base
    class cgA,cgB,cgC req
```
*Unlike point-to-point, every consumer group gets its own full copy of every message — none of them compete for messages.*

Use case: event broadcasting, activity feeds, cache invalidation.

### 3. Request-Reply
Producer sends a request with a reply-to queue; consumer processes and sends response back to that queue. Simulates synchronous RPC over async infrastructure.

```mermaid
sequenceDiagram
    participant P as Producer
    participant RQ as Request Queue
    participant C as Consumer
    participant RY as Reply Queue
    P->>RQ: request, replyTo=Q_reply
    RQ->>C: deliver request
    C->>C: processes
    C->>RY: send response
    RY-->>P: response via Q_reply
```
*Producer and consumer never talk directly — the request carries its own reply-to address, simulating synchronous RPC over async infrastructure.*

Use case: service-to-service calls when you still want decoupling; legacy system integration.

### 4. Fan-Out
One message triggers parallel processing in multiple independent consumers simultaneously. Often implemented with SNS (notification service) → multiple SQS queues.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    es([Event Source]) --> sns
    sns --> q1 --> l1
    sns --> q2 --> l2
    sns --> q3 --> l3

    sns@{ icon: "logos:aws-sns", form: "square", label: "SNS Topic", pos: "b", h: 44 }
    q1@{ icon: "logos:aws-sqs", form: "square", label: "SQS Queue 1", pos: "b", h: 44 }
    q2@{ icon: "logos:aws-sqs", form: "square", label: "SQS Queue 2", pos: "b", h: 44 }
    q3@{ icon: "logos:aws-sqs", form: "square", label: "SQS Queue 3", pos: "b", h: 44 }
    l1@{ icon: "logos:aws-lambda", form: "square", label: "Lambda billing", pos: "b", h: 44 }
    l2@{ icon: "logos:aws-lambda", form: "square", label: "Lambda inventory", pos: "b", h: 44 }
    l3@{ icon: "logos:aws-lambda", form: "square", label: "Lambda notification", pos: "b", h: 44 }

    class es io
```
*One event triggers three independent Lambda consumers in parallel — the classic SNS fan-out to per-purpose SQS queues.*

Use case: e-commerce order placement triggering billing, inventory, and notification in parallel.

---

### Dead Letter Queues

A **Dead Letter Queue (DLQ)** (or Dead Letter Topic in Kafka) is a special queue that receives messages that could not be successfully processed after a maximum number of retries.

### When a message ends up in the DLQ:
- Processing failed repeatedly (max retries exceeded).
- Message TTL (time-to-live) expired before processing.
- Consumer explicitly rejected the message (NACK without requeue in RabbitMQ).
- Message format was invalid or unparseable.

### DLQ Architecture:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    mq(Main Queue) --> cons(["Consumer<br/>delivery attempt 1"])
    cons -->|"FAILS"| r1(["Retry attempt 1"])
    r1 -->|"FAILS"| r2(["Retry attempt 2"])
    r2 -->|"FAILS"| r3(["Retry attempt 3"])
    r3 -->|"max retries exceeded"| dlq(Dead Letter Queue)
    dlq --> alert(["Alerting<br/>PagerDuty"])
    dlq --> review(["Manual review<br/>dashboard"])
    dlq --> reproc(["Reprocessing<br/>after fix"])

    class mq,dlq base
    class cons req
    class r1,r2,r3 lossN
    class alert,review,reproc train
```
*After three failed retries the message is routed to the DLQ instead of blocking the main queue — from there it's alerted on, inspected, and either fixed-and-replayed or discarded.*

### Best practices for DLQ handling:
1. **Always configure a DLQ** on production queues — never silently drop failed messages.
2. **Alert on DLQ depth** — even a single message in the DLQ signals a bug.
3. **Include metadata** in the message: original queue, failure reason, timestamp of first attempt.
4. **Build a reprocessing tool** to move messages from DLQ back to the main queue after fixing the bug.
5. **Inspect DLQ messages** before reprocessing — they may represent poisonous or malformed data.

### Pushing Realtime Updates to Clients

Everything above moves messages between *servers*. A large class of interview problems — live
comments, presence, a ticker, an order-status page, a collaborative cursor — needs the last hop
too: getting an update to a **browser or phone** that is not part of your cluster. The broker
is still the fan-out engine; what changes is the transport at the edge and who pays for the
idle connection.

**Choose the transport first, and defend the choice.**

| Transport | Direction | Connection cost | Reach for | Watch out for |
|---|---|---|---|---|
| **Short polling** | client pulls on a timer | none held; `viewers / interval` req/s | update intervals of 30s+, or anything where staleness is genuinely fine | wasted requests when nothing changed; latency is half the interval on average |
| **Long polling** | client pulls, server holds the request open | one in-flight request per client | a fallback path, or low client counts on infrastructure that cannot hold sockets | a held request occupies a worker unless the server is async; proxies time it out |
| **SSE (Server-Sent Events)** | server to client only | one HTTP connection per client | notifications, feeds, progress, dashboards — the common case | text only, and browsers historically cap connections per origin on HTTP/1.1 (a non-issue over HTTP/2) |
| **WebSocket** | bidirectional | one TCP connection per client | chat, collaborative editing, games — anything with a client-to-server stream | you now own a stateful tier: reconnects, heartbeats, sticky routing, upgrades |
| **WebTransport** | bidirectional over HTTP/3 | one QUIC connection per client | unreliable or unordered streams where head-of-line blocking hurts | newer, and needs the QUIC load-balancing story from [Load Balancing](../load_balancing/load_balancing.md) |

**The default is SSE, and the burden of proof is on WebSocket.** Most "realtime" features are
one-directional: the server has something new and the client displays it. SSE is plain HTTP —
it survives proxies, carries auth headers normally, and reconnects with `Last-Event-ID`
automatically. Reach for WebSocket when the client genuinely streams *to* the server.

**The architecture behind any of them is the same three pieces:**

```mermaid
flowchart LR
    classDef prod   fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef bus    fill:#c678dd,stroke:#9b59b6,color:#fff,font-weight:bold
    classDef gw     fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef client fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef reg    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    svc(["Publishing service"])
    bus(["Pub-sub bus<br/>Kafka topic or Redis channel"])
    gw1(["Gateway 1<br/>60k connections"])
    gw2(["Gateway 2<br/>60k connections"])
    reg[["Subscription registry<br/>topic to connection"]]
    c1(["Clients"])
    c2(["Clients"])

    svc -->|"publish event"| bus
    bus -->|"fan out to every gateway"| gw1
    bus -->|"fan out to every gateway"| gw2
    gw1 -->|"lookup"| reg
    gw1 -->|"SSE / WebSocket"| c1
    gw2 -->|"SSE / WebSocket"| c2

    class svc prod
    class bus bus
    class gw1,gw2 gw
    class reg reg
    class c1,c2 client
```

A **stateless publisher**, a **pub-sub bus**, and a **connection gateway tier** that owns the
sockets. The gateway is the only stateful part, and keeping it thin — connection plus
subscription set, no business logic — is what lets you restart the rest of the system freely.
Every gateway subscribes to the bus so a publisher never needs to know which gateway holds a
given client; that is the design that removes sticky routing from the publish path.

**Connection budget is the capacity question.** A connection is cheap in bytes and expensive
in memory: budget roughly 10-50 KB per idle connection on a JVM or Node gateway, which puts a
practical ceiling around 50-100k connections per instance; BEAM (Erlang/Elixir) and tuned Go
or C gateways reach several hundred thousand to a couple of million. So 5M concurrent viewers
is 50-100 JVM gateways or a handful of BEAM nodes — and that arithmetic, not the protocol
choice, is what decides the design. Note also that connections scale with **concurrent
viewers**, not with request rate, which is the opposite of every stateless tier on this page.

**Design the reconnect path first — it is where these systems actually fail.**

- **Thundering herd on reconnect.** A gateway restart drops 60k clients that all reconnect
  instantly, and the retry wave takes down the replacement. Reconnect with exponential backoff
  **and full jitter**, always.
- **The idle-timeout killer.** Load balancers close idle connections (AWS ALB defaults to 60
  seconds); a feed with nothing to say for a minute is silently disconnected. Send
  application-level heartbeats — an SSE comment line or a WebSocket ping — well inside that
  window, and raise the balancer's idle timeout deliberately.
- **The gap during reconnect.** Messages published while a client was disconnected are gone
  unless something buffered them. Give every event a monotonic id, have the client send the
  last id it saw on reconnect (`Last-Event-ID` for SSE), and replay the gap from a short
  per-topic buffer. Without this, "realtime" quietly means "lossy".
- **Presence is not connection state.** A TCP connection can stay open long after the device
  is gone. Presence needs a heartbeat with a TTL, not a socket-open check.

**When polling is the right answer** — and it often is. If the update interval is measured in
tens of seconds, if clients number in the thousands rather than the millions, or if the page is
open briefly rather than dwelt on, polling costs a bounded, predictable `viewers / interval`
request rate and needs no stateful tier at all. The hybrid that most products land on is push
for the screen the user is currently looking at, polling or fetch-on-navigation for everything
else.

Protocol mechanics — the WebSocket handshake and framing, SSE's wire format, backpressure on a
socket — belong to [backend/websockets_and_sse](../../backend/websockets_and_sse/websockets_and_sse.md).
What belongs here is the choice: which transport, how many gateways, and what happens on
reconnect.

---

## 5. Architecture Diagrams

### Kafka Cluster with Producers, Topics, Partitions, Consumer Groups

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pA(["Producer A<br/>key: user_id"])
    pB(["Producer B<br/>key: order_id"])
    pC(["Producer C<br/>key: region"])

    subgraph cluster["Kafka Cluster — topic: orders"]
        b1["Broker 1<br/>Part 0 (L) · Part 1 (R)"]
        b2["Broker 2<br/>Part 1 (L) · Part 0 (R)"]
        b3["Broker 3<br/>Part 2 (L) · Part 1 (R)"]
    end

    subgraph gOrderSvc["Consumer Group: order-service"]
        c1(["Consumer 1<br/>reads Part 0"])
        c2(["Consumer 2<br/>reads Part 1"])
        c3(["Consumer 3<br/>reads Part 2"])
    end
    subgraph gAnalytics2["Consumer Group: analytics"]
        cx2(["Consumer X<br/>reads Part 0,1"])
        cy2(["Consumer Y<br/>reads Part 2"])
    end

    pA --> b1
    pB --> b2
    pC --> b3
    b1 --> c1
    b2 --> c2
    b3 --> c3
    b1 --> cx2
    b2 --> cx2
    b3 --> cy2

    class pA,pB,pC io
    class b1,b2,b3 base
    class c1,c2,c3,cx2,cy2 req
```
*Offsets are tracked per consumer group, not globally — order-service sits at {Part0: 1042, Part1: 987, Part2: 1105} while analytics lags slightly behind at {Part0: 500, Part1: 499, Part2: 501}; each group replays and falls behind independently.*

### RabbitMQ Routing via Exchanges

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prod([Producers]) --> ex("Topic Exchange: events")
    ex -->|"routing: order.*"| qOrder("Queue: order_processing") --> workers(["Worker Pool"])
    ex -->|"routing: *.error"| qError("Queue: error_handling") --> alertSvc(["Alert Service"])
    ex -->|"routing: #"| qAudit("Queue: audit_log") --> auditSvc(["Audit Service"])
    qAudit -.->|"DLX on failure"| dlq("Queue: dlq")

    class prod io
    class ex,qOrder,qError,qAudit,dlq base
    class workers,alertSvc,auditSvc req
```
*The topic exchange fans out by routing-key pattern to three queues; the audit queue additionally has a dead-letter exchange so undeliverable messages land in a separate DLQ.*

---

## 6. How It Works — Detailed Mechanics

### Consumer Groups and Partitions

This is Kafka-specific but the concept applies broadly to any partitioned system.

### The fundamental rule:
- Within a consumer group, each **partition** is assigned to exactly **one consumer**.
- One consumer can handle multiple partitions.
- A classic consumer group cannot have more active consumers than partitions (extras sit idle). Share groups (KIP-932, production-ready in Kafka 4.2.0) remove that cap: consumers share partitions and acknowledge each record, queue-style. See the [Kafka deep dive](../../backend/kafka_deep_dive/kafka_deep_dive.md).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph topic["Topic: orders (4 partitions)"]
        p0(Partition 0)
        p1(Partition 1)
        p2(Partition 2)
        p3(Partition 3)
    end
    subgraph gOrder["Consumer Group: order-processor (3 consumers)"]
        ca(["Consumer A"])
        cb(["Consumer B"])
        cc(["Consumer C"])
    end
    subgraph gAnalytics["Consumer Group: analytics (2 consumers)"]
        cx(["Consumer X"])
        cy(["Consumer Y"])
    end

    p0 --> ca
    p1 --> ca
    p2 --> cb
    p3 --> cc
    p0 --> cx
    p1 --> cx
    p2 --> cy
    p3 --> cy

    class p0,p1,p2,p3 base
    class ca,cb,cc,cx,cy req
```
*Each consumer group reads all 4 partitions independently — order-processor spreads them across 3 consumers (Consumer A takes two), analytics across 2 — so one group's pace never affects the other's.*

### Rebalancing
When a consumer joins or leaves a group, partitions are reassigned. During rebalancing, consumption pauses. Kafka provides strategies:
- **Eager (stop-the-world)**: all consumers stop, partitions reassigned.
- **Cooperative (incremental)**: only moved partitions pause, others continue.

### Choosing partition count:
- More partitions = more parallelism, but more overhead (file handles, rebalancing time).
- Rule of thumb: `partitions = expected_consumers * 2` (room to scale).
- Partitions cannot be decreased after creation.

**In plain terms.** "Partitions are the unit of parallelism, so your real consumer count is `min(consumers, partitions)` — and since you can add partitions later but never remove them, you over-provision partitions on purpose and let consumers catch up."

That asymmetry is the whole reason for the `expected_consumers * 2` rule. Adding a consumer takes seconds; adding partitions to a live keyed topic changes which partition a key hashes to and breaks per-key ordering across the boundary. You buy the headroom up front because the cheap direction is one-way.

| Symbol | What it is |
|--------|------------|
| `P` | Partition count on the topic. Fixed upward-only after creation |
| `C` | Consumers currently in one group |
| `min(C, P)` | Consumers doing actual work. Anything past `P` sits idle |
| `P / C` | Partitions each consumer carries when they divide evenly |
| `P = C * 2` | The rule of thumb: half your partitions are growth headroom |

**Walk one example.** The 4-partition topic from the diagram above, with both of its groups:

```
  topic orders:  P = 4

  group order-processor   C = 3   -> min(3,4) = 3 active
    A gets 2 partitions, B gets 1, C gets 1   (uneven: 4 does not divide by 3)
    slowest consumer carries 2/4 = 50% of the load

  group analytics         C = 2   -> min(2,4) = 2 active
    X gets 2, Y gets 2                        (even: 4 divides by 2)
    each carries 2/4 = 50% -- balanced

  scale order-processor to C = 6:
    min(6,4) = 4 active, 2 idle. Throughput does not improve at all.

  apply the rule instead: P = C * 2 = 8 partitions for 4 expected consumers
    room to double the group to 8 without ever retouching the topic
```

The uneven 2/1/1 split is the second lesson: pick `P` as a multiple of the consumer counts you expect, or one consumer permanently carries double the load and sets your lag.

---

### Message Ordering

### The challenge:
Strict global ordering across a distributed queue is expensive and limits throughput. Most systems provide weaker ordering guarantees.

### Ordering levels:

| Level                   | How                                          | Cost                            |
|-------------------------|----------------------------------------------|---------------------------------|
| No ordering             | Any consumer, any order                      | Maximum throughput              |
| Per-partition ordering  | Kafka: messages with same key go same partition | Linear per partition           |
| Per-queue ordering      | RabbitMQ single queue with single consumer   | No parallelism                  |
| Global ordering         | Single partition / single consumer           | Throughput limited to one node  |
| FIFO ordering           | SQS FIFO + MessageGroupId                    | Per-group serialization; API-quota bound |

### How to guarantee ordering when you need it:
1. **Use a partition key / routing key**: ensure all related messages (same order ID, same user ID) go to the same partition.
2. **Sequence numbers**: include a sequence number in the message; consumers reorder if needed (out-of-order buffer).
3. **Idempotent + order-insensitive design**: redesign the consuming logic so order does not matter.

---

## 7. Real-World Examples

### Uber — Ride Matching Pipeline

Uber processes millions of location updates per second. Kafka is used to:
- Ingest GPS pings from drivers and riders into location topics.
- Fan out to multiple consumers: dispatch engine, surge pricing, ETA calculator.
- Decouple the mobile app (producer) from all downstream systems.
- Replay events for post-hoc analysis and ML feature engineering.

Key design: partition by city/region to keep related events together, enabling efficient geospatial queries per partition.

### LinkedIn — Activity Streams and Newsfeed

LinkedIn built Kafka internally to handle member activity (post, like, share, connection). Before Kafka, point-to-point pipelines grew to O(n^2) complexity. Kafka simplified to a single stream that all consumers subscribe to independently.

LinkedIn uses Kafka for:
- Real-time newsfeed ranking
- Offline analytics pipelines
- Change Data Capture into Kafka via Brooklin, LinkedIn's own CDC/streaming service (which replaced the earlier Databus), with connectors for Espresso, Oracle and MySQL

### Netflix — Event Pipeline

Netflix uses Apache Kafka as the backbone of its data pipeline, processing trillions of events per day:
- Client playback events (buffering, bitrate changes, errors)
- A/B test logging
- Alerting and anomaly detection (consumer reads stream, checks thresholds)
- ETL into data warehouses (Kafka → Flink → S3 / Redshift)

Netflix's "Keystone" pipeline is the vehicle for that volume: it grew past 1 trillion events/day in 2017 and runs at 2+ trillion today, ingesting several petabytes daily with Kafka at the center.

---

## 8. Tradeoffs

| Consideration             | Notes                                                                         |
|---------------------------|-------------------------------------------------------------------------------|
| Operational complexity    | Kafka clusters require careful tuning (heap, disk, replication factor)        |
| Latency                   | Async inherently adds latency vs direct RPC; usually tens of ms               |
| Message ordering          | Hard to guarantee globally; design to not require it where possible           |
| Duplicate processing      | At-least-once means consumers must be idempotent                              |
| Consumer lag monitoring   | Unbounded lag means consumers are falling behind producers; needs alerting    |
| Schema evolution          | Use Avro + Schema Registry to evolve message formats without breaking consumers|
| Exactly-once complexity   | True end-to-end exactly-once is very hard; design for idempotency instead     |
| Backpressure              | Queue depth is the signal; auto-scaling consumers based on lag depth          |

---

## 9. When to Use / When NOT to Use

### Use message queues when:
- **Workload spikes**: downstream services cannot handle peak throughput directly.
- **Async is acceptable**: the caller does not need an immediate response.
- **Multiple consumers**: different services need the same event (fan-out).
- **Decoupling deployments**: producer and consumer teams deploy independently.
- **Retry and durability**: you need guaranteed delivery with automatic retries.
- **Rate limiting downstream**: protect a slow or expensive service by queuing work.

### Prefer direct API calls when:
- **Immediate response required**: user is waiting for the result synchronously.
- **Simple, low-volume flows**: the overhead of a broker is not justified.
- **Strong consistency needed**: you need a transactional read-your-writes guarantee.

### Prefer event sourcing over queues when:
- You need a **complete audit history** of all state changes.
- Rebuilding state from events is a first-class requirement.
- You want to derive new read models from historical events.

---

## 10. Common Pitfalls

### 1. Assuming the Broker Gives You Exactly-Once

*Broken:* a payment consumer reads a message, charges the card, then crashes before committing its offset. On restart the message is redelivered and the customer is charged twice.

*Fix:* accept at-least-once and make the consumer idempotent. Derive a deterministic key from the message (`payment_id`), claim it with a conditional insert (`INSERT ... ON CONFLICT DO NOTHING`), and only do the side effect if the claim succeeded. Kafka's transactions give exactly-once *within* Kafka (read-process-write inside the cluster); the moment a side effect leaves the broker — a card charge, an email, a third-party API call — the guarantee ends and idempotency is the only thing left.

### 2. Requiring Global Ordering

Ordering is per partition, never across a topic. A design that says "events must be processed in order" without saying *in order per what* has either accidentally specified a single partition — capping throughput at one consumer — or is relying on a guarantee that does not exist. Pick the narrowest ordering key that is actually required (per user, per account, per document) and make it the partition key.

### 3. No Dead Letter Queue, or a DLQ Nobody Watches

Without a DLQ and a max delivery count, one poison message blocks its partition forever and lag grows without bound. With a DLQ but no alert on its depth, failures are silently accumulating in a queue nobody reads — which is worse, because the system looks healthy. Alert on DLQ depth and on message age, and write the redrive procedure before you need it.

### 4. Alerting on Queue Depth Instead of Lag Trend

Depth is a level; what matters is whether it is growing. A queue sitting at 50,000 messages with consumers keeping pace is fine, and one at 500 growing steadily is an incident in twenty minutes. Alert on **consumer lag time** — depth divided by drain rate, expressed in seconds of backlog — and on its derivative.

### 5. Unbounded Retries Amplifying an Outage

A downstream service starts failing, every consumer retries immediately, and the retry traffic is now several times the original load, guaranteeing the dependency never recovers. Retry with exponential backoff and full jitter, cap the attempt count, and move the message to a retry topic with a delay rather than spinning on it in place.

### 6. Publishing Inside the Database Transaction (the Dual Write)

Writing a row and publishing an event are two systems and cannot be made atomic by ordering them carefully. If the commit succeeds and the publish fails, the event is lost forever; if the publish succeeds and the commit rolls back, consumers act on something that never happened. Use the transactional outbox: write the event into a table in the same transaction, and let a relay (or CDC via Debezium) publish it. See [Distributed Transactions](../distributed_transactions/distributed_transactions.md) §4.5.

### 7. Fat Messages

Putting a 5 MB payload in a message multiplies broker storage by the replication factor, blows past default message-size limits, and makes replay expensive. Publish a reference (an object-storage key) and let the consumer fetch the payload — the claim-check pattern.

---

## 11. Technologies & Tools

### Kafka vs RabbitMQ vs SQS

### Side-by-Side Comparison

| Feature                   | Apache Kafka                      | RabbitMQ                         | AWS SQS                          |
|---------------------------|-----------------------------------|----------------------------------|----------------------------------|
| **Type**                  | Distributed event log             | Message broker (AMQP)            | Managed queue service            |
| **Storage**               | Persistent log (configurable TTL) | Queue-type dependent; streams are a replicated log | Managed (up to 14 days)          |
| **Throughput**            | Millions msg/sec (per cluster)    | ~30k msg/sec per quorum queue, 1 KB, RF=3 | Scales automatically (AWS)       |
| **Ordering**              | Per-partition                     | Per-queue                        | FIFO queues only                 |
| **Consumer model**        | Pull (offset-based)               | Push (AMQP)                      | Pull (long polling)              |
| **Replay**                | Yes (seek to offset)              | Streams only (offset/timestamp)  | No                               |
| **Routing**               | Topic + partition key             | Exchanges, routing keys, bindings| Queue URL-based                  |
| **Dead letter**           | Via config (DLT)                  | Built-in DLX                     | Built-in DLQ                     |
| **Protocol**              | Custom binary (TCP)               | AMQP 1.0 and 0-9-1 (core); MQTT, STOMP (plugins) | HTTPS/REST + SQS API             |
| **Ops overhead**          | High (KRaft controllers, brokers) | Medium                           | None (fully managed)             |
| **Exactly-once**          | Yes (Kafka transactions)          | No                               | No (at-least-once)               |
| **Best for**              | High-throughput event streaming   | Complex routing, RPC, tasks      | Simple decoupling on AWS         |

The table above resolves into a single tradeoff: operational burden bought for throughput ceiling.

```mermaid
quadrantChart
    title Throughput vs Operational Overhead
    x-axis Low Ops Overhead --> High Ops Overhead
    y-axis Low Throughput --> High Throughput
    quadrant-1 High throughput, high ops
    quadrant-2 Managed and fast
    quadrant-3 Simple and light
    quadrant-4 Heavy for little gain
    Kafka: [0.88, 0.95]
    RabbitMQ: [0.5, 0.45]
    SQS: [0.08, 0.4]
```
*Kafka trades the highest operational burden (brokers, KRaft controller quorum) for the highest throughput ceiling (millions of msg/sec); SQS inverts that trade — fully managed, but FIFO ordering is bought by serializing each MessageGroupId; RabbitMQ sits in between — its own documentation cites ~30k msg/sec for a single quorum queue with 1 KB messages replicated to all three nodes of a cluster — with moderate ops. Positions are illustrative, drawn from the ratings in the table above.*

### Kafka Deep Dive

Kafka stores messages in an **append-only log** partitioned across brokers. Key concepts:

- **Topic**: a logical stream of messages, split into partitions.
- **Partition**: an ordered, immutable sequence of records. The unit of parallelism.
- **Offset**: each record's position in a partition. Consumers commit offsets to track progress.
- **Consumer Group**: a set of consumers sharing a group ID. Each partition is consumed by exactly one member of the group — enabling parallel processing while preserving order per partition.
- **Retention**: messages are kept for a configured period (e.g., 7 days) regardless of consumption.
- **Log compaction**: optional mode that retains only the latest value per key — useful for changelog topics.

### RabbitMQ Deep Dive

RabbitMQ implements the **AMQP** protocol with a flexible routing model:

- **Exchange types**:
  - `direct`: routes by exact routing key match.
  - `topic`: routes by wildcard pattern (`*.error`, `orders.#`).
  - `fanout`: broadcasts to all bound queues.
  - `headers`: routes by message header attributes.
- **Bindings**: rules connecting an exchange to a queue.
- **Dead Letter Exchange (DLX)**: messages that cannot be delivered or are rejected are forwarded to a DLX for inspection.
- **Priority queues**: a classic queue declared with `x-max-priority` delivers higher-priority messages first; the producer sets each message's priority.
- **Acknowledgment modes**: auto-ack (at-most-once) or manual-ack (at-least-once).

### SQS Deep Dive

Amazon SQS is a fully managed queuing service with two variants:

- **Standard Queue**: at-least-once, best-effort ordering, near-unlimited throughput.
- **FIFO Queue**: exactly-once within a 5-minute deduplication window, strict ordering per `MessageGroupId`. Throughput is quota'd per API action rather than per message, and the quota depends on whether **high throughput mode** is enabled and whether you batch (a batch carries up to 10 messages in one API call, so batching multiplies effective message rate by up to 10x). Look up the current per-region TPS quotas in the SQS "message quotas" page — they have been raised repeatedly and vary by region.
- **Visibility Timeout**: when a consumer receives a message, it becomes invisible to others for a configured period. If not deleted in time, the message reappears for reprocessing.
- **Long Polling**: consumers wait up to 20 seconds for messages, reducing empty responses and cost.
- **Fair queues**: on a standard queue, setting `MessageGroupId` to a tenant id turns on noisy-neighbor protection with no consumer change. When one tenant holds a disproportionate share of in-flight messages, SQS returns other tenants' messages first, so a single tenant's backlog raises only its own dwell time. On a standard queue the group id does not enforce ordering, and SQS never rate-limits the noisy tenant: its messages flow whenever consumers have spare capacity. Watch `ApproximateNumberOfMessagesVisibleInQuietGroups` next to the queue-wide `ApproximateNumberOfMessagesVisible` to confirm quiet tenants stay unaffected during a spike.

---

## 12. Interview Questions with Answers

**Q: What is the difference between a message queue and a message broker?**
**Short:** A message queue is a plain FIFO buffer; a broker adds routing, exchanges, and features like DLQs.

A queue is a simple FIFO buffer; a message broker adds routing, exchange logic, protocol support (AMQP), and features like dead letter exchanges and priority queues. RabbitMQ is a broker; SQS is a queue.

**Q: What is at-least-once delivery and why does it require idempotent consumers?**
**Short:** At-least-once delivery redelivers on missed ACKs, so consumers must handle duplicate messages safely.

The broker redelivers if no ACK is received before timeout. This can result in duplicate deliveries. Idempotent consumers handle duplicates safely — processing the same message twice has the same effect as processing it once.

**Q: How does Kafka guarantee message ordering?**
**Short:** Kafka only guarantees ordering within a single partition, not across partitions.

Kafka guarantees ordering within a single partition. Assign a consistent partition key (e.g., order ID) so all related messages land in the same partition. Global ordering across partitions is not guaranteed.

**Q: What is a Dead Letter Queue and when would you use it?**
**Short:** A dead letter queue holds messages that failed processing after max retries, isolating poison messages.

A DLQ holds messages that could not be processed after max retries. Use it to prevent a poison message from blocking the queue, allow manual inspection, and enable replay after fixing the root cause.

**Q: How does Kafka's consumer group model enable parallel processing?**
**Short:** Kafka assigns each partition to one consumer per group, so adding consumers up to partition count scales parallelism linearly.

Each partition is consumed by at most one consumer within a group. Adding consumers up to the partition count increases parallelism linearly. Multiple consumer groups each receive all messages independently.

**Q: How would you scale a message queue system to handle a 10x traffic spike?**
**Short:** Scale consumers up to partition count, add partitions ahead of time, and autoscale on consumer lag.

Scale consumers horizontally (add instances up to partition count). If more parallelism is needed, increase partition count (pre-plan this). Use auto-scaling based on consumer lag metrics. Kafka's broker layer scales by adding brokers and rebalancing partitions.

**Q: How do you handle schema changes in a message queue without breaking consumers?**
**Short:** Use a schema registry with backward-compatible changes and deploy new consumers before producers change.

Use a Schema Registry with Avro or Protobuf. Apply backward-compatible changes only (add optional fields). Deploy new consumers before changing producers (consumer-first deployment). Never rename or remove fields without a versioning strategy.

**Q: What is the visibility timeout in SQS and why does it matter?**
**Short:** SQS visibility timeout hides a message from other consumers until it's deleted or the timeout expires.

When a consumer reads a message, it becomes invisible to others for the visibility timeout duration. If the consumer does not delete it in time, the message reappears. Set visibility timeout to slightly longer than max expected processing time to avoid duplicate processing.

**Q: What is Kafka log compaction and when would you use it?**
**Short:** Kafka log compaction keeps only the latest message per key, ideal for changelog-style state topics.

Log compaction retains only the latest message per key. Older values for the same key are garbage collected. Use it for changelog topics that represent the current state of an entity (e.g., user profile updates), where only the latest state matters.

**Q: How do you prevent a slow consumer from causing the message queue to grow indefinitely?**
**Short:** Monitor consumer lag, autoscale consumers, apply backpressure, and set message TTL to bound growth.

Monitor consumer lag with alerts. Auto-scale consumers when lag exceeds a threshold. Apply backpressure to producers if lag is critical. Set message TTL so old messages expire rather than accumulating. Implement circuit breakers to stop producing to a queue when consumers are overwhelmed.

**Q: How would you implement exactly-once processing end-to-end with Kafka?**
**Short:** Combine Kafka's idempotent producer and transactional API with an outbox pattern on the consumer side.

Use Kafka's idempotent producer (enable.idempotence=true) and transactional API to atomically write to Kafka and commit offsets. For the consumer-to-database leg, use the outbox pattern or transactional writes where the database operation and offset commit are in the same transaction.

**Q: What happens when a Kafka broker fails?**
**Short:** A new in-sync replica is elected leader when the broker holding a partition's leader fails.

Kafka replicates each partition across multiple brokers (replication factor, typically 3). One replica is the leader; others are followers. If the leader fails, one of the in-sync replicas (ISR) is elected as the new leader. Producers and consumers reconnect and continue with minimal interruption.

**Q: Why is `acks=1` dangerous for payment-critical topics even with replication factor 3?**
**Short:** acks=1 acknowledges before followers replicate, so a leader crash right after can permanently lose the batch.

With `acks=1` the producer gets an acknowledgment as soon as the partition leader has the write, before any follower replicates it — so a leader crash in that window loses the batch permanently despite RF=3. The Uber case study hit exactly this: producers used `acks=1` "for performance," a broker crashed before replicating a batch, and 800 payment events were lost with no way to recover them. The fix is `acks=all` combined with `min.insync.replicas=2`, which guarantees every acknowledged write is durable on at least 2 of the 3 replicas; the measured cost was only 8ms of added p99 latency. Match the acks setting to the topic's loss tolerance — `acks=1` is fine for disposable metrics, never for money.

**Q: How do you choose the partition count for a new Kafka topic, and why does over-provisioning hurt?**
**Short:** Size for maximum expected consumer parallelism with headroom, since partitions can be added but never removed.

Size partitions for your maximum expected consumer parallelism with growth headroom, since consumers in a group can never exceed the partition count and partitions can only ever be added, never removed. The Uber case study picked 96 partitions for a largest consumer group of 16 — roughly 4x headroom — and at 4x peak that still leaves each partition carrying only ~208 events/sec, about 83 KB/s at 400 bytes an event, orders of magnitude under the ~10 MB/s per-partition guideline. Over-provisioning has real costs the module calls out: each partition consumes file handles and controller metadata, and rebalances take longer with more partitions to reassign, so tens of thousands of partitions on a topic actively degrades the cluster. Start with roughly `expected_consumers * 2` to `* 4` and add partitions later if needed — the reverse operation doesn't exist.

**Q: Why do the Uber pipeline's events carry small deltas instead of the full ride object?**
**Short:** Thin delta events cut network and storage cost dramatically versus embedding the full object on every event.

Embedding full state multiplies network and storage cost by the payload ratio on every single event, while most consumers only need to know what changed. The case study's third pitfall quantifies it: full ride objects (driver profile, route polyline, fare breakdown) made each event ~5 KB, and at 5,000 events/sec that is 25 MB/s of produce traffic, which RF=3 and four consumer groups multiply to roughly 175 MB/s of cluster traffic; slimming events to deltas (`ride_id`, `from_state`, `to_state`, timestamp, minimal context) cut them to ~400 bytes — a 12x network reduction. The tradeoff is that a consumer needing full state must fetch it from the source-of-truth service, adding a read dependency; that's acceptable because only a minority of consumers need it and the ride service is already built for reads. Default to thin events with a stable ID for lookup, and only embed full state when consumers genuinely cannot tolerate the extra fetch.

**Q: A ride's COMPLETED event was processed before its IN_PROGRESS event — how does that happen with a single partition key, and what fixes it?**
**Short:** Producer retries without idempotence can reorder messages within a partition even under a single key.

Producer retries without idempotence can reorder messages within a partition, because a failed batch is retried while later batches are already in flight. The Uber case study's second pitfall shows the mechanics: a transient broker error made the producer retry IN_PROGRESS, and with multiple in-flight requests the retried message landed behind COMPLETED, breaking the per-ride state machine even though both events shared a partition. The fix is `enable.idempotence=true`, which assigns per-partition sequence numbers so the broker rejects out-of-sequence duplicates and preserves order across retries (while allowing up to 5 in-flight requests per connection). Enable idempotence on any producer whose events form an ordered sequence — per-partition ordering is only guaranteed when retries can't shuffle the queue.

**Q: A queue is supposed to "absorb spikes" — so what actually happens when consumers stay slower than producers, and how do the brokers differ?**
**Short:** A queue defers a capacity deficit rather than solving it, and each broker fails differently once limits are hit.

The queue does not remove a capacity deficit, it defers the failure, and each broker fails differently once the deferral runs out. Kafka never rejects a producer for consumer slowness: the log grows until `retention.ms` or `retention.bytes` evicts the oldest segments, at which point a consumer further behind than retention gets an `OffsetOutOfRange` and, under the default `auto.offset.reset`, skips forward — silent data loss rather than an error. RabbitMQ applies real backpressure instead: `x-max-length` / `x-max-length-bytes` with `x-overflow` set to `drop-head` (the default), `reject-publish` or `reject-publish-dlx`, plus broker-wide memory and free-disk alarms that block every publishing connection cluster-wide until the pressure clears (consumers keep running). SQS has no depth limit at all — the queue just grows and you pay for it. The four levers, cheapest first: bound in-flight work per consumer (`max.poll.records`, RabbitMQ channel `prefetch`), autoscale on consumer lag rather than CPU, load-shed or sample low-value events at the producer, and split non-critical high-volume events onto their own topic so shedding is even possible. Alert on the arrival-minus-service gap staying positive and on `lag / service_rate` — "seconds of backlog" — because that is the number directly comparable to your retention window.

**Q: For a live-updating page, how do you choose between polling, SSE, and WebSocket?**
**Short:** Default to SSE for server-to-client updates, WebSocket only when the client also streams, and polling when the update interval is tens of seconds.

Start from direction and dwell time, not from which protocol sounds most real-time. If the flow is one-directional — the server has something new and the client renders it — **SSE** is the default: it is plain HTTP, so it passes proxies and auth headers normally, and the browser reconnects on its own and resends `Last-Event-ID` so you get gap recovery for free. Reach for **WebSocket** only when the client genuinely streams *to* the server too (chat, collaborative editing, games), because a bidirectional socket makes you the owner of a stateful tier: heartbeats, reconnect storms, sticky routing, and rolling upgrades that drop every connection. **Polling** is the right answer more often than candidates expect — if the update interval is 30 seconds or more, or the screen is glanced at rather than dwelt on, it costs a bounded `viewers / interval` request rate and needs no stateful tier at all. The shape most products settle on is hybrid: push for the screen currently open, fetch-on-navigation for everything else. Say the capacity consequence aloud, because it is the real difference: polling scales with request rate, push scales with concurrent viewers.

**Q: How many servers do you need to hold 5 million concurrent push connections?**
**Short:** Roughly 50-100 JVM-style gateways at 50-100k connections each, or a handful of BEAM or tuned Go nodes at up to a million.

Between a handful and about a hundred, depending entirely on the runtime — and the arithmetic matters more than the protocol. An idle connection costs memory, not CPU: budget roughly 10-50 KB per connection on a JVM or Node gateway once socket buffers, TLS state, and per-connection objects are counted, which puts a practical ceiling near 50-100k connections per instance, so 5M needs 50-100 gateways plus headroom. A BEAM runtime (Erlang/Elixir, which is why WhatsApp and Discord are built on it) or a carefully tuned Go or C gateway reaches several hundred thousand to around a million per node, turning the same problem into a handful of machines. Three things move the number: TLS session state, per-connection application state (keep the gateway thin — connection plus subscription set, no business logic), and the file-descriptor and ephemeral-port limits you must raise explicitly. The reason this is the capacity question rather than a detail is that a push tier scales with **concurrent viewers**, not with request rate — traffic can be zero while the fleet is at capacity, so autoscaling on CPU or QPS will size it wrongly in both directions.

**Q: A push gateway restarts and drops 60,000 connections — what breaks, and how do you design for it?**
**Short:** All 60,000 clients reconnect at once and the replacement collapses; fix it with jittered backoff plus event-id-based replay of the gap.

Two things break, and they compound. First, every dropped client reconnects at the same instant, so the replacement gateway receives 60,000 simultaneous handshakes plus 60,000 subscription re-registrations — the thundering herd, which routinely takes down the very node meant to absorb it and then oscillates. Reconnect with exponential backoff **and full jitter** (`sleep = random(0, min(cap, base * 2^attempt))`); jitter, not backoff, is what actually spreads the wave. Second, every message published during the gap is gone, because a pub-sub fan-out delivers to connections that exist at publish time and nothing buffered the rest — so "realtime" quietly becomes "lossy" in exactly the incident where users are watching. Give every event a monotonic id per topic, keep a short buffer (a Redis stream or a few minutes of a Kafka topic), have the client send the last id it saw on reconnect, and replay the gap before resuming the live stream. Design this path first: a push system's correctness is almost entirely determined by what happens on reconnect, and the happy path is the easy half.

---

## 13. Best Practices

### Idempotency
Design consumers so that processing the same message multiple times produces the same outcome. Use:
- A deduplicated message ID stored in a database.
- Natural idempotency in the operation (e.g., `SET balance = X` vs `ADD balance += X`).
- Conditional writes / optimistic locking.

### Poison Messages
A poison message is one that consistently causes consumer failures and blocks the queue. Mitigations:
- Configure a max delivery count / retry limit.
- Route to DLQ after limit exceeded.
- Alert on DLQ depth immediately.
- Implement a circuit breaker in the consumer to stop retrying temporarily.

### Monitoring Consumer Lag
Consumer lag = (latest offset in partition) - (consumer's committed offset). High lag means:
- Consumers are too slow — scale out.
- A consumer is stuck — alert and investigate.
- A deployment issue — check consumer error logs.

Tools: Kafka's `kafka-consumer-groups.sh`, Burrow, Confluent Control Center, Datadog.

**Stated plainly.** "Lag is a stock, not a flow — it is the running total of every message that arrived faster than you consumed it, so what actually matters is the *gap* between arrival rate and service rate, and how long that gap has been open."

Alerting on absolute lag alone is the classic mistake. A lag of 50,000 that is shrinking is fine; a lag of 5,000 that is growing is an outage in twenty minutes. The derivative is the signal.

| Symbol | What it is |
|--------|------------|
| `lag` | `latest offset - committed offset`, in messages, per partition |
| `A` | Arrival rate — messages produced per second |
| `S` | Service rate — messages the group can consume per second |
| `A - S` | The gap. Positive means lag grows; negative means it drains |
| growth | `(A - S) x elapsed_seconds` — messages of lag accumulated |
| drain time | `lag / (S - A)` — seconds to reach zero, once `S > A` |

**Walk one example.** A group serving 1,200/sec that meets a burst, then recovers:

```
  phase 1 -- burst, A = 2,000/s, S = 1,200/s, for 10 minutes
    gap     = 2,000 - 1,200        =   800 msg/s
    growth  =   800 x 600 s        = 480,000 messages of lag

  phase 2 -- burst ends, A back to 1,000/s, S still 1,200/s
    gap     = 1,000 - 1,200        =  -200 msg/s  (draining)
    drain   = 480,000 / 200        = 2,400 s = 40 minutes

  phase 3 -- instead, double the group: S = 2,400/s
    gap     = 1,000 - 2,400        = -1,400 msg/s
    drain   = 480,000 / 1,400      =   343 s = 5.7 minutes
```

A 10-minute burst took 40 minutes to clear on the original capacity. That ratio — recovery far longer than the incident — is why lag alarms need to fire on the gap turning positive, not on lag crossing a threshold.

### Backpressure and Flow Control

The opening table sells the queue as the thing that "absorbs spikes so consumers drain at
their own pace." That is true only while the queue has somewhere to put the spike. A queue
does not remove a capacity deficit — the lag arithmetic above shows it converts an
*immediate* failure into a *deferred* one, and if `A > S` for long enough the deferral runs
out. Where it runs out depends on the broker:

- **Kafka** never rejects a producer for consumer slowness — the log just grows until
  `retention.ms` or `retention.bytes` evicts the oldest segments. A consumer further behind
  than retention does not "catch up"; it gets an `OffsetOutOfRange` and skips forward, and
  those messages are **gone**. Silent data loss, not an error.
- **RabbitMQ** applies real backpressure. Queues have `x-max-length` / `x-overflow`
  (`drop-head`, `reject-publish`, or dead-letter), and broker-wide memory and disk alarms
  block publishing connections entirely until the pressure clears.
- **SQS** has no depth limit at all — the queue simply grows, and you pay for it.

So "the queue absorbs it" is a broker-specific claim, and the three failure modes are
different enough that you must design for yours. Four levers, cheapest first:

1. **Consumer-side flow control.** Bound in-flight work: Kafka's `max.poll.records` and
   RabbitMQ's per-channel `prefetch` (QoS) stop a consumer from pulling more than it can
   process before its next heartbeat. A consumer that pulls 5,000 records and takes longer
   than `max.poll.interval.ms` to process them is ejected from the group, triggering a
   rebalance that makes the lag worse — the classic backpressure own-goal.
2. **Autoscale on lag, not CPU.** Lag is the only metric that sees the deficit; a consumer
   pinned at 40% CPU while lag climbs is waiting on a downstream, and CPU-based scaling will
   never react.
3. **Load-shed at the producer.** When lag crosses a ceiling, start rejecting or sampling
   low-value events at the edge. This is the only lever that reduces `A` rather than raising
   `S`, and it is the one people reach for last instead of first.
4. **Separate the topics.** Non-critical high-volume events sharing a topic with critical
   ones means the critical ones inherit the backlog. Split them so shedding is possible.

The signal to alert on is `A - S` turning positive and *staying* positive, plus the ratio
`lag / S` — "seconds of backlog," which is directly comparable to your retention window and
tells you how long you have before the loss above starts.

### Schema Management
- Use Apache Avro with a Schema Registry (Confluent) for structured messages.
- Never break the schema contract — add optional fields only, never remove or rename fields.
- Version your schemas; consumers should handle unknown fields gracefully.

### Partitioning Strategy
- Choose partition keys that distribute load evenly (avoid hot keys like `region=US` for all traffic).
- Co-locate related messages (same entity ID → same partition) to preserve ordering.
- Plan for future partition count increases — partitions can only be added, never reduced.

---

### Cross-Perspective: LLD Connections

**LLD View — Design Patterns That Implement Message Queues**

- **Observer / Producer-Consumer** — Message queues implement both: publishers emit events to a topic without knowing who subscribes; consumers receive asynchronously. This is Observer at infrastructure scale with persistence and guaranteed delivery.
- **Command** — Messages are serialized Command objects: they encapsulate an action, its parameters, and metadata (timestamp, correlation ID). Dead-letter queues hold failed commands for inspection or retry — the Command history pattern at system scale.
- **Strategy** — Routing strategies (topic-based, content-based, header-based), delivery guarantees (at-most-once, at-least-once, exactly-once), and consumer group assignment are interchangeable Strategy implementations.
- **Iterator** — Kafka consumers iterate over partition offsets. Committing the offset advances the iterator; seeking to an earlier offset replays messages — a stateful, resettable Iterator.

---

**Cross-references:** [backend/kafka_deep_dive](../../backend/kafka_deep_dive/kafka_deep_dive.md) (partitions, consumer groups, ISR, exactly-once semantics), [backend/messaging_patterns](../../backend/messaging_patterns/messaging_patterns.md) (competing consumers, pub/sub, saga via messaging), [backend/event_driven_fundamentals](../../backend/event_driven_fundamentals/event_driven_fundamentals.md), [spring/spring_messaging](../../spring/spring_messaging/spring_messaging.md) (`@KafkaListener`, JMS, RabbitMQ templates), [devops/event_streaming_operations](../../devops/event_streaming_operations/event_streaming_operations.md) (running and operating Kafka clusters), [fastapi/message_queues_and_event_driven](../../fastapi/message_queues_and_event_driven/message_queues_and_event_driven.md) (Celery and FastAPI background processing). Related HLD pages: [Long-Running Tasks and Workflows](../long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) (queue, worker pool and job table for long work), [Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md) (queues as a rung on the write ladder), [Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md) (why ordering holds within a partition and not across), [Design Instagram Photo Sharing](../case_studies/design_instagram_photo_sharing.md) (upload-complete and media-ready events), [Design an Online Auction](../case_studies/design_online_auction.md) (a replayable per-auction bid log), [Design an Online Judge](../case_studies/design_online_judge.md) (judge lanes and at-least-once delivery), [Design Tinder](../case_studies/design_tinder.md) (at-least-once swipe consumers).

---

## 14. Case Study

### Case Study 1: Ride-Matching Pipeline

### Context
A ride-hailing company needs to match rider requests to nearby drivers in real time, handling 100,000+ concurrent requests during peak hours.

### Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    rider(["Rider App"]) --> gw
    driver(["Driver App"]) --> gw
    gw --> locTopic("location-updates topic<br/>128 partitions, keyed by city")

    locTopic --> dispatch["Dispatch Engine<br/>Consumer Group: dispatch"]
    dispatch --> match("Matches riders<br/>to drivers")
    match --> rideTopic("ride-events topic")
    rideTopic --> notify(["Notification Service<br/>push to apps"])
    rideTopic --> billing(["Billing Service<br/>fare calculation"])
    rideTopic --> analytics(["Analytics Service<br/>surge pricing ML"])

    locTopic --> eta["ETA Service<br/>Consumer Group: eta"]
    locTopic --> surge["Surge Pricing<br/>Consumer Group: surge"]

    gw@{ icon: "logos:aws-api-gateway", form: "square", label: "API Gateway", pos: "b", h: 44 }

    class rider,driver io
    class match mathOp
    class locTopic,rideTopic base
    class dispatch,eta,surge,notify,billing,analytics req
```
*Location pings fan out to three independent consumer groups (dispatch, ETA, surge); the dispatch group's match decision emits a second topic that itself fans out to notification, billing, and analytics.*

### Key Design Decisions
1. **Partition by city**: keeps location events local to a regional consumer, reducing cross-region latency.
2. **At-least-once with idempotent dispatch**: if dispatch processes the same ride request twice, the second attempt is a no-op (ride already matched).
3. **Separate consumer groups**: dispatch, ETA, and surge pricing each consume independently — a slow analytics job does not block real-time dispatch.
4. **DLQ for failed matches**: if dispatch cannot find a driver (no availability), the event goes to a DLQ for rider notification ("no cars nearby").
5. **Short retention (1 hour)**: location pings older than 1 hour are irrelevant, keeping Kafka storage manageable.

---

---

### Case Study 2: Uber Kafka Pipeline for Ride State Events

### Problem Statement

Uber must propagate every ride state transition (REQUESTED → DRIVER_ASSIGNED → EN_ROUTE → ARRIVED → IN_PROGRESS → COMPLETED → PAID) to multiple independent consumers in real time. Scale:

- 15M rides/day × ~6 state events = 90M events/day
- Throughput: 1,000 events/sec sustained, 5,000/sec during commute peaks
- Latency SLA: p99 producer-to-consumer < 200 ms
- Durability: zero event loss for payment-critical events
- Ordering: events for the same ride must be processed in order
- Consumers (independent processing): pricing/surge, push notifications, analytics, fraud detection, payments/revenue
- Retention: 7 days for replay; long-term archival to S3

Each consumer team owns their service and consumes at their own pace. A producer outage in one consumer must not block ride events from flowing.

**Put simply.** "Every business object emits a fixed number of events, so event volume is entity volume times events-per-entity — and the number you must actually size for is the peak, which here is roughly five times the daily average."

Sizing on the daily average is how capacity plans fail. The average tells you storage; the peak tells you partition count, consumer count, and whether the SLA holds. Both come out of the same three inputs.

| Symbol | What it is |
|--------|------------|
| rides/day | `15,000,000` business entities per day |
| events/ride | `~6` state transitions, REQUESTED through PAID |
| events/day | `rides x events-per-ride` |
| sustained rate | `events/day / 86,400` — the daily average, in events/sec |
| peak rate | `5,000/sec` during commute hours — what you actually size for |
| peak factor | `peak / sustained` — the burstiness multiplier |

**Walk one example.** The three stated inputs, pushed through to a sizing number:

```
  events/day   = 15,000,000 rides x 6 events    = 90,000,000 events/day

  sustained    = 90,000,000 / 86,400 s          =  1,042 events/sec
                 (quoted as "1,000/sec sustained" -- rounded)

  peak         =                                   5,000 events/sec
  peak factor  = 5,000 / 1,042                  =    4.8x

  byte rate at ~400 bytes/event (decision 8)
    sustained  = 1,042 x 400 B                  =    417 KB/sec
    peak       = 5,000 x 400 B                  =  2,000 KB/sec = 2.0 MB/sec
```

Two megabytes a second at peak is a tiny load for a 12-broker Kafka cluster — which tells you immediately that this design is not sized by throughput at all. It is sized by ordering (one partition per ride key), durability (RF=3), and consumer parallelism.

### Architecture Overview

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    svc(["Ride state machine<br/>service"]) -->|"produce: key=ride_id"| cluster("Kafka cluster: 12 brokers, RF=3<br/>topic ride.state.events<br/>96 partitions · 7-day retention")

    cluster --> pricing["pricing group<br/>8 consumers"]
    cluster --> notify["notify group<br/>16 consumers"]
    cluster --> fraud["fraud group<br/>8 consumers"]
    cluster --> payments["payments group<br/>4 consumers"]

    payments -->|"failed msgs"| dlq(["DLQ topic"])

    class svc io
    class cluster base
    class pricing,notify,fraud,payments req
    class dlq lossN
```
*One partitioned topic (96 partitions, ride_id-keyed) feeds four independent consumer groups; only the payments group's failures spill into a dead-letter topic.*

### Key Design Decisions

1. **Partition key = `ride_id`** — All events for one ride land on the same partition, guaranteeing in-order delivery per ride. Different rides can be processed in parallel.
   - *Alternative rejected*: partition by `driver_id` — would serialize unrelated rides by the same driver and starve some partitions.

2. **96 partitions** — Allows up to 96 consumers per consumer group. Sized for 4x current peak (~208 events/sec/partition at 4x peak). More than the consumer count gives room to scale up without rebalancing the topic.

**What this actually says.** "Pick the partition count from the consumer parallelism you will ever need, not from the byte rate — then check that the resulting per-partition load is comfortably below what one partition can serve."

Partition count is a ceiling on concurrency and a floor on ordering granularity at the same time. Ninety-six here is chosen so the largest group (notify, 16 consumers) could grow six-fold without ever touching the topic, and the per-partition rate that falls out is almost negligible.

| Symbol | What it is |
|--------|------------|
| `P` | `96` partitions on `ride.state.events` |
| peak | `5,000 events/sec` at commute hours |
| `4x peak` | `20,000 events/sec` — the design target with headroom |
| per-partition | `target rate / P` — load one partition must carry |
| max group size | `P` — a group can never exceed 96 working consumers |

**Walk one example.** The four group sizes against the same 96 partitions:

```
  per-partition load
    at sustained 1,042/s  ->  1,042 / 96  =    10.9 events/sec/partition
    at peak      5,000/s  ->  5,000 / 96  =    52.1 events/sec/partition
    at 4x peak  20,000/s  -> 20,000 / 96  =   208.3 events/sec/partition

  group headroom (P = 96)
    group      consumers   partitions each   room to grow
    -------    ---------   ---------------   ------------
    notify        16          96/16 = 6         6.0x
    pricing        8          96/8  = 12       12.0x
    fraud          8          96/8  = 12       12.0x
    payments       4          96/4  = 24       24.0x
```

Even at four times peak, one partition carries about 208 events/sec — roughly 83 KB/sec at 400 bytes an event. The partitions exist for consumer slots and per-ride ordering, not for throughput.

3. **Replication factor 3, min.insync.replicas=2** — Tolerates one broker failure without losing writes. Combined with `acks=all`, every committed write is durable on at least 2 brokers.

4. **Independent consumer groups, not a shared queue** — Each downstream system reads independently with its own offset. A slow consumer (fraud) cannot back up the others.
   - *Alternative rejected*: RabbitMQ fanout — harder to replay history, weaker throughput at this scale.

5. **Idempotent producer with `enable.idempotence=true`** — Eliminates duplicates on producer retries (one of Kafka's exactly-once primitives).

6. **Effectively-once for the payments consumer** — Kafka transactions cannot include a Postgres write, so the consumer writes the charge and the consumed offset (or the event id into a `processed_event_ids` table) in one Postgres transaction. On restart it resumes from the offset stored in Postgres, and a redelivered event hits the unique key and does nothing.

7. **Dead-letter topic per consumer group** — On processing failure (e.g., bad payload), the consumer publishes to `<group>.dlq` and commits the offset. A separate replay tool inspects DLQ messages for manual intervention.

8. **Events carry deltas, not full state** — Each event carries `ride_id`, `from_state`, `to_state`, `timestamp`, and minimal context (e.g., `assigned_driver_id`). Full ride state is fetched from the source-of-truth service if needed, reducing message size from ~5 KB to ~400 bytes.

### Implementation

Producer configuration (Java):

```java
Properties props = new Properties();
props.put("bootstrap.servers", "kafka-1:9092,kafka-2:9092,kafka-3:9092");
props.put("key.serializer",   "org.apache.kafka.common.serialization.StringSerializer");
props.put("value.serializer", "io.confluent.kafka.serializers.KafkaAvroSerializer");
props.put("acks", "all");
props.put("enable.idempotence", "true");
props.put("max.in.flight.requests.per.connection", "5");
props.put("compression.type", "lz4");
props.put("linger.ms", "10");
props.put("batch.size", "32768");

KafkaProducer<String, RideStateEvent> producer = new KafkaProducer<>(props);

producer.send(new ProducerRecord<>(
    "ride.state.events",
    rideId,                       // partition key
    event));
```

Consumer with manual commit and DLQ:

```java
consumer.subscribe(List.of("ride.state.events"));
while (running) {
  ConsumerRecords<String, RideStateEvent> recs = consumer.poll(Duration.ofMillis(500));
  boolean commit = true;
  for (ConsumerRecord<String, RideStateEvent> rec : recs) {
    try {
      pricingService.recalculateSurge(rec.value());
    } catch (PoisonPillException e) {
      // Unprocessable payload: park it and move past it, or it blocks the partition.
      dlqProducer.send(new ProducerRecord<>("pricing.dlq", rec.key(), rec.value()));
    } catch (TransientException e) {
      // Rewind to THIS record so the next poll redelivers it, and skip the
      // commit so nothing past it is marked done. Never `return` here: that
      // would exit the loop and silently stop the consumer.
      consumer.seek(new TopicPartition(rec.topic(), rec.partition()), rec.offset());
      commit = false;
      break;
    }
  }
  if (commit) consumer.commitSync();
}
```

Topic creation:

```bash
kafka-topics.sh --create \
  --topic ride.state.events \
  --partitions 96 \
  --replication-factor 3 \
  --config min.insync.replicas=2 \
  --config retention.ms=604800000 \
  --config compression.type=lz4
```

### Tradeoffs

| Approach | Throughput | Ordering | Replay | Operational complexity |
|----------|-----------|----------|--------|----------------------|
| Kafka (chosen) | Very high (10M+/s) | Per-partition | Yes (offset reset) | High (broker ops) |
| RabbitMQ | ~30k/s per quorum queue at 1 KB, RF=3 | Per-queue FIFO | Streams only | Medium |
| AWS SQS | Standard: near-unlimited; FIFO: bounded per group | FIFO queue only | No | Low (managed) |
| AWS Kinesis | High | Per-shard | 24h default, up to 365 days | Medium (managed) |

### Metrics & Results

- p50 producer-to-consumer latency: 35 ms
- p99 producer-to-consumer latency: 140 ms (SLA: 200 ms)
- Sustained throughput: 1,200 events/sec; peak handled: 5,400 events/sec
- Consumer lag: < 500 messages per partition at steady state
- Zero data loss in 18 months of production operation
- Broker failover (1 broker killed): consumers paused ~3 seconds during leader election
- Storage: ~800 GB across 12 brokers (~66 GB each; 7-day retention, RF=3, LZ4 compression)

**What it means.** "Retention is not a time setting, it is a disk purchase — the bytes you must own are your byte rate multiplied by how long you keep it, and then multiplied again by the replication factor."

The `x RF` at the end is the term people forget, and it is the one that triples the bill. Retention and replication are independent knobs that multiply: cutting retention from 7 days to 3 saves the same proportion as dropping RF from 3 to 1, but only one of those is safe.

| Symbol | What it is |
|--------|------------|
| event rate | `90,000,000` events/day |
| event size | `~400 bytes` after decision 8 trimmed it from ~5 KB |
| retention | `7 days` = `retention.ms=604800000` |
| `RF` | Replication factor `3` — every byte stored on three brokers |
| retained bytes | `rate x size x retention x RF` |
| per broker | `total / 12` brokers |

**Walk one example.** The topic config, converted into disk:

```
  daily bytes    = 90,000,000 x 400 B            =    36 GB/day
  x retention    =         36 x 7 days           =   252 GB (one copy)
  x RF           =        252 x 3                =   756 GB (all replicas)
  per broker     =        756 / 12               =    63 GB each

  reported: ~800 GB -- the extra ~45 GB (about 6%) is record headers,
  Avro schema IDs, and the .index/.timeindex files Kafka keeps beside
  every log segment. LZ4 pulls the other way, so the two roughly cancel.

  what decision 8 was worth (5 KB full state vs 400 B deltas):
    5,000 B/event -> 90,000,000 x 5,000 x 7 x 3  = 9,450 GB = 9.45 TB
    ratio 9,450 / 756                            = 12.5x more disk
```

That last line is why "events carry deltas, not full state" is a storage decision as much as a bandwidth one: the 12.5x message-size reduction shows up multiplied by both retention and replication factor.

### Common Pitfalls / Lessons Learned

1. **Fraud consumer lag during demand spikes** — Broken: fraud detection (heavy ML inference) consumed at 800 events/sec while peak was 5,000/sec; lag grew to 2M messages in 30 minutes. Fix: scaled the consumer group from 4 to 16 instances (well under the 96-partition cap), and offloaded the heaviest ML model to async batch scoring. Lag now stays under 10k messages.

**What the formula is telling you.** "Consumer count is not a judgement call — it is arrival rate divided by what one instance can actually do, and if that quotient exceeds your instance count the lag is arithmetic, not bad luck."

The fraud group was provisioned by symmetry with the other groups rather than by measured per-instance throughput. That is the failure mode: four instances that each do 200 events/sec is a 800/sec group facing a 5,000/sec peak, and no amount of retry tuning fixes a capacity deficit.

| Symbol | What it is |
|--------|------------|
| `A` | Arrival rate at peak — `5,000` events/sec |
| `S_1` | What one instance sustains — measured, not assumed |
| `C` | Instances in the group. Capped at `P = 96` partitions |
| `C = ceil(A / S_1)` | Instances needed to just keep up |
| lag growth | `(A - C x S_1) x seconds` |

**Walk one example.** Back out the per-instance rate, then size the group properly:

```
  measured   group did 800/s across 4 instances
             S_1 = 800 / 4                       =   200 events/sec/instance

  required   C = ceil(5,000 / 200)               =    25 instances
  actual     C = 4                               ->  deficit of 21 instances

  after scaling to 16 instances (no model change)
             S = 16 x 200                        = 3,200 events/sec
             still short of 5,000 -- which is why the heavy ML model
             was ALSO moved to async batch scoring, raising S_1

  reading the incident backwards from the observed lag
    2,000,000 messages / 1,800 s                 = 1,111 msg/s average gap
    implied average arrival = 800 + 1,111        = 1,911 events/sec
    (a sustained 5,000/s against 800/s would have built
     (5,000-800) x 1,800 = 7,560,000 messages instead)
```

That last block is the useful habit: lag is an integral, so dividing observed lag by the window recovers the *average* deficit. The 2M figure tells you the spike averaged around 1,900/sec, not that it sat at the 5,000/sec headline peak for the full half hour.

2. **Ordering violation: COMPLETED before IN_PROGRESS** — Broken: a transient broker error caused the producer to retry IN_PROGRESS; without idempotence, it was buffered behind COMPLETED. Consumer saw out-of-order events and skipped state validation. Fix: enabled `enable.idempotence=true` (which forces `max.in.flight.requests.per.connection ≤ 5` with per-partition sequence numbers, preserving order across retries).

3. **5 KB events crushing the network** — Broken: producers embedded the full ride object (driver profile, route polyline, fare breakdown) in every event. At 5,000 events/sec x 5 KB the topic pushed 25 MB/s of produce traffic, tripled to 75 MB/s of writes by RF=3 and multiplied again by four consumer groups reading it — roughly 175 MB/s of cluster traffic for a payload almost no consumer needed. Fix: events now carry only deltas (~400 bytes); consumers fetch full state from the ride-service REST API when needed. Network use dropped 12x.

4. **`acks=1` and a broker crash** — Broken: in early deployment, producers used `acks=1` (leader-only ack) for "performance." A broker crashed before replicating a batch of 800 payment events; those events were lost permanently. Fix: switched all payment-critical topics to `acks=all` + `min.insync.replicas=2`. p99 latency rose by 8 ms — acceptable for durability.

### Interview Discussion Points

**Q1: Why partition by ride_id rather than driver_id or city?**
ride_id provides the right granularity: per-ride ordering is preserved (state machine integrity) while different rides parallelize naturally. driver_id would serialize unrelated rides of the same driver and create hotspots on busy drivers. city would create extreme hotspots (NYC traffic dwarfs smaller cities).

**Q2: How do you ensure exactly-once processing for payment events?**
Not with Kafka's transactional API alone: a Kafka transaction covers Kafka writes and offset commits, and a Postgres write is outside it. The payment consumer writes the charge and the event id (into a `processed_event_ids` table with a unique key) or the consumed offset in one Postgres transaction. A redelivered event then hits the unique key and does nothing, and a consumer that stores offsets in Postgres resumes from there on restart. Any call to an external payment provider also carries an idempotency key.

**Q3: What happens when a consumer is too slow?**
Lag grows. Kafka exposes `consumer-lag` metric per partition. Alert when lag exceeds N or when wall-clock lag exceeds T seconds. Mitigations: scale consumer instances up to partition count, increase consumer compute, batch processing, or shed non-critical work. If lag exceeds retention (7 days), oldest messages are lost — the consumer skips ahead to the earliest available offset.

**Q4: Why 96 partitions specifically?**
Enough headroom for 4x growth in consumer count (currently 16 max in the largest group). Throughput is not the binding constraint: even at 4x peak each partition carries ~208 events/sec, about 83 KB/s at 400 bytes an event, against a ~10 MB/s per-partition guideline. More partitions = more file handles, more metadata in the KRaft controller quorum, longer rebalance times — so don't over-provision (avoid 10,000 partitions unless needed).

**Q5: How does Kafka guarantee at-least-once delivery?**
The producer retries on errors (with idempotence to avoid duplicates). The consumer commits the offset only after successful processing. If the consumer crashes between processing and committing, on restart it re-reads from the last committed offset — replaying the unprocessed message. This is at-least-once. Exactly-once requires transactions or idempotent processing on the consumer side.

**Q6: What's the consequence of `min.insync.replicas=2` with RF=3?**
At least 2 of 3 replicas must acknowledge writes. If 2 brokers are unavailable, the partition becomes unavailable for writes (preserves consistency). With `min.insync=1` + 2 broker failures, writes might succeed and then be lost when the leader recovers. The tradeoff is availability vs durability — Uber chooses durability for payment events.

**Q7: How would you replay events from the past 24 hours into a new consumer?**
Create a new consumer group with the desired ID. Use `kafka-consumer-groups.sh --reset-offsets --to-datetime <ISO-8601>` to set its offsets to 24 hours ago. Start the consumer; it replays from that point. Because each consumer group has independent offsets, this does not affect existing consumers.
