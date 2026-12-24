# NewSQL and Distributed SQL

> **Version anchor — August 2026.** The licensing and product landscape in this category
> moves faster than the algorithms do, so anchor on both.
>
> **CockroachDB** retired its Core offering with 24.3 (November 2024) and now ships under
> a single source-available **CockroachDB Software License** in three flavours:
> **Enterprise** (paid), **Enterprise Free** (no cost for organisations under $10M annual
> revenue), and a 30-day **Enterprise Trial**. Telemetry is **mandatory** on the Free and
> Trial licences — a cluster that stops reporting for 7 days is throttled to 5 concurrent
> SQL transactions — and can only be disabled on a paid Enterprise licence. CockroachDB
> Cloud plans are **Basic / Standard / Advanced**; "Serverless" and "Dedicated" are gone.
>
> **AWS ships two different answers** and they are not the same product. **Aurora
> PostgreSQL Limitless Database** (GA 31 October 2024) layers transparent sharding over
> Aurora Serverless v2 shard groups behind one endpoint — still Aurora, still one engine
> per shard. **Aurora DSQL** (GA 27 May 2025) is a ground-up serverless distributed SQL
> engine: PostgreSQL-compatible, active-active across Regions, strongly consistent reads
> and writes at every Regional endpoint, no primary.
>
> Behaviour that depends on a version is tagged inline.

## 1. Concept Overview

NewSQL and Distributed SQL systems provide horizontally scalable databases that preserve the full ACID guarantees and SQL interface of traditional relational databases. They emerged to solve the conflict between two unsatisfactory choices: PostgreSQL/MySQL (strong consistency, limited scale) and NoSQL systems (horizontal scale, weakened consistency and expressiveness). The defining characteristic is distributed ACID transactions — linearizable reads and serializable writes across multiple nodes without the developer burden of application-level sharding.

Key systems: Google Spanner (2012), CockroachDB (2015), TiDB (2015), YugabyteDB (2018), Amazon Aurora (shared storage), PlanetScale (Vitess-based MySQL, plus a managed Postgres service GA since September 2025).

---

## 2. Intuition

A traditional RDBMS is a single brilliant accountant who can't be cloned — they know every transaction perfectly but can only do so much work. NewSQL is a partnership of accountants with a synchronization protocol: they can work in parallel across the globe, yet they all agree on the exact order every transaction happened. The price is that agreeing on order takes time — that time is network latency.

Mental model: NewSQL = distributed Raft consensus + SQL planner + MVCC, stacked on top of a replicated key-value store.

---

## 3. Core Principles

**Consensus-based replication**: Every write goes through a consensus algorithm (Raft or Paxos) so no single node is a single point of failure and every replica agrees on log order.

**Distributed MVCC**: Each transaction gets a globally consistent timestamp. Reads see a snapshot at that timestamp, so readers never block writers.

**Distributed SQL execution**: The SQL layer pushes computation to data nodes (predicate pushdown, aggregation pushdown) to minimize data movement over the network.

**Automatic sharding**: Data is split into ranges or tablets; the database auto-splits hot ranges and migrates them for load balancing. Developers do not manage shards manually.

**External consistency (strict serializability)**: Even across nodes and data centers, if transaction T1 commits before T2 starts (in wall-clock time), T2 will always observe T1's writes. Spanner gives this guarantee. CockroachDB gives serializable transactions and linearizable access to a single key, but it does not promise real-time order between two transactions that share no key.

**A distributed transaction is two-phase commit whose participants are consensus groups.** Plain
2PC blocks when the coordinator dies after participants vote yes. Here the coordinator's decision
(Spanner's coordinator group, CockroachDB's transaction record) is itself a Raft or Paxos log
entry. If the node that wrote it dies, another replica of the same group still holds the
decision, so participants never wait on one machine. The cost moves from availability to
latency: each phase is a quorum write, not a local fsync.

**Commit timestamps come from one of three sources**, and the source sets both the latency floor
and the failure mode:

| Timestamp source | Used by | How order is guaranteed | What it costs |
|---|---|---|---|
| Bounded-uncertainty clock (TrueTime) | Spanner | Commit-wait until the uncertainty interval has passed | About 2ε of wait per read-write commit (ε is 1-7 ms), and GPS plus atomic clocks in every datacenter |
| Hybrid logical clock plus an uncertainty interval | CockroachDB, YugabyteDB | A read that sees a value inside the uncertainty window restarts at a higher timestamp | Read restarts under contention. CockroachDB's `--max-offset` defaults to 500 ms, and a node with more drift stops itself |
| Central timestamp oracle (TSO) | TiDB (Placement Driver), Google Percolator | One service hands out monotonic timestamps in batches | One round trip to the TSO per transaction start and commit, and the TSO leader is a hot component that must fail over fast |

**Latency is set by placement, not by hardware.** A write commits when a majority of its group's
replicas acknowledge it, so the commit floor is the round trip from the leader (leaseholder) to
the nearest majority. Three replicas inside one region commit in a few milliseconds. Three
replicas across three continents cannot commit in under one cross-ocean round trip, about 70 ms
between `us-east-1` and `eu-west-1`. Every locality feature (CockroachDB `REGIONAL BY ROW`,
Spanner leader placement, TiDB placement rules) exists to move the leader and the quorum close
to the rows' writers.

**Ranges split by size and by load.** CockroachDB splits a range at the 512 MiB
`range_max_bytes` default and also splits a range that receives a large share of QPS, then moves
the leases to spread load. A monotonically increasing primary key defeats both: every insert
lands in the last range, so one leader takes the whole write load no matter how many nodes exist
(the hotspot problem in §6).

---

## 4. Types / Architectures / Strategies

| System         | Storage Layer          | Consensus | SQL Compat      | CAP Position       |
|----------------|-------------------------|-----------|-----------------|--------------------|
| Google Spanner | Colossus (proprietary)  | Paxos     | Google SQL      | CP (TrueTime)      |
| CockroachDB    | Pebble + Raft           | Raft      | PostgreSQL      | CP                 |
| TiDB           | TiKV (RocksDB+Raft)     | Raft      | MySQL           | CP                 |
| YugabyteDB     | DocDB (RocksDB+Raft)    | Raft      | PostgreSQL+YCQL | CP                 |
| Amazon Aurora  | Shared log store        | Custom    | MySQL/Postgres  | CP (regional)      |
| PlanetScale    | Vitess + MySQL          | External  | MySQL           | Eventual (by shard)|

