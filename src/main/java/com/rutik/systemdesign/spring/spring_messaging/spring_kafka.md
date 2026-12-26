# Spring Kafka

Version baseline: Spring Boot 4.2.1, Spring Kafka 4.2.1, kafka-clients 4.4.0, JDK 25. API names and defaults come from the 4.2.1 sources and reference documentation.

Lab runs: every log and count marked "lab run" was printed by a Boot 4.2.1 application against the `spring-kafka-test` embedded KRaft broker (one node, 4.4.0) on one laptop. The timestamps show order and spacing. They are not a throughput benchmark.

---

## 1. Concept Overview

[Spring Messaging](spring_messaging.md) introduces `@KafkaListener`, `KafkaTemplate`, and the retry and transaction annotations. [Kafka Deep Dive](../../backend/kafka_deep_dive/kafka_deep_dive.md) owns the broker: partitions, rebalance protocols, the exactly-once protocol, and share groups. This page covers the layer between them, the listener container.

The container owns the consumer thread. It polls, calls the listener, commits offsets, and decides what happens after an exception. Five decisions in that layer cause most production surprises:

- how `concurrency` maps to partitions
- whether a failed record blocks its partition (`DefaultErrorHandler`) or moves to another topic (`@RetryableTopic`)
- which transaction manager an unqualified `@Transactional` selects
- how a batch listener reports the record that failed
- when a share consumer (KIP-932) is a better fit than a consumer group

---

## 2. Intuition

**One-line analogy:** a listener container is a cashier with one queue per partition. When a customer has a problem, the cashier can solve it while the queue waits. The cashier can also send that customer to a second desk and serve the next one.

**Mental model:** each partition is an ordered log with one cursor. Blocking retry holds the cursor. Non-blocking retry copies the record to another log and advances the cursor. A share group replaces the cursor with a state for each record.

**Why it matters:** the default error handler tries a failed record ten times on the consumer thread, writes a log line, and skips the record. Nothing goes to a dead-letter topic unless you configure one.

**Key insight:** every retry choice gives up one of three things: partition progress, record order, or a cheap setup. Choose which one the business can lose before you choose the annotation.

---

## 3. Core Principles

1. **One consumer for each container thread.** `KafkaConsumer` is not safe for concurrent use. `ConcurrentMessageListenerContainer` creates `concurrency` child containers, each with its own consumer and thread. All of them call the same listener bean, so the bean must be thread-safe.
2. **A partition has one owner in a consumer group.** Threads above the number of assigned partitions stay idle.
3. **The container commits, not the client.** The default `AckMode` is `BATCH`: the container commits after the listener has processed all records from the poll.
4. **Error handling runs on the consumer thread.** A long back-off delays every partition that thread owns.
5. **A container transaction changes the error path.** With a `KafkaTransactionManager` on the container, the `AfterRollbackProcessor` handles failures and no default error handler applies.
6. **Delivery stays at least once across two systems.** A Kafka transaction covers Kafka records and offsets. It does not cover your database.

---

## 4. Types / Architectures / Strategies

### Failure handling

| Mechanism | Where the retry runs | Partition progress | Order | Listener types |
|---|---|---|---|---|
| `DefaultErrorHandler` | Consumer thread, same topic | Blocked until recovery | Kept | Record and batch |
| `@RetryableTopic` | Separate retry topics and containers | Continues | Lost for the failed record | Record only |
| `DefaultAfterRollbackProcessor` | After a container transaction rolls back | Blocked until recovery | Kept | Record and batch |
| Share consumer `RELEASE` | Broker makes the record available again | No partition cursor | Not promised | Record only |

### Container types

| Container | Group type | Scaling limit | Factory |
|---|---|---|---|
| `ConcurrentMessageListenerContainer` | Consumer group | Partition count | Auto-configured by Boot |
| `ShareKafkaMessageListenerContainer` | Share group | Group member limit on the broker | You declare the beans |

### Acknowledgment modes for consumer groups

| `AckMode` | Commit point | Use |
|---|---|---|
| `BATCH` (default) | After all records of the poll | Most listeners |
| `RECORD` | After each record | Fewer duplicates after a crash, more commits |
| `MANUAL` | Queued on `acknowledge()`, sent with the batch | The listener decides when a record is done |
| `MANUAL_IMMEDIATE` | On `acknowledge()` when called on the consumer thread | Commit before the poll ends |

A batch listener cannot use `RECORD`. The container rejects that combination at startup.

---

## 5. Architecture Diagrams

