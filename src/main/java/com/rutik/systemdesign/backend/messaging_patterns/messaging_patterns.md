# Messaging Patterns

## 1. Concept Overview

Messaging patterns solve the fundamental challenges of reliable asynchronous communication between services: how to ensure a message is published exactly when a business operation completes, how to avoid processing the same message twice, how to handle messages that repeatedly fail processing, and how to evolve message schemas without breaking consumers. The outbox pattern, transactional inbox, dead letter queue, and schema evolution strategies address these challenges systematically.

> **See also:** [Search Integration Patterns](../search_integration_patterns/search_integration_patterns.md) for the outbox and CDC feeding a search index; [Email & Notification Delivery](../email_and_notification_delivery/email_and_notification_delivery.md) for the outbox in front of a notification service; [File Upload & Media Handling](../file_upload_and_media_handling/file_upload_and_media_handling.md) for inbox and DLQ handling of media-processing jobs; [Batch Processing & Scheduling](../batch_processing_and_scheduling/batch_processing_and_scheduling.md) for when work is a batch rather than a queue.

---

## 2. Intuition

Imagine a bank that mails a withdrawal receipt only after the money is debited. If the teller sends the mail before debiting, the mail may go out but the debit may fail. If the teller debits first and then the mail system is down, the customer gets no receipt. The outbox pattern solves this: the teller writes the withdrawal AND a note to "send receipt" in the same ledger entry. A separate mail clerk reads the ledger and sends the mail. The mail and the debit are now atomic.

---

## 3. Core Principles

- **Atomicity between state change and event publication**: never publish an event outside the transaction that changes business state
- **At-least-once delivery is the default**: design consumers to be idempotent — processing the same message twice must produce the same result as processing it once
- **Poison pills are inevitable**: some messages will always fail; the system must handle them without blocking healthy messages
- **Schema evolution is continuous**: consumers and producers deploy independently; schemas must evolve backward-compatibly

---

## 4. Types / Architectures / Strategies

**Outbox implementation approaches**:
- **Polling relay**: a scheduled job polls the `outbox_events` table for unpublished events and publishes them; simple but introduces polling latency (typically 1-10 seconds)
- **CDC (Change Data Capture) via Debezium**: reads the database's transaction log (WAL/binlog) and emits change events; near-real-time (< 100ms), no polling overhead

**Inbox/deduplication approaches**:
- **Idempotency key table**: store processed message IDs; INSERT before processing, skip if duplicate key
- **Conditional processing**: check preconditions before processing (e.g., only process if order is in PENDING status); inherently idempotent for many domain operations
- **Natural idempotency**: some operations are naturally idempotent (SET status = 'SHIPPED' is safe to repeat; INCREMENT quantity by 1 is NOT)

**Dead letter queue strategies**:
- **Exponential backoff**: retry after 1s, 2s, 4s, 8s... until max retries; then move to DLQ
- **Separate DLQ per source**: avoids DLQ processing from one topic affecting another
- **DLQ consumer**: monitoring, alerting, root cause analysis, manual replay after fix

```
delay(n)    = 2^(n-1)                            <- n >= 1; attempt 0 has no delay
time-to-DLQ = Sigma over n=1..max retries of delay(n)
```

**What it means.** "Wait twice as long before each retry, so a downstream service that is already struggling gets exponentially more breathing room instead of a steady hammering from every consumer at once."

The doubling is the point, and so is where it stops. Both the total time-to-DLQ and the load you inflict on the failing dependency are fixed by the retry count — pick it deliberately, not by accepting a library default.

| Symbol | What it is |
|--------|------------|
| attempt `n` | Which try this is. Attempt 0 is the original, unretried delivery |
| delay | `2^(n-1)` seconds — 1, 2, 4, 8, doubling every attempt |
| max retries | Where the sequence stops and the message goes to the DLQ |
| time-to-DLQ | Sum of all delays. How long a poison message occupies a consumer |

**Walk one example.** The `1s, 2s, 4s, 8s` schedule above, plus what happens if you keep doubling:

```
  attempt   delay      cumulative wait        cumulative in minutes
  -------   --------   --------------------   ---------------------
     0      0 s        0 s                     0.0
     1      1 s        1 s                     0.0
     2      2 s        3 s                     0.1
     3      4 s        7 s                     0.1
     4      8 s        15 s                    0.2      <- DLQ at 4 retries
     5      16 s       31 s                    0.5
     6      32 s       63 s                    1.1
     7      64 s       127 s                   2.1
     8      128 s      255 s                   4.2
     9      256 s      511 s                   8.5
    10      512 s      1,023 s                17.1

  the pattern: cumulative wait after n retries = 2^n - 1 seconds
    n = 4  ->  2^4 - 1 =    15 s
    n = 10 ->  2^10 - 1 = 1,023 s
```

**The `2^n - 1` shortcut is worth memorizing** — the total wait is always one second short of the next delay in the sequence, because doubling means every prior delay summed together is just under the current one. It lets you answer "how long before this lands in the DLQ?" without adding anything up.

**Why the retry count matters more than it looks.** Going from 4 retries to 10 does not make you 2.5x more patient — it makes you **68x** more patient (1,023 s vs 15 s). Meanwhile each retried message holds a consumer thread or a partition's progress for that whole window. With 4 retries a poison message costs 15 seconds of a partition's throughput; with 10 it costs 17 minutes, and a few hundred poison messages arriving together will stall the topic entirely. That is the failure mode that makes "just bump the retries" a dangerous instinct.

**Why jitter is added on top.** Pure exponential backoff synchronizes retries: every consumer that failed at the same instant retries at exactly 1s, 2s, 4s together, so the recovering downstream service is hit by a thundering herd at each step instead of a smooth trickle. Adding random jitter (retry at a uniformly random point in `[0, 2^(n-1)]`) spreads the same total load across the interval. Without it, backoff delays the herd rather than dissolving it.

```mermaid
stateDiagram-v2
    state "Attempting Delivery" as Attempting
    state "Exponential Backoff" as Backoff
    state "Dead Letter Queue" as DLQ

    [*] --> Attempting
    Attempting --> Delivered: ack success
    Attempting --> Backoff: exception
    Backoff --> Attempting: retry after 1s / 2s / 4s / 8s
    Backoff --> DLQ: max retries exceeded
    Delivered --> [*]
    DLQ --> [*]
```

Each failure escalates the wait — 1s, 2s, 4s, 8s — before the next attempt; once retries are exhausted the message moves to the DLQ instead of blocking healthy messages queued behind it.

<!-- clip bad-message-steps-aside -->

---

## 5. Architecture Diagrams

