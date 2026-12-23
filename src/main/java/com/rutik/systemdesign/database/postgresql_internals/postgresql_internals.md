# PostgreSQL Internals

> **Version anchor (2026-12-07).** **PostgreSQL 19.0** (released 2026-11-19) is the current
> stable release, and everything below is PG19 behaviour. Items tagged `[19]` are new in 19.
> PG19 changes several long-standing *defaults* and moves bloat reclamation into core with
> `REPACK`. Read "What changes in PostgreSQL 19" in §6 before you upgrade from 18.

> **See also:** [Query Execution and Join Algorithms](../query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) (Volcano vs vectorized execution, nested-loop, sort-merge and hash joins, spills and memory grants); [Logging, Recovery and Checkpointing](../logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) (the WAL rules, ARIES redo and undo, checkpoints and group commit).

## 1. Concept Overview

PostgreSQL is a fully ACID-compliant, multi-process relational database with an extensible architecture. Understanding its internals — process model, VACUUM mechanics, query planner, replication, partitioning, and extensions — is essential for building high-throughput production systems and diagnosing performance issues.

---

## 2. Intuition

PostgreSQL's design philosophy: correctness first, then performance. Every architectural decision traces back to the MVCC model:
- Rows are never modified in-place — UPDATE = delete + insert. Dead tuples accumulate.
- VACUUM is the janitor that reclaims dead tuples. Neglecting it causes table bloat and XID wraparound.
- The query planner is a cost-based optimizer: it estimates the cheapest execution plan using statistics. Stale statistics = bad plans.
- **Key insight**: PostgreSQL's biggest operational challenges are all MVCC consequences: bloat, VACUUM tuning, and long-running transactions holding back the xmin horizon.

---

## 3. Core Principles

### Process Model

*The postmaster forks a fixed set of background workers plus one backend process per client connection:*

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PM(postmaster<br/>PID 1) --> SHM(shared memory<br/>buffer pool · lock table · WAL buffers)
    PM --> CKPT(checkpointer<br/>flushes dirty pages)
    PM --> BGW(background writer<br/>proactive page flush)
    PM --> WALW(WAL writer<br/>flush WAL buffers to disk)
    PM --> AVL(autovacuum launcher)
    AVL --> AVW(autovacuum workers<br/>up to 3 by default)
    PM --> IOW(I/O workers<br/>async reads · io_method)
    PM --> LRL(logical replication<br/>launcher)
    LRL --> LRW(logical worker<br/>processes)
    PM --> BE([backend processes<br/>one per client connection])
    BE --> BE1(backend 1234)
    BE --> BE2(backend 1235)
    BE --> BEN(more backends)

    class PM,SHM base
    class CKPT,BGW,WALW train
    class AVL,AVW mathOp
    class IOW,BE,BE1,BE2,BEN req
    class LRL,LRW frozen
```

Each backend process is a separate OS process (~5-10 MB RSS). This is different from MySQL's thread-per-connection model. Cumulative statistics live in shared memory (there is no separate stats-collector process), and `io_method = worker` hands buffered reads to a pool of I/O workers so a backend does not block on every page fault. PostgreSQL still ships no built-in connection pooler, so an external pooler (PgBouncer, pgcat) remains essential at scale.

---

## 4. Types / Architectures / Strategies

### VACUUM Mechanics

PostgreSQL's MVCC creates dead tuples (old row versions after UPDATE/DELETE). VACUUM reclaims their space.

**What VACUUM does**:
1. Scans heap for dead tuples (xmax committed and older than oldest active xid)
2. Removes dead index entries for those tuples
3. Marks heap pages as reusable (Free Space Map update)
4. Updates the Visibility Map (enables index-only scans)
5. Advances the relfrozenxid (prevents XID wraparound)

<!-- clip index-only-scan-visibility-bit -->

**What VACUUM does NOT do**:
- Does not return space to the OS (only marks pages as reusable within the file)
- Exception: `REPACK` (and the older `VACUUM FULL` and `CLUSTER`, which it replaces) compacts the table and returns space. Plain `REPACK` holds ACCESS EXCLUSIVE for the whole rewrite. `REPACK (CONCURRENTLY)` `[19]` holds it only for the final file swap

### Autovacuum Triggers

Autovacuum fires on a table when:
```
dead_tuples > Minimum(autovacuum_vacuum_max_threshold,
                      autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × reltuples)
default:     Minimum(100,000,000, 50 + 0.2 × row_count)

For a 10M-row table: 50 + 0.2 × 10,000,000 = 2,000,050 dead tuples before autovacuum fires
For a 5B-row table:  0.2 × 5,000,000,000 = 1B, capped by the max threshold at 100,000,000
```

This means a table receiving 200K updates/day won't trigger autovacuum for 10 days — 2M dead tuples accumulate.

**What this actually says.** "Do not vacuum a table until roughly one fifth of its rows are dead — and measure that fifth against the table's whole row count, not against how fast it is churning." The gate scales with table size, so the larger the table the longer the wait, which is exactly backwards from what a hot table needs.

| Symbol | What it is |
|--------|------------|
| `dead_tuples` | Current count of dead row versions — `n_dead_tup` in `pg_stat_user_tables` |
| `autovacuum_vacuum_threshold` | Flat floor, default `50` rows. Only decisive on tiny tables |
| `autovacuum_vacuum_scale_factor` | Fraction of the table, default `0.2` — that is 20% |
| `autovacuum_vacuum_max_threshold` | Hard cap on the computed gate, default `100,000,000` dead tuples |
| `reltuples` | Planner's estimate of live rows, refreshed by the last ANALYZE |

**Walk one example.** The same 10M-row table, at the default scale factor and at the tuned one:

```
                        threshold  +  scale x reltuples      =  dead tuples needed
  default (0.2)              50    +   0.2  x 10,000,000     =  2,000,050
  tuned   (0.01)            100    +   0.01 x 10,000,000     =    100,100

  At 200,000 updates/day, time between autovacuum runs:
    default : 2,000,050 / 200,000  =  10.0 days
    tuned   :   100,100 / 200,000  =   0.5 days  --  roughly twice a day
```

The scale factor exists so autovacuum's cost stays proportional to table size rather than firing constantly on a busy small table. The trap is that proportional-to-size is the wrong shape for a large hot table: a 10M-row table and a 10-row table both wait for 20% dead, but the 10M-row table has to carry two million dead tuples to get there. That is why the per-table override below is the standard remedy — it turns the fraction back into something close to an absolute cap.

*The trigger is a single threshold gate: bloat keeps growing until the dead-tuple count crosses it, then autovacuum fires:*

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    DT(dead tuples<br/>accumulating) --> CMP{"tuples over<br/>threshold?"}
    THR(threshold<br/>50 + 0.2 × rows<br/>2,000,050 on 10M rows) --> CMP
    CMP -->|"no"| WAIT(bloat keeps growing<br/>no autovacuum yet)
    CMP -->|"yes"| FIRE(autovacuum worker<br/>fires on table)
    WAIT -.->|"next check"| CMP

    class DT req
    class THR base
    class CMP mathOp
    class WAIT lossN
    class FIRE train
```

Per-table override (recommended for high-write tables):
```sql
ALTER TABLE high_write_table SET (
    autovacuum_vacuum_scale_factor = 0.01,  -- Trigger at 1% dead tuples
    autovacuum_vacuum_threshold = 100,
    autovacuum_vacuum_cost_limit = 2000     -- 10x the default toll budget per cycle
);
```

**The idea behind it.** "Autovacuum pays a toll for every page it touches, and once its toll bill reaches the limit it must sit out the delay before it is allowed to work again." Cost-based throttling is a rate limiter with an unusual meter: it charges by how expensive the page was, not by how many pages there were.

