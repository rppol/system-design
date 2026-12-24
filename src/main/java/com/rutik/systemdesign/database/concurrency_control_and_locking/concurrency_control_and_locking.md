# Concurrency Control and Locking

## 1. Concept Overview

Concurrency control ensures that concurrent database transactions produce results equivalent to some serial execution. Two main approaches: pessimistic (locking — block conflicting operations) and optimistic (MVCC — allow concurrent reads/writes, detect conflicts at commit). Understanding when each wins, and the specific lock types and anomalies involved, is critical for building correct concurrent applications.

For lock contention on a hot ledger account and the batching and sub-account fixes, see [Hot Accounts and Ledger Scaling](../../fintech/double_entry_ledger_design/hot_accounts_and_ledger_scaling.md) in `fintech/`.

---

## 2. Intuition

- **Pessimistic locking** is like a bathroom with a key: only one person at a time, everyone else waits at the door.
- **MVCC** is like a document with version history: readers see the last committed version while writers create a new one — no waiting.
- **Key insight**: Most read-heavy workloads benefit enormously from MVCC (readers never block). Write-heavy workloads with conflicting keys still require row-level locks even in MVCC systems.

---

## 3. Core Principles

### Lock Compatibility Matrix

```
           S (Shared)   X (Exclusive)   U (Update)
S            Yes           No              Yes
X            No            No              No
U            Yes           No              No

IS (Intent Shared)    compatible with: IS, IX, S, U, SIX
IX (Intent Exclusive) compatible with: IS, IX
SIX (Share + IX)      compatible with: IS

Intent locks (IS, IX) are placed on parent objects (table, page)
to prevent conflicting locks on children without scanning all child locks.
```

**What this actually says.** "Any number of readers may share a row, but a writer needs it to itself."

The matrix looks like nine independent facts, but it collapses to a single rule: `S` conflicts only with `X`; `X` conflicts with everything. Everything else in the table is bookkeeping that lets the engine reach that answer without walking every child lock.

| Symbol | What it is |
|--------|------------|
| `S` (Shared) | Read lock. Held while a transaction reads a row it must not see change |
| `X` (Exclusive) | Write lock. Held while a transaction modifies a row |
| `U` (Update) | "I am reading this, and I intend to upgrade to `X`." Blocks other `U` holders so two readers cannot both decide to upgrade |
| `IS` / `IX` | Intent locks on the *parent* (table, page): "somewhere below me an `S`/`X` exists" |
| `SIX` | Shared on the whole object plus intent-exclusive below it — reading everything, writing a part |
| "Yes" / "No" | Whether the row lock and the column lock can be held simultaneously by different transactions |

**Walk one example.** Two transactions reaching for the same row, and then the same table:

```
  row level
    T1 holds S, T2 wants S    ->  Yes    both read, neither blocks
    T1 holds S, T2 wants X    ->  No     T2 waits for T1 to commit
    T1 holds U, T2 wants S    ->  Yes    reading is still fine
    T1 holds U, T2 wants U    ->  No     only one transaction may plan to upgrade

  table level, without intent locks
    T2 wants a table-wide X on a 50,000,000-row table
    -> must scan every row's lock state to know if any S exists    = 50,000,000 checks

  table level, with intent locks
    T1 already placed IS on the table when it took its row S
    T2 asks: is table-X compatible with IS?  -> No                 = 1 check
```

**Why `U` exists at all.** Without it, the classic upgrade deadlock is unavoidable: two transactions both take `S` on a row (compatible, both succeed), then both try to upgrade to `X`, and each waits for the other to release its `S` — a cycle with no victim-free exit. The `U` lock breaks the symmetry up front by being incompatible with itself, so the second transaction blocks *before* it has acquired anything, where blocking is harmless.

### MVCC Overview (PostgreSQL)

```
Transaction T1 starts: snapshot = {min_xid=100, max_xid=105, active=[102,103]}
Visible row version: xmin committed AND xmin < max_xid AND (xmax not committed or xmax >= max_xid)

Row versions:
+--------+------+-------+------+
| xmin   | xmax | data  | ctid |
+--------+------+-------+------+
|  99    |  0   | Alice | ...  |  ← visible (99 committed before snapshot, xmax=0: not deleted)
|  102   |  0   | Bob   | ...  |  ← NOT visible (102 is in the active list: not committed yet)
|  104   |  0   | Carol | ...  |  ← visible (104 < max_xid=105, not in active list, and committed)
+--------+------+-------+------+
```

**Read it like this.** "Show me a row version only if the transaction that created it had already finished when I started, and the transaction that deleted it had not."

MVCC never asks "what is the current value?" It asks "what was true at my snapshot instant?" Reads therefore need no locks at all — the answer is a property of the snapshot, and no concurrent writer can change history.

| Symbol | What it is |
|--------|------------|
| `xmin` | Transaction ID that **created** this row version |
| `xmax` | Transaction ID that **deleted** or superseded it. `0` means still live |
| `min_xid` (100) | Every transaction below this had already committed when the snapshot was taken |
| `max_xid` (105) | One past the highest completed transaction ID. Anything at or above it had not completed when the snapshot was taken, so it is invisible by definition |
| `active=[102,103]` | Transactions that were still in flight at snapshot time — invisible even though their IDs are below the ceiling |
| `ctid` | Physical location of this version. How the version chain is linked, not part of visibility |

**Walk one example.** The snapshot `100:105:102,103` against the three row versions above:

```
  snapshot: min_xid = 100, max_xid = 105, active = [102, 103]

  Carol row, xmin = 104, xmax = 0
    is 104 >= max_xid 105?        no      -> had already completed at snapshot time
    is 104 in active [102,103]?   no      -> was not in flight at snapshot time
    is 104 committed?             yes     -> creator finished before me
    is xmax = 0?                  yes     -> nobody has deleted it
    VISIBLE

  Bob row, xmin = 102, xmax = 0
    is 102 in active [102,103]?   YES     -> in flight when I took my snapshot
    NOT VISIBLE                            (fails at the first gate, no further checks)

  Alice row, xmin = 99, xmax = 0
    is 99 < min_xid 100?          yes     -> committed long ago, no lookup needed
    is xmax = 0?                  yes
    VISIBLE
```

Note the shortcut on Alice: anything below `min_xid` skips the commit-status lookup entirely, because the snapshot's lower bound is a promise that all such transactions are already committed. This is why `min_xid` is carried around at all — it turns the common case into an integer comparison instead of a `pg_xact` probe.

**What breaks without `xmax`.** A row would only ever be created, never retired, so a `DELETE` would have to physically remove the tuple — and any older snapshot still entitled to see it would find a hole. Storing the deleter's transaction ID instead lets one physical row serve readers on both sides of the delete simultaneously. The cost is that dead versions accumulate until `VACUUM` reclaims them, which is the direct price MVCC pays for lock-free reads.

---

## 4. Types / Architectures / Strategies

### Optimistic Concurrency Control

Read without locks, validate at commit time that no conflicting writes occurred.

```sql
-- Optimistic: version-based
BEGIN;
SELECT stock, version FROM products WHERE id = 42;
-- Read: stock=5, version=7

-- Application logic: decrement stock
UPDATE products SET stock = 4, version = 8
WHERE id = 42 AND version = 7;  -- will fail if another tx changed version

-- Check: if rows_affected = 0, conflict detected → retry
COMMIT;
```