**Aurora vs true distributed SQL**: Aurora uses a shared log-structured storage layer with a single writer and read replicas — it scales reads but not writes across regions the way Spanner does.

### Four architecture families

Products in this space look alike from the SQL prompt. They differ in where a write is ordered.

| Family | Examples | Who orders a write | Write scaling | Cross-shard transaction | Failure unit |
|---|---|---|---|---|---|
| Shared-nothing consensus | Spanner, CockroachDB, TiDB, YugabyteDB | The leader of the range or tablet's Raft or Paxos group | Linear with ranges, as long as keys spread | Native: 2PC over consensus groups | One replica. A quorum loss makes only that range unavailable |
| Shared storage, single writer | Aurora MySQL and PostgreSQL, AlloyDB, Neon | One writer instance; storage replicates its log | None beyond the largest instance | Not needed: one writer sees everything | The writer. Failover promotes a reader in seconds to tens of seconds |
| Sharding layer over single-node engines | Vitess (MySQL), Citus (PostgreSQL), Aurora PostgreSQL Limitless | Each shard's own primary | Linear with shards | Coordinator-driven 2PC (Citus `PREPARE TRANSACTION` and `COMMIT PREPARED`), or application logic | One shard's primary, failed over by that shard's HA layer |
| Serverless active-active with optimistic concurrency | Aurora DSQL | No locks during the transaction. Conflicts are checked at commit | Scales without a shard key in the schema | Native, under snapshot isolation | Managed by the service; the application sees retries |

Two families need explanation in an interview because candidates mix them up:

- **The sharding layer is not distributed SQL.** Vitess and Citus keep a full single-node engine
  per shard, so each shard has the engine's complete feature set and single-node latency. A
  query that names the shard key runs on one shard. A transaction that spans shards needs 2PC,
  and in Citus a prepared transaction on a worker blocks if the coordinator is lost for good,
  which is why the coordinator runs with a streaming replica. Shared-nothing consensus systems
  pay a quorum write on every commit, even a single-row one, in exchange for never blocking on
  one node.
- **Optimistic concurrency moves contention to the client.** In Aurora DSQL, two transactions that
  write the same row both run to completion. At commit the first one wins, and the second fails
  with SQLSTATE `40001`, which the application must retry. `SELECT ... FOR UPDATE` does not block.
  It adds the row to the commit-time conflict check. A hot counter row that a lock-based engine
  serializes with waits becomes, under optimistic concurrency, a retry storm. Design the schema
  so that concurrent transactions write different rows.

**Choosing among the families.** If one primary can absorb the writes, the shared-storage family
gives managed failover and fast replicas with no change to the schema. If the data has a clean
shard key and most transactions stay inside one shard, the sharding layer keeps single-node
latency. If transactions routinely span arbitrary keys, or the system must survive a region loss
with RPO 0, only the shared-nothing consensus family (or DSQL for its multi-Region active-active
model) provides it natively.

---

## 5. Architecture Diagrams

**CockroachDB Architecture**

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client<br/>JDBC / psql"]) --> gateway("SQL Gateway<br/>Distributed SQL Planner")
    gateway --> txn("Transaction Layer<br/>heartbeats long txns")
    txn --> dist("Distribution Layer<br/>range cache + retries")

    subgraph raft["Raft Groups · one per range, split at 512MiB"]
        rangeA_l("Range A Leader<br/>Node1") -.->|"replicate"| rangeA_f("Range A Follower<br/>Node2")
        rangeB_l("Range B Leader<br/>Node3") -.->|"replicate"| rangeB_f("Range B Follower<br/>Node1")
    end

    dist --> rangeA_l
    dist --> rangeB_l
    rangeA_f --> pebble(["Pebble<br/>on each node"])
    rangeB_f --> pebble

    class client io
    class gateway,dist mathOp
    class txn req
    class rangeA_l,rangeB_l train
    class rangeA_f,rangeB_f frozen
    class pebble base
```

Each range (split once it passes the 512 MiB `range_max_bytes` default) is its own Raft group with an independent leader, so one node can lead Range A while following Range B (Node1 above does both); writes for a row always route to that row's range leader, never to one fixed "primary" node.

**Google Spanner TrueTime — Commit Protocol**

```mermaid
sequenceDiagram
    participant C as Client
    participant L as Spanner Leader
    participant P as Paxos Group

    C->>L: commit request
    L->>P: acquire write lock
    P-->>L: lock acquired
    L->>L: choose T = TT.now().latest
    par replicate
        L->>P: commit log entry at T
        P-->>L: quorum ack
    and commit-wait
        Note over L: wait until<br/>TT.now().earliest passes T<br/>(about 2 x epsilon)
    end
    L-->>C: success
```

Spanner never contacts another datacenter to validate this timestamp. It commit-waits out the clock uncertainty (epsilon, about 1-7 ms of GPS and atomic-clock drift) instead of a cross-region round trip, which is how it reaches external consistency without a central timestamp oracle. The wait runs at the same time as the Paxos replication, so only the longer of the two counts.

```
TrueTime interval: [earliest, latest]
  GPS satellites  → ~1ms uncertainty
  Atomic clocks   → ~7ms drift between syncs
  Combined        → ε (epsilon) ≈ 1–7ms

External consistency guarantee:
  If T1 commits at real time r1 and T2 starts at real time r2 > r1,
  then timestamp(T2) > timestamp(T1) always.