### Blocking and non-blocking retry

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph blocking["DefaultErrorHandler"]
        o1([orders]) --> l1(Listener)
        l1 -->|"fails"| b1(Back-off on<br/>consumer thread)
        b1 -->|"seek, same offset"| l1
        b1 -->|"attempts used"| d1([orders-dlt])
    end
    subgraph nonblocking["@RetryableTopic"]
        o2([orders]) --> l2(Listener)
        l2 -->|"fails, offset commits"| r1([orders-retry-1000])
        r1 --> l3(Retry container)
        l3 -->|"fails"| r2([orders-retry-2000])
        r2 --> l4(Retry container)
        l4 -->|"fails"| d2([orders-dlt])
    end

    class o1,o2 io
    class l1,l2,l3,l4 train
    class b1 mathOp
    class r1,r2 base
    class d1,d2 lossN
```

The top path holds the partition while it retries. The bottom path commits the main offset at once and pays with extra topics and lost order.

### Concurrency with several topics

```
  3 topics (a, b, c) with 5 partitions each, concurrency = 15, lab run

  RangeAssignor (classic protocol default)      group.protocol=consumer
  t0   a-0 b-0 c-0                              t0   a-0
  t1   a-1 b-1 c-1                              t1   a-1
  t2   a-2 b-2 c-2                              ...
  t3   a-3 b-3 c-3                              t13  c-3
  t4   a-4 b-4 c-4                              t14  c-4
  t5 .. t14  idle
  5 of 15 consumers active                      15 of 15 consumers active
```

The range assignor works topic by topic, so the first five consumers receive partition 0 to 4 of every topic. The thread numbers are illustrative. The counts are measured.

### Commit order for a listener with both transactions

```mermaid
sequenceDiagram
    participant C as Listener container
    participant K as Kafka broker
    participant L as Listener
    participant D as Database
    C->>K: begin Kafka transaction
    C->>L: invoke with record
    L->>D: begin, insert row
    L->>K: send output record
    L->>D: commit
    Note over D,K: A crash here leaves the row and redelivers the record
    C->>K: send offsets to transaction
    C->>K: commit Kafka transaction
```

The database commits first. A crash between the two commits replays the record, so the insert needs an idempotency key.

### Share record states

```mermaid
stateDiagram-v2
    [*] --> Available
    Available --> Acquired: poll, lock starts
    Acquired --> Acknowledged: ACCEPT
    Acquired --> Archived: REJECT
    Acquired --> Available: RELEASE or lock expiry
    Available --> Archived: delivery limit reached
    Acknowledged --> [*]
    Archived --> [*]
```

The lock starts when the broker hands out the record, before the listener sees it. Time spent waiting behind other records of the same poll uses the same lock.

---

## 6. How It Works: Detailed Mechanics

### 6.1 Container concurrency

```java
@KafkaListener(topics = {"a", "b", "c"}, groupId = "billing", concurrency = "15")
public void onEvent(ConsumerRecord<String, String> record) { ... }
```

`concurrency` sets the number of consumers in this application instance. The group total is `concurrency` multiplied by the number of instances. With 24 partitions and 4 pods, `concurrency = 6` gives each consumer one partition. A value of 12 leaves 24 of the 48 consumers idle.

Two changes fix the idle threads in the diagram above. Set the assignor for the classic protocol:

```properties
spring.kafka.consumer.properties.partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
```

Or move the group to the KIP-848 protocol, where the broker assigns partitions:

```properties
spring.kafka.consumer.properties.group.protocol=consumer
```

In the lab run, the second setting made all 15 consumers active. The group needed time to converge: 8 seconds after startup only 1 consumer had an assignment, and at 25 seconds all 15 did. [Kafka Deep Dive](../../backend/kafka_deep_dive/kafka_deep_dive.md) explains both protocols.

The container adds `-n` to `client.id` and to `group.instance.id` for each child, so static membership works with `concurrency` above 1.

### 6.2 DefaultErrorHandler

The default back-off is `FixedBackOff(0, 9)`: one delivery plus nine retries, with no delay. After the tenth failure the handler logs the record and continues. The lab topic has one partition. The first record always fails.

```
  2558 ms  offset=0  A1-bad     attempt 1
   ...     offset=0  A1-bad     attempts 2 to 9, about 500 ms apart
  7102 ms  offset=0  A1-bad     attempt 10, then log and skip
  7606 ms  offset=1  A2
  7606 ms  offset=2  B1         key B waited about 5 s for key A
