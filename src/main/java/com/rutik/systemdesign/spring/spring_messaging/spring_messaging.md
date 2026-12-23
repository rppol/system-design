# Spring Messaging

## 1. Concept Overview

Spring Messaging provides a unified abstraction layer over message-oriented middleware (MOM), enabling applications to send, receive, and process messages asynchronously across different transport technologies. The Spring ecosystem covers Kafka (via spring-kafka), RabbitMQ (via spring-amqp), and a binder-agnostic abstraction (Spring Cloud Stream). Additionally, Spring's @Async mechanism enables within-process asynchronous execution, and Spring WebSocket enables full-duplex, real-time communication over STOMP.

Asynchronous messaging decouples producers from consumers temporally and spatially — the producer does not wait for the consumer, and the consumer does not need to be running when the message is sent. This is the foundational property that enables resilient, scalable distributed systems.

Key capabilities covered in this module:

- Apache Kafka integration: KafkaTemplate, @KafkaListener, transactions, error handling
- RabbitMQ integration: RabbitTemplate, @RabbitListener, DLX, TTL, priority queues
- Spring Cloud Stream: binder abstraction over Kafka and RabbitMQ with functional programming model
- @Async: thread-pool-backed async method execution within a single JVM
- WebSocket: STOMP-over-WebSocket for real-time bidirectional communication
- Reliability patterns: Outbox pattern, exactly-once semantics, dead-letter queues

---

## 2. Intuition

One-line analogy: A messaging system is like a postal service — the sender drops a letter in the mailbox without knowing when or even if the recipient will pick it up, and the postal service (broker) handles routing, retry, and dead-letter handling.

Mental model: Think of a message broker as a reliable buffer between two processes. The producer's job ends at "write to the broker." The consumer's job starts at "read from the broker." The broker's job is to durably hold messages until they can be delivered. This separation lets you scale, upgrade, or restart consumers independently of producers.

Why it matters: In a monolith, a service call is synchronous — if the downstream service is slow or down, the caller is blocked or fails. With messaging, the caller deposits work into a durable queue and returns immediately. The downstream service processes the work when it is ready. This is how high-throughput systems decouple request handling from work execution.

Key insight: The hardest problem in messaging is not sending messages — it is delivery guarantees. At-most-once (fire and forget), at-least-once (acknowledge after processing), and exactly-once (idempotent consumer + transactional producer) each make different trade-offs between performance and correctness.

---

## 3. Core Principles

**Decoupling**: Producers and consumers are unaware of each other's implementation, location, or availability. They communicate only through the broker contract (topic/queue name and message schema).

**Durability**: Messages are persisted in the broker until acknowledged. This prevents data loss during consumer restarts.

**Delivery semantics**:
- At-most-once: message is sent once; if lost in transit, it is not retried. Fast but lossy.
- At-least-once: message is retried until acknowledged. Consumers must be idempotent.
- Exactly-once: achieved in Kafka with transactional producers + read_committed consumers. The Outbox pattern alone gives at-least-once, so its consumers must drop duplicates.

**Backpressure**: Consumers must not be overwhelmed. Kafka's max.poll.records and AMQP's prefetch count are the primary levers.

**Ordering**: Kafka preserves ordering within a partition. RabbitMQ preserves ordering within a single queue with a single consumer. Parallelism breaks ordering guarantees.

**Idempotency**: Any at-least-once system can deliver duplicates. Consumer logic must produce the same result for duplicate messages (use message ID deduplication, database unique constraints, or idempotency keys).

---

## 4. Types / Architectures / Strategies

### Kafka vs RabbitMQ — fundamental model difference

| Dimension | Kafka | RabbitMQ |
|-----------|-------|----------|
| Model | Log-based (append-only partitioned log) | Queue-based (message deleted on ack) |
| Retention | Time/size-based (default 7 days) | Until consumed (or TTL) |
| Replay | Yes — seek to any offset | Streams only; classic and quorum queues delete on ack |
| Ordering | Per-partition | Per-queue with 1 consumer |
| Throughput | Very high (millions/s per cluster) | ~30k/s per quorum queue at 1 KB, RF=3 |
| Routing | Topic + partition key | Exchange routing (direct, topic, fanout, headers) |
| Consumer model | Pull (poll loop) | Push (broker delivers) |
| Use case | Event streaming, audit log, analytics | Task queues, RPC, complex routing |

### Kafka Delivery Modes

- **Auto-commit (enable.auto.commit=true)**: offsets committed on a schedule. Risk: message processed but not committed if crash between processing and commit. Also risk: offset committed before processing completes if commit interval fires early.
- **Manual commit (enable.auto.commit=false)**: application controls when to commit. Use `Acknowledgment.acknowledge()` after successful processing.
- **Batch commit**: commit once per poll batch.

### Kafka consumer groups vs share groups, and the KIP-848 protocol

| Dimension | Consumer group (`ConcurrentKafkaListenerContainerFactory`) | Share group (`ShareKafkaListenerContainerFactory`) |
|-----------|------------------------------------------------|-----------------------------------------------|
| Assignment | Each partition owned by exactly one member | Members share partitions; the broker hands out records |
| Max useful consumers | Partition count | Not bounded by partition count |
| Progress tracking | One committed offset per partition | Per-record state: acquired, acknowledged, released, archived |
| Ordering | Per partition | None across members |
| Redelivery | Seek back or error handler | Broker redelivers on RELEASE or lock expiry |
| Poison record | `DefaultErrorHandler` + DLT | `group.share.delivery.count.limit` (default 5), then archived |
| Kafka version | Any | KIP-932: early access in 4.0, production-ready in 4.2 (February 17, 2026) |
| Spring Kafka | All versions | Introduced in 4.0, fully supported in 4.1 on Kafka 4.2 |

**KIP-848 consumer rebalance protocol.** Kafka 4.0 (March 18, 2025) made the
next-generation protocol GA and enabled it by default on the broker. The group coordinator
computes assignments server-side (`group.consumer.assignors`, `uniform` or `range`) and
moves partitions one at a time, so members that keep their partitions never stop
consuming. A client opts in with `group.protocol=consumer`; the client-side
`partition.assignment.strategy`, `session.timeout.ms`, and `heartbeat.interval.ms` no longer
apply, because the broker owns session (`group.consumer.session.timeout.ms`, 45 s) and
heartbeat (`group.consumer.heartbeat.interval.ms`, 5 s) settings. `max.poll.interval.ms`
still applies: a listener that stalls past it is still removed from the group.

### RabbitMQ Acknowledgement Modes

- **AUTO**: broker removes message immediately on delivery. At-most-once.
- **MANUAL**: consumer explicitly calls `channel.basicAck()` or `channel.basicNack()`. At-least-once.
- **NONE**: equivalent to AUTO in Spring AMQP.

### Spring Cloud Stream Functional Model

Applications expose beans of type `Consumer<T>`, `Supplier<T>`, or `Function<T,R>`. The binder maps these to topics/queues automatically based on bean name and configuration — the bean name becomes the binding prefix, so a `processOrder` bean binds `processOrder-in-0` and `processOrder-out-0`.

### @Async Execution

Methods annotated with @Async are invoked on a separate thread from a configured `TaskExecutor`. The return type must be `void` or `Future<T>` / `CompletableFuture<T>`. @EnableAsync on a @Configuration class activates the proxy machinery.

### WebSocket / STOMP

STOMP (Simple Text Oriented Messaging Protocol) is a frame-based protocol over WebSocket. It provides subscribe/send semantics. Spring's `@MessageMapping` routes STOMP messages to handler methods, and `SimpMessagingTemplate` pushes messages from the server to subscribed clients.

---

## 5. Architecture Diagrams

### Kafka Producer / Consumer Flow in Spring

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    svc["Spring Service\nKafkaTemplate.send(topic, k, v)"] --> broker@{ icon: "logos:kafka", form: "square", label: "Kafka Broker<br/>orders (3 partitions)", pos: "b", h: 44 }
    broker --> listener["@KafkaListener consumer group\npartition 0 -> T1\npartition 1 -> T2\npartition 2 -> T3"]
    broker -- "on processing failure" --> dlt["Dead Letter Topic\norders-dlt"]

    class svc req
    class listener train
    class dlt lossN
```

### Exactly-Once Kafka Flow

```mermaid
sequenceDiagram
    participant P as Producer
    participant B as Broker
    participant C as Consumer

    P->>B: BEGIN TX
    P->>B: send(msg) [uncommitted]
    P->>B: COMMIT TX [committed]
    C->>B: poll()
    B->>C: msg (committed, isolation.level=read_committed)
    Note over C: process
    C->>B: commit offset
```

### RabbitMQ DLX Flow

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pub["Publisher"] --> ex["Exchange"] --> q["Queue\nx-dead-letter-exchange=dlx"]
    q -- "NACK or TTL expired or queue full" --> dlx["DLX Exchange"]
    dlx --> dlq["Dead Letter Queue\nmanual inspection or retry consumer"]

    class pub req
    class ex,dlx mathOp
    class q frozen
    class dlq lossN
```