**Outbox Pattern (Polling Relay)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    orderSvc("Order Service<br/>@Transactional") -->|"INSERT order +<br/>INSERT outbox event<br/>same DB txn"| db[("orders +<br/>outbox_events")]
    db -->|"SELECT unpublished<br/>LIMIT 100"| relay("Outbox Relay<br/>polls every 500ms")
    relay -->|"publish"| topic
    relay -.->|"UPDATE published_at"| db
    topic --> consumers(["Downstream<br/>Consumers"])

    topic@{ icon: "logos:kafka", form: "square", label: "Kafka topic<br/>order-events", pos: "b", h: 44 }

    class orderSvc req
    class db base
    class relay mathOp
    class consumers io
```

The order write and its outbox insert commit in one local transaction, so a Kafka outage never loses or fabricates an event — the relay polling every 500ms is the only component that talks to Kafka, and the dotted edge marks its `published_at` update as the confirmation step.

**The idea behind it.** "A polling relay's maximum throughput is at most its batch size divided by its poll interval. Two config values you probably copied from a blog post are silently setting the ceiling for your entire event pipeline."

This is the calculation nobody runs until the outbox table is millions of rows deep and growing, because the relay looks perfectly healthy the whole time: it polls on schedule, it publishes successfully, it just cannot keep up.

| Symbol | What it is |
|--------|------------|
| `LIMIT 100` | Rows the relay claims per poll — the batch size |
| 500 ms | Poll interval — how often the relay wakes up |
| relay ceiling | `batch ÷ interval`. Upper limit of events/sec, when sending takes no time |
| publish latency | Worst-case wait before an event reaches Kafka, roughly one interval |

**Walk one example.** The configuration drawn above, and what it can and cannot absorb:

```
  relay ceiling = 100 rows / 0.5 s = 200 events/sec
                = 720,000 events/hour

  ORDER RATE 150/sec -- fits, if sending takes no time
    drains every poll, outbox table stays near empty
    publish latency = up to 500 ms

  ORDER RATE 500/sec -- does not fit
    deficit = 500 - 200 = 300 events/sec accumulating
    after 1 hour  : 300 x 3600     = 1,080,000 unpublished rows
    after 8 hours : 300 x 28,800   = 8,640,000 unpublished rows
    publish latency at hour 8 = 8,640,000 / 200 = 43,200 s = 12 hours stale

  RAISING THE CEILING -- two independent levers:
    batch 100 -> 500,  interval 500 ms         =  1,000 events/sec   (5x)
    batch 100,         interval 500 -> 100 ms  =  1,000 events/sec   (5x)
    batch 500,         interval 100 ms         =  5,000 events/sec  (25x)
```

The relay in section 6 waits for each send, and `fixedDelay` starts after the run ends. With 5 ms for a send, 100 rows take 0.5 s more, so its real ceiling is `100 / (0.5 + 0.5) = 100 events/sec`, and 150 orders a second are too many for it.

The two levers are not equivalent even though they multiply the same way. **Larger batches cost you nothing per event but raise worst-case publish latency to a full interval; shorter intervals cut latency but multiply the query load on the database** — at 100 ms the relay is issuing 10 `SELECT` queries per second per relay instance, forever, whether or not there is anything to publish. That polling floor is exactly the cost Debezium removes by tailing the WAL instead: it has no interval and therefore no ceiling of this shape, which is why the CDC variant reaches sub-100ms publish latency with zero idle database load.

**Outbox Pattern (CDC with Debezium)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    wal --> connector("Debezium Connector<br/>reads outbox_events")
    connector -->|"route by<br/>aggregate_type"| topic
    topic --> consumers(["Downstream<br/>Consumers"])

    wal@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL WAL<br/>logical replication slot", pos: "b", h: 44 }
    topic@{ icon: "logos:kafka", form: "square", label: "Kafka topic<br/>order-events (under 100ms)", pos: "b", h: 44 }

    class connector mathOp
    class consumers io
```

Debezium tails the WAL directly instead of polling the outbox table, cutting publish latency from the relay's 500ms-1s down to under 100ms with no added database load.

**Transactional Inbox (Deduplication)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    consumer("Kafka Consumer<br/>@Transactional") --> insert("INSERT inbox_idempotency<br/>ON CONFLICT DO NOTHING")
    insert --> decision{"rows_affected<br/>== 1?"}
    decision -->|"0 rows: duplicate"| skip("Skip<br/>already processed")
    decision -->|"1 row: new"| process("Process message<br/>+ update state")
    skip --> commit((COMMIT))
    process --> commit

    class consumer req
    class insert,decision mathOp
    class skip mathOp
    class process train
    class commit train
```

The INSERT's `ON CONFLICT DO NOTHING` is the dedup check: a redelivered message affects zero rows and returns without touching business state, while a new message processes and commits atomically with its idempotency record in the same transaction.

---

## 6. How It Works — Detailed Mechanics

### Outbox Table Schema

```sql
CREATE TABLE outbox_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type  VARCHAR(100) NOT NULL,   -- "order", "payment"
    aggregate_id    VARCHAR(36) NOT NULL,    -- aggregate root ID
    event_type      VARCHAR(200) NOT NULL,   -- "OrderCreated", "PaymentProcessed"
    payload         JSONB NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    occurred_on     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at    TIMESTAMPTZ                          -- NULL = not yet published
);

CREATE INDEX idx_outbox_unpublished ON outbox_events(occurred_on) WHERE published_at IS NULL;
```

### Outbox Pattern — JPA Implementation

```java
@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final OutboxEventRepository outboxEventRepository;

    @Transactional  // both saves in ONE transaction — atomic
    public Order createOrder(CreateOrderRequest request) {
        Order order = Order.builder()
            .id(UUID.randomUUID())
            .userId(request.getUserId())
            .status(OrderStatus.PENDING)
            .totalAmount(request.getTotalAmount())
            .build();

        orderRepository.save(order);

        // Outbox event saved in SAME transaction
        OutboxEvent event = OutboxEvent.builder()
            .aggregateType("order")
            .aggregateId(order.getId().toString())
            .eventType("OrderCreated")
            .payload(serializeToJson(new OrderCreatedEvent(
                order.getId(), order.getUserId(), order.getTotalAmount()
            )))
            .build();

        outboxEventRepository.save(event);

        return order;
        // Transaction commits: both order AND outbox event are persisted
        // If Kafka is down, order is still saved; relay will publish when Kafka recovers
    }
}
```

### Outbox Polling Relay

```java
@Component
@RequiredArgsConstructor
public class OutboxRelayJob {

    private final OutboxEventRepository outboxEventRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;

