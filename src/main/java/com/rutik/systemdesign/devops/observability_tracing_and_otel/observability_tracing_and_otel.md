# Distributed Tracing & OpenTelemetry

> Phase 6 — Observability & SRE · Difficulty: Advanced

> **Version anchor (2026-12-23).** Current releases: **Jaeger v2.23.0** (2026-11-05), **Grafana Tempo v3.1.2** (2026-12-10) and **OpenTelemetry Collector v0.167.0** (2026-12-09). Specification, OTLP, semantic-convention and SDK versions are pinned in the anchor of [the OpenTelemetry deep dive](opentelemetry_deep_dive.md).

Distributed tracing follows a **single request as it fans out across many services**, stitching the per-service work into one causally-linked tree (a *trace* of *spans*). It answers the question metrics and logs can't: "for *this specific slow request*, where did the 800ms go?" **OpenTelemetry (OTel)** is the vendor-neutral CNCF standard for generating, collecting, and exporting traces (and metrics and logs) — its SDKs instrument code and its **Collector** receives, processes, samples, and exports to backends like Jaeger or Tempo. This module owns the *platform* side: Collector pipelines, sampling strategy, context propagation, and backends; **application instrumentation** (SDK setup, manual spans) lives in [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md).

A trace shows which span was slow. To find the function that used the CPU or memory inside that span, see [Continuous Profiling](../continuous_profiling/continuous_profiling.md).

---

## 1. Concept Overview

A **trace** represents one request's end-to-end journey. It's a tree of **spans**, where each span is a single unit of work (an HTTP handler, a DB query, an RPC) with a start time, duration, status, and attributes. Spans share a `trace_id` and are linked by `parent_span_id`, so the backend can reconstruct the causal tree and timeline. The key data:

- **trace_id** (16 bytes / 32 hex) — identifies the whole request, propagated across every hop.
- **span_id** (8 bytes / 16 hex) — identifies one span; a child span's `parent_span_id` points at its caller.
- **Context propagation** — the trace context travels across service boundaries via headers, standardized by **W3C Trace Context** (`traceparent: 00-<trace_id>-<span_id>-<flags>`).
- **Attributes / events / status** — key/value metadata (`http.request.method`, `db.query.text`), timestamped events, and OK/ERROR status.

**OpenTelemetry** unifies what used to be fragmented (OpenTracing + OpenCensus). It provides: language **SDKs** that produce spans, an **API** to instrument code, the **OTLP** wire protocol (gRPC/HTTP), automatic instrumentation for common libraries, and the **Collector** — a standalone process that receives telemetry, transforms/samples it, and exports to one or many backends. The Collector decouples your apps from any specific backend: apps speak OTLP; the Collector fans out to Jaeger, Tempo, vendor SaaS, etc.

The defining cost problem in tracing is **volume**: capturing every span on every request at high traffic is expensive to transmit and store. **Sampling** decides which traces to keep. **Head sampling** decides at the start of the trace (cheap, simple, but blind to outcome); **tail sampling** buffers complete traces and decides after seeing the whole thing (keep all errors and slow traces, sample the boring fast ones) — far smarter, done in the Collector.

---

## 2. Intuition

> **One-line analogy**: A trace is a UPS tracking number for a request. The package (request) passes through many facilities (services); each scan (span) records where it was, how long it sat there, and whether it got damaged. At the end you see the whole route and instantly spot the facility where it sat for 800ms.

**Mental model**: Metrics tell you the *rate* of slow requests; logs tell you *what* one event said; a trace tells you the *causal waterfall* of one request — service A waited on B, B made three serial DB calls, the third took 750ms. The trace is a flame-graph across the network. The `trace_id` is the thread that ties everything together, including the logs each service emitted.

**Why it matters**: In a microservices system a single user click can touch 20+ services. When p99 latency degrades, metrics say "the checkout flow is slow" but not *which* hop. Tracing localizes the latency or error to a specific span in a specific service for a specific class of request, turning a multi-team guessing game into a precise diagnosis. It's the only pillar that preserves cross-service causality.

**Key insight**: Tracing's value and its cost both scale with volume, and the resolution is **smart sampling in the Collector, not the app**. Tail sampling (decide after seeing the whole trace) keeps every error and every slow trace while discarding the redundant fast successes — you keep ~100% of the *interesting* traces at a fraction of the volume. And the entire architecture only works if **context propagates unbroken**; one service that drops the `traceparent` header severs the trace into disconnected fragments.

---

## 3. Core Principles

1. **One trace per request; spans form a causal tree** linked by `trace_id` + `parent_span_id`.
2. **Context must propagate unbroken** across every hop (W3C `traceparent`); a single non-propagating service breaks the trace.
3. **Instrument once, export anywhere.** Apps emit OTLP; the Collector decouples them from backends.
4. **Sample deliberately.** Head sampling is cheap and blind; tail sampling is smart and keeps errors/slow traces.
5. **Correlate the pillars.** Put `trace_id` in logs and attach exemplars to metrics for one-click pivots.
6. **Semantic conventions matter.** Use OTel's standard attribute names (`http.*`, `db.*`) so backends and queries are portable.
7. **The Collector is a buffer and policy point** — batching, retries, redaction, sampling, and routing live there, not in apps.

---

## 4. Types / Architectures / Strategies

### Deployment patterns for the Collector

| Pattern | Where it runs | Use for |
|---------|---------------|---------|
| Agent (sidecar/DaemonSet) | Next to each app/node | Local batching, low app latency, add resource attrs |
| Gateway (standalone deployment) | Central cluster service | Tail sampling, fan-out, central policy, egress control |
| Agent → Gateway (two-tier) | Both | Standard production layout: agents collect, gateway tail-samples |

### Sampling strategies

| Strategy | Decision point | Pros | Cons |
|----------|---------------|------|------|
| Head (probabilistic) | Trace start (root) | Cheap, simple, consistent | Blind to outcome; may drop the error trace |
| Rate-limiting head | Trace start | Caps spans/sec | Can drop important traces under load |
| Tail | After full trace buffered (Collector) | Keep all errors/slow; sample fast successes | Needs memory to buffer; routing complexity |
| Parent-based | Inherit root's decision | Keeps a trace whole | Only as good as the root decision |

### Backends

