# MySQL InnoDB Internals

> **Version anchor — December 2026.** **MySQL 9.7 LTS** (9.7.0 on 2026-04-21) is the current
> long-term-support line and, per the MySQL manual, "the final release line using the
> sequential versioning model." Innovation releases moved to **calendar versioning** at
> **26.7** (2026-07-28), and the newest Innovation release is **26.10** (2026-10-20); Oracle has announced that future LTS lines will use it too, but no CalVer LTS
> has shipped yet, so treat that half as forward-looking. CalVer is `YY.M` form, where `YY` is the year and `M` the scheduled
> release month with no leading zero: **26.7** is the July 2026 release, 27.7 would be
> July 2027. An LTS keeps its `YY.M` fixed for its whole lifecycle, and its patch
> releases change only the third number. The two tracks are otherwise unchanged: LTS gets bug and
> security fixes only, with 5 years premier plus 3 years extended support; Innovation
> gets new features, behaviour changes and deprecation removals, and is supported only
> until the next Innovation release. Everything in this module is InnoDB behaviour
> common to 8.4 LTS and later unless tagged inline like `[9.7]`.

> **See also:** [Logging, Recovery and Checkpointing](../logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) (the WAL rules, ARIES redo and undo, checkpoints and group commit).

## 1. Concept Overview

InnoDB is MySQL's default storage engine. It provides full ACID compliance, MVCC, row-level locking, foreign key enforcement, and crash recovery. Understanding InnoDB's internal architecture — especially its dual-log design, clustered index structure, and buffer pool mechanics — is essential for optimizing MySQL performance and diagnosing production issues.

---

## 2. Intuition

InnoDB's design philosophy: make writes durable and fast while enabling concurrent reads. Two logs serve distinct purposes: the redo log ensures crash recovery (what happened), the undo log enables MVCC and rollback (what it was before). The clustered index makes the primary key the physical data store — secondary indexes are just pointers back to the primary key.

- **Key insight**: The InnoDB buffer pool is the most important tuning parameter — it should hold the entire working set. Everything else flows from whether your data fits in memory.

---

## 3. Core Principles

### InnoDB Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph MEM["InnoDB Memory - RAM"]
        BP("Buffer Pool<br/>~75% of RAM")
        RLB("Redo Log Buffer<br/>64MB default")
        CB("Change Buffer<br/>off by default since 8.4")
    end

    subgraph DISK["InnoDB Disk"]
        TS("Tablespace Files<br/>*.ibd - data + PK index")
        RL("Redo log files<br/>32 files, circular")
        UL("Undo tablespaces<br/>undo_001, undo_002")
    end

    BP -.->|"flush dirty pages"| TS
    RLB -.->|"fsync on commit"| RL
    CB -.->|"merge on read or idle"| TS

    class BP,RLB,CB base
    class TS,RL,UL frozen
```
InnoDB splits its footprint into an in-memory tier (buffer pool, redo log buffer, change buffer) and a durable on-disk tier (tablespace files, circular redo log, undo log); the dotted edges are the background flush and merge paths that move data from memory to disk.

---

## 4. Types / Architectures / Strategies

### Clustered vs Secondary Indexes

InnoDB organizes all data in a clustered index (B+tree keyed on primary key):

```
Primary Key Clustered Index:
        [20 | 50]                    ← Internal node
       /         \
  [10,15,20]    [30,40,50]           ← Leaf nodes contain FULL ROW DATA
  (id=10, name=A, ..., email=X)

Secondary Index (on email column):
     [B@x.com | F@x.com]
    /                   \
[A@x.com,pk=10]     [G@x.com,pk=30]  ← Leaf nodes contain PK value
                                        (not the full row)
```

Secondary index lookup = two B+tree traversals:
1. Secondary index → get PK value
2. Clustered index → get full row (if not a covering index)

Implications:
- PRIMARY KEY should be small (INT vs UUID v4) — its size is duplicated in every secondary index leaf
- Natural clustered order (sequential PKs) avoids random insert fragmentation
- UUID v4 primary keys cause random B+tree inserts → ~80% buffer pool miss rate vs sequential PKs

### Redo Log vs Undo Log

**Redo Log** (32 files named `#ib_redo<N>` in the `#innodb_redo` directory, sized in total by `innodb_redo_log_capacity`):
- Circular buffer on disk
- Stores physical changes: "page N, offset O: change bytes X to Y"
- Purpose: crash recovery — replay redo log to restore committed changes
- Write path: changes written to redo log buffer in memory, flushed to disk on commit (`innodb_flush_log_at_trx_commit`)

**Undo Log**:
- Stores logical inverse operations: "row was: (id=1, balance=500)"
- Purpose: (1) ROLLBACK — apply undo records to revert changes. (2) MVCC — provide old row versions to readers
- Stored in two default undo tablespaces (`innodb_undo_001`, `innodb_undo_002`), truncated in the background by the purge threads

```
UPDATE accounts SET balance = 600 WHERE id = 1;
-- Redo log records: "page 42, slot 3: balance=600" (physical, for crash recovery)
-- Undo log records: "id=1 balance was 500" (logical, for rollback and MVCC readers)
```

### Binary Log vs Redo Log

Two completely separate logs with different purposes:

| Feature | Redo Log | Binary Log |
|---------|----------|------------|
| Format | Physical (page changes) | Logical (SQL statements or row events) |
| Scope | Per-InnoDB recovery | MySQL server level (all engines) |
| Purpose | Crash recovery | Replication, point-in-time recovery |
| Rotation | Circular (fixed size) | Sequential files (rotate by size/time) |
| Controlled by | `innodb_flush_log_at_trx_commit` | `sync_binlog` |

For full durability (ACID), both must be synced to disk on commit:
- `innodb_flush_log_at_trx_commit = 1` (sync redo log per commit)
- `sync_binlog = 1` (sync binary log per commit)

Both `=1` is slowest but safest. Common tradeoff: `innodb_flush_log_at_trx_commit = 2` with `sync_binlog = 0` (or a group size such as 100) for higher throughput, at the risk of about 1 second of commits on an OS crash or power loss.

### Change Buffer

When enabled, InnoDB defers writes to non-unique secondary index pages that are not in the buffer pool. Instead of loading the page from disk, it records the change in the change buffer. The buffered changes are merged later, when another read loads the index page into the buffer pool, or in the background when the server is nearly idle. This reduces random I/O for write-heavy workloads on spinning disks. Since MySQL 8.4, `innodb_change_buffering` defaults to `none` (it was `all` in 8.0), so a default install does not buffer changes; set it to `all` or `inserts` to turn the feature on. On SSD-backed servers the random read it saves is cheap, which is why the default changed.