```

**In plain terms.** "Nobody knows exactly what time it is, but everybody knows how wrong
they might be — so deliberately sit still for exactly that much error before admitting
the commit happened." The commit-wait converts an unknown clock offset into a known,
bounded delay, which is the entire trick: uncertainty you can measure is uncertainty you
can wait out.

| Symbol | What it is |
|--------|------------|
| `TT.now()` | Returns an interval `[earliest, latest]`, never a single instant |
| `earliest` | Lower bound. Real time is guaranteed to be at or after this |
| `latest` | Upper bound. Real time is guaranteed to be at or before this |
| epsilon (ε) | Half the width of the interval, so `latest - earliest = 2ε`. 1-7 ms from GPS plus atomic clocks |
| T | The commit timestamp the leader picks, set to `TT.now().latest` |
| Commit-wait | Blocking until `TT.now().earliest > T`, which takes about 2ε |

**Walk one example.** Two transactions on two leaders that never talk to each other,
with ε = 3 ms, so each interval is 6 ms wide. Times are milliseconds on an imaginary perfect clock:

```
  T1 on leader A
    real time 100.0   TT.now() = [97.0, 103.0]   picks T1 = 103.0 (latest)
    commit-wait until TT.now().earliest > 103.0
    real time 106.0   TT.now() = [103.0, 109.0]  earliest = 103.0, not yet
    real time 106.1   TT.now() = [103.1, 109.1]  earliest > 103.0 -> ACK client

  T2 on leader B, starts after that ACK
    real time 110.0   TT.now() = [107.0, 113.0]  picks T2 = 113.0

  ordering check:  T2 = 113.0  >  T1 = 103.0    external consistency holds
```

Leader B never asked leader A anything. The ACK does not leave before real time
106.0, which is a wait of 2ε = 6 ms. By then real time is past 103.0 for certain, and B
always picks the late end of its interval, which is never before real time. So T2 is above
103.0. Delete the commit-wait and T1 would ACK at real time
100.0; a T2 starting at 100.5 could legally pick `TT.now().latest = 103.5` — still
greater — but a T2 on a leader with a smaller ε could pick 101.0 and then read a
snapshot that does not contain T1. The wait is what makes the bound unconditional.

Note what ε buys and costs: it is why Spanner's single-region write latency (~5ms in the
Tradeoffs table) exceeds CockroachDB's (~2-5 ms): Spanner pays about 2ε of deliberate
stalling per commit (ε averages about 4 ms), and equally why crossing regions costs Spanner no *extra*
coordination, since ε does not grow with distance.

**TiDB Architecture**

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    clients(["MySQL clients"]) --> tidb
    tidb@{ icon: "simple-icons:tidb", form: "square", label: "TiDB", pos: "b", h: 44 }
    tidb --> pd("Placement Driver<br/>metadata · scheduling · TSO")
    pd --> tikv1("TiKV<br/>RocksDB + Raft")
    pd --> tikv2("TiKV<br/>RocksDB + Raft")
    pd --> tikv3("TiKV<br/>RocksDB + Raft")
    tikv1 -.->|"Raft learner"| tiflash1("TiFlash<br/>columnar replica")
    tikv2 -.->|"Raft learner"| tiflash2("TiFlash<br/>columnar replica")

    class clients io
    class pd mathOp
    class tikv1,tikv2,tikv3 base
    class tiflash1,tiflash2 frozen
```

TiDB separates stateless compute (the TiDB SQL layer) from storage (TiKV), with PD acting as cluster scheduler and timestamp oracle; TiFlash trails TiKV's Raft log asynchronously as a learner replica, giving the optimizer a columnar copy for OLAP without a separate ETL pipeline.

**Quorum Loss and the CP Guarantee**

```mermaid
stateDiagram-v2
    [*] --> Quorum
    state "Quorum Available" as Quorum
    state "Quorum Lost" as NoQuorum

    Quorum --> Quorum: reads / writes<br/>served normally
    Quorum --> NoQuorum: partition drops<br/>2 of 3 replicas
    NoQuorum --> NoQuorum: writes blocked<br/>CP over AP
    NoQuorum --> Quorum: partition heals<br/>replica rejoins
```

A CockroachDB range or Spanner Paxos group needs a live majority to accept writes; losing 2 of 3 replicas to a partition drops it into a no-quorum state where writes block until the partition heals, rather than risk the divergence an AP system would accept — the concrete meaning of the "CP" entries in the CAP Position column above.

**What this actually says.** "A majority is the smallest group that cannot be assembled
twice at once." Quorum size is `floor(N/2) + 1`, and the reason that specific number is
correct has nothing to do with voting fairness — it is that any two majorities of the
same N must share at least one member, so a committed entry can never be forgotten by
the next quorum that forms.

| Symbol | What it is |
|--------|------------|
| N | Replicas in the Raft/Paxos group. 3 is the CockroachDB default |
| Quorum | `floor(N/2) + 1`. Replicas that must ack before an entry is committed |
| Failures tolerated | `N - quorum`. How many replicas can die with writes still accepted |
| Overlap guarantee | Any two quorums intersect in at least `2 x quorum - N` replicas, which is >= 1 |

**Walk one example.** Replica count against what it actually buys:

```
    N   quorum = floor(N/2)+1   tolerated = N - quorum   overlap = 2*quorum - N
    3           2                     1                        1
    5           3                     2                        1
    7           4                     3                        1
    9           5                     4                        1
```

Overlap stays pinned at 1 no matter how large N gets — that single shared replica is the
whole safety argument, and it is why adding replicas buys fault tolerance but never
stronger consistency. It also explains the state diagram above: at N=3 the group
tolerates exactly 1 failure, so a partition taking 2 replicas leaves 1 live node that
cannot form a quorum of 2, and CP forces it to block rather than serve.

---

## 6. How It Works — Detailed Mechanics

### TrueTime API (Spanner)

Every Spanner server has GPS receivers and atomic clocks. TrueTime provides `TT.now()` which returns an interval `[earliest, latest]` representing the true current time within bounded uncertainty (epsilon ≈ 1–7ms). Instead of using a centralized timestamp oracle (single point of failure), Spanner uses physical time directly.

**Commit-wait**: After choosing a commit timestamp T, the leader waits until `TT.now().earliest > T` before returning success. This guarantees no future transaction can receive a timestamp ≤ T. The expected wait is at least 2ε (twice the clock uncertainty), not a full round-trip time, and Spanner overlaps it with Paxos replication. Commit-wait gives external consistency; multi-group writes still run 2PC.

<!-- clip commit-waits-for-the-clock -->

### CockroachDB Raft Ranges