    @SchedulerLock(name = "outbox-relay")  // ShedLock: one instance at a time
    @Scheduled(fixedDelay = 500)  // 500ms after the last run ended
    @Transactional
    public void relayOutboxEvents() {
        List<OutboxEvent> pending = outboxEventRepository
            .findTop100ByPublishedAtIsNullOrderByOccurredOnAsc();

        for (OutboxEvent event : pending) {
            String topic = resolveKafkaTopic(event.getAggregateType());
            String partitionKey = event.getAggregateId(); // same aggregate = same partition = ordered

            try {
                // send() returns CompletableFuture<SendResult> (spring-kafka 3.0+).
                // Block on purpose: publishedAt must be set on THIS thread, inside THIS
                // transaction. Setting it from a producer callback runs after the commit,
                // on Kafka's I/O thread, with no JPA session — the write is silently lost
                // and the event is republished on every subsequent poll, forever.
                ProducerRecord<String, String> out =
                    new ProducerRecord<>(topic, partitionKey, event.getPayload());
                // The inbox deduplicates on this: a second send gets a new offset, but the same id.
                out.headers().add("id", event.getId().toString().getBytes(StandardCharsets.UTF_8));
                kafkaTemplate.send(out).get(5, TimeUnit.SECONDS);

                event.setPublishedAt(Instant.now());  // managed entity — flushed on commit
            } catch (Exception ex) {
                // Leave publishedAt null and stop; the next poll starts again at this event.
                log.error("Failed to publish event {}, will retry next poll", event.getId(), ex);
                break;  // a later event of the same order must not go out first
            }
        }
    }

    private String resolveKafkaTopic(String aggregateType) {
        return switch (aggregateType) {
            case "order" -> "order-events";
            case "payment" -> "payment-events";
            default -> throw new IllegalArgumentException("Unknown aggregate type: " + aggregateType);
        };
    }
}
```

### Debezium CDC Connector Configuration

```json
{
  "name": "outbox-connector",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "postgres",
    "database.port": "5432",
    "database.user": "debezium",
    "database.password": "${file:/secrets/postgres-password}",
    "database.dbname": "orderdb",
    "topic.prefix": "orderdb",
    "plugin.name": "pgoutput",
    "slot.name": "debezium_outbox_slot",
    "table.include.list": "public.outbox_events",

    "transforms": "outbox",
    "transforms.outbox.type": "io.debezium.transforms.outbox.EventRouter",
    "transforms.outbox.table.field.event.id": "id",
    "transforms.outbox.table.field.event.key": "aggregate_id",
    "transforms.outbox.table.fields.additional.placement": "event_type:header:eventType",
    "transforms.outbox.route.by.field": "aggregate_type",
    "transforms.outbox.route.topic.replacement": "${routedByValue}-events",

    "key.converter": "org.apache.kafka.connect.storage.StringConverter",
    "value.converter": "org.apache.kafka.connect.storage.StringConverter"
  }
}
```

### Transactional Inbox — Consumer with Deduplication

```java
@Component
@RequiredArgsConstructor
public class OrderEventConsumer {

    private final InboxRepository inboxRepository;
    private final InventoryService inventoryService;