| Backend | Storage | Notes |
|---------|---------|-------|
| Jaeger | Cassandra / Elasticsearch / OpenSearch / ClickHouse / Badger | Mature, rich UI, CNCF; v2 is built on the OTel Collector framework and ingests OTLP natively |
| Grafana Tempo | Object storage (S3/GCS) | Cheap (no index beyond trace_id), TraceQL, Grafana-native |
| Zipkin | Cassandra/ES/MySQL | Older, simple |
| Vendor SaaS | managed | Datadog, Honeycomb, New Relic, Grafana Cloud Traces, Splunk Observability, AWS X-Ray |

### Trace backend storage models

The backend choice decides how an engineer finds a trace, and what the bill grows with. The three open-source shapes differ in what they index.

| Shape | Example | What is indexed | How you find a trace | Cost grows with |
|-------|---------|-----------------|----------------------|-----------------|
| Indexed document or wide-row store | Jaeger v2 on Elasticsearch, OpenSearch or Cassandra | Service, operation, tags | Search by tag, then open | Number and cardinality of indexed tags |
| Index-free blocks on object storage | Grafana Tempo | `trace_id`, plus bloom filters and Parquet columns for search | Arrive with a `trace_id` from an exemplar or a log, or scan with TraceQL | Bytes stored; broad searches cost scan time, not index space |
| Columnar SQL store | Jaeger v2 on ClickHouse, or ClickHouse-based tools | Columns you choose, sorted by a key you choose | SQL or a UI over SQL | Bytes stored and the sort-key design |

**Tempo 3.0 changed its write path.** Tempo 3.0 dropped the ingester and compactor. In microservices mode, distributors write spans to Kafka; block-builders read Kafka and write blocks to object storage; live-stores read Kafka and answer queries on recent data. Kafka now gives durability, so Tempo stores one copy (replication factor 1) where the 2.x ingesters kept three. Monolithic mode skips Kafka. A Tempo 3.x cluster therefore needs a Kafka-compatible log as a dependency, which is a capacity and on-call item to plan for. Tempo 3.0 also made TraceQL metrics generally available (see §6).

---

## 5. Architecture Diagrams

**Distributed trace as a span tree (one request)**

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["span A<br/>GET /checkout<br/>820ms total"]) --> B("span B<br/>auth-svc.verify<br/>40ms")
    A --> C("span C<br/>cart-svc.get<br/>120ms")
    A --> D("span D<br/>order-svc.create<br/>610ms · hot path")
    D --> E("span E<br/>db.insert order<br/>30ms")
    D --> F("span F<br/>payment-svc.charge<br/>560ms · the culprit")
    F --> G("span G<br/>db.SELECT x3<br/>N+1 query · 510ms")

    class A io
    class B,C,E train
    class D,F,G lossN
```

*The 820ms request is a causal span tree, not a flat list: `order-svc.create` (610ms) is the hot path, and inside it `payment-svc.charge` (560ms) is the culprit — a 510ms N+1 (`db.SELECT` x3).*

**OTel two-tier collection pipeline**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Apps(["apps<br/>OTel SDK · OTLP"]) -->|"batch +<br/>add resource attrs"| Agent("Agent Collector<br/>DaemonSet/sidecar")
    Agent -->|OTLP| Gateway{"Gateway Collector<br/>tail sampling"}
    Gateway -->|"keep ERROR + latency<br/>over 1s, sample 5% rest"| Backends("Jaeger / Tempo")
    Gateway --> Metrics("metrics<br/>span_metrics")
    Backends -.->|trace_id| UI(["trace UI"])
    UI -.->|trace_id| Logs("logs<br/>Loki/ELK")

    class Apps,UI io
    class Agent,Gateway mathOp
    class Backends,Metrics,Logs base
```

*Agents batch spans and tag resource attributes locally; the gateway tier is where tail sampling actually decides — keep everything ERROR or over 1s, sample 5% of the rest — before fanning out to trace, metric, and log backends that all pivot on `trace_id`.*

**Context propagation (the thing that breaks traces)**

```mermaid
sequenceDiagram
    participant A as service A
    participant B as service B
    participant C as service C

    A->>B: HTTP + traceparent header<br/>00-4bf92f...-00f067aa-01
    Note over B: extracts context,<br/>starts child span,<br/>re-injects header
    B->>C: HTTP + traceparent header<br/>(new span_id, same trace_id)
    Note over B,C: if B forgets to propagate,<br/>C starts a NEW trace -<br/>the trace splits in two (broken)
```

*Every hop must extract and re-inject `traceparent`; the moment one service (here B) skips it, the downstream service starts a brand-new root trace and the original trace splits into disconnected fragments.*

<!-- clip one-client-forgets-the-header -->

---

## 6. How It Works — Detailed Mechanics

### W3C Trace Context — the propagation header

```
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ^  ^                                ^                ^
          version  trace_id (16 bytes)          parent span_id   flags (01 = sampled)

tracestate: vendor1=value,vendor2=value     # optional, vendor-specific
```

Every service must **extract** this header on inbound requests and **inject** it on outbound calls. Auto-instrumentation handles HTTP/gRPC/messaging clients automatically; manual propagation is only needed for custom transports. (SDK/app wiring is owned by [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md).)

### Collector pipeline (receivers → processors → exporters)

```yaml
# otel-collector-config.yaml — the gateway collector doing tail sampling.
receivers:
  otlp:
    protocols:
      grpc: { endpoint: 0.0.0.0:4317 }
      http: { endpoint: 0.0.0.0:4318 }

processors:
  memory_limiter:                 # protect the collector from OOM
    check_interval: 1s
    limit_mib: 4096
    spike_limit_mib: 1024
  attributes/redact:              # strip PII before export
    actions:
      - { key: http.request.header.authorization, action: delete }
      - { key: user.email, action: delete }
  tail_sampling:
    decision_wait: 10s            # buffer the full trace up to 10s before deciding
    num_traces: 100000
    policies:
      - name: errors              # keep ALL traces containing an error
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: slow                # keep ALL traces slower than 1s
        type: latency
        latency: { threshold_ms: 1000 }
      - name: sample-rest         # probabilistically keep 5% of the boring ones
        type: probabilistic
        probabilistic: { sampling_percentage: 5 }

exporters:
  otlp/tempo:
    endpoint: tempo:4317
    tls: { insecure: true }
    sending_queue: { batch: { flush_timeout: 5s, min_size: 1024 } }   # batch spans to reduce export RPCs
  otlp/jaeger: { endpoint: jaeger-collector:4317, tls: { insecure: true } }
  # Jaeger ingests OTLP natively, so there is no Jaeger-specific exporter — it is
  # a second otlp exporter pointed at Jaeger's OTLP/gRPC port. It gets no data until a
  # pipeline names it: exporters: [otlp/tempo, otlp/jaeger]

service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, attributes/redact, tail_sampling]
      exporters: [otlp/tempo]
```