| Symbol | What it is |
|--------|------------|
| `vacuum_cost_page_hit` | `1` unit — page was already in `shared_buffers`, nearly free |
| `vacuum_cost_page_miss` | `2` units — page had to be read from disk |
| `vacuum_cost_page_dirty` | `20` units — page was modified and must be written back |
| `autovacuum_vacuum_cost_limit` | Toll budget spendable per cycle, default `-1` (inherits `vacuum_cost_limit`, `200`) |
| `autovacuum_vacuum_cost_delay` | Sleep once the budget is spent, default `2` ms |

**Walk one example.** A workload where half the pages are already cached and half are not:

```
  average cost per page  =  0.5 x 2 (miss)  +  0.5 x 1 (hit)    =      1.5 units

  defaults  :  200 / 1.5           =     133.3 pages per cycle
               1000 ms / 2 ms      =       500 cycles per second
               133.3 x 500         =    66,667 pages/sec  =  546 MB/sec of heap

  tuned     :  2000 / 1.5          =   1,333.3 pages per cycle
               1000 ms / 2 ms      =       500 cycles per second
               1333.3 x 500        =   666,667 pages/sec (ceiling, if I/O allows)
```

Both figures are permission ceilings, not promises — real throughput stops at whatever the disk delivers, and 546 MB/sec of heap already exceeds what most attached storage can sustain. That is the practical point: at defaults the cost throttle is usually *not* the binding constraint, so the first thing to check on a lagging table is the trigger threshold (the scale factor above), not the toll. Raise `autovacuum_vacuum_cost_limit` only when you have measured that autovacuum is sleeping while the disk still has headroom; the delay is already at its practical floor of 2 ms.

**Which table goes first `[19]`.** The threshold decides whether a table is eligible; it does not decide the order. Up to PG18 a worker processes eligible tables in `pg_class` order, so a hot table can wait behind hundreds of cold ones. PG19 sorts the list by score: the maximum of five components (XID age against `autovacuum_freeze_max_age`, multixact age, dead tuples against the vacuum threshold above, inserts against the insert threshold, and changes against the analyze threshold). The XID component grows sharply past `vacuum_failsafe_age`, so a table near wraparound jumps the queue. Each component has a weight GUC (`autovacuum_vacuum_score_weight`, `autovacuum_freeze_score_weight`, and three more), default `1.0`; setting all five to `0.0` restores the old order. `pg_stat_autovacuum_scores` shows the current score of every table in the database (source: PostgreSQL 19 docs, section 24.1.6.1).

### XID Wraparound

PostgreSQL transaction IDs (XIDs) are 32-bit unsigned integers whose comparison is modular, giving ~2.1 billion usable transactions of runway. As that runway is consumed, PostgreSQL escalates in two documented steps: at 100 million transactions remaining it warns (`WARNING: database "mydb" must be vacuumed within 99985967 transactions`; the threshold was 40 million before PG19), and at fewer than 3 million remaining it refuses to assign new XIDs (`ERROR: database is not accepting commands that assign new transaction IDs to avoid wraparound data loss in database "mydb"`). It does not shut down — in-progress transactions finish and read-only transactions still start, but anything that modifies rows or truncates a relation fails until a database-wide VACUUM runs. Autovacuum's freeze pass (`autovacuum_freeze_max_age = 200M` XIDs by default) exists to keep tables frozen long before that point.

**Read it like this.** "A 32-bit counter gives you about 2.1 billion transactions of runway; freeze the old rows before that runway ends, or the server stops accepting writes to protect itself." XID comparison is modular, so only half the 32-bit space is usable — the other half is what "in the past" means.

<!-- clip transaction-ids-go-round -->

| Symbol | What it is |
|--------|------------|
| `2^31` | `2,147,483,648` — usable XID space, half of `2^32` because comparisons are modular |
| `relfrozenxid` | Oldest still-unfrozen XID in one table |
| `age(datfrozenxid)` | How many XIDs have burned since the oldest unfrozen row in the database |
| `autovacuum_freeze_max_age` | `200,000,000` default — forces a freeze vacuum regardless of dead-tuple count |

**Walk one example.** Every threshold in this module, as a fraction of the runway:

```
  usable XID space                     2^31 = 2,147,483,648      100.0%

  autovacuum_freeze_max_age             200,000,000                9.3%   routine freeze
  alert threshold (Pitfall 5)         1,000,000,000               46.6%   page someone
  emergency threshold (Pitfall 5)     1,800,000,000               83.8%   347,483,648 left
  first WARNING (100M remaining)      2,047,483,648               95.3%   still writable
  XID assignment refused (<3M left)  ~2,144,483,648               99.9%   read-only only
```

The freeze trigger sits at 9.3% for a reason: it must fire early enough that even a slow freeze pass over a multi-terabyte table finishes with the remaining 90% of the runway to spare. Pitfall 5's 72-hour `VACUUM` on a 10 TB database is exactly the scenario that headroom is sized for — a database that only starts freezing at the alert threshold may not finish before the hard stop.

*Autovacuum's freeze pass should cycle every table back to Healthy long before the alert thresholds monitored in Pitfall 5 are ever reached:*

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> Healthy
    Healthy --> Aging: transactions<br/>consume XIDs
    Aging --> Healthy: autovacuum<br/>freeze, age<br/>under 200M
    Aging --> Alert: datfrozenxid<br/>age passes<br/>1 billion
    Alert --> Emergency: age passes<br/>1.8 billion
    Emergency --> ReadOnly: under 3M XIDs left<br/>new XIDs refused
    ReadOnly --> Healthy: database-wide<br/>VACUUM

    class Healthy train
    class Aging base
    class Alert mathOp
    class Emergency lossN
    class ReadOnly frozen
```

---

## 5. Architecture Diagrams

```
VACUUM FLOW:

Table heap (8KB pages):
+------+------+------+------+------+
| page | page | page | page | page |
| live | dead | live | dead | live |
|  10  |  15  |  20  |  25  |  30  |
+------+------+------+------+------+
  VM=1   VM=0   VM=1   VM=0   VM=1   ← Visibility Map bits

VACUUM:
1. Read VM: skip pages with VM=1 (all tuples visible, no dead tuples)
2. Scan pages with VM=0: note the dead tuples (page 2: 15, page 4: 25)
3. Remove the index entries of those dead tuples
4. Go back to pages 2 and 4: free the space, mark it in FSM, set VM=1
5. Update pg_stat_user_tables.last_autovacuum

After VACUUM:
+------+------+------+------+------+
| live |  FSM | live |  FSM | live |  ← Dead tuples replaced by Free Space
| VM=1 | VM=1 | VM=1 | VM=1 | VM=1 |  ← All pages all-visible
+------+------+------+------+------+
```

*VM=1 lets VACUUM skip a page outright; only VM=0 pages get scanned, their dead tuples reclaimed into the Free Space Map, and the bit flipped back to 1 — no space returns to the OS until `REPACK` rewrites the table.*

PostgreSQL skips all-visible pages only in a run of 32 or more, so it reads every page of a table as small as this one.

<!-- clip vacuum-frees-dead-rows -->

**Query planner pipeline**: every statement passes through four fixed stages before the cost-based optimizer picks a plan from `pg_statistic` and the cost model.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q([SQL query]) --> P(Parser<br/>SQL to parse tree)
    P --> AN(Analyzer<br/>semantic analysis)
    AN --> RW(Rewriter<br/>views · security policies)
    RW --> PL{"Planner / Optimizer"}
    PL --> EX([Executor<br/>runs plan, returns rows])

    subgraph PLANOPT["Cost-based plan selection"]
        STAT(Statistics<br/>pg_statistic)
        COST(Cost model<br/>I/O and CPU)
        NODES(Plan nodes<br/>SeqScan,<br/>HashJoin)
    end

    PL -.-> STAT
    PL -.-> COST
    PL -.-> NODES

    class Q,EX io
    class P,AN,RW,PL mathOp
    class STAT,COST,NODES base
```