### Spring Cloud Stream Functional

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    topicIn@{ icon: "logos:kafka", form: "square", label: "Kafka Topic<br/>orders-in", pos: "b", h: 44 } --> fn["Function bean\nOrder to Receipt, the\nSpring Cloud Stream binder\nmaps bindings to topics"]
    fn --> topicOut@{ icon: "logos:kafka", form: "square", label: "Kafka Topic<br/>orders-out", pos: "b", h: 44 }

    class fn train
```

### @Async Thread Pool

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    caller(["Caller Thread"]) -- "@Async method call" --> pool["ThreadPoolTaskExecutor\ncorePoolSize 10 / maxPoolSize 50 / queueCapacity 100\n10 threads running, up to 100 queued"]
    pool -- "returns CompletableFuture immediately" --> caller

    class caller req
    class pool train
```

### WebSocket STOMP Architecture

```mermaid
sequenceDiagram
    participant Br as Browser
    participant Be as Spring Backend

    Br->>Be: WS Upgrade
    Be-->>Br: 101 Switching Protocols
    Br->>Be: STOMP CONNECT
    Br->>Be: SUBSCRIBE /topic/prices
    Note over Be: SimpleBroker or external STOMP broker (RabbitMQ STOMP plugin)
    Be-->>Br: MESSAGE /topic/prices (SimpMessagingTemplate.convertAndSend)
    Be-->>Br: MESSAGE /topic/prices
```

---

## 6. How It Works — Detailed Mechanics

### KafkaTemplate.send()

```java
@Configuration
public class KafkaProducerConfig {

    @Bean
    public ProducerFactory<String, OrderEvent> producerFactory() {
        Map<String, Object> config = new HashMap<>();
        config.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
        config.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        config.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, JacksonJsonSerializer.class);
        // Idempotent producer: dedupes broker-side retries. On since Kafka 3.0 --
        // this line documents intent, it does not change the default.
        config.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);
        // Do NOT put TRANSACTIONAL_ID_CONFIG here unless every send runs inside a
        // transaction: DefaultKafkaProducerFactory picks it up as the transactionIdPrefix,
        // and a plain kafkaTemplate.send() then throws
        //   IllegalStateException: No transaction is in process
        // See the Kafka Transactions section below for the transactional variant.
        return new DefaultKafkaProducerFactory<>(config);
    }

    @Bean
    public KafkaTemplate<String, OrderEvent> kafkaTemplate() {
        return new KafkaTemplate<>(producerFactory());
    }
}

@Service
public class OrderPublisher {

    private final KafkaTemplate<String, OrderEvent> kafkaTemplate;

    public void publishOrder(OrderEvent event) {
        // send() is non-blocking; returns CompletableFuture
        CompletableFuture<SendResult<String, OrderEvent>> future =
            kafkaTemplate.send("orders", event.getOrderId(), event);

        future.whenComplete((result, ex) -> {
            if (ex != null) {
                log.error("Failed to send order {}: {}", event.getOrderId(), ex.getMessage());
            } else {
                log.info("Sent order {} to partition {} offset {}",
                    event.getOrderId(),
                    result.getRecordMetadata().partition(),
                    result.getRecordMetadata().offset());
            }
        });
    }
}
```

### @KafkaListener — Configuration

```java
@Configuration
@EnableKafka
public class KafkaConsumerConfig {

    @Bean
    public ConsumerFactory<String, OrderEvent> consumerFactory() {
        Map<String, Object> config = new HashMap<>();
        config.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
        config.put(ConsumerConfig.GROUP_ID_CONFIG, "order-service");
        config.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
        config.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, JacksonJsonDeserializer.class);
        // Disable auto-commit for manual control
        config.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
        // Limit records per poll — critical for back-pressure
        config.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 10);
        // Must be > processing time per batch or rebalance triggers
        config.put(ConsumerConfig.MAX_POLL_INTERVAL_MS_CONFIG, 300_000); // 5 minutes
        return new DefaultKafkaConsumerFactory<>(config);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, OrderEvent> kafkaListenerContainerFactory() {
        ConcurrentKafkaListenerContainerFactory<String, OrderEvent> factory =
            new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(consumerFactory());
        // AckMode.MANUAL_IMMEDIATE: ack as soon as acknowledge() is called
        factory.getContainerProperties().setAckMode(ContainerProperties.AckMode.MANUAL_IMMEDIATE);
        return factory;
    }
}

@Component
public class OrderConsumer {

    // concurrency = 3 creates 3 KafkaMessageListenerContainer instances
    // each consuming from a subset of partitions assigned by group coordinator
    @KafkaListener(
        topics = "orders",
        groupId = "order-service",
        concurrency = "3"
    )
    public void onOrder(
            ConsumerRecord<String, OrderEvent> record,
            Acknowledgment ack) {
        try {
            log.info("Processing order {} from partition {} offset {}",
                record.value().getOrderId(), record.partition(), record.offset());
            processOrder(record.value());
            ack.acknowledge(); // commit offset only after successful processing
        } catch (Exception e) {
            // do NOT ack — message will be redelivered after rebalance or restart
            // or configure DefaultErrorHandler for retry
            log.error("Failed processing order", e);
            throw e;
        }
    }
}
```

### Share consumer: queue-style consumption (Spring Kafka 4.1, Kafka 4.2)

A share group lets more listener threads than partitions pull from one topic. Each fetched
record is locked to one member for `group.share.record.lock.duration.ms` (default 30 s) and
must be settled with ACCEPT, RELEASE, or REJECT:

```
  consumer group: 3 partitions, 6 threads          share group: 3 partitions, 6 threads
  P0 -> t1    P1 -> t2    P2 -> t3                  P0 --+                +--> t1 .. t6
  t4, t5, t6 idle (no partition to own)            P1 --+--> broker locks --+   each record
                                                   P2 --+    per record       held by one
                                                                              thread at a time
  ACCEPT  -> record done, never redelivered
  RELEASE -> record back to Available, delivery count +1
  REJECT  -> record archived, not redelivered
  lock expiry (30 s) -> same as RELEASE; count reaches 5 -> archived
```

```java
@Bean
public ShareConsumerFactory<String, OrderEvent> shareConsumerFactory() {
    Map<String, Object> config = new HashMap<>();
    config.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
    config.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
    config.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, JacksonJsonDeserializer.class);
    return new DefaultShareConsumerFactory<>(config);
}

@Bean
public ShareKafkaListenerContainerFactory<String, OrderEvent> shareKafkaListenerContainerFactory(
        ShareConsumerFactory<String, OrderEvent> shareConsumerFactory) {
    ShareKafkaListenerContainerFactory<String, OrderEvent> factory =
        new ShareKafkaListenerContainerFactory<>(shareConsumerFactory);
    factory.getContainerProperties().setShareAckMode(ContainerProperties.ShareAckMode.MANUAL);
    return factory;
}

@KafkaListener(topics = "thumbnails", groupId = "thumbnail-workers",
               containerFactory = "shareKafkaListenerContainerFactory", concurrency = "12")
public void render(ConsumerRecord<String, OrderEvent> record, ShareAcknowledgment ack) {
    try {
        renderThumbnail(record.value());
        ack.acknowledge();                 // ACCEPT
    } catch (TransientStorageException e) {
        ack.release();                     // RELEASE: redeliver, delivery count +1
    } catch (InvalidImageException e) {
        ack.reject();                      // REJECT: archive, never redeliver
    }
}
```

`ShareAckMode` has three values. `EXPLICIT` (default) lets the container send ACCEPT on
success and ask the recoverer (default REJECT) on an exception. `MANUAL` requires exactly one
terminal call per record and blocks the next poll until every record of the previous poll is
settled. `IMPLICIT` lets the broker accept every acquired record whatever the listener does, so it
fits only work where a failed record may be dropped. Call `ack.renew()` (KIP-1222, Kafka 4.2) to extend the lock for slow work;
a terminal call is still required after it. Share listeners have no batch mode, no `@SendTo`
reply, no `CommonErrorHandler`, no seek, and no Spring DLT integration: the broker's delivery
count limit replaces the retry topic chain. To convert payloads, call `setRecordMessageConverter` on
the share container factory (Spring Kafka 4.2). [Spring Kafka](spring_kafka.md) covers automatic
lock renewal and custom recoverers.

### Error Handling — DefaultErrorHandler with BackOff

```java
@Bean
public ConcurrentKafkaListenerContainerFactory<String, OrderEvent> kafkaListenerContainerFactory(
        KafkaTemplate<String, OrderEvent> kafkaTemplate) {

    // Retry up to 3 times with exponential backoff before sending to DLT
    var backOff = new ExponentialBackOffWithMaxRetries(3); // 1s, 2s, 4s
    backOff.setInitialInterval(1_000L);
    backOff.setMultiplier(2.0);

    DefaultErrorHandler errorHandler = new DefaultErrorHandler(
        new DeadLetterPublishingRecoverer(kafkaTemplate), backOff);

    // Do not retry on deserialization errors — they will never succeed
    errorHandler.addNotRetryableExceptions(DeserializationException.class);

    ConcurrentKafkaListenerContainerFactory<String, OrderEvent> factory =
        new ConcurrentKafkaListenerContainerFactory<>();
    factory.setConsumerFactory(consumerFactory());
    factory.setCommonErrorHandler(errorHandler);
    return factory;
}
```