Best for: low-conflict workloads (most reads succeed without conflicting writes). Higher throughput, no blocking. More complex retry logic in application.

<!-- clip version-check-retry -->

The "low-conflict" qualifier is quantifiable. If `p` is the probability a given attempt loses the version check, the expected number of attempts is:

```
  E[attempts] = 1 / (1 - p)
```

**The idea behind it.** "Optimistic control is free when conflicts are rare and ruinous when they are not — and the crossover is much sharper than the word 'optimistic' suggests."

| Symbol | What it is |
|--------|------------|
| `p` | Probability that another transaction bumped `version` between your `SELECT` and your `UPDATE` |
| `1 - p` | Probability an attempt succeeds — the `rows_affected = 1` case |
| `E[attempts]` | Average number of full read-modify-write cycles per logical operation |
| `version` | The optimistic token. Any monotonic value works; a timestamp or a row hash serves the same role |
| `rows_affected = 0` | The conflict signal. Not an error — the `WHERE version = 7` predicate simply matched nothing |

**Walk one example.** The same code path at five different contention levels:

```
    p        E[attempts]      wasted work
  0.01         1.0101            1.0%       rare conflict, optimistic is nearly free
  0.05         1.0526            5.3%
  0.10         1.1111           11.1%       still comfortably better than blocking
  0.30         1.4286           42.9%       nearly half the database work is discarded
  0.50         2.0000          100.0%       every operation runs twice on average
  0.90        10.0000          900.0%       collapse: 10 round trips per success
```

At `p = 0.9` the pattern is not merely slow — it is actively harmful, because each doomed attempt still consumed a connection, a snapshot, and a round trip. That is the regime where `SELECT FOR UPDATE` wins: one transaction waits quietly instead of ten burning capacity.

**Where `p` comes from.** It is roughly the chance two concurrent transactions pick the same row, so it rises with write concurrency and falls with key cardinality. Decrementing stock on a catalog of 100,000 products has a tiny `p`; decrementing stock on the one product in a flash sale has `p` near 1. Same code, same schema — opposite correct answers, which is why the optimistic-vs-pessimistic choice belongs to the access pattern rather than to the table.

### Pessimistic Concurrency Control

Lock before reading to prevent conflicts.

```sql
-- Pessimistic: lock before modify
BEGIN;
SELECT stock FROM products WHERE id = 42 FOR UPDATE;  -- Takes X lock
-- No other transaction can modify this row until commit
UPDATE products SET stock = stock - 1 WHERE id = 42;
COMMIT;
```

Best for: high-conflict workloads (frequent contention on same rows), short transactions, when retry cost is high (external API calls inside transaction).

### SELECT FOR UPDATE Variants

```sql
-- Standard: wait for lock
SELECT * FROM jobs WHERE status = 'pending' ORDER BY created_at LIMIT 1 FOR UPDATE;

-- SKIP LOCKED: skip rows already locked (job queue pattern)
SELECT * FROM jobs WHERE status = 'pending' ORDER BY created_at LIMIT 1
FOR UPDATE SKIP LOCKED;
-- Returns next available job that isn't being processed by another worker
-- If all pending jobs are locked, returns empty result

-- NOWAIT: fail immediately if locked
SELECT * FROM jobs WHERE id = 42 FOR UPDATE NOWAIT;
-- Raises: ERROR: could not obtain lock on row in relation "jobs"
-- Useful when you want to try-lock without waiting
```

PostgreSQL does not have one row lock, it has four, ordered from strongest to weakest — and the weak ones exist almost entirely to keep foreign keys from serializing your writes.

| Mode | Blocks | Acquired automatically by |
|------|--------|---------------------------|
| `FOR UPDATE` | every other row lock mode | `DELETE`, and `UPDATE` of a column covered by a unique index usable in a foreign key |
| `FOR NO KEY UPDATE` | all but `FOR KEY SHARE` | every other `UPDATE` |
| `FOR SHARE` | `FOR UPDATE`, `FOR NO KEY UPDATE` | nothing — explicit only |
| `FOR KEY SHARE` | `FOR UPDATE` only | the foreign-key check on the *parent* row when a child row is inserted |

The consequence people hit in production: inserting a child row takes `FOR KEY SHARE` on the parent, so `INSERT INTO order_items (order_id, ...)` locks the `orders` row it references. Ten concurrent inserts against one popular parent are fine with each other (`FOR KEY SHARE` is shared), but a single `UPDATE orders SET status = ...` on that parent takes `FOR NO KEY UPDATE`, which does *not* conflict with `FOR KEY SHARE`, so it still runs. Change the parent's primary key or any unique column and the `UPDATE` escalates to `FOR UPDATE`, which conflicts with every pending child insert — and a hot parent row turns into a queue.

```sql
-- Explicit weak lock: hold the row's identity without blocking child inserts
SELECT * FROM orders WHERE id = 42 FOR NO KEY UPDATE;
-- vs FOR UPDATE, which additionally blocks every FOR KEY SHARE (child insert)
```

Practical rule: never `UPDATE` an immutable business identifier, and reach for `FOR NO KEY UPDATE` rather than `FOR UPDATE` when you only need to serialize writers to a row's *payload*. This is also why surrogate keys that never change are worth more than they look.

### Advisory Locks

Application-defined locks via PostgreSQL functions. Not tied to table rows — used for distributed coordination.

```sql
-- Session-level advisory lock (held until released or session ends)
SELECT pg_advisory_lock(12345);  -- Blocks if another session holds it
-- ... critical section ...
SELECT pg_advisory_unlock(12345);

-- Transaction-level (auto-released at end of transaction)
SELECT pg_advisory_xact_lock(12345);

-- Try-lock (non-blocking)
SELECT pg_try_advisory_lock(12345);  -- Returns true if acquired, false if not
-- Use case: ensure only one cron worker runs at a time
-- SELECT pg_try_advisory_lock(hashtext('generate_monthly_report'))

-- With an integer pair for namespacing (the two-argument form takes int, int)
SELECT pg_advisory_lock(class_id, object_id);
```

---

## 5. Architecture Diagrams

**Deadlock detection (wait-for graph).** T1 holds Row A and waits for Row B; T2 holds Row B and waits for Row A — that mutual wait is the cycle every deadlock detector looks for.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    T1("T1") -->|"holds"| RowA("Row A")
    T1 -.->|"waits for"| RowB("Row B")
    T2("T2") -->|"holds"| RowB
    T2 -.->|"waits for"| RowA
    RowA --> Detector{"cycle detected?<br/>deadlock_timeout"}
    RowB --> Detector
    Detector -->|"victim: one of<br/>the waiters"| Victim("rollback<br/>deadlock detected")
    Detector -.->|"unblocks"| Survivor("other tx<br/>proceeds")

    class T1,T2 req
    class RowA,RowB base
    class Detector mathOp
    class Victim lossN
    class Survivor train
```

A PostgreSQL backend runs this cycle check itself once its own lock wait exceeds `deadlock_timeout` (1s default) — there is no background deadlock daemon — and aborts one of the transactions in the cycle with `ERROR: deadlock detected`; the docs warn that which one is chosen is difficult to predict. InnoDB instead detects continuously (no timeout, unless `innodb_deadlock_detect=OFF` hands the job to `innodb_lock_wait_timeout`) and picks as victim the transaction that has inserted, updated or deleted the fewest rows, to minimize rollback cost.

```
GAP LOCKS AND NEXT-KEY LOCKS (InnoDB REPEATABLE READ):