```

Each retry seeks back and polls again. The 500 ms gap matches the default `fetch.max.wait.ms`, so "no delay" was not free on this quiet topic. A2 and B1 waited although nothing was wrong with them.

A production handler names the retry count, the delay, the recoverer, and the exceptions that no retry can fix:

```java
@Bean
DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<?, ?> template) {
    var handler = new DefaultErrorHandler(
            new DeadLetterPublishingRecoverer(template), new FixedBackOff(1_000, 2));
    handler.addNotRetryableExceptions(InvalidOrderException.class);
    handler.setMaxRecoveryFailures(5);
    return handler;
}
```

Boot applies a single `CommonErrorHandler` bean to its container factory. Facts that affect the design:

- `DeserializationException`, `MessageConversionException`, `ConversionException`, `MethodArgumentResolutionException`, `NoSuchMethodException`, and `ClassCastException` go straight to the recoverer.
- `DeadLetterPublishingRecoverer` writes to `<topic>-dlt` on the same partition number. Give the dead-letter topic at least as many partitions as the source.
- If the recoverer itself fails, the record is delivered again. `setMaxRecoveryFailures` (4.2, record listeners only) limits that loop. The default has no limit.
- An `Error`, such as `OutOfMemoryError`, bypasses the handler and stops the consumer.
- Keep the longest back-off below `max.poll.interval.ms`, or the group removes the consumer.

### 6.3 @RetryableTopic

```java
@RetryableTopic(attempts = "4", backOff = @BackOff(delay = 1000, multiplier = 2.0))
@KafkaListener(topics = "orders")
public void onOrder(ConsumerRecord<String, String> record) { ... }

@DltHandler
public void onDlt(ConsumerRecord<String, String> record) { ... }
```

`attempts` includes the first delivery and defaults to 3. `@BackOff` is `org.springframework.kafka.annotation.BackOff`. The same input as before produced this lab run:

```
  4947 ms   orders              A1-bad    fails
  5467 ms   orders              A2        no wait for the retries
  5467 ms   orders              B1
  5963 ms   orders-retry-1000   A1-bad    fails
  7969 ms   orders-retry-2000   A1-bad    fails
 11985 ms   orders-retry-4000   A1-bad    fails
 12504 ms   orders-dlt          A1-bad    @DltHandler
```

A2 has the same key as A1-bad and ran 7 seconds before A1-bad reached its end state. That is the ordering cost. A2 may cancel an order that A1 has not created yet.

A retry container pauses its partition until the head record is due. `numPartitions` defaults to 1 for the generated topics, which limits the drain rate after an outage. Production clusters often forbid topic creation from applications. In that case set `autoCreateTopics = "false"` and create the topics with your infrastructure code.

Short transient faults do not need a trip through a topic. Combine both styles for one exception type:

```java
@EnableKafka
@Configuration
class RetryConfig extends RetryTopicConfigurationSupport {

    @Override
    protected void configureBlockingRetries(BlockingRetriesConfigurer blocking) {
        blocking.retryOn(RemoteTimeoutException.class).backOff(new FixedBackOff(200, 2));
    }

    @Override
    protected void manageNonBlockingFatalExceptions(List<Class<? extends Throwable>> fatal) {
        fatal.add(InvalidOrderException.class);
    }
}
```

`RemoteTimeoutException` now retries in place first and then moves to the retry topic. `InvalidOrderException` skips the retry topics.

### 6.4 Batch listeners

A batch listener receives all records of one poll. The container cannot see which one failed, so the exception must say it.

**BROKEN:** the listener throws a plain exception.

```java
@KafkaListener(topics = "orders", batch = "true")
public void onBatch(List<ConsumerRecord<String, String>> records) {
    for (var record : records) {
        process(record);   // throws IllegalStateException for r2-bad
    }
}
```

```
  batch  [r0, r1, r2-bad, r3, r4, r5]
  batch  [r0, r1, r2-bad, r3, r4, r5]
  batch  [r0, r1, r2-bad, r3, r4, r5]
  orders-dlt = [r0, r1, r2-bad, r3, r4, r5]
```

With `FixedBackOff(500, 2)` and a dead-letter recoverer, the lab run processed r0 and r1 three times and sent five healthy records to the dead-letter topic.

**FIX:** wrap the failure in `BatchListenerFailedException` and pass the record.

```java
@KafkaListener(topics = "orders", batch = "true")
public void onBatch(List<ConsumerRecord<String, String>> records) {
    for (var record : records) {
        try {
            process(record);
        } catch (Exception e) {
            throw new BatchListenerFailedException("order failed", e, record);
        }
    }
}
```

```
  batch  [r0, r1, r2-bad, r3, r4, r5]
  batch  [r2-bad, r3, r4, r5]
  batch  [r2-bad, r3, r4, r5]
  batch  [r3, r4, r5]
  orders-dlt = [r2-bad]