Risk: a large change buffer after a restart means more disk I/O and slow disk-bound queries until the merge is done.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    W(["DML on non-unique<br/>secondary index"]) --> P{"Index page already<br/>in buffer pool?"}
    P -->|"Yes"| DIRECT("Update page<br/>directly in memory")
    P -->|"No"| CB("Record change in<br/>Change Buffer")
    CB -.->|"merge on read<br/>or idle time"| MERGE("Apply to index page<br/>on next load")
    CB -->|"restart with large<br/>backlog"| RISK(["Slow disk-bound<br/>queries while the<br/>merge runs"])

    class W io
    class P mathOp
    class DIRECT train
    class CB base
    class MERGE frozen
    class RISK lossN
```
A page not resident in the buffer pool gets its change deferred into the Change Buffer instead of triggering a random disk read; the deferred entries are merged lazily, which is exactly why an 8GB outstanding change buffer (see Real-World Examples) can slow disk-bound queries for 45 minutes after a restart, while MySQL already accepts connections.

---

## 5. Architecture Diagrams

**InnoDB Write Path**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C(["Client<br/>INSERT / UPDATE / DELETE"]) --> U("1. Write undo log<br/>for MVCC and rollback")
    U --> R("2. Write redo log entry<br/>to log buffer in memory")
    R --> D("3. Update data page<br/>in buffer pool, dirty")
    D --> COM{"4. COMMIT"}
    COM -->|"flush_log_at_trx_commit=1"| FR("fsync redo log<br/>to disk")
    COM -->|"sync_binlog=1"| FB("fsync binary log<br/>to disk")
    FR --> ACK(["5. ACK to client"])
    FB --> ACK
    D -.->|"background: checkpoint<br/>or buffer pool pressure"| BG("6. Flush dirty pages<br/>to disk")

    class C,ACK io
    class U,R,D train
    class COM mathOp
    class FR,FB base
    class BG frozen
```
The redo log (and binlog) are fsynced synchronously before the client is ACKed, while dirty data pages are flushed to disk lazily in the background — the gap between these two paths is exactly what `innodb_flush_log_at_trx_commit` and the background flusher are tuning.

**InnoDB Buffer Pool LRU**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    NEW(["New page read"]) --> INS("Insert point<br/>3/8 from tail")
    INS --> OLD("Old Sublist<br/>3/8 of pool")
    OLD --> Q{"Re-accessed after<br/>innodb_old_blocks_time,<br/>default 1s?"}
    Q -->|"Yes - hot page"| YOUNG("Young Sublist<br/>5/8 of pool, MRU head")
    Q -->|"No - one-off scan"| EVICT(["Evicted<br/>LRU tail"])
    YOUNG -.->|"no re-access"| OLD

    class NEW io
    class INS mathOp
    class OLD frozen
    class Q mathOp
    class YOUNG train
    class EVICT mathOp
```
New pages enter mid-list (3/8 from the tail) rather than at the MRU head; only pages re-touched after `innodb_old_blocks_time` (default 1s) get promoted to the young sublist, so a full table scan's pages age out of the old sublist without ever evicting genuinely hot data.

<!-- clip scan-stays-out-of-hot-pages -->

**In plain terms.** "Give every newly-read page a probation cell that is 3/8 of the pool
big, and only let it into the 5/8 penthouse if it is still being asked for a second
later." The split is a scan-resistance budget: the old sublist is deliberately sized
large enough to absorb a burst of one-off reads, and small enough that those reads can
never reach the young sublist where the working set lives.

| Symbol | What it is |
|--------|------------|
| `innodb_buffer_pool_size` | Total pool bytes. The 3/8 + 5/8 split partitions exactly this |
| Old sublist (3/8) | Probation area. Every freshly-read page lands at its head |
| Young sublist (5/8) | The hot working set, MRU-ordered. Promotion target |
| `innodb_old_blocks_pct` | Old-sublist percentage. Default 37, which is where 3/8 comes from |
| `innodb_old_blocks_time` | Milliseconds a page must survive in old before a re-touch promotes it. Default 1000 |

**Walk one example.** The 24GB pool from the §14 case study, pages 16KB each:

```
  innodb_buffer_pool_size            = 24 GB
  old sublist   = 24 x 3/8           =  9 GB
  young sublist = 24 x 5/8           = 15 GB

  pages the old sublist can hold     =  9 GB / 16 KB = 589,824 pages

  full table scan reads 200,000 pages, touches each once, <1s apart
    -> all 200,000 land in old, none survive innodb_old_blocks_time
    -> none promoted; they evict only each other
    -> young sublist: 15 GB untouched, working set intact
```

589,824 probation slots against a 200,000-page scan is the whole point: the scan cannot
even fill its own sublist, so it never reaches the 15GB of genuinely hot pages. Drop
`innodb_old_blocks_time` to 0 and every one of those 200,000 pages promotes on its
second touch — the young sublist is flushed out and the buffer pool hit rate collapses
the moment a nightly report runs.

---

## 6. How It Works — Detailed Mechanics

### innodb_flush_log_at_trx_commit Settings

```mermaid
quadrantChart
    title innodb_flush_log_at_trx_commit — durability vs performance
    x-axis Low Performance --> High Performance
    y-axis Low Durability --> High Durability
    quadrant-1 Ideal but rare
    quadrant-2 Safe but slow
    quadrant-3 Risky and slow
    quadrant-4 Fast but risky
    "flush=1 ACID default": [0.12, 0.95]
    "flush=2 mysqld-crash safe": [0.55, 0.55]
    "flush=0 fastest": [0.9, 0.15]