`tail_sampling` must run on the **gateway** (not per-agent), because a complete trace's spans may arrive from many agents — only a central collector that receives all of a trace's spans can decide based on the whole trace. This requires routing all spans of a trace to the same gateway instance (load-balancing exporter by `trace_id`).

<!-- clip half-a-trace-on-each-gateway -->

### What those sampling percentages actually retain

```
head sampling:   kept = total x p
                 errors kept = errors x p          (same blind p)

tail sampling:   kept = errors + (total - errors) x p_rest
                 errors kept = errors              (always 100%)
```

**The idea behind it.** "Head sampling applies one coin flip to every trace alike, so it discards errors at exactly the rate it discards successes; tail sampling splits the population first and only gambles on the half you do not care about."

The whole argument for tail sampling lives in that split. It is not that tail sampling stores less — it usually stores *more* — it is that the stored set is chosen after outcome is known, so retention and diagnostic value stop being the same dial.

| Symbol | What it is |
|--------|------------|
| `total` | Traces produced per day before any sampling |
| `errors` | Traces containing at least one ERROR span — the ones you debug with |
| `p` | Head-sampling probability, applied at the root, blind to outcome |
| `p_rest` | Tail-sampling rate applied only to the boring fast successes |
| `total - errors` | The successful traces, the only population tail sampling gambles on |

**Walk one example.** One million traces a day at the case study's 3% error rate, config values `p = 1%` and `p_rest = 5%`:

```
  total  = 1,000,000
  errors = 1,000,000 x 0.03 =  30,000
  ok     = 1,000,000 - 30,000 = 970,000

  head sampling at p = 1%
    stored      = 1,000,000 x 0.01 = 10,000 traces
    errors kept =    30,000 x 0.01 =    300
    errors LOST =    30,000 -  300 = 29,700   (99% of your evidence)

  tail sampling: keep all errors, 5% of the rest
    stored      = 30,000 + 970,000 x 0.05 = 30,000 + 48,500 = 78,500
    errors kept = 30,000                                      (100%)
    retained    = 78,500 / 1,000,000 = 7.85% of all traces
```

Tail sampling stores `78,500 / 10,000 = 7.85x` more traces than head sampling at 1% — and buys, for that 7.85x, every single one of the 29,700 error traces head sampling threw away. That is the trade the incident in Section 14 lost: the team searched Jaeger for failed checkouts and found almost none, because 1% blind sampling had statistically kept about 300 of 30,000.

**Why `decision_wait` has to exist.** Tail sampling cannot evaluate "did any span error" or "total latency > 1s" until the trace is complete, so the gateway must hold spans in memory until it believes no more are coming — hence `decision_wait: 10s` and the `num_traces: 100000` buffer bound. Drop the wait and you are deciding on a partial trace, which is head sampling wearing a tail-sampling config.

### Head vs tail sampling — why the choice matters

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["trace starts<br/>at the root"]) --> Choice{"sampling<br/>strategy?"}
    Choice -->|"head - decide now,<br/>1% sampled"| HeadDrop("drop ~99%<br/>blind to outcome")
    HeadDrop -.-> Lost("the one error trace<br/>is gone")

    Choice -->|"tail - buffer<br/>the full trace"| Buffer(["decision_wait 10s<br/>buffer all spans"])
    Buffer --> TailRule{"error, or<br/>latency over 1s?"}
    TailRule -->|yes| KeepAll(["keep 100%"])
    TailRule -->|no| Sample5(["sample 5%<br/>of the rest"])

    class Start io
    class Choice,TailRule mathOp
    class HeadDrop,Lost lossN
    class Buffer req
    class KeepAll,Sample5 train
```

*Head sampling gambles at the root — at 1% it discards ~99% of traces, including the rare one that errored. Tail sampling waits for the full trace (`decision_wait: 10s`) before deciding, so it can keep 100% of errors and slow traces while sampling only 5% of the boring successes.*

<!-- clip choose-the-trace-at-the-end -->

```yaml
# BROKEN: head sampling at 1% blindly. The one trace where checkout threw a 500 had a
# 99% chance of being discarded at the root before anyone knew it errored -> you can't debug the incident.
processors:
  probabilistic_sampler:
    sampling_percentage: 1        # decided at trace start, blind to outcome

# FIX: tail sampling keeps 100% of error/slow traces and samples only the fast successes.
#   -> the error trace is ALWAYS kept; volume stays low; debugging is possible.
#   (see tail_sampling policies above)
```

### Generating metrics from spans (span_metrics)

```yaml
# The collector can derive RED metrics (Rate, Errors, Duration) from spans -
# so you get service-level latency histograms without separate instrumentation.
connectors:
  span_metrics:
    histogram: { explicit: { buckets: [100ms, 300ms, 1s, 3s] } }
    dimensions: [ { name: http.request.method }, { name: service.name } ]
# exported as a metric the Prometheus pipeline scrapes -> p99 per service from traces.
```

### Correlating a trace to its logs

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    M(["metric alert<br/>api p99 over 1s"]) -->|jump via exemplar| T{"representative trace<br/>span F payment-svc · 560ms"}
    T -->|copy trace_id| L[("query logs<br/>trace_id = 4bf92f...")]

    class M req
    class T req
    class L base
```

*The three-pillar pivot in three hops: a p99-over-1s alert jumps via exemplar to the representative trace, which localizes the 560ms `payment-svc` span (a DB N+1), whose `trace_id` then filters the logs straight to the failing query.*

This three-pillar pivot is the payoff of putting `trace_id` in logs (see [observability_logging](../observability_logging/observability_logging.md)) and exemplars on metrics (see [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)).

### Investigating with TraceQL

TraceQL selects spans with conditions in braces and joins spansets by their position in the tree. The structural operators always return the spans on the right side: `>>` finds descendants, `>` finds direct children, `<<` finds ancestors, and `~` finds siblings.

```traceql
// Slow Postgres calls anywhere under a failed checkout request
{ resource.service.name = "checkout" && span:status = error } >> { span.db.system = "postgresql" && span:duration > 200ms }

// Whole traces that started at the edge and took more than 2s
{ trace:rootService = "api-gateway" && trace:duration > 2s }

// TraceQL metrics (GA in Tempo 3.0): error rate and p99 per route, computed from stored spans
{ resource.service.name = "payment-svc" && span:status = error } | rate() by (span.http.route)
{ resource.service.name = "payment-svc" } | quantile_over_time(span:duration, .99) by (span.http.route)
```