    @KafkaListener(topics = "order-events", groupId = "inventory-consumer-group")
    @Transactional
    public void consume(ConsumerRecord<String, String> record) {
        // Debezium and the polling relay both send the event id in the header "id"
        String messageId = record.headers().lastHeader("id") != null
            ? new String(record.headers().lastHeader("id").value(), StandardCharsets.UTF_8)
            : record.topic() + "-" + record.partition() + "-" + record.offset();

        // Attempt to insert deduplication record
        boolean isNew = inboxRepository.insertIfNotExists(messageId);

        if (!isNew) {
            log.info("Duplicate message {} - skipping", messageId);
            return; // idempotent: already processed
        }

        // Process the message (in same transaction as inbox record)
        OrderCreatedEvent event = deserialize(record.value(), OrderCreatedEvent.class);
        inventoryService.reserveStock(event.getOrderId(), event.getItems());
        // Both inboxRepository insert AND inventory update commit atomically
    }
}
```

```sql
-- Inbox table
CREATE TABLE inbox_idempotency (
    message_id   VARCHAR(200) PRIMARY KEY,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Repository method
INSERT INTO inbox_idempotency (message_id)
VALUES (:messageId)
ON CONFLICT (message_id) DO NOTHING
RETURNING message_id;
-- Returns row if inserted (new), returns empty if duplicate
```

### Dead Letter Queue (DLQ) — Kafka Configuration

```java
@Configuration
public class KafkaConsumerConfig {

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, String> kafkaListenerContainerFactory(
            ConsumerFactory<String, String> consumerFactory,
            KafkaTemplate<String, String> kafkaTemplate) {

        ConcurrentKafkaListenerContainerFactory<String, String> factory =
            new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(consumerFactory);

        // Dead letter publishing with retry
        DefaultErrorHandler errorHandler = new DefaultErrorHandler(
            new DeadLetterPublishingRecoverer(kafkaTemplate,
                (record, exception) -> new TopicPartition(
                    record.topic() + ".DLT",  // dead-letter topic name convention
                    record.partition()
                )
            ),
            new FixedBackOff(1000L, 3L)  // retry 3 times with 1s delay
        );

        // Non-retryable exceptions — go straight to DLT
        errorHandler.addNotRetryableExceptions(
            JsonParseException.class,       // bad payload, retry won't help
            IllegalArgumentException.class  // invalid data, retry won't help
        );

        factory.setCommonErrorHandler(errorHandler);
        return factory;
    }
}
```

### Outbound Delivery to Endpoints You Do Not Own — Webhooks

Every pattern above assumes the far side is a broker you operate. A **webhook** is the same
at-least-once delivery problem aimed at an HTTP endpoint owned by someone else, which changes
three things: you cannot fix the consumer, you cannot trust the URL, and the failure mode is a
customer noticing before you do.

**The retry ladder is a schedule, not a loop.** `FixedBackOff(1000L, 3L)` above is right for a
broker consumer where the fault is usually transient and local. For an external endpoint the
outage is measured in hours, so the ladder decelerates and terminates on a **wall-clock deadline**.
Stripe retries a live-mode event with exponential backoff for up to **three days** and emails the
account owner when an endpoint keeps failing. Svix publishes its exact ladder: immediately, then
5 s, 5 min, 30 min, 2 h, 5 h, 10 h and 10 h, after which the message is marked failed; an endpoint
that fails every attempt for 5 days is disabled. The code below uses a ladder of the same shape
with a 72-hour deadline.

| Decision | Rule | Failure if you get it wrong |
|---|---|---|
| Backoff | Exponential **with jitter** | Un-jittered senders re-synchronise and knock the endpoint back down the moment it recovers |
| Ceiling | Wall-clock deadline (72 h), not an attempt count | An attempt count tells the subscriber nothing about whether the event is still useful |
| Retryable set | 5xx, 429, connect/read timeouts. **Not** other 4xx | A 400 will be a 400 in ten hours; retrying it burns the ladder for nothing |
| Isolation | Per-endpoint queue or concurrency budget + circuit breaker | One dead subscriber head-of-line-blocks delivery to every other subscriber |
| Terminal state | Disable the endpoint and notify a human | A silently-dropped event is indistinguishable from one that never happened |
| Recovery | Persist a delivery-attempt record; expose redrive with dedup | A redrive without dedup turns one operator click into a duplicate storm |

```java
// Per-endpoint isolation: a dead subscriber must not consume the shared worker pool.
// The circuit breaker is keyed by endpoint, so an open circuit sheds that endpoint's
// work immediately instead of holding a worker for the full connect timeout.
private static final long[] LADDER_SECONDS = {0, 300, 1_800, 7_200, 18_000, 36_000};
private static final long TAIL_INTERVAL_SECONDS = 43_200;   // every 12h after the ladder
private static final Duration DEADLINE = Duration.ofHours(72);

Duration nextDelay(int attempt, Instant firstAttemptAt) {
    if (Duration.between(firstAttemptAt, Instant.now()).compareTo(DEADLINE) >= 0) {
        return null;                                        // null = give up, disable, notify
    }
    long base = attempt < LADDER_SECONDS.length ? LADDER_SECONDS[attempt] : TAIL_INTERVAL_SECONDS;
    long jitter = ThreadLocalRandom.current().nextLong(-base / 5 - 1, base / 5 + 1);  // +/-20%
    return Duration.ofSeconds(Math.max(0, base + jitter));
}

boolean isRetryable(int status) {
    return status >= 500 || status == 429;                  // every other 4xx is terminal
}
```

**Signing.** The subscriber must be able to prove the request came from you and is not a replay.
Both common schemes are HMAC-SHA256 with a timestamp inside the signed bytes, verified inside a
replay window of roughly five minutes. Stripe signs `timestamp + "." + rawBody` and sends
`Stripe-Signature: t=<ts>,v1=<hex>`. The **Standard Webhooks** specification (adopted by OpenAI,
Anthropic, Google Gemini, Kong, Svix, Supabase, Vanta and Drata, among others) signs
`msgId + "." + timestamp + "." + rawBody` and sends three headers: `webhook-id`,
`webhook-timestamp` and `webhook-signature: v1,<base64>`.

```java
// Standard Webhooks: the secret is "whsec_" + base64(key); sign id.timestamp.body
String msgId = "msg_" + eventId;                              // stable across retries
long timestamp = Instant.now().getEpochSecond();
byte[] key = Base64.getDecoder().decode(endpointSecret.substring("whsec_".length()));
Mac mac = Mac.getInstance("HmacSHA256");
mac.init(new SecretKeySpec(key, "HmacSHA256"));
String signed = msgId + "." + timestamp + "." + rawBody;
String sig = Base64.getEncoder().encodeToString(mac.doFinal(signed.getBytes(UTF_8)));
req.header("webhook-id", msgId);                              // receiver dedups on this
req.header("webhook-timestamp", String.valueOf(timestamp));
req.header("webhook-signature", "v1," + sig);   // versioned so the scheme itself can rotate
```

Three signing failures are silent and all three are common: verifying against a
deserialized-then-reserialized body rather than the **raw bytes** (JSON key order and number
formatting are not stable, so it passes in staging and fails intermittently in production);
comparing with `String.equals` instead of `MessageDigest.isEqual`, which short-circuits and leaks
the signature to timing analysis; and rotating a secret with **no overlap window** where both
values verify, which breaks every in-flight delivery at once. For a standards-track alternative,
**RFC 9421 HTTP Message Signatures** (Proposed Standard, February 2024) signs a canonicalised
request instead: `Signature-Input` names the covered components (`@method`, `@authority`,
`@path`, `content-digest`) and `Signature` carries the value.

One more hazard that has no analogue in broker messaging: the endpoint URL is **user-supplied**,
so `http://169.254.169.254/latest/meta-data/` is a perfectly valid-looking subscription and your
dispatcher is inside the VPC. Block link-local and private ranges **after** DNS resolution, not by
string-matching the hostname, or a DNS record that resolves to `169.254.169.254` walks straight
through the check.

### Message Schema Evolution with Avro

```json
// v1: OrderCreatedEvent
{
  "type": "record",
  "name": "OrderCreatedEvent",
  "namespace": "com.example.events",
  "fields": [
    {"name": "orderId", "type": "string"},
    {"name": "userId", "type": "string"},
    {"name": "totalAmount", "type": "double"}
  ]
}

// v2: Added optional "currency" field with a default. BACKWARD: a v2 reader can read v1 data
// (currency becomes null). Also FORWARD: a v1 reader ignores the extra field. So it passes FULL.
{
  "type": "record",
  "name": "OrderCreatedEvent",
  "namespace": "com.example.events",
  "fields": [
    {"name": "orderId", "type": "string"},
    {"name": "userId", "type": "string"},
    {"name": "totalAmount", "type": "double"},
    {"name": "currency", "type": ["null", "string"], "default": null}
  ]
}
```

```bash
# Schema Registry compatibility mode
# Set per-subject or globally

# BACKWARD: new schema reads old data (deploy consumers first, then producers)
# FORWARD:  old schema reads new data (deploy producers first, then consumers)
# FULL:     both directions (safest, most restrictive)
# NONE:     no compatibility checking (dangerous in production)

# Set subject-level compatibility:
curl -X PUT http://schema-registry:8081/config/order-events-value \
  -H "Content-Type: application/json" \
  -d '{"compatibility": "BACKWARD"}'
```

```mermaid
sequenceDiagram
    participant P1 as Producer (v1 schema)
    participant SR as Schema Registry
    participant C as Consumer (upgraded to v2)
    participant P2 as Producer (upgraded to v2)

    Note over SR: 1. Register v2 as BACKWARD compatible
    C->>SR: check v2 against v1
    SR-->>C: compatible - deploy consumer

    Note over C: 2. Deploy consumer first
    P1->>C: OrderCreatedEvent v1 (no currency)
    C-->>C: reads fine, currency defaults to null

    Note over P2: 3. Deploy producer second
    P2->>C: OrderCreatedEvent v2 (currency=USD)
    C-->>C: reads fine, currency populated
```

BACKWARD compatibility means the upgraded v2 consumer can read both the old v1 payload — currency defaults to null — and the new v2 payload once producers catch up, which is why consumers must deploy before producers, never the reverse.

---

## 7. Real-World Examples

- **Uber**: built and open-sourced StorageTapper, which reads the MySQL binlog and publishes row changes to Kafka; its DBEvents framework uses that change stream to keep the data lake in sync with production databases
- **Zalando**: open-sourced Nakadi, an HTTP event bus on top of Kafka that validates every published event against a registered JSON Schema with compatibility rules, so a producer cannot silently break its consumers
- **Confluent**: Schema Registry as a standard component in Kafka deployments; Avro evolution used by thousands of companies for inter-service contracts
- **Amazon**: SQS dead letter queues built into the platform; SQS + SNS fan-out for pub/sub at scale across AWS services

---

## 8. Tradeoffs

| Pattern | Pros | Cons |
|---------|------|------|
| Polling relay outbox | Simple, no extra infrastructure | Polling latency (500ms-1s), additional DB load |
| CDC outbox (Debezium) | Near-real-time, no polling | Requires replication slot, additional Debezium infra |
| Transactional inbox | Strong deduplication guarantee | Extra DB table, INSERT per message |
| Conditional dedup | No extra table | Only works for naturally idempotent operations |
| Exponential backoff retry | Handles transient failures | Delays for genuinely unprocessable messages |
| DLQ | Isolates bad messages | Requires DLQ monitoring and replay tooling |

| Broker | Throughput | Ordering | Replay | Routing | Best For |
|--------|-----------|---------|--------|---------|---------|
| Kafka consumer group | 1M+ msg/s | Per-partition | Yes (offset) | By partition key | Event streaming, audit log, high throughput |
| Kafka share group (KIP-932, production-ready since 4.2) | Consumers not capped by partition count | None across redeliveries | Topic is still a log; the group tracks per-record state | By topic only | Work queues on an existing Kafka estate |
| RabbitMQ | ~30K msg/s per quorum queue at 1 KB, RF=3 | Per queue | Streams only | Complex (exchanges) | Task queues, RPC, complex routing |
| SQS | Elastic | FIFO queues | No (visibility timeout) | Topics via SNS | Serverless, AWS-native, decoupled tasks |

---

## 9. When to Use / When NOT to Use

Use the outbox pattern whenever a service must publish an event as a side effect of a database transaction. Any direct `kafkaTemplate.send()` outside a transaction creates a dual-write problem — either the DB write or the Kafka write may succeed while the other fails.

Use the transactional inbox whenever downstream message processing must be exactly-once (payment processing, inventory decrement, financial ledger updates). For idempotent operations like updating a cache or sending a notification, simpler deduplication (check-then-act) may be sufficient.

Use Kafka when: you need replay capability, throughput beyond what a single broker queue sustains, ordered processing per entity, or log-based event streaming. A plain work queue no longer forces RabbitMQ: a Kafka share group (KIP-932, production-ready since 4.2) gives per-record acknowledgement (`ACCEPT`, `RELEASE`, `REJECT`), a lock timeout that redelivers stalled records, a delivery-attempt cap, and more consumers than partitions. It gives up ordering and does not route. Use RabbitMQ when: you need complex routing (header-based, topic patterns), priority queues, low latency push delivery, or per-message TTL. Use SQS when: you are fully on AWS, need serverless-friendly messaging, or want managed FIFO ordering without Kafka operational overhead.

---

## 10. Common Pitfalls

**Publishing events outside the transaction (dual-write)**:
```java
// BROKEN: kafkaTemplate.send() is OUTSIDE the @Transactional boundary
// The DB commit and Kafka publish are two separate operations
// If Kafka is down at send time, the event is lost permanently
@Transactional
public Order createOrder(CreateOrderRequest request) {
    Order order = orderRepository.save(buildOrder(request));
    kafkaTemplate.send("order-events", order.getId().toString(), toJson(order)); // WRONG
    return order;
}

// FIX: use the outbox pattern — insert event into outbox table within the same transaction
@Transactional
public Order createOrder(CreateOrderRequest request) {
    Order order = orderRepository.save(buildOrder(request));
    outboxEventRepository.save(buildOutboxEvent(order)); // SAME transaction
    return order; // relay will publish to Kafka asynchronously
}
```

**Missing DLQ monitoring**: A team added a DLQ but never monitored it. Over 3 months, 12,000 unprocessable messages accumulated (a bug in the JSON schema had been deployed to production). When the bug was discovered, replaying 12,000 messages caused a spike that overwhelmed downstream services. Fix: alert when DLQ depth > 0; review DLQ messages daily; replay in controlled batches.

**Outbox table growing unbounded**: The outbox relay ran but forgot to delete or mark processed events. After 6 months, the `outbox_events` table had 50 million rows. The `SELECT ... WHERE published_at IS NULL` query did a sequential scan despite the partial index: every publish `UPDATE` left a dead tuple in a 50M-row heap, autovacuum fell behind, the planner's statistics went stale and it stopped trusting the index. Fix: DELETE processed rows after 7 days (or partition the table by day and drop old partitions), and check with EXPLAIN that the partial index on `WHERE published_at IS NULL` is still used.

**Moving an ordered consumer to a share group**: A team switched an `account-events` consumer from a consumer group to a share group to scale past 12 partitions. Share groups hand records of one partition to many consumers and redeliver released or timed-out records out of order, so a `debit` was applied before the `account-opened` it depended on. Fix: keep a consumer group for any per-entity sequence; use share groups only for independent tasks, and make the handler idempotent because a record whose lock expires (`share.record.lock.duration.ms`, 30 s by default) is handed to a second consumer while the first may still be running.

**Using wrong Avro compatibility mode**: A team set compatibility to NONE. A producer renamed `totalAmount` to `amount` with no alias and no default. Every consumer still on the old schema failed on deserialization, because its reader schema requires `totalAmount` and the new records do not carry it. Fix: never run NONE on a shared topic. Use BACKWARD as the default (a consumer on the new schema can read data written with the old one, filling defaults for missing fields), or FULL for widely shared topics, and deploy consumers before producers. Schema Registry would then have rejected the rename at registration.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Debezium | CDC from PostgreSQL/MySQL WAL to Kafka |
| Kafka Connect | Source/sink connectors framework |
| Schema Registry (Confluent) | Avro/Protobuf/JSON schema versioning |
| Spring Kafka | KafkaTemplate, @KafkaListener, error handling |
| Testcontainers Kafka | Integration testing with real Kafka |
| RabbitMQ | AMQP broker with exchange-based routing |
| AWS SQS / SNS | Managed message queue and pub/sub |
| KEDA | Kubernetes autoscaler based on Kafka consumer lag |
| `KafkaShareConsumer` | Kafka client for share groups (KIP-932): per-record acknowledgement, delivery-attempt counting |
| Standard Webhooks | Reference spec for the webhook payload envelope and HMAC-SHA256 signature headers |
| Svix / Hookdeck | Managed webhook delivery — signing, per-endpoint retry ladders, circuit breaking, redrive, delivery logs |
| EventBridge API destinations | AWS-managed HTTP delivery from an event bus, with built-in retry and rate limiting per destination |
| CloudEvents | CNCF vendor-neutral event envelope (`id`, `source`, `specversion`, `type`) with HTTP/Kafka/AMQP/MQTT bindings — use it once events cross an organisational or vendor boundary |

---

## 12. Interview Questions with Answers

**Q: What is the dual-write problem and how does the outbox pattern solve it?**
**Short:** The outbox pattern writes an event to a DB table in the same transaction as business data, then relays it reliably.

The dual-write problem occurs when a service must write to two systems atomically — for example, update a database and publish a Kafka message. These two writes cannot be wrapped in a single ACID transaction spanning different systems. If the DB write succeeds but Kafka publish fails, the event is lost (downstream services miss the update). If Kafka publish succeeds but DB write fails (or rolls back), a phantom event is published for a transaction that never happened. The outbox pattern solves this by writing the event to an `outbox_events` table in the same DB transaction as the business data. A separate relay (polling or CDC) then reads the outbox and publishes to Kafka. The relay can retry until success — events are published at least once after the DB transaction commits.

**Q: What is exactly-once delivery and where does Kafka's guarantee stop?**
**Short:** Kafka transactions give exactly-once only for reads and writes inside Kafka, so a consumer that writes to a database needs the transactional inbox.

Exactly-once delivery means each message has its effect one time, with no loss and no duplicate effect. Kafka gives this for a read-process-write loop that stays inside the cluster: an idempotent producer drops retried duplicates, and a transaction commits the output records and the consumer offsets together, so `read_committed` readers never see a half-done batch. Kafka Streams turns this on with `processing.guarantee=exactly_once_v2`. A Kafka transaction cannot include a row in your database, a payment API call or an email. Across that boundary delivery is at-least-once, and the effect is made exactly-once by the patterns in this module: the outbox on the producer side and the transactional inbox on the consumer side. The producer, broker and consumer settings are in [Kafka Deep Dive](../kafka_deep_dive/kafka_deep_dive.md).

**Q: What is a dead letter queue and how should you handle messages in it?**
**Short:** A DLQ holds messages that exhausted retries; alert on every one, fix the root cause, then replay in controlled batches.

A DLQ (dead letter topic/queue) receives messages that have exhausted all retry attempts. Messages end up in the DLQ because they are unprocessable: bad payload format, invalid data, downstream service unavailable for too long, or application bugs. DLQ consumers should: (1) log and alert on every DLQ message — DLQ depth > 0 is always an alert condition, (2) analyze root cause — is it a bad message, an application bug, or an infrastructure issue, (3) after fixing the root cause, replay DLQ messages back to the original topic in controlled batches. Never delete DLQ messages until you understand why they failed. Keep DLQ messages for at least 7 days.

**Q: What is the transactional inbox pattern and when is it necessary?**
**Short:** The transactional inbox records processed message IDs in the same transaction as business logic to block double-processing.

The transactional inbox stores a record of processed message IDs in the same database as the application state, with the deduplication INSERT and business logic update in the same transaction. If the consumer crashes after processing but before committing the Kafka offset, Kafka will redeliver the message. Without an inbox, the business logic runs twice (double charge, double inventory decrement). With the inbox, the second processing attempt finds the message_id already in the inbox table and skips processing. It is necessary for non-idempotent operations: financial transactions, inventory decrements, counters, and any operation where "process twice" has different results than "process once."

**Q: What is Avro BACKWARD compatibility and why should you default to it?**
**Short:** BACKWARD compatibility lets a newer schema read data written under an older schema, enabling consumers-first deployment.

BACKWARD compatibility means a newer schema version can read data written with an older schema version. It allows two changes: delete a field, and add an optional field with a default. When you add an optional field with a default value, new consumers can read old messages (the field defaults to null/0) and new messages (the field has a value). Deploy consumers first with the new schema (they can read old messages with defaults), then deploy producers that start writing the new field. This is the standard deployment order: consumers before producers. FORWARD compatibility means the opposite (old schema reads new data) — needed when you must deploy producers first. FULL is both directions and is the most restrictive. BACKWARD is the Confluent Schema Registry default, so use it when you control the rollout and deploy consumers first. Use FULL when producers and consumers deploy in no fixed order, which is common for a topic that many teams read.

**Q: What is the difference between Kafka and RabbitMQ for event-driven architectures?**
**Short:** Kafka is log-based with replay and high throughput; RabbitMQ is queue-based with complex routing and lower latency.

Kafka is log-based: messages are retained for a configured duration (default 7 days) and consumers maintain their own offset. Any consumer can replay from any offset. Kafka preserves order within a partition. Throughput is very high (1M+ msg/s per cluster). Kafka is ideal for event streaming, audit logs, and scenarios requiring replay; since 4.2 its share groups (KIP-932) also give queue-style consumption with per-record acks and more consumers than partitions, but no ordering and no routing. RabbitMQ's classic and quorum queues are queue-based: messages are removed once acknowledged, though its third queue type, streams, is an append-only log that does support replay. Complex routing is available (topic exchanges, header exchanges). Per-queue throughput is lower (RabbitMQ's own docs cite ~30K msg/s for one quorum queue at 1 KB with 3-node replication), but latency is lower (push-based vs poll-based). RabbitMQ remains the better fit for RPC patterns, priority queues, per-message TTL, and complex routing. Use Kafka when you need replay and high throughput, or a simple work queue on a cluster you already run; use RabbitMQ when you need routing and low latency push delivery.