```
Plotting the three settings on a durability-vs-performance plane makes the tradeoff explicit: `=1` buys full ACID durability at the cost of an fsync per commit, `=0` is fastest but risks up to a second of committed data on any crash, and `=2` splits the difference — surviving a mysqld crash but not a hardware failure.

For replicated setups with sync binlog: use `=2` on replicas (binlog is authoritative), `=1` on primary.

### InnoDB Row Formats

Four row formats:
- `DYNAMIC` (the default, `innodb_default_row_format=dynamic`): large BLOB/TEXT stored fully off-page with only a 20-byte pointer in the row. Best for long columns.
- `COMPACT`: same header as DYNAMIC but stores a 768-byte prefix of an off-page column inline, wasting page space on wide rows.
- `COMPRESSED`: like DYNAMIC plus page-level compression (`KEY_BLOCK_SIZE`). CPU cost, and it cannot use the modern 32KB/64KB page sizes.
- `REDUNDANT`: stores column lengths twice. Largest row size; exists only for tables carried forward from very old schemas.

```sql
CREATE TABLE t (id INT, data TEXT)
ROW_FORMAT=DYNAMIC;  -- Modern default

-- Check format:
SELECT name, row_format FROM information_schema.innodb_tables
WHERE name LIKE '%your_table%';
```

### Online DDL Algorithms

```sql
-- INSTANT: metadata-only, no copy. The default when the change qualifies.
-- Supported: ADD COLUMN at any position and DROP COLUMN (8.0.29+), RENAME COLUMN,
-- SET/DROP DEFAULT. Each table allows 64 instant row versions, then needs a rebuild.
ALTER TABLE t ADD COLUMN new_col INT DEFAULT 0, ALGORITHM=INSTANT;
-- Returns immediately for any table size

-- INPLACE: Background rebuild, no full copy
-- Allows concurrent DML during rebuild
ALTER TABLE t ADD INDEX idx_email (email), ALGORITHM=INPLACE, LOCK=NONE;
-- Requires: table must be accessible; uses internal rebuilding

-- COPY (slowest, avoid in production):
-- Copies entire table to new table, swaps atomically
-- Blocks all DML for duration
ALTER TABLE t MODIFY COLUMN name VARCHAR(500), ALGORITHM=COPY;
-- For large tables: use gh-ost or pt-online-schema-change instead
```

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ALT(["ALTER TABLE change"]) --> Q1{"Add, drop or rename<br/>a column, or a default?"}
    Q1 -->|"Yes"| INSTANT("ALGORITHM=INSTANT<br/>metadata-only<br/>64 versions per table")
    Q1 -->|"No"| Q2{"InnoDB supports an<br/>online rebuild?"}
    Q2 -->|"Yes"| INPLACE("ALGORITHM=INPLACE<br/>LOCK=NONE<br/>background rebuild")
    Q2 -->|"No, needs full<br/>table rewrite"| Q3{"Table size and<br/>traffic?"}
    Q3 -->|"Small, low traffic"| COPY("ALGORITHM=COPY<br/>blocks all DML<br/>avoid in production")
    Q3 -->|"Large or high traffic"| EXT("gh-ost or<br/>pt-online-schema-change")

    class ALT io
    class Q1,Q2,Q3 mathOp
    class INSTANT train
    class INPLACE base
    class COPY lossN
    class EXT frozen
```
MySQL 8's `ALGORITHM=INSTANT` handles simple metadata-only changes with zero copying and zero locking; anything needing a rebuild falls back to `INPLACE` (online, no full copy) or, for large or high-traffic tables, an external tool like gh-ost that tails the binlog instead of taking a lock.

### GTID-Based Replication

Global Transaction Identifiers (GTID = server_uuid:transaction_id) uniquely identify each transaction across all MySQL servers. Benefits: automatic replication failover (replica knows which transactions it has applied), no need to specify binlog file/position.

```sql
-- Enable:
gtid_mode = ON
enforce_gtid_consistency = ON

-- Set up replica:
CHANGE REPLICATION SOURCE TO
    SOURCE_HOST='primary-host',
    SOURCE_USER='repl',
    SOURCE_AUTO_POSITION=1;  -- Use GTIDs, not file/position

-- Check GTID state:
SHOW REPLICA STATUS\G
-- Executed_Gtid_Set: shows all applied GTIDs
-- Retrieved_Gtid_Set: shows all received GTIDs
```

---

## 7. Real-World Examples

- **UUID PK performance**: A startup switched from INT AUTO_INCREMENT to UUID v4 as primary key (for distributed ID generation). Write throughput dropped 60%, buffer pool hit rate dropped from 99% to 75%. Root cause: random UUID inserts scattered across the entire clustered index. Fix: switched to UUIDv7 (RFC 9562), whose first 48 bits are a Unix millisecond timestamp, stored as `BINARY(16)`, so inserts land at the right-hand edge of the clustered index. Performance recovered.
- **redo log too small**: a server left at the engine default `innodb_redo_log_capacity = 100MB` under a 40MB/s write rate wrapped its redo log every 2.5 seconds, firing sharp checkpoints continuously. Fix: `SET GLOBAL innodb_redo_log_capacity = 4294967296;` (4GB), which takes effect online with no restart, or start with `--innodb-dedicated-server` so capacity is sized automatically at `(logical processors / 2) GB` up to 16GB. Note the neighbouring knob that catches people out: a single mini-transaction larger than `innodb_log_buffer_size` (64MB by default) fails with "InnoDB: mtr_commit(): Log buffer size too small" — that is the *buffer*, not the capacity, and raising capacity will not fix it.
- **Change buffer causing slow queries after a restart**: After a power failure, a MySQL 8.0 server running with `innodb_change_buffering=all` (the 8.0 default) had 8GB of pending change buffer entries. MySQL accepted connections after it applied the redo log, but the merge ran beside the queries for 45 minutes and disk-bound queries were slow. Fix: `innodb_change_buffer_max_size = 10` (10% of buffer pool, down from 25%) to limit change buffer growth, or `innodb_change_buffering=none`, which is the default from 8.4.

### Fleets that run on InnoDB

| Company | Published scale | What it shows about InnoDB |
|---|---|---|
| GitHub | Upgraded 1,200+ MySQL hosts, 300+ TB, serving 5.5 million queries per second across 50+ clusters, from 5.7 to 8.0 over more than a year (GitHub engineering blog, December 2023) | The upgrade path is replica-first: GitHub added 8.0 replicas, moved reads, then promoted an 8.0 replica, and kept 5.7 replicas so a rollback was a failover, not a downgrade. InnoDB's logical binlog is what allows a newer replica under an older primary |
| Slack | 99% of MySQL query load moved onto Vitess, 2.3 million QPS at peak (Slack engineering, December 2020) | One InnoDB primary per shard stays the unit of durability. Vitess adds routing, resharding and connection pooling above it, not a new storage engine |
| Facebook | MyRocks replaced InnoDB for the UDB social-graph tier (see [Storage Engines Internals](../storage_engines_internals/storage_engines_internals.md)) | When flash cost dominates, the B+tree's half-empty pages after splits are the line item. The MySQL server layer, replication and tooling stayed. Only the engine under the handler API changed |

