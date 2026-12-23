# OpenTelemetry Observability for Spring Services

> **You cannot fix what you cannot see.**  
> A Spring service in production emits three observability signals — metrics, traces, and logs.
> OpenTelemetry provides the vendor-neutral protocol (OTLP) and semantic conventions that
> unify all three into a correlated view: the same trace ID appears in the trace span, the
> metric exemplar, and the structured log line.

---

## 1. Concept Overview

OpenTelemetry (OTel) is a CNCF project that defines:
- **API** — language interfaces for creating spans, metrics, and log records
- **SDK** — configurable implementations (samplers, exporters, propagators)
- **Protocol (OTLP)** — gRPC/HTTP protocol for exporting signals to a collector or backend
- **Semantic Conventions** — standard attribute names (`http.method`, `db.system`, etc.)

In the Spring ecosystem, observability is layered:
- **Micrometer** — metrics abstraction (timers, counters, gauges) — maps to OTel metrics
- **Micrometer Tracing** — tracing abstraction — wraps OTel SDK or Brave (Zipkin)
- **Micrometer Observation API** (Micrometer 1.10 / Spring Boot 3.0+) — unified API that emits
  metrics + traces + log events from a single `Observation` object
- **Spring Boot Actuator** — exposes `/actuator/metrics`, health endpoints, and wires
  Micrometer into the app

---

## 2. Intuition

Think of observability as a **flight recorder** for your service. Three tapes:

- **Metrics tape** — aggregated numbers over time: "2,345 requests/minute, P99 = 48ms"
- **Traces tape** — per-request journey: "request 7a3f... took 231ms; 180ms in DB query"
- **Logs tape** — text events with context: "ERROR processing order 456 [traceId=7a3f...]"

Without correlation (the `traceId` in all three), you know *something* is wrong from metrics,
but you cannot find *which* request or *why* from traces, and the log lines are unsearchable
noise. W3C `traceparent` is the shared key that links all three tapes.

**Key insight:** Instrumentation that does not propagate `traceparent` across async boundaries
(Kafka messages, `@Async` tasks, `CompletableFuture`) creates orphaned traces — spans that
float unconnected. Every async handoff must explicitly carry the context.

---

## 3. Core Principles

### 3.1 The three pillars and their data models

| Signal | Model | Spring/OTel class | Backend storage |
|--------|-------|------------------|-----------------|
| **Metrics** | Instruments: Counter, Gauge, Histogram, Summary | `MeterRegistry`, `Counter`, `Timer`, `DistributionSummary` | Prometheus, OTel Metrics OTLP |
| **Traces** | Spans forming a tree; parent-child via `traceparent` | `Tracer`, `Span`, `SpanContext`, `Baggage` | Jaeger, Zipkin, OTel OTLP |
| **Logs** | Structured records with `traceId` + `spanId` correlation | SLF4J MDC (`traceId`, `spanId`) + JSON appender | Loki, Elasticsearch, OTel Logs OTLP |

### 3.2 W3C `traceparent` header

```
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ^^  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^  ^^^^^^^^^^^^^^^^  ^^
             ver         trace-id (128-bit hex)     parent-id (64-bit)  flags
```

Every service that receives an HTTP request extracts `traceparent`, creates a child span with
the same `traceId`, and propagates the updated header to downstream calls. This chains the
entire distributed request into a single trace tree.

### 3.3 Exemplars — linking metrics to traces

An exemplar is a specific trace ID embedded in a metric data point. When Prometheus scrapes
a histogram bucket that includes an exemplar, Grafana can show a button "View trace" next to
any P99 spike — jumping directly from the aggregate metric anomaly to the specific slow request.
Prometheus keeps exemplars in a fixed-size in-memory circular buffer, turned on with
`--enable-feature=exemplar-storage` and sized by `storage.exemplars.max_exemplars` (default
100000). It writes them to the WAL and replays them on restart, but never compacts them into
blocks, so old exemplars drop out of the buffer while their metric samples stay.

---

## 4. Types / Architectures / Strategies

A Spring service can produce OpenTelemetry data in three ways:

| Strategy | What creates the spans | Use it for |
|----------|------------------------|------------|
| Micrometer Observation (`spring-boot-starter-opentelemetry`) | Spring's own instrumentation plus `@Observed` and `Observation` calls, bridged to the OTel SDK | The default for a Spring Boot service |
| OpenTelemetry Java agent (`-javaagent`) | Bytecode instrumentation of 100+ libraries, no code change | Services you cannot change, or broad library coverage |
| Manual OTel SDK (`Tracer`, `TextMapPropagator`) | Your own code | Transports that no instrumentation covers |

Do not combine the agent with the Micrometer bridge for the same calls (see §8). The rest of
this section sets up the first strategy.

### 4.1 Maven dependencies (versions managed by the Spring Boot BOM)

```xml
<!-- OpenTelemetry starter — bundles the Micrometer Tracing OTel bridge,
     the OTel SDK, and the OTLP exporter as one managed dependency -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-opentelemetry</artifactId>
</dependency>

<!-- Prometheus metrics endpoint -->
<dependency>
    <groupId>io.micrometer</groupId>
    <artifactId>micrometer-registry-prometheus</artifactId>
</dependency>

<!-- Structured logging: only needed if you want the logstash encoder's extra features.
     Spring Boot has shipped structured logging since 3.4 and needs no dependency at all:
       logging.structured.format.console=ecs      # or gelf, or logstash
     which emits JSON with traceId/spanId already in it. Reach for the encoder below only
     when you need custom providers it does not cover. -->
<dependency>
    <groupId>net.logstash.logback</groupId>
    <artifactId>logstash-logback-encoder</artifactId>
    <version>8.1</version>
</dependency>
```

