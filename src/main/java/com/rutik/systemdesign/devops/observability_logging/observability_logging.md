# Logging & Log Aggregation

> Phase 6 — Observability & SRE · Difficulty: Intermediate

> **Version anchor (2026-11-25).** Current releases: **Loki v3.7.10** (2026-11-13; Loki 4.0 is still a release candidate, so nothing here assumes it), **Fluent Bit v5.2.1** (2026-11-25), **Fluentd v1.20.1** (2026-10-26) and **Vector v0.62.0** (2026-11-16).

Logs are the **per-event, high-cardinality record of what a system did** — the pillar you reach for when metrics tell you *that* something broke and you need to know *exactly what and why*. Log aggregation collects logs from thousands of ephemeral containers into a central, searchable store. This module covers the two dominant architectures (index-everything EFK/ELK vs. label-and-store Loki), structured logging, parsing pipelines, and the retention/sampling discipline that keeps logging from bankrupting you.

---

## 1. Concept Overview

A log is a timestamped, often-textual record of a discrete event: a request served, an exception thrown, a config reloaded. In a distributed system running hundreds of ephemeral pods, you can't `ssh` and `tail` — pods die and their local logs vanish. **Log aggregation** ships every log line off-host to a central, durable, searchable store so you can query across the whole fleet.

A logging pipeline has four stages:

1. **Emit** — applications write **structured logs** (JSON key/value), ideally to `stdout`/`stderr` (the 12-factor convention) so the platform captures them.
2. **Collect** — a node-level agent (Fluent Bit, Fluentd, Vector, Grafana Alloy, Filebeat) tails container log files, adds metadata (pod, namespace, node), and forwards.
3. **Process/parse** — parse unstructured lines into fields, enrich with labels, redact secrets/PII, drop/sample noise.
4. **Store + query** — an index/store (Elasticsearch/OpenSearch, Loki, ClickHouse, cloud log services) supports full-text or label-scoped search and retention.

Two architectural philosophies dominate. **EFK/ELK** (Elasticsearch + Fluent + Kibana) indexes the *full text* of every log, enabling powerful arbitrary search at high storage/compute cost. **Loki** indexes only a small set of *labels* (like Prometheus) and stores the log body compressed in object storage, then brute-force greps within a label-scoped time slice — far cheaper, with search constrained to label selectors plus regex.

The defining economic fact: logs are the most expensive observability pillar per unit of insight. Ingest scales linearly with traffic, indexing multiplies storage, and full-text indexes are RAM-hungry. **Retention, sampling, and what-you-index are cost-control decisions, not afterthoughts.**

---

## 2. Intuition

> **One-line analogy**: Metrics are the gauges on your car's dashboard (constant, cheap, "engine temp is rising"); logs are the black-box flight recorder (every event, expensive to store, indispensable when you need to reconstruct exactly what happened in the seconds before the crash).

**Mental model**: Think of logs as an append-only event stream flowing from many sources into one river. A collector is a pump on each machine; a parser turns muddy text into clean fields; the store is a reservoir you can search. EFK builds a full search index over the whole reservoir (find anything, pay for it); Loki just tags each bucket with labels and lets you grep within the tagged buckets you select (cheap, but you must know roughly where to look).

**Why it matters**: When a metric or trace points you at a failing service, logs are where the actual error message, stack trace, and offending payload live. They carry the high-cardinality detail (user IDs, request IDs, exact SQL) that you deliberately keep *out* of metrics (see [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)). Without aggregation, that evidence dies with the pod.

**Key insight**: The decision that dominates a logging system's cost and usability is **what you index versus what you merely store**. Index everything (ELK) and you get omnipotent search but a bill that scales with log volume and a cluster that needs babysitting. Index only labels (Loki) and you slash cost dramatically but trade away free-text-across-everything search. Pick deliberately, and pair logging with a `trace_id` so logs, metrics, and traces correlate.

---

## 3. Core Principles

1. **Structured over unstructured.** Emit JSON with consistent field names; structured logs are queryable without fragile regex parsing.
2. **Log to stdout/stderr; let the platform collect.** Apps shouldn't manage files, rotation, or shipping (12-factor).
3. **Index what you query, store the rest.** Indexing is the cost; minimize the indexed surface (labels) and compress the bodies.
4. **Correlate via IDs.** Inject `trace_id`/`span_id` into every log line so you can pivot logs ↔ traces ↔ metrics.
5. **Retention and sampling are first-class.** Tier hot/warm/cold, set TTLs, sample chatty success logs; keep all errors.
6. **Levels mean something.** ERROR = actionable failure, WARN = degraded, INFO = milestones, DEBUG = off in prod by default.
7. **Never log secrets/PII.** Redact at the source and in the pipeline; logs are widely accessible and long-lived.

---

## 4. Types / Architectures / Strategies

### Architecture comparison

