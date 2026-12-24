# In-Memory Databases

## 1. Concept Overview

In-memory databases (IMDBs) keep their primary data structure in RAM rather than on disk. Disk access is eliminated from the critical read/write path, reducing latency from milliseconds to microseconds. Persistence varies: pure in-memory (data lost on restart), snapshot-based, WAL-backed, or NVMe-backed with byte-addressable persistence. Use cases span caching layers, session stores, real-time leaderboards, rate limiters, counters, pub/sub, and ML feature stores.

Key distinction: "in-memory database" (primary store is RAM) vs "cache" (secondary store backed by a durable source of truth). Redis straddles both: it can operate as a pure cache (no persistence) or as a durable primary store (AOF + RDB).

---

## 2. Intuition

A disk-backed database is a library with books stored in a warehouse — every read requires a trip to the warehouse (disk seek + read). An in-memory database is the same library where every book is already on the desk in front of you. You still need a table of contents (index), but retrieval is measured in microseconds instead of milliseconds. The catch: if the building burns down (server crash), everything on the desk is gone unless you photocopied it (persistence).

---

## 3. Core Principles

**No disk I/O on critical path**: Data structures live in RAM. Reads bypass page cache, buffer pool, and disk I/O entirely. This eliminates the ~5ms disk seek and ~0.1ms SSD random read latency.

**Specialized data structures**: IMDBs often optimize their in-memory data structures differently from disk-optimized B+trees. Redis uses a B+ tree in memory for large sorted sets (a skip list up to 8.10), hash tables for hashes, and listpacks for small collections. Volt Active Data uses hash-partitioned in-memory tables.

**Durability spectrum**: Configurable tradeoff between durability and performance. RDB snapshots, AOF logs, synchronous replication, NVMe persistence, and hybrid approaches each provide different RPO/RTO characteristics.

```mermaid
quadrantChart
    title Persistence Strategy — Performance vs Durability
    x-axis Low Performance --> High Performance
    y-axis Low Durability --> High Durability
    quadrant-1 Durable and fast
    quadrant-2 Durable but slow
    quadrant-3 Slow and risky
    quadrant-4 Fast but risky
    "No persistence": [0.92, 0.03]
    "RDB snapshot": [0.82, 0.32]
    "AOF everysec": [0.58, 0.68]
    "AOF always": [0.28, 0.93]
    "Sync replication": [0.45, 0.88]
```

Each point trades write-path latency for how much committed data can survive a crash: RDB risks losing the minutes since the last snapshot, AOF `everysec` risks one second, and AOF `always` or synchronous (K-safety) replication trade throughput for near-zero loss — see the RDB/AOF and K-safety discussion later in this module for the numbers behind each position.

**Concurrency without lock overhead**: Many IMDBs (Redis, Volt Active Data single-threaded core) serialize access to eliminate lock contention. Redis's single-threaded command processing avoids mutex overhead entirely for most operations.

---

## 4. Types / Architectures / Strategies

| Category | Systems | Use Case |
|----------|---------|----------|
| Key-Value Cache | Redis, Memcached | Session, cache, leaderboard |
| In-Memory RDBMS | Volt Active Data, H-Store, SAP HANA | OLTP with ACID at microsecond speed |
| Distributed Cache | Apache Ignite, Hazelcast | Distributed cache + compute grid |
| In-Memory Analytics | Apache Arrow, DuckDB | Vectorized analytical queries in RAM |
| Persistent Memory | pmem-based stores | NVMe DIMM, byte-addressable |

The persistent-memory row is history: Intel announced the wind-down of its Optane business in
2022, and Optane DIMMs were the only volume product in that category. New designs do not plan on
byte-addressable persistent DIMMs.

### Families by threading model and durability

The useful split is not "cache versus database". It is how a family runs commands on cores and
what it writes before it acknowledges a write.

| Family | Systems | Execution model | Acknowledged write survives | Typical latency |
|---|---|---|---|---|
| Data-structure server | Redis, Valkey | One thread executes commands; `io-threads` offload socket reads and writes | Process crash: up to 1 s with AOF `everysec`. Failover to an async replica can lose more | Sub-millisecond reads and writes |
| Multi-threaded RESP server | Dragonfly, Microsoft Garnet | Many threads; Dragonfly shards the keyspace per thread (shared-nothing) | Snapshot-based; check each product's AOF support before treating it as durable | Sub-millisecond, higher throughput per node |
| Pure cache | Memcached | Multi-threaded, slab allocator, LRU per slab class | Nothing: a restart empties it | Sub-millisecond |
| Durable managed key-value | Amazon MemoryDB | Valkey or Redis OSS API over a Multi-AZ transaction log | Node and AZ loss: a write is acknowledged only after the log commits it | Microsecond reads, single-digit-millisecond writes |
| In-memory OLTP RDBMS | Volt Active Data, SQL Server In-Memory OLTP, SAP HANA | Volt: one thread per partition, stored procedures. SQL Server: lock-free indexes with optimistic MVCC | Volt: synchronous K-safety replicas. SQL Server: `SCHEMA_AND_DATA` tables log to the transaction log | Microseconds to low milliseconds per transaction |
| Data grid | Apache Ignite, Hazelcast | Partitions with backup copies across nodes; compute runs where the data lives | Backup copies in memory; optional disk persistence | Network round trip per remote partition |
| DRAM index, SSD data | Aerospike | Index in DRAM, records read directly from NVMe | Data on SSD, replicated | ~0.5 ms with data far larger than RAM |
| In-process analytics | DuckDB, Apache Arrow | Vectorized operators in the application process | Whatever file the process writes | No network hop; spills to disk when memory runs out |

Three rules fall out of the table:

- **"In-memory" and "durable" are independent.** MemoryDB and Volt Active Data are in-memory and
  keep acknowledged writes through a node loss. Redis with an async replica is in-memory and can
  lose acknowledged writes on failover. Ask what must be true before the client gets `OK`.
