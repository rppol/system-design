# Event Streaming Operations

> Phase 8 — Specialized Platforms & Performance · Difficulty: Advanced · Q&A floor: 15

> **Version anchor (2026-11-25).** **Apache Kafka 4.4.0** (2026-10-22) is the latest release, and **4.3.2** (2026-10-23) is the latest 4.3 patch; Kafka is KRaft-only since 4.0. 4.4 deprecates the `broker.id` config (KIP-1232), adds **dead-letter queues for share groups** (KIP-1191), and makes `kafka-storage`-formatted directories **no longer forward-compatible** (KIP-1170). The **KIP-848 consumer rebalance protocol** (`group.protocol=consumer`) is GA since 4.0 but opt-in on the client, and 4.3 logs a warning when a consumer starts on the `classic` protocol (KIP-1274) and deprecates for removal in 5.0 the broker setting `group.coordinator.rebalance.protocols` (KIP-1237), the `streams-scala` module (KIP-1244), and the old MirrorMaker metric names (KIP-1280). **Share groups** (KIP-932, Queues for Kafka) are production-ready since 4.2. **Strimzi 1.3.1** (2026-11-04) serves only `kafka.strimzi.io/v1` (the `v1beta2` API was removed in 1.0.0), requires `KafkaNodePool`, and supports Kafka up to **4.3.2**, not yet 4.4, which is why the §6 manifest stays on the 4.3 line. **KEDA v2.21.1** (2026-11-15).

Operating Apache Kafka (and Kafka-compatible streaming) as platform infrastructure: the Strimzi operator on Kubernetes, partition and disk capacity sizing, consumer-lag monitoring, rebalancing without latency spikes, rack awareness for AZ-failure survival, and tiered storage for cost. This module owns the **run-it-at-scale** angle. For the *messaging concepts* themselves (delivery semantics, partitioning theory, log compaction, the dual-write/outbox pattern) cross-reference [`../../hld/`](../../hld/README.md) and the backend messaging material; for *application consumer/producer code patterns* see [`../../spring/spring_messaging/`](../../spring/spring_messaging/spring_messaging.md). Here we focus on keeping the cluster alive, sized, and observable.

---

## 1. Concept Overview

A streaming platform team runs Kafka so that dozens of producer and consumer teams don't each operate their own brokers. The platform must guarantee durability (no acknowledged message is ever lost), availability (survive a broker or whole-AZ failure), throughput (sustain peak ingest), and bounded cost (disk is the dominant expense). None of that is automatic — Kafka is a **stateful distributed log** where every broker holds gigabytes-to-terabytes of partition data on disk, and a careless config or operation (an under-replicated topic, a naive rolling restart, an unthrottled rebalance) can drop data or stall every consumer.

The operational surface area:

- **Cluster topology** — brokers, the controller (KRaft has replaced ZooKeeper: production-ready since Kafka 3.3, ZooKeeper mode deprecated in 3.5, and removed outright in 4.0), replication factor, `min.insync.replicas`, rack awareness across AZs.
- **Capacity** — partition count (the unit of parallelism *and* of open file handles), disk per broker, retention, throughput per partition.
- **Consumer health** — consumer-group **lag** (the single most important streaming metric), rebalance frequency, partition assignment.
- **Operations** — rolling upgrades without downtime, partition reassignment/rebalancing with throttling, scaling brokers, tiered storage to offload cold segments to S3.
- **The operator** — Strimzi turns all of this into Kubernetes CRDs (`Kafka`, `KafkaTopic`, `KafkaUser`, `KafkaRebalance`) so the cluster is declarative and self-healing, rather than a fleet of hand-tuned VMs.

---

## 2. Intuition

> A Kafka cluster is a **fleet of append-only ledgers in a bank vault**. Each partition is one ledger; you only ever write to the bottom and read forward. Replication factor 3 means three clerks keep identical copies in three different vault rooms (AZs), so a fire in one room loses nothing. Consumer lag is *how many pages behind the slowest reader is* — if it grows without bound, someone is falling behind and will eventually be locked out (data expires past retention) before they catch up. A rebalance is *reshuffling which clerk reads which ledger* — necessary, but everyone stops reading while the reshuffle happens.

**Mental model:** Partitions are the atom of everything. Parallelism is capped at partition count (you cannot have more active consumers in a group than partitions). Disk cost scales with `partitions × retention × throughput × replication factor`. Open file handles scale with partitions. So "how many partitions" is the load-bearing capacity decision.

**Why it matters:** Streaming sits on the critical path of event-driven systems — payments, order pipelines, CDC, metrics. When Kafka stalls, *everything downstream stalls silently*; producers may keep accepting writes while consumers fall hours behind, and you only notice when a customer-facing freshness SLA breaks. Lag is the early-warning system.

**Key insight:** Almost every Kafka incident is a **capacity or rebalance** problem in disguise — disk filled because retention × partitions was mis-sized, or consumers stalled because a deploy triggered a stop-the-world rebalance. Get partition sizing and rebalance discipline right and the cluster is boring, which is the goal.

---

## 3. Core Principles

1. **Durability is `acks=all` + `min.insync.replicas=2` + RF=3.** Producers must wait for all in-sync replicas; the topic must require at least 2 ISR to accept a write. RF=3 with `min.insync.replicas=2` survives one broker loss and still accepts writes; lose two and writes block (correctly — better than losing data).
2. **Partitions are the unit of parallelism and the unit of cost.** More partitions = more consumer parallelism and more producer throughput, but also more open files, more memory for the page cache, longer leader-election and rebalance times, and more replication traffic. There is a real upper bound per broker (~4,000 partitions/broker is a common practical ceiling; KRaft raised cluster totals into the millions but per-broker limits remain).
3. **Lag, not throughput, is the health signal.** A consumer group keeping up has near-zero lag; growing lag means consume rate < produce rate, and the consumer will eventually hit the retention edge and lose data.
4. **Rebalances are stop-the-world on the classic protocol's default assignor.** When group membership changes (a consumer joins/leaves/dies, or a deploy), an unconfigured Java consumer pauses all consumption to reassign partitions. Frequent or slow rebalances are a top cause of lag spikes; the KIP-848 consumer protocol, cooperative rebalancing and static membership mitigate this.
5. **Rack awareness is mandatory for AZ-failure survival.** Without `broker.rack` set to the AZ, Kafka may place all 3 replicas of a partition in one AZ; that AZ failing takes the partition offline despite RF=3.
6. **Reassignment must be throttled.** Moving partitions between brokers (to rebalance load or add a broker) copies data; unthrottled, it saturates the network and starves client traffic. Always set a replication throttle.

---

## 4. Types / Architectures / Strategies

**Deployment models:**

| Model | What it is | When |
|-------|-----------|------|
| Self-managed on VMs | Brokers on EC2 with EBS, manual ops | Legacy / full control; high ops burden |
| Strimzi on Kubernetes | Operator-managed Kafka via CRDs | Cloud-native default; declarative, self-healing |
| Amazon MSK | AWS-managed Kafka | Offload ops; less tuning control, AWS-priced |
| MSK Serverless / Confluent Cloud / Redpanda Cloud | Fully serverless | No capacity planning; premium price, vendor lock |

**Controller modes:**

| Mode | Metadata store | Status |
|------|---------------|--------|
| ZooKeeper | External ZK ensemble | Removed in Kafka 4.0 — only relevant as a migration source |
| KRaft | Internal Raft quorum of controllers | The only mode from 4.0 (production-ready since 3.3); scales to millions of partitions, faster failover |

**Rebalance protocols:**