The `trace:` intrinsics (`trace:duration`, `trace:rootName`, `trace:rootService`) have one value per trace, and Tempo answers them faster than span-level fields. Use them to narrow the search first.

### Metrics computed from sampled traces are biased

TraceQL metrics, and any dashboard built on stored spans, count only what the sampler kept. Tail sampling keeps errors at a different rate from successes, so a ratio computed from stored spans is wrong by design.

```
  Same day as the tail-sampling example above
    true traffic   : 1,000,000 traces, 30,000 errors          true error rate = 3.0%
    stored         : 30,000 errors + 48,500 ok = 78,500 traces

  error rate computed from stored traces
    30,000 / 78,500 = 38.2%                                   12.7x the true rate

  p99 latency from stored traces
    every trace over 1s was kept at 100%, fast ones at 5%     p99 reads far too high
```

Head sampling at a single probability `p` keeps every class at the same rate, so ratios from head-sampled data stay unbiased (with fewer samples). Tail sampling does not. The fix is to compute rates and latency percentiles from data that the sampler never touched: run the `span_metrics` connector in a pipeline that receives every span before `tail_sampling`, or use application metrics. Use the stored traces for what they are good at, which is examples to open, not counts.

<!-- clip stored-traces-report-the-wrong-error-rate -->

### What tail sampling costs on the network

Tail sampling cuts storage, but every span still travels from the agents to the gateway tier. The `loadbalancing` exporter must send all spans of one trace to one gateway replica, so it cannot prefer a replica in the same availability zone as the agent. With replicas spread evenly over three zones, about two of every three spans cross a zone boundary.

```
  Assumptions (replace with your own measurements)
    50,000 spans/s from all agents          500 bytes per span, uncompressed
    3 availability zones, gateways spread evenly  ->  2/3 of spans cross a zone
    AWS cross-AZ transfer: $0.01/GB out + $0.01/GB in = $0.02/GB

  Raw volume agent -> gateway
    50,000 x 500 B          = 25 MB/s
    25 MB/s x 86,400 s      = 2.16 TB/day
    cross-zone share        = 2.16 TB x 2/3 = 1.44 TB/day

  Cost with no compression
    1,440 GB x $0.02        = $28.80/day   ~ $864 per 30 days

  Cost with gzip, assuming a 5x ratio on OTLP protobuf
    1,440 GB / 5 x $0.02    = $5.76/day    ~ $173 per 30 days
```

Two practical points follow. The Collector's `otlp` and `otlphttp` exporters use gzip by default, so a config that sets `compression: none` to save CPU can multiply this line item. And head sampling at the SDK is the only control that reduces this traffic: tail sampling at 5% still moves 100% of spans to the gateway.

### Trace context at the public edge

A parent-based sampler honours the sampled flag in an inbound `traceparent`. On a public endpoint, any client can send `traceparent: 00-<any id>-<any id>-01` on every request and force your platform to record and keep traces at the client's choice of rate, or reuse one `trace_id` to merge thousands of requests into one huge trace. The W3C Trace Context specification lists denial of service against the tracing vendor as a risk and says to protect against abuse of the sampled flag.

```python
# BROKEN: the internet-facing service continues whatever trace the client sends.
ctx = extract(request.headers)              # client controls trace_id and the sampled flag
with tracer.start_as_current_span("edge.request", context=ctx, kind=SpanKind.SERVER):
    handle(request)
```

```python
# FIX: start a new root at the trust boundary and keep the client's context only as a link.
from opentelemetry import trace
from opentelemetry.context import Context
from opentelemetry.propagate import extract
from opentelemetry.trace import Link, SpanKind

inbound = trace.get_current_span(extract(request.headers)).get_span_context()
links = [Link(inbound)] if inbound.is_valid else []
with tracer.start_as_current_span("edge.request", context=Context(),   # empty context = new root
                                  links=links, kind=SpanKind.SERVER):
    handle(request)                         # your sampler, not the client, decides
```

Inside the trust boundary, services continue the trace normally. Do the restart once, at the outermost component you control, and do not forward `tracestate` to external systems, because it can reveal which monitoring vendor and version you run.

### A service mesh does not propagate context for you

Istio and other Envoy-based meshes create a span for each request through the sidecar, so a mesh looks like free tracing. It is not. The sidecar cannot know which outbound call belongs to which inbound request inside your process, so Istio's documentation requires the application to copy the trace headers from each inbound request to every outbound request it causes. Without that, each hop appears as a separate two-span trace.

```python
# BROKEN: app behind an Istio sidecar, no OTel instrumentation, headers not forwarded.
@app.route("/order")
def order():
    r = requests.get("http://payment/charge")    # sidecar sees a new request -> new trace
    return r.text
```

```python
# FIX (minimum): copy the trace headers the mesh uses from inbound to outbound.
TRACE_HEADERS = ["traceparent", "tracestate", "x-request-id",
                 "x-b3-traceid", "x-b3-spanid", "x-b3-parentspanid", "x-b3-sampled", "x-b3-flags"]

@app.route("/order")
def order():
    fwd = {h: request.headers[h] for h in TRACE_HEADERS if h in request.headers}
    r = requests.get("http://payment/charge", headers=fwd)
    return r.text
# Better: OTel auto-instrumentation for the web framework and HTTP client does this
# and also adds the application's own spans between the two sidecar spans.
```

The header set depends on the tracer the mesh uses: Zipkin-style setups need the B3 headers, W3C setups need `traceparent` and `tracestate`. Forwarding all of them is harmless.

### Measuring trace completeness

A broken propagation path does not raise an error. It shows up as traces whose root span is in a service that should never be a root. If only `api-gateway` and the queue consumers receive external work, any other root service marks a break:

```traceql
// Traces that start in a service that should always be called by someone else
{ trace:rootService = "payment-svc" }

// Rate of server spans in traces that started neither at the gateway nor in a queue consumer, per service
{ span:kind = server && trace:rootService !~ "api-gateway|.*-consumer" } | rate() by (resource.service.name)
```

Track the second query per service and alert when it rises after a deploy. A service that appears there for the first time has usually changed its HTTP client, thread pool or message library. The in-process causes and the queue cases are covered in [the OpenTelemetry deep dive](opentelemetry_deep_dive.md).

---

## 7. Real-World Examples

