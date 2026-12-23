# Metrics & Prometheus

> Phase 6 — Observability & SRE · Difficulty: Advanced

> **Version anchor (2026-12-06).** **Prometheus v3.16.0** (2026-11-05) is the current release;
> the LTS line is **v3.13**, at **v3.13.6** (2026-12-03). Two things on this page are gated rather than on by
> default and the distinction is asked about constantly: **OTLP ingestion** needs
> `--web.enable-otlp-receiver` and **exemplar storage** needs
> `--enable-feature=exemplar-storage`. **Remote-Write 2.0 is still experimental** — the spec
> sits at 2.0-rc.7 and reserves the right to break compatibility, so treat it as a negotiated
> upgrade, not a default. v3.15 also adds OpenMetrics 2.0 scraping, scraping over Unix domain sockets, zstd-compressed scrapes (`--enable-feature=zstd-scrape`), and the stable XOR2 float chunk encoding. Native histograms, by contrast, are stable, with scraping opt-in per
> job. **VictoriaMetrics v1.157.0** (2026-11-23) is the current release of the Apache-2.0
> open-source edition; downsampling and per-label retention filters are Enterprise-only. Sources: [Prometheus releases](https://github.com/prometheus/prometheus/releases),
> [OTLP guide](https://prometheus.io/docs/guides/opentelemetry/),
> [Remote-Write 2.0 spec](https://prometheus.io/docs/specs/prw/remote_write_spec_2_0/),
> [VictoriaMetrics releases](https://github.com/VictoriaMetrics/VictoriaMetrics/releases).

Prometheus is a **pull-based, time-series monitoring system** built around a multi-dimensional data model (metric name + key/value labels), a local TSDB, and a query language (PromQL) for slicing and aggregating that data. It scrapes HTTP `/metrics` endpoints on a fixed `scrape_interval` (the built-in default is 1m; almost every real deployment sets 15s or 30s), stores samples locally in 2-hour blocks, evaluates recording and alerting rules, and pushes firing alerts to Alertmanager. It is the de-facto standard for metrics in the cloud-native ecosystem and the metrics backend behind nearly every Kubernetes deployment.

A metric shows that a service uses too much CPU. It does not show which function uses it. For that, see [Continuous Profiling](../continuous_profiling/continuous_profiling.md).

---

## 1. Concept Overview

Prometheus collects **metrics** — numeric measurements sampled over time. A single metric is a *time series*: a stream of `(timestamp, float64)` samples uniquely identified by a metric name and a set of labels, e.g. `http_requests_total{method="GET", path="/api", status="200"}`. Each distinct combination of labels is a separate series; the product of label cardinalities is the dominant driver of memory and cost.

The architecture is deliberately simple and pull-based:

1. **Targets** expose metrics over HTTP at `/metrics` in a text exposition format (client libraries or **exporters** generate this).
2. **Prometheus server** scrapes each target on its `scrape_interval` (built-in default 1m, conventionally set to 15s), appends samples to its local TSDB (a `head` block in memory flushed to 2-hour blocks on disk).
3. **Recording rules** precompute expensive expressions on a schedule; **alerting rules** evaluate conditions and emit alerts.
4. **Alertmanager** deduplicates, groups, silences, and routes alerts to receivers (PagerDuty, Slack, email).
5. **PromQL** queries the TSDB ad hoc (Grafana, API) or from rules.

Four metric types: **Counter** (monotonic, only goes up — request counts, errors), **Gauge** (goes up/down — memory, queue depth, temperature), **Histogram** (bucketed observations — latency, emitted as `_bucket`, `_sum`, `_count`), and **Summary** (client-side quantiles — `_sum`, `_count`, plus pre-computed `quantile` labels). Histograms are aggregatable across instances (you can compute a fleet-wide p99); summaries are not (quantiles cannot be averaged).

Prometheus is intentionally **not** a long-term, globally-aggregated, infinitely-scalable store. Single-node retention is bounded by local disk (commonly 15d-90d), and there is no native cross-cluster aggregation or HA dedup. That gap is filled by **Thanos**, **Cortex**, **Grafana Mimir** and **VictoriaMetrics**, systems that sit alongside Prometheus to provide long-term retention, global query views, and horizontal scale. The first three keep long-term data in object storage; VictoriaMetrics keeps it on block storage.

GPU metrics from DCGM and GPU fleet health checks are covered in [GPU Observability and Fleet Health](../../mlops/gpu_observability_and_fleet_health/gpu_observability_and_fleet_health.md).

---

## 2. Intuition

> **One-line analogy**: Prometheus is a relentless census taker. Every 15 seconds it knocks on each service's door (`GET /metrics`), writes down the current tallies in a ledger indexed by who-and-what (labels), and keeps the running history so you can later ask "how fast was the error count rising across the whole city at 3am?"

**Mental model**: Think of one giant table where every row is a `(metric, labels, timestamp, value)` sample. A "series" is all rows sharing the same metric+label set. PromQL is SQL-ish over that table but time-aware: `rate()` differentiates counters over a window, aggregation operators (`sum`, `avg`, `by`) collapse the label dimensions you don't care about. Cardinality — the number of distinct series — is the table's row-group count and the thing that blows up your memory.

**Why it matters**: Metrics are the cheapest, highest-fidelity signal for "is the system healthy and how is it trending." Unlike logs (expensive, per-event) or traces (per-request), a metric is a constant-cost aggregate you can keep at high resolution for months and alert on in real time. Almost every SLO, dashboard, and burn-rate alert in this phase is ultimately a PromQL query (see [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md)).

**Key insight**: The single most important operational decision in Prometheus is **what you put in a label**. A label like `user_id` or `request_id` turns one series into millions, and Prometheus holds the head block in memory — high cardinality is the number-one way to OOM a Prometheus server. Labels are for *bounded, low-cardinality dimensions you want to group/filter by*, never for unbounded identifiers.

---

## 3. Core Principles

1. **Pull, not push.** Prometheus scrapes targets; this makes target health observable (`up` metric), simplifies the targets, and centralizes scrape config. Short-lived jobs use the Pushgateway as an exception, not the rule.
2. **Multi-dimensional data model.** A metric name plus labels; you slice and aggregate by label, not by parsing strings.
3. **Cardinality is the budget.** Memory ~ active series; each series costs roughly 1–2 KB of RAM in the head plus per-sample chunk storage. Keep labels bounded.
4. **Counters + `rate()`, not deltas.** Store monotonic counters; compute rates at query time. Counters survive restarts via reset detection in `rate()`/`increase()`.
5. **Recording rules precompute; alerting rules evaluate.** Move expensive/repeated PromQL into recording rules; alert on the cheap precomputed series.
6. **Local-first, then federate/remote-write.** A single Prometheus owns scraping; long-term and global views come from Thanos/Mimir/Cortex/VictoriaMetrics via remote-write or sidecar.
7. **Histograms over summaries** when you need fleet-wide aggregatable quantiles.

---

## 4. Types / Architectures / Strategies

### Metric types

| Type | Goes | Use for | Exposition |
|------|------|---------|------------|
| Counter | Up only (resets to 0 on restart) | requests, errors, bytes | `name_total` |
| Gauge | Up and down | memory, queue depth, temperature | `name` |
| Histogram | Bucketed observations | latency, response size | `name_bucket{le}`, `name_sum`, `name_count` |
| Summary | Client-side quantiles | latency when you can't aggregate | `name{quantile}`, `name_sum`, `name_count` |

A histogram can be exposed in either of two forms. The **classic** form emits one `_bucket` series per `le` boundary, so bucket count multiplies cardinality and the boundaries are fixed at instrumentation time. The **native** form ships the whole distribution as a single series with exponentially-spaced buckets whose resolution adapts automatically — far cheaper and far more accurate at the tails, queried with the same `histogram_quantile`. Native histograms are a stable Prometheus feature, but scraping them is opt-in via the `scrape_native_histograms` scrape setting and forwarding them needs `send_native_histograms` on `remote_write`.

### Collection strategies

| Strategy | When | Notes |
|----------|------|-------|
| Direct instrumentation | Your own service | Client library exposes `/metrics` (see [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md)) |
| Exporter | Third-party system you can't modify | node_exporter, kube-state-metrics, blackbox_exporter, mysqld_exporter |
| Pushgateway | Short-lived batch jobs | Job pushes before exit; Prometheus scrapes the gateway. Anti-pattern for long-lived services |
| Service discovery | Dynamic targets | Kubernetes SD, EC2 SD, Consul SD; relabeling selects/labels targets |

### Scaling architectures

| Architecture | Solves | Mechanism |
|--------------|--------|-----------|
| Single Prometheus | Small/medium | Local TSDB, bounded retention |
| Functional sharding | Too many targets | Split scrape config across N Prometheus instances by job/team |
| Federation | Cross-Prometheus aggregates | A "global" Prometheus scrapes aggregated series from leaf Prometheis |
| Thanos | Long-term + global query + HA dedup | Sidecar ships TSDB blocks to object storage; Querier fans out; Compactor downsamples |
| Cortex / Mimir | Horizontally scalable multi-tenant | Prometheus `remote_write` into a clustered ingest/query backend |
| VictoriaMetrics | Long-term + scale-out on block storage | `remote_write` into a single binary, or into a cluster of `vminsert` / `vmselect` / `vmstorage` |

### Long-term storage backends compared

| | Thanos | Cortex | Grafana Mimir | VictoriaMetrics |
|---|---|---|---|---|
| Ingest path | Sidecar next to each Prometheus, or the Receive component for `remote_write` | `remote_write` | `remote_write` | `remote_write`, plus InfluxDB, Graphite, OpenTSDB and other protocols |
| Primary storage | Object storage (S3, GCS) | Object storage | Object storage | Block storage (EBS, persistent disk, local HDD); object storage only for `vmbackup` |
| Query language | PromQL | PromQL | PromQL | MetricsQL, a PromQL superset with some intended differences |
| Multi-tenancy | Through Receive tenant headers | Built in | Built in | Cluster mode: tenant ID in the URL path |
| Downsampling | Yes, in the Compactor | No | No | Enterprise edition only |
| Licence | Apache 2.0 | Apache 2.0 | AGPLv3 | Apache 2.0 (open-source edition) |
| Smallest useful deployment | Sidecar + Querier + Store Gateway + Compactor | Several microservices | Monolithic mode, one binary | Single-node, one binary |

**VictoriaMetrics in one paragraph.** It is a separate codebase, not built on Prometheus code. The single-node binary takes `remote_write` and answers PromQL-compatible queries. The cluster edition splits the work into three roles: `vminsert` (port 8480) hashes each series over its metric name and labels and spreads it across `vmstorage` nodes; `vmstorage` (port 8482) holds the data on local disk; `vmselect` (port 8481) fans each query out to every `vmstorage` node and merges the result. The `vmstorage` nodes do not talk to each other: it is a shared-nothing design. `vmagent` is the companion scrape-and-forward agent, and it buffers to disk at `-remoteWrite.tmpDataPath` while the remote end is down.

```yaml
# Prometheus remote_write into a VictoriaMetrics cluster. The "0" is the tenant (accountID).
remote_write:
  - url: http://vminsert:8480/insert/0/prometheus/api/v1/write
# Grafana reads the same tenant through vmselect:
#   http://vmselect:8481/select/0/prometheus
```

Two operational facts decide most VictoriaMetrics designs. First, **`-replicationFactor=N` on `vminsert` writes N copies to distinct `vmstorage` nodes, and you must turn on deduplication (`-dedup.minScrapeInterval`) on `vmselect` to merge them**; the same flag merges the duplicate samples from an HA pair of Prometheus servers. Second, **adding a `vmstorage` node does not move existing data**: new series land on the new node, old data stays where it is until retention removes it, so a cluster that is full on disk needs headroom added before it is full, not after.

---

## 5. Architecture Diagrams

**Prometheus core scrape + alert flow**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prom@{ icon: "logos:prometheus", form: "square", label: "Prometheus<br/>server", pos: "b", h: 44 }

    t1(["node_exporter<br/>:9100"]) -->|"scrape 15s"| prom
    t2(["app<br/>:8080/metrics"]) -->|"scrape 15s"| prom
    t3(["kube-state-metrics"]) -->|"scrape 15s"| prom
    sd["Service discovery<br/>k8s / EC2 + relabel"] --> prom
    prom -->|"PromQL"| dash(["Dashboards<br/>Grafana / API"])
    prom -->|"firing alerts"| am["Alertmanager<br/>dedupe / group / route"]
    am --> recv(["PagerDuty / Slack<br/>/ email"])

    class t1,t2,t3,dash,recv io
    class sd,am mathOp
```

Targets expose `/metrics`; Prometheus scrapes them on the configured `scrape_interval` (15s here) directly or via service discovery, evaluates rules, and routes firing alerts to Alertmanager while PromQL serves dashboards straight from the TSDB.

**Thanos long-term + global view (HA + object storage)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    promA@{ icon: "logos:prometheus", form: "square", label: "Prometheus A", pos: "b", h: 44 }
    promB@{ icon: "logos:prometheus", form: "square", label: "Prometheus B", pos: "b", h: 44 }
    grafana@{ icon: "logos:grafana", form: "square", label: "Grafana", pos: "b", h: 44 }

    promA --> sideA["sidecar"]
    promB --> sideB["sidecar"]
    sideA -->|"ship 2h blocks"| objStore(["S3 / GCS<br/>object storage"])
    sideB -->|"ship 2h blocks"| objStore
    compactor["Compactor<br/>dedupe + downsample<br/>5m / 1h"] --> objStore
    objStore -->|"historical"| storeGW["Store Gateway"]
    sideA -->|"StoreAPI recent"| querier["Thanos Querier<br/>fan-out + dedupe HA"]
    sideB -->|"StoreAPI recent"| querier
    storeGW --> querier
    querier --> grafana

    class sideA,sideB,compactor,storeGW,querier mathOp
    class objStore frozen
```

Each Prometheus ships 2h blocks to S3/GCS through a sidecar; the Compactor dedupes and downsamples them (5m/1h), and the Thanos Querier fans out across sidecars (recent data via StoreAPI) and the Store Gateway (historical data from S3) while deduping the HA replica pair before Grafana queries it.

**Cardinality explosion — the core failure mode**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    s1(["user=abc<br/>path=/u/123"]) --> sum(["every label pair<br/>= one series"])
    s2(["user=def<br/>path=/u/124"]) --> sum
    dots(["... × 5,000,000 users"]) --> sum
    sum --> mem["5M series<br/>× ~1.5KB each"]
    mem --> oom(["≈7.5 GB head RAM<br/>OOM"])
    fix(["FIX: bounded labels<br/>method + route + status"]) --> few(["few series<br/>head RAM stays small"])

    class s1,s2,dots io
    class sum,mem mathOp
    class oom lossN
    class fix,few train
```

Every unique label combination is a new series: 5M distinct `{path,user}` pairs at ~1.5KB each blow up to ~7.5 GB of head RAM and OOM-kill the server; the fix is dropping unbounded ID labels and keeping only bounded dimensions like `method`/`route_template`/`status`.

### Decoding the cardinality arithmetic

The explosion is not addition, it is a product — and that is the whole reason it surprises people:

```
  series  =  card(label_1) x card(label_2) x ... x card(label_n) x instances
  head RAM  ~=  series x 1.5 KB
```

**What the formula is telling you.** "Adding a label does not add series, it multiplies them — and RAM tracks the series count, not the traffic." A metric's memory cost is therefore set entirely by how many distinct *values* its labels can take, and is completely unrelated to how many requests per second flow through it.

| Symbol | What it is |
|--------|------------|
| `card(label)` | Cardinality: how many distinct values that one label can ever take |
| `instances` | Scrape targets exposing the metric; every pod multiplies the series count again |
| `series` | Distinct `(metric, label-set)` combinations — the thing Prometheus holds in the head |
| `~1.5 KB` | Per-series head-block overhead (labels, index entries, open chunk), not per sample |

**Walk one example.** A single `http_requests_total`, first bounded, then with one ID label added:

```
  BOUNDED labels only
    method   5  (GET POST PUT PATCH DELETE)
    route  200  (templated: /orders/:id/items/:item)
    status   6  (2xx 3xx 4xx 5xx classes + 2 specials)
    pods    20
    series  =  5 x 200 x 6 x 20            =    120,000
    head    =  120000 x 1.5 KB             =    ~180 MB      comfortable

  ADD ONE unbounded label: user_id, 5,000 active users
    series  =  up to 120000 x 5000         = 600,000,000     every user on every route and pod
    head    =  up to 6e8 x 1.5 KB          =    ~900 GB      impossible
    1% of these combinations seen          =   6,000,000     ~9 GB, still an OOM on most servers
```

Note that `user_id` did not need millions of values to be fatal — 5,000 was enough, because it multiplied an already-120,000-series metric. This is why the rule is "bounded dimensions only" rather than "keep cardinality small": there is no safe size for an unbounded label, only a delay before it kills the server.

The reverse direction sizes hardware. The §6 note that 1M active series needs ~1.5 GB of head is the same equation solved for RAM, and the case study in §14 measures `11 GB / 6.5M series = ~1.69 KB per series` in practice — the 1.5 KB estimate plus WAL and query overhead. Budget RAM from `prometheus_tsdb_head_series`, never from request volume.

---

## 6. How It Works — Detailed Mechanics

### Scrape configuration

```yaml
# prometheus.yml
global:
  scrape_interval: 15s          # built-in default is 1m; 15s is the usual choice
  scrape_timeout: 10s           # must be < scrape_interval
  evaluation_interval: 15s      # how often rules run (built-in default 1m)

scrape_configs:
  - job_name: node
    static_configs:
      - targets: ['10.0.1.4:9100', '10.0.1.5:9100']

  - job_name: kubernetes-pods
    kubernetes_sd_configs:
      - role: pod
    relabel_configs:
      # only scrape pods that opt in via annotation
      - source_labels: [__meta_kubernetes_pod_annotation_prometheus_io_scrape]
        action: keep
        regex: "true"
      # use the annotated port
      - source_labels: [__address__, __meta_kubernetes_pod_annotation_prometheus_io_port]
        action: replace
        regex: ([^:]+)(?::\d+)?;(\d+)
        replacement: $1:$2
        target_label: __address__
      # copy the namespace into a label
      - source_labels: [__meta_kubernetes_namespace]
        target_label: namespace
      # DROP a high-cardinality label before ingest (cost control)
      - regex: pod_template_hash
        action: labeldrop

rule_files:
  - /etc/prometheus/rules/*.yml

alerting:
  alertmanagers:
    - static_configs:
        - targets: ['alertmanager:9093']
```

`relabel_configs` runs *before* scrape (target selection/rewriting); `metric_relabel_configs` runs *after* scrape (drop noisy series). Both are the primary cardinality-control levers.

### The TSDB lifecycle

```mermaid
stateDiagram-v2
    [*] --> Head: sample arrives
    Head: Head block (in-memory + WAL)
    Head --> Head: WAL replay after crash
    Head --> OnDisk: every 2h, cut to disk
    OnDisk: On-disk block (chunks + index)
    OnDisk --> Compacted: compaction merges blocks
    Compacted: Compacted block (2h → 6h → ...)
    Compacted --> Compacted: further compaction rounds
    Compacted --> [*]: past retention.time, deleted
```

A sample lands in the in-memory head block (backed by a WAL for crash recovery), gets cut to an immutable on-disk block every 2 hours, is progressively compacted into larger blocks, and is finally deleted once it ages past `--storage.tsdb.retention.time`.

Rough sizing: bytes/sample ≈ 1–2 bytes after compression; a series at 15s = 5,760 samples/day. Head RAM ≈ `active_series * ~1.5KB`. So 1M active series ≈ ~1.5 GB head plus query/WAL overhead — plan RAM around series count, not sample count. For disk, Prometheus 3.15 made the XOR2 float chunk encoding stable; turn it on with `storage.tsdb.chunk_encoding.floats: xor2` in the config file, but first confirm that every tool reading the TSDB blocks directly, such as the Thanos sidecar, supports XOR2.

**In plain terms.** "RAM is priced per series; disk is priced per series *per scrape*." Two different multipliers on the same series count, which is why the same cardinality decision that OOMs the head also quietly triples your retention bill:

```
  samples/day  =  active_series x (86400 / scrape_interval)
  disk/day     =  samples/day x bytes_per_sample
  head RAM     =  active_series x ~1.5 KB          (independent of scrape_interval)
```

| Symbol | What it is |
|--------|------------|
| `86400 / scrape_interval` | Samples one series produces per day — 5,760 at the 15s interval configured above |
| `bytes_per_sample` | Post-compression cost on disk, 1–2 bytes thanks to delta-of-delta + XOR encoding |
| `active_series` | Series receiving samples right now — the driver of both RAM and disk |
| `retention.time` | Days kept before blocks are deleted; multiplies disk, never RAM |

**Walk one example.** 1M active series at a 15s scrape, 15-day retention:

```
  samples/day  =  1,000,000 x (86400 / 15)  =  1,000,000 x 5,760  =  5.76 billion

  disk/day  at 1.0 B/sample   =  5.76 GB/day    ->  86.4 GB over 15 days
  disk/day  at 1.5 B/sample   =  8.64 GB/day    -> 129.6 GB over 15 days
  disk/day  at 2.0 B/sample   = 11.52 GB/day    -> 172.8 GB over 15 days

  head RAM  =  1,000,000 x 1.5 KB              =  ~1.5 GB   (scrape interval irrelevant)

  halve the scrape rate to 30s: 2,880 samples/day/series -> 4.32 GB/day, RAM UNCHANGED
```

That last line is the practical lever and the common misconception in one place. Scraping less often halves your disk but does nothing for the memory pressure that actually kills Prometheus — only cutting series count does that. Conversely, chasing a cardinality reduction to save disk under-sells the win: it is the one change that helps both terms at once.

### Counters and `rate()` — the reset-safe pattern

```promql
# BROKEN: a raw counter is meaningless to alert on — it only grows.
http_requests_total{status=~"5.."}   # 4,201,883 ... so what?

# RIGHT: per-second rate over a 5m window; rate() auto-corrects counter resets.
rate(http_requests_total{status=~"5.."}[5m])

# error ratio (the SLI numerator/denominator pattern)
sum(rate(http_requests_total{status=~"5.."}[5m]))
  /
sum(rate(http_requests_total[5m]))
```

`rate()` for fast-moving counters and graphs; `increase()` for "how many in this window"; `irate()` only for high-resolution graphs of volatile counters (it uses the last two points and is noisy for alerts).

**Put simply.** "`rate()` takes the first and the last sample in the window, adds back what counter resets lost, extends the line towards the edges of the window, and reports the slope per second; `increase()` reports the same slope multiplied back out over the window." They are one function with two units, which is why `increase(x[5m])` always equals `rate(x[5m]) * 300`.

| Symbol | What it is |
|--------|------------|
| `[5m]` | The range window: how far back the query looks for samples |
| `scrape_interval` | How often a new sample lands — 15s in the config above |
| Samples in window | `window / scrape_interval`; below 2 the function returns nothing at all |
| Reset correction | `rate()` treats any drop in a counter as a restart and adds the pre-drop value back |

**Walk one example.** Why the window is `[5m]` and not `[30s]`, given a 15s scrape:

```
  samples available  =  window / scrape_interval

    [30s] / 15s  =   2 samples   <- the bare minimum; ONE missed scrape leaves 1 -> no data
    [60s] / 15s  =   4 samples   <- the "4x rule" floor: survives a single missed scrape
    [5m]  / 15s  =  20 samples   <- 18 can be lost before the query goes blind

  the 4x rule:  window >= 4 x scrape_interval  ->  4 x 15s = 60s minimum
```

The `[5m]` in every example above is that floor with generous margin. A window at or near `2 x scrape_interval` produces an alert that silently evaluates to empty whenever a scrape times out — and an alert expression returning no data does not fire, so the failure mode is a *missing* page rather than a false one. Widen the window rather than tighten it, and remember the cost: a 5m window also smooths the spike you are trying to catch, which is exactly why the burn-rate alerts below pair a short window with a long one.

<!-- clip narrow-window-goes-quiet-on-a-missed-scrape -->

### Histogram quantiles

```promql
# p99 request latency from a histogram, aggregated across all instances.
# This is why histograms beat summaries: buckets ARE aggregatable.
histogram_quantile(
  0.99,
  sum by (le) (rate(http_request_duration_seconds_bucket[5m]))
)

# per-route p95
histogram_quantile(
  0.95,
  sum by (le, route) (rate(http_request_duration_seconds_bucket[5m]))
)
```

Define buckets to straddle your SLO threshold (e.g. for a 300ms p99 target, include `le="0.3"`); `histogram_quantile` linearly interpolates within a bucket, so a coarse bucket near the target gives an inaccurate quantile.

**Read it as follows.** "Find which bucket the 99th-percentile request falls into, then guess where inside that bucket it sits by assuming the requests are spread evenly across it." Prometheus never stores a latency value — only counts per bucket — so every quantile it reports is that guess, and the guess is only as good as the bucket boundaries you chose:

```
  rank      =  q x count(+Inf)
  estimate  =  le_lower  +  (le_upper - le_lower) x (rank - cum_lower)
                                                    -------------------
                                                    (cum_upper - cum_lower)
```

| Symbol | What it is |
|--------|------------|
| `le` | "less than or equal to" — a bucket's upper bound; buckets are cumulative, not disjoint |
| `count(+Inf)` | The top cumulative bucket, i.e. every observation — the denominator for the rank |
| `rank` | Which observation, by position, marks the quantile you asked for |
| `cum_lower` / `cum_upper` | Cumulative counts at the boundaries the rank falls between |

**Walk one example.** 10,000 requests, the same p99 query, two different bucket layouts:

```
  WELL-SIZED buckets: le = 0.1, 0.3, 0.5, 1.0, +Inf
    cumulative counts   8000, 9500, 9800, 9950, 10000
    rank      = 0.99 x 10000                          =  9900
    9800 < 9900 <= 9950  ->  lands in bucket (0.5, 1.0]
    estimate  = 0.5 + (1.0 - 0.5) x (9900-9800)/(9950-9800)
              = 0.5 + 0.5 x (100 / 150)               =  0.833 s

  COARSE buckets: le = 0.1, 1.0, +Inf   (same underlying requests)
    cumulative counts   8000, 9950, 10000
    rank      = 9900
    8000 < 9900 <= 9950  ->  lands in bucket (0.1, 1.0]
    estimate  = 0.1 + (1.0 - 0.1) x (9900-8000)/(9950-8000)
              = 0.1 + 0.9 x (1900 / 1950)             =  0.977 s

  same traffic, 17.2% different answer -- decided purely by bucket layout
```

Nothing about the requests changed between those two blocks; only the boundaries did. The interpolation assumes a uniform spread inside the bucket, and real latency inside a wide bucket is anything but uniform — so a 0.9-second-wide bucket makes the "p99" an artifact of the layout. Two practical consequences: put an `le` exactly on your SLO threshold so the question "what fraction is under 300ms?" is answered by a stored count rather than a guess, and keep bucket sets identical across instances, since `sum by (le)` silently produces nonsense when one pod uses different boundaries.

<!-- clip same-requests-two-different-p99 -->

### OTLP ingestion — accepting OpenTelemetry metrics directly

> **Boundary.** This section is the **receiver's** view: the flag, the config, and the storage
> settings a Prometheus operator has to get right. The **sender's** view — the three ways a
> Collector can reach Prometheus, and OTel's naming rules that force the translation — belongs to
> [opentelemetry_deep_dive](../observability_tracing_and_otel/opentelemetry_deep_dive.md) §6.
> Both pages name `--web.enable-otlp-receiver`; change one and check the other.

Prometheus can accept OTLP push traffic without a Collector translating to remote-write first.
It is **off by default** and turned on with a flag, not a config file entry, because Prometheus
has no authentication of its own and an open write endpoint would be unsafe:

```bash
prometheus --web.enable-otlp-receiver --config.file=prometheus.yml
```

The receiver then listens at **`/api/v1/otlp/v1/metrics`** over HTTP. Point an OTel Collector's
`otlphttp` exporter at it — no `prometheusremotewrite` exporter in between:

```yaml
# otel-collector-config.yaml
exporters:
  otlphttp/prom:
    endpoint: http://prometheus:9090/api/v1/otlp
service:
  pipelines:
    metrics:
      receivers: [otlp]
      exporters: [otlphttp/prom]
```

**The naming question is the one that bites.** OTel metric names are UTF-8 and carry units;
classic Prometheus names are `[a-zA-Z_:][a-zA-Z0-9_:]*`. `otlp.translation_strategy` decides
what happens at the boundary:

| Strategy | What it does | Use when |
|---|---|---|
| `UnderscoreEscapingWithSuffixes` (default) | Escapes to classic names and appends type/unit suffixes (`http.server.duration` → `http_server_duration_seconds`) | Existing dashboards, recording rules and alerts written against classic names |
| `NoUTF8EscapingWithSuffixes` | Keeps the original characters, still appends suffixes | You want OTel-shaped names and every consumer speaks UTF-8 |
| `NoTranslation` | Passes names through untouched | Pure OTel pipeline, no legacy queries |
| `UnderscoreEscapingWithoutSuffixes` | Escapes but drops suffixes | Not recommended — you lose the unit |

```yaml
# prometheus.yml
otlp:
  translation_strategy: UnderscoreEscapingWithSuffixes

storage:
  tsdb:
    out_of_order_time_window: 30m
```

**Why `out_of_order_time_window` belongs in the same conversation.** A scrape pipeline is
ordered by construction — one scraper, one clock, monotonically increasing timestamps. A push
pipeline is not: several Collector replicas batch and retry independently, so samples for the
same series arrive out of sequence and Prometheus's TSDB rejects them by default. Setting a
window (30 minutes covers most Collector retry behaviour) makes those samples land instead of
being dropped as `out-of-order sample` errors. Turning on the OTLP receiver without it is the
classic first-day failure: metrics appear, then intermittently vanish.

### Exemplars — the link from a metric to a trace

An **exemplar** is a single example trace ID attached to one observation inside a histogram
bucket or counter increment. It is what makes "p99 latency spiked" clickable: Grafana renders
exemplars as dots on the latency graph, and clicking a dot opens the exact trace that produced
that slow request in Tempo or Jaeger. Without exemplars, moving from a metric to a trace means
guessing at a time range and a service and hoping the sampler kept something useful.

Storage is **opt-in and in-memory**, enabled with a feature flag and sized with a config entry:

```bash
prometheus --enable-feature=exemplar-storage
```

```yaml
# prometheus.yml
storage:
  exemplars:
    max_exemplars: 100000        # circular buffer; oldest are evicted first
```

On the wire, exemplars ride the OpenMetrics exposition format as a `#` suffix on the sample:

```
http_request_duration_seconds_bucket{le="0.5"} 4711 # {trace_id="a1b2c3d4e5f60718"} 0.42 1755100800
```

Three things to know for an interview. **Exemplars are not persisted** — the buffer is
in-memory and circular, so a Prometheus restart loses them and a small `max_exemplars` on a busy
server evicts them within minutes; long-term exemplar retention is what Remote-Write 2.0 carries
them for. **Scraping them requires the OpenMetrics content type**, which is why an endpoint that
looks fine in a browser can still yield no exemplars. And **the cardinality worry does not
apply**: a trace ID lives in the exemplar, not in the metric's label set, which is exactly the
point — you get per-request traceability without adding a high-cardinality label that would
multiply your series count. That distinction is the answer to "how do you correlate metrics and
traces without exploding cardinality."

### Recording rules (precompute) and alerting rules (evaluate)

```yaml
# rules/recording.yml — compute once, reuse everywhere (dashboards + alerts)
groups:
  - name: api-aggregations
    interval: 30s
    rules:
      - record: job:http_requests:rate5m
        expr: sum by (job) (rate(http_requests_total[5m]))
      - record: job:http_errors:ratio_rate5m
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
            /
          sum by (job) (rate(http_requests_total[5m]))
      - record: job:http_errors:ratio_rate30m
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[30m]))
            /
          sum by (job) (rate(http_requests_total[30m]))
      - record: job:http_errors:ratio_rate1h
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[1h]))
            /
          sum by (job) (rate(http_requests_total[1h]))
      - record: job:http_errors:ratio_rate6h
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[6h]))
            /
          sum by (job) (rate(http_requests_total[6h]))
```

```yaml
# rules/alerting.yml — alert on the cheap precomputed series
groups:
  - name: api-alerts
    rules:
      - alert: HighErrorRate
        expr: job:http_errors:ratio_rate5m{job="api"} > 0.05   # >5% errors
        for: 10m                                            # sustained, avoids flapping
        labels: {severity: page}
        annotations:
          summary: "API error ratio {{ $value | humanizePercentage }} (>5%)"
          runbook: "https://runbooks/api-high-error-rate"
```

`for:` requires the condition to hold continuously before firing — the standard de-flapping mechanism. Recording-rule naming convention: `level:metric:operation` (e.g. `job:http_errors:ratio_rate5m`).

<!-- clip alert-waits-before-it-rings -->

### Multi-window, multi-burn-rate SLO alert (the production pattern)

```yaml
# Page fast on a severe burn (14.4x over 1h), confirmed on a 5m window;
# ticket on a slower sustained burn (6x over 6h), confirmed on 30m.
# Burn rate = (errors / total) / (1 - SLO). 14.4x burns a 30-day budget in ~2 days at sustained.
groups:
  - name: slo-burn
    rules:
      - alert: ErrorBudgetBurnFast
        expr: |
          (job:http_errors:ratio_rate5m{job="api"} > (14.4 * 0.001))
          and
          (job:http_errors:ratio_rate1h{job="api"} > (14.4 * 0.001))
        for: 2m
        labels: {severity: page}
      - alert: ErrorBudgetBurnSlow
        expr: |
          (job:http_errors:ratio_rate30m{job="api"} > (6 * 0.001))
          and
          (job:http_errors:ratio_rate6h{job="api"} > (6 * 0.001))
        for: 15m
        labels: {severity: ticket}
```

Both checks below are independent AND-gates across a short and a long window; the picture makes that pairing click faster than the YAML alone.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    burn(["Error budget<br/>burn rate"]) --> fastCheck{"5m AND 1h<br/>burn over 14.4×"}
    burn --> slowCheck{"30m AND 6h<br/>burn over 6×"}
    fastCheck -->|"both true"| page["Page<br/>for: 2m"]
    slowCheck -->|"both true"| ticket["Ticket<br/>for: 15m"]
    fastCheck -->|"either false"| none(["No alert"])
    slowCheck -->|"either false"| none

    class burn io
    class fastCheck,slowCheck mathOp
    class page lossN
    class ticket req
    class none train
```

Here SLO = 99.9% so the budget is `1 - 0.999 = 0.001`. Multi-window pairing (short + long) avoids both flapping (short-only) and a slow reset (long-only). See burn-rate math in [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md) and routing in [visualization_and_alerting](../visualization_and_alerting/visualization_and_alerting.md).

<!-- clip two-windows-before-the-page -->

**Stated plainly.** "Burn rate 1 means you will spend your entire error budget exactly at the end of the period; burn rate 14.4 means you will spend it 14.4 times faster than that." It converts an error ratio into a deadline, which is what makes the same alert work for a 99.9% and a 99.99% service without retuning thresholds.

```
  burn_rate  =  observed error ratio  /  (1 - SLO)
  budget consumed in a window  =  burn_rate x (window / period)
```

| Symbol | What it is |
|--------|------------|
| `1 - SLO` | The error budget as a ratio — 0.001 for a 99.9% target |
| `burn_rate` | Multiple of the sustainable error rate you are currently running at |
| `period` | The SLO window the budget is defined over — 30 days = 720 hours here |
| `window` | The range the alert measures over (`1h`, `6h`) — the alert's reaction time |

**Walk one example.** Where 14.4 and 6 actually come from, and what they mean in error-rate terms:

```
  period = 30 days = 720 h,  budget = 0.001 (99.9% SLO)

  FAST page: "burn 2% of the budget in 1 hour"
    burn = 0.02 x 720 / 1        =  14.4
    error ratio to trip it       =  14.4 x 0.001  =  0.0144  =  1.44% errors
    time to exhaust at that rate =  720 / 14.4    =  50 h    =  ~2.1 days

  SLOW ticket: "burn 5% of the budget in 6 hours"
    burn = 0.05 x 720 / 6        =  6.0
    error ratio to trip it       =  6.0 x 0.001   =  0.006   =  0.6% errors
    time to exhaust at that rate =  720 / 6       =  120 h   =  5 days

  reference:  burn = 1.0  ->  720 / 1  =  720 h  =  exactly 30 days (by definition)
```

Note that neither number is a latency or an error count — they are both *deadlines*, which is why 14.4 pages and 6 only tickets. A 1.44% error rate leaves you ~2 days from a blown budget and warrants waking someone; 0.6% leaves five days and can wait for business hours. The comment in the YAML above ("14.4x burns a 30-day budget in ~2 days") is that `720 / 14.4 = 50 h` line, and the AND-pairing gives each window one job: the 1-hour window shows that real budget is gone, so a small, short blip does not page, and the 5-minute window shows that the errors still happen, so the alert stops soon after the fix. A short and hard burst still pages: one minute of 100% errors is 1.67% over the hour, above the 1.44% line.

---

## 7. Real-World Examples

- **Kubernetes monitoring stack (kube-prometheus-stack)**: node_exporter (host metrics), kube-state-metrics (object state: deployments, pods, replicas), cAdvisor (container CPU/memory), and the Prometheus Operator wiring `ServiceMonitor`/`PodMonitor` CRDs to scrape config. This is the default observability install on most clusters.
- **SoundCloud / origin**: Prometheus was built at SoundCloud to monitor a microservices fleet where push-based, host-centric tools (Nagios-era) couldn't model dynamic, dimensional service metrics.
- **Cloudflare**: runs Prometheus at massive scale with functional sharding and long-term storage, and authored tooling for cardinality analysis (`pint` for rule linting).
- **Grafana Labs**: built Mimir (Cortex-derived) to back Grafana Cloud's metrics, ingesting tens of millions of active series per tenant via Prometheus `remote_write`.
- **Thanos at scale**: organizations with many clusters run a Prometheus per cluster with a Thanos sidecar shipping to S3, and a global Thanos Querier giving a single pane across all clusters with 1+ year retention via downsampling.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Collection | Pull (scrape) | Push (Pushgateway/remote) | Target health visibility vs short-lived jobs |
| Latency metric | Histogram | Summary | Fleet-wide aggregatable quantiles vs cheaper per-instance |
| Long-term storage | Local retention only | Thanos/Mimir/Cortex | Simplicity vs months/years + global view |
| Scale-out | Federation | Remote-write to Cortex/Mimir | Simple aggregates vs full horizontal scale |
| Long-term store media | Object storage (Thanos/Mimir) | Block storage (VictoriaMetrics) | Cheaper GB-month vs lower latency, and disk you must size and grow |
| Query cost | Ad-hoc PromQL | Recording rules | Flexibility vs precomputed speed |
| Cardinality | Rich labels | Bounded labels | Query power vs RAM/cost |
| HA | Two identical Prometheis | Single + remote backup | Dedup complexity (Thanos) vs simplicity |

---

## 9. When to Use / When NOT to Use

**Use Prometheus when:** you need metrics for cloud-native/Kubernetes workloads, real-time alerting, SLO tracking, and dashboards; you want a dimensional model and a powerful query language; and your data is numeric aggregates (rates, gauges, latencies). It's the default and integrates with virtually everything.

**Reconsider / pair with something else when:** you need long-term retention or global multi-cluster views (add Thanos/Mimir/Cortex — Prometheus alone is local and bounded); you need per-event/high-cardinality analytics like per-request tracing (use tracing — [observability_tracing_and_otel](../observability_tracing_and_otel/observability_tracing_and_otel.md)) or log search ([observability_logging](../observability_logging/observability_logging.md)); you need exact event counts with no scrape-interval gaps (metrics are sampled); or you're billing/auditing where every event must be captured losslessly (use logs/events). Prometheus is for *aggregates over time*, not a record of every individual event.

---

## 10. Common Pitfalls

**Pitfall 1 — High-cardinality labels (the canonical Prometheus outage).**

```promql
# BROKEN: unbounded labels create one series per unique value -> millions of series -> OOM.
http_requests_total{user_id="u-8f3a", request_id="r-91c2", path="/orders/8842/items/5"}
#  -> user_id (5M) x request_id (unbounded) x path-with-ids (unbounded) = explosion
#  Prometheus holds the head block in RAM; this OOM-kills the server and loses recent data.
```

```yaml
# FIX 1: never put unbounded IDs in labels. Use a bounded route TEMPLATE.
http_requests_total{method="GET", route="/orders/:id/items/:item", status="200"}

# FIX 2: until the app ships FIX 1, drop the whole offending metric at ingest.
metric_relabel_configs:
  - source_labels: [__name__]
    regex: http_requests_total
    action: drop
```

Do not use `labeldrop` on `user_id` here. It does not add the series up. The series that are left have the same labels, so Prometheus keeps the first sample of each scrape and drops the others as duplicates, and the count is wrong. `labeldrop` is safe only when the series stay unique without the label.

<!-- clip labeldrop-makes-samples-collide -->

(Per-request identifiers belong in traces/logs, not metrics — see [observability_tracing_and_otel](../observability_tracing_and_otel/observability_tracing_and_otel.md).)

**Pitfall 2 — Alerting on a raw counter or using `irate` for alerts.** A counter only increases, so `http_errors_total > 100` fires forever once crossed; and `irate` over a 5m alert window is noisy/flappy. FIX: alert on `rate(...[5m])` (or a recording rule) with a `for:` clause for sustained-condition de-flapping.

**Pitfall 3 — Pushgateway for long-lived services.** Pushing from a long-running service breaks target-health semantics (`up` is meaningless), keeps stale series alive forever (no automatic expiry), and centralizes a SPOF. FIX: scrape long-lived services directly; reserve Pushgateway strictly for short-lived batch jobs, and delete the group only after Prometheus has scraped it, for example just before the next run. A job that deletes its own group at its end can leave nothing to scrape.

**Pitfall 4 — Mismatched histogram buckets.** Default buckets that don't straddle your SLO threshold make `histogram_quantile` interpolate across a too-wide bucket, so your "p99" is fiction. FIX: choose buckets around your target (`le="0.1","0.3","0.5","1"` for a 300ms SLO) and keep bucket sets consistent across instances so `sum by (le)` is valid. When one pod has no `le="0.3"` bucket, the sum for 0.3 counts only the other pods, while the total counts all of them, so fast requests look slow.

<!-- clip missing-boundary-loses-one-pods-count -->

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Prometheus | Pull-based metrics server, TSDB, PromQL, rule eval |
| Alertmanager | Dedupe/group/route alerts (see [visualization_and_alerting](../visualization_and_alerting/visualization_and_alerting.md)) |
| node_exporter | Host metrics (CPU, memory, disk, network) |
| kube-state-metrics | Kubernetes object state (deployments, pods, replicas) |
| cAdvisor | Per-container resource usage |
| blackbox_exporter | Probe endpoints (HTTP/TCP/ICMP/DNS) for SLO synthetics |
| Pushgateway | Metrics for short-lived batch jobs |
| Prometheus Operator | ServiceMonitor/PodMonitor CRDs on Kubernetes |
| Thanos | Long-term object storage, global query, HA dedup, downsampling |
| Grafana Mimir / Cortex | Horizontally scalable, multi-tenant remote-write backend |
| VictoriaMetrics | Prometheus-compatible TSDB on block storage; single-node or `vminsert`/`vmselect`/`vmstorage` cluster; MetricsQL |
| vmagent | Lightweight scrape and `remote_write` agent with an on-disk buffer; can shard and replicate across several remote URLs |
| pint / promtool | Rule linting, cardinality checks, config validation |
| Grafana | Dashboards over PromQL (see [visualization_and_alerting](../visualization_and_alerting/visualization_and_alerting.md)) |
| OpenMetrics | Exposition-format specification, now developed inside the Prometheus project; Prometheus 3.15 scrapes the OpenMetrics 2.0 format |
| Prometheus Agent mode | Scrape-and-`remote_write` only: no TSDB, no rules, no queries — for edge/forwarding tiers |
| Remote-Write 2.0 (**experimental**, spec 2.0-rc.7) | Protocol version carrying metadata, exemplars, created timestamps and native histograms, with string interning to shrink payloads; sender and receiver negotiate 2.0 vs 1.0 per connection via `Content-Type` and `X-Prometheus-Remote-Write-Version`, a 2.0 sender falling back on a 415 |

---

## 12. Interview Questions with Answers

**Q: Why is Prometheus pull-based instead of push-based, and when do you push?**
**Short:** Prometheus pulls so it can observe target health via the `up` metric, centralize scrape config, and avoid targets needing to know where to send data.

Prometheus scrapes targets so it can observe target health directly (the synthetic `up` metric is 0 when a scrape fails), keep scrape configuration centralized, and avoid every target needing to know where to send data. Push makes sense only for short-lived jobs that exit before a scrape can reach them — those use the Pushgateway, which Prometheus then scrapes. Use pull for everything long-lived; reserve push for batch jobs.

**Q: What is cardinality and why does it dominate Prometheus capacity planning?**
**Short:** Cardinality is the number of distinct time series — the product of label-value combinations — and it dominates Prometheus's in-memory RAM cost.

Cardinality is the number of distinct time series, which equals the product of label-value combinations for each metric. Prometheus keeps the active series index and head block in memory (roughly 1–2 KB per series), so a label like `user_id` with 5M values creates 5M series and OOM-kills the server. You plan RAM around active series count and aggressively keep labels bounded; per-request identifiers go to traces/logs, not labels.

**Q: Explain counter vs gauge vs histogram vs summary.**
**Short:** Counters only increase (query with `rate()`); gauges move up and down; histograms bucket data into aggregatable quantiles; summaries compute unaggregatable quantiles client-side.

A counter only increases and resets to zero on restart (requests, errors) — you query its `rate()`. A gauge moves up and down (memory, queue depth). A histogram buckets observations and exposes `_bucket`/`_sum`/`_count`, letting you compute aggregatable quantiles across instances with `histogram_quantile`. A summary computes quantiles client-side, which are cheaper but cannot be aggregated across instances (you can't average percentiles) — prefer histograms for fleet-wide latency. A histogram can be exposed classically (one `_bucket` series per boundary, fixed at instrumentation time) or natively (one series carrying exponentially-spaced, auto-adapting buckets), and the native form gives better tail accuracy at a fraction of the cardinality; enable it with `scrape_native_histograms`.

**Q: Why use `rate()` on counters, and how does it handle restarts?**
**Short:** `rate()` turns a monotonic counter into a per-second trend and automatically corrects for counter resets caused by process restarts.

`rate(counter[5m])` computes the per-second average increase over the window, turning a meaningless monotonic value into a trend you can graph and alert on. It automatically detects counter resets (a value dropping to a lower number implies a process restart) and corrects for them, so a service restart doesn't show as a huge negative spike. Use `rate` for alerts/graphs, `increase` for "how many in this window," and avoid `irate` for alerts because it's noisy.

**Q: What's the difference between recording rules and alerting rules?**
**Short:** Recording rules precompute and store a PromQL expression as a new series for reuse; alerting rules evaluate a condition and fire to Alertmanager when true.

Recording rules precompute a PromQL expression on a schedule and store the result as a new series (named `level:metric:operation`), so expensive queries reused across dashboards and alerts run once instead of per-query. Alerting rules evaluate a boolean condition and, when true for the `for:` duration, emit an alert to Alertmanager. The pattern is: compute the SLI ratio as a recording rule, then write cheap, fast alerting rules on top of that precomputed series.

**Q: How does the `for:` clause prevent alert flapping?**
**Short:** The `for:` clause requires an alert condition to stay true continuously for a set duration before firing, so a transient spike that clears never pages.

`for:` requires the alert expression to remain true continuously for that duration before the alert transitions from pending to firing, so a one-off spike that clears within the window never pages anyone. For example `for: 10m` on a 5% error-rate condition means the error rate must stay above 5% for 10 straight minutes. Combine it with multi-window burn-rate logic for SLO alerts so you get both fast detection on severe burns and de-flapping on transient blips.

**Q: How do multi-window, multi-burn-rate SLO alerts work?**
**Short:** They fire only when the error-budget burn rate exceeds a threshold over both a long window and a short confirmation window simultaneously, ANDed together.

You alert when the error-budget burn rate exceeds a threshold over both a long window and a short confirmation window simultaneously, ANDed together. A fast page fires at ~14.4x burn over 1h confirmed by a 5m window (consumes ~2% of a 30-day budget in an hour); a slower ticket fires at ~6x over 6h confirmed by 30m. The long window ensures that real budget is gone; the short window ensures that the errors still happen, so the alert stops soon after they end.

**Q: How does Prometheus store data, and what limits single-node retention?**
**Short:** Prometheus writes samples to an in-memory head block backed by a WAL, cuts them into immutable 2-hour blocks, and retention is bounded by local disk.

Samples land in an in-memory head block (backed by a WAL for crash recovery), which is cut to immutable 2-hour on-disk blocks and then compacted into larger blocks. Retention is bounded by local disk (`--storage.tsdb.retention.time`, commonly 15–90 days) and there's no native cross-instance aggregation or HA dedup. For long-term and global views you add Thanos (sidecar ships blocks to object storage) or remote-write into Cortex/Mimir.

**Q: Compare Thanos, Cortex, and Mimir.**
**Short:** Thanos adds a sidecar shipping local blocks to object storage with minimal Prometheus change; Cortex and its AGPL fork Mimir ingest remote_write into a clustered multi-tenant backend.

All three add long-term storage and horizontal/global scale on top of Prometheus. Thanos uses a sidecar that ships local TSDB blocks to object storage with a Querier that fans out across sidecars and a Store Gateway, plus a Compactor for dedup and downsampling — minimal change to existing Prometheus. Cortex and Grafana Mimir — Mimir is Grafana Labs' AGPLv3 fork of Cortex, while Cortex itself continues as an Apache-2.0 CNCF project — both take Prometheus `remote_write` into a clustered, multi-tenant ingest/query system designed for tens of millions of series per tenant; Mimir is the more commonly chosen of the two for new builds and is the simpler to operate. Choose Thanos for an additive sidecar model, Mimir for a fully clustered remote-write backend.

**Q: When would you pick VictoriaMetrics over Thanos or Mimir?**
**Short:** Pick VictoriaMetrics when you want the fewest moving parts and fast queries on block storage; pick Thanos or Mimir when cheap object-storage retention or built-in downsampling matters more.

Pick VictoriaMetrics when operational simplicity and query latency on block storage matter most. A single-node binary takes `remote_write` and covers many fleets, and the cluster edition has only three roles (`vminsert`, `vmselect`, `vmstorage`) with no object-store dependency. Thanos and Mimir keep long-term data in object storage, which costs less per GB-month and grows without disk planning, and Thanos includes downsampling in the open-source Compactor, while VictoriaMetrics keeps downsampling and per-label retention filters in its Enterprise edition. Two compatibility details also come up: VictoriaMetrics answers queries in MetricsQL, which accepts PromQL but intentionally does not extrapolate `rate()` and `increase()`, so a number can differ slightly from what Prometheus shows for the same query; and its licence is Apache 2.0, while Mimir is AGPLv3, which some legal teams treat differently. A sound rule is to choose by the storage medium you want to operate: disks you size (VictoriaMetrics) or a bucket you never size (Thanos, Mimir).

**Q: You add a `vmstorage` node to a VictoriaMetrics cluster that is almost out of disk. Why does this not help at once?**
**Short:** VictoriaMetrics does not rebalance existing data onto new vmstorage nodes; only new samples go there, and the old nodes stay full until retention removes their data.

VictoriaMetrics does not rebalance existing data onto new `vmstorage` nodes. `vminsert` starts to send a share of new samples to the new node, but every byte already written stays on the old nodes until it falls out of retention, so the full disks stay full. The nodes are shared-nothing and never copy data between themselves, which is what keeps them simple to run and is also why this gap exists. The practical rule is to add `vmstorage` capacity when disk use crosses a threshold well below full, and to watch free disk per node rather than cluster-wide totals, because an uneven cluster can have one node at its limit while the average looks safe.

**Q: What's the difference between `relabel_configs` and `metric_relabel_configs`?**
**Short:** `relabel_configs` runs pre-scrape on target meta-labels to select and rewrite targets; `metric_relabel_configs` runs post-scrape to drop noisy series.

`relabel_configs` runs before the scrape and operates on the target's meta-labels — it selects which targets to scrape (`keep`/`drop`) and rewrites target labels like `__address__` and `namespace`. `metric_relabel_configs` runs after the scrape on the resulting samples — it's where you drop noisy or high-cardinality series (`drop`) before they hit the TSDB. Use `labeldrop` there only when the series stay unique without the label, because it does not add series up. Together they are your primary cardinality and cost-control levers.

**Q: How do you compute a p99 latency across all instances of a service?**
**Short:** Use `histogram_quantile` over `sum by (le) (rate(..._bucket[5m]))`, which works because histogram buckets are additive across instances, unlike summary quantiles.

Use `histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`: you `rate()` each bucket, `sum by (le)` to aggregate buckets across instances, then interpolate the 99th percentile. This works because histogram buckets are additive across instances, unlike summary quantiles. Make sure your bucket boundaries straddle the SLO threshold, or the interpolation across a too-wide bucket gives an inaccurate quantile.

**Q: How does Prometheus handle service discovery in Kubernetes?**
**Short:** `kubernetes_sd_configs` discovers pods, services, and endpoints from the Kubernetes API as targets, tagged with `__meta_kubernetes_*` meta-labels.

`kubernetes_sd_configs` queries the Kubernetes API for pods/services/endpoints/nodes and turns them into targets with `__meta_kubernetes_*` meta-labels. `relabel_configs` then filters to opted-in targets (e.g. `keep` pods with a `prometheus.io/scrape: "true"` annotation), sets the scrape port and path, and copies useful meta-labels (namespace, pod) onto the series. The Prometheus Operator abstracts this with `ServiceMonitor`/`PodMonitor` CRDs so teams declare scraping without editing the central config.

**Q: What is the `up` metric and why is it useful?**
**Short:** `up` is a synthetic gauge that is 1 if a target's last scrape succeeded and 0 if it failed, making it the foundation of pull-based target-health alerting.

`up` is a synthetic gauge Prometheus emits per target: 1 if the last scrape succeeded, 0 if it failed. It's the foundation of target-health alerting — `up == 0 for: 5m` tells you a target is down or unreachable, independent of any application metric. Because pull-based scraping owns the connection, `up` is reliable in a way push systems can't replicate (a silent target simply stops being scrapeable).

**Q: How would you reduce cardinality on an already-overloaded Prometheus?**
**Short:** Find offending metrics and labels with `topk`/`count by` queries, drop those metrics with `metric_relabel_configs`, and replace raw IDs with bounded route templates in the app.

First identify the offenders with `topk(20, count by (__name__)({__name__=~".+"}))` and `count by (label)` queries (or `pint`/tsdb tools) to find which metrics/labels dominate. Then drop the worst metrics at ingest with a `metric_relabel_configs` `drop` rule, remove ID labels and use bounded route templates in instrumentation, and move per-request identifiers to traces/logs. For sustained scale, shard scraping functionally or remote-write into Mimir/Cortex.

**Q: How do you make Prometheus highly available without duplicate alerts?**
**Short:** Run two identical Prometheus instances scraping the same targets so Alertmanager can dedup identical alerts, and put Thanos Querier in front to dedup queries.

Run two identical Prometheus instances scraping the same targets so a single failure doesn't lose data or alerting; both send to Alertmanager, which deduplicates identical alerts by their label set so on-call gets one page, not two. For HA queries and dedup of the two replicas' data, put Thanos Querier in front (it dedupes by a configured replica label). The pattern is: redundant collection plus Alertmanager dedup for alerts and Thanos dedup for queries.

**Q: You point an OTel Collector at Prometheus's OTLP endpoint. Metrics appear, then intermittently vanish. What is wrong?**
**Short:** Samples are being rejected as out-of-order — several Collector replicas push independently, so you must set `out_of_order_time_window`, which a scrape pipeline never needed.

Prometheus is rejecting samples as out-of-order, and the reason is that you swapped an ordered pipeline for an unordered one. A scrape pipeline is monotonic by construction: one scraper, one clock, timestamps that only move forward. A push pipeline is not — several Collector replicas batch and retry on their own schedules, so two samples for the same series can arrive with the later timestamp first, and the TSDB drops the second with an `out-of-order sample` error. The fix is to give the TSDB a tolerance window, which is off by default: `storage.tsdb.out_of_order_time_window: 30m` covers most Collector retry behaviour. Confirm the diagnosis before changing anything by watching `prometheus_tsdb_out_of_order_samples_total`, which counts the samples refused while the window is off, rather than inferring it from the gaps. Also remember the receiver itself is opt-in: it only listens at `/api/v1/otlp/v1/metrics` when Prometheus was started with `--web.enable-otlp-receiver`, because Prometheus has no authentication of its own and an open write endpoint would be unsafe.

**Q: How do you let an engineer jump from a p99 latency spike to the trace that caused it, without exploding cardinality?**
**Short:** Exemplars — a trace ID attached to an individual observation rather than added as a metric label, so it carries no series-count cost at all.

Use exemplars, which attach a trace ID to an *observation* rather than to the metric's label set. This is the whole point: putting `trace_id` in a label would create one time series per request and destroy the server, whereas an exemplar rides alongside a histogram bucket increment and costs nothing in series count. Grafana renders them as clickable dots on the latency graph that open the exact slow trace in Tempo or Jaeger. Three things to get right in practice. Storage is opt-in and in-memory — start Prometheus with `--enable-feature=exemplar-storage` and size `storage.exemplars.max_exemplars` (100,000 is a reasonable start), remembering the buffer is circular so a restart loses them and a busy server evicts them within minutes. Scraping them requires the OpenMetrics content type, which is why an endpoint that looks correct in a browser can still yield none. And because they are not persisted locally, long-term exemplar retention is one of the things Remote-Write 2.0 exists to carry. Instrument the handful of histograms an on-call actually pages on rather than everything; exemplars are for the hop from symptom to trace, not a second telemetry pipeline.

**Q: Should you move your fleet to Remote-Write 2.0?**
**Short:** Not as a default, because the spec is still experimental at 2.0-rc.7 and reserves the right to break compatibility, so adopt it only where its payload savings or exemplar carriage solve a measured problem.

Not as a blanket default, because it is still experimental. The specification sits at 2.0-rc.7 and explicitly reserves the right to break compatibility based on early-adopter feedback, so treat it as a negotiated upgrade on specific links rather than a fleet-wide flag day. What it buys is real: metadata, exemplars, created timestamps and native histograms travel in-band, and string interning shrinks payloads noticeably on high-label-count series, which matters most on an expensive egress path or into a backend you are billed by ingest for. The safety property that makes incremental adoption workable is content negotiation: a sender advertises `Content-Type: application/x-protobuf;proto=io.prometheus.write.v2.Request` with `X-Prometheus-Remote-Write-Version: 2.0.0`, and a receiver that does not understand it answers 415, at which point a 2.0 sender falls back to 1.0 rather than dropping data. So the practical answer is to enable it on one link where you can measure the payload reduction or where you actually need exemplars downstream, verify the negotiation is landing on 2.0 rather than silently falling back, and leave the rest on 1.0 until the spec is final.

---

## 13. Best Practices

- **Treat labels as a budget.** Only bounded, low-cardinality dimensions; never `user_id`/`request_id`/raw paths. Use route templates and drop offending metrics with `metric_relabel_configs`.
- **Store counters, query `rate()`.** Alert on rates/ratios with a `for:` clause, not on raw counters or `irate`.
- **Prefer histograms** for latency so quantiles are aggregatable; size buckets around SLO thresholds.
- **Precompute with recording rules** (`level:metric:operation`) and alert on the cheap precomputed series.
- **Adopt SLO-based, multi-window burn-rate alerts** instead of static thresholds (see [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md)).
- **Plan RAM around active series**; monitor `prometheus_tsdb_head_series` and set cardinality alerts on yourself.
- **Add long-term storage early** (Thanos/Mimir) rather than after you've outgrown local retention; run HA pairs with Alertmanager dedup.
- **Lint rules** with `promtool`/`pint` in CI; instrument apps via standard client libraries (see [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md)).

---

## 14. Case Study

### Scenario: A growing API platform OOM-kills Prometheus and misses an outage

A SaaS company instruments its API with a Prometheus client library. Traffic grows from 1M to 50M requests/day. Engineers, wanting rich dashboards, added `user_id`, `tenant_id`, and the full `path` (with embedded IDs) as labels on `http_requests_total`. After a marketing launch, active series jumped from 200K to 6.5M, Prometheus consumed 11 GB of head RAM, and got OOM-killed every few hours — losing recent data exactly when an incident hit, so the error-rate alert never fired.

```promql
# BROKEN: cardinality bomb + an alert on a precomputed-but-broken series
http_requests_total{user_id="u-8f3a2", tenant_id="t-991", path="/orders/88421/items/5", status="500"}
#  6.5M active series, head RAM 11 GB -> OOMKilled -> WAL replay -> data gaps -> blind during incident
```

```yaml
# FIX 1: cut cardinality in instrumentation. The app stops sending user_id, tenant_id and the raw path:
#   http_requests_total{method, route="/orders/:id/items/:item", status}
# until that release is out, drop the metric at ingest so that the server stays up
# while this rule is active, every alert on http_requests_total has no data
metric_relabel_configs:
  - source_labels: [__name__]
    regex: http_requests_total
    action: drop

# FIX 2: precompute the SLI and alert with multi-window burn rate (SLO 99.9%, budget 0.001)
groups:
  - name: api
    rules:
      - record: job:http_errors:ratio_rate5m
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[5m]))
            / sum by (job) (rate(http_requests_total[5m]))
      - record: job:http_errors:ratio_rate1h
        expr: |
          sum by (job) (rate(http_requests_total{status=~"5.."}[1h]))
            / sum by (job) (rate(http_requests_total[1h]))
      - alert: ErrorBudgetBurnFast
        expr: |
          (job:http_errors:ratio_rate5m{job="api"} > (14.4 * 0.001))
          and
          (job:http_errors:ratio_rate1h{job="api"} > (14.4 * 0.001))
        for: 2m
        labels: {severity: page}
        annotations:
          runbook: "https://runbooks/api-error-budget-burn"
```

```yaml
# FIX 3: add long-term storage + HA so an OOM never blinds you again.
# - run two identical Prometheis; Alertmanager dedups alerts.
# - Thanos sidecar ships 2h blocks to S3; Querier gives a global, deduped view + 1y retention.
```

After the fixes, active series fell from 6.5M to ~180K, head RAM dropped to ~600 MB, and Prometheus stopped OOMing. The multi-window burn-rate alert paged on the next error spike as soon as both windows were over the limit for 2 minutes, and the HA pair plus Thanos meant no data gaps during the incident. The `user_id`/`tenant_id` analytics that motivated the bad labels moved to the logging/tracing pipeline where per-entity breakdowns belong.

```mermaid
xychart-beta
    title "Active series: baseline vs cardinality bomb vs after fix"
    x-axis ["Baseline", "Cardinality bomb", "After fix"]
    y-axis "Active series (millions)" 0 --> 7
    bar [0.2, 6.5, 0.18]
```

The cardinality bomb pushed active series to 6.5M — about 32x the 200K pre-launch baseline; the fix cut that to ~180K, the ~36x drop the team measured, landing even below where they started.

**Outcome:** cardinality dropped ~36x, the server became stable, alerting became SLO-driven and reliable, and the team learned the cardinal rule — labels are for bounded dimensions, identifiers are for logs and traces.

**Discussion questions:**
1. Why did putting `user_id` in a metric label cause an outage, and where should that dimension have lived instead?
2. How does the multi-window burn-rate alert detect a real outage fast while avoiding flapping on transient spikes?
3. What does adding a Thanos sidecar + HA pair buy you that a single longer-retention Prometheus does not?

---

**Cross-references:** [visualization_and_alerting](../visualization_and_alerting/visualization_and_alerting.md) (Grafana dashboards + Alertmanager routing over these metrics), [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md) (SLIs/SLOs and burn-rate math expressed in PromQL), [observability_logging](../observability_logging/observability_logging.md) and [observability_tracing_and_otel](../observability_tracing_and_otel/observability_tracing_and_otel.md) (the other two pillars; where high-cardinality per-event data belongs), [../../backend/observability_and_monitoring](../../backend/observability_and_monitoring/observability_and_monitoring.md) (application-level instrumentation with client libraries — owned there), [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) (controller/reconcile model and the cluster Prometheus monitors), [cross_cutting/prometheus_cardinality_and_scale](../case_studies/cross_cutting/prometheus_cardinality_and_scale.md) (deep dive on cardinality and scaling).