---

## 6. How It Works — Detailed Mechanics

### EXPLAIN ANALYZE Output

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT o.id, c.name FROM orders o JOIN customers c ON o.customer_id = c.id
WHERE o.created_at > now() - interval '30 days';

-- Example output:
Hash Join  (cost=1200.50..9800.20 rows=50000 width=32)
           (actual time=45.123..312.456 rows=48921 loops=1)
  Buffers: shared hit=2341 read=8921
  ->  Seq Scan on orders o  (cost=0..8000 rows=50000 width=12)
                             (actual time=0.012..180.3 rows=48921 loops=1)
        Filter: (created_at > (now() - '30 days'::interval))
        Rows Removed by Filter: 1500000
        Buffers: shared hit=1000 read=8000
  ->  Hash  (cost=800.00..800.00 rows=32040 width=24)
             (actual time=40.123..40.123 rows=32040 loops=1)
        ->  Seq Scan on customers c  (cost=0..800 rows=32040 width=24)
                                     (actual time=0.008..20.4 rows=32040 loops=1)

-- Reading:
-- cost=first_row_cost..total_cost
-- actual time=startup_ms..total_ms  rows=actual_rows  loops=times_executed
-- Buffers: shared hit=pages from buffer pool (fast), read=pages from disk (slow)
-- "Rows Removed by Filter" >> "rows" → missing index on created_at
```

**In plain terms.** "A sequential scan pays once for each page it streams past; an index scan pays a much steeper random-jump price for every page it has to seek to — so the index wins only while the number of pages it must seek stays small." Every cost number in an EXPLAIN plan is quoted in units of one sequential page read.

| Symbol | What it is |
|--------|------------|
| `seq_page_cost` | Cost of reading one page in sequence. Default `1.0` — the unit everything else is priced in |
| `random_page_cost` | Cost of one random page seek. Default `4.0` (spinning disk); set `1.1` on SSD |
| `cpu_index_tuple_cost` | Per-index-entry CPU charge, default `0.005` |
| `pages_to_fetch` | Heap pages the index scan must visit — at worst one per matching row, capped at the table's page count |

**Walk one example.** The `orders` scan in the plan above: 8,000 pages, 48,921 matching rows, 1,500,000 removed by the filter, so 1,548,921 rows total and 3.16% selectivity.

```
  seq scan    :  1.0 x 8,000 pages                                =   8,000
  index scan  :  0.005 x 48,921  +  4.0 x min(48,921, 8,000)
                 =  244.6  +  32,000                              =  32,245   4.03x worse
  same on SSD :  244.6  +  1.1 x 8,000                            =   9,045   1.13x worse

  Now a far more selective predicate -- only 500 matching rows:
  index scan  :  0.005 x 500  +  4.0 x 500  =  2.5 + 2,000        =   2,003   4.0x better
```

At 3.16% selectivity the planner is right to pick the Seq Scan even though an index exists — 48,921 random seeks cost four times what streaming the whole table costs. Notice what changes the verdict: dropping `random_page_cost` to `1.1` for SSD storage shrinks the gap from 4.03x to 1.13x, and cutting the matching rows to 500 flips it outright. This is why "Rows Removed by Filter" being 30.7x the returned rows is the signal to add an index — it means the predicate could be far more selective than the plan is currently able to exploit.

### Query Plan Node Types

| Node | Meaning | Best When |
|------|---------|-----------|
| Seq Scan | Full table scan | Small tables, or queries that must read a large part of the table's pages |
| Index Scan | B+tree traversal + heap fetch | Selective queries, clustered data |
| Index Only Scan | B+tree only, no heap fetch | Covering index present, VM up-to-date |
| Bitmap Index Scan | Build bitmap of row locations, then heap scan | Multiple indexes combined (OR), non-clustered |
| Nested Loop | For each outer row, scan inner | Small outer, indexed inner |
| Hash Join | Build hash table from smaller, probe with larger | Large tables, no sort requirement |
| Merge Join | Merge two sorted inputs | Both inputs already sorted on join key |

### TOAST (Oversized Attribute Storage)

PostgreSQL pages are 8KB. A row must fit in a single page (with some exceptions). When a column value exceeds ~2KB (the TOAST threshold), it is compressed and/or stored out-of-line in a TOAST table.

```
TOAST strategies per column:
PLAIN    — inline, no compression (for small types like int, float)
EXTENDED — compress then out-of-line if still too large (default for text, jsonb)
EXTERNAL — out-of-line without compression (preserve compression ability in application)
MAIN     — compress, avoid out-of-line if possible

TOAST overhead:
- Reading a TOASTed column: extra I/O to TOAST table
- TOAST table has its own indexes
- Large JSONB documents (> 2KB) are almost always TOASTed
- SELECT queries that don't access TOASTed columns pay no TOAST overhead
```

Performance pitfall: `SELECT *` on a table with large JSONB columns reads all TOAST values. `SELECT id, status` does not.

```
~2 KB threshold = 8 KB page / 4    <- one quarter of a page; the point TOAST engages
```

**Put simply.** "Anything wider than a quarter of a page gets shipped off to a side table, so a fat column costs you nothing until a query actually asks for it." The threshold is not a tuning knob you pick — it falls out of PostgreSQL's requirement that at least four rows fit on every 8 KB page.

| Symbol | What it is |
|--------|------------|
| 8 KB page | `8,192` bytes — PostgreSQL's fixed block size, the unit all I/O is done in |
| ~2 KB threshold | `2,048` bytes, exactly one quarter of a page — the point where TOAST engages |
| out-of-line | Value moved to `pg_toast_<oid>`; the heap row keeps only a small pointer |
| TOAST fetch | The extra read to reassemble the value, paid only when the column is selected |

**Walk one example.** The `events` table from Section 7, with 200 KB average JSONB payloads:

```
  page size                                  8,192 bytes
  TOAST threshold        8,192 / 4       =   2,048 bytes

  payload JSONB  200 KB  =  204,800 bytes
     204,800 / 8,192     =  25 pages' worth of data per row, all out-of-line
     204,800 / 2,048     =  100x the TOAST threshold -- never stored inline

  SELECT *           ->  heap row  +  full TOAST reassembly   =  50.0 ms
  SELECT id, status  ->  heap row only, TOAST never touched   =   0.5 ms
                                                                 --------
  speedup from not selecting the TOASTed column                     100x