### @RetryableTopic — Declarative Retry with Dead-Letter Topic

```java
@Component
public class OrderConsumer {

    // Creates retry topics: orders-retry-0, orders-retry-1, orders-retry-2
    // and dead letter topic: orders-dlt
    // Each retry topic has an increasing delay (backoff)
    @RetryableTopic(
        attempts = "4",
        backOff = @BackOff(delay = 1000, multiplier = 2.0),
        dltStrategy = DltStrategy.FAIL_ON_ERROR,
        topicSuffixingStrategy = TopicSuffixingStrategy.SUFFIX_WITH_INDEX_VALUE
    )
    @KafkaListener(topics = "orders")
    public void onOrder(OrderEvent event) {
        processOrder(event); // throws exception to trigger retry
    }

    @DltHandler
    public void onDlt(OrderEvent event, @Header(KafkaHeaders.RECEIVED_TOPIC) String topic) {
        log.error("Message arrived in DLT from topic {}: {}", topic, event);
        // alert, manual intervention, or store for replay
    }
}
```

### Kafka Transactions — Exactly-Once

```java
@Configuration
public class KafkaTransactionConfig {

    // The prefix is what makes the factory transactional. Spring appends a suffix per
    // producer so concurrent producers do not fence each other off the same id.
    @Bean
    public ProducerFactory<String, OrderEvent> txProducerFactory(Map<String, Object> config) {
        DefaultKafkaProducerFactory<String, OrderEvent> pf =
            new DefaultKafkaProducerFactory<>(config);
        pf.setTransactionIdPrefix("tx-orders-");
        return pf;
    }

    @Bean
    public KafkaTransactionManager<String, OrderEvent> kafkaTransactionManager(
            ProducerFactory<String, OrderEvent> pf) {
        return new KafkaTransactionManager<>(pf);
    }
}

@Service
@Transactional("kafkaTransactionManager")
public class TransactionalOrderPublisher {

    private final KafkaTemplate<String, OrderEvent> kafkaTemplate;

    public void publishInTransaction(List<OrderEvent> events) {
        // All sends in the same transaction — either all committed or all aborted
        events.forEach(e -> kafkaTemplate.send("orders", e.getOrderId(), e));
    }
}
```

Consumer must set `isolation.level=read_committed` to see only committed messages.

### RabbitMQ — RabbitTemplate and @RabbitListener

```java
@Configuration
public class RabbitConfig {

    // Dead Letter Exchange
    @Bean
    public DirectExchange dlx() {
        return new DirectExchange("orders.dlx");
    }

    @Bean
    public Queue dlq() {
        return QueueBuilder.durable("orders.dlq").build();
    }

    @Bean
    public Binding dlqBinding() {
        return BindingBuilder.bind(dlq()).to(dlx()).with("orders.routing.key");
    }

    @Bean
    public Queue ordersQueue() {
        return QueueBuilder.durable("orders")
            .withArgument("x-dead-letter-exchange", "orders.dlx")
            .withArgument("x-dead-letter-routing-key", "orders.routing.key")
            .withArgument("x-message-ttl", 60_000)       // 60s TTL
            .withArgument("x-max-priority", 10)          // priority queue, 0-10
            .build();
    }

    @Bean
    public SimpleRabbitListenerContainerFactory rabbitListenerContainerFactory(
            ConnectionFactory connectionFactory) {
        SimpleRabbitListenerContainerFactory factory = new SimpleRabbitListenerContainerFactory();
        factory.setConnectionFactory(connectionFactory);
        factory.setAcknowledgeMode(AcknowledgeMode.MANUAL);
        factory.setPrefetchCount(10); // backpressure: max 10 unacked messages per consumer
        return factory;
    }
}

@Component
public class OrderRabbitConsumer {

    @RabbitListener(queues = "orders")
    public void onOrder(
            @Payload OrderEvent event,
            Channel channel,
            @Header(AmqpHeaders.DELIVERY_TAG) long deliveryTag) throws IOException {
        try {
            processOrder(event);
            channel.basicAck(deliveryTag, false); // false = single message ack
        } catch (BusinessException e) {
            // requeue=false sends to DLX
            channel.basicNack(deliveryTag, false, false);
        } catch (TransientException e) {
            // requeue=true — try again
            channel.basicNack(deliveryTag, false, true);
        }
    }
}
```

### Spring Cloud Stream — Functional Style

```java
// application.yml binding:
// spring.cloud.stream.bindings.processOrder-in-0.destination=orders
// spring.cloud.stream.bindings.processOrder-out-0.destination=receipts

@Configuration
public class OrderStreamConfig {

    // Input: orders topic, Output: receipts topic
    @Bean
    public Function<OrderEvent, Receipt> processOrder() {
        return orderEvent -> {
            Receipt receipt = new Receipt();
            receipt.setOrderId(orderEvent.getOrderId());
            receipt.setTimestamp(Instant.now());
            return receipt;
        };
    }

    // Supplier polls and publishes every second (default)
    @Bean
    public Supplier<OrderEvent> orderSource(OrderRepository repo) {
        return () -> repo.findNextPendingOrder();
    }

    // Consumer with no output
    @Bean
    public Consumer<Receipt> receiptLogger() {
        return receipt -> log.info("Receipt: {}", receipt.getOrderId());
    }
}
```

### @Async — ThreadPoolTaskExecutor Configuration

```java
@Configuration
@EnableAsync
public class AsyncConfig implements AsyncConfigurer {

    @Bean(name = "taskExecutor")
    public ThreadPoolTaskExecutor taskExecutor() {
        ThreadPoolTaskExecutor exec = new ThreadPoolTaskExecutor();
        exec.setCorePoolSize(10);
        exec.setMaxPoolSize(50);
        exec.setQueueCapacity(100);
        exec.setThreadNamePrefix("async-");
        exec.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        exec.initialize();
        return exec;
    }

    @Override
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (throwable, method, params) ->
            log.error("Async exception in method {}: {}", method.getName(), throwable.getMessage());
    }
}

@Service
public class NotificationService {

    @Async("taskExecutor")
    public CompletableFuture<Void> sendEmail(String to, String body) {
        emailClient.send(to, body); // executes in taskExecutor thread
        return CompletableFuture.completedFuture(null);
    }
}
```

**@Async on virtual threads.** Setting `spring.threads.virtual.enabled=true` changes what the
auto-configured `applicationTaskExecutor` bean *is*: Spring Boot supplies a
`SimpleAsyncTaskExecutor` that starts a fresh virtual thread per task instead of a
`ThreadPoolTaskExecutor`. For blocking work — an SMTP call, a slow HTTP client — this removes
the pool as a bottleneck entirely, since a parked virtual thread costs no OS thread. Two
consequences to plan for. First, an executor that starts a thread per task has **no queue and no
implicit backpressure**: if the downstream is slow, tasks pile up as live virtual threads and
memory, not as a bounded queue. Cap it with `spring.task.execution.simple.concurrency-limit`,
which the builder applies as a throttle. Second, `@Async("taskExecutor")` naming an explicit
bean opts out of all of this and keeps using the platform pool you declared, so the switch is
only automatic for `@Async` with no qualifier.

### WebSocket — STOMP

```java
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws")
            .setAllowedOriginPatterns("*")
            .withSockJS(); // SockJS fallback for browsers without WebSocket
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic", "/queue"); // in-memory broker
        registry.setApplicationDestinationPrefixes("/app");
        // For production: use RabbitMQ as external STOMP broker
        // registry.enableStompBrokerRelay("/topic", "/queue")
        //     .setRelayHost("localhost").setRelayPort(61613);
    }
}

@Controller
public class PriceController {

    private final SimpMessagingTemplate messagingTemplate;

    @MessageMapping("/price.subscribe")
    public void subscribe(@Payload String symbol, Principal principal) {
        // client subscribes; server will push prices
    }

    // Called by a scheduler or event listener
    public void broadcastPrice(PriceUpdate update) {
        messagingTemplate.convertAndSend("/topic/prices/" + update.getSymbol(), update);
    }

    // Send to a specific user's private queue
    public void sendToUser(String username, PortfolioUpdate update) {
        messagingTemplate.convertAndSendToUser(username, "/queue/portfolio", update);
    }
}
```

The simple broker above keeps subscriptions in one JVM, so a message sent on one instance never reaches a client connected to another. [Spring WebSocket and STOMP](../spring_websocket_stomp/spring_websocket_stomp.md) covers the handshake, the external broker relay that fixes this, and scaling with sticky sessions.

