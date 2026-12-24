# Storage Engines Internals

> **See also:** [Logging, Recovery and Checkpointing](../logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) (the WAL rules, ARIES redo and undo, checkpoints and group commit); [Query Execution and Join Algorithms](../query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) (Volcano vs vectorized execution, nested-loop, sort-merge and hash joins, spills and memory grants); [MongoDB Internals](../mongodb_internals/mongodb_internals.md) (the WiredTiger cache and MVCC, oplog and elections, sharding and chunk migration, the query planner); [Design a Metrics Platform](../case_studies/design_metrics_platform/design_metrics_platform.md) (case study: the TSDB storage layer, head block and WAL, chunk codec, postings index, compaction).

## 1. Concept Overview

A storage engine is the component of a database system responsible for storing, retrieving, and managing data on disk. The choice of storage engine determines fundamental performance characteristics: read/write latency, throughput, compression ratios, recovery time, and space amplification. Two dominant storage engine families are B+tree-based engines (PostgreSQL heap + index, InnoDB) and LSM-tree-based engines (RocksDB, LevelDB, Cassandra SSTables).

---

## 2. Intuition

- **B+tree** is like a phone book: excellent for point lookups and range scans, but updating requires in-place edits that may cause page splits and random I/O.
- **LSM-tree** is like sticky notes that you periodically consolidate into organized binders: all writes go to a fast sequential log (MemTable), periodically flushed and merged. Reads must check multiple layers.
- **WAL** (Write-Ahead Log) is a safety net: before changing any page, write the intent to the log. On crash, replay the log to recover.
- **Key insight**: No storage engine is optimal for all workloads. B+tree wins for read-heavy OLTP; LSM-tree wins for write-heavy time-series and wide-column stores.

---

## 3. Core Principles

### Write-Ahead Log (WAL)

Before any data page is modified, the change is written to the WAL (a sequential append-only file). On crash, the database replays WAL from the last checkpoint to restore every committed change that had not yet reached the data files.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C([Client WRITE]) --> W["WAL record appended<br/>sequential, durable"]
    W --> M["Memory page updated"]
    M --> R([Return success])
    W -.->|"async"| BG["Background: flush dirty<br/>pages at checkpoint"]

    class C,R io
    class W train
    class M base
    class BG frozen
```

The client receives success as soon as the WAL record is durable on disk; the actual dirty-page flush happens later, asynchronously, at the next checkpoint.

WAL levels (PostgreSQL):
- `minimal`: Sufficient for crash recovery only
- `replica`: Sufficient for streaming replication (includes changes needed by WAL receiver)
- `logical`: Sufficient for logical decoding (change data capture)

### Buffer Pool / Page Cache

The buffer pool is a memory-resident cache of disk pages. All reads go through the buffer pool; cache misses trigger a disk read. All writes update the buffer pool page (making it "dirty") without immediately writing to disk.

**Scan-resistant eviction (PostgreSQL clock-sweep with per-buffer usage counts, InnoDB midpoint-insertion LRU with young/old sublists)**: evicts pages not recently accessed. InnoDB uses a 5/8 (young sublist) + 3/8 (old sublist) split to protect frequently accessed pages from being evicted by large scans.

```mermaid
pie showData
    title InnoDB Buffer Pool LRU Split
    "Young sublist (5/8)" : 62.5
    "Old sublist (3/8)" : 37.5