Existing rows: [10, 20, 30, 50]
Query: SELECT * FROM t WHERE id BETWEEN 15 AND 45 FOR UPDATE;

Locks acquired:
  Gap lock: (10, 20) — prevents insert of 11-19
  Record lock: row 20 — prevents modification
  Next-key lock: (20, 30] — locks gap + record 30
  Next-key lock: (30, 50] — locks gap + record 50 (even though 50 > 45)

Purpose: prevent phantom reads at REPEATABLE READ
Any INSERT of id=25 or id=35 is blocked until this transaction commits.
```

**Stated plainly.** "To stop a row that does not exist yet from appearing, InnoDB has to lock the empty space where it would go — so a range query locks intervals, not just rows."

A record lock protects a value; a gap lock protects an absence. Phantom prevention is impossible with record locks alone, because there is no record to lock. This single fact explains every surprising gap-lock outage.

| Symbol | What it is |
|--------|------------|
| `(a, b)` | Gap lock — the open interval strictly between two existing keys. Blocks inserts, locks no actual row |
| `[b]` | Record lock — one existing row, blocking modification of it |
| `(a, b]` | Next-key lock — gap plus the record at its upper bound. InnoDB's default unit under REPEATABLE READ |
| existing keys | The index entries that define where the gaps are. Gaps are a property of the **index**, not the query |
| phantom | A row that did not exist at first read but appears on re-read, because someone inserted into the range |

**Walk one example.** Rows `[10, 20, 30, 50]`, query `WHERE id BETWEEN 15 AND 45 FOR UPDATE`:

```
  index keys:      10        20        30        50
  gaps:         ...  (10,20)   (20,30)   (30,50)  ...

  query range 15..45 touches:

    (10, 20)    gap lock        blocks inserts of 11..19    covers where 15 would land
    [20]        record lock     row 20 is in range
    (20, 30]    next-key lock   blocks inserts 21..29, plus row 30
    (30, 50]    next-key lock   blocks inserts 31..49, plus row 50

  effective blocked insert range:  11 .. 49       = 39 values
  values the query actually asked for: 15 .. 45   = 31 values
  over-locking:  39 - 31 = 8 extra values, and row 50 which is outside the range entirely
```

The lock reaches to `50` even though the query stopped at `45`, because `(30, 50]` is the smallest next-key unit containing `45` — InnoDB cannot lock "up to 45" without knowing 45 is a boundary, and it is not one. Gap width is set by the data, not the predicate.

<!-- clip gap-lock-blocks-inserts -->

**Why this is an availability risk, not just a correctness detail.** Sparse indexes make gaps enormous. If the orders table has one row per day and a reporting query takes `FOR UPDATE` over a month, the gaps between those daily keys cover every possible insert for the month — which is precisely the 80% insert-rate collapse described in Pitfall 3. Dropping to `READ COMMITTED` removes gap locks entirely (accepting phantoms) and is the standard fix for read-only reporting connections.

**MVCC snapshot isolation vs. SSI (write skew).** Two transactions each read `X=0, Y=0`, each write only the variable the other didn't touch, and both commit cleanly under plain snapshot isolation — yet the combined result violates an invariant neither transaction could see alone.

```mermaid
sequenceDiagram
    participant T1 as Transaction T1
    participant T2 as Transaction T2
    participant DB as PostgreSQL

    Note over T1,T2: Snapshot Isolation (REPEATABLE READ)
    T1->>DB: read X=0, read Y=0
    T2->>DB: read X=0, read Y=0
    T1->>DB: write Y=1
    T2->>DB: write X=1
    Note over T1,T2: both commit — X=1, Y=1<br/>write skew: each decided on a stale read

    Note over T1,T2: Serializable Snapshot Isolation (SSI)
    T1->>DB: read Y (siRead recorded)
    T2->>DB: read X (siRead recorded)
    T1->>DB: write Y (rw-antidependency: T2 read Y)
    T2->>DB: write X (cycle detected)
    DB-->>T2: serialization failure — abort and retry
```

Plain snapshot isolation lets the write skew through because neither transaction re-reads the other's write; PostgreSQL's SSI additionally tracks rw-antidependencies between concurrent transactions and aborts one side the moment those dependencies close into a cycle.

**MVCC row-visibility decision logic.** The visibility rule from the MVCC overview above — xmin committed AND xmin before the snapshot's max_xid AND xmax not committed or beyond max_xid — reads as a formula, but it is really just two yes/no checks.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["row version<br/>xmin / xmax"]) --> C1{"xmin committed<br/>before my snapshot?"}
    C1 -->|"no"| N1("not visible")
    C1 -->|"yes"| C2{"xmax = 0 or<br/>xmax not committed?"}
    C2 -->|"yes"| V("visible")
    C2 -->|"no"| N2("not visible<br/>deleted by another tx")

    class Start io
    class C1,C2 mathOp
    class V train
    class N1,N2 mathOp
```

A row version is visible only when both checks pass: its creator committed before the snapshot was taken, and its deleter — if any — had not committed by that same snapshot; miss either check and the reader falls through to a different, still-committed version instead of blocking.

**Two-phase locking (2PL): growing vs. shrinking phase.** 2PL is the mechanism underlying every lock-based scheme above — it guarantees serializability by forbidding a transaction from acquiring any new lock once it has released one.

```mermaid
stateDiagram-v2
    [*] --> Growing
    Growing --> Growing: acquire lock
    Growing --> Shrinking: last lock acquired
    Shrinking --> Shrinking: release lock
    Shrinking --> [*]: commit / abort
```

Once a transaction crosses into the shrinking phase it can only give locks back, never take a new one — that one-way switch is what rules out the interleavings that would break serializability. Strict 2PL, what most databases actually run, delays the entire shrinking phase until commit or abort, trading extra contention for freedom from cascading aborts.

---

## 6. How It Works — Detailed Mechanics

### Lock Escalation (SQL Server)

Row-level locks consume memory. If a statement acquires too many row locks (SQL Server: 5,000 locks on a single reference of a table, re-checked every 1,250 further locks if the first attempt is blocked), the engine may escalate to a partition or table lock to reduce lock overhead. Dangerous: one large update holds a table lock, blocking all other queries.

PostgreSQL and Oracle do NOT escalate locks at all. PostgreSQL keeps no per-row lock state in shared memory — `SELECT FOR UPDATE` marks the tuple itself (`xmax` plus infomask bits), so there is no limit on the number of rows locked and no row count that could trigger escalation. Its table-level `ROW SHARE` / `ROW EXCLUSIVE` modes play the intent-lock role, announcing "somewhere below me rows are locked/modified" so that DDL and `LOCK TABLE` can conflict without scanning rows.

The table-level and object locks that do live in shared memory sit in a lock table sized from `max_locks_per_transaction` x (`max_connections` + `max_prepared_transactions`). A transaction that touches many partitions or drops many tables can exhaust it and fail with `out of shared memory` and a hint to raise `max_locks_per_transaction`. PostgreSQL 19 changes the default from 64 to 128 and also changes how lock space is allocated, so a value carried over from postgresql.conf on 18 must be doubled to keep the same capacity `[19]`.