```

The quarter-page rule is why the threshold exists at all: PostgreSQL cannot chain a row across pages, so without out-of-line storage a single 200 KB document would be unstorable. What the 100x gap shows is that TOAST is not a tax you pay for having a wide column — it is a tax you pay for `SELECT *`. The column is free to own and expensive only to read.

### The xmin Horizon and Idle Transactions

Section 2 names this as one of PostgreSQL's three defining operational problems, and it
is the one that makes an otherwise perfectly tuned autovacuum useless. VACUUM may only
remove a dead tuple once **no running transaction could still need to see it**. That
cutoff is the `xmin` horizon: the oldest transaction id any live snapshot might reach.
A row version that died after the horizon cannot be reclaimed. A session holds the horizon for
the tables of its own database and for the shared catalogs. Replication slots and
`hot_standby_feedback` hold it for all databases.

So a single session that wrote one row and sits in `idle in transaction` since breakfast pins the
horizon at breakfast, and every dead tuple produced since then is unreclaimable across **every
table of that database**, no matter how aggressively you tune the scale factor. Autovacuum still runs, still
consumes I/O, and reports its own defeat:

```
tuples: 0 removed, 91938201 remain, 41938201 are dead but not yet removable
removable cutoff: 918273645, which was 52000000 XIDs old when operation ended
```

<!-- clip idle-transaction-blocks-vacuum -->

`0 removed` beside a huge `dead but not yet removable` count is the signature. Four things
hold the horizon back, and you must check all four:

| Holder | Where to look |
|--------|---------------|
| Long-running or idle-in-transaction backend | `pg_stat_activity`: `backend_xid`, `backend_xmin`, `xact_start`, `state` |
| Abandoned replication slot | `pg_replication_slots`: `xmin`, `catalog_xmin` |
| Orphaned prepared transaction (2PC) | `pg_prepared_xacts` — these survive restarts and are invisible in `pg_stat_activity` |
| Standby with `hot_standby_feedback = on` | The standby's own long queries pin the *primary's* horizon |

```sql
-- Who is holding the horizon, oldest first
SELECT pid, state, backend_xid, backend_xmin, xact_start, now() - xact_start AS age, query
FROM pg_stat_activity
WHERE backend_xid IS NOT NULL OR backend_xmin IS NOT NULL
ORDER BY greatest(age(backend_xid), age(backend_xmin)) DESC;
```

The defences are timeouts, not tuning. Set `idle_in_transaction_session_timeout` to kill
sessions that open a transaction and stop talking, and `transaction_timeout` to bound the
total life of any transaction including the ones that stay busy. Both default to `0`
(disabled), which is why this bites unconfigured production systems rather than
badly-configured ones. Drop stale replication slots and orphaned prepared transactions on
sight, and treat `hot_standby_feedback = on` as a deliberate trade: it stops the standby
cancelling queries, and it pays for that by letting standby queries bloat the primary.

<!-- clip standby-reader-moves-the-cleanup-delay -->

### Partitioning

Declarative partitioning. Three types:

```sql
-- Range partitioning (most common for time-series)
CREATE TABLE orders (
    id BIGINT, created_at TIMESTAMPTZ, customer_id INT, total NUMERIC
) PARTITION BY RANGE (created_at);

CREATE TABLE orders_2024_q1 PARTITION OF orders
FOR VALUES FROM ('2024-01-01') TO ('2024-04-01');
CREATE TABLE orders_2024_q2 PARTITION OF orders
FOR VALUES FROM ('2024-04-01') TO ('2024-07-01');

-- Hash partitioning (even data distribution)
CREATE TABLE users PARTITION BY HASH (user_id);
CREATE TABLE users_p0 PARTITION OF users FOR VALUES WITH (modulus 4, remainder 0);