The common pattern: teams scale InnoDB by adding replicas and shards around an unchanged engine,
and they change the engine only when one specific cost (flash space, write amplification) is the
binding one.

---

## 8. Tradeoffs

| Configuration | Durability | Performance | Use Case |
|--------------|-----------|-------------|---------|
| `flush_log=1, sync_binlog=1` | Full ACID | Slowest | Production primary, financial |
| `flush_log=2, sync_binlog=1` | mysqld-crash safe, an OS crash can lose about 1s | 2x faster | Production primary with risk tolerance |
| `flush_log=0, sync_binlog=0` | Lossy (up to 1s) | Fastest | Dev/analytics replicas |

What each row loses, precisely. `innodb_flush_log_at_trx_commit=1` writes and fsyncs the redo log
at every commit. With `2`, InnoDB writes the redo log to the OS page cache at every commit and
fsyncs once per `innodb_flush_log_at_timeout` (default 1 second): a `mysqld` crash loses nothing,
an OS crash or power loss can lose about the last second. With `0`, InnoDB writes and fsyncs once
per second, so even a `mysqld` crash can lose that second. `sync_binlog=1` is the other half: with
redo and binlog both durable at commit, crash recovery keeps the two in agreement, which a
GTID-based replica needs. Binary log group commit amortizes the fsync across concurrent commits,
so the cost of `1, 1` falls as concurrency rises.

### Primary key type

| Primary key | Insert pattern in the clustered index | Bytes in every secondary index entry | Verdict |
|---|---|---|---|
| `BIGINT AUTO_INCREMENT` | Appends at the right edge, pages fill to `innodb_fill_factor` | 8 | Default for a single primary |
| UUIDv4 as `CHAR(36)` | Random leaf for every insert, page splits everywhere | 36 or more | Worst case: random and wide |
| UUIDv4 as `BINARY(16)` | Still random | 16 | Narrower, but splits and buffer-pool misses remain |
| UUIDv7 as `BINARY(16)` | Appends near the right edge (timestamp prefix) | 16 | Use when IDs must be generated outside the database |
| Composite natural key, e.g. `(tenant_id, order_id)` | Appends per tenant, clusters each tenant's rows | Sum of the columns | Good when queries always filter by the leading column |

Every secondary index stores the primary key as its row locator, so a table with six secondary
indexes stores the key seven times. Going from an 8-byte key to a 36-byte key on 1 billion rows
adds about 28 GB to each index, about 196 GB across seven copies, before page overhead.

### InnoDB versus PostgreSQL storage

| Aspect | InnoDB | PostgreSQL |
|---|---|---|
| Row placement | Clustered: rows live in the primary-key B+tree | Heap: unordered pages, every index points into it |
| Secondary index locator | Primary-key value, so a lookup walks two trees | Tuple ID (`ctid`), one hop to the heap |
| Old row versions | Undo log, removed by the purge thread | Dead tuples in the heap, removed by VACUUM |
| Update to a non-indexed column | In place, plus an undo record | New tuple version, index writes skipped only by a HOT update |
| Cost of a long-running transaction | History list length and undo tablespace grow | VACUUM cannot remove dead tuples, the table bloats |
| Default isolation | `REPEATABLE READ`, with gap and next-key locks | `READ COMMITTED` |
| Replication stream | Logical row-based binlog | Physical WAL streaming, plus logical replication |

Neither design is better in general. InnoDB favors primary-key range scans and update-heavy rows
with many indexes. PostgreSQL favors secondary-index lookups and pays for updates with VACUUM work.

---

## 9. When to Use / When NOT to Use

**Use InnoDB when**: ACID compliance required, foreign keys, row-level locking, MVCC reads, mixed read/write workloads — this should be the default for all production MySQL tables.

**Do not use MyISAM**: it has no transactions, no crash recovery, no foreign keys, no partitioning, and only table-level locking — a single write blocks every reader. Every reason teams historically reached for it is now covered by InnoDB: `FULLTEXT` indexes, `SPATIAL`/R-tree indexes, and counting via a maintained summary table. A transaction that updates both an InnoDB and a MyISAM table now raises a server warning that combining the two engines is deprecated, so migrate stragglers with `ALTER TABLE t ENGINE=InnoDB`.

**Consider alternatives when**: write throughput > 200K/s sustained (consider Cassandra), complex joins across many tables on petabyte scale (consider ClickHouse for analytics).

### Decision table

| Situation | Choose | Do NOT choose |
|---|---|---|
| OLTP that fits one primary, plus read replicas | InnoDB on MySQL 8.4 or 9.7 LTS | MyISAM or MEMORY tables for any data you must keep |
| Data or write rate past one primary, and the schema has a clear shard key | InnoDB under Vitess (one primary per shard) | Hand-written application sharding when Vitess or a managed equivalent covers the routing |
| Flash cost dominates and the workload is write-heavy | MyRocks | MyRocks when you depend on InnoDB-only features such as gap-lock semantics; test first |
| Managed MySQL with replicas in minutes and storage that grows on its own | Aurora MySQL (InnoDB over a shared log-structured volume) | Aurora when per-I/O billing on a write-heavy workload costs more than provisioned disks |
| Analytics over billions of rows | A columnar store (ClickHouse) fed by binlog CDC | Large `GROUP BY` scans on the OLTP primary |
| Rich types, extensions, or partial and expression indexes are central | PostgreSQL | InnoDB with JSON columns as a workaround for missing types |

The table follows one rule: keep InnoDB as the unit of durability and add layers around it
(replicas, Vitess, CDC) before you change the engine. Change the engine only for a measured cost.

---

## 10. Common Pitfalls

**Pitfall 1: Redo log too small causes I/O spikes**
At the engine default `innodb_redo_log_capacity=100MB` and a write rate of 30MB/s, the redo log fills every 3.3 seconds, triggering a sharp checkpoint (a forced flush of the oldest dirty pages). This creates I/O spikes every few seconds. Fix: `SET GLOBAL innodb_redo_log_capacity = 4294967296;` — the resize happens online, no restart. Better still, start with `--innodb-dedicated-server`, which sizes capacity at `(logical processors / 2) GB` up to a 16GB ceiling.