`spring-boot-starter-opentelemetry` replaces adding `micrometer-tracing-bridge-otel` and
`opentelemetry-exporter-otlp` as two separate coordinates. Add those individually instead
of the starter only when the bridge or SDK needs to be pinned to a version outside what
the starter's BOM entry carries.

### 4.2 `application.yaml`

```yaml
management:
  tracing:
    sampling:
      probability: 0.1           # 10% sample rate in production; 1.0 in dev
  opentelemetry:
    enabled: true                            # false when a -javaagent already owns instrumentation (§8)
    tracing:
      sampler: parent-based-trace-id-ratio    # honours management.tracing.sampling.probability above
      export:
        otlp:
          endpoint: http://otel-collector:4318/v1/traces
      limits:
        max-attributes: 64
        max-attribute-value-length: 256
    logging:
      limits:
        max-attributes: 64
  otlp:
    metrics:
      export:
        url: http://otel-collector:4318/v1/metrics
  prometheus:
    metrics:
      export:
        enabled: true             # /actuator/prometheus endpoint
  observations:
    annotations:
      enabled: true               # auto-configures ObservedAspect for @Observed
  endpoints:
    web:
      exposure:
        include: health,info,prometheus,metrics

spring:
  application:
    name: order-service           # becomes service.name in OTel spans

logging:
  pattern:
    level: "%5p [${spring.application.name:},%X{traceId:-},%X{spanId:-}]"
```

### 4.3 Logback JSON configuration

```xml
<!-- src/main/resources/logback-spring.xml -->
<configuration>
    <appender name="JSON_CONSOLE" class="ch.qos.logback.core.ConsoleAppender">
        <encoder class="net.logstash.logback.encoder.LogstashEncoder">
            <!-- Include traceId + spanId from MDC in every log line -->
            <provider class="net.logstash.logback.composite.loggingevent.MdcJsonProvider"/>
        </encoder>
    </appender>

    <root level="INFO">
        <appender-ref ref="JSON_CONSOLE"/>
    </root>
</configuration>
```

Micrometer Tracing automatically populates MDC with `traceId` and `spanId` when a span is
active. Every log statement inside a traced request carries the correlation IDs automatically.

---

## 5. Architecture Diagrams

### OTel signals flow in a Spring service

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    inbound(["Inbound HTTP request\ntraceparent: 00-abc...-def...-01"]) --> dispatcher
    dispatcher["Spring MVC DispatcherServlet\nOTel auto-creates child Span\ntraceId=abc, parentId=def"] --> service
    service["Service Layer\n@Observed / Observation.start()\nEmits timer, span, log events"] --> mdc
    service --> dbcall
    service --> kafka
    mdc["MDC\ntraceId=abc...\nspanId=xyz..."]
    dbcall["DB call\nOTel JDBC auto-spans"] --> batch
    kafka@{ icon: "logos:kafka", form: "square", label: "Kafka produce", pos: "b", h: 44 } --> batch
    batch["OTel SDK: BatchSpanProcessor\nOTLP exporter to OTel Collector"] --> jaeger
    service -->|"metrics"| prom
    jaeger@{ icon: "simple-icons:jaeger", form: "square", label: "Jaeger / Tempo", pos: "b", h: 44 }
    prom@{ icon: "logos:prometheus", form: "square", label: "Prometheus / Grafana", pos: "b", h: 44 }

    class inbound req
    class dispatcher,dbcall,batch mathOp
    class service train
    class mdc base
```

### Trace tree for a distributed order request

```
[order-service] HTTP POST /orders  (231ms)
  ├── [order-service] OrderService.createOrder  (229ms)
  │     ├── [order-service] SELECT FROM inventory  (12ms)  <- JDBC auto-span
  │     ├── [order-service] INSERT INTO orders  (18ms)
  │     └── [order-service] Kafka produce order.created  (2ms)
  │
  └── [payment-service] (started by Kafka consumer)  (195ms)
        ├── [payment-service] PaymentService.charge  (193ms)
        │     └── [payment-service] HTTP POST /stripe/charges  (180ms)
        └── [payment-service] Kafka produce payment.completed  (3ms)
```

This tree is assembled by Jaeger/Tempo using the shared `traceId` propagated through Kafka
message headers.

---

## 6. How It Works — Detailed Mechanics

### 6.1 `@Observed` — zero-boilerplate span + metric creation

```java
import io.micrometer.observation.annotation.Observed;
import org.springframework.stereotype.Service;

@Service
public class OrderService {

