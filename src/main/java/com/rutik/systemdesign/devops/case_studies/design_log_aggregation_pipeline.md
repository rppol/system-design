# Design a High-Volume Log Aggregation Pipeline

> A log pipeline is a city's storm-drain system: it must swallow a once-a-year flash flood without backing up into anyone's basement, route the water somewhere cheap, and still let an inspector find one specific drop the next morning.

**Key insight**: The pipeline's only non-negotiable promise is *do not drop logs under backpressure* — and the only way to keep that promise at 50 TB/day is to push durability to the edge (agent disk buffers) and absorb the surge in a decoupling buffer (Kafka), so that a slow downstream index degrades into *delay* rather than *loss*.

---

## Intuition

> Think of every agent as a person holding a bucket under a leaking pipe: if the drain (the indexer) clogs, the bucket (the agent's disk buffer) must hold the water until the drain clears — it must never tip the bucket onto the floor.

**Key insight**: Logs are write-once, read-rarely. 99% of the 50 TB ingested today will never be queried; the 1% that is queried is queried during an incident when speed matters most. The whole architecture is shaped by this asymmetry — make writes cheap and durable, make the *recent* slice fast, and tier everything else to object storage at $0.023/GB.

**Mental model**: A log pipeline is a series of buffers connected by transport, terminating in two storage classes. Each stage has a bounded capacity and a backpressure signal that propagates *upstream*. When the indexer slows, the buffer fills; when the buffer fills, the agent buffers to disk; when the disk fills, the agent finally sheds load — but by design that last step almost never fires because Kafka gives you hours of runway. Every design decision is "where does the water go when the next stage is slow?"

**Why this system exists**: At 4000 services emitting structured logs, no single Elasticsearch cluster or single Loki instance can hold the working set, and no single agent config survives a 5x traffic spike during an incident (incidents *cause* log spikes — error logs, retries, stack traces). You need a pipeline that decouples producers from consumers, parses and redacts PII inline, isolates tenants so one team's `DEBUG`-in-prod cardinality bomb does not blind everyone else, and tiers storage so the bill scales with *value* (recent = hot, old = cold) rather than with raw volume. Build this wrong and you either lose logs during the exact incident you needed them for, or you spend $4M/year indexing logs nobody reads.

---

## 1. Requirements Clarification

### Functional Requirements

- **Collection**: collect logs from ~4000 services across ~50 Kubernetes clusters plus ~2000 VMs/bare-metal hosts. Support container stdout/stderr, file tails, syslog, and structured JSON.
- **Parsing**: parse multiline stack traces (Java/Python), structured JSON, and common text formats (nginx, syslog RFC5424) into a normalized schema with `timestamp`, `service`, `level`, `trace_id`, `message`, and arbitrary structured fields.
- **PII redaction**: redact emails, credit-card numbers, SSNs, bearer tokens, and configurable per-tenant patterns *before* the data lands in any queryable store.
- **Buffering / backpressure**: absorb a 5x ingest surge for at least 4 hours without dropping a single log line.
- **Storage tiers**: 30-day hot, queryable store; 1-year cold archive in object storage with on-demand rehydration.
- **Query**: label-filter + full-text/grep over the hot tier; slower scan-and-rehydrate over the cold tier.
- **Multi-tenancy**: per-tenant ingest quotas, retention, RBAC, and query isolation across ~120 tenants.
- **Retention tiering**: automatic lifecycle from hot → cold → delete based on per-tenant policy.

### Non-Functional Requirements

| Dimension | Target |
|-----------|--------|
| Ingest volume | 50 TB/day raw ≈ **580 MB/s average**, **2.9 GB/s peak** (5x) |
| Event rate | ~580K events/sec avg (avg log line ~1 KB), ~2.9M events/sec peak |
| Durability | **Never drop logs under backpressure** — 4h of surge runway minimum |
| Ingest-to-queryable lag | p99 < 60s under normal load; < 5 min under normal daily peak; during a 5x incident surge lag may grow but the backlog must drain before Kafka's 8 h retention (§10) |
| Query latency | p99 < **3s** for last-24h label-filtered queries; < 30s for 7-day; minutes for cold-tier |
| Ingest availability | 99.95% (write path must survive single-AZ loss) |
| Query availability | 99.9% (read path may degrade before write path) |
| Hot retention | **30 days** queryable |
| Cold retention | **1 year** in object storage |
| PII redaction | 100% of known patterns redacted pre-storage; zero plaintext PII in any index |
| Per-tenant blast radius | one tenant's volume spike must not degrade another tenant's ingest or query |
| Cost target | < $1.2M/year all-in (see §2) |

### Out of Scope

- Metrics and traces — this is logs only. Correlation to traces happens via `trace_id` propagation; the metrics/trace stores are designed in [`design_observability_platform.md`](./design_observability_platform.md).
- Application instrumentation / logging SDKs — we standardize on structured JSON output but do not build the libraries.
- SIEM / security analytics on logs — a separate downstream consumer reads from the same Kafka topics.
- Real-time alerting on log patterns — a Flink job consumes Kafka; its design is a separate doc.

See [`../observability_logging/observability_logging.md`](../observability_logging/observability_logging.md) for the single-system logging module this case study composes into a platform.

> **Scenario note.** This is a different organisation from the one in [`design_observability_platform.md`](./design_observability_platform.md), which handles 20 TB/day of logs with 90-day total retention. Here the volume is 50 TB/day with 30-day hot and 1-year cold retention. Compare the designs, not the numbers.

---

## 2. Scale Estimation

All numbers derive from the §1 targets. The two lines that dominate the bill are **hot-tier storage + index overhead** and **Kafka retention**.

### Ingest math

```
50 TB/day raw
  / 86,400 s/day            = 0.58 TB per 86.4 ks = 580 MB/s average
  x 5 (peak multiplier)     = 2.9 GB/s peak
avg log line                = 1 KB
events/sec average          = 580 MB/s / 1 KB = ~580,000 events/sec
events/sec peak             = ~2,900,000 events/sec
```

### Kafka sizing

Kafka is the surge buffer. We must hold 4 hours of *peak* to guarantee no drops.

```
peak throughput            = 2.9 GB/s
4 hours of peak runway     = 2.9 GB/s x 14,400 s = ~41.7 TB
Kafka compression (lz4)    = ~4x on JSON logs    => ~10.4 TB on disk
replication factor         = 3                   => ~31 TB Kafka disk for the buffer
```

Per-partition sustainable throughput on NVMe brokers is ~10–30 MB/s for durable writes with RF=3. Size for peak:

```
partitions needed (write)  = peak / per-partition
                           = 2,900 MB/s / 15 MB/s ≈ 193 partitions
round up for headroom + rebalance => 256 partitions on the main logs topic
```

### Storage math (hot tier)

JSON logs compress ~**10x** with zstd. Index overhead differs wildly by store:

```
30 days raw                = 50 TB/day x 30 = 1,500 TB raw
after 10x compression      = 150 TB compressed payload
```

| Store | Index overhead | 30-day footprint | Notes |
|-------|----------------|------------------|-------|
| Loki (labels only) | ~1.05x on compressed chunks | ~158 TB | chunks in S3, tiny index in BoltDB/TSDB |
| OpenSearch (index everything) | ~1.0x–1.5x of *raw* | ~1,500–2,250 TB | inverted index roughly equals raw size |
| OpenSearch (selective fields) | ~0.4x of raw | ~600 TB | only index `service`,`level`,`trace_id` + keyword fields |

This single table is the central cost driver: indexing every field in OpenSearch costs ~10–14x more storage than Loki's label-only model.

### Cost math (monthly, AWS us-east-1, approximate)

Hot SSD (gp3/io2 or instance NVMe) ≈ **$0.08–0.125/GB-month**; S3 Standard ≈ **$0.023/GB-month**; S3 Standard-IA ≈ $0.0125/GB-month; S3 Glacier Instant Retrieval ≈ $0.004/GB-month.

```
Loki hot index (TSDB on gp3)        ~5 TB     x $0.10/GB  = $512/mo
Loki chunks in S3 (30-day hot)      158 TB    x $0.023/GB = $3,634/mo
Cold tier S3 (1-year raw 18,250 TB / 10x comp = 1,825 TB, 5 TB/day)
   0-90d    450 TB x $0.0125 (Standard-IA)                = $5,625/mo
   90-365d  1,375 TB x $0.004 (Glacier IR)                = $5,500/mo
Kafka brokers (12x i3en.2xlarge on-demand $0.904/h)       = $7,920/mo
Compute: agents (DaemonSet, ~free), processors (40x c6i.4xlarge spot ~$0.30/h)
   40 x $0.30 x 730                                        = $8,760/mo
Loki + OpenSearch ingest/query fleet (134 nodes, see §10) ≈ $49,000/mo
```

Loki-based total lands near **$81K/month ≈ $970K/year**, under the $1.2M target. Most of the Loki fleet is sized for draining a surge backlog, not for average ingest (§10 surge drain check). The equivalent OpenSearch-index-everything design crosses **$3.5M–4.5M/year** purely on hot storage + indexing compute — which is exactly why §5 leans Loki for the bulk path.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    src(["~4000 services<br/>~50 K8s clusters<br/>~2000 VMs"])

    subgraph collect["Collection Tier - DaemonSet per node"]
        direction LR
        fb("Fluent Bit agent")
        vec("Vector agent")
        dbuf("Disk buffer<br/>filesystem, 5-10 GB")
        fb --> dbuf
        vec --> dbuf
    end

    subgraph surge["Transport / Surge Buffer"]
        direction LR
        kafka@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>logs.raw", pos: "b", h: 44 }
    end

    subgraph proc["Processing Tier - Vector/Bytewax"]
        direction LR
        parse("parse") --> norm("normalize schema") --> pii("PII redaction") --> enrich("enrich tenant/geo") --> route{"route by tenant<br/>+ level + sampling"}
    end

    ok(["logs.parsed topic"])
    dlq(["logs.dlq topic"])

    subgraph store["Storage Tiers"]
        direction LR
        loki("Loki hot 30d<br/>labels + chunks in S3<br/>index in TSDB")
        osrch("OpenSearch<br/>security / high-value<br/>subset only")
        s3c@{ icon: "logos:aws-s3", form: "square", label: "S3<br/>Cold Tier", pos: "b", h: 44 }
    end

    qt(["Query Tier<br/>Grafana LogQL /<br/>OpenSearch Dashboards"])

    src -->|"stdout/files/<br/>syslog/json"| fb
    src --> vec
    dbuf -.->|"backpressure<br/>propagates upstream"| kafka
    kafka -.->|"consumer-group lag =<br/>backpressure signal"| parse
    route -->|"ok"| ok
    route -->|"parse fail"| dlq
    ok --> loki
    ok --> osrch
    ok --> s3c
    loki --> qt
    osrch --> qt
    s3c -->|"cold rehydrate:<br/>Athena, S3 Select"| qt

    class src io
    class fb,vec req
    class dbuf,loki,osrch base
    class parse,norm,pii,enrich,route mathOp
    class ok train
    class dlq lossN
    class qt io
```

*Backpressure propagates upstream through the dotted edges: a slow Kafka fills the agent's disk buffer, and a slow store shows up as consumer-group lag rather than agent drops. Only unparseable lines detour off the "ok" path into `logs.dlq`; everything else tees into all three storage tiers.*

### Component inventory

| Component | Role | Tech |
|-----------|------|------|
| Collection agent | tail/collect, disk-buffer, ship | Fluent Bit (bulk), Vector (rich transform nodes) |
| Surge buffer | decouple producers/consumers, absorb 5x | Kafka (256 partitions, RF=3) |
| Processing workers | parse, redact, normalize, route | Vector aggregators (stateless, autoscaled) |
| Hot store (bulk) | 30-day label-indexed logs | Grafana Loki (chunks in S3, TSDB index) |
| Hot store (high-value) | full-text search subset | OpenSearch (selective indexing) |
| Cold store | 1-year archive | S3 (parquet, partitioned), queried via Athena |
| Query frontend | split, cache, limit, fan out | Loki query-frontend + queriers |
| DLQ | unparseable lines, never silently dropped | Kafka `logs.dlq` + alerting |

### Data flow with the backpressure path

1. Agent reads a line, parses *cheaply* (just enough to add `service`/`tenant` labels), writes to its local disk buffer, then ships to Kafka.
2. **Backpressure**: if Kafka is unreachable or slow, the agent's disk buffer fills. While the buffer has room, *no data is lost*. When the buffer reaches `storage.total_limit_size`, Fluent Bit discards the oldest chunk to make room for new data, so 8 GB per node (about 20 hours of an average node's logs) is the runway.
3. Processing workers consume `logs.raw`, parse, redact PII, route. Their **consumer-group lag** is the canonical backpressure/health signal.
4. Parsed logs fan out: bulk → Loki, high-value subset → OpenSearch, *all* → S3 cold (tee'd from `logs.parsed`).
5. Lifecycle: Loki chunks expire at 30 days; S3 lifecycle moves objects to Glacier IR at 90 days and deletes at 365.

---

## 4. Component Deep Dives

### 4.1 Collection agent + disk buffer (Fluent Bit / Vector)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph node["node - DaemonSet pod"]
        direction LR
        logf(["/var/log/containers/<br/>*.log"])
        tailin("INPUT: tail<br/>inotify + offset DB")
        fsbuf("FILESYSTEM BUFFER<br/>8 GB<br/>overflow spills to disk,<br/>never /dev/null")
        out@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>acks=all", pos: "b", h: 44 }
        logf -->|"tail"| tailin
        tailin -->|"in-mem ring, small"| fsbuf
        fsbuf --> out
    end

    class logf io
    class tailin mathOp
    class fsbuf base
```

*The filesystem buffer is what makes the "never drop" guarantee real: overflow spills to the 8 GB disk buffer instead of `/dev/null`, so a stalled Kafka output only delays delivery — see the BROKEN/FIX configs below for the two ways this can go.*

The single most common production outage in log pipelines: **the agent buffers in memory only, the downstream slows, memory fills, and either the agent OOM-kills (losing the buffer) or it drops new lines.**

**BROKEN** — Fluent Bit with a memory-only buffer and no backpressure protection:

```ini
# fluent-bit.conf  -- DANGEROUS: memory-only buffer
[SERVICE]
    flush        1
    log_level    info
    # storage.path NOT set -> all buffering is in memory

[INPUT]
    Name             tail
    Path             /var/log/containers/*.log
    Mem_Buf_Limit    50MB          # when full, tail STOPS reading...
    Skip_Long_Lines  On            # ...and any line over the default 32k buffer is DROPPED
    # no storage.type -> overflow cannot spill to disk

[OUTPUT]
    Name    kafka
    Match   *
    Brokers kafka:9092
    Topics  logs.raw
    # default Retry_Limit is 1 -> one retry, then the chunk is DROPPED
```

When Kafka stalls for 10 minutes during a broker rebalance, the 50 MB `Mem_Buf_Limit` fills in about 9 minutes at an average node's 97 KB/s (under 2 minutes at the 5x peak), `tail` stops, and any log file that rotates while paused loses its unread tail forever. A file that does not rotate loses nothing. That holds only while the agent keeps retrying: at the default `Retry_Limit` of 1 the lines already in memory are dropped as well. In the worst case every file rotates during the stall, and then the 6,000 nodes together lose the fleet's whole 580 MB/s, **~2 TB of logs per hour** of stall.

<!-- clip rotation-takes-the-unread-lines -->

**FIX** — filesystem buffer with bounded disk, unlimited retries, and graceful pause (not drop):

```ini
# fluent-bit.conf  -- SAFE: filesystem-backed buffer
[SERVICE]
    flush                     1
    log_level                 info
    storage.path              /var/log/flb-buffer/   # on local SSD, dedicated PVC
    storage.sync              normal
    storage.checksum          on
    storage.max_chunks_up     128                    # in-memory working set cap
    storage.backlog.mem_limit 256M                   # cap mem used to flush backlog

[INPUT]
    Name              tail
    Path              /var/log/containers/*.log
    storage.type      filesystem      # <-- overflow spills to DISK, not dropped
                                      # (with filesystem storage, storage.max_chunks_up
                                      #  governs the in-memory cap, not Mem_Buf_Limit)
    Buffer_Chunk_Size 512k
    Buffer_Max_Size   8M              # a merged Java stack trace must FIT the buffer
    Skip_Long_Lines   On              # if one still overflows, skip that line --
                                      # Off makes Fluent Bit stop tailing the file entirely
    DB                /var/log/flb-buffer/tail.db    # durable read offsets
    DB.sync           normal
    Refresh_Interval  5
    multiline.parser  docker, cri     # joins the lines that the container runtime split

[FILTER]
    Name                  multiline
    Match                 *
    multiline.key_content log
    multiline.parser      java, python   # one stack trace = one record
    # This filter emits each record again through its own buffer. The default for that buffer
    # is memory (10 MB), so without this line the logs bypass the disk buffer.
    emitter_storage.type  filesystem

[OUTPUT]
    Name              kafka
    Match             *
    Brokers           kafka-0:9092,kafka-1:9092,kafka-2:9092
    Topics            logs.raw
    rdkafka.request.required.acks  all       # durable writes
    rdkafka.compression.codec      lz4
    # 0 = no limit. By default librdkafka drops a queued record after 5 min, and Retry_Limit
    # does not help: Fluent Bit counts a record as sent when librdkafka has queued it.
    rdkafka.message.timeout.ms     0
    # Queued records are only in memory, so an agent restart during a stall loses them. Default: 100000.
    rdkafka.queue.buffering.max.messages 1000
    storage.total_limit_size       8G        # bounded disk buffer per node; when full, the OLDEST chunk is dropped
    Retry_Limit                    no_limits # NEVER give up -> backpressure, not loss
    workers                        2
```

Now when Kafka stalls, the agent spills to an 8 GB disk buffer (≈ 20 hours of an average node's ~97 KB/s share of the fleet's 580 MB/s, and still ~4 hours at the 5x peak), and because of `Retry_Limit no_limits` and `message.timeout.ms 0`, it keeps the data and drains it when Kafka recovers. The `tail.db` offset DB ensures that even an agent restart resumes at the exact byte, so a rotated-but-unread file is still read from the saved offset.

The BROKEN and FIX configs above are really two different answers to one question — what does the agent do while it is buffering?

```mermaid
stateDiagram-v2
    [*] --> Tailing
    Tailing --> Buffering: Kafka stalls,<br/>output blocked

    state "Memory-only (BROKEN)" as MemOnly
    state "Filesystem-backed (FIX)" as FSBacked

    Buffering --> MemOnly: Mem_Buf_Limit<br/>fills in minutes
    Buffering --> FSBacked: overflow spills<br/>to 8 GB disk

    MemOnly --> Dropped: tail stops,<br/>OOM or line drop
    FSBacked --> FSBacked: Retry_Limit=no_limits,<br/>keeps retrying
    FSBacked --> Tailing: Kafka recovers,<br/>disk buffer drains

    Dropped --> [*]
```

*The single config knob that decides "delay" versus "loss": a memory-only buffer forces a choice between OOM-killing the agent or dropping lines the instant `Mem_Buf_Limit` fills, while the filesystem-backed FIX spills to the 8 GB disk buffer and retries forever, so it drains back to normal when Kafka recovers before those 8 GB are full.*

**Why two agents?** Fluent Bit (C, ~450 KB RSS idle, ~1% CPU/node) handles the bulk DaemonSet collection cheaply. Vector (Rust, richer VRL transform language) runs as a smaller fleet of *aggregator* nodes for the paths that need complex routing/enrichment before Kafka, or where Fluent Bit's transform language is too limited.

### 4.2 Kafka as the surge buffer

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    prod(["Producers: agents<br/>acks=all, lz4"])
    topic("Topic logs.raw<br/>256 partitions - key=sha tenant+service<br/>e.g. p0 lag=120k, p1 lag=90k<br/>retention=8h, segment=1G")
    cons(["Consumers: processors<br/>group=log-processors"])
    lag{"lag = log_end_offset -<br/>committed_offset<br/>= backpressure metric"}

    prod --> topic --> cons
    topic -.-> lag
    cons -.-> lag

    class prod,cons io
    class topic base
    class lag io
```

*Consumer-group lag — the gap between what's been written (`log_end_offset`) and what's been committed — is Kafka's backpressure signal: it climbs when a downstream sink slows, long before any data is actually at risk of loss.*

Kafka is the heart of the "never drop" guarantee: it gives **8 hours of retention** (2x the 4h surge). The worst 8 hours, a 4h peak and then 4h at the average, are ~50 TB raw or ~38 TB on disk with lz4 and RF=3, and the 12 brokers hold 60 TB. So even a total processing-tier outage of several hours loses nothing — consumers just catch up afterward.

Topic config (the load-bearing settings):

```properties
# logs.raw topic
num.partitions=256
replication.factor=3
min.insync.replicas=2          # acks=all + min.isr=2 -> survive 1 broker loss, no loss
retention.ms=28800000          # 8h
segment.bytes=1073741824       # 1 GB segments
compression.type=producer      # producers send lz4; broker keeps it
unclean.leader.election.enable=false   # never elect an out-of-sync replica -> no silent loss
max.message.bytes=10485760     # 10 MB (multiline stack traces can be large)
```

**Partition key choice matters.** Keying by `sha(tenant+service)` keeps a service's logs in order for every reader and spreads load. Keying by *pure random* would maximize balance but destroy ordering; keying by `tenant` alone would hot-spot the partition owning your largest tenant. The `sha(tenant+service)` compromise caps any single key at one service's volume.

**Backpressure is a first-class signal.** We export `kafka_consumergroup_lag` per partition. Lag rising steadily = processors can't keep up = scale them out (§8 runbook). Because Kafka decouples the stages, a slow OpenSearch index manifests as *consumer lag*, not as *agent drops* — which is exactly the property we engineered for.

### 4.3 Parsing + PII redaction pipeline (Vector VRL)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    raw(["logs.raw"])
    parse("1. parse<br/>json / syslog / nginx")
    norm("2. normalize<br/>ts, service, level, trace_id")
    pii("3. PII redaction<br/>regex + per-tenant rules")
    enrich("4. enrich<br/>tenant, k8s meta, geo")
    route{"5. route"}
    ok(["logs.parsed"])
    fail(["logs.dlq"])

    raw --> parse --> norm --> pii --> enrich --> route
    route -->|"ok"| ok
    route -->|"fail"| fail

    class raw io
    class parse,norm,pii,enrich mathOp
    class route mathOp
    class ok train
    class fail lossN
```

*Every line passes through all five stages in order; only a parse failure detours to `logs.dlq` — everything else reaches `logs.parsed` and fans out to storage (§3).*

Multiline reassembly happens at the *agent* (so a Java stack trace is one Kafka message), and final parsing happens here. Vector VRL config:

```toml
[sources.kafka_raw]
type = "kafka"
bootstrap_servers = "kafka-0:9092,kafka-1:9092,kafka-2:9092"
group_id = "log-processors"
topics = ["logs.raw"]
auto_offset_reset = "earliest"
# librdkafka tuning for throughput
librdkafka_options."fetch.message.max.bytes" = "10485760"

[transforms.parse_and_redact]
type = "remap"
inputs = ["kafka_raw"]
drop_on_error = true       # an unhandled VRL error drops the event...
reroute_dropped = true     # ...to the `.dropped` output, which the DLQ sink reads
source = '''
  # --- unwrap: Fluent Bit sends JSON, and the app's own line is its `log` field ---
  envelope, err = object(parse_json(.message) ?? null)
  if err == null {
    . = merge(., envelope)
    if exists(.log) { .message = del(.log) }
  }

  # --- parse the app's line ---
  parsed, err = object(
    parse_json(.message) ?? parse_syslog(.message) ?? parse_nginx_log(.message, "combined") ?? null
  )
  if err == null {
    . = merge(., parsed)
  } else {
    .parse_status = "raw"      # no parser took the line: route it to the DLQ
  }

  # --- normalize schema (string() fails on a missing field, to_string() would return "") ---
  .timestamp = parse_timestamp(.ts, "%+") ?? parse_timestamp(.timestamp, "%+") ?? now()
  .level = downcase(string(.level) ?? string(.severity) ?? "info")
  .service = string(.kubernetes.labels.app) ?? string(.service) ?? "unknown"

  # --- PII redaction (BEFORE anything is stored; redact() walks every nested string field) ---
  . = redact(., filters: [r'[\w.+-]+@[\w-]+\.[\w.-]+'], redactor: {"type": "text", "replacement": "[REDACTED_EMAIL]"})
  . = redact(., filters: [r'\b(?:\d[ -]*?){13,16}\b'], redactor: {"type": "text", "replacement": "[REDACTED_CC]"})
  . = redact(., filters: [r'\b\d{3}-\d{2}-\d{4}\b'], redactor: {"type": "text", "replacement": "[REDACTED_SSN]"})
  . = redact(., filters: [r'(?i)bearer\s+[A-Za-z0-9._-]+'], redactor: {"type": "text", "replacement": "[REDACTED_TOKEN]"})

  # --- enrich ---
  .tenant = string(.kubernetes.namespace_labels.tenant) ?? "shared"
'''

[transforms.strip_dropped]
type = "remap"
inputs = ["parse_and_redact.dropped"]    # carries the ORIGINAL event, not redacted
source = 'del(.message)'                 # topic, partition and offset still find the line in logs.raw

[transforms.route]
type = "route"
inputs = ["parse_and_redact"]
route.dlq = '.parse_status == "raw"'

[sinks.kafka_parsed]
type = "kafka"
inputs = ["route._unmatched"]
bootstrap_servers = "kafka-0:9092"
topic = "logs.parsed"
compression = "lz4"

[sinks.kafka_dlq]
type = "kafka"
inputs = ["route.dlq", "strip_dropped"]
bootstrap_servers = "kafka-0:9092"
topic = "logs.dlq"
```

A plain-text stack trace has no parser here and goes to the DLQ, so Java and Python services log JSON.

Two design rules encoded here: (1) **redact before store, never after** — a redaction job that runs on already-indexed data is a compliance gap because the plaintext PII existed, queryable, for the indexing window; (2) **parse failures go to a DLQ with alerting**, never to `/dev/null`, so a bad schema change surfaces as a DLQ-rate alert instead of silent data loss.

### 4.4 Storage + tiering (Loki hot, S3 cold)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    parsed(["logs.parsed"])
    dist("Loki distributor")
    ingest("Loki ingester")
    chunks("chunks")
    hots3@{ icon: "logos:aws-s3", form: "square", label: "S3<br/>Hot Bucket", pos: "b", h: 44 }
    tsdb("index TSDB<br/>on S3/gp3")
    coldsink@{ icon: "logos:aws-s3", form: "square", label: "S3<br/>Cold Sink", pos: "b", h: 44 }
    expire(("hot expires<br/>at 30d"))
    ia("Standard-IA<br/>0-90d")
    glacier("Glacier IR<br/>90-365d")
    delete((" delete<br/>at 365d "))

    parsed --> dist --> ingest
    ingest -->|"flush at 1h<br/>or 1.5MB"| chunks --> hots3
    ingest --> tsdb
    parsed --> coldsink
    hots3 -.-> expire
    coldsink --> ia -.-> glacier -.-> delete

    class parsed io
    class dist,ingest mathOp
    class chunks,tsdb base
    class ia,glacier frozen
    class expire,delete mathOp
```

*`logs.parsed` tees into Loki (hot, label-indexed chunks plus a TSDB index) and S3 (cold, day/tenant-partitioned parquet); Loki expires chunks at 30 days while the cold copy steps down Standard-IA to Glacier IR before deleting at 365 days, per Decision 4.*

Loki's model: it indexes only **labels** (`service`, `level`, `tenant`, `cluster`), not log content. A query like `{service="checkout", level="error"} |= "timeout"` uses the index to find the right chunks, then greps the chunk contents for `timeout`. This is why Loki's index is ~1000x smaller than OpenSearch's — and why **high-cardinality labels are catastrophic** for it.

**BROKEN** — a LogQL query (and a label scheme) that forces a full scan:

```logql
# Label scheme BROKEN: request_id is a label -> millions of streams
{service="checkout", request_id="a1b2c3"} |= "error"
# This alone creates one Loki stream per request_id -> index explodes,
# ingesters OOM, and the "find one request" query must open every chunk.

# Query BROKEN: no label selector narrow enough -> scans 30 days of all services
{cluster="prod"} |= "error" | json | duration > 500
# matches ~40% of all logs; query-frontend splits it into thousands of
# subqueries, each grepping TB of chunks. p99 -> 90s+, OOMs the querier.
```

**FIX** — keep `request_id` as a *structured field* (not a label), and narrow the query by low-cardinality labels + time:

```logql
# request_id stays in the log body / structured metadata, NOT a label.
# Query narrows by service + level + a tight time range first:
{service="checkout", level="error"} | json | request_id="a1b2c3"
  # time range set to last 1h in the UI

# For the broad "slow requests" query, narrow the stream selector first:
{service="checkout", level="error"} |= "timeout" | json | duration > 500
```

The fix cuts the candidate chunk set from "all prod logs for 30 days" to "checkout error chunks for 1 hour" — a ~10,000x reduction in bytes scanned, bringing p99 back under 3s. Loki [structured metadata](https://grafana.com/docs/loki/) (GA since Loki 3.0) lets you attach `request_id` without making it a stream-defining label, which is the modern fix for the high-cardinality-label trap.

Cold tier rehydration: the S3 cold bucket stores newline-delimited JSON or parquet partitioned by `dt`/`tenant`. A 6-month-old investigation runs an Athena query:

```sql
SELECT timestamp, service, message
FROM logs_cold
WHERE dt BETWEEN DATE '2026-02-01' AND DATE '2026-02-07'
  AND tenant = 'payments'
  AND message LIKE '%OutOfMemoryError%'
-- partition pruning on dt + tenant scans ~1/2500 of the year's data
```

Partition pruning on `dt`+`tenant` means Athena reads gigabytes, not petabytes — keeping a cold query at seconds-to-minutes and a few dollars instead of a full-table scan costing hundreds.

### 4.5 Per-tenant isolation in Loki: limits and runtime overrides

The blast-radius requirement ("one tenant's spike must not degrade another tenant") is enforced by Loki's per-tenant limits. Every push carries an `X-Scope-OrgID` tenant header (set by the Vector sink from `.tenant`), and the distributor rate-limits per tenant before anything reaches an ingester. Defaults live in `limits_config`; per-tenant exceptions live in the runtime configuration file, which Loki reloads without a restart.

**BROKEN** — one global limit sized for the biggest tenant:

```yaml
# loki.yaml -- BROKEN: every tenant gets the payments tenant's budget
limits_config:
  ingestion_rate_mb: 400          # sized for the largest tenant
  ingestion_burst_size_mb: 600
  max_global_streams_per_user: 500000
  retention_period: 720h
# A DEBUG-in-prod deploy in any of the 120 tenants can now push 400 MB/s and
# create 500K streams. Ingesters run out of memory and every tenant's writes fail.
```

**FIX** — small defaults, explicit overrides for the few large tenants, per-stream retention for noisy streams:

```yaml
# loki.yaml -- defaults that fit ~110 of the 120 tenants
limits_config:
  ingestion_rate_strategy: global   # limit is shared across distributors (default)
  ingestion_rate_mb: 8
  ingestion_burst_size_mb: 16
  max_global_streams_per_user: 20000
  per_stream_rate_limit: 3MB
  per_stream_rate_limit_burst: 15MB
  max_line_size: 256KB
  retention_period: 720h            # 30 days hot; needs compactor retention_enabled
runtime_config:
  file: /etc/loki/runtime/overrides.yaml
---
# overrides.yaml -- reviewed in Git, reloaded at runtime
overrides:
  payments:
    ingestion_rate_mb: 120
    ingestion_burst_size_mb: 240
    max_global_streams_per_user: 150000
  checkout:
    ingestion_rate_mb: 60
    ingestion_burst_size_mb: 120
    retention_stream:
      - selector: '{level="debug"}'
        priority: 1
        period: 72h                 # debug lines kept 3 days, not 30
```

With the `global` strategy, Loki divides each tenant's `ingestion_rate_mb` by the number of healthy distributors, so the limit stays correct when the distributor Deployment scales. A tenant that exceeds its limit gets HTTP 429 on push. In this pipeline that 429 is not data loss: Loki marks it retryable, so the consumer that writes `logs.parsed` into Loki retries with backoff and does not commit its Kafka offset until the push succeeds (in Vector, end-to-end acknowledgements on the Kafka source). The backlog sits in Kafka until the tenant's rate drops or the on-call raises the override. Alert on per-tenant `loki_discarded_samples_total` by `reason` (`rate_limited`, `per_stream_rate_limit`, `stream_limit`) so a team learns about its own spike before it learns about it from an incident.

The sizing rule for the overrides is the tenant's p99 ingest over the last 30 days times 2, rounded up; anything bigger needs a capacity review, because the sum of overrides is what the ingester fleet in §10 must carry.

---

## 5. Design Decisions & Tradeoffs

### Decision 1: Loki (label-only index) for the bulk path, OpenSearch only for a high-value subset

- **Alternatives**: index everything in OpenSearch; ClickHouse for everything; Splunk.
- **Rationale**: indexing 50 TB/day of mostly-never-read logs in OpenSearch costs ~10–14x Loki's storage (§2). 99% of logs need only label-filter + grep, which Loki does cheaply. The ~3% that are security/audit logs needing complex full-text + aggregation go to OpenSearch.
- **Consequences**: two query languages (LogQL + OpenSearch DSL) and two systems to operate. Worth it: the cost delta is ~$3M/year. Loki forces label discipline — a real operational burden (§9).

### Decision 2: Kafka surge buffer instead of agents writing directly to storage

- **Alternatives**: agents → Loki/OpenSearch directly; agents → object storage directly.
- **Rationale**: direct writes couple ingest availability to storage availability — an OpenSearch GC pause becomes agent drops. Kafka decouples them, gives 8h of replay runway, and lets multiple consumers (Loki, OpenSearch, S3, SIEM, Flink alerting) tee off the same stream.
- **Consequences**: Kafka is now a tier-0 dependency (~$95K/year + ops). The replay-from-Kafka capability has saved us from data loss during three separate storage outages.

### Decision 3: Redact PII in the processing tier (in-stream), not at the agent or post-storage

- **Alternatives**: redact at the agent (CPU on every node); redact in a post-storage batch job.
- **Rationale**: agent-side redaction burns CPU on 6000 nodes and can't easily use per-tenant rule sets; post-storage redaction leaves a compliance window where plaintext PII is queryable. In-stream redaction centralizes the rules, runs before any store, and scales independently.
- **Consequences**: redaction is a single point that must never be bypassed — a bug here is a breach. Mitigated by a redaction unit-test gate (§8) and DLQ sampling for leak detection.

### Decision 4: 30-day hot + 1-year cold tiering, not uniform retention

- **Alternatives**: 1-year hot (queryable) everywhere; 7-day only.
- **Rationale**: query frequency drops ~exponentially with log age — >95% of queries hit the last 7 days, ~99% the last 30. Keeping a year hot would 12x the hot bill for ~1% of queries. Cold tier in S3 (+ Athena) serves the rare old query at 100x lower storage cost.
- **Consequences**: cold queries are slow (seconds-to-minutes) and require a separate query path. Acceptable: old queries are forensic/compliance, not interactive.

### Decision 5: Fluent Bit for bulk collection, Vector for aggregation/transform nodes

- **Alternatives**: Fluentd everywhere; Vector everywhere; OTel Collector everywhere.
- **Rationale**: Fluent Bit's C footprint (~1% CPU, <50 MB RAM) wins for a 6000-node DaemonSet; Fluentd's Ruby is ~10x heavier. Vector's VRL is more expressive for the smaller aggregator fleet doing rich routing.
- **Consequences**: two agent technologies to maintain. The footprint savings on 6000 nodes (≈ saving ~1 vCPU/node) dwarfs the maintenance cost.

### Decision 6: Full retention for ERROR/audit, sampling for DEBUG/INFO under pressure

- **Alternatives**: full retention always; head-sampling everything.
- **Rationale**: ERROR and audit logs are the ones queried during incidents and required for compliance — never sample them. INFO/DEBUG in a hot loop can be 80% of volume and 1% of value; tail-sampling DEBUG to 10% under quota pressure protects budget without losing signal.
- **Consequences**: sampling logic adds complexity and risks dropping the one DEBUG line you needed. Mitigated by keeping 100% of DEBUG in the *cold* tier (cheap) while sampling only the hot index.

### Comparison table

| Dimension | Loki (label-only) | OpenSearch (index-all) | ClickHouse | Splunk |
|-----------|-------------------|------------------------|------------|--------|
| Storage cost @ 50 TB/day | Lowest (~158 TB/30d) | Highest (~2 PB/30d) | Low-medium | Very high (license) |
| Full-text search | grep over chunks (slower) | Native, fast | SQL `LIKE`/tokens | Native, fast |
| Aggregations/analytics | Weak | Good | Excellent | Excellent |
| Operational complexity | Medium (label discipline) | High (shard mgmt) | Medium | Low (managed) |
| Best for | bulk, label-filtered grep | security/audit search | analytics on logs | enterprise, $$$ |

```mermaid
quadrantChart
    title Log Store Tradeoff — Cost vs Search Capability
    x-axis Low Cost --> High Cost
    y-axis Weak Search/Aggregation --> Strong Search/Aggregation
    quadrant-1 Powerful but pricey
    quadrant-2 Best of both
    quadrant-3 Cheap and limited
    quadrant-4 Overpriced and limited
    "Loki": [0.12, 0.25]
    "OpenSearch": [0.72, 0.8]
    "ClickHouse": [0.42, 0.72]
    "Splunk": [0.95, 0.85]
```

*Loki's label-only index buys the lowest-cost corner at the price of weaker full-text/aggregation power (plan on grep, not search); OpenSearch and Splunk sit in the expensive-but-capable corner, which is exactly why Decision 1 routes only the ~3% security/audit subset there instead of all 50 TB/day.*

---

## 6. Real-World Implementations

- **Cloudflare** rebuilt their logging/analytics on **ClickHouse**, ingesting tens of millions of rows/sec. They moved off a Postgres+Citus stack because columnar storage + aggressive compression let them store far more at far lower cost, and ClickHouse's `LowCardinality` and materialized columns handle the label-vs-content tradeoff in one engine. Their public posts describe per-second compression ratios and the use of distributed tables sharded by time. Key lesson they share: schema and `ORDER BY` key design dominate query cost.

- **Grafana Labs** runs Loki at massive scale internally and for Grafana Cloud, explicitly built around the **label-only index + chunks-in-object-storage** model this design uses. Their engineering writing covers the high-cardinality-label trap (the exact §4.4 BROKEN case), the move to a TSDB index and structured metadata to avoid forcing high-cardinality fields into labels, and query-frontend sharding/splitting for parallelism. They publish concrete guidance that "labels are for low-cardinality dimensions; everything else is log content."

- **Uber** replaced its ELK-based log analytics with a **schema-agnostic platform on ClickHouse**, reporting roughly 50% cost savings and about 10x the per-node ingest of an Elasticsearch node (~300K logs/sec per ClickHouse node), while keeping Kibana as the interactive query surface via an abstraction layer; they have since been moving that platform onto Apache Pinot to consume Kafka natively and drop the intermediate ingestors. A recurring theme in their posts: at their volume, the inverted-index overhead of Elasticsearch became the dominant cost, pushing them toward selective indexing and columnar storage for the bulk.

- **Netflix** runs log/event pipelines on **Kafka (Keystone)** as the universal ingestion backbone — agents and apps produce to Kafka, and many consumers (Elasticsearch for search, S3/Iceberg for analytics, real-time stream processing) tee off the same streams. This is precisely the "Kafka surge buffer + multiple consumers" pattern in §3; Keystone routes trillions of events/day and uses Kafka + Flink for routing and processing.

- **Datadog** (as a vendor consuming customer logs) popularized **"Logging without Limits"** — ingest everything cheaply to object storage, but *index* only what you query, with the ability to rehydrate archived logs on demand. This is the exact hot-subset-index + cold-S3-rehydrate model in §4.4, productized: customers tune index filters and rehydrate archives for forensic queries.

---

## 7. Technologies & Tools

| Tool | Type | Index model | Cost @ scale | Best fit | Watch out for |
|------|------|-------------|--------------|----------|---------------|
| **Loki** | Log store | Labels only, chunks in S3 | Lowest | Bulk K8s logs, label-filtered grep | High-cardinality labels kill it |
| **Elasticsearch** | Log store/search | Inverted index (all fields) | Highest | Full-text, complex search | Shard mgmt, storage blowup |
| **OpenSearch** | Log store/search | Inverted index | High | Same as ES, OSS license | Same as ES; lags ES on features |
| **ClickHouse** | Columnar OLAP | Sparse primary + skip indexes | Low-medium | Analytics, aggregations on logs | Schema/ORDER BY design is hard |
| **Splunk** | Log platform | Proprietary | Very high (license) | Enterprise, turnkey | License cost; hard to leave |
| **Vector** | Agent/processor | n/a (transport) | Free (compute) | Rich transform, routing | VRL learning curve |
| **Fluent Bit** | Agent | n/a | Free (compute) | Lightweight DaemonSet | Limited transform language |
| **Kafka** | Buffer/transport | n/a | Medium | Decoupling, replay, fan-out | Partition/ops overhead |

---

## 8. Operational Playbook

### (a) Parsing / schema evaluation gate

Every change to a parser or redaction rule must pass a CI gate before deploy. The gate runs the new Vector/Fluent Bit config against a golden corpus and asserts:

```yaml
# parser-eval-gate (CI step)
golden_corpus: 5000 real log lines (anonymized) across all known formats
assertions:
  - parse_success_rate >= 0.995          # <0.5% may go to DLQ
  - schema_conformance: 100%             # every output has ts, service, level
  - pii_leak_rate == 0                   # run PII detector on OUTPUT, must be 0
  - p99_parse_latency_us < 200           # per-line budget
  - no_unbounded_label: true             # reject configs adding high-cardinality labels
fail_action: block deploy
```

The `pii_leak_rate == 0` assertion is the most important: it runs a *separate* PII detector over the *post-redaction* output. A redaction-rule regression is caught in CI, not in production.

### (b) Observability of the pipeline itself

Instrument every stage with OTel/Prometheus. The pipeline must be more observable than the systems it observes.

| Metric | Source | Alert threshold |
|--------|--------|-----------------|
| `fluentbit_output_dropped_records_total` | Fluent Bit | **> 0** (page — we promised no drops) |
| `fluentbit_input_storage_chunks_busy_bytes` | Fluent Bit | > 80% of `storage.total_limit_size` |
| `kafka_consumergroup_lag` | Kafka exporter | > 5 min of throughput |
| Consumer lag as time (age of oldest unread record) | lag exporter that reports time lag | > 4 h (half of the 8 h retention, §10 drain check) |
| `loki_discarded_samples_total` by `reason` and tenant | Loki distributor/ingester | any `rate_limited` or `stream_limit` for 10 min (§4.5) |
| `vector_component_errors_total` | Vector | rate > 1% of throughput |
| `logs_dlq_rate` | Kafka `logs.dlq` | > 0.5% of ingest |
| `loki_ingester_memory_streams` | Loki | sudden 2x jump (cardinality bomb) |
| `loki_request_duration p99` | Loki query-frontend | > 3s for 24h queries |

Cardinality is the silent killer of both the log index *and* the metrics you use to watch it — keep per-tenant label budgets and watch `loki_ingester_memory_streams` per tenant. See [`cross_cutting/prometheus_cardinality_and_scale.md`](./cross_cutting/prometheus_cardinality_and_scale.md) for how the *monitoring* of this pipeline itself stays bounded, and [`cross_cutting/slo_error_budget_math.md`](./cross_cutting/slo_error_budget_math.md) for turning the "never drop" promise into an error budget (e.g., 99.95% of lines delivered → budget of ~0.05% droppable before SLO breach).

### (c) Incident runbooks

**Runbook 1 — Kafka consumer lag spike**
- *Symptom*: `kafka_consumergroup_lag` climbing on `log-processors`; ingest-to-queryable lag > 5 min.
- *Diagnosis*: check whether processors are CPU-bound (`vector` CPU at 100%) or blocked on a slow sink (Loki/OpenSearch 5xx). Check if one partition is hot (skewed key).
- *Mitigation*: scale processor replicas (HPA on lag); if a sink is the bottleneck, temporarily route that sink's traffic to S3-only and backfill later. Raise Kafka retention to 12h to buy runway.
- *Resolution*: fix the slow sink (e.g., OpenSearch hot shard → §runbook 3); add partitions if structurally under-provisioned; post-mortem the key skew.

**Runbook 2 — Agent backpressure / drop risk**
- *Symptom*: `fluentbit_input_storage_chunks_busy_bytes` > 80% on many nodes; `fluentbit_output_dropped_records_total` starting to tick up.
- *Diagnosis*: Kafka unreachable or slow from those nodes (network partition, broker down, ISR < min). Check `unclean.leader.election` did not fire.
- *Mitigation*: if Kafka is the issue, restore brokers / failover; agents drain disk buffers automatically on recovery. If disk buffer is genuinely full, temporarily increase `storage.total_limit_size` via DaemonSet rollout.
- *Resolution*: confirm zero `dropped_records`; if any dropped, identify the window and rehydrate from upstream source files if still present. Right-size disk buffer for peak. See [`cross_cutting/kubernetes_production_hardening.md`](./cross_cutting/kubernetes_production_hardening.md) for the PVC/resource limits that keep the DaemonSet healthy under pressure.

**Runbook 3 — OpenSearch hot shard / Loki cardinality bomb**
- *Symptom*: one OpenSearch node CPU/heap pegged; or `loki_ingester_memory_streams` doubled and ingesters near OOM.
- *Diagnosis*: a tenant added a high-cardinality label (e.g., `request_id`, `pod_ip`, `user_id`) or a bad index has one giant shard. Identify the tenant via per-tenant stream/series counts.
- *Mitigation*: apply a per-tenant ingest limit / label-drop relabel rule to cap the offending label immediately; for OpenSearch, force-rollover the index and rebalance shards.
- *Resolution*: work with the tenant to move the field from label → structured metadata; add a CI lint that rejects high-cardinality labels (§8a).

**Runbook 4 — Query overload**
- *Symptom*: `loki_request_duration` p99 > 3s; queriers OOMing; query-frontend queue full.
- *Diagnosis*: an unbounded query (no tight label selector, 30-day range) or a dashboard auto-refreshing an expensive query. Identify via query logs.
- *Mitigation*: enforce per-tenant query limits (`max_query_length`, `max_query_parallelism`, `max_query_series`); kill the runaway query; cache results in the query-frontend.
- *Resolution*: educate the tenant; set sane default time ranges; add query-cost limits per tenant in the query-frontend config.

---

## 9. Common Pitfalls & War Stories

- **The memory-only agent drop (§4.1)** — During a routine Kafka broker upgrade, agents configured with memory-only buffers and `Retry_Limit 5` silently dropped logs the moment the buffer filled. The pipeline was *blind for the exact 22 minutes* of a downstream incident because the error logs needed to debug it were the ones dropped. Estimated loss: up to **~750 GB of logs** (22 min at the fleet's 580 MB/s), and an incident extended by ~90 minutes due to missing data. Fix: filesystem buffers, `no_limits` retries and `message.timeout.ms 0` everywhere (§4.1).

- **The high-cardinality label that OOM'd Loki** — A team set `request_id` as a Loki label "to make it searchable." Within 40 minutes the ingesters went from the usual 1.2M to **18M active streams**, heap-exhausted, and crash-looped — taking down log ingest for *all 120 tenants* for **~35 minutes**. Recovery required an emergency relabel rule to drop the label. Lesson: enforce label budgets in CI; `request_id` belongs in structured metadata, not labels.

- **The redaction-after-index compliance gap** — An early version redacted PII in a nightly batch job over already-indexed data. An auditor found that emails and partial card numbers were *queryable* for up to 24h before the batch ran. This was a reportable compliance finding requiring re-indexing of 30 days of data (~1,500 TB reprocessed) and ~3 engineer-weeks. Lesson: redact in-stream, before any store (§4.3).

- **The unbounded query that cost $9,000 in one afternoon** — A Grafana dashboard with a 5s auto-refresh ran a 30-day, no-label-selector LogQL query. The query-frontend fanned it into ~12,000 subqueries scanning the full hot tier on every refresh, spiking querier compute and S3 GET costs. Before anyone noticed, S3 request charges plus burst autoscaling added **~$9K in an afternoon**. Fix: per-tenant query limits + result caching + sane default time ranges (§8 runbook 4).

- **Kafka `unclean.leader.election` data loss** — A cluster had `unclean.leader.election.enable=true` (a legacy default). During a multi-broker failure, an out-of-sync replica was elected leader, silently discarding ~4 minutes of un-replicated writes — **~700 GB of logs vanished** with no error surfaced anywhere. Lesson: `unclean.leader.election.enable=false` + `min.insync.replicas=2` is mandatory for a "no drop" pipeline.

- **DEBUG-in-prod cost blowout** — A team shipped a build with `DEBUG` logging on a hot request path; one service's volume jumped 8x, consuming a tenant's entire ingest quota and pushing the cluster to ~62 TB/day for three days before detection. The direct bill barely moved — the pipeline's blended cost is ~$1.6K per TB/day-month ($80K/mo ÷ 50 TB/day), so 12 TB/day extra for three days is 12 × $1.6K × 3/30 ≈ **$1.9K** on a ~$80K monthly bill — and that is precisely the point: in a label-only architecture a volume blowout costs you *quota, hot-index noise, and on-call time*, not dollars, which is why nobody caught it for three days. The same spike on an index-everything store would have been ~6x that (§10's ~$50K/mo Loki line versus ~$280K/mo indexed). Fix: per-tenant volume alerts + level-based sampling under quota pressure (§5 Decision 6). The broader node-resource hardening that keeps such spikes from cascading lives in [`cross_cutting/kubernetes_production_hardening.md`](./cross_cutting/kubernetes_production_hardening.md).

---

## 10. Capacity Planning

### Scaling formulas

```
Kafka partitions      = ceil( peak_throughput / per_partition_throughput )
                      = ceil( 2,900 MB/s / 15 MB/s ) = 194  -> round to 256

Processor replicas    = ceil( peak_events_per_sec / per_replica_events_per_sec )
                      = ceil( 2,900,000 / 80,000 ) = 37  -> 40 (headroom)
   (one c6i.4xlarge Vector aggregator sustains ~80K events/sec on parse+redact
    -- ~5K events/sec per vCPU across its 16 vCPU)

Loki ingesters        = max( active_streams x RF / streams_per_ingester ,
                             ingest_MBps    x RF / MBps_per_ingester ,
                             drain_MBps     x RF / MBps_per_ingester )
                      = max( 1.2M x 3 / 100K , 580 MB/s x 3 / 30 MB/s , 1,200 x 3 / 30 )
                      = max( 36 , 58 , 120 ) = 120 ingesters
   (replication_factor=3 means the distributor writes every stream to three
    ingesters, so the write fleet must carry 3x the distinct ingest rate;
    drain_MBps comes from the surge drain check below)

Hot storage (Loki)    = days_hot x daily_raw / compression x (1 + index_overhead)
                      = 30 x 50 TB / 10 x 1.05 = ~158 TB in S3

Cold storage (S3)     = days_cold x daily_raw / compression
                      = 365 x 50 TB / 10 = ~1,825 TB
```

### Surge drain check (why the Loki write path is sized above average)

Sizing the Loki write path on the 580 MB/s average looks right and loses data. During a 4-hour 5x surge, Kafka absorbs the difference between 2.9 GB/s arriving and the Loki write capacity `C` draining. Kafka deletes by age, so the number that matters is the age of the oldest unread record, and it must stay under the 8 h `retention.ms`:

```
oldest unread age (max)  = surge_hours x (peak - C) / C

C = 600 MB/s (60 ingesters x 30 MB/s / RF 3)
  = 4 h x (2,900 - 600) / 600   = ~15.3 h   > 8 h retention -> the tail of the backlog is deleted unread
C = 1,200 MB/s (120 ingesters)
  = 4 h x (2,900 - 1,200) / 1,200 = ~5.7 h  < 8 h, with ~2.3 h margin

backlog drain after the surge  = (2,900 - 1,200) x 14,400 s / (1,200 - 580)
                               = ~24.5 TB / 620 MB/s = ~11 h until lag is back to zero
```

The rule: the write path must satisfy `surge_hours x (peak - C) / C < retention`, which here means `C > 967 MB/s`; 1,200 MB/s leaves margin for a slower-than-planned ingester rollout during the surge. The processors (3.2M events/s, about 3.2 GB/s) already clear this bar, so Loki is the binding stage. The alternative is a longer Kafka retention: 24 h costs about 6 more brokers (~$4K/month) but leaves logs hours stale for the whole incident, which defeats the point of a log pipeline. Alert on oldest-record age per partition (§8), not only on lag in messages.

<!-- clip oldest-record-races-retention -->

### Worked example (AWS us-east-1)

| Tier | Instance | Count | Unit/mo | Subtotal/mo |
|------|----------|-------|---------|-------------|
| Kafka brokers | i3en.2xlarge (NVMe, RF=3) | 12 | ~$660 | $7,920 |
| Processors (Vector) | c6i.4xlarge (spot ~$0.30/h) | 40 | ~$220 | $8,760 |
| Loki ingesters/queriers | r6i.2xlarge | 120 | ~$370 | $44,400 |
| Loki distributor/frontend | c6i.2xlarge | 8 | ~$250 | $2,000 |
| OpenSearch (subset) | r6gd.2xlarge | 6 | ~$430 | $2,580 |
| Hot chunks (S3 Std) | 158 TB | — | $0.023/GB | $3,634 |
| Cold (450 TB Std-IA + 1,375 TB Glacier IR) | ~1,825 TB | — | blended | ~$11,125 |
| Agents (DaemonSet) | on existing nodes | 6,000 | ~$0 | ~$0 |
| **Total** | | | | **~$80K/mo ≈ $965K/yr** |

This sits under the $1.2M/year target with headroom for the OpenSearch subset to grow; the drain-driven ingester count (120, not 60) is about $22K/month of it. The equivalent OpenSearch-index-everything design replaces the ~$50K/mo Loki+chunk line with a ~$280K/mo hot-storage+compute line — the ~$2.8M/year delta that justifies the whole label-only architecture.

For multi-region: each region runs its own collection + Kafka + processing + hot store; cold S3 is replicated cross-region (or uses S3 Cross-Region Replication for DR). Cross-region query federation and the network cost of replication are covered in [`cross_cutting/multi_cluster_networking.md`](./cross_cutting/multi_cluster_networking.md).

---

## 11. Interview Discussion Points

**Q: How do you guarantee you never drop logs under backpressure?**
You push durability to the edge and decouple stages with a buffer that has hours of runway. Agents write to a bounded *filesystem* buffer (not memory-only) with unlimited retries, so a downstream stall becomes delay, not loss; Kafka with RF=3, `min.insync.replicas=2`, and 8h retention is twice the length of the 4h peak surge; consumers replay from Kafka after any storage outage. The guarantee holds only if every stage degrades into *delay* — a memory-only agent buffer or `unclean.leader.election=true` quietly breaks it.

**Q: Why Kafka in the middle instead of agents writing directly to Loki/OpenSearch?**
Kafka decouples ingest availability from storage availability and enables fan-out. A direct write makes an OpenSearch GC pause or a Loki rollout into agent-side drops; Kafka turns it into consumer lag that drains later. It also lets multiple consumers — Loki, OpenSearch, S3 cold, SIEM, real-time alerting — tee off one durable stream without each producer knowing about them. The cost is one more tier-0 system to operate.

**Q: Loki vs Elasticsearch/OpenSearch — when would you pick each?**
Loki for the bulk path because it indexes only labels, making its index ~1000x smaller and its storage ~10x cheaper at 50 TB/day; you query by label-filter + grep. OpenSearch for the ~3% of logs needing fast full-text search and complex aggregations (security/audit). The deciding factor is read pattern: if 99% of queries are "show me errors for service X in the last hour," Loki is dramatically cheaper; if you need ad-hoc full-text analytics over everything, you pay for the inverted index.

**Q: What is the high-cardinality label trap and how do you prevent it?**
In Loki, each unique combination of label values is a separate stream; putting a high-cardinality field like `request_id` or `user_id` in a label creates millions of streams, exploding the index and OOMing ingesters. Prevent it with a CI lint that rejects high-cardinality labels, per-tenant stream-count limits, and by putting such fields in *structured metadata* or the log body instead. The same trap exists in metrics cardinality — see the cross-cutting doc.

**Q: Where and why do you redact PII?**
In the processing tier, in-stream, before any store. Agent-side redaction wastes CPU on thousands of nodes and can't easily apply per-tenant rules; post-storage redaction leaves a compliance window where plaintext PII is queryable. In-stream centralizes the rules and runs once before fan-out. You gate it with a CI assertion that runs a PII detector over the *post-redaction* output and fails the build if leak rate is non-zero.

**Q: How do you handle multiline logs like Java stack traces?**
Reassemble at the agent so a full stack trace becomes a single Kafka message, using a start-pattern rule (e.g., lines beginning with a timestamp start a new record; continuation lines without one are appended). Doing it at the agent preserves ordering and avoids the much harder problem of reassembling interleaved lines across Kafka partitions downstream. Final structured parsing then happens in the processing tier.

**Q: How do you size Kafka partitions, and what's the tradeoff?**
Partitions = ceil(peak throughput / per-partition sustainable throughput); at 2.9 GB/s peak and ~15 MB/s per partition with RF=3, that's ~194, rounded to 256 for headroom and rebalance smoothness. More partitions give more consumer parallelism but increase metadata overhead, rebalance time, and open file handles; too few partitions cap your maximum consumer count and create hot partitions. The partition key (`sha(tenant+service)`) balances load while preserving per-service ordering.

**Q: How does the hot/cold tiering work and what does a cold query cost?**
Hot tier (Loki, 30 days) keeps recent logs queryable in seconds; everything also lands in S3 as day/tenant-partitioned parquet for a year. Old queries hit the cold tier via Athena, where partition pruning on `dt`+`tenant` scans gigabytes instead of petabytes, costing a few dollars and running in seconds-to-minutes. The tradeoff is that cold queries are non-interactive — acceptable because >99% of queries hit the last 30 days, so paying 12x more to keep a year hot would serve ~1% of traffic.

**Q: A tenant ships DEBUG logging to prod and 8x's their volume — what happens and how do you contain it?**
Per-tenant ingest quotas cap their hot-tier impact so they can't starve other tenants; a volume-spike alert fires; under quota pressure, level-based sampling reduces DEBUG to a fraction in the *hot* index while keeping 100% in the cheap cold tier. Without these controls you get the real war story: three days of unnoticed 8x volume that exhausted the tenant's quota and buried on-call in DEBUG lines — the dollar cost was only ~$1.9K against a ~$80K monthly bill, which is exactly why nobody noticed. The structural fix is per-tenant isolation at ingest plus alerting on volume deltas.

**Q: How do you keep one tenant's query from degrading everyone else's?**
The query-frontend enforces per-tenant limits — `max_query_length` (e.g., 31 days), `max_query_parallelism`, `max_query_series`, and a query timeout — and caches results. An unbounded 30-day, no-selector query gets rejected or throttled instead of fanning into thousands of subqueries that saturate shared queriers. Combined with per-tenant ingest isolation, this bounds blast radius on both read and write paths; without it, one runaway dashboard cost us ~$9K in an afternoon.

**Q: What's your backpressure signal and how do you act on it?**
Kafka consumer-group lag is the canonical signal: it rises when processors or sinks can't keep up. An HPA scales processors on lag; if a specific sink (e.g., OpenSearch) is the bottleneck, you reroute that sink to S3-only temporarily and backfill, and you raise Kafka retention to buy runway. The whole point of the architecture is that backpressure shows up as *lag* (recoverable) rather than as *agent drops* (unrecoverable).

**Q: How do you detect and recover from data loss if it does occur?**
Alert on any non-zero `fluentbit_output_dropped_records_total` and any DLQ rate above 0.5% — these are the only places loss can originate. If drops occurred, identify the time window and node set, then rehydrate from the source log files if still present on disk (the agent's offset DB lets you re-read from the last committed offset), or replay from Kafka if the window is within retention. Prevention beats recovery: `unclean.leader.election=false`, filesystem agent buffers, `Retry_Limit no_limits`, and `rdkafka.message.timeout.ms 0` mean the recovery path almost never fires.

**Q: How would you scale this pipeline 10x to 500 TB/day?**
Scale horizontally at every tier and shard by tenant/region: more Kafka partitions and brokers (partitions scale linearly with throughput), more processor replicas (stateless, just add nodes), and shard Loki/OpenSearch by tenant into separate cells to keep blast radius bounded. The real constraints at 10x are Kafka cross-AZ network cost, S3 request rates (use partitioned prefixes to avoid hot prefixes), and cardinality — which is why label discipline and per-tenant limits become even more critical. See the multi-cluster networking cross-cutting doc for the cross-region replication and federation cost model.