- **Google Dapper**: the 2010 paper that originated production distributed tracing; OpenTelemetry's span model descends from it and from Twitter's Zipkin / Uber's Jaeger lineage.
- **Uber Jaeger**: built to trace requests across thousands of microservices; the canonical open-source tracing backend, donated to CNCF.
- **Grafana Tempo**: stores traces in object storage indexed only by `trace_id` (plus TraceQL search), making trace retention cheap at massive scale — adopters keep far more traces for far less money than index-heavy backends.
- **OpenTelemetry adoption**: a graduated CNCF project and the second most active after Kubernetes; major vendors (Datadog, Honeycomb, AWS, Splunk) accept OTLP, so teams instrument once and switch backends without re-instrumenting.
- **Tail sampling at high-traffic shops**: companies serving millions of req/s run gateway Collectors with `trace_id`-aware load balancing so all spans of a trace reach the same collector, then tail-sample to keep all errors and ~1–5% of successes.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Sampling | Head (at root) | Tail (after full trace) | Cost/simplicity vs keeping all errors/slow |
| Collector topology | Agent only | Agent + Gateway | Simplicity vs central policy/tail sampling |
| Backend | Jaeger (indexed) | Tempo (object store) | Rich search vs cheap retention |
| Instrumentation | Auto | Manual spans | Coverage/speed vs control/detail |
| Export | Direct to backend | Via Collector | Coupling vs decoupling/buffering |
| Metrics source | Separate instrumentation | span_metrics from traces | Accuracy vs fewer moving parts |
| Vendor | OSS (Jaeger/Tempo) | SaaS (Datadog/Honeycomb) | Cost/control vs managed convenience |

---

## 9. When to Use / When NOT to Use

**Use distributed tracing when:** you run microservices or any multi-hop request path, you need to localize latency or errors to a specific service/span, or you're debugging cross-service issues that metrics ("something is slow") and logs (single-service detail) can't resolve. Adopt OpenTelemetry so instrumentation is portable across backends.

**Reconsider / scope it down when:** you run a monolith with no meaningful internal fan-out (tracing adds overhead for little cross-service insight — profiling may serve you better); you can't afford to propagate context everywhere (a broken trace is worse than none); or you try to keep 100% of traces at high volume (cost explodes — use tail sampling). Tracing is for *causality across services per request*, not for aggregate trends (metrics) or per-event search (logs); use all three together, each for its strength.

---

## 10. Common Pitfalls

**Pitfall 1 — Broken context propagation splits the trace.**

```python
# BROKEN: a service makes an outbound call with a raw client that doesn't inject traceparent.
resp = raw_socket_call(downstream_url, payload)   # no trace context forwarded
#  -> the downstream service starts a NEW root trace -> the trace splits into two fragments,
#     and the cross-service latency you wanted to see is invisible.
```

```python
# FIX: use instrumented clients (auto-inject) or manually inject the context.
from opentelemetry.propagate import inject
headers = {}
inject(headers)                       # adds traceparent (+ tracestate)
resp = http_client.post(downstream_url, json=payload, headers=headers)
#  -> downstream extracts context, continues the SAME trace.
```

**Pitfall 2 — Head-sampling away the errors.** Probabilistic head sampling at 1% decides at the root, blind to outcome, so the rare trace that actually errored is almost certainly discarded — you have nothing to debug during the incident. FIX: use tail sampling in the gateway Collector to keep 100% of error and slow traces and sample only the boring successes.

**Pitfall 3 — Tail sampling on per-node agents.** Configuring `tail_sampling` on DaemonSet agents fails because a trace's spans are spread across many nodes; no single agent sees the whole trace, so latency/error decisions are wrong. FIX: tail-sample only on a gateway tier, and route all spans of a given `trace_id` to the same gateway instance via a load-balancing exporter keyed on `trace_id`.

**Pitfall 4 — Leaking PII into span attributes.** Putting full request bodies, auth headers, emails, or SQL with literal values into span attributes leaks sensitive data into a long-retained, widely-readable trace store. FIX: redact in the Collector (`attributes` processor `delete`), follow OTel semantic conventions for what to capture, and never attach raw payloads/secrets to spans.

**Pitfall 5: Expecting the service mesh to stitch traces.** A team turns on Istio tracing and sees a span for every hop, but each trace has two spans: the inbound sidecar span and one outbound call. The application never copied `traceparent` or the B3 headers from its inbound request to its outbound requests, and the sidecar cannot do it for the app. FIX: add OTel instrumentation to the app, or at minimum forward the trace headers (see §6).

**Pitfall 6: Trusting `traceparent` from the internet.** A public API continues any inbound trace. A scraper sends `-01` (sampled) on every request, a parent-based sampler obeys, and trace ingest grows by the scraper's request rate. Another client reuses one `trace_id`, and one trace grows to millions of spans that no UI can open. FIX: start a new root span at the edge and keep the inbound context as a span link.

**Pitfall 7: Dashboards built on tail-sampled spans.** An SLO panel computes error rate with TraceQL metrics over stored traces and shows 38% during a normal day, because errors are kept at 100% and successes at 5%. The on-call engineer pages a team for a fault that does not exist. FIX: compute rates and percentiles from `span_metrics` placed before `tail_sampling`, or from application metrics; use stored traces only as examples.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| OpenTelemetry SDK/API | Generate spans/metrics/logs; auto + manual instrumentation |
| OTLP | Vendor-neutral wire protocol (gRPC/HTTP) for telemetry |
| OpenTelemetry Collector | Receive/process/sample/export; gateway + agent tiers |
| Jaeger | Trace backend + UI; v2 runs on the OTel Collector framework, storage in Cassandra/Elasticsearch/OpenSearch/ClickHouse |
| Grafana Tempo | Object-storage trace backend, TraceQL, cheap retention |
| Zipkin | Older trace backend |
| W3C Trace Context | Standard propagation headers (`traceparent`/`tracestate`) |
| span_metrics | Derive RED metrics from spans; connector type, renamed from the now-deprecated `spanmetrics` |
| AWS X-Ray / Datadog / Honeycomb / Grafana Cloud | Managed tracing backends (OTLP-compatible) |
| Grafana | Unified trace/metric/log correlation UI |
| TraceQL | Tempo's query language: span conditions, structural operators (`>>`, `>`, `<<`, `~`), and TraceQL metrics (`rate()`, `quantile_over_time()`) |
| ClickHouse | Columnar store used as a Jaeger v2 backend and by ClickHouse-based tracing tools; SQL over span columns |
| Istio / Envoy | Emit a span per proxied request; the application must still forward trace headers |

---

## 12. Interview Questions with Answers

**Q: What is a trace, a span, and how are they linked?**
**Short:** A trace is one request's full journey across services; a span is one unit of work within it, linked to its parent by a shared `trace_id` and `parent_span_id`.