    @Observed(
        name = "order.creation",           // metric name: order.creation.seconds (timer)
        contextualName = "create-order",   // span name in traces
        lowCardinalityKeyValues = {
            "payment.provider", "stripe"   // span tag + metric label (low cardinality)
        }
    )
    public Order createOrder(CreateOrderRequest request) {
        // Micrometer Observation wraps this method call:
        // 1. Starts a span (inherits current traceId from MDC)
        // 2. Starts a Timer.Sample
        // 3. On return: records Timer, closes span
        // 4. On exception: marks span with error tag + closes span
        return doCreate(request);
    }
}
```

`@Observed` needs an `ObservedAspect` bean and `spring-boot-starter-aspectj` on the classpath.
Spring Boot creates the aspect when `management.observations.annotations.enabled=true` (§4.2).
The property is `false` by default, and without it `@Observed` does nothing and logs no warning.

---

### 6.2 Manual `Observation` — for complex multi-step operations

```java
import io.micrometer.observation.Observation;
import io.micrometer.observation.ObservationRegistry;

@Service
public class PaymentService {
    private final ObservationRegistry registry;

    public ChargeResult charge(PaymentRequest request) {
        Observation obs = Observation.createNotStarted("payment.charge", registry)
            .lowCardinalityKeyValue("gateway", "stripe")
            .highCardinalityKeyValue("order.id", request.orderId())  // NOT a metric label
            .start();

        try (obs) {
            ChargeResult result = stripeClient.charge(request);
            obs.lowCardinalityKeyValue("status", result.status());
            return result;
        } catch (PaymentException e) {
            obs.error(e);     // marks span as error + records exception event
            throw e;
        }
    }
}
```

**Low vs high cardinality key values:**
- `lowCardinalityKeyValue` — safe as metric labels (bounded set: "success", "failure", "timeout")
- `highCardinalityKeyValue` — added to trace span only (unbounded: order IDs, user IDs)

Mixing them causes label explosion in Prometheus — a `Counter` with 10M distinct label
combinations creates 10M time series and crashes Prometheus.

---

### 6.3 Propagating trace context across async boundaries

**Broken — context lost in `@Async`:**
```java
// BROKEN: Spring @Async creates a new thread; traceId not propagated
@Async
public void processEventAsync(Event event) {
    // This method runs in a ThreadPoolTaskExecutor thread.
    // Micrometer's ThreadLocal-based trace context is NOT carried over.
    // Log lines here have no traceId — orphaned from the parent request.
    log.info("Processing event {}", event.id());   // traceId = empty!
}
```

**Fixed: turn on context propagation for the executor.** It is off by default. For Spring
Boot's auto-configured executor, one property applies `ContextPropagatingTaskDecorator`,
which restores trace span, MDC, and baggage on the worker thread:

```yaml
spring:
  task:
    execution:
      propagate-context: true   # default false
```

A `ThreadPoolTaskExecutor` bean you define yourself is not touched by the property; call
`executor.setTaskDecorator(new ContextPropagatingTaskDecorator())` on it instead.

**A plain `ExecutorService` or a raw `Thread`** has no decorator hook and needs a wrapper:

```java
@Configuration
public class UnmanagedExecutorConfig {

    // For a plain ExecutorService, which has no TaskDecorator hook. A ThreadPoolTaskExecutor
    // takes ContextPropagatingTaskDecorator instead.
    @Bean
    public ExecutorService rawWorkerPool() {
        ContextSnapshotFactory snapshots = ContextSnapshotFactory.builder().build();
        ExecutorService raw = Executors.newFixedThreadPool(8);
        return ContextExecutorService.wrap(raw, snapshots::captureAll);
    }
}
```

`ContextExecutorService.wrap` captures a `ContextSnapshot` on the submitting thread and
restores it around `run()` on the worker — covering the OTel span context, the SLF4J MDC,
and Micrometer baggage in one mechanism, because all three register with
`io.micrometer.context`. Do not hand-roll a version that only copies `Context.current()`:
it restores the span but leaves the MDC empty, so traces reconnect while log lines stay
orphaned — the harder half of the bug to notice.

---

### 6.4 Propagating trace context through Kafka

Spring for Apache Kafka has Micrometer observation built in, but it is off until you set two
properties. With them set, `KafkaTemplate` writes `traceparent` into the record headers and each
`@KafkaListener` call runs inside a child span, with no code:

```yaml
spring:
  kafka:
    template:
      observation-enabled: true
    listener:
      observation-enabled: true
```

The manual form below is for a transport the observation does not cover, such as a raw
`KafkaConsumer` poll loop. Inject the `OpenTelemetry` bean that Spring Boot configures. Do not
use `GlobalOpenTelemetry`, which Spring Boot does not set.

```java
// Producer: inject traceparent into Kafka message headers
@Component
public class OrderEventPublisher {
    private final KafkaTemplate<String, OrderEvent> kafkaTemplate;
    private final OpenTelemetry openTelemetry;

    public void publish(OrderEvent event) {
        ProducerRecord<String, OrderEvent> record =
            new ProducerRecord<>("order.events", event.orderId(), event);

        // Inject OTel context as W3C traceparent header
        TextMapPropagator propagator = openTelemetry.getPropagators().getTextMapPropagator();
        propagator.inject(Context.current(), record.headers(),
            (headers, key, value) -> headers.add(key, value.getBytes(StandardCharsets.UTF_8)));

        kafkaTemplate.send(record);
    }
}

// Consumer: extract traceparent and create child span
@Component
public class OrderEventConsumer {
    private final OpenTelemetry openTelemetry;
    private final Tracer tracer;   // openTelemetry.getTracer("order-consumer")