Data is split into ranges of up to 512 MiB (`range_max_bytes` default since v20.1). Each range is a Raft group with its own leader (on one of the 3+ replicas). The distributed SQL planner decomposes a query into sub-plans targeting the ranges that own the relevant data. Each sub-plan executes as a local read/write against Pebble, CockroachDB's LSM storage engine, which replaced RocksDB.

**Transaction heartbeating**: Long-running transactions send periodic heartbeats to their transaction record. If a conflicting transaction detects an expired heartbeat, it can abort the timed-out transaction and proceed. The coordinator heartbeats every 1 s, and a record with no heartbeat for 5 s (five intervals) counts as expired.

**Write intents**: CockroachDB writes "intents" (uncommitted values) directly to the MVCC data. Readers encountering an intent either wait, push the transaction's timestamp, or abort depending on priority.

### Distributed Transaction Latency

```mermaid
xychart-beta
    title "Write / Read Latency Across Deployment Topologies"
    x-axis ["Postgres local", "Spanner read 1-region", "CRDB write 1-region", "TiDB write 1-region", "Spanner write 1-region", "CRDB write multi-region", "Spanner write multi-region"]
    y-axis "Latency (ms)" 0 --> 200
    bar [0.5, 2, 3.5, 3.5, 5, 100, 150]
```

Local commits pay almost no coordination tax (PostgreSQL ~0.1–1ms); a single-region distributed commit adds one Raft/Paxos round trip (~2–5ms for CockroachDB, TiDB, and Spanner); crossing regions adds two orders of magnitude (CockroachDB ~50–150ms, Spanner ~100–200ms) because the quorum itself now spans a continent.

**Implication**: For a 10K TPS single-region OLTP application, CockroachDB is competitive with PostgreSQL. For a globally distributed application requiring linearizability across continents, Spanner at ~100ms per cross-region write is still the only production-proven option at Google scale.

### Hotspot Problem with Sequential Primary Keys

In a distributed database, data ranges are assigned to different nodes. If you use `SERIAL`/`AUTO_INCREMENT` as a primary key, all writes go to the node owning the highest key range — a single hotspot node handles 100% of inserts regardless of cluster size.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph seq["BIGSERIAL primary key"]
        w1(["inserts"]) --> hot("Node holding<br/>max-key range")
    end

    subgraph spread["UUID / hash-sharded key"]
        w2(["inserts"]) --> b1("Node 1<br/>bucket")
        w2 --> b2("Node 2<br/>bucket")
        w2 --> b3("Node N<br/>bucket")
    end

    class w1,w2 io
    class hot lossN
    class b1,b2,b3 train
```

A `BIGSERIAL` key always routes the next insert to the range holding the current max key — one hot node regardless of cluster size — while a random UUID or CockroachDB's `USING HASH WITH (bucket_count = 8)` spreads inserts evenly across N buckets on N different nodes. A time-ordered ULID or UUIDv7 does not: its timestamp prefix sends new keys to the last range.

<!-- clip newest-ids-hit-one-shard -->

```sql
-- PROBLEMATIC: All inserts hit the same node (max key range leader)
CREATE TABLE orders (
    id BIGSERIAL PRIMARY KEY,    -- sequential: hotspot!
    user_id BIGINT,
    amount DECIMAL
);

-- FIXED: Random UUID distributes writes uniformly
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT,
    amount DECIMAL
);

-- NOT A FIX: ULID or UUIDv7, 48-bit millisecond timestamp first, then 80 random bits
-- Example: 01ARZ3NDEKTSV4RRFFQ69G5FAV
-- New keys still sort to the end of the keyspace, so inserts still hit the last range.
-- Use them when time order matters, and spread writes with a hash-sharded index.

-- CockroachDB specific: hash-sharded indexes
CREATE TABLE orders (
    id BIGINT PRIMARY KEY USING HASH WITH (bucket_count = 8),
    user_id BIGINT,
    amount DECIMAL
);
-- CockroachDB splits SERIAL into 8 buckets, each on a different node
```

### TiDB HTAP: Separating OLTP and OLAP

TiKV (row store, Raft-replicated) handles OLTP writes. TiFlash (columnar store, Raft learner) receives the same data asynchronously, replicated directly from TiKV Raft log. TiDB's optimizer detects whether a query is OLTP (index lookup, small result set) or OLAP (full scan, aggregation) and routes to TiKV or TiFlash respectively.

```sql
-- OLTP query: optimizer routes to TiKV row store
SELECT * FROM orders WHERE id = 12345;

-- OLAP query: optimizer routes to TiFlash columnar store
SELECT DATE(created_at), SUM(amount)
FROM orders
WHERE created_at >= '2025-01-01'
GROUP BY 1;