A trace is one request's end-to-end journey across services; a span is a single unit of work within it (an HTTP handler, a DB query) with a start time, duration, status, and attributes. All spans in a trace share a `trace_id`, and each child span carries a `parent_span_id` pointing at the span that caused it, so the backend reconstructs a causal tree and timeline. That tree is what lets you see which hop consumed the latency for a specific request.

**Q: What problem does tracing solve that metrics and logs cannot?**
**Short:** Tracing preserves cross-service causality, showing exactly which span in which service caused a request's latency or error, unlike metrics or logs alone.

Tracing preserves cross-service causality for a single request: metrics tell you the *rate* of slow requests and logs tell you what one service said, but neither shows that service A's slowness was caused by service F's N+1 query three hops down. In a 20-service request path, tracing localizes the latency or error to a specific span in a specific service, turning a multi-team guessing game into a precise diagnosis. It's the only pillar that answers "where did the time go for *this* request."

**Q: What is OpenTelemetry and why did it win?**
**Short:** OpenTelemetry is the CNCF vendor-neutral telemetry standard that won by merging OpenTracing and OpenCensus and letting you instrument once and export anywhere.

OpenTelemetry is the CNCF vendor-neutral standard for generating and collecting telemetry — SDKs/API for instrumentation, the OTLP wire protocol, semantic conventions, and the Collector. It won by merging the previously competing OpenTracing and OpenCensus efforts and by being backend-agnostic: you instrument once and export to Jaeger, Tempo, or any vendor that accepts OTLP, so you're never locked in. That decoupling (instrument once, export anywhere) is its central value proposition.

**Q: Explain head sampling vs tail sampling and the tradeoff.**
**Short:** Head sampling decides at the trace's start and is cheap but blind to outcome; tail sampling decides after seeing the whole trace, keeping all errors and slow ones.

Head sampling decides whether to keep a trace at its start (the root), so it's cheap and simple but blind to outcome — it can discard the one trace that errored. Tail sampling buffers the complete trace and decides after seeing everything, so you can keep 100% of error and slow traces while sampling only the boring fast successes. The tradeoff is that tail sampling needs memory to buffer traces and a gateway tier that receives all of a trace's spans, but it's far smarter for debugging incidents.

**Q: Why must tail sampling run on a gateway, not on per-node agents?**
**Short:** A single agent only sees a fragment of a trace's spans, so tail sampling must run on a central gateway that receives every span via `trace_id`-keyed routing.

A single trace's spans are produced across many nodes/services, so any one DaemonSet agent sees only a fragment and can't evaluate trace-wide conditions like "did any span error" or "total latency > 1s." Tail sampling therefore runs on a central gateway tier that receives all spans of a trace, which requires routing every span with the same `trace_id` to the same gateway instance via a load-balancing exporter keyed on `trace_id`. Otherwise the sampling decision is made on incomplete data and is wrong.

**Q: How does context propagation work and what breaks it?**
**Short:** Trace context travels in the W3C `traceparent` header across service calls; a non-instrumented client that drops the header starts a disconnected new root trace.

The trace context (trace_id, current span_id, sampling flag) travels across service boundaries in the W3C `traceparent` header; each service extracts it on inbound requests and injects it on outbound calls so children link to parents. It breaks when a service uses a non-instrumented client or custom transport that drops the header — the downstream service then starts a brand-new root trace, splitting one logical request into disconnected fragments. The fix is instrumented clients or manual `inject`/`extract`, verified end-to-end.

**Q: If you run Istio, do you still need to propagate trace headers in your application?**
**Short:** Yes: the sidecar creates spans but cannot link an outbound call to the inbound request that caused it, so the app must forward `traceparent` or the B3 headers.

Yes. The Envoy sidecar creates a span for each request it proxies, but it sees the inbound request and the outbound call as two unrelated connections, because the link between them exists only inside your process. Istio's documentation therefore requires each application to copy the trace headers from every inbound request to all outbound requests it triggers: `traceparent` and `tracestate` for W3C, or the `x-b3-*` set for Zipkin-style setups. Without that, every hop is a separate short trace and the service map has no depth. OTel auto-instrumentation for the web framework and HTTP client does the forwarding and adds the application's own spans, so it is the better fix than hand-copying headers.

**Q: What does the OpenTelemetry Collector do and why use it instead of exporting directly?**
**Short:** The Collector decouples instrumentation from any backend, centralizes sampling and redaction policy, and buffers/retries so a backend outage doesn't block services.

The Collector is a standalone process with a receivers → processors → exporters pipeline that receives OTLP, then batches, redacts, samples, and exports to one or more backends. Using it instead of exporting directly from apps decouples your code from any specific backend (switch Jaeger→Tempo with zero app changes), centralizes policy (sampling, PII redaction), and provides buffering/retries so a backend outage doesn't block your services. It's the policy and resilience layer of the tracing platform.

**Q: How do you correlate a trace with logs and metrics?**
**Short:** Inject `trace_id` into every log line and attach exemplars to latency histograms, so a metric alert leads to a representative trace and then its exact logs.

Inject the `trace_id` into every log line so you can jump from a span to the exact logs that request emitted, and attach exemplars to latency histograms so a metric spike links to a representative trace. The workflow is: a metric alert points at a service, you open a representative trace to find the slow/failing span, then query logs by that `trace_id` for the precise error and payload. This three-pillar pivot is the core value of unified observability.

**Q: What are OTel semantic conventions and why follow them?**
**Short:** Semantic conventions are OTel's standardized attribute names, like `http.request.method` and `db.query.text`, keeping telemetry portable across languages and vendors.

Semantic conventions are OpenTelemetry's standardized attribute names and structures — `http.request.method`, `db.system.name`, `db.query.text`, `service.name` — so telemetry is consistent regardless of language or library. Following them means backends, dashboards, and queries are portable and auto-instrumentation produces uniform data you can build generic alerts and span-metrics on. Inventing your own attribute names fragments your data and breaks vendor/tooling integrations.

**Q: How can you get latency metrics without instrumenting metrics separately?**
**Short:** The Collector's span_metrics connector derives RED metrics — rate, errors, duration — directly from spans, giving per-service latency and error rates for free.

The Collector's `span_metrics` connector — the type was renamed from `spanmetrics`, which survives only as a deprecated alias — derives RED metrics (Rate, Errors, Duration histograms) from the spans flowing through it, dimensioned by service and operation. You then scrape those as Prometheus metrics, getting per-service p50/p99 latency and error rates "for free" from your traces with one fewer instrumentation path to maintain. The tradeoff is the metrics are only as complete as your sampled spans, so combine with head/tail sampling awareness or use a pre-sampling tap.