    @KafkaListener(topics = "order.events", groupId = "payment-service")
    public void consume(ConsumerRecord<String, OrderEvent> record) {
        // Extract OTel context from Kafka headers
        TextMapPropagator propagator = openTelemetry.getPropagators().getTextMapPropagator();
        Context extractedContext = propagator.extract(Context.current(), record.headers(),
            (headers, key) -> {
                Header header = headers.lastHeader(key);
                return header == null ? null : new String(header.value(), StandardCharsets.UTF_8);
            });

        // Start child span under extracted parent
        Span span = tracer.spanBuilder("order.event.consume")
            .setParent(extractedContext)
            .setAttribute("messaging.kafka.topic", "order.events")
            .startSpan();

        try (Scope scope = span.makeCurrent()) {
            processEvent(record.value());
        } catch (Exception e) {
            span.recordException(e);
            span.setStatus(StatusCode.ERROR);
            throw e;
        } finally {
            span.end();
        }
    }
}
```

With the two `observation-enabled` properties set, Spring for Apache Kafka 4.x instruments
`KafkaTemplate` and `@KafkaListener` through the same `ObservationRegistry`, so the manual code
above is needed only for clients that Spring does not wrap.

---

### 6.5 Custom Micrometer metrics with exemplars

```java
@Configuration
public class MetricsConfig {

    @Bean
    public MeterRegistryCustomizer<PrometheusMeterRegistry> prometheusCustomizer() {
        return registry -> registry.config()
            .commonTags("service", "order-service", "region", "us-east-1");
        // No exemplar switch here: with Micrometer Tracing on the classpath, Spring Boot gives
        // the Prometheus registry a span-context supplier, and exemplars follow from that.
    }
}

// Service code: record histogram with automatic exemplar
@Service
public class OrderMetrics {
    private final Timer orderProcessingTimer;

    public OrderMetrics(MeterRegistry registry) {
        this.orderProcessingTimer = Timer.builder("order.processing.duration")
            .description("Time to process an order end-to-end")
            .tag("service", "order")
            .publishPercentiles(0.5, 0.95, 0.99)
            .publishPercentileHistogram()   // classic _bucket series, which carry the exemplars
            .register(registry);
    }

    public void recordOrderDuration(Runnable orderTask) {
        orderProcessingTimer.record(orderTask);
        // Micrometer Tracing automatically attaches current traceId as exemplar
        // to this histogram observation if a span is active
    }
}
```

Spring Boot attaches exemplars only for sampled traces by default
(`management.tracing.exemplars.include=sampled-traces`). Prometheus reads them only when it
scrapes the OpenMetrics format and runs with `--enable-feature=exemplar-storage`. It keeps them
in a fixed-size in-memory circular buffer (`storage.exemplars.max_exemplars`, default 100000),
writes them to the WAL for replay on restart, and never compacts them into blocks.

In Grafana, a histogram panel with exemplars shows each data point as a dot; clicking the
dot opens the associated trace in Tempo/Jaeger — navigating from "P99 spike at 14:32" directly
to "the specific slow request".

---

## 7. Real-World Examples

### W3C Trace Context — why `traceparent` is a standard and not a convention

The reason cross-vendor tracing works at all is that `traceparent` is a **W3C Recommendation**,
not a library's header. Its format is fixed and worth reading off byte by byte, because most
propagation bugs are format bugs: `00` version, a 32-hex-char trace-id, a 16-hex-char parent-id
(the *caller's span*, not the request), and 2 hex flags whose lowest bit is `sampled`. Two
consequences fall out. An all-zero trace-id or parent-id is invalid and must be rejected rather
than propagated. And the sampled bit travels with the request — so a downstream service that
makes its own independent sampling decision, rather than honouring the flag, produces traces
with holes in the middle. `ParentBasedSampler` exists precisely to respect that bit.

### The OpenTelemetry Java Agent — what zero-code instrumentation actually buys

The agent (`-javaagent:opentelemetry-javaagent.jar`) instruments Spring MVC, JDBC, Kafka clients,
Redis clients and HTTP clients by bytecode manipulation, with no code change and no dependency.
The honest trade: you get broad, consistent coverage immediately, and you give up control of
span boundaries — the agent's spans are drawn where the library boundary is, not where your
domain boundary is, so "process order" never appears as a span unless you add it. The two
compose, and that is the usual answer: run the agent for the plumbing, add `@Observed` for the
handful of business operations you actually reason about.

### Head-based vs tail-based sampling — the distinction that decides your architecture

Head-based sampling decides at span *start*, before anything has happened. That makes it cheap
and stateless, and it means **it cannot sample on outcome** — a head sampler fundamentally
cannot implement "keep every request that errored or took over 500 ms", because at decision
time neither fact exists yet. Anyone describing that policy as head-based has confused the two.
Keeping errors and slow requests requires **tail-based** sampling: buffer all spans of a trace
until it completes, then decide — which the OTel Collector's `tail_sampling` processor does,
at the cost of holding traces in memory and requiring all spans of a trace to reach the same
collector instance. The practical middle ground is `ParentBasedSampler` wrapping a
`TraceIdRatioBased` sampler for a low baseline, with tail sampling in the collector for the
anomaly policy — cheap in the app, selective in the pipeline.

### Grafana Labs — Exemplars linking metrics to Loki logs and Tempo traces

Grafana's own observability stack (Loki for logs, Tempo for traces, Mimir for metrics) uses
exemplars to create a tripartite correlation: from a Mimir histogram P99 spike, click the
exemplar to open the Tempo trace; from the Tempo trace, click the `traceId` label to open
the correlated Loki log query. This "jump from metric to trace to log" workflow is the primary
incident investigation flow for Grafana's own production services. The traceId is the key:
the same 32-char hex appears in all three backends.

---

## 8. Tradeoffs

| Approach | Pros | Cons | When to use |
|----------|------|------|-------------|
| Micrometer Observation API | Single API for all signals; auto-exemplars; Spring native since Boot 3.0 | `@Observed` does nothing until `management.observations.annotations.enabled=true` | Default for new Spring Boot services |
| Manual OTel SDK | Full control; works with any framework | Verbose; requires SDK knowledge | Kafka consumers, non-Spring code |
| OTel Java Agent | Zero code changes; auto-instruments 100+ libraries | Black-box; harder to debug instrumentation; must not run alongside the Micrometer bridge (double spans, possible `ClassCastException`) | Existing services, quick migration |
| Zipkin/Brave bridge | Zipkin compatibility | No OTel native; cannot use OTLP directly | Services already committed to Zipkin |
| Prometheus + no tracing | Simple; Prometheus is battle-tested | No per-request trace; can't debug slow individual requests | Internal batch jobs, low-traffic services |
| Sampling: tail-based | Records errors/slow requests; storage efficient | Requires OTel Collector with tail sampling processor; latency in sampling decision | High-volume APIs |
| Sampling: head-based | Simple; low overhead | May miss intermittent slow requests if sampled away | Low-to-medium traffic |

Deploying the agent alongside a service that also depends on `spring-boot-starter-opentelemetry`
requires `management.opentelemetry.enabled=false` to silence Spring's own SDK — the agent
and the bridge are not meant to both create spans for the same call.

---

## 9. When to Use / When NOT to Use

### Use full OTel instrumentation when:
- The service is user-facing and request-level debugging is important
- Multiple services are involved in request handling (distributed tracing essential)
- Incident MTTR matters — correlated logs + traces cut investigation time 10×
- SLAs are monitored at P99 — exemplars link SLA breaches to specific traces

### Minimal instrumentation (metrics only) when:
- Internal batch jobs with no user-facing latency requirement
- Services where all work is in a single process (no distributed tracing benefit)
- Very high throughput (> 100k req/s) where even 1% sampling overhead is measurable

### Avoid OTel agent when:
- The service is compiled to a GraalVM native image (a `-javaagent` cannot attach to it)
- The service binary size is tightly constrained (edge/embedded)
- You need precise control over span boundaries (agent's auto-spans may be coarser)

---

## 10. Common Pitfalls

### Pitfall 1 — High-cardinality metric labels

**Broken:**
```java
// DANGEROUS: orderId has unbounded cardinality — 10M+ time series in Prometheus
Timer.builder("order.processing.duration")
    .tag("order.id", request.orderId())  // unbounded cardinality!
    .register(registry);