```

InnoDB's buffer pool LRU list is split 5/8 young to 3/8 old (62.5% / 37.5%) specifically so a single large sequential scan cannot evict the frequently-accessed working set.

<!-- clip scan-stays-out-of-hot-pages -->

Concrete numbers:
- PostgreSQL `shared_buffers` default = 128 MB; recommend 25% of RAM
- InnoDB `innodb_buffer_pool_size` recommend 70-80% of RAM
- Each page = 8 KB (PostgreSQL) or 16 KB (InnoDB)

---

## 4. Types / Architectures / Strategies

### B+Tree Storage Engine

```
Internal Node (fanout ~400 for 8KB page, ~20-byte entries: key + child pointer + header;
                InnoDB's 16KB page roughly doubles this at the same entry width):
+--------+--------+--------+--------+
|  key1  | ptr1   |  key2  | ptr2   |
+--------+--------+--------+--------+

Leaf Node (data or pointers to heap):
+--------+--------+--------+--------+
| row1   | row2   | row3   | next_ptr|
+--------+--------+--------+--------+
(Leaf nodes linked as doubly-linked list for range scans)
```

Properties:
- Height: `log_fanout(N)` — for 64M rows with fanout 400: height = 3, exactly (400^3 = 64,000,000)
- I/O cost per lookup: O(log_fanout(N)) = 3 I/Os for 64M rows
- Writes cause in-place updates and potential page splits
- Fill factor: leave free space in pages to reduce split frequency

### LSM-Tree Storage Engine

**Write Path:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C([Client WRITE]) --> MT["MemTable<br/>in-memory sorted tree"]
    MT -->|"full, ~64MB"| L0["SSTable L0<br/>immutable, flushed"]
    L0 -->|"L0 count over<br/>threshold"| Comp["Compaction"]
    Comp --> Ln["SSTable L1, L2, L3..."]

    class C io
    class MT train
    class L0,Ln frozen
    class Comp mathOp
```

**Read Path:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    R([Client READ]) --> MT2["Check MemTable"]
    MT2 --> L0c["Check L0 SSTables<br/>bloom filter first"]
    L0c --> L1c["Check L1 SSTables"]
    L1c -.->|"more levels"| Lnc["Check Ln SSTables"]
    Lnc --> Merge(("Merge<br/>newest wins"))

    class R io
    class MT2 train
    class L0c,L1c,Lnc frozen
    class Merge mathOp
```

Writes land in the fast in-memory MemTable and only reach disk once it fills at ~64MB; reads fall through every level in turn, taking the newest version when several layers hold the same key.

<!-- clip lsm-flush-and-compact -->

Compaction strategies:
- **STCS (Size-Tiered Compaction)**: merge SSTables of similar size. Good write amplification, bad space amplification.
- **LCS (Leveled Compaction)**: each level is a sorted run. Good space and read amplification, higher write amplification (~10-30x).
- **TWCS (Time-Window Compaction)**: groups by time window. Best for time-series (TTL expiry efficient).

Amplification factors:
- **Write amplification** (WA): bytes written to disk / bytes written by application. LSM: WA=10-30x (LCS); B+tree: WA~1-3x.
- **Read amplification** (RA): I/Os per read. LSM: RA=levels+1 (with bloom filters, often 1-2 I/Os); B+tree: RA=tree height (3-4 I/Os).
- **Space amplification** (SA): disk space / actual data size. LSM: SA=1.1-1.5x (LCS); B+tree: SA=1.3-2x (page fragmentation).

```mermaid
xychart-beta
    title "Write Amplification: B+tree vs LSM-tree (Leveled Compaction)"
    x-axis ["B+tree low", "B+tree high", "LSM low", "LSM high"]
    y-axis "Write amplification (x bytes written)" 0 --> 32
    bar [1, 3, 10, 30]
```

Leveled compaction pushes LSM-tree write amplification into the 10-30x range, roughly 5-15x higher than a B+tree's 1-3x — the structural cost of keeping SSTables sorted and non-overlapping within each level.

**What this actually says.** The 10-30x is not measured, it is derived:
`WA = 1 + T x (levels - 1)`, where `T` is the size ratio between adjacent levels. Every byte
promoted from `Li` to `Li+1` must be merged against roughly `T` bytes already sitting there, so
each level charges you `T` rewrites. Levels are set by data volume, so **write amplification is a
function of how much data you store**, not of how fast you write.

| Symbol | What it is |
|--------|------------|
| `T` | Level size ratio. 10 in RocksDB and Cassandra — each level 10x the one above |
| `levels` | Depth of the tree. `log_T(total_data / L1_size)`, rounded up |
| `1 +` | The MemTable flush. One rewrite of the data before any compaction happens |
| `T x (levels-1)` | Compaction. Each promotion rewrites ~`T` bytes per byte moved |
| space amp | `~1 + 1/T` for leveled — the deepest level holds ~90% of data, so 1.1x |

**Walk one example.** RocksDB defaults, `L1 = 256 MB` and `T = 10`:

```
  Level sizing:
    L1 =     256 MB
    L2 =   2,560 MB   (2.5 GB)
    L3 =  25,600 MB   ( 25 GB)
    L4 = 256,000 MB   (250 GB)

  Write amplification by dataset size:
    dataset ~2.5 GB  -> 2 levels -> WA = 1 + 10 x 1 = 11x
    dataset ~25 GB   -> 3 levels -> WA = 1 + 10 x 2 = 21x
    dataset ~250 GB  -> 4 levels -> WA = 1 + 10 x 3 = 31x

    That IS the quoted 10-30x band -- it is just 2, 3, and 4 levels.

  Physical cost at 4 levels: 1 TB of application writes -> 31 TB written to disk.
```

**Why the B+tree's 1-3x is a locality claim, not a structural one.** A B+tree writes whole pages,
so its amplification depends entirely on how many rows in a page get dirtied before the
checkpoint flushes it:

```
  8 KB page, 100-byte rows -> 81 rows per page

  rows dirtied before flush     bytes written / bytes changed
        1 (random UUID keys)         8,192 / 100   = 82x
        8 (some clustering)          8,192 / 800   = 10x
       81 (sequential keys)          8,192 / 8,100 = 1.01x

  Add the WAL (every change written twice) -> the sequential case lands at ~2x.
```

That is the whole 1-3x figure: a B+tree with sequential keys. Give it random keys and its write
amplification quietly exceeds an LSM-tree's — which is exactly the Pitfall 4 scenario, and the
reason "B+trees write less" is only true for workloads with key locality.

### Row vs Columnar Storage

**Row storage (PostgreSQL, MySQL)**:
```
Row 1: [id=1, name="Alice", age=30, salary=100000]
Row 2: [id=2, name="Bob",   age=25, salary=90000]
```
- Optimal for OLTP: fetch entire row in one I/O
- Poor compression (mixed types in same page)
- Full row scan to compute aggregates

**Columnar storage (ClickHouse, Parquet, DuckDB)**:
```
id column:     [1, 2, 3, 4, ...]
name column:   ["Alice", "Bob", "Carol", ...]
salary column: [100000, 90000, 120000, ...]
```
- Optimal for analytics: read only relevant columns
- Excellent compression (same-type data, delta/RLE encoding)
- Vectorized operations (SIMD on column arrays)
- Poor for point lookups (must reconstruct row across columns)

<!-- clip read-only-the-needed-columns -->

Compression ratios: columnar typically achieves 5-20x compression vs row storage on mixed data, and reaches the 10-100x quoted in Section 12 only on the columns these encodings suit best — long runs of a low-cardinality value, or monotonic timestamps and IDs that delta-encode to a few bits each.

### Copy-on-Write (CoW) Trees

Used in LMDB, and at the filesystem layer in ZFS and Btrfs:
- On write, copy modified path from root to leaf, never mutate in-place
- Old version remains accessible until readers release it
- Enables lock-free MVCC: readers always see a consistent snapshot
- Higher write amplification than B+tree in-place (must copy full path)

<!-- clip copy-on-write-tree -->

### Disaggregated Compute and Storage (Aurora, Neon, AlloyDB, Hyperscale)

A classic engine owns its disk: the buffer pool flushes dirty pages, a checkpoint bounds recovery, and a replica is a second full copy kept current by WAL replay. Disaggregated OLTP engines keep the query engine (parser, planner, buffer pool, lock manager) on a compute node and move durability into a shared, multi-tenant storage service. The compute node sends only log records over the network. Storage nodes apply those records to rebuild pages and serve page reads on a buffer-pool miss. In the phrase from the Aurora SIGMOD 2017 paper, "the log is the database".

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    W(Writer compute<br/>buffer pool) -->|"redo / WAL<br/>records only"| L(Log tier<br/>quorum commit)
    L -->|"replay into<br/>page versions"| PS(Page servers<br/>or storage nodes)
    W -->|"page read<br/>on cache miss"| PS
    R(Reader compute<br/>same storage) -->|"page read"| PS
    L -->|"log stream to<br/>invalidate cache"| R
    PS --> OS(Object or blob<br/>storage, backups)

    class W,R io
    class L mathOp
    class PS train
    class OS base
```

The four production designs differ in where the log quorum lives and what holds the pages:

| System | Log durability | Page storage | Limits and numbers |
|--------|----------------|--------------|--------------------|
| Amazon Aurora (MySQL, PostgreSQL) | 6 copies across 3 AZs in 10 GB protection groups; write quorum 4 of 6, read quorum 3 of 6 | Same storage nodes apply redo and coalesce pages in the background | Cluster volume up to 256 TiB on supported engine versions; up to 15 readers share the volume |
| Neon (PostgreSQL) | Safekeepers replicate WAL with Paxos; commit when a quorum acknowledges | Pageserver materializes page versions from base pages plus WAL, backed by object storage | Compute suspends after 5 minutes idle by default and resumes in a few hundred ms |
| Google AlloyDB (PostgreSQL) | WAL written to a regional, multi-zone storage layer | Storage layer replays WAL into blocks (Google's 2022 post calls this the log processing service) | Read pools up to 20 nodes; HA primary is an active and a standby node in two zones |
| Azure SQL Hyperscale (SQL Server) | Separate log service; log pushed to Azure Storage, no log truncation needed | Page servers, each covering up to 128 GB, with SSD caches (RBPEX) and a redundant replica | Database up to 128 TB; up to 4 HA replicas and 30 named replicas |

Hyperscale descends from Microsoft's Socrates paper (SIGMOD 2019), which split the log, the pages, and the compute into separate services. Aurora's split is coarser: its storage nodes are both the log quorum and the page store.

**Why it is fast to write.** A MySQL primary with a mirrored replica writes redo, binlog, the data page, the double-write copy, and metadata, and each of those crosses the network to the mirror. Aurora sends redo records only, and the paper reports 7.7x fewer I/Os per transaction than mirrored MySQL on the same benchmark. Checkpoints and the double-write buffer disappear from the compute node, because a torn page cannot happen when the compute node never writes pages.

**Why it is fast to scale and recover.** A reader shares the volume, so adding one copies no data; it only applies the log stream to pages already in its own cache. Crash recovery no longer replays from the last checkpoint on the compute node, because storage applies redo continuously; a restarted writer opens with an empty cache and is accepting writes in seconds.

**Branching and scale to zero.** Because the page store keeps every page version keyed by LSN, a point in history is just `(timeline, LSN)`. Neon creates a branch as a pointer to that point, copy-on-write, so a branch of a 500 GB database takes seconds, not a 500 GB copy, and the branch costs storage only for pages it later changes. The same property lets compute be stateless: it can be stopped when idle and started on the next connection, paying a cold cache instead of a restore.

**What it costs.** Every buffer-pool miss is now a network round trip to a page server (hundreds of microseconds to a few milliseconds) instead of a local NVMe read (around 100 microseconds), so a working set that spills out of cache hurts more than on local disk. Commit latency includes a cross-AZ quorum write. And the storage tier is a managed service you cannot tune: no filesystem, no `fsync` knob, and per-I/O billing (Aurora Standard) that can exceed instance cost, which is why Aurora offers I/O-Optimized for clusters where I/O is 25% or more of spend.

---

## 5. Architecture Diagrams

**B+Tree Engine (PostgreSQL heap + index):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CQ([Client read]) --> BP["Buffer Pool<br/>shared_buffers<br/>25% RAM, 8KB pages"]
    BP -->|"cache hit"| ROWS([Rows returned])
    BP -->|"cache miss"| DIO["Disk I/O<br/>heap or index file"]
    DIO --> ROWS
    CW([Client write]) -->|"changes page"| BP
    CW -->|"log record,<br/>fsync at commit"| WAL1["WAL<br/>Write-Ahead Log<br/>pg_wal/, sequential"]

    class CQ,CW,ROWS io
    class BP base
    class DIO io
    class WAL1 train
```

A read that hits the 25%-RAM buffer pool needs no disk I/O; a miss first loads the page from the heap or index file. The WAL is on the write path only: a write changes the page in the buffer pool, and its log record is fsynced at commit.

**LSM-Tree Engine (RocksDB):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CW([Client WRITE]) --> WAL2["WAL<br/>Commit Log, durability"]
    WAL2 --> MT3["MemTable<br/>skiplist, ~64MB"]
    MT3 -->|"flush when full"| L0b["L0 SSTables<br/>4-8 files, may overlap"]
    L0b -->|"compaction"| L1b["L1 SSTables<br/>about the size of L0, no overlap"]
    L1b -->|"compaction"| L2b["L2, L3... SSTables<br/>each level 10x previous"]

    class CW io
    class WAL2,MT3 train
    class L0b,L1b,L2b frozen
```

Every write is durable in the WAL before it lands in the ~64MB in-memory MemTable; once full, data cascades through L0 into L1, L2 and beyond, each level from L2 on roughly 10x the size of the one before.

---

## 6. How It Works — Detailed Mechanics

### B+Tree Page Split

<!-- clip btree-split -->

```
Before insert (page full):
[10, 20, 30, 40, 50]

After insert of 35 (page split):
Parent: [... 30 ...]
         /       \
[10,20,30]    [35,40,50]

Cost:
- Write new sibling page
- Write updated parent page (pointer addition)
- In-memory: O(log n) to find insertion point
- Disk: 2-3 additional page writes for split
```

### LSM Bloom Filter

Each SSTable has a bloom filter (typically 10 bits/key, ~1% false positive rate):

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    K([Read key K]) --> MT4{"In MemTable?"}
    MT4 -->|"found"| R1([Return value])
    MT4 -->|"not found"| BF{"L0 bloom filter"}
    BF -->|"NO — no false<br/>negatives"| Skip["Skip SSTable<br/>zero I/O"]
    BF -->|"YES — ~1%<br/>false positive"| Search["Search SSTable<br/>1 disk I/O"]
    BF -->|"L0 exhausted"| L1d["L1+: binary search<br/>bloom filter by key range"]
    Skip -.->|"next L0 file"| BF
    Search --> R2([Return value])
    L1d --> CheckFile["Check matching file"]
    CheckFile --> R3([Return value])

    class K,R1,R2,R3 io
    class MT4 train
    class BF mathOp
    class Skip train
    class Search io
    class L1d,CheckFile frozen
```

<!-- clip lsm-read-skips-files -->

Without bloom filters: O(levels) SSTable reads per lookup.
With bloom filters: O(1) SSTable reads with 99% probability.

**In plain terms.** The "10 bits/key, ~1% false positive" pairing is one formula evaluated once:
`FPR = (1 - e^(-kn/m))^k`. Read it as "the chance that all `k` hash positions for a key you never
inserted happen to already be set by other keys." Everything about a bloom filter — its size, its
error rate, why it never has false negatives — falls out of that sentence.

| Symbol | What it is |
|--------|------------|
| `m` | Bits in the filter's bit array |
| `n` | Keys inserted into it |
| `m/n` | Bits per key. The only knob that really matters. RocksDB default 10 |
| `k` | Hash functions. Each key sets `k` bits; a lookup checks the same `k` bits |
| `e^(-kn/m)` | Probability one specific bit is still 0 after inserting all `n` keys |
| `1 - e^(-kn/m)` | Probability one specific bit IS set. Raised to `k` = all `k` bits set by chance |

**Walk one example.** Start at the default `m/n = 10`, with the optimal `k = (m/n) x ln2 = 6.93`,
rounded to 7:

```
  kn/m       = 7 / 10 = 0.7
  e^(-0.7)   = 0.4966        <- chance a given bit is still 0
  1 - 0.4966 = 0.5034        <- chance a given bit is set
  0.5034 ^ 7 = 0.00819       <- all 7 positions set by accident

  FPR = 0.82%   -> the quoted "~1% false positive rate"
```

Note that the optimal `k` leaves the array almost exactly half full (0.5034). That is not a
coincidence — it is what maximizing entropy per bit looks like, and it is a fast sanity check on
any bloom filter sizing.

Now sweep both knobs. Bits per key first, each at its own optimal `k`:

```
  bits/key   optimal k   FPR         memory for 1 billion keys
      4          3       14.69%          0.47 GB
      8          6        2.16%          0.93 GB
     10          7        0.82%          1.16 GB
     16         11        0.046%         1.86 GB
     20         14        0.0067%        2.33 GB
```

Every extra bit per key cuts the error rate by about 1.6x, so going 10 -> 16 bits/key buys
`1.6^6 = 17x` fewer false positives for 0.70 GB more RAM per billion keys. That is a very cheap
exchange, which is why nobody ships a 4-bit filter. Now hold `m/n = 10` and vary `k` alone:

```
  k       FPR
   1     9.52%      too few probes -- one accidental collision is enough
   3     1.74%
   5     0.94%
   7     0.82%      <- optimum
   9     0.91%
  11     1.17%      too many probes -- the array saturates, every bit is set
```

The curve has a genuine minimum: too few hashes and one collision fools you, too many and you
fill the array so densely that every lookup matches. `k = (m/n) x ln2` is where those two
failures balance.

**Why there are no false negatives, ever.** Inserting a key only ever flips bits from 0 to 1;
nothing is ever cleared. So if a key was inserted, its `k` bits are all 1 by construction and the
filter must say "maybe." A "no" is therefore always the truth — which is precisely what the read
path needs: a `NO` lets the engine skip the SSTable with zero I/O and no correctness risk, while
a `YES` merely costs one wasted disk read 0.82% of the time.

### WAL Crash Recovery

```mermaid
timeline
    title WAL Crash Recovery Timeline
    section Before Crash
        T1 : Checkpoint — dirty pages flushed
        T2 : Transaction A begins
        T3 : Transaction B begins
        T4 : Transaction A commits, WAL fsync'd
        T5 : Transaction B modifies pages
        T6 : CRASH — before B commits
    section Recovery
        Step 1 : Find last checkpoint, T1
        Step 2 : Replay WAL, T1 to T6
        Step 3 : Redo Transaction A, committed
        Step 4 : Rollback Transaction B, no commit record
```

**Result:** the database ends up consistent as of T4 — Transaction A's changes are redone because its commit record reached the WAL, while Transaction B's are rolled back because it never committed.

<!-- clip log-first-crash-replay -->

### Double-Write Buffer (InnoDB)

Protects against torn pages (partial 16KB write during crash):

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph without["Without Double-Write"]
        W1(["Page write<br/>OS 4KB chunks"]) --> W2{"Crash<br/>mid-write?"}
        W2 -->|"yes"| W3["Partial page<br/>corrupted, unrecoverable"]
        W2 -->|"no"| W4([Write completes])
    end

    subgraph withdw["With Double-Write (innodb_doublewrite=ON)"]
        D1(["1. Write to DW buffer<br/>sequential"]) --> D2["2. fsync"]
        D2 --> D3["3. Write to<br/>actual location"]
        D3 --> D4{"Crash after 1,<br/>before 3?"}
        D4 -->|"yes"| D5["Recover from<br/>DW buffer"]
        D4 -->|"no"| D6([Write completes])
    end

    class W1,D1 req
    class W2,D4 mathOp
    class W3 lossN
    class W4,D6 train
    class D2,D3 base
    class D5 train
```

<!-- clip torn-page-two-copies -->

Without the buffer, a crash mid-write can corrupt a page beyond recovery; with it enabled, InnoDB replays the last-known-good copy from the sequential double-write area, at a cost of roughly 5-10% write throughput.

---

## 7. Real-World Examples

- **PostgreSQL** uses heap files (unordered row storage) + B+tree indexes. Primary key is not the physical storage order (unlike InnoDB). Requires VACUUM to reclaim dead tuples.
- **InnoDB** (MySQL): clustered B+tree index — the primary key IS the physical storage order. Secondary indexes store the PK value as the row locator.
- **RocksDB**: LSM-tree, used by TiKV, MyRocks (MySQL engine), Kafka Streams and Flink state stores. CockroachDB started on RocksDB and replaced it with Pebble, a Go reimplementation of the same design, so it could evolve the engine in-tree; its unit of distribution is a range of up to 512 MiB. Cassandra is *not* a RocksDB user despite also being an LSM store — it ships its own SSTable engine (BigTable-derived, with the trie-indexed BTI format added in 5.0).
- **LMDB**: Copy-on-write B+tree. Used by OpenLDAP, some embedded applications. Lock-free reads, single-writer constraint.
- **ClickHouse**: MergeTree family — columnar LSM variant. Each part is immutable; background merge compacts parts.
- **Amazon Aurora**: InnoDB and PostgreSQL engines with the page writer removed. The writer ships redo to six storage copies across three AZs and commits on 4 of 6; up to 15 readers share the same volume.
- **Neon**: unmodified PostgreSQL compute over safekeepers (Paxos WAL quorum) and a pageserver backed by object storage; branching is a pointer to `(timeline, LSN)`, and Databricks acquired the company in 2025.

### Engine migrations and what drove them

Three public migrations show the engine choice as a cost line, not a preference.

| Company | From | To | Engine property that drove it | Published result |
|---|---|---|---|---|
| Facebook (UDB, the social-graph MySQL tier) | InnoDB, compressed | MyRocks (RocksDB under MySQL) | A B+tree leaves pages partly empty after splits and compresses per page. An LSM writes full, sorted, compressed SSTables | 2016 blog: storage cut by half for the same data. VLDB 2020 paper: instance size reduced by 62.3% for UDB data sets |
| Uber (2016) | PostgreSQL | MySQL (InnoDB) | PostgreSQL indexes point at the physical tuple (`ctid`), so an update that writes a new tuple version also writes a new entry in every index. InnoDB secondary indexes store the primary key and change only when an indexed column changes | Uber's "Why Uber Engineering Switched from Postgres to MySQL" names this write amplification, plus the physical WAL it puts on the replication stream |
| Discord (2022) | Apache Cassandra, 177 nodes | ScyllaDB, 72 nodes | Same LSM data model and CQL. Cassandra's JVM garbage-collection pauses and compaction backlog drove the tail latency. ScyllaDB is a C++ shard-per-core rewrite | 177 to 72 nodes for the trillions-of-messages cluster, with lower p99 read and write latency |

Two lessons follow. First, the engine you pick sets a ratio, not a constant: MyRocks traded more
CPU and read work for half the flash, which paid off because flash was the binding cost for UDB.
Second, the Uber case is mostly fixed in modern PostgreSQL by heap-only tuple (HOT) updates. When
no indexed column changes and the new version fits on the same page, PostgreSQL skips the index
writes. A `fillfactor` below 100 on a hot, update-heavy table leaves the free space HOT needs. Watch
`n_tup_hot_upd / n_tup_upd` in `pg_stat_user_tables`: a ratio near zero on an update-heavy table is
the Uber problem in your own system.

---

## 8. Tradeoffs

| Storage Engine | Write Speed | Read Speed | Compression | Space | Recovery | Best For |
|---------------|-------------|------------|-------------|-------|----------|---------|
| B+tree (PostgreSQL) | Medium | Fast | Low | Medium | Fast | OLTP reads |
| B+tree (InnoDB) | Medium | Fast | Low | Medium | Fast | OLTP mixed |
| LSM (RocksDB) | Fast | Medium | High | Low | Medium | Write-heavy |
| Columnar (ClickHouse) | Slow (batch) | Very Fast | Very High | Low | Medium | Analytics |
| CoW B+tree (LMDB) | Slow (single writer) | Fast | Low | Medium | Instant | Read-heavy embedded |
| Disaggregated (Aurora, Neon) | Fast (log only), cross-AZ quorum per commit | Fast on cache hit, network on miss | Engine-dependent | Shared by all replicas | Seconds (storage applies log) | Managed OLTP with elastic replicas |

### The three amplifications

The RUM conjecture (Athanassoulis et al., EDBT 2016) states that an access method can reduce two of
read overhead, update overhead and memory (space) overhead, and pays for it with the third. Every
row of the table above is one point on that triangle.

| Engine | Read amplification (point lookup) | Write amplification | Space amplification |
|---|---|---|---|
| B+tree, in place (InnoDB) | 1 root-to-leaf path, 3-4 pages, upper levels cached | ~1-3x, plus the redo log and doublewrite copy | Pages ~69% full on average under random inserts, because splits leave two half-full pages |
| B+tree, heap + indexes (PostgreSQL) | Index path plus one heap page | New tuple version per update, plus one entry per index unless HOT applies | Dead tuples until VACUUM, so bloat tracks update rate |
| LSM, leveled (RocksDB default) | One file per level in the worst case. Bloom filters skip most of them | Often above 10x, since each level rewrites data on the way down | About 1.11x: ~90% of data lives in the last level, so obsolete versions above it are at most ~10% |
| LSM, size-tiered or universal | Several overlapping runs per tier | Lower than leveled | Up to ~2x during a full merge, which needs free space equal to the data being merged |
| Columnar parts (ClickHouse) | Poor for one row: one granule per column touched | One write per part, then merges | Lowest of all: per-column codecs on sorted data |
| Copy-on-write B+tree (LMDB) | Same as B+tree, no locks | Full root-to-leaf path copied per commit | Freed pages are reused only after the oldest reader ends |

The column that interviewers probe is the one the workload pays most for. An ingest pipeline that
writes 100 MB/s into leveled RocksDB at 10x write amplification writes about 1 GB/s to the SSD,
roughly 86 TB a day, so SSD endurance (drive writes per day) becomes the capacity limit before CPU
does. A read-heavy catalog on the same engine wastes that write budget for no gain.

---

## 9. When to Use / When NOT to Use

**B+tree**: Use for OLTP with mixed read/write workloads, range queries, frequent point lookups. Do not use for write-heavy append-only workloads.

**LSM-tree**: Use for write-heavy workloads (time-series, log ingestion, NoSQL stores), good compression needed, sequential writes dominate. Do not use for read-heavy random-access OLTP.

**Columnar**: Use for analytics, aggregation queries on large datasets, OLAP workloads. Do not use for OLTP point lookups or frequent updates.

**Disaggregated storage (Aurora, Neon, AlloyDB, Hyperscale)**: Use for managed OLTP that needs fast replica creation, storage that grows without resharding, branching, or scale to zero. Do not use when the working set is far larger than compute memory and latency must stay at local-NVMe levels, or when per-I/O billing makes a write-heavy workload cost more than self-managed disks.

**In-memory**: Use for cache layers, session stores, leaderboards. Do not use as primary store without WAL/persistence for durability requirements.

### Decision table by workload

| Workload signal | Choose | Why | Do NOT choose |
|---|---|---|---|
| OLTP, reads outnumber writes 5:1 or more, range scans on the key | B+tree (PostgreSQL, InnoDB) | One root-to-leaf path per lookup, ordered leaves for ranges | LSM: you pay compaction for writes you do not have |
| Sustained ingest above what one B+tree node absorbs, mostly appends or blind writes | LSM (RocksDB, Cassandra, ScyllaDB) | Sequential flushes, no read before write | B+tree with random keys: page splits and random I/O at every insert |
| Flash is the dominant cost and the data compresses well | LSM, leveled | ~1.11x space amplification and full-block compression | Uncompressed B+tree: half-empty pages after splits |
| Aggregations over billions of rows, few columns per query | Columnar (ClickHouse, DuckDB, Parquet) | Reads only the columns named, vectorized scans | Any row store: it reads every column of every row |
| Embedded, read-mostly, many reader processes | Copy-on-write B+tree (LMDB) | Lock-free readers on a memory-mapped file | LMDB for write-heavy work: one writer at a time |
| Update-heavy rows with many secondary indexes on PostgreSQL | Keep PostgreSQL, tune for HOT (`fillfactor` 70-90, fewer indexes on hot columns) | Avoids the per-index write on each update | A migration to another engine before the HOT ratio is measured |
| Managed OLTP that must add read replicas in minutes or branch databases | Disaggregated (Aurora, Neon) | Replicas share one storage volume, so no data copy | Disaggregated when the working set far exceeds memory and every miss crosses the network |

Two questions settle most choices before any benchmark: what is the read-to-write ratio at peak,
and which resource (SSD endurance, disk space, memory, CPU) runs out first. Then benchmark the
candidate on production-shaped data for long enough to reach steady-state compaction or bloat.
A 10-minute LSM benchmark measures an empty L0, not the engine you will run in month six.

---

## 10. Common Pitfalls

**Pitfall 1: LSM read amplification in production**
A team using Cassandra (LSM) noticed p99 read latency spiking to 500ms. Root cause: unmerged SSTables accumulated during write bursts, so a read that a healthy ring answers from one or two files had to consult twenty. Fix in Cassandra: raise the compaction throughput budget (`compaction_throughput` in `cassandra.yaml`, and `concurrent_compactors`) so merging keeps pace with ingest, and watch `nodetool tablestats` for the SSTable count per table. In RocksDB the equivalent knob is `level0_file_num_compaction_trigger` (default 4) — do not carry the RocksDB parameter names into a Cassandra config, they do not exist there.

**Pitfall 2: WAL fsync misconfiguration**
A team set `innodb_flush_log_at_trx_commit=0` for performance. During a database server crash, they lost 1 second of transactions. This setting means WAL is only flushed to disk once per second, not per commit. Correct setting for full ACID durability: `innodb_flush_log_at_trx_commit=1`.

**Pitfall 3: Buffer pool too small causing thrashing**
Production PostgreSQL with 64GB RAM but `shared_buffers=128MB` (default). Hot pages were evicted constantly. Simple fix: set `shared_buffers=16GB`. Cache hit rate went from 60% to 99%, query latency dropped 10x.

**Pitfall 4: B+tree page fill factor too high**
An application keyed on UUID v4 inserted at random positions throughout the index rather than appending at one end, so every full leaf page anywhere in the tree could split at any moment. Fix: set `FILLFACTOR=70` on the index to leave 30% free space, reducing split frequency. The better fix is to remove the randomness: UUIDv7 (standardised in RFC 9562) and ULID both prefix a millisecond timestamp, so new keys cluster at the right-hand edge of the tree, where splits are cheap and the hot pages stay in cache.

**Pitfall 5: LSM compaction falling behind**
Write throughput exceeded compaction throughput → L0 files accumulate → read latency degrades → reads trigger more compaction → positive feedback loop. Fix: throttle ingestion rate, raise the compaction budget (`compaction_throughput` in Cassandra's `cassandra.yaml`), and add compaction threads (`concurrent_compactors` in Cassandra, `max_background_jobs` in RocksDB).

**Pitfall 6: Torn page without double-write buffer**
Team disabled InnoDB double-write buffer (`innodb_doublewrite=OFF`) for 10% write performance gain. After power failure, several 16KB pages had only their first 4KB written. The pages were unreadable — not even crash recovery could fix them. The team had to restore from backup (4 hours of data loss). Keep double-write enabled unless the storage stack guarantees atomic 16KB writes; power-loss protection on the SSD alone does not.

---

## 11. Technologies & Tools

| Tool | Storage Engine | Type | Use Case |
|------|---------------|------|---------|
| PostgreSQL | Heap + B+tree | Row | OLTP, HTAP |
| MySQL/InnoDB | Clustered B+tree | Row | OLTP |
| SQLite | B+tree | Row | Embedded |
| RocksDB | LSM-tree | Row | KV store, embedded NoSQL |
| LevelDB | LSM-tree | Row | Embedded KV |
| LMDB | CoW B+tree | Row | Embedded, read-heavy |
| Cassandra | LSM (SSTables) | Wide-column | Write-heavy distributed |
| ClickHouse | MergeTree | Columnar | Analytics |
| Apache Parquet | Columnar | Columnar | Data lake analytics |
| WiredTiger | B-tree | Row | MongoDB default engine |
| Amazon Aurora | Log-structured shared storage, 6-way quorum | Row | Managed MySQL/PostgreSQL OLTP |
| Neon | Safekeepers + pageserver over object storage | Row | Serverless PostgreSQL, branching |
| AlloyDB | Disaggregated regional storage + columnar engine | Row + in-memory columnar | Managed PostgreSQL OLTP/HTAP |
| Azure SQL Hyperscale | Log service + page servers (128 GB each) | Row | SQL Server up to 128 TB |

---

## 12. Interview Questions with Answers

**Q: Why does InnoDB use a clustered index and what is the impact on secondary indexes?**
**Short:** InnoDB stores rows in primary-key order, so every secondary index lookup costs an extra clustered-index traversal.

InnoDB's primary key IS the B+tree — rows are physically stored in primary key order within leaf nodes. This makes primary key lookups require only one B+tree traversal. Secondary indexes store the primary key value as the row locator, not the physical row address. A secondary index lookup requires two B+tree traversals: first through the secondary index to get the PK, then through the clustered index (primary) to get the full row. This "double lookup" costs an extra I/O per secondary index scan if the data is not in the buffer pool.

**Q: Why can the same query run slower on Aurora or Neon than on PostgreSQL with local NVMe?**
**Short:** On disaggregated storage every buffer-pool miss is a network page read from a storage service, so a working set that spills out of cache costs far more than on local disk.

The compute node of a disaggregated engine has no data files. When a page is not in its buffer pool (or a local cache tier), it asks a page server or storage node, which may itself have to apply pending log records before it can answer. That round trip costs hundreds of microseconds to a few milliseconds, against roughly 100 microseconds for a local NVMe read, so a scan or an index walk that misses cache can be several times slower. Commits also pay a cross-AZ quorum write (4 of 6 copies on Aurora, a safekeeper quorum on Neon). The fix is to size compute memory to the working set and watch the cache hit ratio more closely than on a self-managed server; for heavy analytical scans, use a columnar copy (AlloyDB's columnar engine, or a zero-ETL replica) instead of reading row pages over the network. Neon adds one more case: a compute that scaled to zero restarts with an empty cache, so the first queries after resume are the slowest.

**Q: Walk me through a write operation in RocksDB from application to durable storage.**
**Short:** A RocksDB write hits the WAL and MemTable before acknowledgment, then flushes and compacts into SSTables later.

(1) Write is appended to the WAL file synchronously (ensures durability). (2) Write is inserted into the MemTable (an in-memory skip list, ordered by key). (3) Write is acknowledged to the application. (4) When MemTable reaches ~64MB, it becomes immutable and a new MemTable opens. (5) Background thread flushes the immutable MemTable to an SSTable on disk (L0 file). (6) Background compaction merges L0 SSTables into L1, L1 into L2, etc. Each merge step produces larger, sorted, de-duplicated SSTables.

**Q: How does WAL enable point-in-time recovery?**
**Short:** PITR replays archived WAL forward from a base backup, using per-page LSNs to skip already-applied records.

The WAL is an append-only sequence of all changes ever made to the database. By archiving WAL segments continuously (`archive_command` or `archive_library`, WAL-G, pgBackRest), you accumulate a complete change log. To recover to time T: start from the last base backup before T, replay archived WAL segments one by one until reaching T. Replay is idempotent because every page carries the LSN of the last WAL record applied to it: redo compares its own LSN against the page's and skips the record if the page is already at or past it. That is why a crash *during* recovery is safe — recovery simply restarts from the checkpoint and re-skips whatever it had already applied. PostgreSQL WAL segments are 16MB each by default.

**Q: What is write amplification in LSM-trees and how do you minimize it?**
**Short:** Write amplification measures disk bytes written per application byte, reduced with larger SSTables or tiered compaction.

Write amplification (WA) = bytes written to disk / bytes written by application. In Leveled Compaction (LCS), data moves through multiple levels: L0→L1→L2→L3. Each level-crossing rewrites the data. WA = sum over levels of (level_ratio), typically 10-30x. Minimization strategies: (1) Increase SSTable sizes (fewer compaction events). (2) Use Size-Tiered Compaction (STCS) which has lower WA (~10x) at cost of space amplification. (3) Tune `level0_file_num_compaction_trigger` to reduce premature compaction. (4) Separate large values from keys with RocksDB's integrated BlobDB (`enable_blob_files`), so compaction rewrites only keys and small blob pointers instead of the full values.

**Q: Explain the difference between B+tree and LSM-tree for a workload with 10,000 writes/second and 100 reads/second.**
**Short:** LSM-trees convert random writes into sequential ones, making them better suited to write-heavy workloads than B+trees.

With 10K writes/sec, B+tree suffers because each write potentially causes random I/O (page lookup + possible split + WAL write). This generates high IOPS demand. LSM-tree converts random writes to sequential writes (WAL + MemTable), dramatically reducing IOPS at the cost of read amplification. For this write-heavy, read-light workload, LSM-tree is superior — it can sustain higher write throughput on the same hardware. Use RocksDB, Cassandra, or similar LSM-based systems. For 100 reads/sec with bloom filters, read latency is acceptable even with 2-3 SSTable checks per read.

**Q: How does the buffer pool handle dirty pages and when does it flush them to disk?**
**Short:** Checkpoints, background writers, and LRU eviction flush dirty pages, not the committing transaction itself.

Dirty pages are flushed by four mechanisms, none of which is the committing transaction itself. (1) Checkpoint process — periodically flushes all dirty pages to disk and advances the checkpoint LSN in WAL (default `checkpoint_timeout` = 5min in PostgreSQL). (2) Background writers — bgwriter in PostgreSQL continuously flushes least-recently-used dirty pages to avoid checkpoint I/O spikes. (3) LRU eviction — when a clean page is needed but buffer pool is full, evict the LRU page; if it's dirty, flush it first. (4) explicit CHECKPOINT command.

**Q: What is a page cache and how does it differ from the buffer pool?**
**Short:** The OS page cache holds file blocks while the database buffer pool holds database pages, causing double buffering.

The OS page cache caches file system blocks. The database buffer pool caches database pages. When a database has its own buffer pool (PostgreSQL, InnoDB), data can be cached twice: once in the buffer pool and once in the OS page cache — "double buffering." PostgreSQL protects its own buffer pool from large scans with a ring buffer strategy rather than by managing the OS cache: a sequential scan of a table larger than a quarter of `shared_buffers` is confined to a 256KB ring of buffers that it recycles, so a one-off scan of a 500GB table cannot evict the hot working set. It does not try to control the OS page cache at all. `effective_cache_size` in PostgreSQL tells the query planner how much OS cache is available without actually allocating it.

**Q: Explain Copy-on-Write trees and their advantage for MVCC.**
**Short:** Copy-on-write trees let readers traverse a fixed snapshot root locklessly, at the cost of a single-writer restriction.

In CoW trees (LMDB; ZFS and Btrfs use the same idea for filesystem metadata), every write creates a new version of the modified path from root to the changed leaf — the old path remains unchanged. Readers take a pointer to the root at their snapshot time and traverse it locklessly, never seeing any in-progress write. This enables true lock-free reads: no latches, no shared memory contention, no MVCC garbage to collect. The downside: LMDB allows only one writer at a time (writer takes a file-level lock), and write amplification is proportional to tree height (typically 3-4 pages copied per write vs LSM's sequential write).

**Q: What is tombstone accumulation in LSM-trees and how does it affect performance?**
**Short:** LSM tombstones must be checked and skipped on every read until compaction removes them, degrading read latency.

A delete in an LSM-tree writes a tombstone marker (a special delete record). The original row may still exist in older SSTables. During reads, the system must check all SSTables, find the tombstone, and skip the row — increasing read amplification. Tombstones are only removed during compaction when all SSTables containing the original row have been merged, and only after `gc_grace_seconds` (default 864000, 10 days) has passed, so a replica that missed the delete can still learn it during repair. In Cassandra with heavy deletes and slow compaction, tombstone count can reach millions, degrading read latency from <5ms to >500ms. Fix: tune `tombstone_compaction_interval`, use TTL-based expiry instead of explicit deletes, use TWCS with time-based data.

**Q: How does RocksDB's bloom filter reduce read amplification?**
**Short:** A per-SSTable bloom filter skips files that definitely lack a key, cutting reads to one or two files per lookup.

Each SSTable has a per-file Bloom filter (typically 10 bits/key, ~1% false positive rate). For a read: (1) Check MemTable — exact. (2) For each SSTable (newest to oldest), check bloom filter first. Filter says NO → SSTable definitely does not have the key (skip — no I/O). Filter says YES → search the SSTable (1% chance of false positive — one extra I/O). Net effect: instead of reading N SSTable files, only ~1-2 SSTable files are read per key lookup. Memory cost: ~10 bits/key × number of keys.

**Q: Compare the recovery times for B+tree vs LSM-tree engines after a crash.**
**Short:** LSM-trees typically recover faster than B+trees because they only replay the small unflushed MemTable's WAL.

B+tree recovery (PostgreSQL/InnoDB): Replay WAL from last checkpoint. Checkpoint interval = 5min default. WAL at 100MB/sec for 5min = 30GB WAL to replay in worst case. Recovery takes seconds to minutes depending on WAL size and replay speed. LSM-tree recovery (RocksDB): Replay WAL for only the MemTable contents (since last flush). MemTable flush happens every ~64MB. WAL to replay is much smaller. Recovery typically takes < 1 second for small MemTables. However, opening an LSM database requires reading all SSTable metadata files, which can take several seconds for large databases.

**Q: What does "the log is the database" mean in Aurora, and what quorum makes a commit durable?**
**Short:** Aurora's writer ships only redo records to six storage copies across three AZs and commits on 4 of 6 acks; storage nodes build pages from the log, so pages never cross the network.

In a mirrored MySQL setup the primary writes redo, binlog, data pages, the double-write copy, and metadata, and each write also goes to the mirror. Aurora removes page writes from the compute node: the writer sends redo records only, to six copies of each 10 GB protection group spread two per AZ across three AZs. A write is durable when 4 of 6 acknowledge, and a read quorum is 3 of 6, so the volume survives losing a whole AZ plus one more node for reads, and a whole AZ for writes. Storage nodes apply redo to their pages in the background and serve page reads on demand. The SIGMOD 2017 paper reports 7.7x fewer I/Os per transaction than mirrored MySQL. Consequences: no checkpoint or double-write buffer on the writer, crash recovery in seconds because storage already applied the log, readers that share the volume instead of copying it (up to 15), and a cluster volume up to 256 TiB on supported versions. It does not scale writes: there is still one writer per cluster.

**Q: How do Neon branches and scale to zero work on top of PostgreSQL?**
**Short:** Neon's pageserver keeps every page version keyed by LSN, so a branch is a copy-on-write pointer to (timeline, LSN), and stateless compute can stop after 5 idle minutes.

Neon runs standard PostgreSQL as compute but redirects its storage. WAL goes to safekeepers, which replicate it with Paxos and acknowledge a commit when a quorum has it. The pageserver consumes that WAL and materializes page versions from base images plus WAL, keeping its long-term history in object storage. Because every past page version is addressable by LSN, creating a branch copies no data: the new timeline points at a parent timeline and LSN, and only pages it later modifies take new storage, so a branch of a 500 GB database takes seconds and costs almost nothing until it diverges. The same design makes compute disposable. Neon suspends a compute after 5 minutes of inactivity by default and restarts it in a few hundred milliseconds on the next connection; computes above 16 CU stay always on, and paid plans can turn suspension off. The costs are a cold buffer pool after every resume and page reads over the network, which is why latency-sensitive production branches usually disable scale to zero.

**Q: What is the doublewrite buffer in InnoDB and is it still needed on modern SSDs?**
**Short:** The doublewrite buffer prevents torn 16KB InnoDB pages, and it is safe to disable only when the storage stack guarantees atomic 16KB writes.

The doublewrite buffer is a sequential area where InnoDB writes pages before it writes them to their actual locations (since MySQL 8.0.20 it lives in separate `#ib_*.dblwr` files, not the system tablespace). This prevents torn pages: if a crash occurs during the 16KB page write, InnoDB recovers the page from the doublewrite buffer. Power-loss protection (PLP) capacitors on enterprise SSDs only guarantee that writes the drive has already accepted reach flash. They do not make a 16KB page write atomic: the host can lose power after the kernel has sent only some of the page's 4KB blocks. `innodb_doublewrite=OFF` is safe, and eliminates ~10% write overhead, only when the stack guarantees 16KB atomic writes, for example ZFS (copy-on-write, so a page is never half overwritten) or a device whose atomic write unit covers 16KB, used with `O_DIRECT`. `innodb_doublewrite=DETECT_ONLY` (MySQL 8.0.30 and later) writes only page metadata, so it detects a torn page without repairing it. On any other storage, consumer or enterprise, keep the doublewrite buffer on.

**Q: How does columnar storage achieve 10-100x compression compared to row storage?**
**Short:** Columnar storage compresses far better than row storage via delta, run-length, and dictionary encoding.

Columnar stores adjacent values of the same column together. Same-type data compresses dramatically: (1) Delta encoding for sorted numeric columns (timestamps, sequential IDs) — store deltas instead of full values. Example: [1000, 1001, 1002] → delta=[1000, 1, 1], fits in fewer bits. (2) RLE (Run-Length Encoding) for low-cardinality columns (e.g., country codes) — store [US×1000, UK×500]. (3) Dictionary encoding for string columns — map values to 2-byte integers. (4) Bit-packing for small integers. ClickHouse uses LZ4 on top of these encoding, achieving 10-100x compression on typical analytical data.

**Q: What is the role of the WAL sender and WAL receiver in PostgreSQL streaming replication?**
**Short:** The WAL sender streams WAL from the primary while the WAL receiver writes it to disk on the replica, where the startup process replays it.

The WAL sender is a backend process on the primary that continuously reads the WAL and streams WAL records to connected replicas. The WAL receiver is a process on the replica that receives WAL records and writes them to the replica's WAL. The startup process then replays them to update the replica's data files. This is physical replication: the replica applies the exact same byte changes as the primary. Recovery point: if the primary crashes, promote the replica (it has replayed all received WAL). Monitoring: `pg_stat_replication` on primary shows WAL sender lag per replica.

**Q: Explain the InnoDB redo log (circular) and why it has a size limit.**
**Short:** The InnoDB redo log is a circular buffer sized to balance write-burst absorption against longer crash recovery.

The redo log is a circular buffer: new records are appended at the write position, and records whose dirty pages have already been flushed are overwritten. If flushing falls behind, the write position catches the oldest still-needed record, and InnoDB must force a "sharp checkpoint" — an emergency flush of dirty pages — which is what a sudden I/O spike under steady write load usually is. The log lives in the `#innodb_redo` directory as a set of files InnoDB manages itself, sized by `innodb_redo_log_capacity` (default ~100MB, and resizable online without a restart). Sizing is a genuine tradeoff, not "bigger is better": a larger capacity absorbs write bursts and lets the flusher spread I/O out, but it also lengthens crash recovery, since recovery replays from the last checkpoint. Size it so the log holds well over an hour of peak redo generation — measure with `SHOW ENGINE INNODB STATUS` and watch `Log sequence number` advance — and let `innodb_dedicated_server=ON` pick it for you if the host runs nothing else.

<!-- clip redo-log-catches-its-tail -->

**Q: How do MVCC dead tuples cause table bloat in PostgreSQL?**
**Short:** Updates leave dead tuples behind under MVCC, and PostgreSQL only reclaims their space once VACUUM runs.

In PostgreSQL's MVCC, UPDATE = delete old version + insert new version. The old version (dead tuple) is marked with xmax = committing transaction's ID but remains physically in the heap until VACUUM reclaims it. Dead tuples consume disk space and increase heap scan cost. On a table with 100M rows and 10% update rate per day: after 30 days without VACUUM, 30M dead tuples accumulate. A sequential scan reads them all. VACUUM removes dead tuples by marking their space as reusable (doesn't return space to OS — that requires VACUUM FULL, which takes an exclusive lock). Auto-vacuum triggers when the dead tuple count exceeds `autovacuum_vacuum_threshold` (default 50) + `autovacuum_vacuum_scale_factor` (default 0.2) × table row count — so a 100M-row table waits for 20M dead tuples before autovacuum touches it (PostgreSQL 18 added `autovacuum_vacuum_max_threshold`, default 100M, which caps the threshold only on tables above ~500M rows), which is why large hot tables normally get a per-table `autovacuum_vacuum_scale_factor` of 0.01 or lower via `ALTER TABLE ... SET`.

<!-- clip vacuum-frees-dead-rows -->

**Q: What is the LSM tree's space amplification and how does leveled compaction reduce it?**
**Short:** Leveled compaction bounds space amplification near 1.1x by removing key overlap within a level, at higher write cost.

Space amplification = actual disk space / minimum space needed for data. Size-Tiered Compaction (STCS) has SA up to 2x because multiple overlapping SSTables can contain different versions of the same key. Leveled Compaction (LCS) limits SA to ~1.1x because within each level (L1+), there is no key overlap — at most two versions of a key exist simultaneously (one in Lk, one being written to Lk+1 during compaction). The tradeoff: LCS has higher write amplification (10-30x) because keys are rewritten across levels more frequently.

---

## 13. Best Practices

1. Size the buffer pool to fit the working set: `shared_buffers = 25% RAM` (PostgreSQL), `innodb_buffer_pool_size = 75% RAM` (InnoDB).
2. Monitor write amplification in RocksDB/Cassandra with `rocksdb.bytes.written` metric.
3. Use `FILLFACTOR=70-90` on B+tree indexes with heavy update patterns to reduce page splits.
4. Configure WAL durability explicitly: never set `fsync=off` in production; the default `synchronous_commit=on` is correct.
5. Keep the InnoDB double-write buffer on unless the storage stack guarantees atomic 16KB writes (for example ZFS); power-loss protection alone is not enough.
6. For LSM-based systems, tune compaction to stay ahead of write throughput — falling behind causes read latency spikes.
7. Choose primary key data types carefully: random UUIDs cause random B+tree inserts (cache thrashing); use sequential ULIDs or timestamp-prefixed IDs for insert-heavy workloads.
8. Monitor buffer pool hit rate: below 99% means the working set doesn't fit in memory — increase buffer pool or add RAM.

---

## 14. Case Study

**Scenario**: A fintech company's PostgreSQL database handling 5,000 transactions/second starts showing p99 write latency spiking from 5ms to 500ms every minute, exactly at checkpoint intervals.

**Diagnosis**:
```sql
-- Check checkpoint frequency and duration.
-- Checkpoint counters live in pg_stat_checkpointer, NOT pg_stat_bgwriter --
-- pg_stat_bgwriter now carries only background-writer columns.
SELECT num_timed, num_requested, num_done,
       round(write_time / nullif(num_done, 0)) AS avg_write_ms,
       buffers_written / nullif(num_done, 0)   AS avg_buffers
FROM pg_stat_checkpointer;
-- Result, 24 hours after a stats reset:
--         num_timed=0, num_requested=1440 (one checkpoint per minute),
--         avg_write_ms=28000 (each checkpoint writes for ~28 seconds),
--         avg_buffers=100000 (~800MB of dirty pages per checkpoint)

-- Check WAL configuration
SHOW max_wal_size; -- 1GB (the default; too small here, forcing frequent checkpoints)
SHOW checkpoint_completion_target; -- 0.5 -- someone lowered this from the 0.9
                                   -- default, compressing checkpoint I/O into
                                   -- the first 50% of each interval
```

**Root cause**: `max_wal_size=1GB` caused a checkpoint every 60 seconds. PostgreSQL starts one after `max_wal_size / (1 + checkpoint_completion_target)` of WAL, here 1GB / 1.5 = 683MB, and at this write rate (about 11.4MB/s) the cluster fills that long before `checkpoint_timeout` expires, so every checkpoint is `num_requested`, not `num_timed`. The overridden `checkpoint_completion_target=0.5` then crammed all that I/O into the first 30 seconds of each 60-second interval — a massive spike affecting query latency.

**Fix applied**:
```
max_wal_size = 16GB                # 16GB / 1.9 = 8.4GB of WAL, about 12.6 min: the timeout comes first
checkpoint_completion_target = 0.9 # Spread checkpoint I/O over 90% of interval
checkpoint_timeout = 10min         # Maximum time between checkpoints
```

**Result**: Checkpoint I/O spread over 9 minutes (vs 30 seconds), eliminating spikes. p99 write latency returned to 5-8ms consistently. Disk I/O bandwidth utilization smoothed from 100% bursts to steady 30%.

Key lesson: checkpoint tuning is one of the most impactful PostgreSQL performance levers, but it requires understanding the interaction between `max_wal_size`, `checkpoint_timeout`, and `checkpoint_completion_target`.

**See also:** [cs_fundamentals/file_systems_and_persistent_storage](../../cs_fundamentals/file_systems_and_persistent_storage/file_systems_and_persistent_storage.md) (the fsync, O_DIRECT and page-cache layer engines sit on) and [cs_fundamentals/spatial_and_persistent_data_structures](../../cs_fundamentals/spatial_and_persistent_data_structures/spatial_and_persistent_data_structures.md) (R-trees, write-optimized B^epsilon-trees and copy-on-write trees).