**Q: Why is an error rate computed from tail-sampled traces wrong?**
**Short:** Tail sampling keeps errors at 100% and successes at a few percent, so stored traces over-represent errors; a 3% true error rate can read as 38% in stored data.

Tail sampling keeps different classes of trace at different rates, so any ratio over stored traces is biased. With 1,000,000 traces, 3% errors, and a policy that keeps all errors plus 5% of the rest, the store holds 30,000 errors and 48,500 successes, so the stored error rate is 30,000 / 78,500 = 38.2% against a true 3%. Latency percentiles are skewed upward the same way, because every slow trace was kept. Head sampling at one probability keeps every class at the same rate, so its ratios stay unbiased. The fix is to compute rates and percentiles from data the sampler never touched, such as a `span_metrics` connector placed before `tail_sampling`, and to use stored traces only as examples to open.

**Q: What's the difference between Jaeger and Tempo?**
**Short:** Jaeger indexes traces in Cassandra or Elasticsearch for rich attribute search; Tempo stores traces cheaply in object storage indexed mainly by `trace_id`.

Jaeger is a mature CNCF backend that indexes traces in Cassandra or Elasticsearch, giving rich search by service/operation/tags at the cost of running and storing those indexes. Tempo stores traces in cheap object storage (S3/GCS) indexed essentially only by `trace_id` (plus TraceQL search), trading some search richness for dramatically lower storage cost and operational simplicity. Choose Jaeger for rich attribute search, Tempo for cheap retention at scale where you usually arrive with a `trace_id` from a metric/log pivot.

**Q: Should an internet-facing service continue the trace in an inbound `traceparent` header?**
**Short:** No: a client can force the sampled flag or reuse a trace ID, so start a new root at the edge and keep the client's context only as a span link.

No. A parent-based sampler obeys the sampled flag in the inbound header, so any client can force your platform to record and store traces at the rate it chooses, and a client that reuses one `trace_id` can merge millions of requests into one trace that no UI can load. The W3C Trace Context specification lists denial of service against the tracing system as a risk for this reason. Start a new root span at the outermost component you control, pass an empty context so your own sampler decides, and attach the inbound span context as a link so a partner can still correlate. Also stop sending `tracestate` to external systems, because it can reveal your monitoring vendor and version.

**Q: How do you detect broken context propagation across a fleet before an incident does?**
**Short:** Query for traces whose root span is in a service that should never be a root, such as an internal payment service, and alert when that rate rises after a deploy.

A broken propagation path raises no error, so measure its effect: traces that start in the wrong place. If only the API gateway and queue consumers receive external work, a trace rooted in `payment-svc` means something upstream dropped the context. In Tempo this is `{ trace:rootService = "payment-svc" }` for examples, and `{ span:kind = server && trace:rootService !~ "api-gateway|.*-consumer" } | rate() by (resource.service.name)` as a per-service rate you can graph and alert on. A service that appears in that rate for the first time after a deploy has usually changed its HTTP client, executor, or message library. Add the check to the release dashboard so a regression is found the same day, not during the next incident.

**Q: What overhead does tracing add and how do you keep it low?**
**Short:** Tracing overhead comes from per-span CPU, export network cost, and backend storage; keep it low with sampling, batched exports, and an offloading agent tier.

Instrumentation adds per-span CPU/memory and the network cost of exporting spans, plus storage on the backend — all scaling with request volume. Keep it low by sampling (tail sampling keeps errors/slow but discards most successes), batching exports in the Collector, running an agent tier to offload export work from the app, and avoiding excessive manual spans on hot loops. Done right, overhead is a small single-digit percentage while you still keep 100% of the diagnostically valuable traces.

**Q: Tail sampling cut your trace storage by 90%. Why did your network bill not move?**
**Short:** Tail sampling decides at the gateway, so agents still send 100% of spans there, and trace-ID routing sends about two thirds of them across availability zones.

Tail sampling decides after the gateway has received the whole trace, so every span still travels from the agents to the gateway tier. The `loadbalancing` exporter must route all spans of one trace to one replica, so it cannot keep traffic inside the agent's availability zone; with replicas over three zones, about two thirds of spans cross a zone. At 50,000 spans/s and 500 bytes per span that is 1.44 TB/day across zones, about $864 per 30 days at AWS's $0.01/GB charged on each side, or about $173 with a 5x gzip ratio. Keep the exporters' default gzip compression on, and add head sampling at the SDK if this traffic is the problem, because head sampling is the only control that reduces spans before they leave the node.

**Q: What are the Collector's three deployment patterns, and which is the standard production layout?**
**Short:** The standard layout is agent-to-gateway two-tier: per-node agents batch and tag locally, then forward to a central gateway that owns tail sampling.

The three patterns are agent (sidecar/DaemonSet), gateway (central deployment), and agent-to-gateway two-tier, which is the standard production layout. Agents run next to each app or node for local batching and low-latency resource-attribute tagging; the gateway is a standalone deployment that owns tail sampling, fan-out, and central policy. Production systems combine both: agents forward everything to a gateway tier via a load-balancing exporter keyed on `trace_id`, because only a component that receives all of a trace's spans can tail-sample correctly. Running agents alone forces you into head sampling, since no single per-node agent ever sees a complete trace.

**Q: What do `memory_limiter` and batching do in a Collector pipeline, and why does their order matter?**
**Short:** `memory_limiter` must run first to shed load before OOM, while batching comes last, in the exporter `sending_queue`, to group spans into fewer, larger exports.

`memory_limiter` protects the Collector from OOM by shedding data once memory exceeds a threshold, while `sending_queue.batch` on the exporter groups spans into larger exports to cut the number of RPCs. It replaces the `batch` processor, which is deprecated since Collector v0.167.0. In the example config, `memory_limiter` runs first with a 4096 MiB limit, a 1024 MiB spike allowance, and a 1s check interval, so it can shed load before any expensive processor spends CPU on spans; batching runs last, inside the exporter, with a 5s flush timeout and a minimum batch of 1024 spans. Placing `memory_limiter` first is deliberate — it must gate incoming data before `attributes`/redact or `tail_sampling` process spans that would be dropped anyway. Getting the order wrong lets a traffic spike OOM the Collector before the safety valve engages.