```

**Fixed:**
```java
// Low cardinality labels only; order.id goes into span as high-cardinality key
Observation.createNotStarted("order.processing", registry)
    .lowCardinalityKeyValue("payment.method", request.paymentMethod())  // few values
    .highCardinalityKeyValue("order.id", request.orderId())              // trace only
    .observe(() -> processOrder(request));
```

**Impact:** each distinct label-value combination is a separate time series, each carrying its
own in-memory index entry and chunk buffer — so a single unbounded label converts one metric
into as many series as you have orders. Prometheus degrades on ingest first (memory growth,
then OOM) and on query second, and the damage outlives the fix: the series stay in the index
until they age out of the retention window. This is why `lowCardinalityKeyValue` and
`highCardinalityKeyValue` are separate methods rather than a single tagging call — the API is
built so the dangerous option has to be chosen deliberately.

---

### Pitfall 2 — Missing context propagation in `@Async`

The most common observability bug in Spring services, see §6.3. Propagation to `@Async` is
off by default (`spring.task.execution.propagate-context=false`), so until it is turned on,
or a `ContextPropagatingTaskDecorator` is set on a custom executor, every async log line has
no `traceId` and log search by trace ID misses it. A plain `ExecutorService` or raw `Thread`
needs an explicit `ContextExecutorService.wrap()` call.

---

### Pitfall 3 — Sampling at 100% in production

100% sampling on a 10,000 req/s service generates 10,000 spans/s. At ~1 KB per span serialised
to OTLP: 10 MB/s of trace data → 864 GB/day. Even at 10× compression: 86 GB/day of storage.
At cloud storage costs, that's $2,500/month for traces alone. Use 1–10% head-based sampling in
production, and keep every error trace with a `status_code` policy in the OTel Collector's
`tail_sampling` processor. A head sampler in the app cannot do this, because it decides before
the request has failed.

---

### Pitfall 4 — Not closing Spans on exception paths

```java
// BROKEN: exception escapes; span never closed → memory leak in OTel BatchSpanProcessor
Span span = tracer.spanBuilder("order.charge").startSpan();
span.makeCurrent();
processPayment();   // throws PaymentException
span.end();         // NEVER REACHED
```

**Fixed:**
```java
Span span = tracer.spanBuilder("order.charge").startSpan();
try (Scope scope = span.makeCurrent()) {
    processPayment();
} catch (Exception e) {
    span.recordException(e);
    span.setStatus(StatusCode.ERROR, e.getMessage());
    throw e;
} finally {
    span.end();   // always closed
}
```

---

### Pitfall 5 — `ObservationRegistry.NOOP` in tests

If you don't configure an `ObservationRegistry` bean in test slices (`@WebMvcTest`,
`@DataJpaTest`), Spring auto-configures `ObservationRegistry.NOOP` — your tests pass but
you get no signal that observability code actually works. Add a real `ObservationRegistry`
bean in test configuration and assert that expected spans/metrics are emitted.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|------|------|-------|
| `spring-boot-starter-opentelemetry` | OTel starter | Bundles the Micrometer Tracing bridge, OTel SDK, and OTLP exporter |
| Micrometer | Metrics API + Observation API | Spring Boot 4.2 manages 1.18 and auto-configures it |
| Micrometer Tracing | Tracing abstraction (OTel or Brave) | `micrometer-tracing-bridge-otel` for OTel; Boot 4.2 manages 1.8 |
| OpenTelemetry Java SDK | OTel SDK implementation | Auto-configured by Spring Boot; Boot 4.2 manages 1.68 |
| OpenTelemetry Java Agent | Zero-code auto-instrumentation | Attach with `-javaagent:opentelemetry-javaagent.jar`; do not run alongside the bridge (§8), set `management.opentelemetry.enabled=false` |
| OTel Collector | Pipeline: receive → transform → export | Run as sidecar or centrally; supports tail-based sampling |
| Prometheus | Metrics storage + alerting | `micrometer-registry-prometheus` exposes `/actuator/prometheus` |
| Grafana Tempo | Distributed trace backend | OTLP-native; integrates with Prometheus exemplars |
| Grafana Loki | Log aggregation | Correlates logs via `traceId` label |
| Jaeger | Trace UI + storage | Jaeger v2 is built on the OTel Collector and takes OTLP natively |
| logstash-logback-encoder | JSON log formatting with MDC | Includes `traceId`/`spanId` from Micrometer Tracing MDC |
| Spring Boot Actuator | Health + metrics endpoints | Auto-configures `/actuator/prometheus`, `/actuator/health` |

---

## 12. Interview Questions with Answers

**Q: What is OpenTelemetry and how does it relate to Micrometer in a Spring Boot application?**
**Short:** OpenTelemetry is the vendor-neutral standard and SDK; Micrometer is the API the Spring app calls, and its OTel bridge hands spans to the OTel SDK for export.

OpenTelemetry is a vendor-neutral CNCF standard for observability that defines APIs, SDKs, and
the OTLP protocol for metrics, traces, and logs. Micrometer is Spring's own abstraction for
metrics (since Spring Boot 1.5) and tracing (since Spring Boot 3.0). In Spring Boot 4.x,
Micrometer acts as the application-level API, and its OTel bridge (`micrometer-tracing-bridge-otel`)
delegates to the OTel Java SDK for actual span creation and OTLP export. Applications use
Micrometer's `ObservationRegistry` or `@Observed` annotation; the OTel SDK handles propagation,
sampling, and export. This separation means you can swap OTel for Brave (Zipkin) without
changing application code.

**Q: How is the W3C `traceparent` header built, and how does it enable distributed tracing?**
**Short:** traceparent carries version, a 128-bit trace-id, the caller's 64-bit span-id and flags, so every service joins its spans to one trace.

The `traceparent` header is a standardised format for propagating trace context across HTTP
service boundaries. It has the format `00-<trace-id>-<parent-span-id>-<flags>`, where
`trace-id` is a 128-bit hex value identifying the entire distributed trace, `parent-span-id`
is the 64-bit hex identifier of the calling span, and `flags` is a bitmask (currently only
the sampling flag). Any service that receives this header creates a child span with the same
`trace-id`, making the calling span the parent. The `trace-id` is then propagated to all
downstream calls, Kafka messages, and log MDC — creating a queryable key that links all
signals for a single user request across any number of services.

**Q: What is the Micrometer Observation API and what does it provide over using `Timer` directly?**
**Short:** One Observation call produces a timer, a span, MDC trace IDs and error details, where a Timer only records a duration.

The Observation API (Spring Boot 3.0+, Micrometer 1.10+) is a unified abstraction that
emits metrics (Timer), trace spans, and log events from a single `Observation.start()/stop()`
call. Using `Timer` directly only records a duration metric. `Observation` additionally: starts
and closes a span (inheriting the current trace context), populates MDC with `traceId`/`spanId`
for log correlation, records exception details on error, attaches exemplars to histograms, and
applies both `ObservationHandler` and `ObservationFilter` pipelines for cross-cutting concerns
like sampling and tag enrichment. Use `@Observed` for simple method-level instrumentation;
use manual `Observation` when you need to add event markers or high-cardinality span attributes.

**Q: How do you propagate trace context through a `@Async` method in Spring?**
**Short:** Set spring.task.execution.propagate-context=true or a ContextPropagatingTaskDecorator, and wrap plain executors with ContextExecutorService.

Turn propagation on, because it is off by default. For Spring Boot's auto-configured
executor, set `spring.task.execution.propagate-context=true`, which applies
`ContextPropagatingTaskDecorator`; for a `ThreadPoolTaskExecutor` bean you define, set that
decorator yourself. Either way the `traceId` active on the calling thread is restored when the
method runs on the worker. A plain `ExecutorService` or a raw `Thread` has no decorator hook,
so the fix there is to capture a `ContextSnapshot` on the submitting thread and
restore it on the worker. With a `ContextSnapshotFactory` named `snapshots`, that is
`ContextExecutorService.wrap(executor, snapshots::captureAll)`, or
`snapshots.captureAll().wrap(runnable)` for a single task submitted outside `@Async`. Without propagation on those
unmanaged paths, their log lines have no `traceId`, breaking log correlation for that work.

**Q: What is the difference between low-cardinality and high-cardinality key values in Micrometer Observation?**
**Short:** Low-cardinality values have a small bounded set and become metric labels; high-cardinality values such as order IDs go only on spans.

Low-cardinality key values have a bounded, small set of possible values (e.g., HTTP method: GET/POST/DELETE,
payment status: success/failure/timeout) and are safe to use as metric labels because they create
a bounded number of time series in Prometheus. High-cardinality key values have unbounded value sets
(e.g., order IDs, user IDs, email addresses) and must not be used as metric labels — doing so
creates millions of time series and crashes Prometheus with OOM. In Micrometer Observation, add
high-cardinality values via `highCardinalityKeyValue()`: they are recorded as span attributes
in traces (where per-request values are expected) but are never added to metric dimensions.
A practical rule: if a value can appear more than 100 distinct times per day, treat it as high
cardinality.

**Q: How do exemplars link Prometheus metrics to distributed traces?**
**Short:** An exemplar attaches the active trace ID to a histogram bucket sample, so Grafana can open the exact trace behind a latency spike.

An exemplar is a single trace ID (and optionally timestamp + value) embedded in a histogram
bucket's data point when that observation is recorded while a span is active. When Prometheus
scrapes the `/actuator/prometheus` endpoint and sees a histogram bucket with an exemplar,
it stores the trace ID alongside the metric value, if it runs with
`--enable-feature=exemplar-storage`. The store is a fixed-size in-memory circular buffer
(`storage.exemplars.max_exemplars`, default 100000) that is written to the WAL and replayed on
restart but never compacted into blocks, so exemplars are short-lived next to the samples. Grafana can then display exemplar dots on
time-series panels; clicking a dot opens the trace in Tempo/Jaeger for that specific request.
This creates a direct navigation path from "P99 latency spike at 14:32 UTC" to "the specific
request that was slow." Micrometer Tracing automatically attaches exemplars to `Timer` and
`DistributionSummary` recordings when a sampled span is active, with no additional code when
`micrometer-tracing-bridge-otel` is on the classpath. Exemplars appear only on the classic
`_bucket` series, so the timer needs `publishPercentileHistogram()`.

**Q: What sampling strategy would you use for a service handling 50,000 requests/minute?**
**Short:** Sample 5% at the head with ParentBased(TraceIdRatioBased), and keep errors, slow requests and flagged requests with tail sampling in the Collector.

At 50,000 req/min, 100% sampling generates 50,000 spans/min ≈ 833 spans/sec. At ~1 KB/span,
that's 50 MB/min of trace data — likely acceptable for a day or two but expensive long-term.
A practical strategy: (1) Head-based sampling at 5% for normal requests: record 2,500 traces/min.
(2) Force-sample (100%) all requests resulting in HTTP 5xx errors — critical for debugging.
(3) Force-sample all requests taking > P99 latency threshold (e.g., >500ms) using a dynamic
sampler that examines response time. (4) Force-sample all requests with `tracestate: priority=1`
(propagated from a client that wants its request traced — e.g., a support engineer reproducing
a bug). Implementation: in the app, a `ParentBased(TraceIdRatioBased(0.05))` sampler for the
baseline, plus a small custom `Sampler` that returns `RECORD_AND_SAMPLE` when the incoming
`tracestate` carries `priority=1`. Rules (2) and (3) depend on the outcome, so a head sampler
cannot apply them: export every span to the OTel Collector and let its `tail_sampling` processor
keep traces that match a `status_code` (ERROR) or `latency` (>500ms) policy. All spans of one
trace must reach the same Collector instance, usually through a `loadbalancing` exporter keyed
on trace ID.

**Q: How do you add observability to a Kafka consumer without losing trace context?**
**Short:** Turn on Spring Kafka observation so traceparent travels in record headers, or inject and extract it yourself with a TextMapPropagator.

Kafka messages do not carry HTTP headers natively, but OTel supports `TextMapPropagator` over
arbitrary carrier types. The producer injects `traceparent` and `tracestate` as Kafka record
headers (byte arrays). The consumer extracts these headers via `TextMapPropagator.extract()`,
reconstructs the parent `Context`, and starts a child span with `setParent(extractedContext)`.
Spring for Apache Kafka 4.x does this for you once `spring.kafka.template.observation-enabled`
and `spring.kafka.listener.observation-enabled` are `true`: the template writes the headers and
each `@KafkaListener` call runs in a child span. Both are `false` by default, which is the usual
reason consumer traces come out disconnected. Manual propagation is needed only for clients
Spring does not wrap, such as a raw `KafkaConsumer` poll loop. Log MDC is populated
automatically once the child span is set as current, so all log statements inside the listener
method carry the original HTTP request's `traceId`.

**Q: What are the risks of using the OTel Java Agent vs manual Micrometer instrumentation?**
**Short:** The agent risks version clashes with app OTel jars, library-level span boundaries, startup cost and hidden instrumentation.

The OTel Java Agent instruments via bytecode manipulation at startup, requiring no code changes
and auto-covering 100+ libraries. Risks: (1) Version conflicts — the agent bundles its own OTel
SDK version that may clash with explicit OTel dependencies in the app, causing
`ClassCastException` between `io.opentelemetry.api.trace.Span` instances from different class
loaders. Fix: exclude explicit OTel dependencies and use only the agent. (2) Coarser span
boundaries — the agent creates spans at framework entry points (servlet boundary, JDBC
`executeQuery`) but cannot create spans inside business logic without `@Observed` or manual
SDK calls. (3) Startup overhead — agent applies 200–500ms of extra startup latency for bytecode
scanning; problematic for Lambda/FaaS. (4) Debugging difficulty — agent-injected code does not
appear in source, making span naming opaque. Use the agent for legacy services with many
dependencies; use manual Micrometer for new services where explicit control is preferred.

**Q: How would you validate that observability instrumentation works in a test?**
**Short:** Register a TestObservationRegistry bean and assert the expected observation, or capture spans with an InMemorySpanExporter.

Use `@SpringBootTest` with a `TestObservationRegistry` (from `micrometer-observation-test`)
that captures all observations, and assert against them. Spring Boot does not create one: declare
it as a bean, and the auto-configured `ObservationRegistry` backs off.

```java
@SpringBootTest
class OrderServiceObservabilityTest {