### Fast-Path Locks and `LWLock:LockManager` Contention

Every query takes a relation lock on each table and each index the planner might touch: a plain `SELECT` takes `AccessShareLock` on the table and on every one of its indexes, and on a partitioned table on every partition left after plan-time pruning, plus their indexes. These locks never conflict with each other, so PostgreSQL avoids the shared lock table for them. A weak lock (`AccessShareLock`, `RowShareLock`, `RowExclusiveLock`) on a non-shared relation, with no strong lock pending on it, is recorded in a **fast-path slot** inside the backend's own `PGPROC`, guarded by that backend's private lock. No other backend touches it.

The number of slots is the limit. Once a transaction holds more weak locks than it has slots, the rest go to the shared lock table: a hash table split into 16 partitions, each guarded by one LWLock that shows up as the wait event `LWLock:LockManager`. Backends running the same query lock the same relation OIDs, which hash to the same partitions, so at high QPS they queue on a handful of LWLocks even though no lock ever conflicts.

```
  one SELECT on orders: parent + 12 monthly partitions (no pruning) + 4 indexes each

  locks taken   = 1 parent + 4 parent indexes + 12 partitions + 48 partition indexes = 65

  PostgreSQL 17 and older   16 fast-path slots per backend
    fast path   [################]                                      16
    lock table  [#################################################]     49  -> LockManager LWLocks

  PostgreSQL 18, max_locks_per_transaction = 64 (default) -> 64 slots
    fast path   [################################################################] 64
    lock table  [#]                                                                1

  PostgreSQL 18, max_locks_per_transaction = 128 -> 128 slots: all 65 on the fast path
  PostgreSQL 19, max_locks_per_transaction = 128 (default) -> 128 slots: all 65 on the fast path
```

Before PostgreSQL 18 the slot count was a compile-time 16. PostgreSQL 18 sizes it from `max_locks_per_transaction`: slots come in groups of 16, the group count is the next power of two of `max_locks_per_transaction` divided by 16, capped at 1,024 groups (16,384 slots). The default of 64 gives 4 groups, 64 slots. PostgreSQL 19 raises the default to 128, which gives 8 groups, 128 slots, so the 65-lock query above stays on the fast path with no tuning. The cost is a little shared memory per backend; the setting needs a restart.

Finding it and fixing it:

```sql
-- Who is waiting on the lock-manager LWLocks right now
SELECT count(*) FROM pg_stat_activity
WHERE wait_event_type = 'LWLock' AND wait_event = 'LockManager';

-- How many relation locks each backend holds off the fast path
SELECT pid, count(*) FILTER (WHERE NOT fastpath) AS slow, count(*) AS total
FROM pg_locks WHERE locktype = 'relation'
GROUP BY pid ORDER BY slow DESC LIMIT 10;
```