**What this actually says.** "The redo log is a fixed-size tape running in a circle, and
`log size / write rate` is how many seconds you have before the write head laps the
checkpoint." Sizing the redo log is not a memory decision — it is a decision about how
much time you are giving the background flusher to get dirty pages onto disk before
InnoDB must flush the oldest ones at once while writers wait.

| Symbol | What it is |
|--------|------------|
| `innodb_redo_log_capacity` | Total redo bytes across all 32 files — the circumference of the tape |
| Write rate | Redo bytes generated per second by the workload, not row bytes |
| Wrap time | `log size / write rate`. Seconds of runway before the head laps the checkpoint |
| Checkpoint age | Redo bytes written but whose dirty pages are still unflushed |
| Sharp checkpoint | The forced flush of the oldest dirty pages, up to a target LSN, fired when checkpoint age approaches log size |

**Walk one example.** Same 30MB/s workload, three redo log sizes:

```
                  log size   write rate   wrap time = size / rate   verdict
  engine default     100 MB    30 MB/s        3.3 s                stalls every few s
  bumped to          512 MB    30 MB/s       17.1 s                usable
  recommended fix   1024 MB    30 MB/s       34.1 s                flusher keeps up
```

Nothing about the write rate changed across those three rows — only the runway. The
10x jump from 3.3s to 34.1s is why the fix is a one-line config change rather than
faster disks: the flusher was never too slow, it was never given time.

<!-- clip redo-log-catches-its-tail -->

**Pitfall 2: An ADD COLUMN that silently rebuilds the table**
```sql
-- Broken: no ALGORITHM clause. MySQL uses INSTANT when the change qualifies and
-- silently falls back to INPLACE, a full table rebuild, when it does not: a
-- ROW_FORMAT=COMPRESSED table, a table with a FULLTEXT index, or a table that has
-- used all 64 instant row versions.
ALTER TABLE users ADD COLUMN phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
-- On 500M rows the fallback is hours of rebuild and hours of replica lag.

-- Fix: ask for INSTANT, so a change that does not qualify fails at once
ALTER TABLE users ADD COLUMN phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ALGORITHM=INSTANT;
-- ERROR 1846 (0A000): ALGORITHM=INSTANT is not supported ... -> plan a gh-ost run

-- See how many instant row versions a table has used (the limit is 64):
SELECT NAME, TOTAL_ROW_VERSIONS FROM information_schema.INNODB_TABLES
WHERE NAME = 'mydb/users';
```

**Pitfall 3: Semi-sync replication timeout causing sync replication on primary**
Semi-sync replication waits for at least one replica to acknowledge receipt of the binlog event. If the replica is slow or disconnected, the primary waits for `rpl_semi_sync_source_timeout` (default 10 seconds) before falling back to async. During those 10 seconds, every commit on the primary is delayed by 10 seconds — effectively freezing the database. Fix: reduce timeout, ensure replica network reliability, use GTID-based auto-failover.

**Pitfall 4: Foreign-key checks lock the parent row**
InnoDB checks a foreign key by taking a shared record lock on the parent row it reads. An order service inserts `order_items` rows (FK to `orders`) in one transaction while another transaction for the same order updates `orders.total` and then inserts its own items. Each child insert holds a shared lock on the parent row, each parent update needs an exclusive lock on it, and the two transactions deadlock; InnoDB rolls one back. Under load this is a steady deadlock rate in `SHOW ENGINE INNODB STATUS`. Fix: in every code path that changes both, lock the parent first (`SELECT ... FROM orders WHERE id = ? FOR UPDATE`), then write the children, and keep the transaction short. A missing index is not the cause: InnoDB creates an index on the FK column itself if none exists.

**Pitfall 5: Large transactions exhausting undo log space**
A batch job ran a single transaction deleting 50M rows. The undo tablespaces grew to 120GB, the history list length climbed into the millions, and every read view had to walk longer version chains. After 3 hours the team killed the job, and the rollback took longer than the forward run, because InnoDB undoes the change row by row. Fix: batch deletes with `DELETE FROM t WHERE id BETWEEN ... AND ... LIMIT 10000; COMMIT;` loop. Each batch's undo becomes purgeable at commit, and `innodb_undo_log_truncate` (on by default) shrinks the undo tablespaces afterwards.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `SHOW ENGINE INNODB STATUS` | Buffer pool hit rate, redo log utilization, lock waits, deadlock history |
| `performance_schema.data_locks` | Current row locks (MySQL 8) |
| `information_schema.INNODB_TRX` | Active transactions, lock waiting |
| `pt-online-schema-change` | Trigger-based online table rebuilds; works where gh-ost's binlog approach cannot (multi-source, no binlog access) |
| `gh-ost` | GitHub's online schema change tool — no triggers, safer than pt-osc |
| `mysqlcheck` | Table analysis and repair |
| `Percona XtraBackup` | Hot backup (no table locks) for InnoDB |
| `MySQL Workbench` | Visual query plan (EXPLAIN) |
| `ProxySQL` | Connection pooling, query routing, read/write split |
| `Vitess` | Horizontal sharding layer over MySQL |

---

## 12. Interview Questions with Answers

**Q: Why does InnoDB have two separate logs (redo and undo)?**
**Short:** InnoDB's redo log replays committed changes for crash recovery, while the undo log reverts uncommitted changes and feeds MVCC snapshots.

They serve orthogonal purposes. The redo log ensures committed writes survive crashes: it records physical page changes and is replayed during crash recovery to restore committed transactions. The undo log enables rollback and MVCC: it records the logical inverse of each operation ("balance was 500") so transactions can be reverted and old row versions can be served to concurrent readers without blocking. Redo is forward-looking (what to apply after crash), undo is backward-looking (what to revert or show old state). Combining them would complicate both recovery and MVCC garbage collection.

**Q: What is the performance impact of innodb_flush_log_at_trx_commit=1 vs 2?**
**Short:** innodb_flush_log_at_trx_commit=1 fsyncs on every commit for zero data loss, while =2 batches fsyncs once per second for far higher throughput.

`=1` (default): every commit triggers an fsync of the redo log buffer to disk. An fsync on HDD takes 1-10ms; on NVMe SSD, 0.05-0.3ms. At 1000 TPS, this adds 50-10,000ms of I/O per second. `=2`: every commit flushes to OS page cache (no fsync); fsync happens once per second. This means the OS can batch multiple writes, dramatically reducing I/O — typically 2-5x higher throughput. Durability difference: `=1` guarantees zero data loss on any crash (hardware included). `=2` loses up to 1 second of commits on hardware failure, but not on mysqld crash (OS cache survives). For most applications, `=2` with `sync_binlog=1` provides good balance: MySQL crash-safe via binlog, hardware-crash loses at most 1s.