### Outbox Pattern — Atomic Write and Publish

```java
@Service
@Transactional
public class OrderService {

    private final OrderRepository orderRepo;
    private final OutboxRepository outboxRepo;

    public void placeOrder(Order order) {
        orderRepo.save(order); // write business data

        OutboxEvent event = OutboxEvent.builder()
            .aggregateId(order.getId())
            .aggregateType("Order")
            .eventType("OrderPlaced")
            .payload(serialize(order))
            .status(OutboxStatus.PENDING)
            .createdAt(Instant.now())
            .build();

        outboxRepo.save(event); // write event in SAME transaction
        // Both succeed or both fail — no dual-write inconsistency
    }
}

// Separate poller (or Debezium CDC) publishes PENDING outbox events to Kafka
@Scheduled(fixedDelay = 500)
@Transactional
public void publishOutboxEvents() {
    for (OutboxEvent event : outboxRepo.findTop100ByStatusOrderByCreatedAtAsc(OutboxStatus.PENDING)) {
        try {
            // send() only returns a future: wait for the broker before the row is marked
            kafkaTemplate.send("orders", event.getAggregateId(), event.getPayload())
                .get(5, TimeUnit.SECONDS);
        } catch (Exception ex) {
            log.error("Outbox event {} not sent, the next run tries again", event.getId(), ex);
            break;  // a later event of the same order must not go out first
        }
        event.setStatus(OutboxStatus.PUBLISHED);  // managed entity, saved at commit
    }
}
```

If the poller stops after a send and before its commit, it sends the event again. So delivery is at-least-once, and consumers must drop duplicates by the event id. Run one poller at a time, for example with ShedLock.

---

## 7. Real-World Examples

**E-commerce order processing**: Order service writes to database and publishes `OrderPlaced` event via Outbox pattern to Kafka topic `orders`. Inventory service, fulfillment service, and notification service each consume from `orders` in their own consumer groups. Each group processes independently, scaling consumer instances to match partition count. Failure in one consumer does not affect others.

**Financial transaction audit**: Kafka's log-based retention means every transaction event is permanently available for replay. Audit service can restart from offset 0 and reconstruct the full event history. No message is deleted on consumption — this is the fundamental difference from queue-based systems.

**Real-time price feeds**: Trading platform pushes price updates over STOMP/WebSocket to subscribed clients. SimpMessagingTemplate broadcasts to `/topic/prices/{symbol}`. Server does not poll clients — it pushes when new data is available. SockJS ensures the connection degrades gracefully to long-polling when WebSocket is unavailable.

**Email notification queue**: RabbitMQ with priority queues ensures transactional emails (password reset, order confirmation) — published with priority 8 — are processed before marketing emails — published with priority 1. A single consumer processes the priority queue and routes to the appropriate email provider.

**Microservice saga orchestration**: Each step in a distributed saga publishes a command event to a dedicated Kafka topic. Each participant consumes commands, executes local work, and publishes a reply event. The orchestrator consumes reply events and decides next steps. Failures trigger compensating transactions via dedicated compensation topics.

---

## 8. Tradeoffs

### Kafka vs RabbitMQ

| Concern | Kafka | RabbitMQ |
|---------|-------|----------|
| Message replay | Yes — seek any offset | Streams only — classic and quorum queues delete on ack |
| Routing flexibility | Low (topic + partition key) | High (exchange types, headers) |
| Ordering guarantee | Within partition | Within single-consumer queue |
| Message size | Best for small (<1MB) | Small to medium messages |
| Consumer scaling | Up to partition count in a consumer group; beyond it with a share group (Kafka 4.2), at the cost of ordering | Many consumers on one queue |
| Operational complexity | Higher (KRaft quorum, partition rebalancing) | Lower |
| Latency | ~1-5ms end-to-end | Sub-millisecond possible |

### At-Least-Once vs Exactly-Once

| Dimension | At-Least-Once | Exactly-Once (Kafka TXN) |
|-----------|--------------|--------------------------|
| Complexity | Low | High |
| Performance | Higher throughput | ~20-30% overhead |
| Correctness | Requires idempotent consumer | Guaranteed by protocol |
| Failure scope | Single producer/consumer | Full transaction scope |
| Use case | Most business events | Financial, billing, inventory |

### @Async vs Messaging Broker

| Dimension | @Async | Message Broker |
|-----------|--------|---------------|
| Durability | None — JVM crash loses work | Durable (broker persists) |
| Scalability | Single JVM thread pool | Multiple consumer instances |
| Observability | Limited | Full message tracking |
| Complexity | Simple | Requires broker infrastructure |
| Use case | Non-critical async work | Critical, distributed, durable work |

---

## 9. When to Use / When NOT to Use

### Use Spring Kafka when:
- You need high-throughput event streaming (>100k events/s)
- Event replay / audit trail is required
- Multiple independent consumer groups need the same event
- You are building an event-sourcing or CQRS system

### Do NOT use Spring Kafka when:
- You need complex routing (use RabbitMQ exchanges)
- Your use case is RPC-style request-reply (use REST or gRPC)
- You only need fire-and-forget async within one JVM (use @Async)
- Your team cannot operate Kafka infrastructure (use managed service or RabbitMQ)

### Use Spring AMQP when:
- Complex routing with exchange types (fanout, topic, headers) is needed
- Message TTL and priority queues are required
- Your team is already familiar with AMQP semantics
- You need request-reply patterns (RabbitMQ reply-to)

### Use @Async when:
- Async execution is within the same JVM
- Durability is not required (notification sending, cache warming)
- You want simple non-blocking execution without a broker

### Use WebSocket when:
- Real-time bidirectional communication is needed
- Server needs to push data to clients without polling
- Sub-second latency updates are required (trading, collaborative editing, chat)

### Do NOT use WebSocket when:
- One-way data flow (server-sent events suffice)
- Long-running, durable job submission (use message queue)
- Mobile clients with unreliable connectivity (polling may be more robust)

---

## 10. Common Pitfalls

### Pitfall 1 — Kafka consumer rebalance due to slow processing (broken)

```java
// BROKEN: max.poll.records is 500 (default) but each record takes 100ms to process
// 500 * 100ms = 50 seconds per poll cycle
// max.poll.interval.ms default is 300,000ms (5 minutes) — might be OK
// But with DB calls under load, processing slows to 500ms per record:
// 500 * 500ms = 250 seconds > 300,000ms? No — 250 seconds = 250,000ms, still OK
// BUT if processing is 1000ms per record: 500 * 1000ms = 500 seconds > 5 minutes
// Broker considers consumer dead, triggers REBALANCE
// All in-flight records are redelivered to another consumer — DUPLICATES

@KafkaListener(topics = "orders")
public void onOrder(OrderEvent event) {
    // slow: calls external API with 1000ms average latency
    externalApiClient.enrich(event); // can take >1000ms under load
    orderRepo.save(event);
    // No ack control — auto-commit fires before processing completes
}
```

```java
// FIXED: reduce max.poll.records to a safe value
// total_processing_time = maxPollRecords * avg_processing_time_per_record
// maxPollRecords = max.poll.interval.ms / avg_processing_time_per_record
// 300_000ms / 1000ms = 300 — use 100 for safety margin

config.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 100);
config.put(ConsumerConfig.MAX_POLL_INTERVAL_MS_CONFIG, 300_000);

// Also: use manual ack so you do not lose the offset on crash
factory.getContainerProperties().setAckMode(ContainerProperties.AckMode.MANUAL_IMMEDIATE);

@KafkaListener(topics = "orders", concurrency = "3")
public void onOrder(ConsumerRecord<String, OrderEvent> record, Acknowledgment ack) {
    externalApiClient.enrich(record.value());
    orderRepo.save(record.value());
    ack.acknowledge(); // commit only after successful processing
}
```

**What this actually says.** "You have a fixed budget of five minutes to finish one batch. Divide that budget by how long one record takes, and that quotient is the largest batch you dare fetch."

The rebalance is not a Kafka bug — it is Kafka correctly concluding that a consumer which has not called `poll()` in `max.poll.interval.ms` is dead. Every knob in this pitfall exists to keep one poll cycle comfortably under that deadline.

| Symbol | What it is |
|--------|------------|
| `max.poll.interval.ms` | The deadline. Miss it and the broker evicts you from the group. Default `300_000` ms |
| `max.poll.records` | How many records one `poll()` hands you. Default `500` |
| `avg_processing_time_per_record` | Wall-clock time your listener spends on one record, including downstream I/O |
| `total_processing_time` | `max.poll.records x avg_processing_time_per_record` — must stay under the deadline |
| safety margin | The gap you leave for p99 slowness, GC pauses, and downstream latency spikes |

**Walk one example.** Push the three per-record latencies named in the broken block through the deadline:

```
  deadline = max.poll.interval.ms = 300,000 ms

  per-record   batch   total = batch x per-record        verdict
    100 ms      500      500 x   100 =    50,000 ms      safe   (17% of deadline)
    500 ms      500      500 x   500 =   250,000 ms      marginal (83% -- no headroom)
  1,000 ms      500      500 x 1,000 =   500,000 ms      DEAD   (167% -> rebalance)

  Solve for the batch instead of guessing it:
    max.poll.records = 300,000 ms / 1,000 ms = 300      <- the break-even batch
    chosen value     = 100                              <- one third of break-even
    actual cycle     = 100 x 1,000 = 100,000 ms         = 33% of the deadline
```

The 500-records-at-500ms row is the dangerous one: it passes arithmetic at 83% of the deadline and still pages you at 3am, because 83% leaves nothing for the one batch where the external API is slow. Sizing to 100 rather than the break-even 300 buys a 3x latency blowout before the group notices.

**Why the safety margin is not optional.** `avg_processing_time_per_record` is an average, and a batch's duration is driven by its *slow* records, not its typical ones. A batch of 300 records where a handful take 5 seconds each blows the deadline even though the mean is 1 second. Sizing at one third of break-even means the average has to triple before a rebalance fires — and a rebalance is expensive, since every in-flight record is redelivered to another consumer and reprocessed as a duplicate.

### Pitfall 2 — @Async on a self-invoked method (broken)

```java
// BROKEN: self-invocation bypasses the Spring proxy
// @Async is implemented via AOP proxy — calling this.sendEmail() from within
// the same bean does NOT go through the proxy, so @Async is ignored

@Service
public class NotificationService {

    public void notifyAll(List<String> recipients) {
        recipients.forEach(r -> sendEmail(r)); // calls this.sendEmail — proxy bypassed!
    }

    @Async
    public void sendEmail(String recipient) {
        emailClient.send(recipient, "Hello");
    }
}
```

```java
// FIXED: inject self-reference or extract @Async methods to a separate bean

@Service
public class NotificationService {

    @Autowired
    private NotificationService self; // Spring injects the proxied version of itself

    public void notifyAll(List<String> recipients) {
        recipients.forEach(r -> self.sendEmail(r)); // goes through proxy — @Async works
    }

    @Async("taskExecutor")
    public void sendEmail(String recipient) {
        emailClient.send(recipient, "Hello");
    }
}
// Preferred approach: extract to AsyncEmailSender bean and inject it here
```

[Spring Proxies](../spring_proxies/spring_proxies.md) explains why the self-call skips the proxy and compares every fix.

### Pitfall 3 — Missing @EnableAsync (broken)

```java
// BROKEN: @Async annotated but @EnableAsync not declared anywhere
// Spring does NOT process @Async annotations without @EnableAsync
// Method executes synchronously — no error, just no async behavior

@SpringBootApplication // does NOT include @EnableAsync
public class Application { ... }

@Service
public class ReportService {
    @Async
    public void generateReport() { /* executes SYNCHRONOUSLY */ }
}
```

```java
// FIXED: add @EnableAsync to a @Configuration class
@Configuration
@EnableAsync
public class AsyncConfig {
    @Bean
    public Executor taskExecutor() {
        ThreadPoolTaskExecutor exec = new ThreadPoolTaskExecutor();
        exec.setCorePoolSize(5);
        exec.setMaxPoolSize(20);
        exec.setQueueCapacity(50);
        exec.initialize();
        return exec;
    }
}
```

### Pitfall 4 — RabbitMQ infinite requeue loop (broken)

```java
// BROKEN: exception thrown, basicNack with requeue=true
// Message goes back to the front of the queue
// Consumer picks it up immediately, throws again
// Infinite loop at full CPU — broker and consumer thrash

@RabbitListener(queues = "orders")
public void onOrder(OrderEvent event, Channel channel,
                    @Header(AmqpHeaders.DELIVERY_TAG) long tag) throws IOException {
    try {
        processOrder(event);
        channel.basicAck(tag, false);
    } catch (Exception e) {
        channel.basicNack(tag, false, true); // requeue=true — INFINITE LOOP
    }
}
```

```java
// FIXED: requeue=false on non-transient errors; rely on DLX for dead-letter handling
// For transient errors: retry with backoff before the message goes back on the wire.
// org.springframework.resilience.annotation.Retryable (Spring Framework 7) counts
// retries, not calls: maxRetries = 2 means 3 calls in total. It does nothing unless
// a configuration class carries @EnableResilientMethods.

@RabbitListener(queues = "orders")
@Retryable(includes = TransientException.class, maxRetries = 2, delay = 1000, multiplier = 2)
public void onOrder(OrderEvent event, Channel channel,
                    @Header(AmqpHeaders.DELIVERY_TAG) long tag) throws IOException {
    try {
        processOrder(event);
        channel.basicAck(tag, false);
    } catch (BusinessException e) {
        channel.basicNack(tag, false, false); // requeue=false -> DLX
    }
    // TransientException: @Retryable retries twice with backoff (1s, 2s)
    // After the last retry the exception reaches the container; with
    // defaultRequeueRejected=false the message is rejected to the DLX
}
```

### Pitfall 5 — Dual-write inconsistency without Outbox pattern (broken)

```java
// BROKEN: save to DB, then send Kafka event
// If Kafka.send() succeeds but DB commit fails: event published but no order in DB
// If DB commit succeeds but Kafka.send() fails: order in DB but no event published
// These are the two faces of the dual-write problem

@Transactional
public void placeOrder(Order order) {
    orderRepo.save(order);
    kafkaTemplate.send("orders", order.getId(), new OrderPlaced(order)); // outside TX
    // commit happens here — but Kafka send is NOT part of DB transaction
}
```

```java
// FIXED: Outbox pattern — write event to DB table in same transaction
// A separate relay process reads PENDING events and publishes to Kafka
// Guarantees atomicity: both order and event-record succeed or both fail

@Transactional
public void placeOrder(Order order) {
    orderRepo.save(order);
    outboxRepo.save(OutboxEvent.of("Order", order.getId(), "OrderPlaced", serialize(order)));
    // Both in same DB transaction — atomic
}

// Transactional outbox relay: runs every 500ms, reads PENDING, publishes, waits for the broker, marks PUBLISHED
```

---

## 11. Technologies & Tools

| Technology | Purpose | Notes |
|-----------|---------|-------|
| spring-kafka | Kafka integration | KafkaTemplate, @KafkaListener, KafkaTransactionManager |
| spring-amqp | RabbitMQ integration | RabbitTemplate, @RabbitListener, DLX support |
| Spring Cloud Stream | Binder abstraction | Supports Kafka, RabbitMQ, Azure Service Bus, AWS Kinesis |
| Apache Kafka | Distributed log / event streaming | KRaft mode only — ZooKeeper support was removed in Kafka 4.0 |
| RabbitMQ | AMQP message broker | STOMP plugin for WebSocket relay |
| spring-websocket | WebSocket + STOMP support | SockJS fallback included |
| Debezium | CDC for Outbox pattern | Reads DB transaction log, publishes to Kafka |
| Micrometer | Metrics for Kafka consumers / RabbitMQ | Consumer lag, queue depth, publish rate |
| Testcontainers | Kafka/RabbitMQ in integration tests | KafkaContainer, RabbitMQContainer |

---

## 12. Interview Questions with Answers

**Q: What is the difference between at-least-once and exactly-once delivery in Kafka, and how does Spring Kafka achieve exactly-once?**
**Short:** Exactly-once combines an idempotent producer, transactional writes, and read_committed consumers to eliminate duplicates.

At-least-once means the broker may deliver a message more than once — a duplicate will occur if the producer retries or the consumer crashes after processing but before committing the offset. Exactly-once in Kafka is achieved by combining an idempotent producer (enable.idempotence=true, which assigns sequence numbers to deduplicate retries at the broker), a transactional producer (transactional.id configured, which wraps sends in atomic transactions), and consumers with isolation.level=read_committed (which skip uncommitted messages). Spring Kafka configures all three via KafkaTransactionManager and appropriate ProducerFactory settings. The overhead is roughly 20-30% lower throughput compared to at-least-once. Use exactly-once only for financial or inventory updates where duplicates cause real-world harm. The listener container owns the transaction: once `spring.kafka.producer.transaction-id-prefix` is set, Boot auto-configures a `KafkaTransactionManager` on the listener container factory, and the container begins a Kafka transaction before calling the `@KafkaListener`, sends the consumed offsets into it with `sendOffsetsToTransaction`, and commits the offsets and the downstream produce together. A method-level `@Transactional` alone does not add the consumer offsets to the transaction. If the listener throws, the transaction aborts, the produced messages are discarded, the offsets are not committed, and the consumer re-processes the same message. Config: `spring.kafka.producer.transaction-id-prefix=tx-` and `spring.kafka.consumer.isolation-level=read_committed`. Spring Kafka runs only the EOS v2 mode (KIP-447, `exactly_once_v2`), which needs brokers 2.5 or newer, a bar every Kafka 4.x cluster clears. EOS covers Kafka-to-Kafka only: a database write inside the listener is a separate transaction, so that side still needs an idempotent consumer.