- **The threading model sets the scaling unit.** One Redis process uses one core for command
  execution, so you scale out with more shards (Redis Cluster), not a bigger instance. Dragonfly
  and Garnet use all cores in one process, which helps until the network card or memory
  bandwidth is the limit.
- **Hekaton-style and Volt-style engines remove locks in different ways.** SQL Server In-Memory
  OLTP keeps many threads and uses lock-free indexes with optimistic validation at commit, so
  conflicting writers abort and retry. Volt Active Data gives each partition one thread, so
  single-partition transactions never conflict, and multi-partition ones coordinate across
  partitions and run much slower.

Choose by the failure you can accept. A cache in front of a durable store can be Memcached or
Redis with no persistence, because the database rebuilds it. A primary store for data with no
other copy needs a family whose acknowledged writes survive a node loss: MemoryDB, Volt Active
Data with K-safety, or a disk-backed database with a cache in front.

---

## 5. Architecture Diagrams

**Redis Single-Instance Architecture** — network I/O is decoupled from command execution: the single command thread avoids all lock contention on data structures, while persistence and replication both branch off that same write path.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Clients([Clients]) --> NetIO("Network I/O Thread<br/>epoll, non-blocking")
    NetIO --> CmdQueue("Command Queue")
    CmdQueue --> CmdThread("Single Command Thread<br/>no lock contention")
    CmdThread --> Store("In-Memory Data Store<br/>hash tables · B+ trees · listpacks")
    Store -.->|"async"| RDB("RDB Snapshot<br/>fork + copy-on-write")
    Store -.->|"async"| AOF("AOF Log<br/>fsync policy")
    CmdThread -.->|"replication"| Replica1([Replica 1])
    CmdThread -.->|"replication"| Replica2([Replica 2])

    class Clients io
    class NetIO,CmdQueue req
    class CmdThread mathOp
    class Store base
    class RDB,AOF,Replica1,Replica2 frozen
```

**Redis 6+ I/O threading**: network I/O became multi-threaded (reading and writing sockets), but command execution stays on the single thread shown above — no contention on data structures is introduced.

**Volt Active Data Architecture:** every transaction runs as a stored procedure routed to its owning partition; each partition is single-threaded, so committed state is protected by synchronous K-safety replication before the (async) command log is written.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Client([Client]) --> Proc("Volt Stored Procedure<br/>all logic in stored procs")
    Proc --> Router{"Partition Router"}
    Router --> P0("Partition 0<br/>single thread · RAM table")
    Router --> P1("Partition 1<br/>single thread · RAM table")
    Router --> PN("Partition N<br/>single thread · RAM table")
    P0 --> KSafety("K-Safety Replication<br/>synchronous replica")
    P1 --> KSafety
    PN --> KSafety
    KSafety -.->|"async"| CmdLog("Command Logging<br/>WAL to disk")

    class Client io
    class Proc,Router mathOp
    class P0,P1,PN base
    class KSafety,CmdLog frozen
```

---

## 6. How It Works — Detailed Mechanics

### Redis vs Memcached

| Feature | Redis | Memcached |
|---------|-------|-----------|
| Data structures | String, List, Hash, Set, Sorted Set, HyperLogLog, Stream, Bitmap, Geo, plus JSON, vector set and time series in Redis 8 | String only |
| Persistence | RDB + AOF + hybrid | None |
| Cluster mode | Redis Cluster (native) | None (client sharding) |
| Replication | Primary-replica | None |
| Lua scripting | Yes (EVAL, atomic) | No |
| Pub/Sub | Yes | No |
| Transactions | MULTI/EXEC (optimistic) | No |
| Threading model | Single cmd thread | Multi-threaded |
| Memory efficiency | Slightly higher overhead | Slightly lower overhead |
| Expiration | Per-key TTL | Per-key TTL |
| Max key size | 512MB | 250 bytes (key) |
| Max value size | 512MB | 1MB per item by default (`-I` raises it) |

Memcached remains relevant for simple string caching at very high throughput where multi-threading matters and no persistence or data structure richness is needed. Redis dominates for all other use cases.

### Eviction Policies

When Redis reaches its `maxmemory` limit, it evicts keys according to the configured policy:

| Policy | Behavior |
|--------|----------|
| noeviction | Return error on write when memory full (safe: no data loss, may block) |
| allkeys-lru | Evict least-recently-used key from all keys |
| volatile-lru | Evict LRU key from keys with TTL set only |
| allkeys-lfu | Evict least-frequently-used key from all keys (LFU) |
| volatile-lfu | Evict LFU key from keys with TTL set only |
| allkeys-random | Evict random key from all keys |
| volatile-random | Evict random key from keys with TTL only |
| volatile-ttl | Evict key with shortest remaining TTL |
| allkeys-lrm | Evict least-recently-modified key from all keys (Redis 8.6+) |
| volatile-lrm | Evict least-recently-modified key from keys with TTL only (Redis 8.6+) |

The policy name encodes a two-stage decision: which keys are eligible (`allkeys-*` vs `volatile-*`), then which one to pick within that pool.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Full{"maxmemory<br/>reached"} -->|"noeviction"| Err("reject write<br/>OOM error")
    Full -->|"allkeys-*"| AllPool("candidate pool:<br/>all keys")
    Full -->|"volatile-*"| VolPool("candidate pool:<br/>keys with TTL only")

    AllPool --> LRU1("LRU<br/>evict least-recently-used")
    AllPool --> LFU1("LFU<br/>evict least-frequently-used")
    AllPool --> RND1("random<br/>evict random key")
    AllPool --> LRM1("LRM<br/>evict least-recently-modified")

    VolPool --> LRU2("LRU<br/>evict least-recently-used")
    VolPool --> LFU2("LFU<br/>evict least-frequently-used")
    VolPool --> RND2("random<br/>evict random key")
    VolPool --> LRM2("LRM<br/>evict least-recently-modified")
    VolPool --> TTL2("TTL<br/>evict soonest-expiring")

    class Full mathOp
    class Err lossN
    class LRU1,LFU1,RND1,LRM1,LRU2,LFU2,RND2,LRM2,TTL2 base
    class AllPool,VolPool base