**Q: Why can an `ALTER TABLE ... ADD COLUMN` that is usually instant tie up a large table for hours?**
**Short:** Without ALGORITHM=INSTANT, MySQL silently falls back to an INPLACE rebuild when a change does not qualify, for example after 64 instant row versions.

Since 8.0.29, ADD COLUMN at any position and DROP COLUMN can run as INSTANT: InnoDB changes only the data dictionary and tags rows with a row version, so the statement returns in milliseconds on any table size. INSTANT is the default when the change qualifies, and that is the trap: when it does not, MySQL picks the next algorithm and does not tell you. A table that has used all 64 instant row versions (`TOTAL_ROW_VERSIONS` in `information_schema.INNODB_TABLES`), a `ROW_FORMAT=COMPRESSED` table, or a table with a `FULLTEXT` index gets an INPLACE rebuild instead, which on 500M rows means hours of I/O and replicas that lag for the length of the rebuild. Write `ALGORITHM=INSTANT` in every migration so an ineligible change fails with error 1846, then run that change through gh-ost. A table rebuild resets the row-version count to 0.

**Q: How does the InnoDB buffer pool LRU work with young and old sublists?**
**Short:** InnoDB's buffer pool inserts new pages into the midpoint old sublist, so a one-time sequential scan can't evict genuinely hot pages from the young sublist.

The buffer pool is split: young sublist (5/8 of pool) for frequently accessed pages, old sublist (3/8) for recently accessed pages. New pages are inserted at the midpoint (start of old sublist) rather than the head. A page stays in the old sublist for at least `innodb_old_blocks_time` (default 1 second). If it's accessed again within that second, it stays in old (not promoted). If accessed after 1 second (genuine "hot" page), it's promoted to the young sublist head. This protects hot pages from large sequential scans: a full table scan loads thousands of pages into the old sublist, they're accessed once each (<1s apart), so they never pollute the young sublist.

**Q: What is a gap lock in InnoDB and how does it prevent phantom reads?**
**Short:** A gap lock blocks inserts into an index range under REPEATABLE READ, which is what stops phantom reads from appearing on a re-executed range query.

A gap lock locks the range between two index values, preventing inserts into that range. At REPEATABLE READ isolation: `SELECT * FROM t WHERE id BETWEEN 10 AND 20 FOR UPDATE` locks: the gap before 10, records 10-20, and the gap after 20. No other transaction can INSERT id=15 or id=22 until this lock is released. This prevents phantom reads: re-executing the same range query in the same transaction returns the same set of rows. Gap locks don't exist at READ COMMITTED — that isolation level accepts phantom reads in exchange for better INSERT concurrency.

**Q: How does InnoDB's MVCC provide read consistency without blocking?**
**Short:** InnoDB MVCC gives each transaction a consistent snapshot via a read view and undo log chain, so readers and writers never block each other.

Each transaction starts with a view (snapshot) of committed data. The view is defined by the "read view": a set of active (uncommitted) transaction IDs at snapshot time. When reading a row, InnoDB checks the row's trx_id against the read view: if the row was created by a transaction committed before the snapshot, it's visible; if created by an active or future transaction, InnoDB traverses the undo log chain to find the last version that was committed before the snapshot. Readers never acquire locks and never block writers. Writers don't block readers. This is why InnoDB can sustain high read concurrency — each reader gets a consistent snapshot view without locking.

**Q: What is the difference between MySQL binary log and InnoDB redo log?**
**Short:** MySQL's binary log records logical statement or row changes for replication and PITR, while InnoDB's redo log records physical page changes only for crash recovery.

Binary log: MySQL server-level log, records all data changes (INSERT/UPDATE/DELETE) in statement or row format. Used for replication (shipped to replicas) and PITR (point-in-time recovery by replaying binlog events after a base backup restore). Sequential files, not circular. InnoDB redo log: engine-level circular log recording physical page changes (byte-level). Used for crash recovery only — on startup, replays the redo records written after the last checkpoint to restore state. Not used for replication. Not human-readable. The two are separate and must both be flushed for full ACID: `innodb_flush_log_at_trx_commit=1` for redo log, `sync_binlog=1` for binary log.

**Q: How does gh-ost perform online schema changes without taking table locks?**
**Short:** gh-ost avoids table locks by copying rows to a shadow table while tailing the binlog, then swapping tables with only a brief metadata lock.