1. **Prune at plan time.** A literal partition key (`WHERE created_at >= '2026-10-01'`) lets the planner drop partitions before locking them. A generic prepared plan with `$1` locks every partition before run-time pruning, so set `plan_cache_mode = force_custom_plan` for those statements.
2. **Drop unused indexes.** Each index is one more lock per query; `pg_stat_user_indexes.idx_scan = 0` finds candidates.
3. **On PostgreSQL 18 or 19, raise `max_locks_per_transaction`** to cover the widest common query (19's default of 128 covers 128 relations; use 256 for wider ones), so its locks stay on the fast path.
4. **Keep partition counts modest.** Thousands of partitions touched per query defeat any slot count.

### MVCC in PostgreSQL: Transaction Snapshot

```sql
-- Check your current transaction snapshot
SELECT pg_current_snapshot();
-- Returns: 100:105:102,103
-- Meaning: xmin=100 (all xacts < 100 had completed)
--          xmax=105 (one past the highest completed txid; all xacts >= 105 had
--                    not completed as of the snapshot, so they are invisible)
--          in-progress: [102, 103] (not committed when my snapshot was taken)

-- Row visibility:
-- xmin < 100: definitely visible (committed before my snapshot)
-- xmin in [102,103]: NOT visible (in-progress at my snapshot time)
-- xmin in [100,105) excluding [102,103]: check pg_xact for commit status
-- xmin >= 105: NOT visible (had not completed as of the snapshot)
```

### Deadlock Example and Prevention

```sql
-- Common deadlock pattern:
-- Session 1: UPDATE accounts SET balance = balance - 100 WHERE id = 1; (holds lock on id=1)
--            UPDATE accounts SET balance = balance + 100 WHERE id = 2; (waits for id=2)
-- Session 2: UPDATE accounts SET balance = balance - 100 WHERE id = 2; (holds lock on id=2)
--            UPDATE accounts SET balance = balance + 100 WHERE id = 1; (waits for id=1)
-- → Deadlock!

-- Fix: Always acquire locks in consistent global order
-- Application enforces: always update lower id first
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = LEAST(1, 2);     -- id=1 first
UPDATE accounts SET balance = balance + 100 WHERE id = GREATEST(1, 2);  -- id=2 second
-- LEAST/GREATEST, not MIN/MAX: MIN and MAX are aggregates and take one argument
COMMIT;
```

<!-- clip deadlock-two-transfers -->

**What it means.** "A deadlock needs two transactions to disagree about the order of the same locks — so if every transaction sorts its locks the same way, disagreement becomes impossible and the deadlock rate drops to exactly zero."

This is a stronger guarantee than tuning `deadlock_timeout` or adding retries. Those manage deadlocks; consistent ordering eliminates the precondition that creates them.

| Symbol | What it is |
|--------|------------|
| `k` | Number of rows a transaction locks in one unit of work |
| `k!` | Number of distinct orders it could take them in, if the order is left to chance |
| `1 / k!` | Probability two independent transactions happen to choose the same order |
| `1 - 1/k!` | Probability they disagree — the window in which a cycle can form |
| global order | Any total ordering all code agrees on. Primary key ascending is the usual choice |

**Walk one example.** Two transactions touching the same `k` rows, with and without an enforced order:

```
   k     possible orders    P(agree) = 1/k!    P(disagree) = deadlock window
   2            2              0.50000              0.50000
   3            6              0.16667              0.83333
   4           24              0.04167              0.95833
   5          120              0.00833              0.99167

  With a global lock order enforced:
    possible orders = 1    ->    P(agree) = 1.0    ->    deadlock window = 0
```

The window does not merely grow with `k` — it approaches certainty. At `k = 5`, better than 99 in 100 concurrent pairs are ordered such that a cycle can form; the only reason production does not deadlock constantly is that the two transactions must also interleave within the same narrow time window. Add load and that saving grace disappears, which is why deadlocks characteristically appear at peak traffic and vanish in staging.

**Why the ORM case (Pitfall 5) is the common one.** Hibernate flushes a batch of dirty entities in whatever order its internal collection yields, so `k` is the batch size and the order is effectively random per transaction — the `1 - 1/k!` column above, applied to every flush. Sorting entities by primary key before the flush collapses `k!` to `1` at zero runtime cost, which is why it is the standard fix rather than raising the retry count.

### Write Skew Example and Fix

```sql
-- Write skew: doctors on-call system
-- Constraint: at least one doctor must be on-call

-- Broken (REPEATABLE READ / Snapshot Isolation):
-- T1: SELECT COUNT(*) FROM oncall WHERE on_duty=true → 2
-- T2: SELECT COUNT(*) FROM oncall WHERE on_duty=true → 2 (same snapshot)
-- T1: UPDATE oncall SET on_duty=false WHERE id=1;
-- T2: UPDATE oncall SET on_duty=false WHERE id=2;
-- Both commit → 0 doctors on call (constraint violated)

-- Fix 1: SERIALIZABLE isolation
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT COUNT(*) FROM oncall WHERE on_duty=true;
-- ... make decision ...
UPDATE oncall SET on_duty=false WHERE id = :my_id;
COMMIT;
-- PostgreSQL SSI detects the rw-antidependency cycle → one transaction aborted

-- Fix 2: Explicit lock (SELECT FOR UPDATE)
BEGIN;
SELECT * FROM oncall WHERE on_duty=true FOR UPDATE;  -- Lock all on-call rows
-- Now COUNT > 1 → can go off-call
UPDATE oncall SET on_duty=false WHERE id = :my_id;
COMMIT;
```

<!-- clip write-skew-doctors -->

---

## 7. Real-World Examples

- **Job queue** (`SELECT FOR UPDATE SKIP LOCKED`): Used by Solid Queue (the Rails default Active Job backend), GoodJob's `:skiplocked` execution strategy, and pg-boss (Node.js). Multiple workers claim jobs from the same table without contention — each gets a different row, locked exclusively. GoodJob's default strategy instead claims jobs with `pg_advisory_lock`, which additionally survives a worker that dies mid-job.
- **Distributed lock via advisory lock**: Ensure only one instance of a batch job runs: `SELECT pg_try_advisory_lock(hashtext('nightly_cleanup'))`. Cron fires on 5 nodes, only one acquires the lock, others return immediately.
- **Banking transfer**: Always lock lower account ID first to prevent deadlocks. Lock both accounts before transferring.
- **InnoDB gap locks**: An e-commerce site using REPEATABLE READ found inserts being blocked by gap locks from a long-running SELECT. Fixed by switching to READ COMMITTED (no gap locks) or shortening transaction duration.
- **SERIALIZABLE for booking**: Flight booking system where "last seat" logic must be atomic. Two concurrent `SELECT count(*) = 0` + `INSERT booking` under SERIALIZABLE — one gets serialization failure and retries.

---

## 8. Tradeoffs

| Approach | Throughput | Complexity | Anomalies Prevented | Best For |
|----------|-----------|------------|---------------------|---------|
| Optimistic (MVCC) | High | Medium (retry logic) | Dirty reads, lost updates (with version check) | Read-heavy, low conflict |
| Pessimistic (S+X locks) | Lower (blocking) | Low | All, depending on level | Write-heavy, high conflict |
| SELECT FOR UPDATE | Medium | Low | Lost updates | Critical sections, queues |
| SERIALIZABLE (SSI) | Lower (aborts) | High (retry) | All, including write skew | Financial, booking |
| Advisory locks | High | Medium | Application-defined | Distributed coordination |

---

## 9. When to Use / When NOT to Use

**SELECT FOR UPDATE**: Use for read-modify-write patterns where the read value affects the write. Do not use when you don't need to read the current value before writing.

**SKIP LOCKED**: Use for job/task queue implementations where multiple workers process the same queue. Do not use when order of processing matters.

**Advisory locks**: Use for application-level distributed locking (cron exclusion, task coordination). Do not use as a substitute for row-level locks on data tables.

**SERIALIZABLE**: Use for financial transactions, seat booking, any logic with cross-row invariants. Do not use as a default — it causes higher abort rates and retry overhead.

**Optimistic concurrency**: Use when conflicts are rare and retry cost is low (simple DB operations). Do not use when the critical section includes external side effects (sending emails, charging credit cards) that cannot be safely retried.

---

## 10. Common Pitfalls

**Pitfall 1: Long-running transaction holding locks**
A data migration script ran a single transaction updating 50M rows. For 3 hours every application `UPDATE` touching a row the migration had already rewritten blocked on that row lock, the migration's `ROW EXCLUSIVE` table lock blocked every `ALTER TABLE` behind it (and every plain `SELECT` queued behind *that* `ALTER`, since `ACCESS EXCLUSIVE` conflicts with everything), and VACUUM could reclaim nothing because the transaction pinned the xmin horizon. Note what was *not* blocked: `INSERT` also takes `ROW EXCLUSIVE`, and `ROW EXCLUSIVE` does not conflict with itself, so new rows kept arriving the whole time — the outage was in updates and DDL, not in writes generally. Fix: batch updates with explicit COMMIT every N rows. Set `lock_timeout = '5s'` to prevent indefinite waits.

**Pitfall 2: Missing lock in check-then-act**
```sql
-- Broken:
BEGIN;
SELECT COUNT(*) FROM seats WHERE flight_id=1 AND status='available'; -- Returns 1
-- Application: count > 0, proceed to book
INSERT INTO bookings (flight_id, seat_id) VALUES (1, 42);
UPDATE seats SET status='booked' WHERE flight_id=1 AND id=42;
COMMIT;
-- Two concurrent transactions both see count=1, both book the same seat

-- Fixed:
BEGIN;
SELECT id FROM seats WHERE flight_id=1 AND status='available' LIMIT 1 FOR UPDATE;
-- Now other transactions cannot also get this seat
INSERT INTO bookings ...;
UPDATE seats SET status='booked' WHERE id = :locked_id;
COMMIT;
```

**Pitfall 3: InnoDB gap locks blocking inserts**
Production alert: insert rate dropped 80% on an orders table. Root cause: a reporting query ran `SELECT * FROM orders WHERE created_at BETWEEN ... FOR UPDATE` (accidentally left FOR UPDATE). This took gap locks across the entire date range, blocking all INSERTs for new orders in that range. Fix: remove FOR UPDATE from read-only reporting queries. Use `READ COMMITTED` isolation for reporting connections.

**Pitfall 4: Advisory lock not released on exception**
```java
// Broken: exception skips unlock
jdbcTemplate.execute("SELECT pg_advisory_lock(1)");
doSomethingThatThrows(); // Exception thrown here
jdbcTemplate.execute("SELECT pg_advisory_unlock(1)"); // Never called

// Fixed: use transaction-level advisory lock (auto-released)
jdbcTemplate.execute("SELECT pg_advisory_xact_lock(1)");
// Or use try-finally in application code
// pg_advisory_lock / pg_advisory_xact_lock return void, so there is no value to
// read back; only the pg_try_* and pg_advisory_unlock* forms return boolean.
```

**Pitfall 5: Deadlock due to inconsistent lock ordering in ORM**
Hibernate/JPA batched updates in arbitrary entity ordering. Two transactions updating the same set of records in different orders caused deadlocks. Fix: sort entities by primary key before updating, or use `@Lock(LockModeType.PESSIMISTIC_WRITE)` with consistent ordering.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `pg_locks` | View current locks held and waited-for |
| `pg_stat_activity` | See blocking/blocked queries |
| `lock_timeout` | Fail fast if lock not acquired in N ms |
| `deadlock_timeout` | How long PostgreSQL waits before deadlock check (1s default) |
| `pg_blocking_pids()` | Find which PID is blocking a given PID |
| `pg_locks.fastpath` | Whether a relation lock sits in the backend's fast-path slots or in the shared lock table |
| `log_lock_waits` | Log any lock wait longer than `deadlock_timeout`, with the holder and waiter PIDs; on by default `[19]`, off before 19 |
| `pg_stat_lock` | Cumulative per-lock-type statistics, read through `pg_stat_get_lock()` `[19]` |
| `SELECT pg_cancel_backend(pid)` | Cancel a query (gentle) |
| `SELECT pg_terminate_backend(pid)` | Terminate a connection (forceful) |
| MySQL `SHOW ENGINE INNODB STATUS` | View lock waits and deadlock history |
| MySQL `performance_schema.data_locks` | Row and table locks currently held or requested |
| MySQL `performance_schema.data_lock_waits` | Which lock request is blocked by which holder |

---

## 12. Interview Questions with Answers

**Q: What is the difference between pessimistic and optimistic concurrency control, and when does each win?**
**Short:** Pessimistic locking wins under high conflict rates; optimistic concurrency wins when conflicts are rare and reads dominate.

Pessimistic: acquire locks before reading/writing to prevent conflicts. Optimistic: read without locks, validate at commit that no conflicts occurred, retry if conflict detected. Pessimistic wins when: conflict rate is high (many transactions compete for the same rows), retry cost is high (external side effects), transaction duration is long. Optimistic wins when: conflict rate is low (most transactions touch different rows), reads greatly outnumber writes, retry cost is low (pure DB operations). MVCC databases (PostgreSQL, InnoDB) implement optimistic concurrency for reads and pessimistic only when explicitly requested (SELECT FOR UPDATE).

**Q: How does the MVCC xmin/xmax visibility mechanism work in PostgreSQL?**
**Short:** The xmin/xmax stamps on each row version let a reader's snapshot see a consistent state without ever blocking on writers.

Every row version has xmin (ID of the transaction that inserted it) and xmax (ID of the transaction that deleted/updated it, or 0 if still current). A reading transaction takes a snapshot at start: it sees rows where xmin is committed before the snapshot AND xmax is either 0 or not committed yet in the snapshot. This means: reads never block on writes (reader sees old version while writer creates new version). Dead tuples (with committed xmax) accumulate until VACUUM reclaims them. The overhead: storage for multiple versions and background VACUUM process.

**Q: What is SELECT FOR UPDATE SKIP LOCKED and why is it ideal for job queues?**
**Short:** SKIP LOCKED lets each worker atomically claim a different unlocked row, so job queue workers never wait on each other.

SELECT FOR UPDATE SKIP LOCKED atomically locks and returns the first N rows not currently locked by another transaction. In a job queue: worker A runs `SELECT * FROM jobs WHERE status='pending' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED` — gets job 1, locks it. Concurrently, worker B runs the same query — skips locked job 1, gets job 2. No worker waits, no deadlocks, no double-processing. Without SKIP LOCKED, all workers would queue on the same lock. This pattern scales linearly with worker count up to the number of pending jobs.

<!-- clip skip-locked-workers -->

**Q: How does PostgreSQL detect and resolve deadlocks?**
**Short:** PostgreSQL detects a deadlock by finding a cycle in its wait-for graph and aborts one transaction in the cycle to break it.

PostgreSQL runs a deadlock detector when a lock wait exceeds `deadlock_timeout` (default 1 second). The check runs inside the waiting backend itself, not a background daemon — the docs describe it as "relatively expensive," which is why the server waits before paying for it rather than checking on every lock acquisition. The detector builds a wait-for graph: directed edges from "waiting transaction" to "transaction it waits for." If the graph has a cycle, a deadlock is detected. PostgreSQL then aborts one of the transactions in the cycle with "ERROR: deadlock detected"; the documentation states that exactly which one is difficult to predict and should not be relied upon, so never design around a particular transaction surviving. The victim's transaction is rolled back, releasing its locks, allowing the cycle to break. Best practice: design transactions to acquire locks in a consistent global order to prevent cycles from forming.

**Q: What is write skew and what are the two ways to prevent it?**
**Short:** Write skew is when concurrent transactions each read shared state and write changes that jointly violate an invariant.

Write skew: two concurrent transactions each read a set of rows, make decisions based on the total state, and write changes that are individually consistent but together violate an invariant. Example: two concurrent doctor go-offline requests each see "2 doctors on call" and both proceed — result is 0 doctors on call. Prevention: (1) SERIALIZABLE isolation — PostgreSQL's Serializable Snapshot Isolation (SSI) tracks rw-antidependencies and aborts one of the conflicting transactions with "ERROR: could not serialize access due to read/write dependencies among transactions" (SQLSTATE 40001). Application must retry. The similar-looking "could not serialize access due to concurrent update" is a different error: it is what REPEATABLE READ raises when a transaction tries to write a row someone else already changed. (2) SELECT FOR UPDATE on the rows that represent the shared state — both transactions contend for the same lock, serializing execution.

**Q: What are gap locks in InnoDB and when do they cause problems?**
**Short:** InnoDB gap locks block inserts into an index range at REPEATABLE READ, which can stall unrelated inserts under a long FOR UPDATE query.

Gap locks in InnoDB (at REPEATABLE READ) lock the gap between index entries, preventing phantom inserts. Example: `SELECT * FROM t WHERE id BETWEEN 10 AND 20 FOR UPDATE` locks the gap before 10, each gap between rows 10-20, and the gap after 20 — preventing any INSERT into this range until the transaction commits. Problem: a long-running OLAP query with FOR UPDATE (accidentally or intentionally) holding gap locks across large ranges blocks all new inserts for that range. Fix: (1) Use READ COMMITTED isolation for reporting — no gap locks. (2) Remove unintended FOR UPDATE from read queries. (3) Reduce transaction duration.

**Q: What are advisory locks and how would you use them to prevent duplicate cron job execution?**
**Short:** PostgreSQL advisory locks are application-defined integer locks that let only one server instance run a given job at a time.

Advisory locks are application-defined integer locks (not tied to table rows) managed by PostgreSQL. `pg_advisory_lock(key)` acquires a session-level lock — blocks if another session holds it. `pg_try_advisory_lock(key)` is non-blocking. Pattern for cron job exclusion: `SELECT pg_try_advisory_lock(hashtext('generate_daily_report'))`. If returns true: this instance got the lock, proceed with job, lock auto-releases when session ends. If returns false: another instance is running, exit. This is safe: the lock is held for the duration of the database session (or until explicitly released), preventing concurrent execution even across multiple application servers. The trap is a connection pool: the pooled session outlives the job, so the lock never auto-releases. Call `pg_advisory_unlock` in a `finally` block, or use `pg_try_advisory_xact_lock` inside a transaction. Behind PgBouncer in transaction mode, a session-level advisory lock stays on a server connection that other clients then reuse.

**Q: How does InnoDB's next-key lock differ from a record lock?**
**Short:** A next-key lock combines a record lock with a gap lock before it, which InnoDB uses at REPEATABLE READ to block phantom reads.

A record lock locks exactly one row. A next-key lock = record lock on an existing row + gap lock on the gap before that row. InnoDB uses next-key locks at REPEATABLE READ to prevent phantom reads: `SELECT * FROM t WHERE ts >= '2026-07-01' FOR UPDATE` locks every matching record plus the gaps around them, so no concurrent INSERT can add a row that would appear if the query were re-executed. The exception worth naming in an interview: when the search condition matches a unique row through a unique index — `WHERE id = 5` on the primary key — InnoDB degrades the next-key lock to a plain record lock and takes no gap lock, because uniqueness already guarantees nothing can be inserted between. That optimization does not apply when only some columns of a multi-column unique index are supplied, or when the index is non-unique. Record locks exist in all isolation levels. Next-key locks only at REPEATABLE READ and above. READ COMMITTED: only record locks (no gap locks) — allows phantom reads but better INSERT concurrency.

**Q: What is a lost update anomaly and how do three different mechanisms prevent it?**
**Short:** A lost update happens when two transactions overwrite each other's changes; atomic updates, row locks, or version checks prevent it.

Lost update: T1 and T2 both read a value (V=10), both compute new value (T1: V-1=9, T2: V+1=11), T2 commits V=11, T1 commits V=9 — T2's update is lost. Prevention mechanisms: (1) Atomic UPDATE: `UPDATE SET stock = stock - 1 WHERE id=? AND stock > 0` — no separate read; the modification is atomic at the engine level. (2) SELECT FOR UPDATE: T1 reads with exclusive lock — T2 blocks until T1 commits. (3) Optimistic concurrency with version: T1 updates WHERE version=N, T2 updates WHERE version=N — one gets rows_affected=0 and retries with new version.

**Q: What happens to MVCC row versions when a long-running transaction holds an old snapshot?**
**Short:** A long-running transaction's old snapshot blocks VACUUM from reclaiming dead tuples, causing table bloat until it finishes.

Old row versions (dead tuples) cannot be cleaned up by VACUUM while any active transaction's snapshot is older than the transaction that deleted or replaced them (their xmax). The oldest active transaction ID (xmin horizon) determines how far back VACUUM can clean. A 4-hour reporting transaction that started at xid=1000 prevents VACUUM from cleaning any dead tuples from transactions 1000+. During those 4 hours, all UPDATE/DELETE operations accumulate dead tuples. Table size grows. Eventually, the table bloats to 2-5x its normal size. Fix: set `idle_in_transaction_session_timeout = '5min'` to abort stale transactions. Use read replicas for long-running reports (they have their own xmin, not affecting primary), unless `hot_standby_feedback = on`: then the replica sends its xmin back and the primary bloats just the same.

<!-- clip idle-transaction-blocks-vacuum -->

**Q: What is the difference between row-level, page-level, and table-level locking?**
**Short:** Row-level locks give the finest granularity and highest concurrency, while table-level locks trade concurrency for use in DDL.

Row-level locks: finest granularity, maximum concurrency. Lock only the specific rows being accessed. PostgreSQL keeps no per-row lock state in shared memory at all — the lock is written into the tuple header (`xmax` plus infomask bits), so there is no limit on the number of rows locked at one time, though locking a row does dirty its page and cause a disk write. Table-level locks: entire table blocked. Used for DDL (ALTER TABLE takes ACCESS EXCLUSIVE), explicit LOCK TABLE, or bulk operations; these DO live in the shared lock table sized by `max_locks_per_transaction` x `max_connections`. Page-level locks: intermediate. PostgreSQL has page-level share/exclusive latches on buffer-pool pages, but they are released as soon as a row is fetched or updated and are not a user-visible granularity; SQL Server escalates row → page → table at 5,000 locks on a single table reference in a statement. InnoDB: row locks plus table-level intent locks (IS/IX). PostgreSQL's ROW SHARE / ROW EXCLUSIVE table modes fill the same intent role.

**Q: How do you find and kill blocking queries in PostgreSQL?**
**Short:** pg_blocking_pids() identifies the blocking session, then pg_cancel_backend stops just its statement without dropping the connection.

Use `pg_blocking_pids()` against `pg_stat_activity` to identify the blocker, then `pg_cancel_backend(pid)` to cancel it gracefully or `pg_terminate_backend(pid)` to kill the connection outright. Cancel first: it aborts only the running statement and lets the client see the error, while terminate drops the whole session. Those queries show only what is blocked now. For a wait that ended before anyone looked, read the server log: `log_lock_waits` writes a message for every lock wait longer than `deadlock_timeout` (1s), naming the waiting and holding PIDs. It is on by default from PostgreSQL 19 `[19]`; on earlier versions set it in postgresql.conf.

```sql
-- Find blocking and blocked queries:
SELECT
  blocked_locks.pid AS blocked_pid,
  blocked_activity.query AS blocked_query,
  blocking_locks.pid AS blocking_pid,
  blocking_activity.query AS blocking_query,
  now() - blocked_activity.query_start AS blocked_duration
FROM pg_locks blocked_locks
JOIN pg_stat_activity blocked_activity ON blocked_activity.pid = blocked_locks.pid
JOIN pg_locks blocking_locks ON blocking_locks.locktype = blocked_locks.locktype
  AND blocking_locks.relation IS NOT DISTINCT FROM blocked_locks.relation
  AND blocking_locks.granted = true AND blocked_locks.granted = false
JOIN pg_stat_activity blocking_activity ON blocking_activity.pid = blocking_locks.pid;

-- Simpler: use pg_blocking_pids()
SELECT pid, pg_blocking_pids(pid), query FROM pg_stat_activity
WHERE cardinality(pg_blocking_pids(pid)) > 0;

-- Kill the blocker (graceful):
SELECT pg_cancel_backend(blocking_pid);
-- If that doesn't work (not in a cancellable state):
SELECT pg_terminate_backend(blocking_pid);
```

**Q: Why can simple SELECTs on a partitioned table pile up on the `LWLock:LockManager` wait event when no lock ever conflicts?**
**Short:** Each query locks every table, partition and index it may touch; past the backend's fast-path slots those locks go to a shared lock table guarded by 16 LWLocks, and identical queries queue on them.

PostgreSQL records weak relation locks (`AccessShareLock`, `RowShareLock`, `RowExclusiveLock`) in per-backend fast-path slots that no other backend touches. Through PostgreSQL 17 there were only 16 slots. A `SELECT` on a table with 12 unpruned partitions and 4 indexes each takes about 65 relation locks, so 49 spill into the shared lock table, a hash split into 16 partitions each guarded by a `LockManager` LWLock. Thousands of backends running that query hash the same OIDs to the same partitions and wait on the LWLock, not on any lock conflict, so `pg_locks` shows nothing blocked while `pg_stat_activity` shows `LWLock:LockManager` everywhere. Count `pg_locks` rows with `fastpath = false` per backend to confirm it, then cut the lock count: prune partitions at plan time (`plan_cache_mode = force_custom_plan` for generic plans), drop unused indexes, and on PostgreSQL 18 or 19 raise `max_locks_per_transaction` above the query's lock count.

**Q: How does PostgreSQL 18 change the number of fast-path lock slots per backend?**
**Short:** PostgreSQL 18 sizes fast-path slots from max_locks_per_transaction in groups of 16 (64 slots at 18's default of 64, 128 at 19's default of 128) instead of a fixed 16 slots.

Before 18, `FP_LOCK_SLOTS_PER_BACKEND` was a compile-time 16. PostgreSQL 18 computes the group count at startup as the next power of two of `max_locks_per_transaction` divided by 16, at least 1 and at most 1,024 groups, and each group holds 16 slots. The default `max_locks_per_transaction = 64` therefore gives 64 slots, four times the old limit, and 256 gives 256 slots, at the price of a little shared memory per backend and a restart. PostgreSQL 19 raises the default to 128, so a stock 19 server has 8 groups and 128 slots. That moves the spill point from 16 relations to a number you choose, so set `max_locks_per_transaction` above the lock count of your widest hot query (tables plus partitions plus indexes) and verify with `pg_locks.fastpath`. It does not help a query that touches thousands of partitions; fix pruning first.

**Q: What is two-phase locking (2PL) and how does it guarantee serializability?**
**Short:** Two-phase locking guarantees serializability by never acquiring a new lock once a transaction has released any lock.

2PL: a transaction acquires locks as needed (growing phase) and, once it releases its first lock, may never acquire another (shrinking phase). Basic 2PL permits releasing locks before commit as long as no new one is taken afterwards; strict 2PL, which is what real engines implement, holds every lock until commit or abort. This guarantees serializability: if two transactions conflict, one must wait for the other to complete before acquiring the conflicting lock, creating a serial order. Strict 2PL (used by most databases): all locks held until commit/abort, preventing cascading aborts. Downside: high lock contention, possible deadlocks, reduced concurrency vs MVCC for read-heavy workloads.

**Q: How does SELECT FOR UPDATE interact with MVCC in PostgreSQL?**
**Short:** SELECT FOR UPDATE locks the newest committed row version; READ COMMITTED re-checks the WHERE clause on it, while REPEATABLE READ raises a serialization error.

Under MVCC, a SELECT normally reads a snapshot without acquiring any locks. SELECT FOR UPDATE adds an explicit exclusive row lock on the current (latest committed) version of each selected row — regardless of the snapshot. This means it never locks a stale version that another transaction has already updated. What happens next depends on the isolation level. At READ COMMITTED, if a concurrent transaction updated the row and committed after the statement's snapshot, PostgreSQL waits for it, then re-checks the WHERE clause against the new version (EvalPlanQual) and locks the row only if it still matches. At REPEATABLE READ and SERIALIZABLE, the same case raises "ERROR: could not serialize access due to concurrent update" (SQLSTATE 40001), and the application must retry the whole transaction.

**Q: Why does inserting a child row lock the parent row in PostgreSQL, and which row lock mode is involved?**
**Short:** Inserting a child row takes a FOR KEY SHARE lock on the parent, the weakest mode, so concurrent child inserts never block each other.

The foreign-key check takes a `FOR KEY SHARE` lock on the referenced parent row, so the parent cannot have its key changed or be deleted while the child insert is in flight. `FOR KEY SHARE` is the weakest of PostgreSQL's four row lock modes and conflicts only with `FOR UPDATE`, so concurrent child inserts against the same parent do not block each other, and an ordinary `UPDATE` of a non-key parent column (which takes `FOR NO KEY UPDATE`) still proceeds. The trap is updating a column covered by a unique index usable in a foreign key: that escalates the parent `UPDATE` to `FOR UPDATE`, which conflicts with every pending child insert and turns a hot parent row into a serialization point. Practical guidance: keep referenced keys immutable, and use `SELECT ... FOR NO KEY UPDATE` instead of `FOR UPDATE` when you only need to serialize writers to a row's payload.

**Q: What is the difference between lock_timeout and statement_timeout in PostgreSQL?**
**Short:** lock_timeout fails a statement that cannot acquire a lock in time, while statement_timeout caps total query duration including lock waits.

`lock_timeout`: if a statement cannot acquire a lock within this duration, it fails with "ERROR: canceling statement due to lock timeout." The transaction is not rolled back (only that statement fails). Use to prevent long blocking: `SET lock_timeout = '5s'` in application connections. `statement_timeout`: if a statement takes longer than this (including lock wait time), it is canceled. More aggressive — also catches long-running queries. `idle_in_transaction_session_timeout`: cancels sessions that have been in a transaction without activity for this long. Use all three together in production: lock_timeout prevents indefinite lock waits, statement_timeout prevents long queries, idle_in_transaction prevents zombie transactions holding locks.

---

## 13. Best Practices

1. Set `lock_timeout = '5s'` and `idle_in_transaction_session_timeout = '30s'` for all application connections.
2. Always acquire locks in a consistent global order (lower ID first) to prevent deadlocks.
3. Use `SELECT FOR UPDATE SKIP LOCKED` for job queues — never `SELECT FOR UPDATE` without SKIP LOCKED.
4. Use advisory locks for distributed cron exclusion rather than database-level locks on dummy rows.
5. Use SERIALIZABLE isolation for financial transactions; accept that serialization failures require retry.
6. Keep transactions short — the longer a transaction, the more lock contention it causes.
7. Use read replicas for long-running reports to avoid blocking VACUUM on the primary.
8. Monitor `pg_stat_activity WHERE wait_event_type = 'Lock'` in production alerting.
9. Test concurrency-related bugs with `pgbench` or JMeter with concurrent workers before release.
10. For MVCC dead tuple management: ensure autovacuum cost settings allow it to keep pace with write load.

---

## 14. Case Study

**Scenario**: An e-commerce platform's checkout service fails all checkout requests twice a day, for about 25 minutes each time. Investigation shows "lock timeout" errors for the whole period. Table: `inventory`, 50M rows.

**Root cause investigation**:
```sql
SELECT pid, query, wait_event_type, wait_event, state, query_start
FROM pg_stat_activity
WHERE wait_event_type = 'Lock';
-- Shows: 200 connections waiting for lock on inventory table
-- pg_blocking_pids(pid) names one connection: SELECT * FROM inventory FOR UPDATE (entire table)
-- From: a background "inventory reconciliation" job running at 2 AM and 2 PM
```

The reconciliation job ran:
```sql
BEGIN;
SELECT * FROM inventory FOR UPDATE; -- Locks ALL rows
-- ... 20 minutes of Python processing ...
UPDATE inventory SET reconciled_at = now(); -- about 5 minutes, all row locks still held
COMMIT;
```

**Fixes applied**:

1. Remove `FOR UPDATE` from the SELECT (the read needs no lock, only the UPDATE at the end does):
```sql
BEGIN;
SELECT * FROM inventory; -- No lock
-- Process in application memory
UPDATE inventory SET reconciled_at = now() WHERE id = ANY(:ids_to_update);
COMMIT;
```

2. Batch the updates (process 1000 rows at a time, commit after each batch):
```sql
-- Application processes in chunks of 1000 rows (keyset, not OFFSET: OFFSET rescans skipped rows)
FOR chunk IN SELECT id FROM inventory WHERE id > :last_id ORDER BY id LIMIT 1000:
    BEGIN;
    UPDATE inventory SET reconciled_at = now() WHERE id = ANY(:chunk);
    COMMIT;
```

3. Set lock timeout for the reconciliation job:
```sql
SET lock_timeout = '2s'; -- Fail fast if lock not acquired
SET statement_timeout = '10s'; -- No single statement runs too long
```

**Result**: Checkout failures during reconciliation: 0. Reconciliation time: unchanged (25 minutes total). The key insight: the long transaction holding FOR UPDATE on all rows was unnecessary — the application only needed read access for its computation, and the subsequent UPDATE was idempotent and could be batched.