```

**LRU vs LFU vs LRM**: LRU evicts the key not accessed for the longest time. LRM (Redis 8.6) ranks keys by last write, so a key that clients read all the time but never update still ages out. LFU tracks access frequency; a key accessed once yesterday is evicted before a key accessed 100 times last week. Use LFU when access patterns are skewed (most data accessed rarely, hot data accessed frequently) — this is common for caches.

**noeviction production gotcha**: Redis with `noeviction` in a cache role will return `OOM command not allowed when used memory > 'maxmemory'` errors on writes, causing application errors rather than gracefully degrading. Always pair `noeviction` with monitoring and capacity planning, or use an LRU/LFU policy for caches.

**Stated plainly.** "`maxmemory` is not the size of the machine — it is the size of the data,
and the machine has to be big enough to hold that data twice while a snapshot is running."

Every eviction policy above only fires once `used_memory` reaches `maxmemory`, so where you
set that limit relative to physical RAM decides whether the policy protects you or the Linux
OOM killer gets there first.

| Symbol | What it is |
|--------|------------|
| `used_memory` | Bytes Redis currently holds. The value the policies compare against |
| `maxmemory` | The configured ceiling. Hitting it triggers eviction — or an OOM error under `noeviction` |
| headroom | `physical RAM - maxmemory`. What is left for copy-on-write, buffers, and the OS |
| COW growth | Pages dirtied during a fork-based snapshot. Worst case equals the whole dataset |
| alert threshold | 80% of `maxmemory` — the point where you still have time to act |

**Walk one example.** A 16 GB instance, and where `maxmemory` can safely sit:

```
  maxmemory   headroom   worst-case COW need   survives a full-churn snapshot?
     4 GB      12 GB            4 GB                   yes
     8 GB       8 GB            8 GB                   yes, exactly
    12 GB       4 GB           12 GB                   no
    15 GB       1 GB           15 GB                   no -- OOM killer

  Realistic churn during a 60s snapshot on the 8 GB config:
     5% of pages dirtied  -> 0.4 GB COW  -> 8.4 GB resident
    10% of pages dirtied  -> 0.8 GB COW  -> 8.8 GB resident
    50% of pages dirtied  -> 4.0 GB COW  -> 12.0 GB resident
```

The 50% rule for `maxmemory` on a snapshotting instance falls out of the top block: only at
`maxmemory <= RAM/2` is a full-churn snapshot survivable. Turn persistence off entirely and
you can push much closer to the ceiling, which is the real reason pure-cache Redis and
durable Redis are sized so differently.

**Why 80% is the alert line and not 95%.** The OOM war story below had no alert at all, and an
alert at 95% (7.6 GB of 8 GB) leaves only 0.4 GB between the first page and the first
failed write. Alerting at `0.8 x 8 = 6.4 GB` buys the gap between "trending badly" and
"rejecting writes". Under `allkeys-lru` that gap is when you add capacity before eviction
starts silently dropping hot keys; under `noeviction` it is the only warning you get at all.

### Volt Active Data Partitioned Execution Model

Volt Active Data eliminates traditional locking by assigning each table partition to a single execution thread. Since only one thread ever touches partition N's data, there are no shared-memory data races or mutex overhead. All application logic runs as stored procedures; Volt Active Data executes the entire procedure as a single atomic unit on the relevant partition(s).

**Single-partition transactions**: Execute entirely on one partition's thread. Zero coordination overhead. Latency ~100–300 microseconds.

**Multi-partition transactions**: Require a coordinator and 2PC across partitions. Latency ~1–5ms. A multi-partition procedure runs on all partitions and holds every queue until it is done, also the queues of partitions whose rows it does not need. Design schemas to minimize them.

<!-- clip one-thread-per-partition -->

**Command logging**: Volt Active Data writes all stored procedure invocations (not data changes) to a command log. On restart, it replays procedures from the command log against an empty in-memory state. This is faster than WAL replay because procedures are higher-level operations. Typical restart recovery: 60 seconds for 100GB dataset.

### Apache Ignite: Distributed In-Memory Grid

Ignite is a distributed in-memory cache and compute grid. Data is partitioned across cluster nodes with rendezvous (highest-random-weight) hashing, the default `RendezvousAffinityFunction`. Ignite supports:

- **Replicated cache**: all nodes have all data (read-anywhere, write to all)
- **Partitioned cache**: data split across nodes with configurable backup count
- **Near cache**: local node copy of frequently accessed partitions
- **SQL queries**: distributed SQL over in-memory tables with ANSI SQL support
- **Compute grid**: run code co-located with data (MapReduce-style)

Ignite persists data with its own native persistence (a page-based store with a write-ahead log and checkpoints, not RocksDB) or relies on an external DB (RDBMS, Cassandra) as the system of record. Ignite 3 also offers an experimental RocksDB storage engine next to its default B+tree engine, `aipersist`.

### Warming Strategies

Cold start is a major operational concern for in-memory systems. Options:

| Strategy | Mechanism | Tradeoff |
|----------|-----------|----------|
| Lazy warming | Cache misses populate cache on read | Slow initial requests |
| Eager warming | Pre-load data on startup | Startup delay, memory spike |
| Pre-warming job | Background job fills cache before traffic is cut over | Complex, must run before traffic shift |
| Replica warming | Serve traffic from old instance while new one warms | Requires blue-green deploy |
| Snapshot restore | Load RDB snapshot on Redis start | Faster than replaying a command AOF. Redis reads the file from start to end and builds every structure again, so the time grows with the dataset. Measure it: the log says `DB loaded from disk` |

---

## 7. Real-World Examples

**Twitter**: Stored each user's home timeline in a Redis cluster as a list of tweet IDs (Twitter's own "Hybrid List" variant of the Redis list). Fan-out on write pushed each new tweet ID onto the followers' lists, and a read took the first N entries with `LRANGE`. Each timeline was capped at 800 entries to bound memory.

**GitHub**: Uses Memcached for fragment caching of rendered HTML and Redis for queues, rate limiting, and distributed locking across their infrastructure.

**Stack Overflow**: Ran its main site for years on a few SQL Server hosts with enough RAM (768 GB per server in the 2016 hardware) to keep the hot question and answer data in the buffer pool, with Redis as a shared cache in front. The database was disk-backed. RAM size, not an in-memory engine, kept reads off the disk.

**Twitch**: Uses Redis for chat presence (which users are in which channel), real-time viewer counts, and pub/sub for chat message fanout.

---

## 8. Tradeoffs

| Concern | In-Memory DB | Disk-Backed DB |
|---------|--------------|----------------|
| Read latency | ~1–100 microseconds | ~1–10 milliseconds |
| Write latency | ~1–100 microseconds | ~1–10 milliseconds (fsync) |
| Durability | Configurable (lossy–durable) | Default durable |
| Memory cost | ~$5–20/GB RAM/month (cloud) | ~$0.02–0.10/GB SSD/month |
| Dataset size | Limited to RAM (typically < 1TB per node) | Virtually unlimited (multi-TB per node) |
| Cold start | Warming required | Hot from OS page cache |
| ACID transactions | Limited (Redis MULTI/EXEC) | Full ACID |
| Complex queries | Limited (Redis no JOIN) | Full SQL |

**What the formula is telling you.** "You are buying roughly a 100x latency improvement for
roughly a 200x storage price — so in-memory only pays off when the dataset is small and every
request touches it many times."

Both ratios come straight from the table's own ranges, and reading them together is the whole
decision. Neither number alone tells you anything; their product against your access pattern
does.

| Symbol | What it is |
|--------|------------|
| read latency | ~1-100 us in RAM vs ~1-10 ms on disk. Compare like for like: 100 us vs 10 ms |
| lookups per request | How many round trips one user action makes. The multiplier on latency |
| $/GB/month | ~$5-20 for cloud RAM, ~$0.02-0.10 for cloud SSD |
| working set | Bytes actually touched, not bytes stored. The only figure RAM has to hold |
| RAM ceiling | ~1TB per node. A hard wall, not a budget line |

**Walk one example.** First the latency side — a request that does several lookups:

```
  lookups   in-memory (100 us each)   disk-backed (10 ms each)
       1            0.1 ms                    10 ms
       5            0.5 ms                    50 ms
      20            2.0 ms                   200 ms
      50            5.0 ms                   500 ms