-- List partitioning
CREATE TABLE orders PARTITION BY LIST (region);
CREATE TABLE orders_us PARTITION OF orders FOR VALUES IN ('us-east', 'us-west');
```

**Partition pruning**: PostgreSQL evaluates partition constraints at query planning time. Query `WHERE created_at > '2024-07-01'` only scans the relevant partitions — others are excluded from the plan. For values that are known only at run time (`now()`, a parameter of a prepared statement, a subquery), PostgreSQL prunes again during execution.

**Partition-wise joins**: PostgreSQL can join two identically partitioned tables partition-by-partition, enabling parallel execution. Off by default — enable with `enable_partitionwise_join = on` (and `enable_partitionwise_aggregate = on`), which costs extra planner memory and time.

### What changes in PostgreSQL 19

PostgreSQL 19.0 was released on 2026-11-19. Two of its changes rewrite the long-standing
advice on bloat and plan stability, and a set of **default changes** alter behaviour on
upgrade without anyone editing a config file.

**`REPACK` and `REPACK (CONCURRENTLY)`: bloat reclamation moves in-core.** Before 19 the
advice was to prefer the `pg_repack` extension over `VACUUM FULL`, because `VACUUM FULL` takes
an ACCESS EXCLUSIVE lock for the whole rewrite. PG19 makes that a built-in command:
`REPACK` replaces `VACUUM FULL` and `CLUSTER` (both old commands still run), and
`REPACK (CONCURRENTLY)` holds only SHARE UPDATE EXCLUSIVE for the copy, replays concurrent
changes through logical decoding, and takes ACCESS EXCLUSIVE only for the final file swap.
Each concurrent run uses a slot from `max_repack_replication_slots` (default `5`); §10
Pitfall 6 lists where it is refused. On PG19 the answer to "how do I shrink this table" is
one SQL statement. `pg_repack` stays for partitioned tables, which `REPACK (CONCURRENTLY)`
rejects, and for servers still on 18 or earlier. `pg_stat_progress_repack` reports progress
for `REPACK`, `CLUSTER` and `VACUUM FULL`.

**`pg_plan_advice` — plan stability, finally.** Postgres has never had Oracle-style hints in
core, so the only levers for a plan that flips under you were `enable_*` GUCs, statistics
tuning, and query rewriting. PG19 adds the `pg_plan_advice` extension, plus `pg_stash_advice`
to apply advice automatically by query identifier. That means a plan you have verified can
be pinned to the query that produced it, which is the missing piece in every "the plan
changed at 3am after autovacuum updated the stats" incident.

**Parallel autovacuum** (`autovacuum_max_parallel_workers`, default `0`, plus the per-table
`autovacuum_parallel_workers`) lets a single autovacuum run parallelise its index vacuum
phase, which dominates on a wide table with many indexes. It is off until you raise the GUC.

**Autovacuum scoring** orders eligible tables by a weighted score instead of `pg_class`
order, with per-table scores in `pg_stat_autovacuum_scores` (see Autovacuum Triggers in §4).

**Default and compatibility changes that matter on upgrade:**

| Setting | PG18 default | PG19 default | Consequence |
|---|---|---|---|
| `jit` | `on` (since PG12) | **`off`** | JIT compilation added latency to short OLTP queries for no benefit on most workloads. Analytical queries that relied on it must now enable it explicitly. |
| `default_toast_compression` | `pglz` | **`lz4`** | LZ4 compresses and decompresses faster than pglz at a slightly lower ratio. New TOASTed values use LZ4; existing pglz values stay readable, so this is a forward-only change. |
| `max_locks_per_transaction` | `64` | **`128`** | Lock table allocation changed, so the new default holds the same number of locks as `64` did. A tuned value carried over from PG18 must be doubled to keep its capacity. |
| `log_lock_waits` | `off` | **`on`** | Any wait longer than `deadlock_timeout` (1 s) is logged, so lock-heavy workloads see more log volume after upgrade. |
| `standard_conforming_strings` | settable | **always `on`** | A dump taken by a pre-19 `pg_dump` from a server with the setting `off` does not load correctly. Dump with the PG19 `pg_dump`. `escape_string_warning` is gone. |
| `md5_password_warnings` | n/a | **`on`** | Every successful MD5 password login emits a warning. Move roles to SCRAM-SHA-256. |
| XID / multixact wraparound warning | 40M left | **100M left** | The `must be vacuumed within N transactions` warning starts earlier, so an alert keyed on its first appearance fires sooner. |
| `io_workers` | fixed count | **removed** | `io_method = worker` now sizes its pool between `io_min_workers` and `io_max_workers`. A config file that sets `io_workers` must drop the line. |
| Parallel `VACUUM` cost delay | per worker | **shared** | Leader and workers share one cost-based delay budget, so a parallel `VACUUM` with a cost delay can run slower than on 18. |

- RADIUS auth is removed in PG19. `pg_hba.conf` lines with `radius` stop working. PostgreSQL only spoke RADIUS over UDP, which the project judged unfixably insecure.

Also in 19: an ordinary table scan can set all-visible bits in the visibility map, which
used to need `VACUUM` or `COPY ... FREEZE`, so index-only scans on insert-mostly tables reach
zero heap fetches sooner. SQL/PGQ property-graph queries, `FOR PORTION OF` temporal
`UPDATE`/`DELETE` and online data checksum toggling were committed during the 19 cycle and
reverted before release. `ALTER TABLE ... MERGE PARTITIONS` / `SPLIT PARTITIONS` is not in
19 either.

---

## 7. Real-World Examples

- **Table bloat from high UPDATE rate**: A ride-sharing app updates trip status 10 times per trip. 1M trips/day = 10M updates/day. Without proper autovacuum tuning, the trips table grows 5x its live data size in weeks.
- **Replication slot filling disk**: A logical replication subscriber went offline for 48 hours. The replication slot retained all WAL from the past 48 hours — 400GB accumulated in pg_wal, filling the disk, crashing the primary.
- **EXPLAIN shows bad plan from stale stats**: After a bulk data load (50M rows inserted in one batch), `autovacuum_analyze_threshold` was not triggered (table stats showed 0 rows — the load happened faster than autovacuum). Queries got sequential scans instead of index scans. Fix: `ANALYZE table_name` after bulk loads.
- **TOAST causing unexpected query slowness**: `SELECT * FROM events WHERE id = 42` was taking 50ms. The events table had a `payload JSONB` column with 200KB average document size. `SELECT id, status FROM events WHERE id = 42` took 0.5ms. Fix: `SELECT` only needed columns.

---

## 8. Tradeoffs

| Feature | Benefit | Tradeoff |
|---------|---------|----------|
| MVCC | Read/write concurrency, no reader-writer blocking | Dead tuples require VACUUM |
| Autovacuum | Automatic maintenance | Can lag behind write load; must be tuned |
| Logical replication | Cross-version replication, CDC | Replication slots accumulate WAL if consumer is slow |
| Declarative partitioning | Partition pruning, easier maintenance | Planning overhead for queries across many partitions |
| Extensions (pgvector, TimescaleDB) | Rich functionality | Upgrade compatibility, support concerns |
| Per-process model | Isolation, crash safety | High RAM per connection; needs PgBouncer at scale |

---

## 9. When to Use / When NOT to Use

**PostgreSQL is the right choice when**:
- ACID compliance required
- Complex queries (joins, CTEs, window functions, JSONB)
- Need PostGIS, pgvector, TimescaleDB, or other extensions
- Strong consistency requirements
- Team has SQL expertise

**Consider alternatives when**:
- Write throughput exceeds 100K-1M writes/second (consider Cassandra or partitioning across multiple PostgreSQL shards)
- Horizontal scale required beyond a single primary + replicas (consider Citus or CockroachDB)
- Schema-free document storage at extreme scale (consider MongoDB)
- Analytics on petabyte-scale (consider ClickHouse or BigQuery)

---

## 10. Common Pitfalls

**Pitfall 1: Replication slot left behind → disk fill**
A developer created a logical replication slot for testing, then forgot to drop it when stopping the subscriber. The slot caused WAL to accumulate indefinitely. Three days later, the primary's data volume filled, PostgreSQL shut down. Fix: monitor `pg_replication_slots WHERE active = false` and alert when `pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)` > 10GB.

<!-- clip replication-slot-fills-disk -->

**Pitfall 2: Autovacuum disabled on large table**
A team disabled autovacuum on their largest table (1 billion rows) to reduce I/O. After 6 months, the table had 800M dead tuples. A `VACUUM FULL` (needed to reclaim space) required 24 hours with an ACCESS EXCLUSIVE lock — production downtime. Fix: never disable autovacuum on production tables. Instead, tune its cost settings to be less aggressive but never stop it. On PG19, `REPACK (CONCURRENTLY)` does the same rewrite and holds ACCESS EXCLUSIVE only for the final file swap.

**Pitfall 3: Forgetting ANALYZE after bulk load**
```sql
-- Bulk load 50M rows
COPY orders FROM '/tmp/orders.csv';
-- Statistics not updated until autovacuum_analyze fires (may take hours)
-- In the meantime, planner thinks table has 0 rows → bad plans
-- Fix:
ANALYZE orders;
-- Or before loading:
BEGIN;
COPY orders FROM '/tmp/orders.csv';
ANALYZE orders;
COMMIT;
```

**Pitfall 4: TOO many partitions slowing query planning**
A table with 3650 daily partitions (10 years of data). Every query went through the planner checking all 3650 partition constraints — planning took 500ms even for simple queries. Fix: make sure `enable_partition_pruning` is on (it is by default — `constraint_exclusion` governs the older inheritance-based scheme, not declarative partitions) and that the WHERE clause references the partition key directly, so pruning happens at plan time. If planning is still the bottleneck, range-partition by month (120 partitions) with sub-partitioning by day.

**Pitfall 5: XID wraparound emergency**
An orphaned prepared transaction held the xmin horizon of a database, so even the forced anti-wraparound autovacuum, which runs also with `autovacuum = off`, could not freeze newer rows. After 2 years, the oldest unfrozen XID was within 10M of wraparound, and the log filled with `WARNING: database "app" must be vacuumed within 9998412 transactions`. When it crossed the 3M mark PostgreSQL began rejecting every statement that assigns an XID — `ERROR: database is not accepting commands that assign new transaction IDs to avoid wraparound data loss` — leaving the application able to read but not write. Emergency procedure: roll back the prepared transaction, then run a plain database-wide `VACUUM` (the PostgreSQL docs advise against `VACUUM FREEZE` here, because it does more work than needed). Took 72 hours on a 10TB database. Fix: monitor `age(datfrozenxid)` for all databases. Alert at 1 billion XIDs, emergency at 1.8 billion.

**Pitfall 6: `REPACK (CONCURRENTLY)` refused or failed on PG19**
A team upgraded to PG19 and scheduled `REPACK (CONCURRENTLY)` across 8 bloated tables in parallel. Three were refused at once: each concurrent repack captures changes through logical decoding and needs its own replication slot, and `max_repack_replication_slots` defaults to `5` and only changes at server start. Two more were refused because the tables had no primary key or index-based replica identity. Other hard limits: the option is rejected on partitioned and UNLOGGED tables and inside a transaction block, the run fails if more than about 104 million rows are updated or deleted during it, and it is not MVCC-safe, so a transaction whose snapshot predates the repack sees the table as empty after it commits. Fix: size `max_repack_replication_slots` for the parallelism you plan, check the replica identity first, run it in low-write windows, and keep `pg_repack` for partitioned tables.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `pg_stat_activity` | Active queries, lock waits, transaction duration |
| `pg_stat_checkpointer` | Checkpoint counts, timing and buffers written by the checkpointer |
| `pg_stat_bgwriter` | Background writer activity (`buffers_clean`, `maxwritten_clean`) |
| `pg_stat_replication` | WAL sender lag per replica |
| `pg_replication_slots` | Slot name, active status, restart_lsn |
| `pg_stat_user_tables` | Autovacuum timing, dead tuple count, bloat estimation |
| `pg_stat_statements` | Top N queries by total time, calls, mean time |
| `pg_stat_progress_vacuum` | Live VACUUM progress on large tables |
| `pgstattuple` | Precise bloat measurement (dead_tuple_percent) |
| `pg_partman` | Extension for automated partition management |
| `WAL-G / pgBackRest` | WAL archiving, PITR, compressed backups |
| `Patroni` | High availability, automatic failover using etcd/Consul |
| `PgBouncer` | Connection pooling (session, transaction, statement modes) |
| `pg_plan_advice` / `pg_stash_advice` | `[19]` Planner control and plan stability — attach advice to a query id |

---

## 12. Interview Questions with Answers

**Q: Why does PostgreSQL bloat under heavy UPDATE workloads?**
**Short:** PostgreSQL never updates rows in place, so every UPDATE leaves a dead tuple that bloats the heap until VACUUM reclaims it.

PostgreSQL implements MVCC by never modifying rows in-place. Every UPDATE creates a new row version (new xmin, old row marked with xmax). The old version remains in the heap as a "dead tuple" until VACUUM reclaims it. Under heavy UPDATE workloads, dead tuples accumulate faster than VACUUM can clean them. Each dead tuple still occupies its 23-byte heap tuple header plus the full row payload, and a 4-byte line pointer on the page. A 10M-row table taking 1M updates/day accumulates 7M dead tuples in a week if autovacuum never catches up. The heap file grows, sequential scans read more pages, index scans return dead rows that must be filtered — all degrading performance.

**Q: Autovacuum is running constantly but n_dead_tup keeps climbing — what is holding the xmin horizon?**
**Short:** n_dead_tup keeps climbing when a long transaction, stale replication slot, orphaned prepared transaction, or standby feedback pins the xmin horizon that VACUUM can't cross.

VACUUM can only remove a dead tuple once no running transaction could still need to see it, and that cutoff — the xmin horizon — is held for the whole database by its oldest open transaction or snapshot. The signature in the VACUUM log is `tuples: 0 removed` next to a large `are dead but not yet removable` count, with a `removable cutoff` that is many XIDs old. When you see that, tuning the scale factor cannot help, because autovacuum is already running and is simply forbidden to reclaim anything. Four things hold the horizon and you have to check all four: a long-running or `idle in transaction` backend (`pg_stat_activity.backend_xid`, `backend_xmin` and `xact_start`), an abandoned replication slot (`pg_replication_slots.xmin` and `catalog_xmin`), an orphaned prepared transaction (`pg_prepared_xacts`, which survives restarts and never appears in `pg_stat_activity`), and a standby running `hot_standby_feedback = on`, whose long queries pin the primary's horizon rather than its own. The fixes are timeouts, not tuning: `idle_in_transaction_session_timeout` bounds a session that opens a transaction and stops talking, and `transaction_timeout` bounds the total life of any transaction including a busy one. Both default to 0, meaning disabled, which is why this bites unconfigured production systems. Drop stale slots and orphaned prepared transactions on sight, and treat `hot_standby_feedback = on` as a deliberate trade of primary bloat for fewer standby query cancellations.

**Q: How do you tune autovacuum for a high-write table?**
**Short:** Tuning autovacuum for a high-write table mainly means lowering autovacuum_vacuum_scale_factor so it triggers at a few percent dead tuples instead of twenty.

Default autovacuum triggers too late for high-write tables. Three knobs, in order of impact: (1) `autovacuum_vacuum_scale_factor`: lower from 0.2 to 0.01-0.05 to trigger vacuum at 1-5% dead tuples instead of 20% — this is almost always the real fix. (2) `autovacuum_vacuum_cost_limit`: raise from the inherited 200 to 800-2000 so each cycle cleans more pages before sleeping. (3) `autovacuum_max_workers`: raise from 3 if many tables queue at once; since PostgreSQL 18 it is changeable without a restart, up to `autovacuum_worker_slots` (default 16). Note `autovacuum_vacuum_cost_delay` is already 2ms by default — there is nothing left to win there. Apply per-table: `ALTER TABLE t SET (autovacuum_vacuum_scale_factor=0.01, autovacuum_vacuum_cost_limit=2000)`. Monitor effectiveness via `pg_stat_user_tables.n_dead_tup` trending down after each autovacuum run.

**Q: When does the query planner choose a sequential scan over an index scan?**
**Short:** The planner picks a sequential scan when the random page reads of an index scan cost more than a read of the whole table. No fixed percent of rows decides it.

The planner estimates cost for both plans. Sequential scan cost = `seq_page_cost × pages`. Index scan cost = `(cpu_index_tuple_cost × index_tuples) + (random_page_cost × pages_to_fetch)`. No fixed percent of rows decides it. At `random_page_cost=4`, an index scan loses when it must fetch more than about one quarter of the table's pages in random order. When the matching rows are spread over the table, that can be far below 1% of the rows: 2,000 of the 8,000 pages in the `orders` example of section 6 is about 0.13% of its 1,548,921 rows. When the rows lie in index order (correlation near 1), the reads are nearly sequential and the index wins for a much larger share. On SSDs, set `random_page_cost=1.1` so the planner prefers index scans for a larger share of the rows. Also: if the planner's row estimate is wrong (stale statistics), it may choose seq scan when an index would be faster. Fix with `ANALYZE table`.

**Q: What is a replication slot and what are the risks?**
**Short:** A replication slot keeps WAL from being removed until its consumer catches up, so an abandoned slot can fill disk with retained WAL indefinitely.

A replication slot tracks how far a WAL consumer (replica or logical subscriber) has consumed the WAL stream. The primary will not remove WAL segments needed by any slot, even an inactive one. Risk: if a replica goes offline or a logical subscriber stops consuming, the slot retains WAL indefinitely — `restart_lsn` stops advancing — WAL accumulates in `pg_wal`, filling disk. Mitigation: set `max_slot_wal_keep_size = '10GB'` (default `-1`, unlimited) to limit WAL retention per slot. Alert when `pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) > 5GB`. Drop unused slots promptly.

**Q: What is TOAST, and when does it cause performance problems?**
**Short:** TOAST stores large column values out-of-line, so selecting unused big JSONB or text columns forces extra I/O that SELECT * triggers needlessly.

TOAST (The Oversized Attribute Storage Technique) stores large column values (text, jsonb, bytea > ~2KB) out-of-line in a separate table (`pg_toast_<oid>`). Reading a TOASTed column requires a join to the TOAST table — an extra I/O. Performance problems: (1) `SELECT *` on tables with large JSONB/text fields reads all TOAST data even if unused. (2) Very large documents (1MB+) cause single-row fetch times to exceed 10ms due to TOAST decompression. (3) TOAST tables accumulate dead entries that need their own VACUUM. Fix: select only needed columns, consider splitting large columns to separate tables, set column to STORAGE EXTERNAL to skip compression overhead if application compresses.

**Q: How does logical replication differ from streaming replication, and when do you use each?**
**Short:** Streaming replication copies WAL byte-for-byte for same-version failover, while logical replication decodes changes per table for cross-version and selective replication.

Streaming replication: physical (byte-level) WAL copy to replica. Replica is binary-identical to primary. Supports: standby queries, failover promotion. Requires: same PostgreSQL major version. Logical replication: decodes WAL into logical change events (INSERT/UPDATE/DELETE per table). Supports: cross-version replication, selective table replication, external CDC consumers (Debezium). Requires: logical decoding on the publisher. On PG19 a server at the default `wal_level=replica` turns logical decoding on by itself when it is needed, with no restart (`effective_wal_level` shows the level in force); before 19 you had to set `wal_level=logical` and restart. Use streaming for HA/failover replicas. Use logical for: zero-downtime major version upgrades, replicating select tables to a replica, feeding changes to Kafka/data warehouse via Debezium.

**Q: What is the Free Space Map and how does it work with VACUUM?**
**Short:** The Free Space Map tracks reusable space freed by VACUUM so new inserts can reuse existing heap pages instead of always extending the file.

The Free Space Map (FSM) is a data structure tracking how much free space is available in each heap page. When VACUUM reclaims dead tuples, it updates the FSM to mark those pages as available for future inserts. When PostgreSQL needs to INSERT a new row, it consults the FSM to find a page with sufficient free space. Without FSM updates, inserts would always extend the heap file even when free space existed within it. With proper VACUUM, the FSM allows reuse of freed space, preventing unbounded table growth.

**Q: How do you diagnose and fix table bloat?**
**Short:** Table bloat is estimated from n_dead_tup, confirmed with pgstattuple, and reclaimed with VACUUM, or REPACK (CONCURRENTLY) when the file itself needs to shrink.

Estimate it from `pg_stat_user_tables.n_dead_tup`, confirm it with `pgstattuple`, then reclaim it with plain `VACUUM` or, if the file itself must shrink, with `REPACK (CONCURRENTLY)`. The queries below run in that order.
```sql
-- Estimate bloat (quick):
SELECT relname, n_dead_tup, n_live_tup,
       round(n_dead_tup::numeric / NULLIF(n_live_tup+n_dead_tup, 0) * 100, 2) AS dead_pct,
       last_autovacuum