**Q: A Kafka consumer in production is causing frequent rebalances. What are the likely causes and how do you fix them?**
**Short:** Rebalances are usually caused by processing exceeding max.poll.interval.ms, fixed by lowering max.poll.records.

The most common cause is the consumer taking longer than max.poll.interval.ms to process a batch. The broker interprets this as a dead consumer and triggers a rebalance, causing all in-progress messages to be redelivered — producing duplicates. The fix is to reduce max.poll.records so that total processing time per poll stays well below max.poll.interval.ms. A safe formula is: max.poll.records = max.poll.interval.ms / avg_processing_time_ms, with a 50% safety margin. Other causes include session.timeout.ms being too low for the network, GC pauses causing the poll loop to stall, or a consumer crashing. Monitoring consumer lag and rebalance events via Micrometer is essential for early detection.

**Q: What role does the Dead Letter Topic (DLT) play in Spring Kafka, and how does @RetryableTopic implement retry semantics?**
**Short:** @RetryableTopic chains delayed retry topics and routes to the Dead Letter Topic only once all retries are exhausted.

A Dead Letter Topic holds messages that could not be processed successfully after all retry attempts. @RetryableTopic creates a chain of retry topics (e.g., orders-retry-0, orders-retry-1) each with a configured delay. When processing fails, the framework publishes the message to the next retry topic rather than immediately retrying on the original topic. This prevents blocking the main partition while waiting for a backoff delay. After all retry attempts are exhausted, the message is published to the DLT. A @DltHandler method can alert operators or store the message for manual replay. The key advantage over synchronous retry is that the main consumer continues processing other messages during the backoff period.

**Q: Why does `@RetryableTopic` break per-key ordering, and when should you use the blocking `DefaultErrorHandler` instead?**
**Short:** A failed record moves to a retry topic while later records with the same key keep flowing, so use blocking retries when the order of events per key matters.

With `@RetryableTopic`, a failed record is published to `orders-retry-0` and the listener commits its offset and moves on. The next record for the same key, for example `OrderShipped` after a failed `OrderPaid`, is processed first, and the retried `OrderPaid` arrives seconds later, out of order. The blocking `DefaultErrorHandler` retries in place with its `BackOff`: the partition stops until the record succeeds or goes to the DLT, so per-key order holds, at the cost of every other key on that partition waiting. Choose by the data: blocking retries for state changes of one entity (account balance, order status), non-blocking retry topics for independent events (emails, thumbnails). Keep each blocking backoff interval short: a consumer thread that sleeps past `max.poll.interval.ms` (default 5 minutes) is removed from the group, and the partition rebalances.

**Q: What is the Outbox pattern and why is it needed with Kafka?**
**Short:** The Outbox pattern writes the event in the same DB transaction, then a separate relay publishes it to Kafka reliably.

The Outbox pattern solves the dual-write problem: when you need to write to a database and publish a Kafka event atomically. Without it, the two operations are independent — a crash between DB commit and Kafka send leaves the system in an inconsistent state. The Outbox pattern stores the event as a row in an outbox table within the same database transaction as the business write. A separate relay process (polling or Debezium CDC) reads pending outbox rows and publishes them to Kafka, waits until the broker confirms, then marks them as published. Because the business write and the outbox row are in the same transaction, they always succeed or fail together. Debezium CDC-based relay is preferred in production because it reads from the database write-ahead log rather than polling, providing near-real-time publishing.

**Q: What is the difference between concurrency in @KafkaListener and partition count?**
**Short:** In a consumer group each partition has one owner, so threads beyond the partition count idle; a Kafka 4.2 share group removes that cap but drops ordering.

The concurrency attribute on @KafkaListener creates multiple KafkaMessageListenerContainer instances, each running its own poll loop. However, Kafka's consumer group protocol assigns at most one consumer per partition. So if concurrency=3 but the topic has only 2 partitions, one container will be idle. To utilize all three containers, the topic must have at least 3 partitions. In practice, partition count should be set to the maximum number of consumers you anticipate across all instances of the service. Adding partitions after the fact is possible but requires a rebalance, and it changes the key-to-partition mapping for keyed records. When per-key ordering does not matter (independent jobs such as thumbnail rendering or email sends), a share group on Kafka 4.2 with Spring Kafka 4.1's `ShareKafkaListenerContainerFactory` lets 12 threads consume a 3-partition topic, because the broker locks individual records instead of assigning whole partitions.

**Q: On a Spring Kafka share consumer, what do `release()` and `reject()` do, and what stops a poison record from looping forever?**
**Short:** release() returns the record for redelivery and reject() archives it; the broker archives any record after group.share.delivery.count.limit (default 5) deliveries.

`ShareAcknowledgment.acknowledge()` sends ACCEPT, so the record is done. `release()` sends RELEASE: the record goes back to Available and another member (or the same one) receives it again, with the broker's delivery count incremented. `reject()` sends REJECT: the record is archived and never redelivered, which is the share-group equivalent of a dead letter but without a separate topic, so you must log or copy the payload yourself before rejecting. A record whose lock (`group.share.record.lock.duration.ms`, default 30 s) expires is treated like RELEASE. The guard against poison loops is broker-side: once a record has been delivered `group.share.delivery.count.limit` times (default 5) it is archived, even if the listener keeps calling `release()`. The listener can read the count with `ConsumerRecord.deliveryCount()`, for example to log the payload on the last delivery. The count is approximate, so do not base correctness on it. In `ShareAckMode.MANUAL` a forgotten acknowledgment blocks the next poll on that thread, which looks like a stalled consumer rather than an error.

**Q: What changes when a Spring Kafka consumer moves to the KIP-848 rebalance protocol (`group.protocol=consumer`)?**
**Short:** The broker computes assignments and moves partitions incrementally, so unaffected members keep consuming; client-side assignor and session settings stop applying.