```

Now the cost side, for a 100 GB working set:

```
  RAM  : 100 GB x  $5/GB  =    $500/mo      100 GB x $20/GB = $2,000/mo
  SSD  : 100 GB x  $0.02  =      $2/mo      100 GB x $0.10  =    $10/mo
  ratio: 5 / 0.02 = 250x            20 / 0.10 = 200x
```

The 20-lookup row is where in-memory earns its price: 2 ms versus 200 ms is the difference
between a page that renders and one that times out, and $500/mo is cheap for it. The 1-lookup
row is where teams waste money — 10 ms was already fine, and they are paying 250x storage
cost to save 9.9 ms nobody perceives.

**Why "working set" and not "dataset" is the number that matters.** The `< 1TB per node`
ceiling and the price both apply to what you keep resident, and access is almost never
uniform. A 10 TB dataset with a 200 GB hot set fits an in-memory tier fine — that is exactly
what the "cold datasets with infrequent access" warning in Section 9 is about. Size RAM by
what is touched, and let the eviction policy discussed above keep the cold 9.8 TB out.

---

## 9. When to Use / When NOT to Use

**Use in-memory databases for**:
- Session state (user authentication tokens, shopping carts) — high read/write rate, temporary data
- Rate limiting — atomic `INCR` with TTL, sub-millisecond response
- Leaderboards and ranked data — Sorted Set `ZADD`/`ZRANK` at microsecond speed
- Real-time pub/sub — Redis Pub/Sub or Streams for event fanout
- Distributed locking — `SET NX PX` for distributed mutex
- ML feature stores — sub-millisecond feature retrieval for online serving
- Counter tables — high-frequency increments that would cause B+tree contention in RDBMS

**Do NOT use for**:
- Primary source of truth for financial or compliance data without durable persistence (AOF fsync=always minimum)
- Large datasets that exceed available RAM — query performance degrades severely when data spills to swap
- Complex relational queries with joins across multiple tables — no join optimizer
- Long-term analytics or reporting — no columnar storage, no partition pruning
- Cold datasets with infrequent access — paying RAM cost for rarely accessed data is wasteful

---

## 10. Common Pitfalls

**Redis OOM crash with noeviction**: A service sets Redis `maxmemory` to 8GB with `noeviction` and does not monitor memory. Memory passes 6.4GB (80%) in the evening with no alert and reaches the 8GB limit at 3 AM. Writes start failing with OOM errors. Application logs fill with exceptions. Fix: always set a non-noeviction policy for caches, monitor `used_memory` vs `maxmemory` with alerting at 80%.

**Fork pause on RDB snapshot**: Redis uses `fork()` to create an RDB snapshot. The fork call itself causes a pause proportional to the page table size (~10ms per GB of used memory on current hardware, over 200ms per GB on old Xen hosts). For a 20GB Redis instance, the fork pause is about 200ms — long enough to trigger downstream timeouts. Fix: run snapshots on a replica, not the primary, keep instances small, and check `latest_fork_usec`.

**Read it like this.** "The pause is not the snapshot — it is the kernel copying the page
table before the snapshot starts, and that table grows with how much memory you use, not
how much you write."

This is why the pause is unavoidable on a large instance and why it scales with *dataset
size* rather than write rate. Nothing about tuning the snapshot itself makes it go away.

| Symbol | What it is |
|--------|------------|
| `fork()` | The syscall that clones the process so a child can write the RDB while the parent serves |
| page table | The kernel's map of virtual to physical pages. Its size tracks `used_memory` |
| ~10 ms per GB | Measured cost of duplicating that table: 9 to 13 ms per GB on physical hardware and current EC2, 23 ms on KVM. The whole pause, in one constant |
| pause budget | Your downstream client timeout. If the pause exceeds it, requests fail |

**Walk one example.** Fork pause against a 50 ms downstream client timeout:

```
  used_memory   pause = 10 ms/GB  vs 50 ms client timeout
      4 GB          40 ms         fine, but visible in p99
     20 GB         200 ms         EXCEEDS the timeout -- requests fail
     64 GB         640 ms         thirteen timeouts' worth of stall
    200 GB       2,000 ms         two full seconds