**Q: How do you prevent PII from leaking into trace spans?**
**Short:** Strip sensitive fields like auth headers and emails in the Collector's `attributes` processor before export, since traces land in a widely-readable store.

Strip sensitive fields in the Collector's `attributes` processor before export, since spans land in a long-retained, widely-readable trace store. The example pipeline deletes `http.request.header.authorization` and `user.email` via `action: delete` in an `attributes/redact` stage that runs before sampling and export. This redaction is a backstop, not a substitute for careful instrumentation — apps should never attach raw request bodies, auth headers, or literal SQL values as span attributes in the first place. Follow OTel semantic conventions for what's safe to capture so redaction rules stay predictable across services.

**Q: How does AWS X-Ray fit into an OpenTelemetry-based tracing setup?**
**Short:** AWS X-Ray is an OTLP-compatible managed backend, so switching to it from Jaeger or Tempo is just an exporter-config change, not a re-instrumentation effort.

AWS X-Ray is a managed, OTLP-compatible tracing backend, so apps can export standard OTel spans to it through the Collector without vendor-specific SDKs. You add an X-Ray exporter to the same Collector pipeline used for Jaeger or Tempo, so adding or switching to X-Ray is an exporter-config change, not a re-instrumentation effort. X-Ray also integrates natively with Lambda, API Gateway, and ECS/EKS, auto-adding trace headers at the platform level, which can fill gaps in manual instrumentation for AWS-managed compute. Choose X-Ray for tight AWS-service integration with no backend to operate yourself, and Tempo/Jaeger when you need the same OSS backend across clouds or on-prem.

---

## 13. Best Practices

- **Adopt OpenTelemetry + OTLP** so instrumentation is portable; route through a Collector, not direct to a backend.
- **Tail-sample in a gateway tier** to keep 100% of error/slow traces while sampling successes; route by `trace_id`.
- **Verify context propagates end-to-end;** use instrumented clients and test that one trace spans all hops.
- **Follow semantic conventions** (`http.*`, `db.*`, `service.name`) for portable, queryable telemetry.
- **Inject `trace_id` into logs and attach exemplars to metrics** for one-click three-pillar pivots.
- **Redact PII/secrets in the Collector** (`attributes` delete); never attach raw bodies/headers to spans.
- **Derive RED metrics with `span_metrics`** to reduce duplicate instrumentation, and place it before `tail_sampling` so rates are unbiased.
- **Restart the trace at the public edge** and keep the inbound context as a link.
- **Forward trace headers in the app even behind a mesh;** the sidecar cannot do it.
- **Alert on traces rooted in internal services** to catch broken propagation after a deploy.
- **Keep app instrumentation conventions** consistent (see [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md)).

---

## 14. Case Study

### Scenario: Checkout p99 doubles, and 1% head sampling means the error traces are gone

An e-commerce platform with 18 microservices sees checkout p99 jump from 400ms to 1.2s, and the 5xx rate on `/checkout` climbs to 3%. The team has OTel SDKs but exports directly to Jaeger with 1% probabilistic head sampling. When they search Jaeger for failed checkouts, almost none exist — the 1% root-level sampling discarded ~99% of the error traces. Worse, one service (`order-svc`) calls `payment-svc` with a hand-rolled HTTP client that drops `traceparent`, so traces split there and the `payment-svc` spans never link to the checkout trace.

```mermaid
xychart-beta
    title "Checkout p99 latency through the incident (ms)"
    x-axis [Baseline, Incident, "After fix"]
    y-axis "p99 latency (ms)" 0 --> 1300
    bar [400, 1200, 420]
```

*Checkout p99 held at a healthy 400ms baseline, spiked to 1.2s once the incident hit, and settled back to ~420ms only after both the broken propagation and the N+1 query were fixed — 1% head sampling alone would never have surfaced which query to fix.*

```python
# BROKEN 1: non-propagating client splits the trace.
resp = legacy_http.post(f"{payment_url}/charge", json=charge)     # no traceparent injected
# BROKEN 2 (config): 1% head sampling discards the error traces before anyone sees them.
#   processors: { probabilistic_sampler: { sampling_percentage: 1 } }
```

```python
# FIX 1: propagate context on every outbound call.
from opentelemetry.propagate import inject
hdrs = {}; inject(hdrs)
resp = http_client.post(f"{payment_url}/charge", json=charge, headers=hdrs)   # same trace continues
```

```yaml
# FIX 2: route through a gateway Collector with tail sampling (keep all errors/slow).
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, attributes/redact, tail_sampling]
      exporters: [otlp/tempo]
processors:
  tail_sampling:
    decision_wait: 10s
    policies:
      - { name: errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: slow,   type: latency,     latency: { threshold_ms: 1000 } }
      - { name: rest,   type: probabilistic, probabilistic: { sampling_percentage: 5 } }
```

With propagation fixed, the checkout traces became whole again and immediately showed the waterfall: `payment-svc` span took 900ms, inside which a `db.SELECT` ran three times serially (an N+1). Tail sampling now kept 100% of the 5xx and >1s traces, so the team could open a representative failing trace, copy its `trace_id`, and pull the exact SQL from `payment-svc` logs (`{app="payment-svc"} | json | trace_id="4bf92f..."`). The root cause was a missing batch fetch in the payment path; fixing the N+1 dropped p99 back to ~420ms.

**Outcome:** propagation fixes reconnected the traces, tail sampling guaranteed the error traces were always retained (all errors plus 5% of the rest is about 8% of the volume, and the slow traces come on top), and the `trace_id`-to-logs pivot localized the bug to one query in one service within minutes instead of a multi-team day-long hunt. The team standardized on instrumented clients and a gateway Collector across all 18 services.

**Discussion questions:**
1. Why did 1% head sampling make the incident undebuggable, and how does tail sampling fix it without exploding volume?
2. How does a single non-propagating service break tracing for everything downstream of it?
3. Walk through the metric → trace → log pivot that localized the N+1 query.

---

**Cross-references:** [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md) (RED metrics, exemplars linking metrics→traces), [observability_logging](../observability_logging/observability_logging.md) (correlate via `trace_id`; where high-cardinality detail lives), [visualization_and_alerting](../visualization_and_alerting/visualization_and_alerting.md) (Grafana trace/metric/log correlation UI), [service mesh — ../../backend/service_mesh_and_service_discovery](../../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) (sidecars can auto-generate spans), [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md) (application instrumentation, SDK setup, manual spans — owned there), [microservices — ../../backend/microservices_fundamentals](../../backend/microservices_fundamentals/microservices_fundamentals.md) (the fan-out tracing illuminates).