| Protocol | Behavior | Tradeoff |
|----------|----------|----------|
| Eager (range/round-robin) | Revoke ALL partitions, reassign | Full stop-the-world pause; what an unconfigured classic-protocol client gets, because the default `partition.assignment.strategy` is `[RangeAssignor, CooperativeStickyAssignor]` and the first entry wins |
| Cooperative (incremental) | Revoke only moving partitions | Much smaller pause; opt in on the classic protocol by listing `CooperativeStickyAssignor` alone |
| Consumer protocol (KIP-848) | Broker computes the assignment and moves partitions member by member | No group-wide pause and no client-side assignor; `group.protocol=consumer`, GA since Kafka 4.0 |
| Static membership | `group.instance.id` pins assignment | Survives transient restarts without rebalancing at all |

Why cooperative pauses less than eager — same trigger, different blast radius:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    M(["group membership<br/>changes"]) --> D{"rebalance<br/>protocol?"}
    D -->|eager| E1("revoke ALL<br/>partitions")
    E1 --> E2("every consumer<br/>pauses")
    E2 --> E3("stop-the-world<br/>until reassigned")
    D -->|cooperative| C1("revoke only<br/>moving partitions")
    C1 --> C2("other consumers<br/>keep consuming")
    C2 --> C3("reassign just<br/>the moved subset")

    class M req
    class D mathOp
    class E1,E2,E3 lossN
    class C1,C2,C3 train
```
Both protocols react to the same trigger (a consumer joins, leaves, crashes, or a deploy restarts pods); eager revokes every partition from every consumer, while cooperative revokes only the partitions actually moving — the mechanical reason a large deploy pauses the whole group under eager but barely dents it under cooperative.

**Storage tiers:**

| Tier | Location | Use |
|------|----------|-----|
| Hot | Broker local disk (EBS gp3 / NVMe) | Recent segments, low-latency reads |
| Tiered (cold) | S3 / object store (KIP-405, MSK Tiered Storage) | Old segments offloaded; cheap long retention |

---

## 5. Architecture Diagrams

Strimzi-managed Kafka spread across 3 AZs with rack awareness:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    OP(["Strimzi Cluster<br/>Operator"]) -->|"reconciles CRDs"| B0
    OP -->|"reconciles CRDs"| B1
    OP -->|"reconciles CRDs"| B2

    subgraph AZ1["AZ us-east-1a"]
        B0("broker-0<br/>rack=1a<br/>EBS gp3 2TB")
    end
    subgraph AZ2["AZ us-east-1b"]
        B1("broker-1<br/>rack=1b<br/>EBS gp3 2TB")
    end
    subgraph AZ3["AZ us-east-1c"]
        B2("broker-2<br/>rack=1c<br/>EBS gp3 2TB")
    end

    B0 -->|"replicates<br/>orders-0"| B1
    B0 -->|"replicates<br/>orders-0"| B2

    KR[("KRaft controller<br/>quorum, 1 per AZ")]
    B0 -.->|metadata| KR
    B1 -.->|metadata| KR
    B2 -.->|metadata| KR

    S3@{ icon: "logos:aws-s3", form: "square", label: "S3", pos: "b", h: 44 }
    B0 -.->|"cold segments<br/>over 2h old"| S3

    class OP mathOp
    class B0 train
    class B1,B2 frozen
    class KR base
```
Topic `orders` partition 0 (RF=3): broker-0 leads and replicates one-per-rack to broker-1 and broker-2, so losing a whole AZ still leaves 2 ISR and the partition stays online.

Consumer-group lag, the core health view:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C(["billing committed offset<br/>985,000"]) -->|"LAG = 15,000<br/>messages behind head"| H(["produce offset (head)<br/>1,000,000"])

    class C req
    class H io
```
LAG = `log-end-offset − committed-offset`, summed across all partitions; flat near zero is healthy, while a widening gap (consume rate < produce rate) must be caught before it reaches the retention edge.

**In plain terms.** "Lag counts messages, but what you actually care about is time — divide the message count by the produce rate and you get how many seconds of history the consumer is standing behind."

| Symbol | What it is |
|--------|------------|
| `log-end-offset` | The offset of the newest message in the partition — the head of the log |
| `committed-offset` | The last offset the consumer group durably committed as processed |
| LAG | `log-end-offset - committed-offset`, per partition, summed over the group |
| Produce rate `p` | Messages per second being appended to the partition |
| Time behind | `LAG / p` — how stale the consumer's view of the world is |
| Retention edge | Where `LAG / p` reaches `retention.ms`; past it, unread data is deleted |

**Walk one example.** Take the diagram's numbers, then a topic producing 50,000 msg/s with 7-day retention:

```
  from the diagram:
    LAG = 1,000,000 - 985,000 = 15,000 messages
    at 50,000 msg/s  ->  15,000 / 50,000 = 0.3 seconds behind  (healthy)

  what the retention edge is, in messages:
    7 days = 604,800 s  x  50,000 msg/s = 30,240,000,000 messages retained

  a consumer that stops entirely (consume rate = 0):
    lag grows at the full produce rate, 50,000 msg/s
    time to hit the edge = 604,800 s / 1 = 7 days   <- exactly the retention window

  a consumer running at 90% of produce rate (45,000 msg/s):
    lag grows at 50,000 - 45,000 = 5,000 msg/s
    time to the edge = 30,240,000,000 / 5,000 = 6,048,000 s = 70 days
```

**The bound worth memorizing.** A completely dead consumer reaches the retention edge in exactly `retention.ms`, never sooner — retention is your hard deadline to notice and fix a stall. A partially-slow consumer gets proportionally longer, which is why a lag graph that is *rising slowly* is a ticket while one *rising at the full produce rate* is a page: the second one means nobody is consuming at all, and the clock is the retention window itself.

---

## 6. How It Works — Detailed Mechanics

### 6.1 A durable Strimzi Kafka cluster (KRaft, rack-aware)

Roles live in `KafkaNodePool` resources — one pool of KRaft controllers, one of brokers — and the `Kafka` resource carries only cluster-wide settings:

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaNodePool
metadata:
  name: controller
  labels: { strimzi.io/cluster: prod }
spec:
  replicas: 3                  # KRaft quorum, one controller per AZ
  roles: [controller]
  storage:
    type: jbod
    volumes:
      - id: 0
        type: persistent-claim
        size: 100Gi
        class: gp3
        kraftMetadata: shared  # this volume holds the KRaft metadata log
---
apiVersion: kafka.strimzi.io/v1
kind: KafkaNodePool
metadata:
  name: broker
  labels: { strimzi.io/cluster: prod }
spec:
  replicas: 3
  roles: [broker]
  storage:
    type: jbod
    volumes:
      - id: 0
        type: persistent-claim
        size: 2Ti
        class: gp3
  resources:
    requests: { memory: 32Gi, cpu: "4" }
    limits:   { memory: 32Gi, cpu: "8" }
  jvmOptions:
    "-Xms": "8g"     # heap small; leave the rest of RAM for the page cache (Kafka's real cache)
    "-Xmx": "8g"
---
apiVersion: kafka.strimzi.io/v1
kind: Kafka
metadata:
  name: prod
spec:
  kafka:
    version: 4.3.2               # newest Kafka that Strimzi 1.3.1 supports
    metadataVersion: 4.3-IV0     # KRaft feature level; bumped after a binary upgrade
    listeners:
      - name: plain              # in-cluster only: prod-kafka-bootstrap:9092, from another namespace add .NAMESPACE.svc
        port: 9092
        type: internal
        tls: false
      - name: tls
        port: 9093
        type: internal
        tls: true
    config:
      default.replication.factor: 3
      min.insync.replicas: 2          # with acks=all -> survive 1 broker, still writable
      offsets.topic.replication.factor: 3
      transaction.state.log.min.isr: 2
      # let consumers fetch from the closest in-sync replica instead of always the leader:
      replica.selector.class: org.apache.kafka.common.replica.RackAwareReplicaSelector
    rack:
      topologyKey: topology.kubernetes.io/zone   # Strimzi sets broker.rack from the node's AZ,
                                                 # which is what spreads replicas one-per-AZ
  entityOperator:
    topicOperator: {}
    userOperator: {}
```