Kafka 4.0 made the KIP-848 protocol GA and enabled it on brokers by default; clients opt in with `group.protocol=consumer`, which in Boot is `spring.kafka.consumer.properties.group.protocol=consumer`. Under the classic protocol every rebalance is a group-wide barrier: all members revoke (eager) or at least pause in a JoinGroup/SyncGroup round, and a client-side leader computes the assignment. Under KIP-848 the group coordinator computes the target assignment (`group.consumer.assignors`, `uniform` or `range`), and each member reconciles toward it through heartbeats, so only the partitions that move are paused. Consequences for Spring config: `partition.assignment.strategy`, `session.timeout.ms`, and `heartbeat.interval.ms` on the client no longer apply (the broker's `group.consumer.session.timeout.ms` and `group.consumer.heartbeat.interval.ms` do), while `max.poll.interval.ms` still evicts a stalled listener. A rolling deploy of 20 instances goes from 20 stop-the-world rebalances to 20 small reassignments.

**Q: How does RabbitMQ's Dead Letter Exchange (DLX) work, and what triggers a message to be dead-lettered?**
**Short:** A message is dead-lettered on a NACK without requeue, on TTL expiry, or when an overflowing queue rejects it.

A DLX is a regular exchange designated to receive messages that are rejected by a queue. A message is sent to the DLX when it is NACK'd with requeue=false, when it expires (message TTL or queue-level x-message-ttl), or when the queue is full and x-overflow=reject-publish-dlx is set. The dead-lettered message is published to the DLX with the original routing key (or an x-dead-letter-routing-key if configured on the source queue) and routed to the Dead Letter Queue (DLQ). From the DLQ, operators can inspect, replay, or discard messages. Without a DLX, NACK'd messages with requeue=false are simply discarded.

**Q: What is the difference between @RabbitListener with AcknowledgeMode.AUTO vs MANUAL?**
**Short:** AUTO acks automatically on success or failure, while MANUAL lets the listener choose ack or nack per exception type.

In AUTO mode, Spring AMQP automatically acknowledges the message when the listener method returns without exception, and automatically NACK's (with requeue configured by the container) on exception. This is simpler but less flexible — you cannot conditionally NACK based on the exception type. In MANUAL mode, the consumer controls acknowledgement by injecting Channel and the delivery tag, then explicitly calling channel.basicAck() or channel.basicNack(). MANUAL mode is required when you need to differentiate transient failures (requeue=true) from permanent failures (requeue=false, route to DLX), or when you need to ack only after a side-effect (DB write) succeeds.

**Q: How does Spring Cloud Stream's functional programming model work?**
**Short:** Consumer, Supplier, and Function beans are wired to destinations by the binder, keeping business logic framework-free.

You expose standard Java functional beans and the binder wires them to destinations: Consumer<T> to consume, Supplier<T> to produce, Function<T,R> to do both. The binder discovers these beans and wires them to topics or queues based on the bean name and spring.cloud.stream.bindings configuration. The advantage is that the business logic is pure Java functions with no framework annotations — they are easily unit-testable without a Spring context. The binder handles serialization, error handling, and retry. The functional model also supports reactive types (Flux<T>, Mono<T>) for reactive stream processing.

**Q: What is the SockJS fallback in Spring WebSocket, and when is it needed?**
**Short:** SockJS falls back to HTTP long-polling or streaming when a proxy or firewall blocks the WebSocket upgrade.

SockJS is a JavaScript library and protocol that provides a WebSocket-like API with automatic fallback to HTTP long-polling or HTTP streaming when WebSocket is unavailable. This is needed in corporate environments with proxies or firewalls that block WebSocket upgrades. When SockJS is configured via registry.addEndpoint("/ws").withSockJS(), the Spring backend supports multiple transports on the same endpoint: native WebSocket, XHR-streaming, and XHR-polling. The client SockJS library negotiates the best available transport. In production, prefer an external STOMP broker relay (RabbitMQ with STOMP plugin) over the in-memory SimpleBroker for persistence and horizontal scalability.

**Q: What is the risk of prefetchCount in RabbitMQ being too high?**
**Short:** A high prefetchCount piles unacknowledged messages on one consumer, starving others if that consumer stalls.

A high prefetchCount causes the broker to send that many unacknowledged messages to each consumer before waiting for acks. If the consumer is slow or crashes, all of them are held in memory unprocessed, and other consumers cannot receive them. This reduces throughput by concentrating load on slow consumers. Spring AMQP's listener containers default to `DEFAULT_PREFETCH_COUNT = 250`, overridable with `spring.rabbitmq.listener.simple.prefetch`. For fair dispatch, set prefetch=1. For higher throughput with fast consumers, increase it — but monitor unacked message counts to find the optimal value.

**Q: How do you test a Kafka consumer in a Spring Boot integration test?**
**Short:** Testcontainers' KafkaContainer runs a real broker in Docker for production-representative integration tests.

Use Testcontainers with KafkaContainer to start a real Kafka broker in Docker. Annotate the test class with @Testcontainers and @SpringBootTest. Annotate the container field with @ServiceConnection so Boot points spring.kafka.bootstrap-servers at the container, or set the property yourself with @DynamicPropertySource. Publish messages using KafkaTemplate in the test and verify consumer behavior via assertions on the database or a CountDownLatch that the listener decrements. For unit tests of listener logic, test the handler method directly without Spring context overhead. The EmbeddedKafkaBroker (@EmbeddedKafka) is an alternative that avoids Docker but is less production-representative. [Spring Testing](../spring_testing/spring_testing.md) covers `@ServiceConnection` and the Testcontainers setup.

**Q: What is Spring AMQP's dead letter exchange (DLX) pattern and how do you implement retry with backoff?**
**Short:** A RetryInterceptor with exponential backoff retries locally before the recoverer publishes the exhausted message to the DLQ.

A dead letter exchange receives messages that are rejected (NACK + requeue=false), expired (TTL), or overflow a queue limit. Configure a per-queue DLX: when a `@RabbitListener` throws and exhausts retries, Spring AMQP sends the message to the DLX with the original exchange/routing key as dead-letter headers. Retry with backoff: in Boot 4 set `spring.rabbitmq.listener.simple.retry.enabled=true` with `initial-interval`, `multiplier`, `max-interval`, and `max-retries`, and adjust further with a `RabbitListenerRetrySettingsCustomizer` bean. By hand, put `RetryInterceptorBuilder.stateless().maxRetries(3).backOffOptions(1000, 2.0, 10000)` (or `stateful()` for commit semantics) on the listener container; Spring AMQP 4 builds it on Spring Framework's core retry, not Spring Retry. After the last retry, the interceptor calls the recoverer: `RejectAndDontRequeueRecoverer` rejects the message to the DLX, and `RepublishMessageRecoverer` republishes it with the stack trace in headers. Production pattern:

```yaml
# Queue definition: original queue with 3-retry DLX
queue: orders.processing
arguments:
  x-dead-letter-exchange: orders.dlx
  x-dead-letter-routing-key: orders.failed
```

The DLQ is consumed by a separate listener for manual review or republish after the downstream issue is resolved. Always set `defaultRequeueRejected=false` on the listener container when using DLX — otherwise rejected messages re-enter the queue indefinitely.

---

## 13. Best Practices

**Kafka topic naming**: Use dot-separated names: `<domain>.<entity>.<event>` — e.g., `payments.orders.placed`. Retry topics follow the pattern `<topic>-retry-<index>` and dead letter topic `<topic>-dlt`.

**Partition count**: Set partition count at creation time based on the maximum consumer concurrency you plan to run. Adding partitions later is disruptive. A common starting point is 6–12 partitions for moderate-throughput topics.

**Message schema**: Use Avro with Confluent Schema Registry or JSON with JSON Schema to enforce compatibility. Never serialize Java objects directly with Java serialization — it ties producer and consumer to the same JVM version and class structure.

**Consumer group IDs**: Each independent consumer group must have a unique group ID. Sharing a group ID between services means they compete for the same partitions — usually unintended.

**Manual acknowledgement over auto-commit for critical consumers**: Auto-commit can commit offsets before processing completes (if the commit timer fires) or after processing but before committing (if the JVM crashes). Manual ack gives precise control.

**Set max.poll.records conservatively**: Start at 10–50 records, measure processing time, then increase. A rebalance under load is far more disruptive than slightly lower throughput.

**Use @RetryableTopic instead of in-handler retry loops**: In-handler retry holds the partition while retrying, blocking other messages. @RetryableTopic publishes to a retry topic, freeing the partition immediately.

**Outbox pattern for microservices**: Never write to DB and Kafka in separate operations without a transactional guarantee. Use the Outbox pattern with a relay or Debezium CDC.

**RabbitMQ DLX on every queue**: Configure a DLX on every queue at creation time. A queue without a DLX silently discards rejected messages. DLX ensures every failed message is observable.

**@Async thread pool sizing**: Name the pool, set a bounded queue size, and configure a rejected execution handler. A bare `SimpleAsyncTaskExecutor` starts a new thread per invocation — that is not a pool, and on platform threads it will exhaust the machine under load. On virtual threads (`spring.threads.virtual.enabled=true`) the thread cost disappears but the missing backpressure does not, so still bound it with `spring.task.execution.simple.concurrency-limit`.

**WebSocket: use external broker in production**: The in-memory SimpleBroker does not survive application restart and cannot be shared across multiple application instances. Use RabbitMQ with the STOMP plugin or ActiveMQ as the external broker relay.

---

## 14. Case Study

### Scenario: Event-Driven Order Processing at 10k Events/sec with Exactly-Once Effects

**Context.** An e-commerce platform consumes order events from Kafka at **10,000 events/sec** across a 24-partition topic. Each event must update the order ledger exactly once — a duplicate charge or a lost order is unacceptable. The consumer writes the ledger row and the event ID in one database transaction. The container commits the offset afterwards, in a separate step, so a crash between the two redelivers the event and the event ID stops the second write. Failures retry 3 times, then route to a dead-letter topic. A fire-and-forget notification is dispatched with `@Async`.

### Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    topic(["orders topic\n24 partitions, 10k events/sec"]) --> factory["Listener container factory\nconcurrency=24, 1 per partition\nAckMode=RECORD"]
    factory -- "@KafkaListener" --> process["@Transactional process()\nledger row + event ID, one DB commit\nthen the container commits the offset"]
    process -- success --> notify["@Async notify\nemail, SMS"]
    process -- "failure<br/>(3 retries)" --> handler["Error handler\nDefaultErrorHandler"]
    handler --> dlt["Dead-letter topic\norders-dlt"]

    class topic frozen
    class factory,process train
    class notify req
    class handler mathOp
    class dlt lossN
```

After the last retry, `DefaultErrorHandler` calls a `DeadLetterPublishingRecoverer`, which sends the record to `orders-dlt`.

### Listener and Container Configuration

```java
@Configuration
public class KafkaConsumerConfig {

    @Bean
    ConcurrentKafkaListenerContainerFactory<String, OrderEvent> factory(
            ConsumerFactory<String, OrderEvent> cf, KafkaTemplate<String, Object> template) {
        var factory = new ConcurrentKafkaListenerContainerFactory<String, OrderEvent>();
        factory.setConsumerFactory(cf);
        factory.setConcurrency(24);                                  // one consumer per partition
        factory.getContainerProperties().setAckMode(ContainerProperties.AckMode.RECORD);

        // 3 retries with backoff 1s,2s,4s; then publish to <topic>-dlt
        var recoverer = new DeadLetterPublishingRecoverer(template);
        var backOff = new ExponentialBackOffWithMaxRetries(3);
        backOff.setInitialInterval(1_000L);
        backOff.setMultiplier(2.0);
        var errorHandler = new DefaultErrorHandler(recoverer, backOff);
        errorHandler.setRetryListeners((rec, ex, attempt) ->
            log.warn("retry {} for offset {}", attempt, rec.offset()));
        factory.setCommonErrorHandler(errorHandler);
        return factory;
    }
}
```

```java
@Component
public class OrderListener {

    @KafkaListener(topics = "orders", containerFactory = "factory")
    @Transactional                                          // covers the DB only, not the offset
    public void onOrder(OrderEvent event) {
        if (ledger.existsByEventId(event.id())) {           // duplicate delivery
            return;
        }
        ledger.apply(event);                                // row + event ID, unique constraint
        notifier.sendConfirmation(event);                   // fire-and-forget @Async
    }
}
```

**What is atomic here.** The ledger row and the event ID commit together, because they share one database transaction. The offset is not part of it. The container commits the offset after the method returns and the database has committed. A crash between the two commits redelivers the event, and the event ID turns the second delivery into a no-op.

Do not call `ack.acknowledge()` inside a `@Transactional` method. A lab run on Spring Kafka 4.2.1 forced the database commit to fail after the call. With `AckMode.MANUAL` and `MANUAL_IMMEDIATE`, Kafka already held the new offset while the ledger was empty, so a crash at that point loses the event. With `RECORD` and `BATCH`, the offset stayed uncommitted. [Spring Kafka](spring_kafka.md) covers the variant with a Kafka transaction, which also commits the database separately.

```java
@Service
public class Notifier {
    @Async("notifyExecutor")                                // does not block the consumer thread
    public void sendConfirmation(OrderEvent event) {
        emailClient.send(event.customerEmail(), template(event));
    }
}
```

### Metrics

- Throughput: **10,200 events/sec** sustained, p99 process latency **45ms**.
- Duplicate writes: **0** (event ID under a unique constraint).
- DLT volume: **<0.01%** of traffic, all alerted and replayable.
- Notification thread pool: 8 core / 32 max, queue 500; rejection rate **0** after sizing.

**Read it like this.** "Throughput and latency together tell you how many events are in flight at any instant — and that number, not the throughput figure, is what your thread pool and partition count have to cover."

This is Little's Law (`L = λ x W`) applied to a consumer group. Reporting 10,200 events/sec without the latency figure hides the concurrency the system actually needs.

| Symbol | What it is |
|--------|------------|
| `λ` (lambda) | Arrival/completion rate — here **10,200 events/sec** sustained |
| `W` | Time one event spends being processed — here **45 ms** p99 |
| `L` | Events in flight simultaneously. `λ x W` |
| `concurrency = 24` | Listener threads in the group, one per partition of the 24-partition topic |

**Walk one example.** Turn the two reported numbers into a concurrency requirement:

```
  L = lambda x W = 10,200 events/sec x 0.045 sec = 459 events in flight

  Split across the 24 listener threads (one per partition):
    10,200 / 24 = 425 events/sec per thread
       459 / 24 =  19.1 events in flight per thread

  Sanity check the other way -- 19.1 in flight per thread at 45 ms each is
    19.1 / 0.045 = 425 events/sec per thread, and 425 x 24 = 10,200.  Consistent.

  Partition floor: concurrency cannot exceed partition count, so
    concurrency = 24  ->  the topic must have at least 24 partitions.
    Raise concurrency to 32 on this topic and 8 threads sit permanently idle.
```

459 concurrent in-flight events is the number that sizes everything downstream — connection pools, the 8/32 notification pool, and the DB. It is also why the notification send was pushed to `@Async`: had it stayed inline at, say, 200 ms per email, `W` would jump from 45 ms to 245 ms and `L` from 459 to 2,499, a five-fold rise in required concurrency for the same 10,200 events/sec.

**Why the partition count is a hard ceiling.** Kafka assigns each partition to exactly one consumer in a group, so any thread beyond the partition count is permanently idle — it will never receive an assignment. Raising `concurrency` past the partition count buys nothing; the throughput ceiling is set at topic-creation time, which is why the Best Practices section says to choose the partition count up front rather than adding partitions later.

### Pitfalls

**Pitfall 1 — Auto-commit before processing completes (at-most-once on crash).**
```java
// BROKEN: offset is committed on a timer BEFORE the DB write; a crash mid-process loses the event
spring.kafka.consumer.enable-auto-commit: true   // commits every 5s regardless of success
```
```java
// FIXED: the container commits after the listener returns, so the DB transaction commits first
spring.kafka.consumer.enable-auto-commit: false
spring.kafka.listener.ack-mode: record           // at-least-once, the event ID removes duplicates
```

**Pitfall 2: the default error handler drops a record that keeps failing.**
```java
// BROKEN: no error handler configured. The default tries the record 10 times with no delay,
// logs the failure and moves on. The order never reaches the ledger or a DLT.
@KafkaListener(topics = "orders")
public void onOrder(OrderEvent e) { ledger.apply(e); }   // throws -> retried, logged, skipped
```
```java
// FIXED: one delivery plus 3 retries, 1 s apart, then the record goes to the DLT
factory.setCommonErrorHandler(
    new DefaultErrorHandler(new DeadLetterPublishingRecoverer(template),
                            new FixedBackOff(1000L, 3)));
```

**Pitfall 3 — `@Async` unbounded queue and lost MDC context.**
```java
// BROKEN: Boot's default @Async pool (ThreadPoolTaskExecutor, 8 threads) has an unbounded queue,
// so a burst piles up in memory, and it does not propagate the caller's MDC (traceId)
@Async
public void sendConfirmation(OrderEvent e) { /* logs have no traceId; backlog grows under load */ }
```
```java
// FIXED: bounded pool + ContextPropagatingTaskDecorator. The worker restores the caller's
// observation, so Micrometer Tracing puts traceId back into MDC.
@Bean("notifyExecutor")
ThreadPoolTaskExecutor notifyExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setCorePoolSize(8); ex.setMaxPoolSize(32); ex.setQueueCapacity(500);
    ex.setTaskDecorator(new ContextPropagatingTaskDecorator());
    ex.initialize();
    return ex;
}
// For the auto-configured @Async executor, set spring.task.execution.propagate-context=true (Boot 4.1).
```

### Interview Q&A

**Why is an offset commit after the DB commit "at-least-once" rather than true "exactly-once"?** The DB write commits, then the container commits the offset; a crash between those two steps re-delivers the event on restart. True end-to-end exactly-once requires the consume and produce to share a Kafka transaction (read-process-write). The practical pattern here is at-least-once delivery plus an idempotency key, which yields exactly-once *effects*.

**What does `concurrency=24` on the container factory do?** It creates 24 consumer threads in one consumer group. Kafka assigns at most one consumer per partition, so with a 24-partition topic each thread owns one partition, maximizing parallelism without violating per-partition ordering.

**What happens to ordering when an event fails and goes to the DLT?** Within a partition, retries block subsequent messages until the failed one is retried or routed to the DLT. Once it lands on the DLT the partition proceeds, so cross-message ordering is preserved for successes but the failed message is processed out of band.

**Why must `@Async` work be fire-and-forget here?** Sending email/SMS is slow and externally rate-limited. Doing it inline would hold the consumer thread, reduce throughput, and couple consumption to a flaky third party. Offloading to a bounded async pool keeps the consumer hot; the notification is best-effort and separately retryable.

**Why does `@Async` lose the trace context, and how do you fix it?** `@Async` runs the method on a different thread, and `MDC` is thread-local, so the worker thread starts with an empty MDC and logs lose the `traceId`. Context propagation is opt-in. For Boot's auto-configured `@Async` executor, set `spring.task.execution.propagate-context=true` (Boot 4.1); for an executor you build yourself, set a `ContextPropagatingTaskDecorator`, which captures the caller's observation with the Micrometer Context Propagation library and restores it on the worker, so Micrometer Tracing writes the `traceId` back into MDC.

**How do you size the consumer's `max.poll.records` and `max.poll.interval.ms`?** Set `max.poll.records` so that batch processing time stays well under `max.poll.interval.ms`; otherwise the broker considers the consumer dead and triggers a rebalance storm. At ~45ms/event, a poll of 50 records (~2.3s) is safely under the default 5-minute interval.

---

## Related / See Also

- [Spring Batch](../spring_batch/spring_batch.md) — event-driven batch triggers
- [Spring Events & Scheduling](../spring_events_and_scheduling/spring_events_and_scheduling.md): @TransactionalEventListener and `@Async` executors
- [Spring WebSocket and STOMP](../spring_websocket_stomp/spring_websocket_stomp.md): handshake, broker relay, and scaling WebSocket fan-out
- [Spring Proxies](../spring_proxies/spring_proxies.md): why a self-invoked `@Async` method runs synchronously
- [Spring Testing](../spring_testing/spring_testing.md): Testcontainers Kafka and RabbitMQ tests
- [Case Study: Event-Driven Microservice](../case_studies/design_event_driven_microservice.md) — Kafka integration
- [Kafka Deep Dive](../../backend/kafka_deep_dive/kafka_deep_dive.md) — Kafka internals, EOS, Schema Registry
- [Message Queues (HLD)](../../hld/message_queues/message_queues.md) — broker architecture at the system-design level
- [Event-Driven Fundamentals](../../backend/event_driven_fundamentals/event_driven_fundamentals.md) — choreography vs orchestration