**Q: Why does a Kafka share group make the transactional inbox mandatory rather than optional?**
**Short:** Share groups are at-least-once with lock-timeout redelivery and no transactional offset commit, so the same record can reach two consumers and only dedup makes that safe.

KIP-932 states share-group delivery is at-least-once. A consumer acquires a record under a lock (`share.record.lock.duration.ms`, 30 s by default); if it does not acknowledge in time, the broker hands the record to another consumer while the first may still be running, so two workers can process one record concurrently. A consumer group can reach exactly-once for Kafka-to-Kafka flows with `sendOffsetsToTransaction`; a share group has no offsets to commit in a transaction, and its acknowledgements sit outside your database transaction. The fix is the inbox: insert the record's key (or `topic-partition-offset`) into a dedup table in the same transaction as the side effect, then `ACCEPT`. Also set the lock above p99 processing time (the group-level `share.record.lock.duration.ms` is capped by the broker's `group.share.max.record.lock.duration.ms`, 60 s by default), and treat `share.delivery.count.limit` (broker default `group.share.delivery.count.limit` = 5, after which the record is archived and not redelivered) as the poison-pill cap you must still alert on.

**Q: How do you handle message ordering with Kafka when multiple consumers process in parallel?**
**Short:** Kafka only guarantees ordering within a partition, so use the entity ID as the partition key to preserve per-entity order.