gh-ost (GitHub's Online Schema Change) works by: (1) Creating a new shadow table with the desired schema. (2) Setting up a binary log listener to capture changes to the original table. (3) Copying rows from original to shadow in batches (low-priority). (4) Applying binlog events (new INSERTs/UPDATEs/DELETEs) to the shadow table in real-time. (5) When shadow table catches up to original (within a few seconds), performing an atomic table swap: `RENAME TABLE original TO original_del, shadow TO original`. The swap requires a brief metadata lock (milliseconds), not a full table lock. Unlike `pt-online-schema-change` which uses triggers (risky for high-write tables), gh-ost uses binlog tailing — safer and lower overhead.

**Q: What is the purpose of the InnoDB change buffer?**
**Short:** The change buffer defers non-unique secondary index updates for pages not in memory, cutting random I/O; since MySQL 8.4 it is off by default (innodb_change_buffering=none).

The change buffer is an area in the buffer pool that caches changes to non-unique secondary index pages that are not currently in memory. Without the change buffer, every secondary index update would require reading the index page from disk (random I/O), updating it, and writing it back. With the change buffer, the update is recorded in memory and the actual index page update is deferred until the page is next read into the buffer pool (merge on read). This reduces random I/O for write-heavy workloads. Limitation: only non-unique indexes (InnoDB cannot determine if a unique constraint is violated without reading the index page). If the buffer pool is large enough to contain all frequently accessed index pages, the change buffer provides minimal benefit. MySQL 8.4 changed the `innodb_change_buffering` default from `all` to `none`, so the feature runs only when you turn it on; on SSDs the saved random read rarely pays for the merge work and the extra disk I/O that a large backlog causes after a restart.

**Q: What is GTID replication and why is it preferred over binlog file/position replication?**
**Short:** GTID replication tags every transaction with a unique ID, letting a replica auto-position itself and simplifying failover over binlog file and position.

GTID (Global Transaction Identifier) replication assigns a unique ID (source_server_uuid:transaction_number) to every committed transaction. Benefits: (1) No need to specify binlog file and position during replication setup — replica uses `SOURCE_AUTO_POSITION=1` and MySQL figures out what's been applied. (2) Failover is simpler: promoting a replica requires no manual binlog position calculation — just point other replicas to the new primary and they auto-detect their GTID position. (3) Safety: GTID prevents replaying the same transaction twice (idempotent). (4) Monitoring: easily see replication lag by comparing GTID sets. Limitation: all statements in a transaction must be binlog-compatible with GTIDs (no non-transactional temporary tables mixed with transactional operations).

**Q: How do you perform a zero-downtime column type change in MySQL?**
**Short:** A column type change that requires a table rebuild is done zero-downtime with gh-ost, which copies and swaps the table without blocking traffic.

A direct `ALTER TABLE t MODIFY COLUMN name VARCHAR(200)` (expanding size) may be INSTANT in MySQL 8 for some operations, or may require INPLACE (online) or COPY (blocking). For changes requiring table rebuild (type change from INT to BIGINT): use gh-ost or pt-online-schema-change. Example with gh-ost: `gh-ost --alter="MODIFY COLUMN user_id BIGINT NOT NULL" --table=users --database=mydb --execute`. gh-ost creates shadow table, copies rows, applies binlog changes in parallel, then swaps — total time proportional to table size but no downtime. gh-ost prints its progress while it runs.

**Q: What happens when the InnoDB redo log runs out of space?**
**Short:** When the redo log is nearly full, InnoDB forces a flush of the oldest dirty pages to free log space, and writes stall until it is done.

The redo log is a fixed-size circular buffer. If dirty pages are not flushed fast enough, the write position circles around to the checkpoint position — the oldest committed changes are still in the redo log because their pages haven't been flushed to disk yet. InnoDB must trigger a "sharp checkpoint": flush at once the dirty pages whose redo lies in the part of the log that it must reuse. This causes a massive I/O spike and can stall all writes for seconds. Prevention: set `innodb_redo_log_capacity` large enough (1-8GB is typical) to give the background flusher time to flush dirty pages before the log wraps; the variable is dynamic, so `SET GLOBAL` resizes it without a restart. Starting the server with `--innodb-dedicated-server` picks the capacity for you at `(logical processors / 2) GB`, capped at 16GB.

**Q: How does InnoDB handle concurrent INSERTs and what is the auto-increment lock?**
**Short:** InnoDB's interleaved auto-increment mode allocates IDs with a lightweight mutex instead of a table lock, letting concurrent inserts proceed with only occasional ID gaps.

The default `innodb_autoinc_lock_mode=2` (interleaved): AUTO_INCREMENT values are allocated without table-level locks using a lightweight mutex. Concurrent INSERT statements get non-overlapping ranges of auto-increment values instantly. Gaps in auto-increment values can occur (e.g., a batch INSERT gets IDs 100-200, another gets 201-300, but the first rollsback — gap at 100-200). Mode 2 requires row-based binlog, because the interleaved IDs are non-deterministic under statement-based replication — which is also why `binlog_format=ROW` is the default. Mode 1 is the fallback if you are stuck with statement-based replication: sequential IDs for single-row inserts, table lock for bulk inserts.

**Q: What is the InnoDB buffer pool instance and why use multiple instances?**
**Short:** Splitting the buffer pool into multiple instances gives each its own mutex, reducing lock contention on the global buffer pool at high concurrency.

`innodb_buffer_pool_instances` splits the buffer pool into N separate instances, each with its own LRU list, mutex, and flush threads. Benefit: reduces lock contention on the global buffer pool mutex at high concurrency. Each access to the buffer pool takes a mutex on the corresponding instance (keyed by page address). With 1 instance, all threads contend for one mutex, a bottleneck above 16 concurrent connections. With 8 instances, contention is 8x lower. Default since MySQL 8.4: 1 instance when the buffer pool is 1 GiB or less; above that, the smaller of two hints, clamped to 1-64: half of (`innodb_buffer_pool_size` / `innodb_buffer_pool_chunk_size`), and a quarter of the logical processors. MySQL 8.0 defaulted to 8. Recommendation: 1 instance per 1GB of buffer pool, up to the number of CPU cores.

**Q: Explain InnoDB's doublewrite buffer and when you can disable it.**
**Short:** InnoDB's doublewrite buffer prevents torn pages on crash and can be safely disabled only on storage with power-loss-protected write caching.

The doublewrite buffer is a sequential area, held in its own `#ib_16384_0.dblwr`-style files since 8.0.20, where InnoDB writes complete 16KB pages before writing them to their actual locations. This prevents "torn pages": if a crash occurs during the 16KB page write (OS writes in 4KB chunks), the doublewrite copy is intact and used for recovery. Disable safely when: using enterprise SSDs or NVMe drives with "power-loss data protection" (PLP) — battery-backed write cache or capacitor ensures in-flight writes complete even on power failure. Disable with `innodb_doublewrite=OFF`, or use `DETECT_ONLY` (8.0.30+), which writes only metadata so InnoDB can still detect a torn page. Performance gain: ~5-10% write throughput improvement. Never disable on consumer SSDs without PLP.

**Q: What is the InnoDB locking model at REPEATABLE READ vs READ COMMITTED?**
**Short:** REPEATABLE READ adds gap and next-key locks to prevent phantom reads, while READ COMMITTED skips them for better insert concurrency.

REPEATABLE READ (default): uses record locks + gap locks + next-key locks. Gap locks prevent phantom reads by blocking INSERTs in locked ranges. A locking UPDATE or DELETE locks every row it scans and holds those locks until commit, matched or not. READ COMMITTED: only record locks (no gap locks, no next-key locks). Better INSERT concurrency. Allows phantom reads (same range query can return different rows if another transaction committed between reads). UPDATE uses a semi-consistent read: it reads the latest committed version of a locked row, and releases the lock at once on rows that do not match its WHERE clause. For applications that never re-read the same range within a transaction, READ COMMITTED is often preferred for better concurrency. OLAP/reporting connections on replicas typically use READ COMMITTED.

---

## 13. Best Practices

1. Set `innodb_buffer_pool_size = 70-80% of available RAM`. This is the single most impactful setting.
2. Set `innodb_flush_log_at_trx_commit = 1` and `sync_binlog = 1` for full ACID on primary.
3. Size the redo log with `innodb_redo_log_capacity` (1GB+), or start with `--innodb-dedicated-server` and let it scale with CPU count.
4. Use `BIGINT AUTO_INCREMENT` primary keys for InnoDB tables, not UUID v4.
5. In a transaction that inserts child rows and also updates the parent, lock the parent row first; FK checks take shared locks on parent rows.
6. Use gh-ost for online schema changes on tables > 10GB.
7. Use GTID replication with `binlog_format=ROW` for reliable failover.
8. Monitor `SHOW ENGINE INNODB STATUS` — watch redo log utilization and buffer pool hit rate.
9. Use PgBouncer-equivalent ProxySQL for connection pooling — avoid > 500 connections to MySQL.
10. Enable `slow_query_log = 1` with `long_query_time = 0.1` (100ms) and analyze with pt-query-digest.

---

## 14. Case Study

**Scenario**: A MySQL 9.7 LTS production database (32GB RAM, `innodb_buffer_pool_size=24GB`) serving a marketplace application receives reports of 500ms+ query latency during peak hours (3-5 PM daily). Off-peak latency is 5ms.

**Diagnosis**:
```sql
-- Buffer pool hit rate:
SHOW GLOBAL STATUS LIKE 'Innodb_buffer_pool_read%';
-- Innodb_buffer_pool_reads: 15420 (disk reads, bad)
-- Innodb_buffer_pool_read_requests: 180000
-- Hit rate: (180000 - 15420) / 180000 = 91.4% -- OK

-- Redo log utilization:
SHOW ENGINE INNODB STATUS\G
-- Log sequence number: 82540000000
-- Log flushed up to: 82540000000
-- Pages flushed up to: 82370000000  ← oldest dirty page is 170MB of redo behind
-- Last checkpoint at: 82350000000   ← 190MB of redo not yet checkpointed

SELECT @@innodb_redo_log_capacity;   -- 209715200 (200MB — WAY too small!)
-- Checkpoint age: 190MB of a 200MB log → InnoDB is in forced (sync) flushing

-- The same numbers from status variables (8.0.30+):
SHOW GLOBAL STATUS LIKE 'Innodb_redo_log_%_lsn';
-- Innodb_redo_log_current_lsn - Innodb_redo_log_checkpoint_lsn = checkpoint age
```

**Read it like this.** Two independent ratios are being computed in that diagnosis block,
and only one of them is the problem. The hit rate asks "what fraction of page requests
were served from RAM"; the checkpoint age asks "how far ahead of the flusher has the redo
writer run". The first comes back healthy, which is what makes the second the answer.

| Symbol | What it is |
|--------|------------|
| `Innodb_buffer_pool_read_requests` | Total logical page requests. The denominator |
| `Innodb_buffer_pool_reads` | The subset that missed and went to disk |
| Hit rate | `(requests - reads) / requests`. Fraction served from RAM |
| Log sequence number (LSN) | A monotonic byte counter of everything ever written to the redo log |
| Checkpoint age | `LSN - last checkpoint LSN`. Redo bytes whose pages are still dirty |

**Walk one example.** Push the two sets of numbers through side by side:

```
  hit rate
    requests                        = 180,000
    disk reads (misses)             =  15,420
    hits = 180,000 - 15,420         = 164,580
    hit rate = 164,580 / 180,000    = 0.9143 = 91.4 %      healthy, not the bottleneck

  checkpoint age
    log sequence number             = 82,540,000,000
    pages flushed up to             = 82,370,000,000
    last checkpoint at              = 82,350,000,000

    oldest dirty page    = 82,540,000,000 - 82,370,000,000 = 170 MB of redo
    checkpoint age       = 82,540,000,000 - 82,350,000,000 = 190 MB
    redo capacity        = innodb_redo_log_capacity        = 210 MB (200 MiB)

    ratio = 190 MB / 210 MB = 0.90 of capacity             the actual bug
```

A checkpoint age at 90% of the redo log means the write head is about to lap the
checkpoint, so InnoDB keeps forcing synchronous flushes of the oldest dirty pages and
makes writers wait for them. The checkpoint age can never exceed the capacity; it sits
pinned just under it, which is the signature to look for. That is why raising
`innodb_redo_log_capacity` to 2G fixed a latency problem that a 91.4% hit rate said was
not a memory problem.

**Root cause**: `innodb_redo_log_capacity=200MB` (manually set poorly, and only 2x the engine default). At peak write rate of 50MB/s, the redo log filled every 4 seconds, triggering emergency checkpoints — I/O spikes stalling all writes.

**Put simply.** The fix moves the wrap time from "shorter than a page flush" to "longer
than a peak-hour burst":

```
                   redo capacity   peak write rate   wrap time = capacity / rate
  before                  200 MB          50 MB/s            4.0 s
  after (2G capacity)    2048 MB          50 MB/s           41.0 s
```

A 10x larger log buys a 10x longer runway at the same 50MB/s. The background flusher
was already capable of keeping up with the dirty pages — it simply needed more than four
seconds in which to do it, which is why no maintenance window was needed at all and the
disks were never touched.

**Fix**:
```
# Applied online — innodb_redo_log_capacity is dynamic, no restart:
SET GLOBAL innodb_redo_log_capacity = 2147483648;   -- 2 GiB

# Persist it so a restart keeps the value (MySQL 8.0+ SET PERSIST writes
# mysqld-auto.cnf; equivalently put the line in my.cnf):
SET PERSIST innodb_redo_log_capacity = 2147483648;

# Verify the resize completed — InnoDB reshapes the 32 files in #innodb_redo
# in the background, so the variable can report the new value before the files
# are done:
SHOW STATUS LIKE 'Innodb_redo_log_resize_status';   -- expect OK
SHOW ENGINE INNODB STATUS\G                         -- checkpoint age << capacity
```

The two settings that used to accompany this change are now the defaults and needed no
edit: `innodb_log_buffer_size` is 64MB and `innodb_flush_method` is `O_DIRECT` on Linux.

**Result**: Peak hour latency dropped from 500ms+ to 8ms. Emergency checkpoint I/O spikes: eliminated. Buffer pool hit rate: unchanged at 91% (not the bottleneck). The fix took effect with a single dynamic `SET GLOBAL` and zero downtime.