```

The 20 GB row is the one the war story above describes, and the rows below it are why "just add
RAM" is not a free operation on a snapshotting primary: doubling memory doubles the stall.

**Why running snapshots on a replica fixes it completely.** The replica forks and stalls, but
no client traffic is waiting on the replica's command thread — the pause lands where nobody
is measuring. `transparent_hugepage=never` helps for a different reason: with 2 MB huge pages,
a single dirtied byte forces a 2 MB copy instead of a 4 KB one, inflating copy-on-write memory
by up to 512x per touched page and stretching the whole snapshot window. It does not shorten
the fork itself.

<!-- clip copy-page-only-on-write -->

**Key expiration avalanche**: 10M keys set with the same TTL (e.g., 3600 seconds, loaded at startup). An hour later, all 10M keys expire simultaneously, causing a cache stampede. Fix: add random jitter to TTL (e.g., `3600 + rand(0, 300)`) when setting keys.

**Put simply.** "Keys loaded together expire together, so the jitter term converts one
catastrophic second into a few hundred boring ones."

The insight is that the failure was created at *write* time, an hour before anything broke.
Nothing about the read path or the backing database was misconfigured — the keys were simply
given a shared deadline.

| Symbol | What it is |
|--------|------------|
| `3600` | Base TTL in seconds. Shared by every key, hence the shared expiry instant |
| `rand(0, 300)` | Jitter window. Each key draws its own offset, spreading the deadline |
| key count | Keys sharing the base TTL. 10M here, all loaded in one warm-up pass |
| `keys / window` | Average expirations per second once jitter is applied |

**Walk one example.** 10,000,000 keys, loaded in one startup pass:

```
  without jitter, TTL = 3600
    all 10,000,000 expire inside the same second
    -> 10,000,000 backing-store reads in ~1 second

  with jitter, TTL = 3600 + rand(0, 300)
    deadlines spread across a 300-second window
    -> 10,000,000 / 300 = 33,333 expirations per second
    -> 300x reduction in peak miss rate