Kafka guarantees ordering within a partition, not across partitions. To maintain order for a specific entity (e.g., all events for order-123), always use the entity ID as the partition key: `kafkaTemplate.send(topic, orderId.toString(), payload)`. All events for the same order will go to the same partition, processed in order by the same consumer thread. For consumers, within a partition, messages are processed sequentially. Across partitions, messages are processed in parallel. Never change the partition count of an existing topic — it changes the hash mapping and breaks ordering guarantees for existing consumers until they process through the re-partitioned data.

**Q: What happens when the Debezium CDC connector loses its replication slot?**
**Short:** A stalled Debezium connector holds PostgreSQL WAL files via its replication slot, risking disk exhaustion and an outage.

PostgreSQL creates a replication slot for Debezium to read WAL changes. If Debezium is down for too long, PostgreSQL cannot clean up WAL files because Debezium's slot is holding them. This causes disk space to fill up. If disk fills, PostgreSQL stops accepting writes — a production outage. Mitigations: (1) set `max_slot_wal_keep_size` in PostgreSQL to limit WAL retention per slot; (2) monitor replication slot lag — alert when lag exceeds 1GB; (3) if Debezium is down for more than a few hours, manually drop the slot and let Debezium reinitialize (this causes the outbox relay approach to be safer as a fallback). Always monitor `pg_replication_slots` in production.