FROM pg_stat_user_tables
WHERE n_dead_tup > 1000000
ORDER BY dead_pct DESC;

-- Precise measurement (slow, locks):
CREATE EXTENSION pgstattuple;
SELECT * FROM pgstattuple('large_table');
-- dead_tuple_percent > 20% → needs VACUUM

-- Fix without downtime:
VACUUM ANALYZE large_table;  -- Reclaims dead space within file

-- Fix with OS space reclaim (downtime required):
REPACK large_table;  -- ACCESS EXCLUSIVE for the whole rewrite, shrinks on disk

-- Fix online: ACCESS EXCLUSIVE only for the final file swap
REPACK (CONCURRENTLY) large_table;  -- needs a primary key or index-based replica identity

-- Partitioned tables (CONCURRENTLY rejects them): the pg_repack extension, run per partition
-- pg_repack -t large_table_2026_11
```

**Q: What is pg_stat_statements and how do you use it for query optimization?**
**Short:** pg_stat_statements tracks per-normalized-query call counts and execution time, making it the primary tool for finding the queries consuming the most total time.

`pg_stat_statements` is a PostgreSQL extension that tracks statistics for every normalized query (parameters replaced with $1, $2). Key columns: `total_exec_time` (total CPU+wait time), `calls` (how many times), `mean_exec_time` (avg latency), `stddev_exec_time` (latency variance — high stddev suggests occasional bad plans). Usage: `SELECT query, calls, mean_exec_time, total_exec_time FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 20` — finds queries consuming the most total time. Enable with `shared_preload_libraries = 'pg_stat_statements'` and `pg_stat_statements.max = 5000`.

**Q: How does PostgreSQL's query planner use statistics, and what happens when they're stale?**
**Short:** Stale pg_statistic entries after a bulk load can make the planner wildly misestimate row counts, causing bad join orders and algorithm choices until ANALYZE runs.

The planner estimates row counts from `pg_statistic`, which ANALYZE populates. What it stores per column: a histogram (100 buckets by default, set by `default_statistics_target`), `n_distinct`, the correlation between physical order and value order, and the most common values with their frequencies. Stale statistics: after a bulk load or schema change, `pg_statistic` shows old row counts and distributions. The planner may estimate 100 rows when the actual result is 1M rows — leading to wrong join order (small table should be hash-built, not the large one), wrong join algorithm (nested loop instead of hash join), and sequential scans where indexes would be faster. Fix: `ANALYZE table_name` after bulk operations. Permanent fix: adjust `default_statistics_target = 200` (more histogram buckets) for columns with non-uniform distributions.

**Q: How does partition pruning work, and when does it fail?**
**Short:** Partition pruning skips partitions that cannot match, at plan time for constants and at execution start for stable functions like now(). A volatile function defeats it.

Partition pruning eliminates partitions from query planning when their constraint ranges are incompatible with query predicates. For `WHERE created_at > '2024-07-01'`, the planner checks each partition's `FOR VALUES FROM... TO...` constraint — only partitions overlapping with 2024-07-01+ are scanned. `now()` does not defeat pruning. It is stable, so the planner cannot use its value, but the executor prunes at plan start and EXPLAIN shows `Subplans Removed: N`. Pruning fails when: (1) The partition key is compared with a volatile expression, such as `clock_timestamp()`. (2) The WHERE clause wraps the key in an expression that is not the partition key, such as `date_trunc('day', created_at)`. The number of partitions is a separate cost: the planner handles up to a few thousand well when a query prunes all but a few. Fix: use `enable_partition_pruning = on` (default), ensure WHERE predicates directly reference the partition key.

**Q: What is the difference between VACUUM and VACUUM FULL?**
**Short:** Plain VACUUM reclaims space for reuse without blocking reads or writes, while VACUUM FULL (now REPACK) rewrites the file to shrink it on disk under an exclusive lock.

VACUUM: marks dead tuples as reusable, updates FSM and VM, removes dead index entries, advances relfrozenxid. Does NOT lock the table (allows concurrent reads and writes). Does NOT return disk space to OS. File size does not shrink. VACUUM FULL: acquires ACCESS EXCLUSIVE lock (blocks all reads and writes). Copies all live tuples to a new file, drops the old file. Actual disk space returned to OS. Table file shrinks to minimum size. Used when: table bloat is so severe it's causing storage issues. PostgreSQL 19 folds `VACUUM FULL` and `CLUSTER` into one command, `REPACK`; both old names still run. The alternative without a long lock is `REPACK (CONCURRENTLY)`: it copies under SHARE UPDATE EXCLUSIVE, replays concurrent changes through logical decoding, and takes ACCESS EXCLUSIVE only for the final file swap. Always prefer `REPACK (CONCURRENTLY)` over VACUUM FULL in production, and use the `pg_repack` extension for partitioned tables, which the concurrent form rejects.

**Q: How does the autovacuum cost-based throttling work?**
**Short:** Autovacuum's cost-based throttling sleeps briefly after accumulating a cost budget from page reads and dirties, though on modern hardware the trigger threshold usually lags before the throttle does.

Autovacuum reads pages into the buffer pool and applies CPU cycles. Without throttling, autovacuum would consume all I/O bandwidth, degrading query performance. Cost-based throttling: after accumulating `autovacuum_vacuum_cost_limit` cost units (default `-1`, meaning it inherits `vacuum_cost_limit` = 200), autovacuum sleeps for `autovacuum_vacuum_cost_delay` (default 2ms). Costs: reading a page from disk = `vacuum_cost_page_miss` (2), reading from cache = `vacuum_cost_page_hit` (1), writing a dirty page = `vacuum_cost_page_dirty` (20). With defaults and a half-cached workload, autovacuum can process ~200/(0.5×2 + 0.5×1) ≈ 133 pages before sleeping 2ms — roughly 66,000 pages/second, or 546 MB/s of heap, which already exceeds most attached storage. So on modern defaults the throttle is rarely what makes autovacuum lag; the trigger threshold usually is. Raise `autovacuum_vacuum_cost_limit` to 2000 only after confirming autovacuum is sleeping while the disk still has headroom.

**Q: What is the pg_hba.conf file and how does it control authentication?**
**Short:** pg_hba.conf matches connection attempts top-to-bottom against database, user, and address rules to decide which authentication method applies.

`pg_hba.conf` (Host-Based Authentication) defines who can connect to which databases using which authentication methods. Format: `TYPE DATABASE USER ADDRESS METHOD OPTIONS`. Connection request matches rules top-to-bottom; first match wins. Methods: `trust` (no password — never in production), `scram-sha-256` (salted challenge-response; the `password_encryption` default), `cert` (TLS client certificate), `oauth` (OAuth 2.0 bearer tokens), `ldap`. PostgreSQL 19 removed `radius`, so a `pg_hba.conf` line that uses it stops working. Best practice: use `scram-sha-256` for password auth, `cert` for service-to-service, and `reject` as a catch-all at the bottom.

**Q: How do you achieve zero-downtime major version upgrades of PostgreSQL?**
**Short:** Zero-downtime PostgreSQL major version upgrades typically use logical replication to a new-version subscriber, cutting over once it catches up.

PostgreSQL major versions (17→18→19) require a full dump+restore or pg_upgrade. Zero-downtime options: (1) `pg_upgrade --check` then `pg_upgrade` with link mode — fast but requires a maintenance window; from PostgreSQL 17 onward it also carries logical replication slots and subscriptions forward, so logical subscribers do not need a fresh copy (physical standbys still need a rebuild or an rsync). (2) Logical replication: set up a PG19 subscriber, replicate all tables from PG18, wait for lag to catch up, switch the application to PG19, drop PG18. Requires `wal_level=logical` on PG18. Limitations: a PG18 publisher cannot publish sequences, so sync them by hand at cutover (from PG19 on, a publication can include `ALL SEQUENCES` and `ALTER SUBSCRIPTION ... REFRESH SEQUENCES` syncs them); DDL changes not replicated. (3) `pg_createsubscriber` converts an existing physical standby into a logical subscriber in place, which skips the initial data copy entirely — the fastest route for large databases. The logical replication path allows < 1 minute of downtime for the cutover (stop PG18 writes, apply remaining lag, restart app against PG19).

**Q: What is the Visibility Map and how does it accelerate index-only scans?**
**Short:** The Visibility Map's all-visible bit lets an index-only scan skip the heap entirely for pages VACUUM has confirmed contain only visible rows.

The Visibility Map is 2 bits per heap page — all-visible and all-frozen — and the all-visible bit is what lets an index-only scan skip the heap. VACUUM sets both bits, and from PG19 an ordinary table scan can also set the all-visible bit (before 19 only VACUUM and `COPY ... FREEZE` could). For each matching row in the index, PostgreSQL checks whether that row's page is marked all-visible. If yes: return the index data without visiting the heap (no heap I/O). If no: visit the heap to check MVCC visibility. After `VACUUM`, all pages get the all-visible bit set (if all dead tuples were cleaned). After INSERTs/UPDATEs, the bit is cleared for affected pages. `n_dead_tup = 0` in `pg_stat_user_tables` and `heap_fetches = 0` in EXPLAIN confirm index-only scans are fully effective.

**Q: How do autovacuum workers run, and how do you scale them?**
**Short:** autovacuum_max_workers caps how many tables can be vacuumed concurrently, so a fleet of hundreds of tables often needs that limit raised to avoid a growing backlog.

`autovacuum_max_workers` (default 3) limits concurrent autovacuum processes. Each worker handles one table at a time. If more than 3 tables simultaneously need vacuuming (common in large deployments with hundreds of tables), some tables queue and bloat grows unchecked. Scaling: increase `autovacuum_max_workers = 6-10` (increases RAM usage by ~5MB per worker). Also increase `autovacuum_vacuum_cost_limit` per worker. On PG19 two more levers exist: the queue is ordered by a per-table score (wraparound risk first, visible in `pg_stat_autovacuum_scores`) instead of `pg_class` order, and `autovacuum_max_parallel_workers` with the per-table `autovacuum_parallel_workers` lets one worker vacuum a many-index table's indexes in parallel. Monitor: `SELECT relname, last_autovacuum, n_dead_tup FROM pg_stat_user_tables ORDER BY n_dead_tup DESC` — if multiple high-dead-tup tables, autovacuum is falling behind.

---

## 13. Best Practices

1. Never disable autovacuum on production tables. Instead, tune its cost settings per table.
2. Monitor replication slot lag: `pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)`. Alert > 5GB.
3. Set `max_slot_wal_keep_size = '10GB'` (default `-1`, unlimited) to prevent disk fill from lagging slots.
4. After bulk loads, always run `ANALYZE table_name` explicitly.
5. Use `pg_stat_statements` with `pg_stat_statements.track = all` in production.
6. Set connection-level timeouts: `lock_timeout='10s'`, `idle_in_transaction_session_timeout='5min'`.
7. Use `REPACK (CONCURRENTLY)` instead of `VACUUM FULL` to reclaim bloat without downtime; keep `pg_repack` for partitioned tables.
8. For large tables, set per-table autovacuum parameters rather than changing global settings.
9. Set `random_page_cost = 1.1` for SSD storage; `effective_cache_size = 75% RAM`.
10. Partition large tables (> 100GB) by time or hash for manageability and partition pruning.

---

## 14. Case Study

**Scenario**: A SaaS platform's PostgreSQL database starts experiencing 10-30 second query latency spikes twice daily. The database is an RDS PostgreSQL 18 instance (16 vCPU, 64GB RAM). Table: `events` (5B rows, 2TB heap). Daily write rate: 50M rows inserted, 20M rows updated.

**Diagnosis sequence**:
```sql
-- Step 1: Find most time-consuming queries
SELECT query, calls, total_exec_time/1000 AS total_sec, mean_exec_time AS mean_ms
FROM pg_stat_statements
ORDER BY total_exec_time DESC LIMIT 10;
-- Top query: SELECT * FROM events WHERE tenant_id=$1 AND ts > $2
-- mean=35ms, but max inferred from stddev is 30,000ms (stddev=4000ms)