```

33,333 misses per second is a load a database can absorb; 10 million in one second is an
outage. The jitter did not reduce the total work by a single request — it only changed *when*
each one arrives, which is the entire mechanism.

**Why the window should scale with the herd, not be a fixed 300.** The peak is
`keys / window`, so the window is the only lever once key count is fixed. If your backing
store sustains 5,000 reads/second, a 10M-key herd needs `10,000,000 / 5,000 = 2,000` seconds
of jitter, not 300. Pick the window from what the database downstream can actually take, then
check that the resulting staleness (up to `window` seconds of extra cache lifetime) is
acceptable — the same tension the caching module frames as TTL versus staleness.

**Memcached multi-get amplification**: Application issues a `get_multi` for 1000 keys across 10 Memcached nodes. Each node receives a sub-request; the client waits for the slowest node. Under load, the slowest node determines p99 latency. Fix: limit batch size, use connection pooling, and monitor per-node latency independently.

**Volt Active Data multi-partition transaction hotspot**: A schema design requires updating a global counter in every transaction (e.g., total_orders). Every transaction becomes multi-partition because the counter is on partition 0. Throughput collapses. Fix: shard counters across partitions (e.g., counter per partition), sum at read time.

**Redis replica lag under heavy writes**: A Redis primary under 100K writes/second has replicas that lag 30–60 seconds. Reads from replicas return stale data. Applications using replicas for reads encounter cache inconsistency. Fix: monitor `master_repl_offset - slave_repl_offset` (replication lag bytes); route reads to primary for stale-sensitive data or accept the lag window explicitly.

---

## 11. Technologies & Tools

| System          | Language | License      | Key Feature                        |
|-----------------|----------|--------------|------------------------------------|
| Redis           | C        | RSALv2 / SSPLv1 / AGPLv3 (pick one) | Rich data structures, Cluster, AOF |
| Valkey          | C        | BSD-3-Clause | Redis 7.2.4 fork, Linux Foundation |
| Memcached       | C        | BSD          | Simple, multi-threaded, no persist |
| Volt Active Data | Java/C++ | Proprietary; free Developer Edition is non-production only | ACID stored procedures, partitioned |
| Apache Ignite   | Java     | Apache 2.0   | Distributed cache + compute grid   |
| Hazelcast       | Java     | Apache 2.0   | Distributed data grid, JCache API  |
| Aerospike       | C        | AGPLv3 (Community) / closed source (Enterprise) | Hybrid DRAM/NVMe, high throughput  |
| Dragonfly       | C++      | BSL          | Redis-compatible, multi-threaded   |
| KeyDB           | C++      | BSD          | Redis fork, multi-threaded         |

**Aerospike** is notable for its hybrid memory architecture: indexes in DRAM, values on NVMe SSD. Reads still avoid OS page cache (direct device access), achieving ~0.5ms latency with dataset sizes exceeding available RAM.

**Redis is tri-licensed, not merely source-available.** Redis 8.0 added AGPLv3 as a third option alongside RSALv2 and SSPLv1, so by the OSI definition Redis is open source again — but a redistributor still has to pick exactly one, and an organisation that cannot ship AGPL code is left choosing between the two non-OSI licences. That is the whole reason Valkey (forked from the last BSD release, 7.2.4, and now the default engine on AWS ElastiCache and MemoryDB) still exists as a separate project. Full timeline and the Redis-vs-Valkey capability divergence: [`redis_internals`](../redis_internals/redis_internals.md).

---

## 12. Interview Questions with Answers

**Q: When is an in-memory database preferable to a disk-backed one?**
**Short:** In-memory databases fit workloads needing sub-millisecond latency where the working set fits entirely in RAM, such as sessions or leaderboards.

Choose in-memory when sub-millisecond latency is required and the working dataset fits in RAM. Specific cases: session state where every request requires a lookup and the data is ephemeral; rate limiters where latency matters more than durability; leaderboards using sorted sets with microsecond rank lookups; distributed locks where lock acquisition must complete before a network timeout. Do not use in-memory as the primary store for financial records or any data where loss on restart is unacceptable unless you configure durable persistence (AOF fsync=always).

**Q: How does Volt Active Data guarantee ACID without disk writes on the critical path?**
**Short:** Volt Active Data gets ACID durability from synchronous K-safety replication to other nodes, keeping disk command logging off the commit critical path.

Volt Active Data uses partitioned execution with a single thread per partition, eliminating locking overhead. Each stored procedure executes as an atomic unit on its target partition(s). Durability comes from synchronous K-safety replication: before returning success to the client, Volt Active Data ensures the transaction is committed on K+1 nodes. A node failure does not lose committed data because at least one replica has the committed state. Command logging writes to disk asynchronously after the replication acknowledgment, so the disk I/O is off the critical path.

**Q: What happens when a Redis node runs out of memory with the noeviction policy?**
**Short:** With noeviction, Redis rejects writes with an OOM error once memory is full while reads keep working normally.

Redis returns an error for write commands (`OOM command not allowed when used memory > 'maxmemory'`). Read commands still succeed. The application receives errors that it must handle, typically by returning an error to the user or falling back to the database. In production this causes cascading failures if the application does not handle Redis write errors gracefully. The correct response: monitor Redis memory, alert at 80% capacity, and use an eviction policy (allkeys-lru or allkeys-lfu) for cache workloads.

**Q: What is the difference between Redis RDB and AOF persistence and when would you use each?**
**Short:** RDB takes periodic binary snapshots with low overhead but can lose minutes of data, while AOF replays every write for stronger durability at higher I/O cost.

RDB creates point-in-time snapshots by forking the process and writing a compact binary dump to disk. It has low I/O overhead during operation but the potential to lose minutes of data (between snapshots). AOF logs every write command; on restart Redis replays the AOF to reconstruct state. `fsync=always` gives durability similar to a traditional database but halves throughput; `fsync=everysec` risks 1 second of data loss. Use RDB for caches where some data loss is acceptable and fast restarts are needed. Use AOF `fsync=everysec` for session stores. Use both (hybrid mode) for primary data stores requiring fast restart and minimal data loss.

**Q: How does Redis Sorted Set support a leaderboard with 10 million users?**
**Short:** A Redis Sorted Set has an ordered index with O(log N) rank and range queries, and holds a 10-million-user leaderboard in about 1GB of RAM or less.

A Redis Sorted Set stores members with a floating-point score, backed by an ordered index (a B+ tree since Redis 8.12, a skip list before) for O(log N) rank operations. `ZADD leaderboard score user_id` adds or updates a user's score. `ZRANK leaderboard user_id` returns the user's rank (0-indexed) in O(log N). `ZRANGE leaderboard 0 9 REV` retrieves the top 10 in O(log N + 10). Memory usage: a `skiplist`-encoded ZSet keeps every member in two structures, a skiplist for ordering and a hashtable for O(1) score lookup, which share one copy of the member string. That works out to ~100 bytes per member for short ids (48-byte skiplist node + 16-byte member sds + 24-byte dict entry + ~11 bytes of bucket array) and ~125 bytes if members are 36-char UUIDs. So 10M users ≈ 1GB RAM in that encoding, the one of Redis up to 8.10. The B+ tree of 8.12 needs less, so measure it with `MEMORY USAGE`. The sum is an upper estimate, and the number you must be able to defend in an interview is the *derivation*, not the constant. The full byte-by-byte walk lives in [`key_value_stores`](../key_value_stores/key_value_stores.md). This is a well-known Redis use case that handles 10M entries with sub-millisecond operations.

**Q: What is the Redis fork pause and how do you mitigate it?**
**Short:** The fork for an RDB snapshot or AOF rewrite pauses Redis for roughly 10ms per GB of used memory on current hardware, while the page table is copied.

When Redis creates an RDB snapshot or begins AOF rewrite, it calls `fork()` to create a child process. The data pages are shared and not copied, but copying the page table takes ~10ms per GB of used memory on current hardware and over 200ms per GB on old Xen hosts. A 20GB Redis instance pauses ~200ms during fork. Mitigation: schedule snapshots on a replica, not the primary, keep each instance small so that each fork is short, and monitor `latest_fork_usec` in Redis INFO. Disabling transparent huge pages (`echo never > /sys/kernel/mm/transparent_hugepage/enabled`) helps with the cost after the fork: each touched page is then a 4 KB copy and not a 2 MB copy.

**Q: How do you implement a distributed rate limiter with Redis?**
**Short:** A distributed rate limiter uses an atomic Lua script combining INCR and EXPIRE so the check-and-increment never races across clients.

Use an atomic Lua script or a single Redis command to ensure the check-and-increment is atomic:
```lua
-- Lua script: rate limit to N requests per window_seconds
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local current = redis.call('INCR', key)
if current == 1 then
    redis.call('EXPIRE', key, window)
end
if current > limit then
    return 0  -- rate limited