The `rack` block is what actually spreads replicas across AZs, by giving every broker a `broker.rack` matching its node's zone. `RackAwareReplicaSelector` is a separate, complementary setting: it lets a consumer read from a same-AZ follower instead of the cross-AZ leader, which cuts inter-AZ data-transfer cost but has nothing to do with where replicas are placed. Conflating the two is a common way to end up with three replicas in one zone and a cheaper bill for a cluster that cannot survive an AZ loss.

A topic declared as a CRD (so it's GitOps-managed, not `kafka-topics.sh`):

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaTopic
metadata:
  name: orders
  labels: { strimzi.io/cluster: prod }
spec:
  partitions: 36          # sized for parallelism + throughput (see 6.2)
  replicas: 3
  config:
    retention.ms: "604800000"   # 7 days
    min.insync.replicas: "2"
    cleanup.policy: delete      # or "compact" for changelog/CDC topics
```

### 6.2 Partition and disk sizing (the capacity math)

Two independent sizings: **partition count** (for throughput/parallelism) and **disk** (for retention).

Partition count — size to peak throughput and target per-partition limits:
```
target throughput        = 600 MB/s peak
per-partition write limit = ~10–25 MB/s (depends on hardware; use a measured number)
min partitions for write  = 600 / 20  = 30
also: partitions >= max desired consumer parallelism in any one group
choose 36 (round up, leave headroom; avoid frequent re-partitioning which is disruptive)
```

**What the formula is telling you.** "Partition count is a max of two independent floors — one set by bytes per second, one set by how many consumers you want working at once — and you take whichever is larger, then add headroom because raising it later is disruptive."

| Symbol | What it is |
|--------|------------|
| Target throughput | Peak write rate the topic must sustain, 600 MB/s here |
| Per-partition limit | Measured write ceiling for one partition, ~10-25 MB/s on typical hardware |
| Throughput floor | `target / per_partition_limit` — partitions needed for bytes alone |
| Parallelism floor | Max consumers you want active in one group; a partition feeds exactly one consumer |
| Chosen count | `max(floors)` rounded up for headroom — 36 here |

**Walk one example.** Watch how sensitive the answer is to the per-partition number you assume, then stress it:

```
  per-partition limit assumed     partitions required = 600 / limit
    10 MB/s (conservative)          600 / 10 = 60
    20 MB/s (the module's choice)   600 / 20 = 30
    25 MB/s (optimistic)            600 / 25 = 24

  chosen 36 against the 30 floor  ->  36 / 30 = 1.2 = 20% headroom
  actual load per partition at 36 ->  600 / 36 = 16.7 MB/s  (comfortably under 20)

  now apply a 3x spike to this 600 MB/s topic:
    1,800 MB/s / 36 partitions = 50.0 MB/s per partition  -> 2x over the 25 MB/s
      optimistic ceiling; the topic is now partition-bound
    partitions needed at 20 MB/s = 1,800 / 20 = 90
```

**Why "measure the per-partition limit" is not optional.** The same 600 MB/s target produces answers between 24 and 60 partitions depending purely on which per-partition number you believe — a 2.5x spread. Guessing high under-provisions the topic and guessing low burns file handles and lengthens every rebalance. And because increasing partitions later rewrites the key-to-partition mapping (the case study's discussion question 1), the cost of getting it wrong is not symmetric: too few is a re-partition under load, too many is merely wasteful.

Disk per broker — retention drives this:
```
ingest          = 600 MB/s
retention       = 7 days = 604,800 s
raw data        = 600 MB/s × 604,800 s ≈ 363 TB over the window...
  (that's the WRONG way — that's cumulative writes, not stored bytes)

Correct: stored bytes = average_ingest_rate × retention_window × replication_factor
  avg ingest (not peak) say 200 MB/s
  stored = 200 MB/s × 604,800 s ≈ 121 TB raw  × RF 3 = 363 TB replicated
  across 3 brokers = ~121 TB/broker  -> too much for 2TB disks
=> either cut retention, add brokers, or use TIERED STORAGE to push cold to S3.
```

The wrong-path/right-path branch, visualized:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ING(["ingest rate"]) --> Q{"peak or avg?"}
    Q -->|"peak (WRONG)"| CUM("peak × retention<br/>= cumulative writes")
    CUM --> WRONGR("not stored bytes<br/>e.g. 363 TB overcount")
    Q -->|"avg (CORRECT)"| STORE("avg ingest × retention<br/>× RF 3")
    STORE --> PERBROKER("divide by 3 brokers<br/>= ~121 TB/broker")
    PERBROKER --> FIT{"fits a 2TB disk?"}
    FIT -->|no| TIER("offload cold segments<br/>to S3 (tiered storage)")
    FIT -->|yes| LOCAL("stays hot on<br/>local EBS/NVMe")

    class ING io
    class Q mathOp
    class CUM lossN
    class WRONGR lossN
    class STORE mathOp
    class PERBROKER mathOp
    class FIT mathOp
    class TIER frozen
    class LOCAL train
```
Peak ingest (600 MB/s) over-counts cumulative writes as if they were stored bytes; the correct path — avg ingest (200 MB/s) × retention × RF 3, divided across 3 brokers — is the ~121 TB/broker that actually has to fit on disk, well past a 2TB broker.

This is exactly why tiered storage exists: keep ~6–24h hot on EBS, offload the rest to S3.

**What it means.** "Stored bytes are a standing pool, not a running total: the log only ever holds one retention window's worth of data, so the rate that matters is the average over that window, not the peak you sized partitions with."

| Symbol | What it is |
|--------|------------|
| Peak ingest | 600 MB/s — the right input for *partition* sizing, the wrong one for disk |
| Average ingest | 200 MB/s — the sustained rate over the whole retention window |
| Retention | 7 days = 604,800 seconds |
| RF | Replication factor 3 — every byte is stored three times, on three brokers |
| Stored bytes | `avg_ingest x retention x RF` |
| Per broker | `stored_bytes / broker_count` |

**Walk one example.** Run both paths and then find the hot window that actually fits a 2 TB disk:

```
  WRONG path (peak x retention, treated as stored):
    600 MB/s x 604,800 s = 362,880,000 MB = 362.88 TB
    this is cumulative bytes WRITTEN, and only if peak were sustained all week

  CORRECT path:
    200 MB/s x 604,800 s = 120,960,000 MB = 120.96 TB raw
    x RF 3               = 362.88 TB replicated
    / 3 brokers          = 120.96 TB per broker
    vs a 2 TB disk       = 120.96 / 2 = 60.5x oversubscribed

  so what hot window DOES fit 2 TB per broker?
    per-broker bytes = avg_ingest x window   (the RF 3 and the 3 brokers cancel)
    2,000,000 MB / 200 MB/s = 10,000 s = 2.78 hours

  and to hold the recommended 6h hot window:
    200 MB/s x 21,600 s = 4,320,000 MB = 4.32 TB per broker needed
```

Note the numerical coincidence that makes the wrong path easy to miss: `600 x retention` and `200 x retention x 3` both land on 362.88 TB, because peak happens to be 3x average here. Change the peak-to-average ratio and the two diverge immediately — at 800 MB/s peak the wrong path gives 483.84 TB while the correct answer stays 362.88 TB.

**Why the `/3 brokers` step cancels the RF.** Multiplying by RF 3 and then dividing across 3 brokers returns you to the raw figure, so with one broker per replica each broker holds a full copy of the log. Adding brokers is what actually reduces per-broker bytes: the same workload on 6 brokers stores `362.88 / 6 = 60.48` TB each. That is the third option the text offers — cut retention, add brokers, or tier to S3.

### 6.3 Monitoring consumer lag

Lag is exported by the broker and by tools like **Kafka Lag Exporter** / **Burrow** / Strimzi's metrics into Prometheus:

```promql
# Total lag for the billing consumer group across all partitions:
sum(kafka_consumergroup_lag{consumergroup="billing"})

# Alert: total lag above 500,000 messages for 10 minutes
- alert: ConsumerLagGrowing
  expr: sum(kafka_consumergroup_lag{consumergroup="billing"}) > 500000
  for: 10m
  labels: { severity: page }
  annotations:
    summary: "billing consumer falling behind (lag {{ $value }})"
```

CLI spot-check:
```bash
kafka-consumer-groups.sh --bootstrap-server prod-kafka-bootstrap:9092 \
  --describe --group billing
# TOPIC   PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
# orders  0          985000          1000000         15000   <- this partition is behind
```

**Put simply.** "A raw lag threshold like 500,000 is meaningless until you divide it by your produce rate — and once you do, the second question is whether you have any spare consume capacity to work the backlog off with."

| Symbol | What it is |
|--------|------------|
| Threshold 500,000 | Total messages of lag across the group that trips the alert |
| `for: 10m` | The lag must stay above the threshold for 10 minutes — ignores deploy blips |
| Produce rate `p` | Messages/s arriving; converts the threshold into seconds of staleness |
| Consume rate `c` | Messages/s the group can process; must exceed `p` to ever catch up |
| Surplus `c - p` | The only rate at which a backlog actually shrinks |

**Walk one example.** Interpret the threshold, then price the case study's 4-hour backlog at 50,000 msg/s:

```
  what 500,000 lag means at p = 50,000 msg/s:
    500,000 / 50,000 = 10 seconds behind the head   <- an EARLY warning, not a crisis
    the retention edge sits at 7 days = 604,800 s of lag, so this fires with
    604,800 / 10 = 60,480x the runway still remaining

  the case study's 4-hour backlog:
    4 x 3,600 x 50,000 = 720,000,000 messages of lag

  draining it depends ENTIRELY on surplus, not on total capacity:
    c = 50,000 (matches produce)  surplus = 0        -> never drains
    c = 60,000 (+20% headroom)    surplus = 10,000   -> 720,000,000 / 10,000
                                                     = 72,000 s = 20 hours
    c = 100,000 (2x capacity)     surplus = 50,000   -> 14,400 s = 4 hours
```

<!-- clip backlog-drains-only-on-the-surplus -->

**Why the drain is so much slower than intuition says.** Doubling consumer capacity does not halve the recovery time — it takes a backlog that would never clear and clears it in 4 hours, while a 20% boost takes 20 hours to undo a 4-hour outage. That 5:1 penalty (20 hours to recover 4 hours) is the argument for the case study's KEDA autoscaler: you need surplus capacity to appear automatically during the incident, because provisioning it by hand after the fact means the backlog is still draining long after the traffic spike that caused it has passed.

**The `for: 10m` clause is doing real work.** Every deploy of the consumer group triggers a rebalance pause, so lag spikes and then recovers within a minute or two. Without the 10-minute hold, the page fires on every routine deploy — the exact alert-fatigue pattern that trains on-call to ignore lag alerts entirely.

### 6.4 Rebalancing brokers with Cruise Control (throttled)

Strimzi integrates **Cruise Control** to rebalance partitions across brokers safely. You request a rebalance via a CRD; it computes a plan and executes it under a throttle:

```yaml
apiVersion: kafka.strimzi.io/v1
kind: KafkaRebalance
metadata:
  name: rebalance-after-scaleout
  labels: { strimzi.io/cluster: prod }
spec:
  goals:
    - RackAwareGoal
    - ReplicaCapacityGoal
    - DiskCapacityGoal
    - NetworkInboundCapacityGoal
# Cruise Control moves partitions gradually under a replication throttle so
# client traffic is never starved. Approve with: kubectl annotate kafkarebalance ... strimzi.io/rebalance=approve
```

Manual reassignment must always set a throttle:
```bash
kafka-reassign-partitions.sh --bootstrap-server prod-kafka-bootstrap:9092 \
  --reassignment-json-file plan.json --execute \
  --throttle 50000000     # 50 MB/s cap so reassignment doesn't saturate the NICs
```

**The idea behind it.** "The throttle is a budget split: whatever bandwidth you hand to replication is bandwidth clients do not get, so you are choosing directly between how long the migration runs and how much client latency it costs."

| Symbol | What it is |
|--------|------------|
| `--throttle 50000000` | Bytes per second, so 50,000,000 B/s = 50 MB/s of replication traffic |
| Bytes to move | Total partition data being relocated onto the new or rebalanced broker |
| Migration time | `bytes_to_move / throttle` |
| NIC capacity | The physical ceiling; replication plus client traffic must fit under it |
| Under-replicated partitions | The metric that must return to 0 before the throttle is removed |

**Walk one example.** Move 2 TB of partition data onto a freshly added broker:

```
  2 TB = 2,000,000 MB

  throttle    migration time                       share of a 10 Gbps (1,250 MB/s) NIC
   50 MB/s    2,000,000 /  50 = 40,000 s = 11.1 h    50 / 1,250 =  4%
  100 MB/s    2,000,000 / 100 = 20,000 s =  5.6 h   100 / 1,250 =  8%
  250 MB/s    2,000,000 / 250 =  8,000 s =  2.2 h   250 / 1,250 = 20%
  unthrottled up to line rate  ->  minutes            100% -> clients starve
```

The unthrottled row is the pitfall: replication is a bulk sequential copy that will happily consume the entire NIC, and Kafka gives it no inherent priority below client traffic. Producers then start timing out and consumers fall behind — an operator-caused incident during what was meant to be a routine capacity addition.

**Why 50 MB/s and an 11-hour migration is usually the right answer.** Nothing about the rebalance is urgent; the cluster was already serving traffic before the new broker arrived. Trading 11 hours of background copying for a 4% bandwidth footprint is almost always better than a 20-minute migration that spikes client p99. This is also why Cruise Control is preferred over the manual script — it moves partitions gradually under its own throttle and watches capacity goals, rather than relying on an operator remembering the `--throttle` flag at 2am.

**Draining a broker or a disk.** Moving partitions off a broker you plan to remove, or off one failing JBOD disk, has a race: Kafka keeps placing new topics and partitions on it while the drain runs, and for JBOD it picks the log directory with the fewest partitions, which is the one you are emptying. Kafka 4.3 adds `cordoned.log.dirs` (KIP-1066), a per-broker dynamic config that stops new partitions from being placed on the listed directories (`*` cordons all of them, which cordons the broker). It does not move existing replicas, so cordon first, then reassign under a throttle:

```bash
kafka-configs.sh --bootstrap-server prod-kafka-bootstrap:9092 --alter \
  --entity-type brokers --entity-name 3 --add-config 'cordoned.log.dirs=*'
# then a throttled reassignment (Cruise Control remove_broker, or KafkaRebalance mode: remove-brokers in Strimzi)
```

### 6.5 Rolling upgrades without downtime

In a rolling restart the Strimzi operator deletes the pods itself and waits for the ISR to recover between brokers (the **PodDisruptionBudget** it creates limits node drains, not this restart): it restarts one broker, waits until all its partitions are back in-sync, then proceeds. Doing this by hand and restarting two brokers of an RF=3/`min.insync.replicas=2` topic at once would drop ISR below 2 and block writes.

A version upgrade is two independent steps, deliberately separated. First the binaries roll broker by broker while the cluster keeps operating at its current KRaft **metadata version**; only once that is stable do you raise the feature level, which is a dynamic change and needs no further restart:

```bash
kafka-features.sh --bootstrap-server prod-kafka-bootstrap:9092 describe
kafka-features.sh --bootstrap-server prod-kafka-bootstrap:9092 upgrade --metadata 4.3
# In Strimzi this is declarative: bump spec.kafka.version, let the roll finish,
# then bump spec.kafka.metadataVersion in a second commit.
```

Keeping them apart is what preserves the rollback: new binaries at an old metadata version can be rolled back, a raised metadata version cannot be lowered.

Two 4.4-specific steps belong in the same runbook. **KIP-1170** made storage directories formatted by `kafka-storage` no longer forward-compatible: a broker must run the same version as, or a newer version than, the `kafka-storage` tool that formatted its directory, whatever `--release-version` was passed at format time. So format new or replacement disks with the oldest binary still running in the cluster, never with a newer tool staged for the next upgrade. **KIP-1232** deprecates `broker.id`; KRaft clusters already identify nodes by `node.id`, so remove any leftover `broker.id` from templated configs now rather than at the next major upgrade.

---

## 7. Real-World Examples

- **LinkedIn** (Kafka's birthplace) runs trillions of messages/day across thousands of brokers; they built **Cruise Control** specifically to automate rebalancing and broker repair at that scale — manual partition reassignment was unsustainable.
- **Netflix** runs Kafka (the "Keystone" pipeline) for ~trillions of events/day for telemetry and analytics, with heavy investment in monitoring lag and auto-remediation.
- **Cloudflare** publicly documented running Kafka for their pipeline and tuning producer/consumer configs and partition counts to handle millions of messages/second.
- **Strimzi** (a CNCF project, originating from Red Hat) is the standard way enterprises run Kafka on OpenShift/Kubernetes; the `KafkaRebalance` + Cruise Control integration is widely used in production.
- **Amazon MSK** is chosen by teams who want Kafka's API without operating brokers; MSK added **Tiered Storage** (KIP-405-style) so retention can extend to months by offloading to S3 without growing broker EBS.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Guidance |
|----------|----------|----------|----------|
| Run-it | Strimzi on K8s | MSK / Confluent Cloud | Strimzi for control + K8s-native ops; managed for less ops burden |
| Partition count | Few large | Many small | Few = less overhead but caps parallelism; many = parallelism but file-handle/rebalance cost |
| Retention | Long on local disk | Short hot + tiered to S3 | Tiered for cheap long retention; local-only for lowest read latency |
| Rebalance protocol | Eager | KIP-848 consumer protocol or cooperative, + static membership | KIP-848 on 4.x clients and brokers; cooperative+static on the classic protocol; eager only for old clients |
| Replication factor | 3 | 2 | 3 for prod durability/AZ survival; 2 only for non-critical, cost-sensitive topics |
| Controller | ZooKeeper | KRaft | KRaft for all new clusters (ZK removed in 4.0) |

| Partition count effect | Too few | Too many |
|------------------------|---------|----------|
| Consumer parallelism | Capped, consumers idle | Fine |
| Rebalance/election time | Fast | Slow (more to reassign) |
| Open files / memory | Low | High (can exhaust ulimits) |
| Throughput ceiling | Low | High |

---

## 9. When to Use / When NOT to Use

**Use a Kafka streaming platform when:**
- You need a durable, replayable event log many consumers read independently (CDC, event sourcing, metrics, fan-out).
- High sustained throughput (hundreds of MB/s to GB/s) with ordering per key.
- Decoupling producers from consumers with buffering against downstream slowness.

**Do NOT reach for self-managed Kafka when:**
- You have low volume and a simple work-queue need — SQS/RabbitMQ or a managed queue is far less operational burden.
- Request/response or RPC semantics — Kafka is a log, not an RPC bus.
- You lack the team to operate stateful infra — use MSK Serverless / Confluent Cloud and pay for someone else to run it.
- You need per-message TTL or priority queues, which Kafka does not provide. Per-record acknowledgement and work-queue consumption are covered: share groups (KIP-932), production-ready since Kafka 4.2, let many consumers read one partition with per-record ack, redelivery counting and no partition-to-consumer cap. Since 4.4 (KIP-1191) records released past the max delivery count or rejected by the consumer can go to a dead-letter queue, once the `share.version` feature is upgraded to 2 and `errors.deadletterqueue.topic.name` is set.

---

## 10. Common Pitfalls

**Pitfall 1: `min.insync.replicas` mis-set so a broker loss either drops data or blocks all writes.**

```yaml
# BROKEN: RF=3 but min.insync.replicas=1 with acks=all.
# A write is acked when only the leader has it; if the leader dies before
# replication, the message is LOST despite "acks=all".
config:
  default.replication.factor: 3
  min.insync.replicas: 1
```

```yaml
# FIX: require 2 in-sync replicas. Now acks=all means at least 2 brokers
# have the message before the producer is told "done" -> survive 1 broker loss
# with no data loss. (Producer must also set acks=all.)
config:
  default.replication.factor: 3
  min.insync.replicas: 2
```
The broken config silently loses acknowledged messages on leader failure — the worst kind of bug because producers think they succeeded.

**Pitfall 2: Disk fills because retention × partitions was never sized.** A topic with 100 partitions, 30-day retention, and growing ingest quietly consumes the broker disk; at 100% disk Kafka crashes and the partition is unavailable. Always size disk to `avg_ingest × retention × RF`, alert at 75% disk, and use tiered storage for long retention.

**Pitfall 3: Deploy storms cause rebalance storms.** A rolling deploy of a 20-pod consumer group with eager rebalancing triggers ~20 stop-the-world rebalances, each pausing all consumption → lag spikes every deploy. Fix: cooperative rebalancing + static membership (`group.instance.id`) so transient restarts don't reassign partitions.

<!-- clip rebalance-stops-the-group -->

**Pitfall 4: No rack awareness → AZ failure takes topics offline.** Without `broker.rack`, all 3 replicas can land in one AZ; that AZ failing drops the partition despite RF=3. Set `rack.topologyKey` (Strimzi) / `broker.rack` (manual).

**Pitfall 5: Unthrottled partition reassignment saturates the network.** Adding a broker and rebalancing without `--throttle` floods the NICs with replication traffic, starving producers/consumers and spiking client latency. Always throttle reassignment.

**Pitfall 6: Heap too large, page cache too small.** Kafka relies on the OS **page cache** for read performance, not the JVM heap. Setting `-Xmx24g` on a 32GB broker starves the page cache and tanks throughput. Keep heap ~6–8 GB; leave the rest for the page cache.

**Pitfall 7: Upgrading the Strimzi operator past 1.0 with `v1beta2` resources still in the cluster.** Strimzi 1.0.0 (2026-04-28) removed the `v1beta2` API from its CRDs and serves only `kafka.strimzi.io/v1`, so GitOps manifests or stored objects still on `v1beta2` stop working once the new operator and CRDs land. Fix: on a 0.49+ operator, convert every custom resource with Strimzi's v1 API Conversion Tool (it rewrites both YAML files in Git and live resources), upgrade the CRDs as the release notes describe, and only then install 1.x.

---

## 11. Technologies & Tools

| Tool | Category | Notes |
|------|----------|-------|
| Strimzi | Kafka operator | CRDs: `Kafka`, `KafkaNodePool`, `KafkaTopic`, `KafkaUser`, `KafkaRebalance`; rolling ops; KRaft-only, node pools required; since 1.1.0 a `type: tlsroute` listener exposes brokers through Gateway API `TLSRoute`s |
| Cruise Control | Rebalancing | Goal-based partition rebalancing, broker add/remove, anomaly detection |
| Kafka Lag Exporter / Burrow | Lag monitoring | Per-group lag → Prometheus; Burrow adds lag-trend evaluation |
| Cluster Operator + Kafka Exporter | Metrics | JMX → Prometheus → Grafana dashboards |
| Amazon MSK / MSK Serverless | Managed Kafka | AWS-run brokers; Tiered Storage; less tuning surface |
| Confluent Cloud | Managed Kafka | Fully managed, ksqlDB, Schema Registry, connectors |
| Redpanda | Kafka-compatible broker | C++/no-JVM, no ZK, thread-per-core; drop-in Kafka API |
| Schema Registry | Schema governance | Avro/Protobuf/JSON schema evolution, compatibility checks |
| Kafka Connect | Integration | Source/sink connectors (CDC via Debezium, S3 sink, etc.) |

**AWS ↔ GCP ↔ Azure streaming mapping:**

| Capability | AWS | GCP | Azure |
|-----------|-----|-----|-------|
| Managed Kafka | MSK / MSK Serverless | Managed Service for Kafka | Event Hubs (Kafka API) |
| Native streaming | Kinesis Data Streams | Pub/Sub | Event Hubs |
| Tiered storage | MSK Tiered Storage | (Kafka KIP-405) | Event Hubs Capture |
| Stream processing | Amazon Managed Service for Apache Flink | Dataflow | Stream Analytics |

---

## 12. Interview Questions with Answers

**Q: How do you guarantee no acknowledged message is ever lost in Kafka?**
**Short:** RF=3, `min.insync.replicas=2`, and `acks=all` must align so an acked message lives on at least two brokers, blocking writes rather than silently losing data.
Three settings must align: replication factor 3, `min.insync.replicas=2` on the topic, and `acks=all` on the producer. With `acks=all`, the producer's write is only acknowledged once all *in-sync* replicas have it; `min.insync.replicas=2` means the broker refuses the write unless at least 2 replicas are in sync, so an acked message lives on ≥2 brokers. Lose one broker and the data survives and the topic stays writable; lose two and writes block (correctly — blocking beats silent data loss). The classic bug is RF=3 with `min.insync.replicas=1`: a leader can ack a write it hasn't replicated, then die, and the message is gone despite `acks=all`.

**Q: How do you decide how many partitions a topic needs?**
**Short:** Take the max of throughput needs (peak rate over per-partition write limit) and parallelism needs (partitions at least equal to max active consumers), rounding up modestly.
Take the max of two requirements: throughput and consumer parallelism. For throughput, divide target peak write rate by a measured per-partition write limit (often ~10–25 MB/s) — 600 MB/s ÷ 20 = 30 partitions. For parallelism, partitions must be ≥ the maximum number of consumers you want active in any one group, since a partition is consumed by exactly one consumer in a group. Round up for headroom because *increasing* partitions later is disruptive (it breaks key-to-partition ordering and triggers reassignment). But don't over-provision: each partition costs open file handles, memory, replication traffic, and longer rebalance/leader-election times, with a practical ceiling around a few thousand partitions per broker.

**Q: What is consumer lag and why is it the most important streaming metric?**
**Short:** Consumer lag is log-end-offset minus committed-offset summed across partitions, the key health signal because rising lag risks data loss once messages age past the retention window.
Lag is `log-end-offset − committed-offset` summed across a group's partitions — how many messages the consumer is behind the head of the log. It's the key metric because it directly measures whether consumers are keeping up: flat near zero is healthy, steadily rising means consume rate < produce rate. The danger is hitting the **retention edge** — if lag grows until the oldest un-consumed messages expire past `retention.ms`, you permanently lose data the consumer never read. So you alert on rising lag *before* it approaches the retention window, which buys time to scale consumers or fix the bottleneck. Throughput alone can look healthy while lag silently grows.

**Q: Explain what happens during a consumer-group rebalance and why frequent rebalances hurt.**
**Short:** Any group membership change triggers one; an unconfigured classic-protocol consumer rebalances eagerly, so every member gives up all partitions at once and the whole group stops consuming.
A rebalance triggers whenever group membership changes: a consumer joins, leaves, crashes, or a deploy restarts pods. An unconfigured Java consumer uses the `classic` protocol with `partition.assignment.strategy = [RangeAssignor, CooperativeStickyAssignor]`; the first entry wins, so the group rebalances eagerly. The coordinator revokes **all** partition assignments from **all** consumers, then reassigns them; during this stop-the-world pause no one consumes, so lag spikes. Frequent rebalances (e.g., on every deploy of a large group) cause repeated pauses and unstable consumption. Mitigations: the KIP-848 consumer protocol (`group.protocol=consumer`, GA since Kafka 4.0), where the broker computes assignments and moves only the affected partitions member by member; on the classic protocol, `CooperativeStickyAssignor` alone, so only the moving partitions are revoked; and static membership (`group.instance.id`) so a consumer that briefly restarts rejoins with its old assignment without triggering a reassignment at all. Kafka 4.3 logs a warning when a consumer starts on the classic protocol.

**Q: Why is rack awareness critical and what breaks without it?**
**Short:** Rack awareness places a partition's replicas across different AZs, so without it Kafka can put all replicas in one AZ and an AZ failure can take the whole partition offline despite RF=3.
Rack awareness tells Kafka which AZ each broker is in (`broker.rack`), so it places the replicas of a partition across *different* racks/AZs. Without it, Kafka can place all 3 replicas of a partition on brokers in the same AZ — so when that AZ fails (a common cloud event), the partition goes fully offline despite RF=3, and you've paid for replication that bought you nothing. With rack awareness, RF=3 across 3 AZs survives a whole-AZ outage with 2 ISR remaining and the topic still writable. In Strimzi you set `rack.topologyKey: topology.kubernetes.io/zone`.

**Q: How do you add a broker and rebalance data without impacting clients?**
**Short:** Reassigning partitions to a new broker needs a replication throttle so the data-copy traffic doesn't saturate NICs and starve client traffic, typically automated with Cruise Control.
A new broker starts empty — it holds no partitions until you reassign some to it. The reassignment copies partition data over the network, which, unthrottled, saturates NICs and starves producer/consumer traffic. The safe procedure: use Cruise Control (or `kafka-reassign-partitions.sh`) to generate a balanced plan, execute it with a **replication throttle** (e.g., `--throttle 50000000` for 50 MB/s) so client traffic is preserved, and let it move gradually. Cruise Control automates this with capacity/rack goals and built-in throttling, which is why LinkedIn built it. Verify under-replicated partitions return to zero before removing the throttle.

**Q: How do you safely remove a Kafka broker or a failing JBOD disk?**
**Short:** Cordon it first with `cordoned.log.dirs` (Kafka 4.3+) so no new partitions land there, move its replicas off under a throttle, wait for zero under-replicated partitions, then remove it.
Reassigning replicas off the broker is only half the job: while the drain runs, new topics and partition-count increases can still place replicas on it, and on JBOD Kafka prefers the log directory with the fewest partitions, which is exactly the disk being emptied. Since Kafka 4.3, set the per-broker dynamic config `cordoned.log.dirs` (one directory for a failing disk, `*` for the whole broker) first; it blocks new placements but moves nothing. Then run a throttled reassignment (Cruise Control `remove_broker`, or a Strimzi `KafkaRebalance` with `mode: remove-brokers`) honoring rack awareness so each partition keeps replicas in three AZs. Wait until the broker holds no replicas and under-replicated partitions are zero, then shut it down or scale the node pool. For a KRaft controller, also remove it from the quorum, since it is a voter, not just a data holder.

**Q: Why do you keep the Kafka JVM heap small on a large-memory broker?**
**Short:** Kafka's read performance comes from the OS page cache, not the JVM heap, so an oversized heap starves the cache, forces disk reads, and creates long GC pauses.
Because Kafka's read performance comes from the **OS page cache**, not the JVM heap — recently written segments stay in page cache and are served to consumers without disk I/O. If you set the heap to most of the machine's RAM (say `-Xmx24g` on 32GB), you starve the page cache, force disk reads, and tank throughput, while also creating long GC pauses. The standard guidance is a modest heap (~6–8 GB) and leaving the bulk of RAM to the page cache. This is counterintuitive to people who tune other JVM apps by maximizing heap.

**Q: KRaft vs ZooKeeper — what changed and why does it matter operationally?**
**Short:** KRaft replaces the external ZooKeeper ensemble with an internal Raft-based controller quorum, giving faster failover and a much higher partition ceiling, and is the only mode from Kafka 4.0.
KRaft replaces the external ZooKeeper ensemble with an internal Raft-based controller quorum that stores cluster metadata in a Kafka log itself. Operationally it means one fewer distributed system to run, secure, and upgrade; faster controller failover and metadata propagation; and a much higher partition ceiling (millions cluster-wide) because metadata is no longer bottlenecked on ZK. KRaft has been production-ready since Kafka 3.3 and is the **only** mode from Kafka 4.0, where ZooKeeper support was removed outright. The migration path for a pre-4.0 ZK cluster is a documented, staged process that has to happen before you can upgrade to 4.0 at all — but greenfield is always KRaft now.

**Q: How does tiered storage change capacity planning?**
**Short:** Tiered storage keeps only recent hot segments on local broker disk and offloads older segments to object storage, decoupling retention cost from broker disk at the cost of slower cold reads.
Tiered storage (KIP-405; MSK Tiered Storage) lets brokers keep only recent ("hot") segments on local EBS/NVMe and offload older segments to object storage (S3). This decouples retention from broker disk: you can keep months of data cheaply in S3 while broker disks stay small (hours of hot data). Capacity planning splits into hot disk sizing (`avg_ingest × hot_window × RF`) and cold object-storage cost (cheap per GB). The tradeoff is that reads of cold data are slower (fetched from S3) — fine for replay/backfill, not for latency-critical consumers. It's the standard way to offer long retention without a fleet of huge, expensive broker disks.

**Q: A consumer group's lag suddenly spiked across all partitions at the same time. What are the likely causes?**
**Short:** A lag spike across all partitions at once points to a group-wide event like a rebalance or a downstream dependency slowing down, while a single-partition spike suggests a hot key or stuck consumer.
Simultaneous spike across all partitions points to a group-wide event, not a single slow partition. Most likely: (1) a rebalance — a deploy or a crashed consumer triggered a stop-the-world reassignment that paused everyone; (2) a downstream dependency the consumers all write to (a database, an API) slowed or went down, so processing stalled uniformly; (3) a poison message or code bug causing all consumers to retry/block. I'd check rebalance metrics and consumer logs first (was there a deploy?), then downstream health. A single-partition lag spike, by contrast, suggests a hot key or one stuck consumer. The diagnostic split — all partitions vs one — immediately narrows the cause.

**Q: How do you do a zero-downtime Kafka version upgrade?**
**Short:** Roll brokers one at a time waiting for full ISR recovery between each, since restarting two brokers of an RF=3/min-ISR=2 topic simultaneously drops below the minimum and blocks writes.
Roll the brokers one at a time, waiting for full ISR recovery between each, so the cluster never drops below `min.insync.replicas`. Strimzi automates this with its own ISR checks (a PodDisruptionBudget limits node drains, not this restart): it restarts a broker, waits until all its partitions are back in-sync, then moves to the next. The upgrade is staged in two phases: roll the binaries first while the cluster keeps running at its existing **metadata version** (the KRaft feature level), confirm stability, and only then raise `metadata.version` — a dynamic feature-flag bump applied with `kafka-features.sh upgrade` that needs no second restart. Staging it that way is what keeps a rollback possible, because the metadata bump is one-way. The cardinal sin is restarting two brokers of an RF=3/min-ISR=2 topic simultaneously — that drops ISR below the minimum and blocks writes. The whole point of the slow, one-at-a-time roll is preserving the ISR invariant.

**Q: When would you choose MSK/Confluent Cloud over self-managed Strimzi Kafka?**
**Short:** Choose managed Kafka when the operational burden of running a stateful cluster outweighs the cost premium, and self-managed Strimzi for fine-grained tuning, GitOps topics, or data-residency needs.
Choose managed (MSK, MSK Serverless, Confluent Cloud) when the operational burden of running stateful Kafka — capacity planning, upgrades, rebalancing, broker repair, on-call — outweighs the cost premium and you'd rather your team build on top of streaming than operate it. Managed is especially compelling for smaller teams, spiky/unknown load (MSK Serverless auto-scales), or when you want bundled Schema Registry/connectors (Confluent). Choose self-managed Strimzi when you need fine-grained tuning control, are already deep in Kubernetes and want GitOps-managed topics as CRDs, want to avoid per-GB managed pricing at very high volume, or have data-residency/network constraints. It's the classic build-vs-buy: managed trades money and control for less ops.

**Q: Why does a streaming platform need a Schema Registry, and what breaks without one?**
**Short:** A Schema Registry enforces compatibility rules as producers evolve their data, and without one a producer that removes or renames a required field can break every consumer cluster-wide.
A Schema Registry (Confluent, Apicurio, AWS Glue Schema Registry) stores the Avro/Protobuf/JSON schema for each topic and enforces **compatibility rules** as producers evolve their data. Without it, a producer that removes a required field or renames one silently ships messages that every consumer fails to deserialize — a cluster-wide outage triggered by one team's deploy, discovered only when consumers start erroring. With `FORWARD` or `FULL` compatibility the registry rejects such a change at registration, before a message is sent. The default, `BACKWARD`, means new schemas can read old data: it allows a removed field, so consumers must upgrade before producers. Operationally it decouples producer and consumer release cycles, which is the entire point of an event-streaming platform — teams evolve independently. It also shrinks messages (the schema ID replaces inline schema) and gives you a governance audit trail. Skipping it works until the first breaking change, then it's a painful incident.

**Q: Why does sizing broker disk on peak ingest instead of average ingest lead to a wildly wrong capacity number?**
**Short:** Peak ingest times retention overstates capacity by computing cumulative bytes at an unsustained rate; the correct formula uses average ingest times retention times replication factor.
Peak ingest times the retention window computes cumulative bytes written over that period, not bytes actually stored on disk, overstating capacity whenever peak traffic isn't sustained for the whole window. At 800 MB/s peak over a 7-day retention that arithmetic yields roughly 484 TB, well above the correct figure. The correct formula is average ingest times retention times replication factor: at a 200 MB/s average with RF 3, stored bytes come out to about 363 TB replicated, or roughly 121 TB per broker across 3 brokers — still far past a 2 TB disk, which is exactly why tiered storage exists. Always size disk from measured average ingest, not the peak figure used for partition-count sizing.

**Q: When would you set `cleanup.policy: compact` instead of `delete` on a Kafka topic?**
**Short:** `compact` keeps only the latest value per key forever for changelog and CDC-style topics representing current state, while `delete` suits pure event streams within a bounded time window.
Compaction keeps only the latest value per key forever, discarding older records for the same key, instead of deleting records once they age past a retention window. This makes it the right choice for changelog and CDC-style topics where each key represents current state — a user's latest profile, an order's latest status — rather than an immutable event history. A `delete` topic is right for pure event streams (orders placed, clicks) where you want every event and only care about a bounded time window; setting the wrong policy either loses events you needed or lets a state topic grow unbounded with stale key versions.

**Q: When would you choose Redpanda over Kafka/Strimzi for a new streaming platform?**
**Short:** Redpanda is a Kafka-API-compatible, JVM-free, thread-per-core broker with no ZooKeeper/KRaft dependency, giving lower tail latency as a drop-in swap for existing Kafka clients.
Redpanda is a Kafka-API-compatible broker written in C++ with no JVM and no ZooKeeper/KRaft dependency, using a thread-per-core architecture that typically delivers lower tail latency. Because it speaks the Kafka wire protocol, existing producers, consumers, and tools like Kafka Connect work unmodified, making it a drop-in swap rather than a rewrite, and its single-binary design means no JVM GC pauses to tune. Choose it when JVM tail latency or ZooKeeper/broker operational overhead is the pain point; stick with Kafka/Strimzi when ecosystem maturity or existing JVM-centric expertise matters more.

---

## 13. Best Practices

- **Always RF=3 + `min.insync.replicas=2` + `acks=all`** for any topic you can't afford to lose.
- **Set rack awareness** so replicas span AZs; verify no partition has all replicas in one AZ.
- **Size partitions to the max of throughput and parallelism needs**, round up modestly, avoid frequent re-partitioning.
- **Size disk to `avg_ingest × retention × RF`**; alert at 75% disk; use tiered storage for long retention.
- **Monitor consumer lag as the primary health signal**; alert on rising lag before it nears the retention edge.
- **Use the KIP-848 consumer protocol (or cooperative rebalancing on classic) + static membership** to make deploys non-disruptive.
- **Throttle every partition reassignment**; prefer Cruise Control for automated, goal-based rebalancing.
- **Keep JVM heap small (~6–8 GB)**; leave RAM for the page cache.
- **Manage topics as `KafkaTopic` CRDs under GitOps**, not ad-hoc `kafka-topics.sh`.
- **Roll upgrades one broker at a time**, waiting for ISR recovery; never break the `min.insync.replicas` invariant.

---

## 14. Case Study

**Scenario:** A logistics company runs Strimzi Kafka (3 brokers, RF=3) carrying order events. Black Friday traffic 3×'d ingest. Two incidents hit the same week: (1) the `orders` consumer group fell 4 hours behind during the evening peak and a freshness SLA broke; (2) a routine broker upgrade caused a 6-minute write outage.

**Diagnosis:**
- Incident 1: the `orders` group had 12 consumers but the topic had only **8 partitions** — 4 consumers sat idle, capping parallelism below the produce rate, so lag grew unbounded under 3× load.
- Incident 2: the on-call engineer restarted **two** brokers at once to save time; with `min.insync.replicas=2` and RF=3, dropping two brokers left only 1 ISR → all writes to those partitions blocked for 6 minutes.

**Stated plainly.** "A partition is assigned to exactly one consumer in a group, so effective parallelism is `min(partitions, consumers)` — adding consumers past the partition count adds nothing but idle pods."

| Symbol | What it is |
|--------|------------|
| Partitions | 8 before the fix, 36 after — the hard ceiling on group parallelism |
| Group consumers | 12 running pods in the `orders` group |
| Effective workers | `min(partitions, consumers)` |
| Idle consumers | `max(0, consumers - partitions)` — running, assigned nothing, still costing money |
| `maxReplicaCount: 36` | The KEDA cap, deliberately set equal to the partition count |

**Walk one example.** Price the before/after against the 3x Black Friday load:

```
  BEFORE:  partitions =  8    consumers = 12
    effective workers = min(8, 12)  =  8
    idle consumers    = 12 - 8      =  4   ->  4 / 12 = 33% of the fleet doing nothing
    ceiling: the group can never exceed 8 partitions' worth of throughput,
             no matter how many pods are added, so lag grew unbounded at 3x load

  AFTER:   partitions = 36    consumers scale 4 -> 36 via KEDA
    effective workers = min(36, 36) = 36
    parallelism gain  = 36 / 8      = 4.5x
    idle consumers    = 0 at every scale point, because replicas never exceed partitions

  the KEDA trigger: lagThreshold 10,000 means one consumer is added per 10,000 lag
    lag  40,000 ->  4 consumers    lag 360,000 -> 36 consumers (cap reached)
    lag 500,000 ->  still 36       <- past the cap, only repartitioning helps
```

**What the cap is protecting you from.** KEDA's Kafka scaler stops at the partition count by default (`allowIdleConsumers: "false"`), and `maxReplicaCount: 36` states the same limit in the manifest. With `allowIdleConsumers: "true"` and a higher `maxReplicaCount`, KEDA would start pods that get no partition assignment at all: they consume nothing, cost the same, and every one of them joining or leaving triggers a rebalance that pauses the consumers that *are* working. The rule "never exceed partition count" is not a cost optimization; it is the difference between scaling out and inducing a rebalance storm.

The fixes map directly onto the two root causes:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph BEFORE["BEFORE (broken)"]
        direction TB
        B1("orders: 8 partitions<br/>12 consumers") --> B2("4 consumers idle")
        B2 --> B3("lag grows to 4h")
        B4("manual 2-broker restart") --> B5("writes blocked")
        B6("no lag alerting")
    end

    subgraph AFTER["AFTER (fixed)"]
        direction TB
        A1("orders: 36 partitions<br/>autoscaled consumers") --> A2("full parallelism")
        A2 --> A3("lag under 30s<br/>at 3x load")
        A4("Strimzi rolling upgrade<br/>1 broker at a time") --> A5("writes never blocked")
        A6("lag alert at 500k<br/>+ tiered storage")
    end

    BEFORE -.->|fix| AFTER

    class B1,B2,B3,B4,B5,B6 lossN
    class A1,A2,A3,A4,A5,A6 train
```

**Fix 1 — repartition for parallelism (carefully):**
```bash
# Increasing partitions is safe for throughput but changes key->partition mapping.
# Safe here because these consumers do not depend on strict per-key ordering.
kafka-topics.sh --bootstrap-server prod-kafka-bootstrap:9092 \
  --alter --topic orders --partitions 36
# Then enable consumer autoscaling (KEDA on lag) up to 36 consumers.
```

<!-- clip more-lines-split-one-customer -->

**Fix 2 — KEDA autoscaling on lag:**
```yaml
# Scale the consumer Deployment on Kafka lag, not CPU:
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: { name: orders-consumer }
spec:
  scaleTargetRef: { name: orders-consumer }
  minReplicaCount: 4
  maxReplicaCount: 36          # never exceed partition count (extra consumers idle)
  triggers:
    - type: kafka
      metadata:
        bootstrapServers: prod-kafka-bootstrap.NAMESPACE.svc:9092   # NAMESPACE of the Kafka cluster; KEDA runs in its own
        consumerGroup: orders
        topic: orders
        lagThreshold: "10000"   # add a consumer per 10k lag
```

**Broken upgrade procedure (and the fix):**
```bash
# BROKEN: parallel restart of 2 brokers -> ISR drops to 1 -> writes blocked 6 min
kubectl delete pod prod-broker-0 prod-broker-1   # never do this
```
```yaml
# FIX: let Strimzi roll one broker at a time, waiting for ISR recovery.
# Triggered declaratively (e.g., bump version in the Kafka CR); Strimzi:
#   restart broker-0 -> wait under-replicated partitions == 0 -> restart broker-1 -> ...
# A manual annotation also forces a safe rolling restart:
kubectl annotate pod prod-broker-0 strimzi.io/manual-rolling-update=true
```

**Result:** With 36 partitions and KEDA lag-based autoscaling, the `orders` group held lag under 30 seconds even at 3× peak (vs 4 hours before), and the freshness SLA held through Black Friday. Switching to Strimzi's rolling upgrade eliminated the self-inflicted write outage — the next upgrade had zero downtime. Tiered storage was added afterward to extend retention from 3 to 30 days without growing broker disks, giving consumers a much larger replay buffer if they ever fall behind again.

**Discussion questions:**
1. Repartitioning changed key→partition mapping. Which consumers would this break, and how would you migrate a topic that needs strict per-key ordering?
2. KEDA caps consumers at partition count. What do you do when 36 consumers still can't keep up — and why isn't "add more consumers" the answer?
3. The team wants RF=2 on a high-volume metrics topic to save 33% disk. When is that acceptable, and what's the failure-mode tradeoff?
4. How would you set lag alerting thresholds so they fire early enough to act but don't page on normal deploy-time blips?

---

**See also:** [kubernetes_storage_and_state](../kubernetes_storage_and_state/kubernetes_storage_and_state.md) · [kubernetes_operators_and_crds](../kubernetes_operators_and_crds/kubernetes_operators_and_crds.md) · [kubernetes_scheduling_and_autoscaling](../kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) · [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md) · [`../../hld/`](../../hld/README.md) · [`../../spring/spring_messaging/`](../../spring/spring_messaging/spring_messaging.md)