    @TestConfiguration
    static class ObservationTestConfig {
        @Bean
        TestObservationRegistry observationRegistry() {
            return TestObservationRegistry.create();
        }
    }

    @Autowired TestObservationRegistry observationRegistry;
    @Autowired OrderService orderService;

    @Test
    void createOrder_shouldEmitObservation() {
        orderService.createOrder(testRequest());

        TestObservationRegistryAssert.then(observationRegistry)
            .hasObservationWithNameEqualTo("order.creation")
            .that()
            .hasLowCardinalityKeyValue("payment.provider", "stripe")
            .hasBeenStarted()
            .hasBeenStopped();
    }
}
```

For span assertions, use `OpenTelemetry`'s `InMemorySpanExporter` in tests:
configure an `InMemorySpanExporter` bean in test configuration; after calling the service,
assert that the exporter captured a span with the expected name, attributes, and status.

---

## 13. Best Practices

- **Turn on `@Async` context propagation** (`spring.task.execution.propagate-context=true`,
  or a `ContextPropagatingTaskDecorator` on a custom executor) and assert a non-empty
  `traceId` in a test. Also propagate explicitly across boundaries no decorator covers:
  Kafka producers/consumers, `CompletableFuture` chains built outside `@Async`, and any
  executor constructed and submitted to directly. Missing propagation there creates
  orphaned traces.
- **Use only low-cardinality labels in metrics** — never add IDs, emails, or unbounded enums
  as metric tags. Put them in spans only.
- **Sample errors at 100%** — never sample away error requests; they are the most valuable
  traces for debugging.
- **Set `management.tracing.sampling.probability=0.1`** in production; `1.0` in dev/staging.
- **Include `traceId` in HTTP error responses** — return it in the response body or a
  `X-Trace-Id` header so clients can reference it in support tickets.
- **Use OTel Collector in front of backends** — decouples service instrumentation from backend
  choice; enables backend migration without redeployment.
- **Name spans with the operation, not the class** — `order.charge` not `PaymentService.charge`.
  Spans are cross-service; class names are local.
- **Test observability in CI** — use `TestObservationRegistry` assertions; ensure span
  names and tags match Grafana dashboard expectations before deploying.

---

## 14. Case Study

### Adding end-to-end observability to design_event_driven_microservice.md

Reference case study: [../design_event_driven_microservice.md](../design_event_driven_microservice.md)

The order → payment → inventory saga involves 3 services and 4 Kafka topics. Without distributed
tracing, a failed payment that should have triggered inventory rollback is diagnosed by searching
logs for an order ID across 3 services — typically 20–40 minutes.

**Instrumented flow:**
1. `OrderService.createOrder()` annotated `@Observed(name="order.saga.start")` — creates root span
2. `OutboxEventPublisher` injects `traceparent` into outbox event before publishing to Kafka
3. `PaymentEventConsumer` extracts `traceparent` from Kafka headers → child span
4. `SagaCompensationService.compensate()` uses the same `traceId` — parent span from compensation event

**Result:** A failed payment shows in Jaeger as a complete tree:
```
[order-service] order.saga.start (200ms)
  ├── [order-service] OutboxEventPublisher.publish (2ms)
  └── [payment-service] payment.charge (185ms)  [ERROR: CARD_DECLINED]
        └── [payment-service] SagaCompensationService.compensate (12ms)
              └── [inventory-service] inventory.release (8ms)
```

The `traceId` appears in logs from all three services. A Prometheus alert fires on
`order.saga.compensation.rate > 0.05` (>5% of orders need compensation). The Grafana exemplar
on that alert links to a representative trace of a declined payment — engineers see the full
saga in one click, reducing MTTR from 40 minutes to under 5 minutes.