end
return 1  -- allowed
```
This script executes atomically (Redis single-threaded commands). The key is scoped per user/IP/API-key per time window. For sliding window, use a Sorted Set (score = timestamp, trim expired entries with `ZREMRANGEBYSCORE`).

**Q: What is Apache Ignite's near cache and when is it useful?**
**Short:** Apache Ignite's near cache is a local L1 cache that serves hot entries from an application node without a network round trip to the cluster.

A near cache is a local in-process cache on each application node that stores frequently accessed entries from the distributed Ignite cluster. When a node requests a cached entry, Ignite first checks the near cache (L1), then the distributed cluster (L2). Near cache reduces network round trips for hot data to zero. It is useful when a small subset of data is accessed by nearly every application node (e.g., product catalog, configuration). Ignite keeps near caches consistent: when the primary copy changes, the cluster updates or invalidates every near-cache copy of that key, so reads do not go stale. The cost is on the write path and in memory: each write fans out to every node that holds a near copy, and each node spends heap on the copies. Use it for read-mostly hot data, not for keys that change on every request.

**Q: How does Aerospike achieve high throughput with datasets larger than RAM?**
**Short:** Aerospike keeps indexes in DRAM and values on NVMe SSD, giving sub-millisecond reads on datasets far larger than available RAM.

Aerospike uses a hybrid memory model: all indexes are kept in DRAM (for sub-millisecond index lookup), while values are stored on NVMe SSDs with direct device access (bypassing the OS page cache and filesystem). A read requires one DRAM index lookup followed by one direct NVMe read. Since NVMe latency is ~0.1ms (vs ~5ms for HDD or ~0.5ms for Redis network round trip), Aerospike achieves ~0.5ms reads for datasets many times larger than available RAM. This makes it suitable for ML feature stores and ad-tech where dataset size exceeds RAM but sub-millisecond latency is still required.

**Q: What is the difference between Redis MULTI/EXEC transactions and Lua scripts?**
**Short:** MULTI/EXEC atomically batches commands with no branching or rollback, while Lua scripts execute conditional logic as one atomic operation.

`MULTI/EXEC` queues commands and executes them atomically (no other client commands interleave), but it does NOT support conditional logic — you cannot inspect a value and branch within a MULTI/EXEC block. If a queued command fails, other commands still execute (no rollback). Lua scripts (`EVAL`) execute as a single atomic operation with full Lua programming capability: conditionals, loops, variable reads. Scripts can read a value and branch on it atomically. Use MULTI/EXEC for simple batched writes; use Lua for conditional operations (check-then-set, rate limiting, inventory decrement with floor check).

**Q: How do you choose between allkeys-lru and volatile-ttl eviction, and what failure mode does each have?**
**Short:** volatile-ttl only evicts keys with a TTL set, so untagged keys silently behave like noeviction, while allkeys-lru can evict durable data mixed into a cache instance.

Use allkeys-lru when every key is expendable cache data, and a volatile-* policy such as volatile-ttl only when the evictable keys reliably carry TTLs. The volatile-ttl trap: those policies can only evict keys that have a TTL set — if writers forget to set TTLs, the eligible pool is empty and Redis behaves exactly like noeviction, returning OOM errors on writes even though "an eviction policy is configured." The allkeys-lru trap is the mirror image: in an instance that mixes cache entries with durable-intent data (sessions, locks, counters), LRU will happily evict the durable keys once memory fills. Keep cache and persistent data in separate Redis instances, prefer allkeys-lfu for skewed cache access patterns, and audit that TTLs are actually being set before trusting any volatile-* policy.

**Q: Why does Volt Active Data run each partition on a single thread, and what does that cost?**
**Short:** Running one thread per partition removes all locking on Volt Active Data's single-partition transactions, but multi-partition transactions pay a two-phase-commit coordinator cost.

One thread per partition means no locks, latches, or data races are ever possible on that partition's data, so single-partition transactions complete in roughly 100-300 microseconds. Each stored procedure is routed to the partition owning its data and runs there serially to completion — the atomicity comes from the execution model itself rather than from lock managers or MVCC bookkeeping. The cost is multi-partition transactions: they need a coordinator and two-phase commit at 1-5ms latency, and they hold every partition of the database until they finish, so a schema where each transaction touches a global row (like a total_orders counter on partition 0) collapses throughput. Design the schema so the dominant transactions are single-partition — shard counters per partition and aggregate at read time.

**Q: What does enabling native persistence change about Apache Ignite's role in an architecture?**
**Short:** Enabling Apache Ignite's native persistence turns it into a durable system of record that survives restarts and can exceed cluster RAM.

With native persistence enabled, Ignite becomes a durable system of record: the full dataset lives on disk and RAM serves as a hot-data layer over it. Without it, Ignite is a pure in-memory grid — a restart loses everything, and the source of truth must be an external database wired in via read-through/write-through. Enabling it changes three things: data survives cluster restarts without a full reload from the external store; the dataset can exceed total cluster RAM because cold entries are read from disk on demand; and restart warm-up happens lazily as pages are touched rather than requiring an explicit bulk load. Decide the mode up front — bolting durability onto a grid that was designed as a cache-in-front-of-RDBMS reshapes both capacity planning and recovery procedures.

**Q: Compare lazy, bulk (eager), and replay strategies for warming a cache after restart.**
**Short:** Lazy cache warming risks a database-crushing stampede on cold start, so replay-based warming from a snapshot is usually the safest restart strategy.

Lazy warming fills the cache from misses, eager warming bulk-loads data before taking traffic, and replay warming restores state from a snapshot or a replayed traffic log. Lazy is simplest but the cold window is dangerous: hit rate starts near zero, so the backing database absorbs nearly the full read load — a stampede risk at production traffic. Eager warming avoids that but delays startup, causes a memory spike, and needs a heuristic for which keys deserve pre-loading. Replay approaches are often best: Redis restores an RDB snapshot in a time that grows with the dataset (measure it on your own data), and blue-green replica warming serves traffic from the old instance while the new one fills. Never cut a high-traffic cache over cold — combine snapshot restore with a pre-warming job and shift traffic gradually.

**Q: What does the Redis mem_fragmentation_ratio measure, and when is it a problem?**
**Short:** Redis mem_fragmentation_ratio above about 1.5 signals wasted allocator memory, while a ratio under 1.0 means Redis pages are being swapped to disk.

mem_fragmentation_ratio in INFO memory is RSS divided by used_memory: sustained values above ~1.5 mean the allocator is holding memory Redis is not using, while below 1.0 means the OS has swapped Redis pages to disk. Fragmentation accumulates in workloads with widely varying value sizes and heavy delete/overwrite churn — freed allocations leave holes that new, differently-sized allocations cannot reuse. jemalloc (the default allocator) limits this with size-class arenas, and `activedefrag yes` lets Redis compact memory online at a small CPU cost; the blunt fix is a restart during low traffic. A ratio under 1.0 is the real emergency: swapping turns microsecond operations into disk-latency operations. Alert on the ratio alongside used_memory, not on RSS alone.

**Q: Why is Memcached multi-threaded while Redis keeps command execution on one thread?**
**Short:** Memcached shards its simple get/set model across threads, while Redis stays single-threaded so its richer data structures need no locking.

Memcached's flat get/set model shards cleanly across threads with a simple item lock, while Redis keeps commands on a single thread so its rich data structures need no locking and every command is naturally atomic. Multi-threading Redis's sorted sets, streams, and Lua scripting would require fine-grained locks that reintroduce contention and destroy the single-threaded atomicity guarantees that patterns like INCR-based rate limiting rely on. Redis 6+ compromises: socket reads and writes move to I/O threads, but execution stays serialized; scale beyond one core comes from Redis Cluster sharding rather than intra-instance parallelism (Dragonfly and KeyDB relax exactly this design point). Choose per workload: rich data structures and persistence favor Redis, while a pure string cache needing maximum per-node throughput on many cores favors Memcached.

---

## 13. Best Practices

- **Set maxmemory and eviction policy always**: never run a Redis cache without `maxmemory` configured; choose `allkeys-lfu` for general caches.
- **Use pipelining for bulk operations**: batch multiple Redis commands in a single network round trip using pipelining — reduces latency from N×RTT to 1×RTT for N commands.
- **Avoid large keys and values**: keys > 1KB and values > 1MB cause network and serialization overhead. Split large objects or compress before storing.
- **Monitor hit rate continuously**: cache hit rate below 90% indicates either insufficient memory or a cache design issue. Alert on hit rate drops.
- **Prefer structured TTLs over manual deletion**: rely on TTL for cleanup rather than explicit DEL commands for ephemeral data. A TTL still works when the application crashes before its DEL. It does not make the AOF smaller, because Redis writes a DEL there for an expired key too.
- **Use connection pooling**: each Redis connection consumes ~20KB memory and a file descriptor. Pool connections at the application layer (Lettuce, Jedis pool).
- **Test with Redis Cluster from the start**: Cluster mode changes key routing (hash slots), disallows cross-slot operations in multi-key commands, and requires client library support. Discovering this at scale is painful.
- **Benchmark with realistic data sizes**: Redis memory usage per key varies significantly with encoding (listpack vs hashtable). Benchmark with production-representative key counts and sizes.

---

## 14. Case Study

**Scenario**: A gaming platform has 5M concurrent players with a leaderboard showing global rankings, per-game rankings, and friend rankings. Each player scores 2–10 times per minute. The current PostgreSQL leaderboard using `ORDER BY score DESC` with a B+tree index degrades to 800ms per query at 5M concurrent players. The game requires leaderboard refresh every 5 seconds per user.

**Design with Redis Sorted Sets**:

```
Global leaderboard:    ZADD global_lb <score> <player_id>
Game leaderboard:      ZADD game:{game_id}_lb <score> <player_id>
Friend leaderboard:    ZMSCORE global_lb <friend_1> <friend_2> ... , then sort in the application.
                       ZINTERSTORE with a friend set fails in Cluster mode with CROSSSLOT, unless
                       both keys share a hash tag, and then all friend sets sit on one node