-- Force TiFlash (override optimizer)
SELECT /*+ READ_FROM_STORAGE(tiflash[orders]) */ ...
```

---

## 7. Real-World Examples

**Google (Spanner)**: F1, the AdWords database, replaced a manually sharded MySQL deployment with a single globally replicated database built on Spanner (F1 paper, VLDB 2013). Schema changes are online and propagate across datacenters within minutes while maintaining consistency.

**Cockroach Labs**: Multi-region e-commerce with `REGIONAL BY ROW` table locality — each row is pinned to the region closest to the user. Reads from US users hit US nodes, EU users hit EU nodes, while global ACID is maintained.

**PingCAP (TiDB)**: Used by JD.com. TiFlash enables real-time analytics on the same data without ETL to a separate warehouse.

**Shopify (Vitess/PlanetScale)**: Not true distributed SQL, but horizontal MySQL sharding — each shard is strongly consistent but cross-shard transactions require application logic. Illustrates the alternative approach.

---

## 8. Tradeoffs

| Aspect                 | PostgreSQL + replicas | CockroachDB/TiDB      | Google Spanner        |
|------------------------|------------------------|-----------------------|-----------------------|
| Write throughput       | Vertical limit          | Horizontal            | Horizontal            |
| Cross-region writes    | Not supported           | High latency (~100ms) | High latency (~100ms) |
| Single-region latency  | ~0.1-1ms                | ~2-5ms                | ~5ms (commit-wait)    |
| ACID guarantees        | Node-local              | Distributed           | Distributed           |
| SQL compatibility      | Full PostgreSQL         | 95% PostgreSQL/MySQL  | Subset SQL            |
| Operational complexity | Low                     | Medium                | Low (managed only)    |
| Cost (self-hosted)     | Low                     | Medium                | N/A (cloud only)      |
| Maturity               | Decades                 | ~10 years             | ~12 years (internal)  |

---

## 9. When to Use / When NOT to Use

**Use NewSQL when**:
- Data outgrows a single PostgreSQL instance (>10TB active, or sustained durable writes past the ~50K/sec planning threshold you have benchmarked)
- Application requires global distribution with strong consistency (global user data, financial transactions)
- You want automatic sharding without application-level shard management
- HTAP workload — simultaneous OLTP and real-time analytics on same dataset (TiDB)
- Compliance requires data residency: specific rows in specific regions (CockroachDB REGIONAL BY ROW)

**Do NOT use NewSQL when**:
- Single-region application — PostgreSQL with read replicas is simpler, faster (~5x), and cheaper
- You need full PostgreSQL extension ecosystem (PostGIS, pgvector, TimescaleDB) — limited in distributed SQL
- Write latency below 2ms is required — the distributed coordination floor makes this impossible
- Budget is constrained — distributed SQL licensing/cloud costs are significantly higher
- Team lacks distributed systems expertise for operations and debugging
- Application is read-heavy — PostgreSQL + caching + read replicas handles most read-heavy workloads

---

## 10. Common Pitfalls

**Sequential primary keys causing hotspots**: Every team migrating from MySQL to CockroachDB hits this. Inserts slow to a single-node rate because all writes target the max-key range. Fix: random UUIDs or hash-sharded indexes on day one. A ULID or UUIDv7 key keeps the hotspot, because its timestamp prefix is still monotonic.

**Underestimating cross-region latency**: A team running Spanner multi-region expects it to feel like a local database. Cross-region commits are 100–200ms. A checkout flow with 5 serialized distributed writes becomes a 500ms–1s operation. Fix: batch writes, reduce cross-region transaction frequency with locality tables.

```
Total = W x L                  <- serialized writes, each one waits for the last to finish
Total = L                      <- same W writes batched into one transaction
throughput ceiling = 1000 / L  <- max sequential commits/second on one logical chain
```

**Read it like this.** "Serialized round trips multiply; parallel ones do not." Request
latency is `writes x per-commit latency` only when each write must finish before the next
begins — which is exactly what an ORM doing five sequential `save()` calls produces, and
exactly what nobody notices in a single-region test where the multiplier is 3ms.

| Symbol | What it is |
|--------|------------|
| W | Serialized distributed writes in one user-facing request |
| L | Per-commit latency. ~3ms same-region, 100–200ms cross-region |
| Total | `W x L` for serialized writes; `L` if the writes are batched into one transaction |
| Throughput ceiling | `1000 / L` sequential commits per second on a single logical chain |

**Walk one example.** The same 5-write checkout flow in three deployments:

```
                              W    L (ms)    total = W x L      user experience
  single-region CRDB          5      3          15 ms           imperceptible
  cross-region, low end       5    100         500 ms           sluggish
  cross-region, high end      5    200        1000 ms           feels broken

  same 5 writes batched into ONE cross-region transaction:
                              1    200         200 ms           5x better