-- Step 2: Check table health
SELECT n_live_tup, n_dead_tup, last_autovacuum, last_autoanalyze
FROM pg_stat_user_tables WHERE relname = 'events';
-- Result: n_dead_tup=850000000 (850M!), last_autovacuum=3 hours ago

-- Step 3: Autovacuum effectiveness
SELECT * FROM pg_stat_progress_vacuum WHERE relname = 'events';
-- Shows: autovacuum has been running for 2.5 hours, 15% complete
-- Phase: vacuuming indexes (slow due to 12 indexes on events table)
```

**Root cause**: Autovacuum cannot keep pace. 20M daily updates create 20M dead tuples/day. Autovacuum default settings clean ~5M dead tuples/day on a 2TB table (too slow), so the backlog grows ~15M/day and reaches 850M in under two months. Against 5B live rows that is 17% dead, inflating every heap scan by about 1.2x — but the real cost is the vacuum itself: each pass must walk all 12 indexes on `events`, which is why a single pass was still 15% complete after 2.5 hours and why the spikes are periodic rather than constant.

**Fix**:
```sql
-- 1. Immediate: manual VACUUM (not FULL) to catch up
VACUUM (VERBOSE, ANALYZE) events;
-- Runs for 6 hours, cleans 850M dead tuples

-- 2. Per-table autovacuum tuning
ALTER TABLE events SET (
    autovacuum_vacuum_scale_factor = 0.005,   -- 0.5% of rows (was 20%)
    autovacuum_vacuum_cost_limit = 2000,      -- 10x the inherited 200 budget
    autovacuum_analyze_scale_factor = 0.01    -- Analyze at 1% change
);

-- 3. Partition table by month to reduce per-partition dead tuple accumulation
-- (Future work: pg_partman for automated partition creation/retention)

-- 4. Add index to stop sequential scans
CREATE INDEX CONCURRENTLY idx_events_tenant_ts ON events (tenant_id, ts DESC);
```

**Result**: Daily dead tuple growth from 20M to ~500K after tuning (autovacuum now runs continuously and keeps pace). Query latency spikes: eliminated. Autovacuum completes table passes in 45 minutes instead of 10 hours. The partition strategy was planned for next quarter's migration.