```

The handler commits the offsets before the failed record, retries from that record, and recovers only that record. The fix assumes that processing r0 is final before r1 starts. If the listener writes the whole list in one database transaction, a rollback also removes r0 and r1, and the handler has already committed their offsets. In that design, write each record in its own transaction, or let the whole batch retry and make the write idempotent.

<!-- clip one-bad-record-drags-the-batch-to-the-dlt -->

### 6.5 Transactions

One property makes the producer factory transactional and creates a `KafkaTransactionManager`:

```properties
spring.kafka.producer.transaction-id-prefix=tx-billing-${HOSTNAME}-
spring.kafka.consumer.isolation-level=read_committed
```

The prefix must be unique for each application instance. Boot sets the manager on the listener container, so each delivery runs in a Kafka transaction that includes the consumer offsets.

**BROKEN:** the application uses `spring-boot-starter-jdbc`, adds the prefix, and keeps the unqualified annotation.

```java
@Transactional
@KafkaListener(topics = "in")
public void onMessage(String value) {
    jdbcClient.sql("insert into ledger values (?)").param(value).update();
    kafkaTemplate.send("out", value);
    // fails on attempts 1 and 2, succeeds on attempt 3
}
```

```
  TransactionManager beans = [kafkaTransactionManager]
  ledger                   = [m1#1, m1#2, m1#3]
  out, read_committed      = [m1-out#3]
```

Boot's JDBC transaction manager backs off when another `TransactionManager` bean exists. `@Transactional` then selects the Kafka manager, and each insert commits on its own. In the lab run the two failed attempts left two extra rows. No warning appeared.

**FIX:** declare the database manager and make it primary.

```java
@Bean
@Primary
JdbcTransactionManager transactionManager(DataSource dataSource) {
    return new JdbcTransactionManager(dataSource);
}
```

```
  TransactionManager beans = [transactionManager, kafkaTransactionManager]
  ledger                   = [m1#3]
  out, read_committed      = [m1-out#3]
```

The JPA starter fails in a different way. In the lab run with `spring-boot-starter-data-jpa`, both managers existed and neither was primary. Each delivery failed with `NoUniqueBeanDefinitionException`, and the ledger stayed empty. Declare a primary manager or name one in the annotation: `@Transactional("transactionManager")`.

Both managers still commit separately. The database commits first, then Kafka.

The same separation applies without a Kafka transaction. Do not call `acknowledge()` inside a `@Transactional` method. A lab run made the database commit fail after the call. With `MANUAL` and `MANUAL_IMMEDIATE`, the group offset had already advanced to 1 while the table was empty. With `RECORD` and `BATCH`, no offset was committed. Let the container commit, or use a `TransactionTemplate` inside the listener and acknowledge after it returns.

Choose from these patterns:

- **Kafka to Kafka:** use the container transaction alone. Readers need `read_committed`.
- **Kafka to database:** skip the Kafka transaction. Use a database transaction and an idempotency key.
- **Database to Kafka:** use an outbox. [Spring Transactions](../spring_transactions/spring_transactions.md) covers propagation and the outbox.

After a rollback, `DefaultAfterRollbackProcessor` seeks and retries with the same ten-attempt default. To publish to the dead-letter topic in a new transaction, declare it:

```java
@Bean
DefaultAfterRollbackProcessor<Object, Object> afterRollback(KafkaTemplate<Object, Object> template) {
    return new DefaultAfterRollbackProcessor<>(
            new DeadLetterPublishingRecoverer(template), new FixedBackOff(1_000, 2), template, true);
}
```

For a batch listener, recovery after rollback is off until you call `setBatchRecoverAfterRollback(true)` on the container properties.

### 6.6 Share consumers

A share group has no partition ownership. The broker locks single records for a member, so 30 threads can work on a topic with 3 partitions. Boot does not configure the share classes. Build them from Boot's consumer configuration and remove the keys that a share consumer rejects:

```java
@Bean
ShareConsumerFactory<String, String> shareConsumerFactory(ConsumerFactory<?, ?> bootFactory) {
    var config = new HashMap<>(bootFactory.getConfigurationProperties());
    config.keySet().removeAll(Set.of("auto.offset.reset", "enable.auto.commit", "isolation.level"));
    return new DefaultShareConsumerFactory<>(config);
}

@Bean
ShareKafkaListenerContainerFactory<String, String> shareFactory(
        ShareConsumerFactory<String, String> consumerFactory) {
    var factory = new ShareKafkaListenerContainerFactory<>(consumerFactory);
    factory.setShareConsumerRecordRecoverer((record, ex) ->
            ex.getCause() instanceof RemoteTimeoutException
                    ? AcknowledgeType.RELEASE : AcknowledgeType.REJECT);
    factory.getContainerProperties().setShareAutoRenewLocks(true);
    return factory;
}
```

Without the `removeAll` line the lab run failed at startup: `auto.offset.reset, isolation.level cannot be set when using a share group`. The start position is a group setting on the broker, `share.auto.offset.reset`.

The default `ShareAckMode` is `EXPLICIT`. The container sends ACCEPT after a normal return and asks the recoverer after an exception. The default recoverer rejects, so one failure archives the record. `RELEASE` returns it for another try until the delivery limit, which defaults to 5.

**Lock expiry.** The default record lock is 30 seconds. The lab run used a 2-second lock and a 5-second job, without lock renewal:

```
  10744 ms  slow  deliveryCount=1
  12748 ms  slow  deliveryCount=2      lock expired, another thread starts the job
  14753 ms  slow  deliveryCount=3
  15748 ms  done                       attempt 1 ends, its lock is gone
  16752 ms  slow  deliveryCount=4
  18755 ms  slow  deliveryCount=5
  ... four more "done" lines
```

The job ran five times, and up to three copies ran together. With `setShareAutoRenewLocks(true)` and `setShareAcknowledgmentTimeout(Duration.ofSeconds(2))` the job ran once and finished after 5 seconds.

Automatic renewal (4.2) works in `EXPLICIT` mode. It moves the listener to a separate dispatch thread, so MDC values and thread-locals from the consumer thread do not reach it. The container renews at half of `shareAcknowledgmentTimeout`. That value defaults to 30 seconds and must equal the broker lock duration.

**Poison records.** With a recoverer that always returns RELEASE, a failing record arrived 5 times within 45 ms and then disappeared into the archived state. Release has no back-off. Read `record.deliveryCount()` to log or store the last attempt yourself. Spring's `DeadLetterPublishingRecoverer` does not work with share containers. Kafka 4.4 has a broker-side dead-letter queue for share groups (KIP-1191), set through the group config `errors.deadletterqueue.topic.name`. It writes metadata only unless you also enable record copying.

---

## 7. Real-World Examples

- **Uber Insurance Engineering** described non-blocking retry in [Building Reliable Reprocessing and Dead Letter Queues with Apache Kafka](https://www.uber.com/en-US/blog/reliable-reprocessing/) (February 16, 2018). A failed message goes to a chain of retry topics with growing delays, then to a dead-letter topic. The article names clogged batches as the reason to leave in-place retry. `@RetryableTopic` packages the same topology.
- **Spring Kafka itself** treats deserialization and conversion failures as fatal in `DefaultErrorHandler`. A record that cannot be parsed will not parse on the tenth try, so the framework sends it to the recoverer at once.

---

## 8. Tradeoffs

### Retry style

| Criterion | `DefaultErrorHandler` | `@RetryableTopic` | Share group `RELEASE` |
|---|---|---|---|
| Healthy records behind a failure | Wait | Continue | Continue |
| Per-key order | Kept | Broken | Not available |
| Extra topics | Dead-letter topic only | One for each delay, plus dead-letter | None |
| Delay between tries | Any, below `max.poll.interval.ms` | Any, also longer | None |
| Batch listener | Yes | No | No |
| Container transaction | Use `AfterRollbackProcessor` | Not supported | Not supported |

### Commit pattern

| Pattern | Duplicate risk | Cost |
|---|---|---|
| Database transaction plus idempotency key | Duplicate delivery, no duplicate effect | A unique constraint |
| Kafka transaction, Kafka to Kafka | None for `read_committed` readers | Transaction round trips, reader latency |
| Kafka and database managers together | Replay after a crash between commits | Both of the above |

---

## 9. When to Use / When NOT to Use

**Use `DefaultErrorHandler` when:**
- order inside a key is a business rule
- faults are short, or a stuck partition is acceptable
- the listener is a batch listener

**Use `@RetryableTopic` when:**
- records are independent
- a dependency can be down for minutes and other records must continue
- you can operate the extra topics, their ACLs, and their lag alerts

**Use a share consumer when:**
- each record is a job and order has no meaning
- you need more workers than partitions
- jobs have very different run times

**Do NOT use:**
- `@RetryableTopic` for state changes that depend on earlier events of the same key
- a Kafka transaction to protect a database write
- a share consumer when you need batch listeners, seek, `@SendTo`, or topic patterns

---

## 10. Common Pitfalls

**Raising `concurrency` to clear lag when the partition count is the limit.** The extra threads stay idle and each one keeps a broker connection. Check the assigned partitions first. Then add partitions, make the listener faster, or use a share group.

**Adding `transaction-id-prefix` to a JDBC application.** Section 6.5 shows the result: database rollback stops without a warning. Add a test that throws after the insert and asserts zero rows.

**A dead-letter topic with fewer partitions than its source.** The recoverer targets the same partition number. It checks the partition and lets Kafka choose when the number does not exist, so key placement changes without an error. Create both topics with the same count.

**Listener state in fields.** One bean serves all container threads. A `SimpleDateFormat` or a counter in a field is a race as soon as `concurrency` exceeds 1.

**A slow share job with the default lock.** Records of one poll wait in line while their locks run. With 500 records in a poll and 100 ms of work for each, the last record starts after about 50 seconds, past the 30-second lock. Lower `max.poll.records`, set `share.acquire.mode=record_limit` so the limit is strict, or enable lock renewal.

**A plain exception from a batch listener.** Healthy records reach the dead-letter topic, and a replay from that topic processes them again. Throw `BatchListenerFailedException`.

---

## 11. Technologies & Tools

| Tool | Role |
|---|---|
| Spring Kafka 4.2 | Listener containers, error handlers, retry topics, share containers |
| kafka-clients 4.4 | `KafkaConsumer`, `KafkaShareConsumer`, transactional producer |
| `spring-kafka-test` | `EmbeddedKafkaKraftBroker` for tests without Docker |
| Testcontainers Kafka | Tests against a real broker image |
| Micrometer | `spring.kafka.listener` and `spring.kafka.template` timers, consumer lag through client metrics |
| `kafka-consumer-groups.sh`, `kafka-share-groups.sh` | Assignment, lag, and share-group state |

The listener timer has the tags `name`, `result`, and `exception`. With concurrency, the container name ends in `-n`, so one slow thread is visible. [Observability and Tracing](../observability_and_tracing/observability_and_tracing.md) covers the export.

---

## 12. Interview Questions with Answers

**Q: What does Spring Kafka do with a record whose listener throws, if you configure nothing?**
**Short:** It tries the record 10 times in place with no back-off, logs the failure, and skips the record without writing to a DLT.

It tries the record ten times on the consumer thread, logs it, and moves on. `DefaultErrorHandler` uses `FixedBackOff(0, 9)`, and the default recoverer only writes a log line. The partition is blocked during those attempts, and the record is lost to the application afterwards. Configure a `DeadLetterPublishingRecoverer` before the first production release.

**Q: How do you choose between DefaultErrorHandler and @RetryableTopic?**
**Short:** Use DefaultErrorHandler when per-key order matters, and @RetryableTopic when records are independent and must not wait behind a failure.

The deciding question is whether a later record of the same key may run before the failed one. `DefaultErrorHandler` retries in place, so order holds and the partition waits. `@RetryableTopic` commits the main offset and moves the failed record to delay topics, so healthy records continue and order breaks. You can combine them: a few fast in-place retries for timeouts, then the retry topics for longer outages.

**Q: You add spring.kafka.producer.transaction-id-prefix and database rollbacks stop working. Why?**
**Short:** Boot's JDBC transaction manager backs off when the Kafka one exists, so an unqualified @Transactional no longer covers the database.

The property creates a `KafkaTransactionManager`, and Boot's JDBC manager is conditional on no other `TransactionManager` bean. The unqualified `@Transactional` then opens a Kafka transaction, and each SQL statement commits on its own. A lab run with two failed attempts left two extra rows. Declare a `@Primary` `JdbcTransactionManager`, and keep a rollback test in the suite.

**Q: Why are some listener threads idle although concurrency equals the total partition count?**
**Short:** The range assignor works per topic, so with several topics only as many consumers as one topic has partitions receive work.

The classic default assigns each topic separately and starts from the first consumer each time. Three topics with 5 partitions and `concurrency = 15` gave 5 active consumers with 3 partitions each in a lab run. The KIP-848 protocol (`group.protocol=consumer`) gave 15 active consumers. For the classic protocol, configure a round-robin or cooperative sticky assignor.

**Q: A batch listener fails on one record. Why do healthy records appear in the dead-letter topic?**
**Short:** A plain exception does not identify the failed record, so the container retries and then recovers the entire batch.

The container passed a list and received an exception without a position. It retries the same batch, and after the last attempt it recovers every record in it. Throw `BatchListenerFailedException` with the failed record or its index. The handler then commits the records before it, retries from it, and dead-letters only that record.

**Q: Does a Kafka transaction make a listener that writes to a database exactly-once?**
**Short:** No. It covers Kafka records and offsets only, so a crash between the database commit and the Kafka commit replays the record.

The two resources commit one after the other. With `@Transactional` on the listener and a Kafka manager on the container, the database commits first. A crash before the Kafka commit redelivers the record, and the row exists already. Store an event ID under a unique constraint in the same database transaction.

**Q: What is the ordering risk of @RetryableTopic, with an example?**
**Short:** A later event of the same key can finish first, for example a cancel that runs before the create that is waiting in a retry topic.

The failed record leaves its partition, and the main consumer continues with the next offset. A lab run used back-offs of 1, 2, and 4 seconds. The second record of the key finished about 7 seconds before the first reached the dead-letter topic. If consumers compare a version or a sequence number, they can reject stale events. Without such a check, use in-place retry for ordered keys.

**Q: What happens to error handling when the container has a KafkaTransactionManager?**
**Short:** The AfterRollbackProcessor replaces the default error handler, and its default still tries 10 times and then logs.

The exception rolls back the Kafka transaction, and `DefaultAfterRollbackProcessor` seeks to the failed record. Without a recoverer it logs after the tenth failure, like the non-transactional default. A batch listener is stricter: the entire batch returns, and recovery is off until `setBatchRecoverAfterRollback(true)`. Declare the processor bean with a dead-letter recoverer when you add the transaction prefix.

**Q: When is a share consumer a better choice than a consumer group?**
**Short:** When records are independent jobs and you need more workers than partitions, since the broker locks single records instead of assigning partitions.

A consumer group gives each partition to one member, so partitions limit parallelism, and one slow record delays the ones behind it. A share group gives single records to any member and tracks each record's state. You lose order, batch listeners, seek, and Spring's dead-letter integration. Image rendering and email delivery fit well. An account ledger does not.

**Q: Why can a share consumer run the same job several times at once?**
**Short:** The record lock expires during slow work, the broker offers the record to another member, and the first worker keeps running.

The lock defaults to 30 seconds, and it starts at the fetch. In a lab run with a 2-second lock and a 5-second job, five workers completed the same job. Enable `setShareAutoRenewLocks(true)` in `EXPLICIT` mode, or call `renew()` in `MANUAL` mode. Keep the job idempotent, because a lost worker still causes a redelivery.

**Q: What does the default share recoverer do, and why might you change it?**
**Short:** It returns REJECT, so one exception archives the record, while RELEASE allows retries of transient faults up to the delivery limit of 5.

In `EXPLICIT` mode the container asks a `ShareConsumerRecordRecoverer` how to settle a failed record. Rejection means the broker never delivers it again. A custom recoverer can inspect the exception and return `RELEASE` for a timeout. Release has no delay, so five attempts can pass in milliseconds. Put a short in-process retry around the remote call when the fault needs time.

**Q: Is a @KafkaListener bean thread-safe by default?**
**Short:** No. With concurrency above 1, several container threads call the same singleton bean, so its fields must be safe to share.

The container creates one consumer for each thread but does not copy the listener. Local variables and injected stateless services are safe. A field that collects records or counts attempts is a data race. Use the container's own features for per-record state, such as the delivery attempt header (`setDeliveryAttemptHeader(true)`), and keep the listener stateless.

**Q: Which exceptions skip the retries in DefaultErrorHandler?**
**Short:** Deserialization, message conversion, argument resolution, missing-method, and class-cast failures go straight to the recoverer.

These failures give the same result on each attempt, so retries only block the partition. You add your own with `addNotRetryableExceptions`, for example a validation exception. Deserialization needs one more step: configure `ErrorHandlingDeserializer`, because otherwise the failure happens inside `poll()` before the handler has a record. Then the dead-letter record carries the original bytes.

**Q: How large can the back-off in DefaultErrorHandler be?**
**Short:** Keep it below max.poll.interval.ms, 5 minutes by default, because the consumer thread waits and does not process other records.

The back-off runs on the consumer thread between polls. If the gap between polls exceeds `max.poll.interval.ms`, the group removes the member and rebalances. Every partition of that thread also waits. For delays of minutes, use retry topics, where a paused consumer keeps polling.

**Q: Why must transaction-id-prefix differ between application instances?**
**Short:** Two producers with the same transactional.id fence each other, and the older one fails with a ProducerFencedException.

Spring appends a counter to the prefix for each producer in the pool. The counter starts at the same value in each instance, so equal prefixes give equal ids. The broker treats the second producer as a restart of the first and fences the first. Include the pod name or another stable instance identifier in the prefix.

**Q: What is AckMode.BATCH, and does it need a batch listener?**
**Short:** It commits after all records of a poll are processed, and it is the default for record listeners too.

`AckMode` controls commits, and the listener type controls how records arrive. A record listener with `BATCH` still receives one record at a time. After a crash in the middle of a poll, the records already processed in that poll come back. `RECORD` narrows that window at the cost of more commits. Idempotent processing is needed in both cases.

**Q: How do you test retry and dead-letter behaviour without Docker?**
**Short:** Use the embedded KRaft broker from spring-kafka-test, send a failing record, and assert the delivery count and the DLT content.

The broker runs in the test JVM and supports consumer groups, transactions, and share groups. Assert the behaviour, for example that one bad record gives one dead-letter record and that healthy neighbours are processed once. Wait with a latch or Awaitility and avoid fixed sleeps. Use Testcontainers when the test depends on broker configuration or authentication. See [Spring Testing](../spring_testing/spring_testing.md).

**Q: How do virtual threads change container concurrency?**
**Short:** They make each container thread cheap, but the partition count still limits how many consumers in a group receive records.

With `spring.threads.virtual.enabled=true`, Boot gives the container a virtual-thread executor. Each child container still owns one consumer, and one partition still has one owner. A listener therefore processes its partition one record at a time. To run more blocking calls in parallel, use a share group or hand off inside the listener with careful offset handling.

---

## 13. Best Practices

1. Configure a recoverer for every listener. The default loses the record after a log line.
2. Write down the ordering rule for each topic, and choose the retry style from it.
3. Set `concurrency` from the partition count and the number of instances. Check the real assignment after deployment.
4. Mark validation failures as not retryable.
5. Throw `BatchListenerFailedException` from every batch listener.
6. Declare a `@Primary` database transaction manager in each application that sets `transaction-id-prefix`.
7. Store an event ID under a unique constraint in the same transaction as the business write.
8. Alert on dead-letter topic growth and on lag in each retry topic.
9. For share consumers, compare the slowest job with the lock duration and enable renewal when they are close.
10. Create retry and dead-letter topics with infrastructure code, with explicit partition counts and retention.

---

## 14. Case Study

### Scenario: one service with three Kafka workloads

This is a worked design exercise. The rates are assumptions chosen for the arithmetic.

| Topic | Load | Rule |
|---|---|---|
| `account-events` | 2,000 records/s, 4 ms each, 24 partitions | Strict order for each account |
| `partner-webhooks` | 300 records/s, partner outages up to 10 minutes | Independent records |
| `invoice-pdf` | 5 records/s, 1 to 40 s each, 6 partitions | Independent jobs |

### Decisions

`account-events` uses a consumer group and `DefaultErrorHandler`. The work needs 2,000 x 0.004 = 8 busy threads. Four pods with `concurrency = 6` give 24 consumers, one for each partition, and run at about one third of capacity. The handler retries twice after 1 second and then dead-letters. An event for an account with a dead-lettered record must also stop, so the listener compares the sequence number and rejects gaps.

`partner-webhooks` uses `@RetryableTopic` with delays that reach 10 minutes. In-place retry would block all partners behind the one that is down. Receivers get an event ID, because retries change the order.

`invoice-pdf` uses a share group. If the average job takes 10 seconds, the load needs 5 x 10 = 50 workers. A consumer group on 6 partitions can run 6. The slowest job takes 40 seconds and exceeds the 30-second lock, so the factory enables automatic renewal.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff

    a([account-events]) --> ac(Consumer group<br/>24 consumers)
    ac --> db(Ledger DB<br/>unique event ID)
    ac -->|"3 attempts"| ad([account-events-dlt])
    w([partner-webhooks]) --> wc(Consumer group)
    wc -->|"fails"| wr([Retry topics<br/>to 10 min])
    wr --> wc2(Retry containers)
    wc2 -->|"fails"| wd([partner-webhooks-dlt])
    p([invoice-pdf]) --> pc(Share group<br/>50 workers)
    pc --> s3(Object storage)

    class a,w,p io
    class ac,wc,wc2,pc train
    class ad,wd lossN
    class wr base
    class db,s3 frozen
```

Three topics in one service need three failure policies. A single global error handler would break the order of the first, block the second, or limit the third.

### Checks before release

1. Send one failing record between two healthy ones on each topic. Assert the order and the dead-letter content.
2. Throw after the ledger insert. Assert that the table is empty.
3. Set the share lock to 2 seconds in the test broker and run a 5-second job. Assert one completion.
4. Stop a pod during load. Assert that no event ID appears twice in the ledger.

---

## Related / See Also

- [Spring Messaging](spring_messaging.md): the parent module, with listener basics, RabbitMQ, and Spring Cloud Stream
- [Kafka Deep Dive](../../backend/kafka_deep_dive/kafka_deep_dive.md): rebalance protocols, exactly-once internals, share groups, and lag monitoring
- [Event-Driven Fundamentals](../../backend/event_driven_fundamentals/event_driven_fundamentals.md): event design and choreography
- [Messaging Patterns](../../backend/messaging_patterns/messaging_patterns.md): dead-letter, competing consumers, and idempotent receivers
- [Spring Transactions](../spring_transactions/spring_transactions.md): transaction managers, propagation, and the outbox
- [Hibernate Performance](../spring_data_jpa/hibernate_performance.md): batching the database writes of a batch listener
- [Spring Testing](../spring_testing/spring_testing.md): embedded broker and Testcontainers tests
- [Case Study: Event-Driven Microservice](../case_studies/design_event_driven_microservice.md): these choices in a full service