**Q: When would you choose CDC-based outbox relay over a polling relay, and vice versa?**
**Short:** Choose CDC for near-real-time low-latency publishing, and polling when operational simplicity matters more than latency.

Choose CDC when you need near-real-time publishing and can operate replication infrastructure, and choose polling when simplicity matters more than sub-second latency. The polling relay in §6 runs every 500ms via `@Scheduled(fixedDelay = 500)` and selects up to 100 rows from the outbox table on every tick, trivial to operate since it needs no new infrastructure, but it adds continuous read load to the database, and an event waits up to one poll interval plus the query and publish time, so latency is roughly 0.5 to 1 s when the relay keeps up and grows when a backlog builds. Debezium tails the PostgreSQL WAL directly through a logical replication slot and pushes changes to Kafka in under 100ms with zero polling load, but it requires running and monitoring Kafka Connect, managing a replication slot, and a steeper operational learning curve. Uber (§7) built its own binlog-based CDC (StorageTapper) rather than poll tables at its scale, while a lower-volume internal service publishing a few thousand events a day is often better served by the simpler relay.

**Q: What is the difference between Avro's BACKWARD, FORWARD, and FULL compatibility modes, and when do you need FORWARD specifically?**
**Short:** FORWARD compatibility lets an old schema read new data, needed when producers must deploy before consumers can update.

BACKWARD lets new schemas read old data, FORWARD lets old schemas read new data, and FULL requires both directions to hold at once. BACKWARD compatibility, the Schema Registry default, requires deploying consumers before producers, since the new consumer schema must read data written under the old producer schema; FORWARD compatibility is the mirror image, needed when an operational constraint forces producers to deploy first, such as a shared upstream team that cannot coordinate a synchronized consumer rollout. FULL compatibility is the safest choice for a widely shared topic like `order-events` with a dozen consumer teams, because it removes the deployment-order coordination problem entirely at the cost of the most restrictive evolution rules, typically only adding optional fields with defaults in either direction. `NONE` disables checking altogether, and as the pitfall in §10 shows, is how a missing-default required field crashes every consumer still on the old schema.

**Q: Why does a fixed retry policy waste time and resources on poison-pill messages?**
**Short:** A poison-pill message fails identically on every retry attempt, so a fixed backoff schedule just delays quarantining it.

A poison pill can never succeed no matter how many times it is retried, so applying the same backoff schedule as a transient failure just delays quarantining it while wasting cycles. The error handler in §6 distinguishes the two explicitly: `FixedBackOff(1000L, 3L)` retries any exception three times with a 1-second delay, appropriate for a transient failure like a momentary 503, but `addNotRetryableExceptions` for `JsonParseException` and `IllegalArgumentException` routes those straight to the dead-letter topic on the first attempt, since malformed JSON will fail identically on attempt four as on attempt one. Applying a uniform retry policy to both categories means every poison pill consumes three retry attempts and several seconds of consumer-thread time before reaching the DLQ, and at high poison-pill volume that wasted time can meaningfully reduce throughput on healthy messages queued behind it in the same partition. The practical rule: classify exceptions into retryable versus non-retryable at the error-handler level up front, rather than discovering the distinction from retry metrics later.

**Q: What does a safe DLQ replay procedure actually involve beyond just re-publishing the messages?**
**Short:** A safe replay confirms the root cause is fixed, replays in rate-limited batches, and relies on idempotency to dedupe.

A safe replay fixes the root cause first, replays in small rate-limited batches, and relies on the same idempotency mechanism that protects normal traffic. Before replaying anything, confirm the root cause is actually fixed, since replaying thousands of messages that fail for the same reason, the exact scenario in the §10 pitfall, just refills the DLQ and wastes the operation. Replay through the transactional inbox or idempotency-key mechanism from §6, not around it, so a message that was partially processed before the original failure is safely deduplicated rather than double-applied, and replay in controlled batches at an explicit rate limit rather than all at once, watching downstream error rate between batches since those services were sized for steady-state traffic, not a replay burst layered on top of live traffic. Keep a replay log of which message IDs were replayed, when, and by whom, since DLQ replay is exactly the kind of operation that needs an audit trail if something goes wrong a second time.

**Q: What is the claim-check pattern and why can't you just put a large payload directly on a Kafka message?**
**Short:** The claim-check pattern stores a large payload in blob storage and publishes only a small reference on the message bus.

The claim-check pattern stores a large payload in blob storage and publishes only a small reference to it on the message bus, instead of the payload itself. Kafka's default `message.max.bytes` is 1MB, and even where brokers are reconfigured larger, every byte published is replicated to every in-sync replica and retained for the topic's full retention window, commonly 7 days, so attaching a multi-megabyte file directly to millions of events multiplies storage and network cost across the cluster for data nobody queries by key. The claim-check pattern instead uploads the payload to S3 first, then publishes a message with just the URL, content type, and checksum, the same shape as the "keep outbox events small" guidance in §13, and the consumer fetches the actual payload only when it needs it. This also decouples the payload's lifecycle from the bus's retention policy, since an S3 lifecycle rule can expire the blob independently of how long the reference message is retained in Kafka.

**Q: What size threshold should trigger switching a message from inline payload to claim-check, and how do you avoid orphaned blobs?**
**Short:** Switch to claim-check between roughly 100KB and 1MB, and let an S3 lifecycle rule expire blobs that still carry the tag state=pending.

A common threshold is somewhere between 100KB and 1MB, past which the inline payload meaningfully degrades broker throughput and consumer memory. Below roughly 100KB, most teams keep the payload inline, since the extra network round trip to fetch from S3 costs more in latency than it saves in broker load; above roughly 1MB, the inline cost in replication overhead and consumer heap pressure usually outweighs the extra hop. The orphaned-blob risk is real: if the producer uploads to S3 successfully but crashes before publishing the reference message, that blob is never referenced by anyone. So upload each object with the tag `state=pending`, let an S3 lifecycle rule expire objects with this tag after a few days, and remove the tag when the message is processed. Treat the reference message's Kafka retention and the blob's S3 lifecycle as two separate, explicitly configured clocks rather than assuming one implies the other.