```

The single-region number is 15ms and the cross-region number is 1000ms — a 67x
difference produced by zero code changes, which is why this surfaces only after the
multi-region rollout. Batching the five writes into one transaction removes the
multiplier entirely: `W` drops to 1 and the flow pays one round trip instead of five.
The related throughput ceiling matters just as much — at L = 200ms a single serialized
chain can complete only `1000 / 200 = 5` commits per second no matter how many nodes the
cluster has.

**2PC overhead misconception**: TrueTime does not remove two-phase commit. Spanner runs 2PC across Paxos groups for any read-write transaction that touches more than one group, and commit-wait on TrueTime adds external consistency on top. CockroachDB's transaction coordinator has the same cost profile: overhead grows with the number of ranges a transaction spans. Minimize range fan-out per transaction.

**Raft leadership contention**: In CockroachDB, a table's Raft leaders should be co-located with the gateway node handling most writes. If leaders are scattered across regions, every write incurs cross-region Raft replication. Use `ALTER TABLE ... CONFIGURE ZONE USING lease_preferences` to pin leaders.

**Schema changes in Spanner are slow**: Adding a column to a 10B-row Spanner table can take hours because Spanner needs to backfill across all splits and validate schema compatibility. Plan migrations with lead time.

**Not testing at distributed failure scenarios**: Networks partition. A test against a single-node CockroachDB cluster passes; a 3-region deployment with a region partition surfaces transaction aborts that need retry logic. Build retry loops from day one.

---

## 11. Technologies & Tools

| System         | Language | License      | Managed Option          | Key Differentiator           |
|----------------|----------|--------------|-------------------------|------------------------------|
| Google Spanner | Proprietary | Proprietary | Cloud Spanner (GCP)     | TrueTime external consistency |
| CockroachDB    | Go       | CockroachDB Software License (source-available) | CockroachDB Cloud — Basic / Standard / Advanced | PostgreSQL wire protocol      |
| TiDB           | Go/Rust  | Apache 2.0   | TiDB Cloud              | HTAP (TiKV + TiFlash)        |
| YugabyteDB     | C++      | Apache 2.0   | YugabyteDB Aeon         | PostgreSQL + Cassandra APIs   |
| Amazon Aurora  | C++      | Proprietary  | AWS Aurora              | Shared log, fast failover     |
| PlanetScale    | Go       | Proprietary  | PlanetScale Cloud       | Vitess-based MySQL and managed Postgres, branch model |
| Vitess         | Go       | Apache 2.0   | Self-hosted             | MySQL sharding middleware      |

---

## 12. Interview Questions with Answers

**Q: How does Google Spanner achieve external consistency, and where does two-phase commit fit in?**
**Short:** Spanner runs 2PC across Paxos groups for multi-group writes; TrueTime commit-wait then delays the commit until its timestamp has passed on every clock.

A read-write transaction that touches one Paxos group commits through that group's leader; one that touches several runs two-phase commit, with one group leader acting as coordinator and the others as participants, each participant's prepare record replicated through its own Paxos group. External consistency comes from TrueTime commit-wait layered on top: after choosing a commit timestamp T using `TT.now().latest`, the leader waits until `TT.now().earliest > T` (the commit-wait period, about 2ε, where ε is 1 to 7 ms). This wait ensures no future transaction can receive a timestamp ≤ T, guaranteeing that any transaction starting after this commit will observe it. The key insight is that the wait is bounded by clock uncertainty (epsilon), not by network round trips to remote sites, so commit-wait adds no coordination messages beyond what 2PC and Paxos already send.

**Q: What is the TrueTime API and why is it necessary for Spanner?**
**Short:** TrueTime returns a bounded time interval instead of a single timestamp, letting Spanner assign globally ordered commit timestamps without a central oracle.

TrueTime is Google's globally synchronized clock API that returns a time interval `[earliest, latest]` with bounded uncertainty (epsilon ≈ 1–7ms, maintained by GPS receivers and atomic clocks in each datacenter). It is necessary because distributed databases need globally ordered timestamps without a centralized timestamp oracle (which would be a single point of failure and latency bottleneck). TrueTime lets each Spanner leader independently choose a commit timestamp that is guaranteed to be strictly greater than any timestamp assigned before it, enabling external consistency without coordination.

**Q: What is the hotspot problem with auto-increment keys in CockroachDB and how do you fix it?**
**Short:** Auto-increment keys funnel all inserts to the range holding the highest values, so CockroachDB fixes this with random UUIDs or hash-sharded indexes.

Auto-increment keys are monotonically increasing, so all new rows are written to the range with the highest key values. That range's Raft leader handles 100% of inserts regardless of cluster size — the other nodes sit idle for writes. Fix by using random UUIDs (`gen_random_uuid()`) or CockroachDB's hash-sharded indexes, which split a sequential key space across N buckets automatically. ULIDs and UUIDv7 do not fix it: their leading timestamp keeps new keys in the last range.

**Q: Does a ULID or UUIDv7 primary key fix the write hotspot in a range-partitioned distributed SQL database?**
**Short:** No: both start with a millisecond timestamp, so new keys still sort to the end of the keyspace and every insert lands in the last range.

A ULID is a 48-bit millisecond timestamp followed by 80 random bits, and UUIDv7 (RFC 9562) has the same shape. The random tail only orders keys inside one millisecond; across milliseconds the keys grow with time, so a range-partitioned store such as CockroachDB, TiDB or Spanner sends every new row to the range that holds the newest keys. That range splits under load, but each new split becomes the tail again, so one leaseholder still takes the whole insert stream. Random UUIDv4 keys spread inserts across all ranges and give up time locality; a hash-sharded index (`USING HASH` in CockroachDB, `AUTO_RANDOM` or `SHARD_ROW_ID_BITS` in TiDB) keeps a sequential column but puts a bucket in front of it. Keep ULID or UUIDv7 for a single-node B-tree engine, where appending at the right edge is the goal, and hash-shard them in a distributed one.

**Q: Explain how CockroachDB's distributed SQL execution works.**
**Short:** CockroachDB's gateway node pushes predicates down to local ranges and either shuffles or co-locates joins before assembling the final result.

The SQL gateway node decomposes a query into a physical plan targeting specific key ranges. For a join between two tables, the planner estimates whether to shuffle one table to the other (similar to a distributed hash join) or to co-locate the computation where both tables share a Raft leader. Predicates are pushed down so each node filters data locally from its Pebble store before sending results to the coordinator. The gateway assembles partial results into the final output.

**Q: When would you choose CockroachDB over PostgreSQL with read replicas?**
**Short:** CockroachDB is worth choosing once write scale needs multiple nodes or multi-region active-active writes, while single-region reads favor PostgreSQL replicas.

Choose CockroachDB when you need write scalability beyond a single node (typically above ~50K sustained durable writes/sec -- a planning threshold to benchmark against, not a PostgreSQL limit -- or 10TB+ active data), when you need multi-region active-active writes with strong consistency, or when you want automatic re-sharding without downtime. PostgreSQL with read replicas is preferable for single-region deployments (5x lower latency, full extension ecosystem, lower cost, simpler operations) and for read-heavy workloads where replicas absorb load.

**Q: How does TiDB achieve HTAP — serving both OLTP and analytical queries on the same data?**
**Short:** TiDB serves OLTP from row-oriented TiKV and near-real-time analytics from a Raft-replicated columnar TiFlash copy of the same data.

TiDB stores data in TiKV (row-oriented, RocksDB-backed, Raft-replicated) for OLTP, and asynchronously replicates it to TiFlash (columnar store) via Raft learner replication. The TiFlash replica receives the same Raft log entries as regular TiKV replicas but stores them in columnar format. TiDB's cost-based optimizer detects query type and routes to TiKV (index scans, small point reads) or TiFlash (full scans, aggregations). The replication lag is typically under 100ms, so analytics run on near-real-time data without ETL.

**Q: What is the CAP position of Spanner and CockroachDB, and what does that mean in practice?**
**Short:** Spanner and CockroachDB are both CP systems, so a network partition halts writes to the affected region or range rather than risking divergence.

Both are CP systems: they choose consistency over availability during a network partition. In practice, this means: if a region is partitioned, writes to that region's data halt rather than proceeding with potentially conflicting writes that would create divergence. A Spanner base regional configuration has three read-write replicas in three zones, so one zone outage leaves two of three, still a majority, and writes go on. Writes stop only when a second replica is unreachable too. For CockroachDB, a range's Raft group needs a quorum (2 of 3 replicas); if 2 replicas are unreachable, that range's writes block. Applications using these systems need retry logic and circuit breakers for partition scenarios.

**Q: How does Spanner handle schema changes across a globally distributed table?**
**Short:** Spanner rolls out schema changes gradually across all splits with old and new versions coexisting, which can take hours on billion-row tables.

Spanner supports online schema changes that apply gradually across all replicas. When you add a column, Spanner marks it as a new schema version and begins backfilling the column's default value across all splits. Old and new schema versions coexist during the migration. Reads and writes continue against the old schema, with the database transparently translating between versions. The migration completes when all splits finish backfilling. This can take hours for billion-row tables and cannot be significantly accelerated.

**Q: What is Raft and how does it differ from Paxos in distributed SQL systems?**
**Short:** Raft splits leader election, log replication, and safety into separate, easier-to-implement modules than Paxos while giving the same quorum-based guarantees.

Raft is a consensus algorithm designed to be more understandable than Paxos while providing the same safety guarantees. Raft separates leader election, log replication, and safety into distinct modules. A Raft group has one leader that receives all writes and replicates to followers; a quorum (majority) must acknowledge each log entry before it is committed. Paxos allows more flexible quorum structures but is harder to implement correctly. CockroachDB and TiDB use Raft; Spanner uses Paxos. Both achieve the same correctness guarantees: a committed entry is never lost as long as a quorum of replicas survives.

**Q: What are write intents in CockroachDB and how do they affect read performance?**
**Short:** A write intent is an uncommitted MVCC value from an in-progress transaction that readers must resolve, and contention creates intent storms that slow reads.

Write intents are uncommitted values written directly to the MVCC keyspace by in-progress transactions. They are records of "I plan to set this key to this value but haven't committed yet." When a reader encounters an intent, it must resolve the intent's status: if the transaction has committed, the intent is cleaned up and the value is returned; if aborted, the intent is removed and the previous MVCC version is returned; if still pending, the reader must wait or push the transaction to a higher timestamp (priority-based). High contention scenarios with many simultaneous writers create intent storms that slow reads. Mitigate by keeping transactions short.

**Q: Explain YugabyteDB's dual API approach.**
**Short:** YugabyteDB exposes both a PostgreSQL-compatible YSQL and a Cassandra-compatible YCQL API over the same Raft-replicated DocDB storage engine.

YugabyteDB exposes two SQL APIs over the same DocDB storage engine: YSQL (PostgreSQL-compatible, port 5433) and YCQL (Cassandra Query Language-compatible, port 9042). DocDB uses RocksDB as the storage layer, with Raft for replication. YSQL targets OLTP use cases requiring joins and transactions; YCQL targets time-series and wide-column access patterns. This lets teams consolidate PostgreSQL and Cassandra workloads on one system. The tradeoff is that neither API is 100% feature-complete with its reference implementation.

**Q: How does Aurora's shared log differ from true distributed SQL?**
**Short:** Aurora's shared log gives one writer plus up to 15 fast-failover readers; horizontal write scale requires Aurora Limitless or Aurora DSQL instead.

Aurora uses a single-writer, shared-log architecture. All writes go through one primary instance (no write scale-out). The primary writes to a distributed log store (6 copies across 3 AZs), and up to 15 read replicas can replay this log for reads. Failover is fast (<30s) because replicas share the log — there is no full replica sync needed. This is not true distributed SQL because writes do not scale horizontally. AWS covers that gap with two separate products: **Aurora PostgreSQL Limitless Database** (GA 31 October 2024) layers transparent sharding over Aurora Serverless v2 shard groups behind a single endpoint, so writes distribute while the engine stays Aurora; and **Aurora DSQL** (GA 27 May 2025) is a ground-up serverless distributed SQL engine — PostgreSQL-compatible, active-active across Regions, with strongly consistent reads and writes at every Regional endpoint and no primary at all. Limitless is the "keep Aurora, add shards" answer; DSQL is the "Spanner-shaped, optimistic concurrency, no single writer" answer.

**Q: What retry strategy should applications use with distributed SQL systems?**
**Short:** Distributed SQL retries must use exponential backoff with jitter and always restart the whole transaction, not just the failing statement.

Applications must implement exponential backoff with jitter for transaction retries. CockroachDB returns error code `40001` (serialization failure) when a transaction is aborted due to conflict or clock skew; the application must retry the entire transaction from the beginning. Spanner clients (via the client library) handle retries transparently for many cases. TiDB similarly returns retryable errors. Pattern: catch retryable error → wait `min(base * 2^attempt + random_jitter, max_wait)` → retry full transaction. Never retry individual statements; always retry the full transaction unit.

**Q: How does CockroachDB's REGIONAL BY ROW feature work?**
**Short:** REGIONAL BY ROW pins each row's Raft leader to its owning region, turning writes and same-region reads into a single regional round trip.

`REGIONAL BY ROW` is a table locality mode where each row has a `crdb_region` column that determines which region owns (has the Raft leader for) that row. Writes to a row are committed by the Raft group local to that row's region, reducing cross-region latency to a single regional RTT. Reads from the same region are fast (local); reads that cross regions incur cross-region latency. Combined with a `home_region` concept per user, applications can pin each user's data to their nearest datacenter for single-digit millisecond read/write latency globally.

**Q: What is PlanetScale's vitess-based approach and how does it differ from Spanner?**
**Short:** PlanetScale shards MySQL via Vitess without native cross-shard ACID, while Spanner supports cross-shard ACID transactions with external consistency.

PlanetScale uses Vitess, which is a sharding middleware for MySQL. Each shard is a strongly consistent MySQL instance, with failover handled by VTOrc. Cross-shard transactions are NOT ACID in the traditional sense: PlanetScale discourages cross-shard foreign keys and joins, pushing developers to design schemas that avoid cross-shard operations. Spanner, by contrast, supports cross-shard ACID transactions natively with external consistency. PlanetScale's tradeoff: better MySQL compatibility and lower cost; Spanner's: true distributed ACID at the cost of flexibility. This describes PlanetScale's MySQL product; PlanetScale for Postgres (GA 22 September 2025) runs on PlanetScale's own proprietary operator, not Vitess.

---

## 13. Best Practices

- **Use random UUIDs or a hash-sharded index for primary keys** from day one to prevent write hotspots on sequential key ranges; time-ordered ULIDs and UUIDv7 keep the hotspot.
- **Design for locality**: with CockroachDB REGIONAL BY ROW or Spanner's interleaved tables, co-locate related rows in the same region and range.
- **Keep transactions short**: distributed MVCC contention grows with transaction duration. Aim for < 1 second; anything > 10 seconds is a design problem.
- **Test with 3+ nodes from the start**: single-node distributed SQL behaves differently from production multi-node clusters. Failure scenarios (Raft leader unavailability, node crashes) must be tested.
- **Instrument retries**: log every transaction retry with the error code, attempt number, and latency. A spike in retries signals a hot key or a schema design issue.
- **Benchmark with production-realistic concurrency**: distributed SQL overhead is concurrency-dependent. A benchmark at 1 connection proves nothing; test at peak concurrency.
- **Evaluate the extension ecosystem**: if you need PostGIS, pgvector, or TimescaleDB, verify they are available in the distributed SQL system before committing.
- **Understand your TCO**: managed Spanner regional on-demand is ~$0.90/node-hour plus storage (list price, September 2026; 1 node = 1000 processing units, so ~$657/node/month at 730 hours), falling to ~$0.72 on a 1-year and ~$0.54 on a 3-year committed-use discount; multi-region is ~$3.00/node-hour. Prices move, so re-check `cloud.google.com/spanner/pricing` — the *shape* of the comparison is what to remember. Self-hosted CockroachDB or TiDB requires significant ops investment. Compare against PostgreSQL + read replicas + PgBouncer before deciding.

---

## 14. Case Study

**Scenario**: A global fintech startup processes cross-currency payments for users in North America, Europe, and Asia. The current PostgreSQL single-master setup (us-east-1) shows 150ms average write latency for EU users, 250ms for APAC users, and begins to saturate at 30K TPS during peak hours. The engineering team must evaluate whether to move to CockroachDB with REGIONAL BY ROW.

**Architecture Before**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    regions(["All regions<br/>NA · EU · AP"]) -->|"sync writes"| primary
    primary@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>us-east-1", pos: "b", h: 44 }
    primary -.->|"async reads"| replicas("us-east-1<br/>read replicas")

    class regions io
    class replicas frozen
```