Read top 100:          ZRANGE global_lb 0 99 REV WITHSCORES → O(log N + 100)
Read player rank:      ZREVRANK global_lb <player_id>       → O(log N)
Score update:          ZADD global_lb XX <new_score> <player_id> → O(log N)
```

**Memory calculation**:
- 5M players in global leaderboard: ~100 bytes/member × 5M = 0.5GB RAM
- 1000 game leaderboards × 50K players each: ~100 bytes × 50K × 1000 = 5GB RAM
- Total: ~5.5GB Redis memory

The ~100 bytes/member constant is the section's canonical figure and is derived byte-by-byte in
[`key_value_stores`](../key_value_stores/key_value_stores.md) — skiplist node 48 + member sds 16 +
dict entry 24 + bucket array ~11. Swap in ~125 bytes if member ids are 36-char UUIDs rather than
short numeric ids, which takes this design to ~6.9GB. The constant is for the skiplist of Redis up to
8.10. The B+ tree of 8.12 needs less, so these totals are upper estimates.

**Cluster design**:
- Hash slot assignment: `global_lb` is one key, so it lives in one slot (entire sorted set must be on one node)
- 3-node Redis Cluster with 3 replicas (total 6 nodes) for HA
- Read from replicas for leaderboard reads (allow stale = 100ms acceptable). Only the replicas of the node that holds `global_lb` can serve it
- Each application instance caches the global top 100 for 5 seconds, so only rank queries reach Redis
- Writes to primary for score updates

**Results**:
- Score update: 800ms (PostgreSQL) → 0.2ms (Redis ZADD)
- Top-100 query: 800ms → 0.1ms (`ZRANGE ... REV`)
- Player rank: 800ms → 0.1ms (ZREVRANK)
- 5M concurrent players × 5-second refresh = 1M reads/second. All of them ask for the one key `global_lb`, so the other two primaries cannot help. The top-100 reads stay in the application cache, and the rank queries are split between the primary and its replica at up to ~500K ops each. Above that, add replicas to this shard or refresh the rank less often
- Persistence: AOF `fsync=everysec` — acceptable to lose 1 second of score updates on failure
- Warm-up: on Redis restart, the leaderboard loads from the AOF before Redis serves traffic. Measure this time with a copy of the data, and fail over to a replica when it is too long