**Q: How long should you retain rows in the inbox_idempotency table, and what happens if you never clean it up?**
**Short:** Retain inbox idempotency rows for a few days, matching the realistic redelivery window, then purge them on a schedule.

Retain inbox rows only as long as redelivery is plausible for that message, typically a few days, then delete them on a scheduled job. Kafka redelivers a message only when a consumer fails to commit its offset after processing, so this window is bounded by how long a consumer can be down or crash-looping before someone notices, and 3-7 days of retention comfortably covers realistic redelivery scenarios without keeping rows forever. The outbox table's unbounded-growth pitfall in §10, 50 million rows after 6 months with sequential scans despite a partial index, applies identically to the inbox table, since every processed message adds a row that is never revisited after its retention window, and the primary key index itself grows large enough to slow every insert's uniqueness check. Fix: a nightly job deleting rows older than 7 days, sized to run in off-peak hours since deleting millions of rows at once can generate significant WAL traffic and autovacuum pressure.

**Q: How do you preserve per-entity ordering with a partition key while avoiding a hot partition for a high-volume aggregate?**
**Short:** Split a hot aggregate's events across a bounded set of sub-keys, guaranteeing order only within each sub-key.

Split the high-volume aggregate's events across a bounded set of sub-keys, and only guarantee ordering within each sub-key rather than across the whole aggregate. Using the raw aggregate ID as the partition key, as recommended above for the general case, breaks down when one aggregate generates disproportionate volume, such as one enterprise customer whose order events dwarf every other customer combined, creating a hot partition that one consumer thread cannot keep up with while other partitions sit idle. A common mitigation is a composite key such as the customer ID and the hash of the order ID modulo 4, which spreads that customer over up to 4 partitions and keeps the events of one order in order, but not the orders of the customer among each other, acceptable when the consumer's logic does not require strict cross-sub-key ordering. The key discipline is deciding up front which ordering guarantee is actually needed, since retrofitting a sub-key scheme after consumers assume total order is a breaking change requiring a coordinated migration.

**Q: Why can you not reuse your Kafka consumer's retry policy for delivering webhooks to customers?**
**Short:** A broker retry assumes a transient local fault, but an external endpoint's outage lasts hours, so a webhook ladder must decelerate and end on a wall-clock deadline.

Because the two failures have different shapes. `FixedBackOff(1000L, 3L)` is right for a broker consumer, where the fault is usually a transient local one — a momentary DB blip, a brief GC pause — and three retries a second apart genuinely resolve it. An external endpoint is down for hours, so the ladder has to decelerate and end on a **wall-clock deadline** rather than an attempt count; Stripe retries with exponential backoff for up to three days and emails the owner of a failing endpoint, and Svix's published ladder runs immediately, then 5 s, 5 min, 30 min, 2 h, 5 h, 10 h and 10 h before marking the message failed. Three further differences follow from not owning the far side. Jitter stops being optional, because un-jittered senders re-synchronise and hit the endpoint the instant it recovers, knocking it straight back down. Isolation becomes mandatory, because a shared worker pool means one dead subscriber head-of-line-blocks delivery to everyone else — give each endpoint its own concurrency budget and circuit breaker. And the retryable set narrows to 5xx, 429 and timeouts, since any other 4xx will still be a 4xx in ten hours and retrying it only burns the ladder. Finally, terminal failure must be visible and reversible: persist a delivery-attempt record per event and expose a redrive tool that deduplicates, or one operator clicking "resend" becomes a duplicate storm at every subscriber.

**Q: What is the one webhook security hole that has no analogue in broker-to-broker messaging?**
**Short:** The subscriber URL is user-supplied, so your dispatcher can be tricked into making requests to internal addresses — server-side request forgery from inside the VPC.

SSRF through the subscription URL. In broker messaging every endpoint is one you configured; with webhooks the customer types the destination, so `http://169.254.169.254/latest/meta-data/` is a perfectly valid-looking subscription, and your dispatcher — which lives inside the VPC with an instance role — is the thing that will fetch it and hand back the response body in a delivery log. The naive defence is to reject private-looking hostnames as strings, and it does not work: an attacker registers a public DNS name that resolves to a link-local or RFC 1918 address, so the string check passes and the connection still lands internally. Block on the **resolved IP** after DNS resolution, and re-check on every attempt rather than at subscription time, since the record can be repointed later (a DNS-rebinding attack turns a validated endpoint hostile between the check and the connect). Layer the rest on top: send from an egress proxy or a subnet with no instance-metadata access, disable redirect-following or re-validate every hop, and never echo the endpoint's raw response body back into a customer-visible delivery log. Signing does not help here at all — it authenticates you to the subscriber, while this attack uses your own dispatcher as the confused deputy.

---

## 13. Best Practices

- Always use partition key = aggregate ID for ordered event processing per entity
- Purge processed outbox records after 7 days to prevent unbounded table growth
- Use separate DLQ topics per source topic (not a shared catch-all DLQ)
- Monitor outbox table depth and DLQ depth as operational metrics in Grafana
- Implement the outbox relay with idempotent Kafka producer (`enable.idempotence=true`)
- Use `BACKWARD` schema compatibility in Schema Registry as the default
- Test consumer restart and redelivery scenarios in integration tests (Testcontainers)
- Keep outbox events small — store only the event envelope; if large payloads are needed, store in S3 and reference the URL
- Document which services consume each event in an event catalog or API documentation

---

## 14. Case Study

**Problem**: An inventory service processed `OrderCreated` events from Kafka. During a deployment, the service was restarted mid-processing. Kafka redelivered the last uncommitted batch. Without deduplication, the inventory was decremented twice for the same order. Customer orders were fulfilled but the inventory count went negative.

**Fix applied**:
1. Added `inbox_idempotency` table with `message_id PRIMARY KEY`
2. Wrapped Kafka consumer in `@Transactional` with inbox INSERT + inventory decrement in same transaction
3. Added monitoring: a counter of duplicate skips (the `ON CONFLICT DO NOTHING` path returned no row), with an alert on spikes, because a duplicate adds no row to the table and so cannot show up in its size
4. Added integration test: process same message twice, assert inventory decremented exactly once

**Root cause analysis also found**: The OrderService was using `kafkaTemplate.send()` outside the `@Transactional` boundary. If the DB commit succeeded but Kafka publish failed, the event was lost. Fixed with the outbox pattern — now events are published at-least-once, consumer handles deduplication for exactly-once semantics.