Every region's writes cross the network to this one primary, adding the 150ms (EU) to 250ms (APAC) round-trip latency described above and capping throughput at the primary's ~30K TPS ceiling.

**Architecture After (CockroachDB REGIONAL BY ROW)**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    na(["NA users"]) --> crdbNA("us-east-1 CRDB<br/>Raft leader · NA rows")
    eu(["EU users"]) --> crdbEU("eu-west-1 CRDB<br/>Raft leader · EU rows")
    ap(["AP users"]) --> crdbAP("ap-east-1 CRDB<br/>Raft leader · AP rows")

    class na,eu,ap io
    class crdbNA,crdbEU,crdbAP train
```

Each region runs its own 3-node Raft group (9 nodes total, tolerating one node failure per region) with the region's rows led locally, turning the 150–250ms cross-region round trip into a single regional Raft commit.

**Schema Design**:
```sql
-- Global payments table with row-level locality
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    crdb_region crdb_internal_region NOT NULL
        DEFAULT default_to_database_primary_region(gateway_region())::crdb_internal_region,
    payer_id UUID NOT NULL,
    payee_id UUID NOT NULL,
    amount DECIMAL(19,4) NOT NULL,
    currency CHAR(3) NOT NULL,
    status VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
) LOCALITY REGIONAL BY ROW;

