# Sharding and Partitioning

> **See also:** [DynamoDB Deep Dive](../dynamodb_deep_dive/dynamodb_deep_dive.md) (partitions, capacity arithmetic, single-table design and Global Tables); [MongoDB Internals](../mongodb_internals/mongodb_internals.md) (the WiredTiger cache and MVCC, oplog and elections, sharding and chunk migration, the query planner); [Design a Metrics Platform](../case_studies/design_metrics_platform/design_metrics_platform.md) (case study: the TSDB storage layer, head block and WAL, chunk codec, postings index, compaction).

## 1. Concept Overview

Sharding (horizontal scaling) splits data across multiple independent database instances so that no single server holds all the data or handles all requests. Partitioning splits data within a single database instance into logical segments (partitions) for query performance and manageability. Both involve dividing data by a key, but sharding crosses server boundaries while partitioning stays within one database.

The fundamental challenge: every design decision that improves write distribution (uniform hashing) tends to worsen query locality (scatter-gather for range queries), and vice versa. Choosing the right shard/partition key is the most consequential architectural decision in a sharded system.

---

## 2. Intuition

Imagine a library that has grown too large for one building. Sharding is putting half the books in a second building — you now have twice the shelf space, but finding a book may require knowing which building it is in. A good sharding scheme (books by author last name: A–M in building 1, N–Z in building 2) makes the lookup predictable. A bad scheme (random assignment) requires asking both buildings every time. Partitioning is like reorganizing shelves within a single building — faster to maintain (vacuum/archive sections), same total capacity.

---

## 3. Core Principles

**Shard key determines data locality**: Every row belongs to exactly one shard based on its shard key. Queries that filter on the shard key go to one shard; queries without the shard key must go to all shards (scatter-gather).

**Uniform data distribution**: A good shard key distributes data and write load evenly. Hotspots (one shard receiving 90% of writes) negate horizontal scaling benefits.

**Minimal cross-shard operations**: Joins, foreign keys, and transactions across shards require distributed coordination — expensive and complex. Schema design should minimize cross-shard operations.

**Re-sharding is expensive**: Changing the number of shards typically requires moving large amounts of data. Plan shard count and key for future scale from the beginning.

---

## 4. Types / Architectures / Strategies

| Strategy | Mechanism | Hotspot Risk | Range Query |
|----------|-----------|--------------|-------------|
| Range sharding | Key range → shard | High (skewed) | Efficient |
| Hash sharding | Hash(key) % N → shard | Low | Scatter-gather |
| Directory sharding | Lookup table key → shard | None (custom) | Depends |
| Consistent hashing | Hash ring, virtual nodes | Low | Scatter-gather |
| Geographic sharding | Region/country → shard | Medium | Regional only |

**Partitioning types (within one DB)**:
| Type | PostgreSQL syntax | Use case |
|------|--------------------|----------|
| Range | PARTITION BY RANGE (created_at) | Time-series, date-based |
| List | PARTITION BY LIST (region) | Categorical, small enum |
| Hash | PARTITION BY HASH (user_id) | Even distribution, OLTP |

---

## 5. Architecture Diagrams

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    W1(["Write<br/>user_id=12344"]) --> H1{"hash(id) % 4"}
    W2(["Write<br/>user_id=99999"]) --> H2{"hash(id) % 4"}
    R1(["Read WHERE<br/>user_id=12344"]) --> H1
    R2(["Read WHERE<br/>age over 30<br/>(no shard key)"]) --> SG{"scatter-gather"}

    H1 -->|"= 0"| S0("Shard 0")
    H2 -->|"= 3"| S3("Shard 3")
    SG --> S0
    SG --> S1("Shard 1")
    SG --> S2("Shard 2")
    SG --> S3
    S0 & S1 & S2 & S3 --> M(("merge"))

    class W1,W2,R1,R2 req
    class H1,H2,SG mathOp
    class S0,S1,S2,S3 base
    class M mathOp
```

Writes and shard-key reads hash the key mod 4 straight to one shard; the `age` filter carries no shard key, so it scatters to all four shards and merges the results in the router.

```
Consistent Hashing Ring with Virtual Nodes
==========================================

                0
               /\
          315 /  \ 45
             /    \
        270 ──────── 90
             \    /
          225 \  / 135
               \/
               180

Physical nodes: A, B, C (3 nodes)
Virtual nodes per physical node: 150

Node A owns:  [0-45], [90-135], [225-270]
Node B owns:  [45-90], [180-225], [315-360]
Node C owns:  [135-180], [270-315]

Key "user:12345" → hash = 210 → falls in [180-225] → Node B

Adding Node D: takes ~25% of virtual nodes from A, B, C
  → only ~25% of data moves (vs 75% in naive hash % N resizing, see Section 6)
```

```mermaid
xychart-beta
    title "Data moved when a 3-node cluster grows to 4 nodes"
    x-axis ["Mod-N hashing", "Consistent hashing (vnodes)"]
    y-axis "Percent of keys remapped" 0 --> 100
    bar [75, 25]
```

Naive `hash(key) % N` remaps `N/(N+1)` of all keys whenever the node count changes — three quarters of them for 3 nodes growing to 4, because only keys where `key % 3` and `key % 4` happen to agree stay put. Consistent hashing with virtual nodes moves only the arc handed to the new node: `1/(N+1)`, about 25% here, and roughly 9% when an 11th node joins a 10-node cluster (see Section 12 Q&A).

```
PostgreSQL Range Partitioning
==============================

CREATE TABLE orders (
    id BIGINT,
    created_at TIMESTAMPTZ,
    amount DECIMAL
) PARTITION BY RANGE (created_at);

CREATE TABLE orders_2024_q1 PARTITION OF orders
    FOR VALUES FROM ('2024-01-01') TO ('2024-04-01');
CREATE TABLE orders_2024_q2 PARTITION OF orders
    FOR VALUES FROM ('2024-04-01') TO ('2024-07-01');
-- etc.

Query with partition pruning:
  SELECT * FROM orders WHERE created_at >= '2024-02-01' AND created_at < '2024-03-01';
  → Planner accesses only orders_2024_q1 (one partition, not all)
  → EXPLAIN shows a scan of orders_2024_q1 only