| Dimension | EFK / ELK | Loki | ClickHouse-based |
|-----------|-----------|------|------------------|
| Indexing | Full-text (inverted index) | Labels only | Columnar, optional indexes |
| Storage cost | High (index ~= data size) | Low (compressed in object store) | Low–medium |
| Search power | Arbitrary full-text, fast | Label selector + regex grep | SQL, very fast aggregations |
| Operational load | High (ES cluster, shards, JVM heap) | Low–medium | Medium |
| Best for | Rich ad-hoc search, security/SIEM | High-volume, cost-sensitive, k8s | Analytics at scale |

### Collector options

| Collector | Notes |
|-----------|-------|
| Fluent Bit | Lightweight C agent (~1 vCPU low RAM), DaemonSet default; great for k8s node collection |
| Fluentd | Ruby, plugin-rich, heavier; aggregator tier |
| Vector | Rust, fast, vendor-neutral transforms (VRL), good routing/sampling |
| Grafana Alloy | Loki-native collector, label-centric; also an OTLP receiver and Prometheus scraper, so one agent covers all three signals |
| Filebeat | Elastic's lightweight shipper into ELK |

### Logging strategies

| Strategy | Purpose |
|----------|---------|
| Sidecar | Per-pod log shipper (when DaemonSet can't see the source) |
| DaemonSet (node agent) | One collector per node tails all container logs — the standard k8s pattern |
| Direct-to-backend | App ships logs over the network (couples app to backend; avoid) |
| Aggregator tier | Node agents -> central Fluentd/Vector -> backend (buffering, transform, fan-out) |

### Loki deployment modes

Every Loki component ships in one binary; the `-target` flag picks which ones a process runs.

| Mode | `-target` | Fits | Notes |
|------|-----------|------|-------|
| Monolithic | `all` | experiments and small volume, up to about 20 GB/day per Grafana's docs | one process runs every component. HA monolithic runs 3 or more `all` replicas with a shared object store, memberlist rings and `replication_factor: 3`; Grafana names it, with Distributed, as the move off SSD |
| Distributed (microservices) | one component per process: `distributor`, `ingester`, `querier`, `query-frontend`, `compactor` and others | production at large volume | most efficient and most complex; built for Kubernetes |
| Simple Scalable (SSD) | `write`, `read`, `backend` | do not choose it for a new install | deprecated in 3.x; Grafana's notice says Loki 4.0 will not start with these targets or `-legacy-read-mode` |

The Loki Helm chart still defaults to `deploymentMode: SimpleScalable`, so a default `helm install` lands on the deprecated mode. Set `deploymentMode: SingleBinary` or `Distributed` explicitly; to move an existing install, the chart's `SimpleScalable<->Distributed` value is its migration mode between the two.

---

## 5. Architecture Diagrams

**Kubernetes node-agent log pipeline (DaemonSet)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Pods<br/>stdout / stderr"]) --> B("Node log files<br/>/var/log/containers/*.log")
    B --> C("Fluent Bit / Vector<br/>DaemonSet: tail + enrich")
    C --> D("Parse JSON, enrich,<br/>redact PII, sample")
    D --> E
    E@{ icon: "logos:elasticsearch", form: "square", label: "Elasticsearch /<br/>OpenSearch + Kibana", pos: "b", h: 44 }
    D --> F[("Loki<br/>label index + S3 chunks + Grafana")]
    E --> G(["Alerts / dashboards / search"])
    F --> G
    G -.->|"trace_id"| H
    H@{ icon: "simple-icons:jaeger", form: "square", label: "Tempo / Jaeger", pos: "b", h: 44 }

    class A io
    class B req
    class C mathOp
    class D mathOp
    class F base
    class G io
```

*Every pod's stdout/stderr is tailed by a node-level DaemonSet, parsed and enriched once, then fanned out to whichever backend a team chose — dashboards and alerts pivot back to a trace via the shared `trace_id`.*

**EFK vs Loki storage shape**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph EFK["EFK: index everything"]
        E1(["Log line"]) -->|"inverted index<br/>over every term"| E2("Fast any-term search<br/>big storage cost")
    end

    subgraph LOKI["Loki: index labels only"]
        L1(["Labels: app, ns, level"]) --> L2("Tiny index")
        L2 --> L3
        L3@{ icon: "logos:aws-s3", form: "square", label: "S3<br/>compressed chunk", pos: "b", h: 44 }
        L3 -.->|"grep in window"| L4("Label + time<br/>scoped search")
    end

    class E1 io
    class E2 lossN
    class L1 io
    class L2 base
    class L4 train
```

*EFK pays for arbitrary any-term search by inverted-indexing every log line; Loki indexes only a handful of labels and greps compressed chunks within a label-and-time window, compressing bodies roughly 10x instead of indexing every term.*

**Retention tiering (cost control)**

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    state "Hot (0-7d)<br/>SSD, fully indexed ~$$$" as Hot
    state "Warm (7-30d)<br/>cheaper, slower queries ~$$" as Warm
    state "Cold (30-365d)<br/>archive, restore-to-query ~$" as Cold
    state "Deleted<br/>TTL: 90d app / 1y audit" as Deleted

    [*] --> Hot
    Hot --> Warm: age over 7d
    Warm --> Cold: age over 30d
    Cold --> Deleted: age over TTL
    Deleted --> [*]

    class Hot train
    class Warm mathOp
    class Cold frozen
    class Deleted lossN
```

*Data cools from the actively-indexed, writable hot tier to compressed cold archive as it ages past 7d and then 30d, then is evicted once it crosses its compliance TTL (90d for app logs, 1y for audit) — the same tiers the Elasticsearch ILM policy automates below.*

---

## 6. How It Works — Detailed Mechanics

### Structured logging at the source

```python
# BROKEN: unstructured string log — needs fragile regex to parse, no fields to query on.
logger.info("user 8842 placed order 991 total 49.95 failed: card declined")

# FIX: structured JSON with stable field names + correlation IDs.
import structlog
log = structlog.get_logger()
log.error(
    "order_failed",
    user_id="8842",
    order_id="991",
    amount=49.95,
    reason="card_declined",
    trace_id="4bf92f3577b34da6a3ce929d0e0e4736",   # ties this log to the trace
    span_id="00f067aa0ba902b7",
)
# emits: {"event":"order_failed","level":"error","user_id":"8842",...,"trace_id":"4bf9..."}
```

App-side logging conventions (loggers, MDC, `trace_id` injection) are owned by [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md); here we focus on the platform pipeline.

### Node collector config (Fluent Bit)

```ini
[SERVICE]
    storage.path      /var/log/flb-storage/

[INPUT]
    Name              tail
    Path              /var/log/containers/*.log
    Parser            cri
    Tag               kube.*
    storage.type      filesystem    # backpressure: buffer on disk, not only in memory
    Refresh_Interval  5

[FILTER]
    Name                kubernetes    # enrich with pod/namespace/labels from k8s API
    Match               kube.*
    Merge_Log           On

[FILTER]
    Name    modify                   # redact a sensitive field
    Match   kube.*
    Remove  authorization

[OUTPUT]
    Name            es               # or 'loki'
    Match           kube.*
    Host            elasticsearch
    Logstash_Format On
    Retry_Limit     no_limits        # a limit of 5 would drop a chunk after about 5 minutes
    storage.total_limit_size 5G      # disk buffer cap to survive backend outages
```

### Parsing unstructured logs into fields (Vector VRL)

```toml
# Vector transform: parse an nginx access line into structured fields, then sample 2xx.
[transforms.parse_nginx]
type = "remap"
inputs = ["nginx_logs"]
source = '''
  . = parse_regex!(.message, r'^(?P<ip>\S+) \S+ \S+ \[(?P<ts>[^\]]+)\] "(?P<method>\S+) (?P<path>\S+) [^"]+" (?P<status>\d+) (?P<bytes>\d+)')
  .status = to_int!(.status)
'''

[transforms.sample_success]            # keep all errors, sample 10% of 2xx
type = "sample"
inputs = ["parse_nginx"]
rate = 10                              # keep 1 in 10
exclude = '.status >= 400'             # never sample out errors
```

### Loki labels — the cardinality rule applies here too

```yaml
# BROKEN: high-cardinality Loki labels create millions of tiny streams -> index blows up.
#   labels: {app, user_id, request_id, path}     # user_id/request_id are unbounded!

# FIX: keep labels bounded; put high-cardinality detail in the log LINE (it's still searchable
# via LogQL regex), not in labels.
#   labels: {app="api", namespace="prod", level="error"}
#   line:   {"user_id":"8842","request_id":"r-91c2", ...}

# BETTER for identifiers you filter on constantly (trace_id, request_id): structured metadata —
# key/value attached to the log entry, stored outside the label index, so it costs no streams
# but is queryable directly. It is what Loki's native OTLP endpoint maps resource/log
# attributes onto, and it is what bloom-filter chunk-skipping is built over.
#   {app="api"} | trace_id="4bf92f3577b34da6a3ce929d0e0e4736"
```

```logql
# LogQL: select by labels (uses the index), then filter the body (greps the chunks).
{app="api", namespace="prod", level="error"} |= "card_declined" | json | amount > 40

# turn logs into a metric: error rate from logs
sum(rate({app="api"} |= "error" [5m]))
```

### Retention and lifecycle

```yaml
# Elasticsearch ILM (Index Lifecycle Management) — tier and delete automatically.
policy:
  phases:
    hot:    { actions: { rollover: { max_age: "1d", max_size: "50gb" } } }
    warm:   { min_age: "7d",  actions: { shrink: { number_of_shards: 1 }, forcemerge: { max_num_segments: 1 } } }
    cold:   { min_age: "30d", actions: { searchable_snapshot: { snapshot_repository: "s3-logs" } } }
    delete: { min_age: "90d", actions: { delete: {} } }   # app logs 90d; audit logs separate, 1y+
```

Rough cost intuition: at 10,000 logs/sec averaging 500 bytes, you ingest ~5 MB/s ≈ ~432 GB/day raw. Full-text indexing in ELK can roughly double on-disk size; Loki compresses bodies ~10x and indexes only labels, so the same volume costs a fraction. This is why volume sampling and `what-you-index` decisions dominate the bill.

```mermaid
xychart-beta
    title "Daily log storage volume (10k logs/sec, 500B avg)"
    x-axis ["Raw ingest", "ELK full-text index", "Loki compressed"]
    y-axis "GB per day" 0 --> 900
    bar [432, 864, 43]
```

*The same 432 GB/day of raw traffic roughly doubles once ELK inverted-indexes every term, but collapses to a fraction once Loki compresses bodies ~10x and indexes only labels — the storage bill, not abstract preference, is what should drive the EFK-vs-Loki choice.*

### Decoding the log-volume math

That "10,000 logs/sec x 500 bytes -> 432 GB/day" jump is one multiplication, but it is the
multiplication the entire retention-and-sampling discipline hangs off, so write it out:

```
raw_bytes_per_day = events_per_second x avg_event_bytes x 86,400
stored_bytes      = raw_bytes_per_day x index_multiplier x retention_days
```

**What this actually says.** "Your log bill is traffic times verbosity times how long you keep
it — and the backend you pick just scales that product." Nothing in the chain is a fixed cost
you can negotiate down; each factor is a design decision you own.

| Symbol | What it is |
|--------|------------|
| `events_per_second` | Log lines emitted across the fleet — grows linearly with traffic |
| `avg_event_bytes` | Average serialized line size; structured JSON is bigger than plain text |
| `86,400` | Seconds in a day, the only constant in the formula |
| `index_multiplier` | Backend storage factor: ~2x for ELK full-text, ~0.1x for Loki compressed |
| `retention_days` | The ILM/TTL setting — the hot/warm/cold ages in the policy above |

**Walk one example.** Push the module's own 432 GB/day through each ILM stage:

```
                       raw GB/day   x days   raw total    x ELK 2.0    x Loki 0.1
  hot     (0-7d)          432          7      3,024 GB     6,048 GB       302 GB
  warm    (7-30d)         432         30     12,960 GB    25,920 GB     1,296 GB
  delete  (90d)           432         90     38,880 GB    77,760 GB     3,888 GB
```

Full retention at 90 days is 77.8 TB on ELK versus 3.9 TB on Loki for byte-identical input.
The retention row is the one people forget to multiply by, which is why "keep everything for
90 days, fully indexed" quietly becomes a six-figure line item.

**Stated plainly.** Sampling attacks the first factor, and the Vector `sample` transform above
does it asymmetrically — `rate = 10` keeps 1 in 10, `exclude = '.status >= 400'` keeps all
errors — so the retained fraction is not 10%:

```
retained_fraction = error_rate + (1 - error_rate) x (1 / sample_rate)
```

**Walk one example.** At `rate = 10`, with the same 432 GB/day raw:

```
  error rate   errors kept   2xx kept          retained    GB/day    volume cut
     1%          0.010       0.99 / 10 = 0.099   0.109       47.1      9.17x
     2%          0.020       0.98 / 10 = 0.098   0.118       51.0      8.47x
     5%          0.050       0.95 / 10 = 0.095   0.145       62.6      6.90x
```

The error-rate term is a floor you can never sample below — at a 5% error rate you keep 14.5%
of volume, not 10%, and a service in a bad incident approaches 100% retention exactly when
you need every error line. That is the term working as designed: drop it and you would be
sampling away one in ten stack traces, making the cheapest possible pipeline also useless for
the debugging it exists to support.

---

## 7. Real-World Examples

- **Kubernetes default (EFK)**: a Fluent Bit DaemonSet tails `/var/log/containers/*.log`, enriches with pod/namespace metadata via the Kubernetes API, and forwards to Elasticsearch/OpenSearch with Kibana for search. The standard out-of-the-box cluster logging stack.
- **Grafana Labs / Loki adopters**: high-volume shops that moved off ELK to Loki cut log storage cost dramatically by indexing only labels and storing compressed chunks in S3 — accepting label-scoped search in exchange for ~10x lower cost.
- **Cloudflare / ClickHouse for logs**: very high-volume platforms use ClickHouse (columnar, SQL) for HTTP/request logs to get fast aggregations over hundreds of billions of rows at far lower cost than full-text indexing.
- **SIEM / security logging**: security teams keep full-text ELK (or Splunk) precisely because arbitrary search across all events is the requirement — the cost is justified by threat-hunting needs and long compliance retention.
- **Vector at scale**: companies put a Vector aggregator tier between node agents and backends to sample, redact PII, route by team, and buffer through backend outages.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Backend | ELK/EFK (full-text) | Loki (label-only) | Search power vs cost/ops |
| Index surface | Index everything | Index labels only | Query flexibility vs storage |
| Sampling | Keep 100% | Sample success logs | Completeness vs volume/cost |
| Collector | Fluent Bit (light) | Fluentd/Vector (rich) | Footprint vs transform power |
| Topology | Node agent direct | Node agent -> aggregator | Simplicity vs buffering/transform |
| Retention | Long, hot | Tiered hot/warm/cold + TTL | Instant search vs cost |
| Format | Free text | Structured JSON | Human-readable vs queryable |

---

## 9. When to Use / When NOT to Use

**Use centralized logging when:** you run distributed/ephemeral workloads (containers, serverless), need post-hoc debugging of specific events, must satisfy audit/compliance retention, or want to correlate detailed events with traces and metrics. It's mandatory in any non-trivial production system.

**Don't reach for logs when:** you need real-time trends, rates, or SLO alerting — metrics are cheaper and faster for aggregates ([observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)); when you need to follow a single request across services — distributed tracing is purpose-built for that ([observability_tracing_and_otel](../observability_tracing_and_otel/observability_tracing_and_otel.md)); or when you're tempted to compute counts/percentiles by parsing logs at query time — emit a metric instead. And never use logs as your only signal: parsing logs to drive alerts is slow and fragile compared to metrics. Be ruthless about *not* logging chatty success paths at full volume.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["What do you<br/>need to know?"]) --> D1{"Real-time trend,<br/>rate, or SLO alert?"}
    Start --> D2{"Follow one request<br/>across services?"}
    Start --> D3{"Reconstruct one exact<br/>event, post-hoc?"}

    D1 -->|"yes"| Metrics("Metrics<br/>cheap aggregates")
    D2 -->|"yes"| Traces("Traces<br/>per-request path")
    D3 -->|"yes"| Logs("Logs<br/>high-cardinality detail")

    class Start io
    class D1,D2,D3 mathOp
    class Metrics train
    class Traces req
    class Logs base
```

*Each observability pillar answers a different question — pick the cheapest one that answers it, and never build core alerting on log parsing when a metric would do.*

---

## 10. Common Pitfalls

**Pitfall 1 — Unstructured logs that can't be queried.**

```python
# BROKEN: free-text log; to find "all card declines over $40" you must regex-parse at query time.
logger.info(f"order {oid} for user {uid} failed: card declined, amount {amt}")
```

```python
# FIX: structured fields make it a trivial query (Kibana filter / LogQL | json | amount > 40).
log.error("order_failed", order_id=oid, user_id=uid, reason="card_declined", amount=amt,
          trace_id=current_trace_id())
```

**Pitfall 2 — Logging secrets and PII.** Authorization headers, tokens, full request bodies, emails, and PANs end up in logs that are broadly readable and retained for months — a compliance breach waiting to happen. FIX: redact at the source (don't log the field) and add a pipeline redaction stage (drop `authorization`, mask card numbers); restrict log access with RBAC and keep audit logs in a separate, tightly-scoped store.

**Pitfall 3 — No retention/sampling, so the bill (and cluster) explodes.** Keeping 100% of logs at full retention with full-text indexing means cost scales linearly with traffic and your ES cluster falls over during traffic spikes. FIX: sample chatty success logs (keep all errors), set ILM/TTL tiering (hot 7d → warm → cold → delete 90d), and cap collector buffers with backpressure so a backend outage doesn't OOM the node agent.

**Pitfall 4 — High-cardinality Loki labels.** Treating Loki labels like searchable fields (`user_id`, `request_id`) creates millions of tiny streams and destroys the very index efficiency Loki exists for. FIX: keep labels to a handful of bounded values (`app`, `namespace`, `level`); put high-cardinality detail in the log line and find it with LogQL filters/`| json`.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Elasticsearch / OpenSearch | Full-text indexed log store. Elasticsearch and Kibana are tri-licensed AGPLv3 / SSPL / Elastic License 2.0; OpenSearch is the Apache-2.0 fork, governed by the OpenSearch Software Foundation under the Linux Foundation |
| Kibana / OpenSearch Dashboards | Search and visualization for ELK |
| Loki | Label-indexed, object-storage-backed log store (AGPLv3); TSDB index, structured metadata, native OTLP ingest endpoint |
| Grafana | Query/visualize Loki (LogQL) and correlate with metrics/traces |
| Fluent Bit | Lightweight node-level collector (k8s DaemonSet) |
| Fluentd | Plugin-rich collector/aggregator |
| Vector | Fast Rust collector with VRL transforms, sampling, routing |
| Grafana Alloy | Loki-native collector; single agent for logs, metrics and OTLP traces |
| Filebeat / Logstash | Elastic shippers/processors |
| ClickHouse | Columnar SQL store for very high-volume logs/analytics |
| Cloud log services | CloudWatch Logs, GCP Cloud Logging, Azure Monitor Logs |

---

## 12. Interview Questions with Answers

**Q: Why do you need centralized log aggregation instead of reading logs on the host?**
**Short:** Ephemeral pods vanish along with their local logs, so aggregation ships every line to a durable, searchable central store that outlives the pod.

In a distributed system, workloads run on ephemeral pods/VMs that are created and destroyed constantly, so local logs disappear when the container dies — exactly when you need them post-incident. Aggregation ships every line off-host to a durable, searchable central store so you can query across the whole fleet and retain logs past a pod's lifetime. It also enables cross-service correlation, which is impossible when logs are scattered per host.

**Q: Compare ELK/EFK with Loki.**
**Short:** ELK indexes full text for arbitrary search at high storage cost; Loki indexes only labels and greps compressed bodies in object storage, far cheaper.

ELK/EFK builds a full-text inverted index over every log line, enabling fast arbitrary search at the cost of high storage (index roughly the size of the data) and a heavy Elasticsearch cluster to operate. Loki indexes only a small set of labels (Prometheus-style) and stores compressed log bodies in object storage, then greps within a label-and-time-scoped slice — far cheaper and lower-ops, but search is constrained to label selectors plus LogQL regex. Choose ELK when arbitrary full-text search is a hard requirement (security/SIEM); choose Loki when you have high volume and want cost efficiency.

**Q: What is structured logging and why does it matter?**
**Short:** Structured logging emits each event as machine-parseable JSON with stable field names, enabling reliable field-based queries instead of fragile regex.

Structured logging emits each event as machine-parseable key/value data (typically JSON) with stable field names instead of a free-text sentence. It lets you query and aggregate by field (`status:500 AND amount>40`) without fragile, version-brittle regex parsing at query time. It also makes redaction, enrichment, and correlation (injecting `trace_id`) reliable, so it's the foundation of a usable logging pipeline.

**Q: How do you correlate logs with traces and metrics?**
**Short:** Inject the same `trace_id` into every log line and metric label so a metric alert, its trace, and its exact logs can all be pivoted to together.

Inject the `trace_id` (and `span_id`) into every log line, so a log entry can be pivoted directly to its distributed trace and vice versa. Metrics carry the same dimensional labels (service, route), and exemplars can link a metric spike to a representative trace. The result is a three-pillar workflow: a metric alert points you at a service, you jump to the trace for the slow/failing request, then to the exact logs for that `trace_id` to read the error.

**Q: What's the cost driver in logging, and how do you control it?**
**Short:** Logging cost is driven by ingest volume times indexing and retention; control it by indexing only queried fields, sampling success logs, and tiering retention.

The dominant cost is ingest volume multiplied by indexing and retention — full-text indexing can roughly double on-disk size, and keeping everything hot for months scales linearly with traffic. Control it by indexing only what you query (labels in Loki, selective fields in ELK), sampling chatty success logs while keeping all errors, and tiering retention (hot → warm → cold → delete via ILM/TTL). These are deliberate design choices, not afterthoughts, because logs are the most expensive observability pillar per unit of insight.

**Q: Why log to stdout/stderr in containerized environments?**
**Short:** The 12-factor convention has apps write logs to stdout/stderr, letting the container runtime and a node collector handle capture, rotation, and shipping.

The 12-factor convention treats logs as event streams the app writes to stdout/stderr, leaving collection, rotation, and shipping to the platform. The container runtime captures these to node files (`/var/log/containers/*.log`) where a DaemonSet collector tails and enriches them with pod/namespace metadata. This decouples the app from log infrastructure, avoids in-app file management and rotation bugs, and works uniformly across all workloads.

**Q: How should you handle PII and secrets in logs?**
**Short:** Never log PII or secrets in the first place, add a redaction stage in the pipeline for defense in depth, and enforce RBAC on the widely-readable log store.

Never log them in the first place — don't include authorization headers, tokens, full payloads, or personal data in log statements. Add a defense-in-depth redaction stage in the pipeline (drop or mask fields like `authorization`, card numbers) and enforce RBAC on the log store since logs are widely readable and long-retained. Keep compliance/audit logs in a separate, tightly-scoped store with their own retention.

**Q: What is log sampling and when is it safe?**
**Short:** Log sampling keeps only a fraction of high-volume, low-information success logs while always retaining 100% of errors, warnings, and security events.

Sampling keeps only a fraction of logs to cut volume — for example, keep 1 in 10 successful 2xx responses while keeping 100% of errors and warnings. It's safe for high-volume, low-information success paths where you only need representative examples, but you must never sample out errors, security events, or audit records. Implement it in the collector/aggregator (Vector `sample`, Fluentd) with an explicit exclude for error severities.

**Q: How does a node-agent (DaemonSet) log pipeline work in Kubernetes?**
**Short:** A DaemonSet collector like Fluent Bit runs one pod per node, tails container log files, enriches them with Kubernetes metadata, then forwards to the backend.

A collector like Fluent Bit runs as a DaemonSet (one pod per node), tails the container log files under `/var/log/containers/`, and uses a Kubernetes filter to enrich each line with pod, namespace, and label metadata from the API. It then parses, redacts, optionally samples, and forwards to the backend (Elasticsearch or Loki), buffering to memory/disk with caps to survive backend outages. This is the standard pattern because one agent per node sees all containers' stdout without per-app configuration.

**Q: When would you choose ClickHouse over ELK or Loki for logs?**
**Short:** ClickHouse fits very high-volume logs that are mostly aggregated and filtered with SQL, trading turnkey full-text search for columnar speed and compression.

ClickHouse fits very high-volume logs where you mostly run aggregations and filtered scans (request logs, HTTP analytics) and want SQL with excellent compression and columnar speed over hundreds of billions of rows. It's cheaper than full-text ELK and faster for analytical queries than Loki's grep model, at the cost of not being a turnkey full-text search engine. Choose it when your access pattern is "aggregate and filter structured events at massive scale," not "free-text search everything."

**Q: What log levels should you use and how in production?**
**Short:** Use ERROR for actionable failures, WARN for handled degradation, INFO for business milestones, and DEBUG for verbose detail kept off by default in production.

ERROR for actionable failures that need attention, WARN for degraded-but-handled conditions, INFO for significant business/lifecycle milestones, and DEBUG for verbose developer detail. In production keep DEBUG off by default (it's high-volume and costly) and make the level dynamically adjustable so you can temporarily raise verbosity during an incident. Consistent, meaningful levels let you sample and alert by severity and keep the signal-to-noise ratio sane.

**Q: How do you build alerts or metrics from logs, and should you?**
**Short:** Log-derived metrics work as a fallback, but emitting a real metric at the source is cheaper and more reliable than parsing logs at query time.

You *can* compute log-derived metrics (e.g. Loki `sum(rate({app="api"} |= "error" [5m]))` or ELK threshold alerts), and it's useful when the only signal is in the log text. But prefer emitting a real metric at the source for anything you alert on, because metric pipelines are cheaper, faster, and more reliable than parsing/aggregating logs at query time. Use log-based alerts as a fallback or for one-off patterns, not as the backbone of your alerting (that belongs to [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)).

**Q: Why do high-cardinality Loki labels like user_id or request_id break Loki's design, when the same fields are fine inside a log line?**
**Short:** Loki creates one index stream per unique label combination, so unbounded labels like user_id explode the index; put high-cardinality detail in the log body or structured metadata.

Loki creates one index stream per unique label combination, so an unbounded label like user_id or request_id spawns millions of tiny streams, defeating the small-index design that keeps Loki cheap. The fix is keeping labels to a bounded set (app, namespace, level) and putting high-cardinality detail either in the log line itself, where a LogQL `| json` filter finds it without touching the index, or in structured metadata — key/value pairs attached to the entry and stored outside the label index, filtered directly as `{app="api"} | trace_id="4bf9..."`, which is where Loki's OTLP endpoint puts log and resource attributes. This mirrors the same cardinality discipline Prometheus enforces on its labels, since Loki reuses Prometheus's label model and inherits its cardinality failure mode. Audit a label schema before rollout, because unwinding an index blowup after ingestion has scaled up is expensive.

**Q: How do Fluent Bit, Fluentd, and Vector differ as log collectors, and when would you choose each?**
**Short:** Fluent Bit suits lightweight per-node DaemonSet collection, Fluentd suits a plugin-rich aggregator tier, and Vector suits programmable transform pipelines.

Fluent Bit is a lightweight, low-footprint choice for per-node DaemonSet collection, Fluentd is a heavier plugin-rich agent suited to an aggregator tier, and Vector is a fast Rust collector for programmable transforms. Choose Fluent Bit when per-node footprint matters most across thousands of nodes, Fluentd when you need its mature plugin ecosystem at a central aggregation point, and Vector when you need programmable routing/sampling/redaction like the transform pipeline in section 6. Many production pipelines combine a lightweight node agent with a Vector or Fluentd aggregator tier for buffering and fan-out to multiple backends. Pick the collector based on where it sits in the pipeline, not a single "best" tool.

**Q: What are the concrete stage durations in a typical Elasticsearch ILM retention policy, and what happens at each stage?**
**Short:** A typical ILM policy rolls hot logs to warm at 7 days, to cold at 30 days, and deletes them at 90 days, with audit logs kept on a separate, longer schedule.

A typical ILM policy moves logs from hot to warm at 7 days, to cold at 30 days, and deletes application logs at 90 days, while audit logs get a separate, longer retention. The hot phase rolls over by size or age (e.g., max_size 50gb or max_age 1d) so no single index grows unbounded; warm shrinks shard count and force-merges segments to cut overhead on less-queried data; cold moves data into a compressed searchable snapshot in object storage, trading query latency for lower cost. Automating this with ILM rather than manual cleanup is what keeps a logging cluster's storage bill bounded as retention windows widen. Set the delete phase's TTL to your actual compliance requirement rather than a default, since app and audit logs often need very different retention periods.

**Q: In the logging-bill case study, which single change contributed most to the ~70% cost reduction, and why?**
**Short:** Moving bulk application logs from ELK's full-text index to Loki's label-only index was the single biggest lever, cutting log storage cost by roughly 70%.

Moving bulk application logs from ELK to Loki was the single biggest lever, cutting log storage cost by roughly 70% on its own by indexing only labels instead of every term. Structured logging, success-path sampling (keeping 1 in 10 of 2xx responses), and ILM retention tiering all reduced volume and improved query precision, but none matched the storage-shape change of moving off full-text indexing entirely — the xychart in section 6 shows ELK roughly doubling the 432 GB/day raw volume while Loki compresses it to a fraction. The team kept ELK only for security/SIEM logs, which still need arbitrary full-text search, showing the backend choice should be made per log category, not fleet-wide. When cost dominates the problem, question the indexing model itself before optimizing sampling or retention around it.

---

## 13. Best Practices

- **Emit structured JSON** with stable field names and a `trace_id`; log to stdout/stderr and let the platform collect.
- **Index only what you query** — labels in Loki, selective fields in ELK — and store bodies compressed.
- **Sample chatty success logs, keep all errors;** make log level dynamically adjustable for incidents.
- **Tier retention with ILM/TTL** (hot → warm → cold → delete); keep audit logs separate with longer retention.
- **Redact PII/secrets at the source and in the pipeline;** enforce RBAC on the log store.
- **Cap collector buffers with backpressure** so a backend outage never OOMs node agents.
- **Correlate the three pillars** — logs ↔ traces ↔ metrics — via shared IDs; don't build core alerting on log parsing.
- **Keep app-side logging conventions** consistent (see [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md)).

---

## 14. Case Study

### Scenario: A logging bill quadruples and the ES cluster falls over during a traffic spike

A company runs EFK on Kubernetes. Apps log unstructured strings at INFO for every request, including full request bodies (which contain emails and tokens). As traffic grew to 12,000 logs/sec at ~600 bytes each (~620 GB/day raw, ~1.2 TB/day indexed), the monthly logging bill quadrupled, Kibana queries timed out, and during a marketing spike the Elasticsearch cluster red-flagged on heap pressure and dropped logs — exactly when engineers needed them.

```python
# BROKEN: unstructured, leaks PII, logs everything at full volume.
logger.info(f"request {req.path} body={req.body} auth={req.headers['Authorization']}")
#  -> 100% volume incl. success, PII + tokens in logs, no fields to query, ES heap melts
```

```python
# FIX 1: structured, redacted, correlated.
log.info("request_handled", route=req.route_template, status=resp.status,
         latency_ms=elapsed, trace_id=current_trace_id())   # no body, no auth header
log.error("request_failed", route=req.route_template, status=resp.status,
          reason=err.code, trace_id=current_trace_id())
```

```toml
# FIX 2: sample success in the Vector aggregator, keep all errors.
[transforms.sample]
type = "sample"
inputs = ["app_logs"]
rate = 10                       # keep 1 in 10
exclude = '.level == "error" || .level == "warn"'
```

```yaml
# FIX 3: tier retention so storage stops growing unbounded.
ilm_policy:
  hot:    { rollover: { max_age: "1d", max_size: "50gb" } }
  warm:   { min_age: "7d" }
  cold:   { min_age: "30d", searchable_snapshot: { repository: "s3-logs" } }
  delete: { min_age: "90d" }          # audit logs kept separately at 1y

# FIX 4 (optional, biggest lever): move non-security logs to Loki — index labels only,
# store compressed chunks in S3; ~10x cheaper, search via LogQL + trace_id.
```

After the changes: structured fields made Kibana/LogQL queries fast and precise (`reason:card_declined AND amount>40`), success-path sampling cut volume by ~85%, PII left the logs entirely, and tiered retention stopped unbounded storage growth. Moving bulk application logs to Loki (keeping ELK only for security/SIEM) dropped log storage cost by roughly 70%. During the next traffic spike, capped collector buffers shed load gracefully instead of OOMing, and no error logs were lost.

**Outcome:** logging cost fell ~70%, the ES cluster stopped red-flagging, queries became field-precise, and the PII compliance risk was eliminated — all from structured logging, sampling, retention tiering, and choosing the right index surface.

**Discussion questions:**
1. Why did unstructured logging plus full-body INFO logs cause both a cost and a compliance problem?
2. How does success-path sampling preserve debuggability while cutting volume, and what must you never sample out?
3. When would you keep ELK for some logs while moving the bulk to Loki, and what do you trade away?

---

**Cross-references:** [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md) (metrics for aggregates/alerting; where high-cardinality belongs *not*), [observability_tracing_and_otel](../observability_tracing_and_otel/observability_tracing_and_otel.md) (follow a single request; correlate via `trace_id`), [visualization_and_alerting](../visualization_and_alerting/visualization_and_alerting.md) (Grafana/Kibana dashboards and log-based alerts), [secrets_management](../secrets_management/secrets_management.md) (why secrets must never reach logs), [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md) (application logging conventions, MDC, trace_id injection — owned there), [observability_logging — log pipeline in case studies](../case_studies/case_studies.md) (design_log_aggregation_pipeline).