-- Index on payer for regional lookup. Indexes on a REGIONAL BY ROW table are
-- partitioned by crdb_region automatically; CREATE INDEX takes no LOCALITY clause.
CREATE INDEX ON payments (payer_id, created_at DESC);
```

**Key Design Decisions**:
- Domestic payments (payer and payee in same region) commit in ~3ms (single regional Raft round-trip)
- Cross-region payments (EU payer → NA payee) still require multi-region coordination (~100ms); these are batched into async settlement rather than synchronous commitment
- Idempotency keys stored in the payments table prevent duplicate payments on retry
- Circuit breaker wraps the payment API; if a region's CRDB nodes are unreachable (losing quorum), the circuit opens and queues payments locally with eventual settlement

**Results**:
- EU latency: 150ms → 3ms (Raft local to region)
- APAC latency: 250ms → 3ms (Raft local to region)
- NA latency: a few ms before and after, because the old primary was already in us-east-1
- Write throughput: 30K TPS → 90K TPS (3x, 3 independent regional write paths)
- Operational cost: +40% higher than PostgreSQL (more nodes, CockroachDB licensing)
- Trade-off accepted: cross-region payments (5% of volume) are async, which simplified settlement reconciliation

**Put simply.** "Throughput tripled because there are now three independent write paths
instead of one, and EU latency fell 50x because the round trip stopped crossing an ocean."
Both results come from the same structural change — moving the Raft leader to where the
user is — and neither required a faster machine.

| Symbol | What it is |
|--------|------------|
| R | Regions with a local Raft leader. 3 here (NA, EU, AP) |
| Per-region TPS | Write throughput one region's 3-node Raft group sustains |
| Aggregate TPS | `R x per-region TPS`, valid only because regions share no write path |
| Blended latency | `(1 - f) x local + f x cross-region`, where f is the cross-region fraction |
| f | Fraction of payments spanning two regions. 0.05 here |

**Walk one example.** Both headline numbers, derived:

```
  throughput
    before: one us-east-1 primary                       =  30,000 TPS
    after:  3 regions x 30,000 TPS each                 =  90,000 TPS   -> 3x

  latency, EU user
    before: EU client -> us-east-1 primary              =     150 ms
    after:  EU client -> eu-west-1 Raft quorum          =       3 ms
    improvement = 150 / 3                               =      50x

  what the 5% cross-region tail would have cost if left synchronous
    blended = 0.95 x 3 ms  +  0.05 x 100 ms
            = 2.85 ms      +  5.00 ms                   =    7.85 ms
    still 150 / 7.85                                    =    19x better
```

That last block is the design decision made explicit: even if the 5% cross-region
payments had stayed synchronous, the blended latency would be 7.85ms — a 19x win, not
the headline 50x. Five percent of the volume was eating 5.00ms of the 7.85ms average,
which is 64% of the blended latency from 5% of the traffic. Pushing those into async
settlement is what recovers the remaining gap, and it is the general shape of every
locality decision: a small non-local tail dominates the mean long before it dominates
the volume.