```

---

## 6. How It Works — Detailed Mechanics

### Consistent Hashing and Virtual Nodes

Consistent hashing places both data keys and server nodes on a hash ring (0 to 2^32). Each key is assigned to the first node clockwise on the ring. When a node is added, only the keys between the new node and its predecessor need to move — not all keys.

The remap fraction has a closed form. Growing a cluster from `N` nodes to `N+1`:

```
consistent hashing :  fraction moved = 1 / (N+1)        (only the new node's share)
mod-N hashing      :  fraction moved = N / (N+1)        (everything except the lucky residue)
```

**What this actually says.** "Consistent hashing only makes the newcomer's own slice move; mod-N reshuffles every key that does not happen to land on the same box twice." The fraction moved is the migration bill you pay in bytes, replication lag, and hours of dual-write — which is why the choice is made once, at schema-design time, and almost never revisited.

| Symbol | What it is |
|--------|------------|
| `N` | Node (or shard) count before the change |
| `N+1` | Node count after adding one node |
| `1/(N+1)` | Each node's fair share of the ring once the newcomer exists — exactly what it must be handed |
| `N/(N+1)` | Mod-N's damage: every key whose `key % N` and `key % (N+1)` disagree |
| `2^32` | Ring size — the hash output space keys and vnodes are placed on |

**Walk one example.** Three cluster sizes, both schemes, same "add one node" event:

```
  before   after    consistent hashing        mod-N hashing
  N        N+1      1/(N+1) moves             N/(N+1) moves
  ------   -----    --------------------      --------------------
   3        4        1/4  = 25.00%             3/4  = 75.00%
   4        5        1/5  = 20.00%             4/5  = 80.00%
  10       11        1/11 =  9.09%            10/11 = 90.91%

  10 -> 11 on a 20 TB dataset:
    consistent hashing : 0.0909 x 20 TB = 1.82 TB to copy
    mod-N hashing      : 0.9091 x 20 TB = 18.2 TB to copy   (10x the work)
```

The 9% vs 91% pair for a 10-node cluster is the number quoted in Section 12 — it falls straight out of `1/(N+1)` and `N/(N+1)`.

<!-- clip ring-one-server-leaves -->

**The one case where mod-N is not terrible: exact doubling.** Go from `N` to `2N` and the arithmetic changes shape. Any key with `key % N = r` lands on either `r` or `r+N` under `% 2N`, so exactly half the keys stay put:

```
  4 -> 8 shards, mod-N:
    key % 4 = 1  ->  key % 8 is either 1 (stays) or 5 (moves)
    each residue class splits 50/50  ->  50% of data moves, never more

  4 -> 5 shards, mod-N:
    no such alignment  ->  4/5 = 80% of data moves
```

This is why Section 10's "4 to 8 shards moves 50% of data" is the *best* mod-N case, not the typical one, and why teams that must live with mod-N always resize by doubling.

**Virtual nodes (vnodes)**: Without virtual nodes, 3 physical nodes have 3 points on the ring, causing uneven distribution. Virtual nodes assign each physical node ~150 random positions on the ring. Each physical node still owns ~1/N of the ring, but spread over 150 arcs instead of one. Distribution is now statistically uniform. Adding a physical node by giving it M virtual nodes from each existing node moves ~M/total_vnodes fraction of data from each existing node.

<!-- clip many-points-share-the-load -->

```
Cassandra defaults: num_tokens = 16 virtual nodes per physical node
DynamoDB: virtual node placement managed internally
Redis Cluster: 16384 hash slots (not traditional consistent hashing)
  - slot = CRC16(key) % 16384
  - Slots evenly distributed across cluster nodes
  - Adding a node: migrate a subset of slots from existing nodes
```

**Put simply.** "Chop each machine into `V` random pieces instead of one, and the luck of where those pieces land averages out — load imbalance shrinks like the square root of `V`." Vnodes buy uniformity with nothing but bookkeeping, which is why every production ring uses them and why the vnode count is a tuning knob, not a constant.

The load a physical node carries is the sum of `V` independent random ring arcs, so it behaves like any average of `V` random draws:

```
relative spread of per-node load  ~  1 / sqrt(V)
```

| Symbol | What it is |
|--------|------------|
| `V` | Virtual nodes assigned to each physical node (Cassandra default 16; 150-256 in older rings) |
| `1/sqrt(V)` | Standard deviation of a node's load as a fraction of the average load |
| `sqrt` | Square root — the reason returns diminish fast as `V` grows |
| Ring arc | The span of hash space between one vnode and the next clockwise; a node owns the sum of its arcs |

**Walk one example.** How much imbalance survives at each vnode count:

```
  V per node    1/sqrt(V)    typical node load if average = 100 GB
  ----------    ---------    -------------------------------------
      1          100.00%     anywhere from ~0 GB to ~200 GB   (wild)
     10           31.62%     ~68 GB to ~132 GB
     16           25.00%     ~75 GB to ~125 GB
     50           14.14%     ~86 GB to ~114 GB
    150            8.16%     ~92 GB to ~108 GB
    256            6.25%     ~94 GB to ~106 GB

  1 -> 16 vnodes   : imbalance cut 100.00 / 25.00 =  4.0x
  16 -> 256        : imbalance cut  25.00 /  6.25 =  4.0x   (240 vnodes for 4x)
```

The first 16 vnodes buy a 4x reduction in imbalance; buying the *next* 4x costs 240 more of
them. That is the whole reason Cassandra's `num_tokens` default is 16 rather than the 256 the
project once shipped: every vnode is a token entry that repair, gossip, streaming, and
bootstrap must iterate, so the operational cost is linear in `V` while the payoff is only
`1/sqrt(V)`. Sixteen tokens are enough because Cassandra no longer relies on luck — the
token-allocation algorithm places them deliberately to even the arcs, so the random-draw
model above is a pessimistic bound on a modern ring rather than a description of it.

Redis Cluster takes the fixed-slot shortcut instead of random arcs — 16384 slots is just `V` made deterministic and shared:

```
  16384 slots / 3 nodes  =  5461.33 slots each  (5461, 5461, 5462 in practice)
  add a 4th node         =  16384 / 4 = 4096 slots move  =  25.0% of keys

  matches 1/(N+1) exactly : 1/4 = 25.0%
```

### Vitess: MySQL Sharding Middleware

Vitess adds a sharding layer on top of MySQL. Key components:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C(["Client"]) --> VG{"VTGate<br/>routing proxy"}
    VG -->|"shard-specific"| VT1["VTTablet<br/>shard 1"]
    VG -.->|"scatter-gather"| VT2["VTTablet<br/>shard 2"]
    VT1 --> M1@{ icon: "logos:mysql", form: "square", label: "MySQL", pos: "b", h: 44 }
    VT2 --> M2@{ icon: "logos:mysql", form: "square", label: "MySQL", pos: "b", h: 44 }

    class C io
    class VG mathOp
    class VT1,VT2 req
```

A single-shard query flows client to VTGate to one VTTablet to MySQL; a cross-shard query takes the dotted scatter-gather path to every VTTablet, and VTGate merges the results before replying.

```
VTGate:
  - Receives queries using MySQL protocol
  - Parses query, reads VSchema (sharding metadata)
  - Routes shard-specific queries to one VTTablet
  - Scatter-gathers for cross-shard queries

VTTablet:
  - Sidecar process per MySQL instance
  - Connection pooling
  - Query rewriting (adding shard filters)
  - Metrics and health checks

Reshard (VReplication workflow):
  - Online re-sharding without downtime (MoveTables moves tables between keyspaces)
  - Copies data from source shards to target shards
  - VReplication tracks change stream from source
  - Cutover = brief read-only window + atomic routing switch
```

<!-- clip split-shard-while-live -->

```json
// VSchema example: shard orders table by customer_id
{
  "sharded": true,
  "vindexes": {
    "hash": { "type": "hash" }
  },
  "tables": {
    "orders": {
      "column_vindexes": [
        { "column": "customer_id", "name": "hash" }
      ]
    }
  }
}
```

### Postgres Sharding: Extension vs Proxy

Postgres has two ways to shard, and they put the routing logic in different places.

**Extension (Citus).** Every node runs Postgres with the Citus extension. A coordinator holds the distribution metadata, plans each query with a distributed planner, and pushes joins and aggregates down to the workers; colocated tables join on the worker without moving rows. The cost is that every node must run the extension, so you can only use a host or managed service that ships Citus, and each Postgres major upgrade waits for a matching Citus release.

**Proxy or router (the Vitess model).** A router speaks the Postgres wire protocol, parses each statement, and sends it to unmodified Postgres shards. A query with the shard key goes to one shard; any other query fans out and the router merges the rows in its own memory.

- **PgDog** (Rust, AGPL-3.0, v0.1.67 on 3 December 2026): a connection pooler, load balancer, and sharder in one process. It shards by hash, list, or range using Postgres's own partition functions, or by schema, can run cross-shard commits as two-phase commit, and reshards online with logical replication. Its README lists AWS RDS as a supported target, which an extension cannot reach.
- **Multigres** (Go, Apache-2.0, v0.1.0 on 30 May 2026): a Vitess adaptation for Postgres, still at its first release.
- **PlanetScale Neki** (platform preview from 10 September 2026, not for production workloads): a router in front of real Postgres shards, each one primary and at least two replicas, with resharding, online schema changes, and version upgrades run as online workflows behind one connection string. It is built for Postgres by the Vitess maintainers, not a Vitess fork, and a database can run unsharded until it needs to split.

| | Extension (Citus) | Proxy (PgDog, Multigres, Neki) |
|---|---|---|
| Where routing runs | Inside Postgres, on the coordinator | In a separate router tier |
| Shard nodes | Postgres plus the extension | Stock Postgres, including managed services |
| Cross-shard joins and aggregates | Planned and pushed down by the distributed planner | Merged in the router; SQL coverage is narrower |
| Extra network hop | Coordinator to worker | Client to router |
| Upgrade coupling | Waits for a Citus release | Router and Postgres upgrade on their own schedules |

### Hotspot Problem and Solutions

A hotspot occurs when one shard receives disproportionately more reads/writes than others:

**Sequential primary key hotspot**: All inserts go to the shard containing the max key value. Fix: hash the shard key, use hash-sharded sequences, or use random UUIDs (v4). ULIDs, UUIDv7 and Snowflake IDs grow with time, so with range shards they keep the hotspot.

**Celebrity/firehose hotspot**: User ID 1 (celebrity with 100M followers) generates 1000x more write traffic than average users. A single shard hosts all of user 1's data and gets overwhelmed.

Two numbers turn "one shard feels busy" into an alert. Section 12 gives both thresholds:

```
skew factor       = max_shard_QPS / mean_shard_QPS          alert above 3.0
coefficient of    = stddev(shard_QPS) / mean_shard_QPS       alert above 0.30
  variation (CV)

effective capacity = N_shards x per_shard_limit / skew_factor
```

**Read it like this.** "A sharded cluster is only as fast as its busiest shard, so divide the capacity you paid for by the skew factor to get the capacity you actually have." The skew factor is the honest denominator: it converts a cluster spec sheet into a usable throughput number, and it is why adding shards to a skewed cluster changes nothing.

| Symbol | What it is |
|--------|------------|
| `max_shard_QPS` | Queries per second on the busiest shard — the one that will saturate first |
| `mean_shard_QPS` | Total cluster QPS divided by shard count — the throughput you thought you bought |
| Skew factor | Ratio of the two. `1.0` is perfect balance; `N_shards` means one shard does everything |
| `stddev` | Spread of per-shard QPS around the mean; squares outliers, so one hot shard dominates it |
| CV | `stddev / mean`. Unit-free, so the same 0.30 threshold works at 1K QPS and 1M QPS |
| `per_shard_limit` | What one shard node sustains before latency degrades (CPU, IOPS, or lock contention) |

**Walk one example.** Section 10's sequential-key failure — 4 shards, `AUTO_INCREMENT` shard key, 90% of the 90K TPS landing on the newest shard:

```
  shard      QPS
  -------   ------
  shard 0    3,000
  shard 1    3,000
  shard 2    3,000
  shard 3   81,000     <- holds the live ID range
  -------   ------
  total     90,000     mean = 90,000 / 4 = 22,500

  skew factor = 81,000 / 22,500 = 3.60      -> above 3.0, alert fires
  stddev      = 33,775                       -> CV = 33,775 / 22,500 = 1.50, way above 0.30

  effective capacity, per_shard_limit = 30,000 QPS:
    paid for  = 4 x 30,000            = 120,000 QPS
    actual    = 120,000 / 3.60        =  33,333 QPS   -> 28% of what was bought
    shard 3 is already at 81,000 > 30,000 and is throttling the whole cluster
```

Compare the same cluster after switching to a hashed shard key:

```
  shard QPS : 24,000  22,000  21,000  23,000     total = 90,000, mean = 22,500
  skew factor = 24,000 / 22,500 = 1.07           CV = 1,118 / 22,500 = 0.050
  effective capacity = 120,000 / 1.07 = 112,000 QPS   -> 93% of what was bought
```

Note what did *not* change between the two tables: the number of shards. Doubling from 4 to 8 shards under the sequential key would have left the hot shard exactly as hot, because the newest IDs still all live in one place. Skew is a key-choice problem, and no amount of hardware fixes it — this is the whole reason Section 13 puts "choose the shard key that matches your access pattern" first.

<!-- clip newest-ids-hit-one-shard -->

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    HS{"Celebrity<br/>hotspot"} --> F1["1. Write sharding<br/>random suffix"]
    HS --> F2["2. Dedicated shard<br/>for hot tenant"]
    HS --> F3["3. Tiered fan-out"]

    F1 --> F1a["write: pick 1 of N<br/>sub-shards"]
    F1 --> F1b["read: scatter-gather<br/>N sub-shards"]
    F2 --> F2a["directory lookup routes<br/>to dedicated shard"]
    F3 --> F3a["over 10K followers:<br/>fan-in at read"]
    F3 --> F3b["other users:<br/>fan-out at write"]

    class HS lossN
    class F1,F2,F3 mathOp
    class F1a,F1b,F2a,F3a,F3b req
```

Three independent fixes for a celebrity-tenant hotspot: shard writes across random sub-shard suffixes, pin the hot tenant to a dedicated shard through directory routing, or switch from push (fan-out at write) to pull (fan-in at read) for accounts over the 10K-follower threshold.

<!-- clip one-key-fills-one-shard -->

### PostgreSQL Declarative Partitioning

```sql
-- Hash partitioning for OLTP workload
CREATE TABLE users (
    id BIGINT NOT NULL,
    email TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
) PARTITION BY HASH (id);

CREATE TABLE users_p0 PARTITION OF users FOR VALUES WITH (modulus 4, remainder 0);
CREATE TABLE users_p1 PARTITION OF users FOR VALUES WITH (modulus 4, remainder 1);
CREATE TABLE users_p2 PARTITION OF users FOR VALUES WITH (modulus 4, remainder 2);
CREATE TABLE users_p3 PARTITION OF users FOR VALUES WITH (modulus 4, remainder 3);

-- Each partition can be on different tablespaces (different disks)
-- CREATE INDEX on the parent cascades to every partition, present and future

-- Partition pruning in action
EXPLAIN SELECT * FROM users WHERE id = 12345;
-- Output: Seq Scan on users_p0
-- Only one partition accessed. Note WHICH one: hash partitioning does NOT use
-- id % 4. PostgreSQL applies its own salted hash function to the key and takes
-- the modulus of THAT, so the partition a value lands in is not predictable by
-- inspection -- id = 12345 lands in p0, not p1. Never write application logic
-- that assumes the plain modulus; ask the server with tableoid::regclass.

-- Range partition for time-series: archive by dropping old partitions
ALTER TABLE orders DETACH PARTITION orders_2022_q1;
DROP TABLE orders_2022_q1;
-- Much faster than DELETE (no WAL per row, no VACUUM needed)
```

### Cross-Shard Queries and Distributed SQL

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SG["Scatter-gather"]
        direction LR
        Q1(["query"]) --> R1{"fan to<br/>N shards"} --> M1(("merge"))
    end

    subgraph PJ["Partition-wise join<br/>(PG 11+)"]
        direction LR
        Q2(["query"]) --> R2["join matching<br/>partitions locally"]
    end

    subgraph AJ["Application-layer join"]
        direction LR
        Q3(["query"]) --> R3["fetch shard 1<br/>by id"] --> R4["fetch shard 2<br/>by id"]
    end

    subgraph DN["Denormalization"]
        direction LR
        Q4(["query"]) --> R5["read one shard<br/>(data pre-duplicated)"]
    end

    class Q1,Q2,Q3,Q4 req
    class R1,M1,R2 mathOp
    class R3,R4,R5 base
```

The four strategies trade router cost for schema cost: scatter-gather fans out and merges at query time, partition-wise joins stay local when both tables share a partition key, application-layer joins chain two shard reads, and denormalization pays the duplication cost at write time so reads never leave one shard.

---

## 7. Real-World Examples

**Instagram**: Sharded PostgreSQL — several thousand *logical* shards (PostgreSQL schemas) mapped onto a much smaller number of physical servers, so growth is a matter of moving logical shards to new hardware rather than re-sharding. Shard key = user ID, embedded in the ID itself: their published ID scheme packs a millisecond timestamp, the logical shard ID, and a per-shard sequence into 64 bits, so any ID reveals its own shard with no lookup table. All of a user's data lands on one shard, eliminating cross-shard joins for user-centric queries.

**Shopify**: Shards MySQL by shop into pods. A pod is an isolated set of datastores (MySQL, Redis, Memcached) that holds many shops, and each shop lives in exactly one pod, so a shop's queries never cross pods and a failing pod takes down only its own shops. Shops move between pods with an online shop-mover tool. Cross-shop operations (e.g., merchant analytics) are handled in a separate reporting database fed by CDC. The Shop app, a separate Rails service, runs on Vitess.

**Uber**: Moved trip data from PostgreSQL to MySQL behind its own sharding layer, Schemaless, which grew into Docstore, Uber's distributed database on MySQL. Row key = trip UUID. Reads and writes by trip ID always go to one shard.

**Discord**: Messages are partitioned by `(channel_id, bucket)` — the bucket being a static time window — so a single busy channel's history is split across many partitions instead of growing one without bound, and messages are clustered by ID within each. Discord ran this on Cassandra, then migrated trillions of messages to ScyllaDB in 2022 on the same data model, going from 177 Cassandra nodes to 72 ScyllaDB nodes with message-read p99 dropping from 40-125ms to about 15ms. Note what did *not* change in that migration: the partition key. A working partition key survives a change of database engine, which is the strongest argument there is for spending design time on it.

---

## 8. Tradeoffs

| Concern | Single DB + partitioning | Sharded (horizontal) |
|---------|---------------------------|------------------------|
| Max write throughput | 1 primary's capability | N primaries' capability |
| Max dataset size | Single server RAM+disk | N servers combined |
| Cross-partition join | Efficient (local) | Scatter-gather (expensive) |
| ACID transactions | Full | Limited to single shard |
| Operational overhead | Low | High (N×operations) |
| Schema changes | Single ALTER TABLE | Apply to N shards |
| Monitoring | Single DB to watch | N DBs, aggregate metrics |
| Cost | Lower | Higher |

---

## 9. When to Use / When NOT to Use

**Use sharding when**: Durable write throughput exceeds what a single primary can handle (typically > 50K TPS sustained -- a planning threshold to benchmark against, since PostgreSQL publishes no such limit and the real number swings by 10x with row width, index count and fsync policy), or dataset size exceeds a single server's storage (> 10TB active), or you need geographic data distribution for latency or compliance.

**Use partitioning without sharding when**: Dataset is large but write throughput is manageable on one primary; you need fast partition-level operations (drop old time partitions, tablespace relocation); query plans benefit from partition pruning.

**Avoid premature sharding**: Most applications never need it. A single PostgreSQL server with read replicas handles millions of users. Sharding adds significant operational complexity — migrate to it only when profiling proves you have exhausted vertical scaling and read replica options.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q1{"Writes over 50K<br/>TPS sustained?"} -->|"yes"| SHARD(["Shard<br/>horizontally"])
    Q1 -->|"no"| Q2{"Active dataset<br/>over 10TB?"}
    Q2 -->|"yes"| SHARD
    Q2 -->|"no"| Q3{"Need geographic<br/>distribution?"}
    Q3 -->|"yes"| SHARD
    Q3 -->|"no"| Q4{"Need partition pruning<br/>or fast drop-old-data?"}
    Q4 -->|"yes"| PART(["Partition only<br/>(single primary)"])
    Q4 -->|"no"| SINGLE(["Single primary<br/>+ read replicas"])

    class Q1,Q2,Q3,Q4 mathOp
    class SHARD mathOp
    class PART base
    class SINGLE train
```

None of the three sharding triggers — sustained durable writes over 50K TPS, an active dataset over 10TB, or a geographic requirement — should be treated as reached before profiling proves a single primary with read replicas is exhausted; partitioning alone covers the fast-pruning and archival cases in between.

---

## 10. Common Pitfalls

**Hotspot shard from sequential IDs**: Team migrates to sharded MySQL. They keep `AUTO_INCREMENT` as the shard key. 90% of writes hit the last shard (max ID range). Scale does not improve. Fix on day one: hash-based shard key.

**Cross-shard transaction nightmare**: Application code performs a payment: deduct from user A (shard 1) and credit user B (shard 3). Both operations succeed — but a crash between them leaves the system inconsistent. No 2PC was implemented. Fix: use the outbox pattern or saga pattern; accept eventual consistency for cross-shard operations.

**Re-sharding from 4 to 8 shards at scale**: Team initially shards into 4 databases. After growth, they need 8. Moving 50% of data (each shard splits) takes weeks and requires complex dual-write logic. Fix: use the Vitess `Reshard` workflow for online re-sharding, or use consistent hashing with virtual nodes so shard count is logical and remapping is data-movement-minimal.

**Partition bloat from too many tiny partitions**: Team creates daily partitions for a table with 10M rows/day. After 3 years: 1095 partitions. A query on one day still plans fast, because pruning leaves one partition. A query without `created_at` keeps all 1,095 in its plan, and planning alone takes about 10 ms. Fix: use monthly partitions and sub-partition if needed; or use range partitions with rolling windows and detach/drop old partitions automatically.

**Stated plainly.** "Partition granularity is a straight trade: finer partitions prune more rows per query, but a query that cannot prune pays for every partition that stays in its plan." The PostgreSQL documentation says that the planner handles up to a few thousand partitions fairly well when typical queries prune all but a few, and that planning takes longer and uses more memory when more partitions remain after pruning.

```
partition count    = retention_period / partition_width
planner overhead  ~= partitions_left_after_pruning x per_partition_planning_cost
rows per partition = daily_rows x partition_width_in_days
```

| Symbol | What it is |
|--------|------------|
| `retention_period` | How far back the table keeps data before partitions are detached and dropped |
| `partition_width` | Time span each partition covers — the knob (daily, weekly, monthly) |
| `partition_count` | How many child tables exist |
| `partitions_left_after_pruning` | Child tables that stay in the plan: one for a one-day query, all of them for a query without the partition key |
| `per_partition_planning_cost` | Planner work for each partition that stays, treated as constant here |
| `daily_rows` | Ingest rate, `10M/day` here — fixed by the business, not a tuning knob |

**Walk one example.** The same 3-year, 10M-rows/day table under two widths:

```
                     daily partitions        monthly partitions
  ----------------   ---------------------   ---------------------
  partition_count    365 x 3 = 1,095         12 x 3 = 36
  rows / partition   10M                     ~304M   (10M x 365/12)
  total rows         1,095 x 10M = 10.95B    same 10.95B

  a query on one day (prunes)
  partitions left    1                       1
  plan time          short in both schemes

  a query without created_at (cannot prune)
  partitions left    1,095                   36
  plan time          ~10 ms                  ~10 x 36/1095 = 0.33 ms

  ratio: 1,095 / 36 = 30.4x more partitions in the plan, and ~30.4x the plan time
```

The 10 ms is paid *before* the first row is read, and only by queries that cannot prune. Each session also keeps the metadata of every partition that it touches in its own memory. So choose monthly partitions when some frequent queries do not carry the partition key, and daily ones only when nearly all of them do.

**Indexes that silently stop propagating to new partitions**: `CREATE INDEX ON parent (col)` on a partitioned table creates a partitioned index that cascades to every existing partition *and* to every partition attached later — that is the behaviour you want, and it is the default. Two ways teams lose it: writing `CREATE INDEX ON ONLY parent (...)`, which creates an invalid parent-only index that new partitions do not inherit until each child index is attached with `ALTER INDEX ... ATTACH PARTITION`; and creating indexes directly on each child table instead, in which case nothing propagates and the partition created next Monday by the maintenance job has no index at all. Verify with `\d+ parent` that the index is listed as partitioned, and let `pg_partman` create partitions so template indexes are applied consistently.

---

## 11. Technologies & Tools

| Tool            | Purpose                                      | Use Case
|-----------------|----------------------------------------------|---------------------------
| Vitess          | MySQL sharding middleware                    | Shopify, YouTube-scale MySQL
| Citus           | PostgreSQL sharding extension                | Multi-tenant PostgreSQL
| PgDog           | Postgres pooler, load balancer and sharding proxy (Rust, AGPL-3.0) | Sharding stock or managed Postgres
| Multigres       | Vitess adaptation for Postgres (Go, Apache-2.0, v0.1.0) | Vitess-style Postgres sharding
| PlanetScale Neki | Managed sharded Postgres behind a router (platform preview, September 2026) | Managed Postgres sharding without an extension
| pg_partman      | Automatic partition management (PG)          | Time-based partition creation/dropping
| ProxySQL        | MySQL query routing + read/write split       | MySQL connection routing
| Amazon DynamoDB | Managed sharded key-value store              | Serverless, auto-scaling
| Cassandra       | Leaderless sharded wide-column store         | Write-heavy, time-series
| MongoDB Atlas   | Managed sharded document store               | Flexible schema sharding

---

## 12. Interview Questions with Answers

**Q: How do you choose a shard key for a multi-tenant SaaS database?**
**Short:** Shard by tenant_id so nearly all queries stay single-shard, using directory sharding for skewed tenant sizes.

Use `tenant_id` as the shard key. All data belonging to a tenant is co-located on one shard, eliminating cross-shard joins for the overwhelming majority of queries (which are tenant-scoped). Write distribution depends on tenant size distribution — if a few enterprise tenants generate 80% of writes, use directory-based sharding to assign dedicated shards to large tenants and share a shard among small tenants. Avoid shard keys based on sequential IDs or timestamps — they create hotspots on the most recently written shard.

**Q: Explain consistent hashing and why virtual nodes solve the uneven distribution problem.**
**Short:** Virtual nodes give each physical node many ring positions, evening out arc sizes and data distribution.

Consistent hashing maps both keys and nodes to a circular ring using a hash function. A key is assigned to the first node clockwise on the ring. When a node joins or leaves, only the keys between it and its predecessor move. Without virtual nodes (3 physical nodes = 3 points on the ring), ring arcs are unequal in size, causing uneven data distribution. With 150 virtual nodes per physical node, each physical node has 150 random positions, making arc lengths statistically uniform. Adding a new node means giving it virtual nodes taken evenly from all existing nodes, moving ~1/N of total data with each addition.

**Q: How does Vitess enable online resharding without downtime?**
**Short:** The Vitess Reshard workflow backfills and streams the binlog to new shards via VReplication, then cuts traffic over in a brief window.

The Vitess `Reshard` workflow copies data from source shards to target shards in the background using VReplication (which reads the MySQL binlog as a change stream). During the copy: (1) Historical data is bulk-copied. (2) Incremental changes are captured via binlog and applied to target. (3) Once the target catches up (lag < 1 second), a brief "traffic cutover" switches reads and writes to the new shards. The cutover involves a short read-only window (typically < 5 seconds) to drain in-flight transactions, then atomically updating VTGate's routing table. The old shards are kept for a rollback window before being decommissioned. `MoveTables` is the sibling VReplication workflow that moves whole tables from one keyspace to another (for example, splitting a table out of an unsharded keyspace into a sharded one), rather than changing a keyspace's shard count.

**Q: What is the celebrity shard problem and how do you handle it?**
**Short:** A celebrity shard problem is handled with a dedicated shard and replicas, random-suffix write sharding, caching, or pulling celebrity posts at read time.

A celebrity user (10M followers, high activity) generates orders of magnitude more read/write traffic than average users. Since all their data is on one shard, that shard becomes a bottleneck regardless of cluster size. Solutions: (1) Dedicated shard with additional replicas for heavy reads. (2) Write sharding with random suffix keys for fan-out data (posts, activity) — writes go to N sub-shards randomly, reads scatter-gather. (3) Application-level caching (Redis) absorbs celebrity read traffic before it hits the database shard. (4) Hybrid fan-out: push posts from ordinary users to follower feeds at write time, but pull celebrity posts at read time and merge them, so one celebrity post does not cause millions of feed writes.

**Q: What is the difference between vertical and horizontal partitioning?**
**Short:** Vertical partitioning splits a table by columns; horizontal partitioning (sharding) splits it by rows.

Vertical partitioning splits a table by columns: frequently accessed columns stay in one table, rarely accessed or large columns (e.g., BLOB, large TEXT) move to a separate table joined by primary key. This reduces I/O for queries that don't need the large columns and keeps hot data dense in pages. Horizontal partitioning (sharding) splits a table by rows: all columns for a row stay together, but different rows go to different partitions/shards based on a partition key. Both can be combined: a sharded table can also vertically separate columns (e.g., user profile vs user settings vs user media).

**Q: How do you handle cross-shard joins in a sharded system?**
**Short:** Prefer co-locating related data by shard key; only fall back to application-layer joins or scatter-gather.

Options in order of preference: (1) Redesign schema to co-locate related data on the same shard (denormalization, embedding). (2) Application-layer join: fetch data from shard A, extract IDs, query shard B by those IDs (two sequential queries). (3) Scatter-gather: send the join query to all shards, aggregate results in the application or proxy layer. (4) Use a distributed SQL layer (Vitess, Citus) that handles scatter-gather automatically. (5) Maintain a read-optimized denormalized view in a separate query database (Elasticsearch, data warehouse) that is updated via CDC. The goal is to make cross-shard operations rare by aligning shard keys with the primary access pattern.

**Q: What is consistent hashing's key advantage over mod-N hashing when adding nodes?**
**Short:** Consistent hashing remaps only about 1/N of keys when a node is added, unlike mod-N's near-total remap.

With mod-N hashing (`hash(key) % N`), adding a new node changes N, causing almost all keys to remap to different nodes — effectively requiring a full data migration. With consistent hashing, adding a node to the ring moves only the keys in the arc between the new node and its predecessor (approximately 1/N of total keys). For a 10-node cluster adding the 11th node, only ~9% of keys move instead of ~91%.

**Q: How does PostgreSQL partition pruning work and what are its limitations?**
**Short:** Partition pruning skips partitions excluded by a WHERE clause on the partition key, but needs that key present.

The query planner compares the WHERE clause with each partition's bounds (constraint exclusion is the older mechanism, used only for inheritance-based partitioning). If a query's WHERE clause includes a condition on the partition key that can exclude certain partitions (e.g., `created_at >= '2024-01-01'` excludes all partitions with upper bounds before 2024), those partitions are not scanned. Limitations: (1) Partition pruning requires the partition key in the WHERE clause — queries without it access all partitions. (2) A key expressed only through a join or a subquery result cannot be pruned at plan time; PostgreSQL falls back to execution-time pruning, which does eliminate partitions for parameterized and `PARTITION BY HASH` lookups but reports the saving as "Subplans Removed" after the fact rather than producing a smaller plan. (3) Planning time and memory grow with the number of partitions that remain after pruning. A few thousand partitions work well when typical queries prune all but a few, and badly when queries do not carry the key.

**Q: How do you perform zero-downtime re-partitioning of a large table?**
**Short:** Build the new partitioned table alongside the old one, backfill and sync changes, then swap names at cutover.

Use the following approach: (1) Create the new partitioned table structure alongside the existing table. (2) Use `INSERT INTO new_table SELECT ... FROM old_table` in batches during off-peak hours (or use `pg_partman` for managed migration). (3) After historical data is loaded, set up logical replication or triggers to capture ongoing changes from old_table to new_table. (4) Once new_table is fully caught up, swap the tables using a brief lock window: rename old_table to old_table_archive, rename new_table to the production name. (5) Update application queries if needed (partition key now required for pruning). Alternative: use `ATTACH PARTITION` to attach existing table segments as partitions of a new partitioned parent. This is fast but not free — PostgreSQL scans the whole table to prove every row satisfies the partition bound, unless the table already carries a validated `CHECK` constraint matching those bounds, in which case it trusts the constraint and skips the scan. Measured on a 2M-row table: 139ms without the constraint, 5ms with it. Add the `CHECK` (as `NOT VALID`, then `VALIDATE CONSTRAINT`, so neither step needs a long exclusive lock) *before* the cutover window, not during it.

**Q: What metrics indicate a sharding hotspot?**
**Short:** A hotspot shows as one shard's CPU, QPS, or replication lag far exceeding the cluster average.

Watch per-shard metrics: (1) CPU utilization per shard node — one shard at 90% while others are at 20% indicates a hotspot. (2) QPS (queries per second) per shard — compare max to average; max:average ratio > 3x is a hotspot. (3) Replication lag on the hot shard's replica — high write throughput increases lag. (4) Lock wait time on the hot shard. (5) `pg_stat_user_tables.n_tup_ins` per partition — one partition with 10x more inserts than others. Alert on per-shard CPU variance: if standard deviation across shards exceeds 30% of mean, investigate.

**Q: How does DynamoDB handle sharding internally?**
**Short:** DynamoDB automatically splits a partition once it exceeds its size or throughput limit, migrating data transparently.

DynamoDB partitions data using a hash of the partition key. Each partition holds up to 10GB of data and handles up to 3000 Read Capacity Units and 1000 Write Capacity Units. When a partition exceeds these limits, DynamoDB automatically splits it, migrating data in the background transparently to the user. DynamoDB Adaptive Capacity (enabled by default) redistributes throughput from underutilized partitions to overloaded ones to handle moderate hotspots. For extreme hotspots (one partition key generating 100% of traffic), DynamoDB Adaptive Capacity cannot help — schema redesign (sharding key at application level with random suffix) is required.

**Q: What is the difference between application-level sharding and middleware-level sharding?**
**Short:** Application-level sharding routes in code with no proxy hop; middleware sharding centralizes routing in a proxy.

Application-level sharding: the application code contains the shard routing logic — it hashes the key, connects to the appropriate database shard directly. Advantages: no extra network hop through a proxy, full control. Disadvantages: every service that touches sharded data must implement shard routing; schema changes and re-sharding require coordinated application deployments. Middleware-level sharding (Vitess, ProxySQL, Citus): a proxy layer handles routing, appearing as a single database to the application. Advantages: application code is shard-unaware, schema changes can be managed centrally. Disadvantages: additional network hop through the proxy, proxy becomes a bottleneck and single point of failure (requires its own HA).

**Q: How do you handle global sequence generation across shards?**
**Short:** Snowflake IDs, ULIDs, or UUIDs generate globally unique keys across shards without a coordinating sequence.

Options: (1) UUID v4 (random): guaranteed globally unique, no coordination needed, but non-sortable and larger than BIGINT. (2) ULID: globally unique, time-sortable (millisecond precision + random suffix). (3) Twitter Snowflake: 64-bit ID = timestamp (41 bits) + machine ID (10 bits) + sequence (12 bits) = 4096 IDs/ms/machine, globally unique with no coordination. (4) Dedicated sequence service: a lightweight service hands out blocks of IDs (e.g., 1000 at a time) from a Redis `INCR` counter; each shard preallocates a block. Avoid: a centralized database sequence — it becomes a hotspot and single point of failure for the entire cluster.

**Q: What is Citus and how does it extend PostgreSQL for sharding?**
**Short:** Citus extends PostgreSQL with a coordinator and worker nodes that distribute and colocate sharded tables.

Citus is a PostgreSQL extension (now open source, by Microsoft) that transforms PostgreSQL into a distributed database. A Citus cluster has one coordinator node and N worker nodes. The coordinator stores table distribution metadata (shard key → worker node mapping). Tables are distributed across workers using hash or range distribution. Queries arrive at the coordinator, which creates a distributed execution plan, sends sub-queries to the relevant worker nodes, and aggregates results. Colocation groups ensure that tables sharded on the same key store matching rows on the same worker, enabling co-located joins without cross-node data transfer. Citus is particularly popular for multi-tenant SaaS workloads where `tenant_id` is the distribution column.

**Q: When would you shard Postgres with a proxy such as PgDog or Neki instead of the Citus extension?**
**Short:** Choose a proxy when shards must stay stock or managed Postgres; choose Citus when you need cross-shard joins and aggregates planned inside the database.

The difference is where routing runs. Citus runs inside Postgres: the coordinator's distributed planner pushes joins and aggregates to workers and joins colocated tables locally, so analytical cross-shard SQL works well. The price is that every node must run the extension, which rules out managed services that do not ship it and ties each Postgres major upgrade to a Citus release. A proxy (PgDog, Multigres, PlanetScale Neki) parses the wire protocol and routes to unmodified Postgres, so it works in front of RDS or any other host and upgrades on its own schedule. Its limits: a query without the shard key fans out and the router merges rows in its own memory, cross-shard SQL coverage is narrower, and atomic cross-shard writes need two-phase commit (PgDog supports it as an option). Pick a proxy for OLTP traffic where nearly every query carries the shard key; pick Citus for multi-tenant analytics that join across shards. Maturity matters too: PgDog is at v0.1.x, Multigres at v0.1.0, and Neki is in a platform preview that PlanetScale says not to use for production workloads.

**Q: How does re-sharding differ from initial sharding?**
**Short:** Consistent hashing turns re-sharding into small incremental additions instead of one costly mod-N doubling.

Initial sharding: data migration from an unsharded system to a sharded one. Typically a one-time bulk migration with a cutover window. Re-sharding: changing the number of shards in an already-sharded system (e.g., 4 → 8 shards). With mod-N hashing, doubling moves ~50% of data — and doubling is mod-N's *best* case, because every residue class splits cleanly in two; going 4 → 5 instead moves 80%. Consistent hashing does not make a doubling cheaper (four new nodes still claim half the ring), it makes doubling unnecessary: you add one node at a time and each addition moves only `1/(N+1)`, so growing 4 → 5 → 6 → 7 → 8 costs 20%, 17%, 14% and 12.5% in four independently schedulable, independently revertible steps instead of one 50% cliff. The operational challenge is doing this without downtime: dual-write to old and new location during migration, then cut over routing, then clean up old locations. The Vitess `Reshard` workflow and Citus's shard rebalancer automate this.

**Q: Explain partition-wise joins in PostgreSQL and when they help.**
**Short:** Partition-wise joins let PostgreSQL join matching partition pairs locally instead of assembling all data first.

Partition-wise joins (off by default; enable with `enable_partitionwise_join = on`) allow the query planner to join two partitioned tables by matching partition pairs locally rather than assembling all data first. If orders and order_items are both partitioned by `month` with the same partition bounds, and you join them with a filter on month, PostgreSQL can join `orders_2024_01` with `order_items_2024_01` locally (both partitions on the same server), avoiding full table scans. This is most effective when both tables are co-partitioned on the same column and the query filters on the partition key. Without it, the planner must process all partition combinations.

---

## 13. Best Practices

- **Choose the shard key that matches your primary access pattern** — changing it later requires re-sharding all data.
- **Use random UUIDs (v4) or a hashed shard key** to avoid sequential ID hotspots. ULIDs and Snowflake IDs are unique without coordination, but they grow with time, so hash them before you shard by them.
- **Over-provision logical shards relative to physical nodes** — 1024 logical shards on 4 physical nodes allows adding physical nodes without re-sharding (just rebalance logical shard assignment).
- **Co-locate related tables** by using the same shard key — tenant_id for orders, order_items, shipments all enables cross-table local joins.
- **Test re-sharding procedures** in a staging environment before you need them in production under pressure.
- **Monitor per-shard metrics independently** — aggregate cluster metrics hide hotspots; per-shard CPU, QPS, and lag must be tracked.
- **Use pg_partman** for automated time-based partition creation and maintenance in PostgreSQL to avoid manual partition management.
- **Design for scatter-gather fallback** — some queries will always scatter; design their result sets to be small and their merge to be efficient.

---

## 14. Case Study

**Scenario**: A multi-tenant B2B SaaS platform with 5000 business tenants (10 enterprise, 100 mid-market, 4890 small) uses a single unsharded PostgreSQL database. The top 10 enterprise tenants generate 70% of write traffic. The database is approaching write saturation at 40K TPS. Schema: `orders`, `order_items`, `invoices`, `payments` — all keyed by `tenant_id`.

**Sharding strategy selected**: Directory-style placement on Citus. Tables are hash-distributed on `tenant_id`, each enterprise tenant is moved to its own shard with `isolate_tenant_to_new_shard`, and `citus_move_shard_placement` puts that shard on a dedicated worker.

```
Shard assignment:
  Enterprise tenants (10): each gets a dedicated worker node (10 nodes)
  Mid-market tenants (100): 5 tenants per node (20 nodes)
  Small tenants (4890): 10 tenants per node (489 nodes, but use 30 nodes with ~163 tenants each)

Total: 60 worker nodes (overprovisioned to allow node removal of small-tenant nodes as they grow)

Citus distribution metadata (VSchema is Vitess's term; Citus keeps this in its
own catalog, populated by create_distributed_table):
  Distribution column: tenant_id (all tables)
  Colocation group: orders, order_items, invoices, payments all on same worker for same tenant_id
```

```
Nodes per tier = ceil(tenants in tier / Tenants per node)
Skew factor    = busiest node write rate / cluster mean
```

**The idea behind it.** "Give each tier of tenant however many nodes its traffic needs — not however many its headcount suggests — and let the node count fall out of the arithmetic." Directory sharding exists precisely so the mapping can be uneven on purpose; hash sharding would spread 5000 tenants evenly and then let the 10 whales melt whichever 10 shards they landed on.

| Symbol | What it is |
|--------|------------|
| Tenant tier | Enterprise / mid-market / small — the traffic class a tenant is assigned to |
| Tenants per node | Packing density for a tier. `1` for enterprise, `163` for small |
| Nodes per tier | `ceil(tenants in tier / tenants per node)` |
| Skew factor | Busiest node's write rate divided by the cluster mean, from Section 6 |
| `per_shard_limit` | What one Citus worker sustains; the real ceiling a deliberate hotspot must respect |

**Walk one example.** The tier packing, then the write load it produces at the 200K TPS target:

```
  tier          tenants   per node   nodes = tenants / per node
  -----------   -------   --------   --------------------------
  enterprise         10          1    10 /   1  =  10
  mid-market        100          5   100 /   5  =  20
  small           4,890        163  4890 / 163  =  30
  -----------   -------              -------------------------
  total           5,000               total nodes =  60

  write load at 200,000 TPS, enterprise = 70% of traffic:
    enterprise  0.70 x 200,000 = 140,000 TPS / 10 nodes = 14,000 TPS per node
    other tiers 0.30 x 200,000 =  60,000 TPS / 50 nodes =  1,200 TPS per node

    cluster mean = 200,000 / 60 = 3,333 TPS per node
    skew factor  = 14,000 / 3,333 = 4.20      -> above the 3.0 alert threshold
```

A 4.20 skew factor would be an incident on a hash-sharded cluster. Here it is the design working: the busiest node runs 14,000 TPS against a worker limit well above that, and the skew is *known*, *bounded*, and *addressable* — an enterprise tenant that outgrows its node moves to a larger one, with no rebalance of the other 59. It cannot use two nodes: all rows of one `tenant_id` are one shard. Skew only hurts when it is accidental and unmovable.

The 40K to 200K result is the same arithmetic read backwards. Unsharded, all 70% of enterprise writes queued behind one primary at 40K TPS, so each enterprise tenant got `0.70 x 40,000 / 10 = 2,800 TPS` and waited 45ms at P99 for the privilege. After the split, each has a private 14,000 TPS node and no queue — hence `45ms -> 8ms`, a `45 / 8 = 5.6x` latency win alongside the `200 / 40 = 5x` throughput win. The cross-tenant report paid the other side of the trade: `8 / 5 = 1.6x` slower, because scatter-gather now waits on the slowest of 60 workers instead of scanning one local table.

**Query behavior**:
```sql
-- Tenant-scoped query (99% of queries): single worker
SELECT * FROM orders WHERE tenant_id = 42 AND created_at > now() - interval '7 days';
-- Routed to the worker holding tenant 42's data

-- Cross-tenant admin report (rare): scatter-gather
SELECT tenant_id, SUM(amount) FROM orders GROUP BY tenant_id;
-- Coordinator distributes to all workers, aggregates results
-- Acceptable: run this on read replicas during off-peak hours
```

**Results**:
- Write throughput: 40K TPS → 200K TPS (one primary replaced by 60 independent workers)
- Enterprise tenant P99 write latency: 45ms → 8ms (less contention per shard)
- Cross-tenant reports: 5s → 8s (scatter-gather overhead, acceptable for scheduled reports)
- Operational change: each worker needs its own Patroni HA, monitoring, backup — 60 sets of them, plus the coordinator, which is where most of the added ops burden actually lands
- Decision validated: Citus coordinator handles transparent routing; application code is unchanged
