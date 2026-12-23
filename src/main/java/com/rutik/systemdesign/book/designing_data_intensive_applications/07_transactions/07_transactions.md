# Chapter 7: Transactions

> Part II — Distributed Data · DDIA (Kleppmann, 1st ed., O'Reilly 2017) · builds on Ch 5–6, leads to Ch 8 (the trouble with distributed systems)

## Chapter Map

A transaction groups several reads and writes into one logical unit that either fully succeeds
(**commit**) or fully fails (**abort/rollback**) — letting the application ignore a whole class
of concurrency and partial-failure problems. This chapter dissects what ACID *actually*
guarantees (and how much marketing hides behind the word), then walks the ladder of **isolation
levels** from weak (fast, anomaly-prone) to serializable (correct, costly), naming the precise
anomaly each level does and doesn't prevent.

**TL;DR:**
- **ACID** is precise for Atomicity, Isolation, Durability; "Consistency" is mostly the
  application's job. "BASE" just means "not ACID."
- Weak isolation levels trade correctness for performance and each permit specific anomalies:
  **read committed** (no dirty reads/writes), **snapshot isolation/MVCC** (no read skew, but
  allows write skew), and various lost-update protections.
- **Write skew** and **phantoms** are the subtle anomalies snapshot isolation does NOT prevent.
- **Serializability** — the only guarantee that rules out *all* race conditions — comes in three
  flavors: **actual serial execution**, **two-phase locking (2PL)**, and **serializable snapshot
  isolation (SSI)**.

## The Big Question

> "Concurrency and crashes create a combinatorial explosion of things that can go wrong
> mid-operation. Can I get one abstraction that lets me pretend none of that exists — and what
> exactly does it cost me when I weaken it for speed?"

Analogy: a transaction is a "all or nothing, and pretend you're alone" contract with the
database. The chapter's whole arc is: that contract is expensive to honor fully (serializable),
so databases sell you cheaper versions (weak isolation) that honor *most* of it — and you must
know precisely which promises the cheaper version quietly drops.

---

## 7.1 The Slippery Concept of a Transaction

### The meaning of ACID

ACID (Atomicity, Consistency, Isolation, Durability) sounds precise but is used loosely in
marketing; databases calling themselves "ACID" vary widely. Precisely:

- **Atomicity** — a transaction's writes are all-or-nothing. If anything fails partway, the
  whole transaction **aborts** and any writes so far are discarded — so it's safe to **retry**.
  (Atomicity here is about abortability, *not* concurrency.)
- **Consistency** — the database moves from one valid state to another, preserving application
  **invariants** (e.g. credits = debits). But these invariants are defined by the *application*,
  and it's the application's job to write transactions that preserve them — the database only
  enforces what you declare (constraints, foreign keys). Kleppmann notes the "C" was arguably
  shoehorned in to make the acronym work; it's the odd one out.
- **Isolation** — concurrently executing transactions are isolated from each other; the strongest
  form (serializability) means the result is *as if* they ran one at a time, serially.
- **Durability** — once committed, data survives crashes (written to non-volatile storage / WAL /
  replicated). Perfect durability doesn't exist (every disk and replica can fail), but the
  promise is "we won't forget a committed write" within the failure model.

**BASE** (Basically Available, Soft state, Eventual consistency) is defined mostly by what it
*isn't* (not ACID) and is even vaguer.

### Single-object and multi-object operations

- **Single-object writes** — atomicity and isolation even for one object matter: a 20 KB
  document write that's interrupted shouldn't leave half-written data (atomicity), and a
  concurrent read shouldn't see a half-updated value (isolation). Storage engines provide this
  per-object (e.g. via a log + atomic compare-and-set). This is *not* a transaction in the full
  sense.
- **Multi-object transactions** — the real need: keeping several objects in sync (an email's
  unread counter and its mailbox rows; foreign-key references; secondary indexes that must match
  the row). Many distributed/NoSQL stores dropped multi-object transactions because they're hard
  to implement across partitions and can hurt availability — but the need doesn't disappear; it
  just moves into error-prone application code.
- **Handling errors and aborts** — ACID databases abort-and-retry on error. Leaderless stores
  (Dynamo-style) often take "best effort" ("the database does what it can; on error it won't
  undo") — pushing recovery to the app. Retrying an aborted transaction is the right default but
  has caveats: the transaction may have actually succeeded before the network dropped the ack
  (need idempotence/dedup); retrying is pointless if the error is overload (add backoff); retry
  only transient errors not constraint violations; and side effects outside the database (sending
  an email) can't be rolled back by a retry.

## 7.2 Weak Isolation Levels

Serializable isolation is expensive, so databases ship weaker levels that prevent *some*
anomalies. The catch: these anomalies are subtle, hard to test for, and cause real
corruption/financial loss. You must know each level precisely.

### Read committed

The most basic useful level (often the default — PostgreSQL, Oracle, SQL Server). Two guarantees:

- **No dirty reads** — you only see data that has been *committed*; you never see another
  transaction's uncommitted, possibly-to-be-rolled-back writes. (Prevents seeing a value that
  later vanishes, and seeing partial multi-object updates.)
- **No dirty writes** — you only *overwrite* committed data; concurrent writes to the same object
  are serialized so one transaction's write doesn't clobber another's uncommitted write. (Prevents
  interleaved multi-object updates corrupting each other.)

Implemented by holding row locks for writes, and (to avoid readers blocking on a write lock)
remembering both the old committed value and the in-progress new value, serving readers the old
one until commit. Read committed does **not** prevent read skew.

### Snapshot isolation and repeatable read

Read committed still allows **read skew (non-repeatable read)**: within one transaction, two
reads of the database see different states because another transaction committed in between —
e.g. Alice checks two bank accounts totaling \$1000 mid-transfer and sees only \$900, as if money
vanished. Some cases (backups, long analytic queries) make this intolerable.

**Snapshot isolation** fixes it: each transaction reads from a **consistent snapshot** of the
database — the data as it was committed at the moment the transaction started. It sees a frozen,
self-consistent view regardless of concurrent commits. This is the standard for long-running
read-only queries and backups. Implemented with **MVCC (multi-version concurrency control)**: the
database keeps several committed versions of each object (tagged with transaction IDs); each
transaction sees the versions that were committed before it began and ignores later ones.
"Readers never block writers and writers never block readers" is MVCC's signature property.
Confusingly, vendors market snapshot isolation under names like "repeatable read" (PostgreSQL,
MySQL) and "serializable" — so the *name* tells you little; you must check the actual guarantees.

### Preventing lost updates

The **lost update** problem: two transactions do read-modify-write on the same object (increment
a counter, edit a JSON document, add to a list); they both read the old value, both compute a new
value, and the second write *clobbers* the first — one update is silently lost. Snapshot isolation
alone does not prevent this. Solutions:

- **Atomic write operations.** Many databases provide atomic update operations that remove the
  need for the read-modify-write cycle to ever leave the database — `UPDATE counters SET value =
  value + 1 WHERE key = 'foo'` in a relational database, or a dedicated increment operation in
  MongoDB or Redis. Use these whenever the update can be expressed this way; they're typically
  implemented by taking an exclusive lock on the object while reading it, so no other transaction
  can read it until the update has been applied (a technique sometimes called **cursor
  stability**), or by forcing all such operations onto a single thread.
- **Explicit locking.** When an atomic operation doesn't cover what the application needs to do,
  it can explicitly lock the objects it's about to update with `SELECT ... FOR UPDATE`, forcing
  any other concurrent transaction that wants to touch the same row to wait. The book's example is
  a multiplayer game where several players can move the same game figure at once — the application
  locks the figure's row before checking the move is valid and writing the new position, so a
  second concurrent move waits for the first to finish rather than racing it. The app must
  remember to do this correctly at every call site, which is exactly the kind of thing that's easy
  to forget once and hard to notice until it causes a production incident.
- **Automatic lost-update detection.** Let transactions execute in parallel and have the database
  itself detect when a lost update has occurred, aborting the loser and forcing it to retry. This
  can be done efficiently alongside snapshot isolation — PostgreSQL's repeatable read, Oracle's
  serializable, and SQL Server's snapshot isolation levels all detect lost updates automatically.
  It's attractive because it needs no extra application code and works even if a developer forgot
  to lock. The book flags a sharp exception, though: **MySQL/InnoDB's repeatable read does NOT
  detect lost updates**, despite other databases offering exactly this protection at what sounds
  like the same isolation level — another reminder that isolation-level names are not a reliable
  guide to actual guarantees.
- **Compare-and-set (CAS).** In databases that don't provide transactions at all, `UPDATE ... SET
  value = new_value WHERE value = old_value` only takes effect if the value hasn't changed since
  it was read, and the application detects a failed CAS and retries against the new current value.
  This depends on the `WHERE` clause reading the object's *current* committed value rather than an
  old snapshot — a CAS implementation that reads from a stale snapshot silently fails to prevent
  the very race it's meant to catch.
- **Replicated databases.** In a multi-leader or leaderless replicated database (Ch 5), none of
  the above suffices, because locks and compare-and-set both assume there's one up-to-date copy of
  the data to check against. Instead you must allow concurrent writes to create conflicting
  versions and use application code or a purpose-built data structure (CRDTs, §5.3) to merge them
  afterward.

### Decoding how likely a lost update actually is

The chapter describes lost update as a race without quantifying it, which is why engineers talk
themselves out of fixing it ("the window is only milliseconds"). The window is milliseconds; the
collision rate is not small. Two transactions on the same object collide when their execution
windows overlap, and for a transaction of duration `T` under Poisson arrivals at rate `lambda`:

```
  expected concurrent transactions on the object      = lambda * T
  expected overlapping partners for a given one       = 2 * lambda * T
  P(at least one overlaps) = 1 - e^(-2 * lambda * T)
```

**What this actually says.** "Multiply how often the object is written by how long a write takes.
That product *is* your concurrency, and once it approaches 1 the race is not an edge case — it is
what normally happens."

The `2 *` is the part people miss: a transaction is exposed to writes that start during it *and*
to writes already running when it started, so the exposure window is `2T`, not `T`.

| Symbol | What it is |
|--------|------------|
| `lambda` | Arrival rate of read-modify-write transactions on the same object, per second |
| `T` | How long one transaction holds that object — read, compute, write back |
| `lambda * T` | Expected number of transactions in flight on the object at any instant |
| `2 * lambda * T` | Expected overlapping partners, counting arrivals both before and during |
| `1 - e^(-x)` | Poisson chance of at least one such partner. Small `x` -> approximately `x`; large `x` -> 1 |

**Walk one example.** A read-modify-write on one row taking `T` = 20 ms:

```
  lambda     lambda*T   2*lambda*T   P(>=1 overlap) = 1 - e^-(2*lambda*T)
    5/s        0.10        0.20            18.13%
   25/s        0.50        1.00            63.21%
   50/s        1.00        2.00            86.47%
  100/s        2.00        4.00            98.17%

  same 50/s but a slow transaction, T = 100 ms:
   50/s        5.00       10.00            99.99%
```

At a modest 50 writes/second on one hot row, **86% of transactions run concurrently with another
one** — every one of those is a lost update unless something prevents it. This is why the chapter
insists you cannot leave lost update to chance, and why the last row matters most operationally:
holding `lambda` fixed and letting `T` grow from 20 ms to 100 ms takes the collision rate from
86% to essentially certain. Transaction *duration* is the variable you control; an app-side
read-modify-write with a network round-trip in the middle is what inflates it.

The same arithmetic governs **write skew**, with one difference: there the transactions need not
touch the same row, only the same *premise*. So `lambda` is the rate of transactions reading that
shared query result — typically higher than the rate hitting any single row, which is why write
skew is both more likely and harder to notice than lost update.

### Write skew and phantoms

The hardest anomaly. **Write skew** generalizes lost update: two transactions read the *same set*
of objects, then each updates *different* objects based on what they read — and the combination
violates an invariant that each transaction individually preserved. Canonical example: a hospital
requires at least one doctor on call. Two doctors are on call; both feel sick; both transactions
check "are there ≥2 on call? yes" and both remove themselves — leaving zero on call, violating the
invariant. Neither did a lost update (they wrote different rows); snapshot isolation permits this
because each read a consistent snapshot showing two doctors.

```mermaid
sequenceDiagram
    participant DB as on_call_count
    participant A as T_Alice
    participant B as T_Bob

    Note over DB: invariant: count ≥ 1 (initially 2 — Alice and Bob both on call)
    par T_Alice
        A->>DB: read count
        DB-->>A: 2 (ok, ≥ 1)
        A->>DB: set Alice = off_call
        A->>DB: commit
    and T_Bob
        B->>DB: read count
        DB-->>B: 2 (ok, ≥ 1)
        B->>DB: set Bob = off_call
        B->>DB: commit
    end
    Note over DB: count = 0 ✗ INVARIANT VIOLATED
```

Caption: neither transaction saw the other's write — both read the same consistent snapshot showing 2 doctors on call — so snapshot isolation permits this write skew even though each transaction individually preserved the invariant.

<!-- clip write-skew-doctors -->

A **phantom** is the underlying cause: a write in one transaction changes the *result of a search
query* in another (a row appears or disappears). Write skew often follows the pattern: SELECT to
check a precondition, then INSERT/UPDATE/DELETE based on it — and the precondition no longer holds
because of a phantom. Locking existing rows (`FOR UPDATE`) doesn't help when the problem is rows
that don't exist *yet* (you can't lock a row that isn't there). Mitigations: **materializing
conflicts** (artificially create lockable rows for, e.g., every time slot/seat so there's something
to lock — ugly, last resort) or, properly, **serializable isolation**.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q1{"Two concurrent txns touch<br/>overlapping data - what<br/>caused the conflict?"} -->|"same row,<br/>read-modify-write"| LU(["Lost update<br/>2nd write clobbers 1st"])
    Q1 -->|"different rows,<br/>shared read premise"| Q2{"Was the read over fixed<br/>existing rows, or a<br/>search query result set?"}
    Q2 -->|"fixed rows<br/>(e.g. on-call flags)"| WS(["Write skew<br/>premise goes stale"])
    Q2 -->|"search / count<br/>query result set"| PH(["Phantom<br/>write changes the<br/>search result"])

    class Q1,Q2 mathOp
    class LU,WS,PH lossN
```

Caption: lost update, write skew, and phantom are the three anomalies snapshot isolation permits, and interviewers love to blur them together — the tell is whether the write lands on the *same* row (lost update), a *different pre-existing* row read under a shared premise (write skew, e.g. the on-call doctors), or a row that didn't exist yet when the read's search query ran (phantom).

## 7.3 Serializability

The only isolation level that prevents *all* race conditions (including write skew and phantoms),
by guaranteeing the result equals *some* serial (one-at-a-time) execution. Three implementations:

### Actual serial execution

Just run all transactions **one at a time, on a single thread**. Sounds absurd, but became viable
because RAM got cheap (whole dataset fits in memory ⇒ no disk-wait stalls) and OLTP transactions
are short and few. Used by **VoltDB/H-Store, Redis, Datomic**. Requirements/limits: transactions
must be small and fast (one slow transaction stalls everyone); the active dataset should fit in
memory; write throughput must be low enough for a single CPU core (or the data partitioned, with
cross-partition transactions far slower). Transactions are submitted as **stored procedures** (the
whole transaction logic sent at once) rather than interactive multi-statement transactions, so the
single thread never waits on network round-trips to the application.

Encoding a transaction as a stored procedure means the database receives the whole transaction's
logic in one shot, not just one statement while waiting for the application to decide the next one
based on a query result. That single change is what makes single-threaded execution viable at all:
an interactive, multi-round-trip transaction that pauses mid-flight for a human or a network call
would stall the *entire* database while it waits, since nothing else can run concurrently on the
one thread. Stored procedures give something up in return — an ORM, ad hoc debugging, and network
calls to other services from inside a transaction all become awkward or impossible, and each
vendor's stored-procedure dialect has its own quirks and, historically, a reputation for being
harder to debug, version-control, and monitor than ordinary application code.

For workloads too large for a single CPU core, actual serial execution scales by **partitioning**:
give each partition its own dedicated thread, and a transaction confined to a single partition runs
with no cross-thread coordination at all. A transaction touching more than one partition, though,
must coordinate across every thread whose partition it touches, and that coordination cost is
severe — the chapter notes cross-partition transactions running around an order of magnitude
slower than single-partition ones on systems like VoltDB. The corollary is that actual serial
execution is attractive only for workloads whose transactions are overwhelmingly single-partition;
an application whose access patterns constantly cut across partitions gets little benefit from it.

### Two-phase locking (2PL)

The classic approach. Far stronger locking than read committed: **readers block writers and
writers block readers**. A transaction takes a **shared lock** to read an object and an
**exclusive lock** to write one; several transactions can hold a shared lock on the same object at
once, but an exclusive lock is truly exclusive — nobody else may hold any lock on that object while
it's held. The "two-phase" name describes the lock lifecycle precisely: a **growing phase**, where
the transaction acquires locks as it needs them, and a **shrinking phase**, right at the end, where
it releases all of them at once (typically at commit or abort) — a transaction is never allowed to
acquire a *new* lock after it has released any lock, which is exactly what makes the protocol
correct.

To stop phantoms — not just conflicting writes to existing rows, but a row that doesn't exist yet
appearing later and violating an invariant (§7.2) — 2PL needs a **predicate lock**: instead of
locking a specific object, it locks the *condition* of a search query, such as "any booking in room
123 that overlaps 3pm–4pm today." Any future transaction that wants to read, insert, or modify
anything matching that condition must wait for the predicate lock, even a row that didn't exist at
lock time. Predicate locks are expensive to check against every write, so most databases instead
implement **index-range locks (next-key locking)**: an approximation that locks a broader range of
an existing index than the predicate strictly requires (e.g. every entry in a time-range index that
overlaps the query, room 123 or not) — cheaper because it piggybacks on index structures the
database already maintains, at the cost of occasionally blocking a transaction whose data doesn't
actually conflict.

2PL is correct but has **poor performance**: readers and writers block each other, so concurrency
under contention is low, and **deadlocks** are frequent — two transactions each hold a lock the
other wants and neither can proceed — forcing the database to detect the cycle, abort one
transaction as the "victim," and force a retry. The result is unpredictable latency and reduced
throughput, which is precisely what the arithmetic below quantifies.

### Decoding "poor performance" and "frequent deadlocks"

Those two phrases carry the chapter's whole case against 2PL, and both are arithmetic. A lock is
a single-server queue: transactions arrive at rate `lambda` and each occupies the lock for `T`.

```
  utilization        rho = lambda * T
  queueing delay     W_q = T * rho / (1 - rho)
  total time         W   = T / (1 - rho)
  slowdown vs. an uncontended transaction = 1 / (1 - rho)
```

**Put simply.** "The fraction of time the lock is already taken is just arrival rate times hold
time. As that fraction climbs toward 1, waiting time does not rise gently — it blows up, because
the divisor `1 - rho` is heading for zero."

| Symbol | What it is |
|--------|------------|
| `lambda` | Transactions per second wanting that lock |
| `T` | How long a transaction holds it — under 2PL, **until commit**, not until the write |
| `rho` | Utilization: the share of time the lock is occupied. Must stay below 1 or the queue grows forever |
| `1 / (1 - rho)` | The blow-up factor. `rho = 0.9` means every transaction takes 10x as long |
| `W_q` | Time spent waiting to acquire, before any useful work happens |

**Walk one example.** One contended row, transactions holding the lock `T` = 20 ms:

```
  lambda    rho = lambda*T    W_q wait      W total     slowdown
   10/s         0.20            5 ms         25 ms        1.25x
   25/s         0.50           20 ms         40 ms        2.00x
   40/s         0.80           80 ms        100 ms        5.00x
   45/s         0.90          180 ms        200 ms       10.00x
   49/s         0.98          980 ms       1000 ms       50.00x
 49.5/s         0.99         1980 ms       2000 ms      100.00x
```

Read the last two rows together: **a 1% increase in arrival rate, from 49 to 49.5 per second,
doubles latency from 1 s to 2 s.** Nothing about the workload changed qualitatively. That cliff
is what "latency is unpredictable" means — a 2PL system looks healthy right up until it does not,
because the interesting region is the last few percent before `rho = 1`.

It also explains why 2PL's "hold locks until the transaction ends" rule is so costly. `T` is not
the duration of the write; it is the whole remaining transaction, including any application
round-trips. Doubling `T` doubles `rho`, and near the cliff that is the difference between a
working system and a stalled one — which is exactly the argument for the stored-procedure model
used by actual serial execution.

**The idea behind it.** Deadlock needs two transactions to hold locks the other wants, so its
frequency tracks how likely two transactions touch a shared row at all. For transactions each
locking `k` rows out of `L` candidates:

```
  P(two transactions share at least one row) = 1 - C(L - k, k) / C(L, k)

  where C(n, k) counts the ways to choose k rows from n, and C(L-k, k) / C(L, k)
  is the chance the second transaction avoids all k rows the first one took
```

**Walk one example.** `L` = 1000 candidate rows:

```
  locks per txn (k)     P(a given pair shares a row)
       2                       0.400%
       5                       2.480%
      10                       9.603%
      20                      33.501%

  with k = 10 and C concurrent transactions, there are C(C,2) pairs:

    C =  2      1 pair      expected conflicting pairs  0.096    P(>=1) =  9.60%
    C =  5     10 pairs                                 0.960    P(>=1) = 63.56%
    C = 10     45 pairs                                 4.321    P(>=1) = 98.94%
    C = 20    190 pairs                                18.246    P(>=1) > 99.99%
```

Two things compound here, and that is the point. Conflicts grow **quadratically** in the
transaction count (`C(C,2)` pairs), and steeply in the locks each transaction takes — doubling
`k` from 10 to 20 more than triples the per-pair collision rate. So a 2PL system degrades on two
axes at once: more concurrency and longer transactions each make conflict likelier, and every
conflict resolved as a deadlock costs a full abort and retry, which re-enters the same queue. SSI
attacks the same numbers from the other side — it lets all `C` transactions run and pays only for
the pairs that genuinely conflicted, which is why its advantage is largest when contention is low
and evaporates when it is high.

### Serializable snapshot isolation (SSI)

A 2008 breakthrough (now in PostgreSQL ≥9.1 "serializable", FoundationDB) that gives full
serializability with much better performance than 2PL. It's **optimistic** instead of pessimistic:
transactions run against a consistent snapshot exactly as in ordinary snapshot isolation — no locks
are taken while reading, so nothing blocks during execution — and the database instead verifies,
only at **commit** time, that none of the transaction's decisions actually rested on outdated
information. Two distinct checks do this work:

- **Detecting reads of a stale MVCC object version.** Under MVCC, a transaction ignores any object
  version that was still uncommitted when it took its snapshot. If one of those ignored,
  then-uncommitted writes goes on to commit *before* this transaction commits, the original read
  is now stale — with hindsight, the decision was based on data that was already out of date the
  moment it was read.
- **Detecting writes that affect prior reads.** The database also tracks, per transaction, which
  rows and index ranges it has read (similarly to how a lock manager tracks locked rows, but
  without blocking anyone). When a transaction commits a write, the database checks whether any
  other still-active transaction had earlier read something that write just changed; if so, that
  transaction's premise was invalidated by a write that happened after it read.

Whichever check fires, the offending transaction is **aborted and retried** rather than blocked in
advance — SSI only pays the cost of a conflict when one actually happens, instead of serializing
every access to a row just in case. Pros: no read locking (reads don't block writers, writers don't
block readers), good performance when contention is low. Cons: the abort rate rises sharply under
high contention (lots of wasted work and retries), and it needs transactions to stay short, since a
long-running transaction accumulates more reads and is proportionally more likely to have one of
them invalidated before it can commit.

---

## Visual Intuition

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    RC(["Read Committed<br/>blocks: dirty read/write<br/>allows: read skew, lost update"]) -->|"stronger<br/>pricier"| SI(["Snapshot Isolation<br/>blocks also: read skew<br/>allows: write skew,<br/>lost update, phantoms"]) -->|"stronger<br/>pricier"| SER(["Serializable<br/>blocks also: write skew, phantoms<br/>allows: nothing"])

    class RC lossN
    class SI mathOp
    class SER train
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    V1["v1<br/>txn 10 · committed"] --> V2["v2<br/>txn 25 · committed"] --> V3["v3<br/>txn 31 · in progress"]
    T28(["txn 28 reads X<br/>started after 25,<br/>before 31 committed"]) -->|"sees (committed<br/>before it began)"| V2
    T28 -.->|"ignores"| V3

    class T28 req
    class V1,V2 train
    class V3 req
```

Caption: pick the lowest rung that prevents the anomalies your app can't tolerate; MVCC is how
snapshot isolation lets readers and writers proceed without blocking, and serializable is the only
rung with zero anomalies.

---

## Key Concepts Glossary

- **Transaction** — a group of reads/writes treated as one unit; commits or aborts.
- **Commit / abort (rollback)** — making changes permanent / discarding them.
- **ACID** — Atomicity, Consistency, Isolation, Durability.
- **Atomicity** — all-or-nothing (about abortability/retry, not concurrency).
- **Consistency (ACID)** — preserves application invariants; mostly the app's responsibility.
- **Isolation** — concurrent transactions don't interfere; serializable = as-if serial.
- **Durability** — committed data survives crashes.
- **BASE** — Basically Available, Soft state, Eventual consistency (i.e. not ACID).
- **Single-object vs multi-object** — atomicity/isolation for one object vs several.
- **Dirty read** — reading another transaction's uncommitted write.
- **Dirty write** — overwriting another transaction's uncommitted write.
- **Read committed** — prevents dirty reads and dirty writes.
- **Read skew (non-repeatable read)** — seeing different committed states within one transaction.
- **Snapshot isolation** — each transaction reads a consistent snapshot from its start time.
- **MVCC (multi-version concurrency control)** — keep multiple object versions per timestamp.
- **Repeatable read** — vendor name often (mis)applied to snapshot isolation.
- **Lost update** — concurrent read-modify-write where one update overwrites another.
- **Atomic write / `FOR UPDATE` / compare-and-set / auto-detect** — lost-update remedies.
- **Write skew** — disjoint writes on a shared read premise that breaks an invariant.
- **Phantom** — a write changing another transaction's search-query result.
- **Materializing conflicts** — adding lockable rows so phantoms can be locked (last resort).
- **Serializability** — result equals some serial execution; prevents all anomalies.
- **Actual serial execution** — run transactions one at a time on a single thread (VoltDB, Redis).
- **Stored procedure** — whole transaction logic sent at once (no app round-trips).
- **Two-phase locking (2PL)** — pessimistic shared/exclusive locking; readers block writers.
- **Predicate lock / index-range (next-key) lock** — locking matching rows to stop phantoms.
- **Deadlock** — transactions mutually waiting on each other's locks.
- **Serializable snapshot isolation (SSI)** — optimistic serializability; abort on commit-time
  conflict (PostgreSQL serializable, FoundationDB).

---

## Tradeoffs & Decision Tables

| Anomaly | Read committed | Snapshot isolation | Serializable |
|---------|:--:|:--:|:--:|
| Dirty read | prevented | prevented | prevented |
| Dirty write | prevented | prevented | prevented |
| Read skew (non-repeatable) | ALLOWED | prevented | prevented |
| Lost update | ALLOWED | ALLOWED* | prevented |
| Write skew | ALLOWED | ALLOWED | prevented |
| Phantom | ALLOWED | ALLOWED | prevented |

*Some snapshot-isolation implementations add automatic lost-update detection.

| Serializable technique | Strategy | Strength | Weakness |
|------------------------|----------|----------|----------|
| Actual serial execution | Single thread | Simple, no locking overhead | Needs in-RAM data, short txns, ~1 core write tput |
| Two-phase locking (2PL) | Pessimistic locking | Battle-tested | Low concurrency, deadlocks, slow tail |
| Serializable snapshot isolation (SSI) | Optimistic | No read locks, scales reads | Aborts under high contention; short txns only |

```mermaid
quadrantChart
    title Serializability techniques by concurrency and predictability
    x-axis Low Concurrency --> High Concurrency
    y-axis Low Predictability --> High Predictability
    quadrant-1 Best of both
    quadrant-2 Safe but serial
    quadrant-3 Worst of both
    quadrant-4 Fast but fragile
    Actual serial execution: [0.15, 0.82]
    Two-phase locking: [0.28, 0.22]
    Serializable snapshot isolation: [0.78, 0.52]
```

Caption: no technique wins on both axes — actual serial execution and SSI each trade away one axis to win the other, while 2PL's mandatory reader/writer blocking leaves it worst on both, consistent with the deadlock-and-poor-concurrency weakness in the row above.

---

## Common Pitfalls / War Stories

- **Trusting the isolation-level *name*.** "Repeatable read" means snapshot isolation in
  PostgreSQL/MySQL but something weaker in the SQL standard; "serializable" in some products is
  really snapshot isolation. The name tells you almost nothing — verify the actual guarantees and
  which anomalies are prevented.
- **Lost updates in read-modify-write code.** Reading a counter/JSON doc/list into the app,
  modifying it, and writing it back races with concurrent transactions and silently loses updates
  under snapshot isolation. Use an atomic write (`SET value = value + 1`), `FOR UPDATE`, CAS, or a
  database with lost-update detection.
- **Assuming "repeatable read" implies lost-update detection.** PostgreSQL, Oracle, and SQL Server
  all detect lost updates automatically at their strongest weak-isolation level — but MySQL/InnoDB's
  repeatable read does not, despite sounding like the same guarantee. Code that leans on "the
  database will catch it" without checking the specific engine can ship a real, silent race.
- **Write skew that passes every test.** Booking systems (double-booking a room/seat), the
  on-call-doctor invariant, claiming a unique username, spending against a balance — all are write
  skew that snapshot isolation permits and that rarely shows up in low-concurrency testing, then
  corrupts data in production. The robust fix is serializable isolation; locking existing rows
  doesn't help against phantoms.
- **Assuming `SELECT ... FOR UPDATE` stops phantoms.** You can't lock a row that doesn't exist yet,
  so locking the rows you read won't prevent another transaction from *inserting* a conflicting
  row. You need predicate/index-range locks (2PL) or SSI, or the ugly materialize-conflicts hack.
- **Blindly retrying aborted transactions.** A transaction may have committed before the ack was
  lost (retry double-applies → need idempotence); retrying under overload worsens it (need
  backoff); retrying a constraint violation is futile; and side effects like sent emails can't be
  rolled back. Retry only transient errors, with care.
- **2PL deadlock storms.** Under contention, 2PL transactions wait on each other's locks and
  deadlock; the database aborts a victim and the app retries, producing unpredictable latency and
  reduced throughput. Keep transactions short and access objects in a consistent order, or prefer
  SSI.

---

## Real-World Systems Referenced

PostgreSQL, MySQL/InnoDB, Oracle, SQL Server, IBM DB2 (isolation levels, MVCC, 2PL); VoltDB/
H-Store, Redis, Datomic (actual serial execution); PostgreSQL serializable, FoundationDB (SSI);
Amazon Dynamo and leaderless stores (best-effort / no multi-object transactions); Oracle "serializable"
(actually snapshot isolation).

---

## Summary

A transaction bundles reads and writes so they commit or abort as one unit, sparing the
application a combinatorial mess of concurrency and crash scenarios. **ACID** precisely promises
atomicity (all-or-nothing, retryable), isolation, and durability; "consistency" is mostly the
application's responsibility, and "BASE" just means non-ACID. **Isolation levels** form a ladder
that trades correctness for speed: **read committed** stops dirty reads/writes; **snapshot
isolation (MVCC)** additionally stops read skew (readers never block writers) but still permits
**lost updates**, **write skew**, and **phantoms**. Lost updates need atomic writes, locking, CAS,
or detection; write skew and phantoms — the subtlest, real-money-losing anomalies — are only fully
prevented by **serializability**. Serializability is delivered three ways: **actual serial
execution** (single thread, in-RAM, stored procedures), **two-phase locking** (pessimistic,
correct, deadlock-prone and slow), and **serializable snapshot isolation** (optimistic, no read
locks, aborts on conflict — the modern sweet spot when contention is moderate).

---

## Interview Questions

**Q: What does each letter of ACID actually guarantee, and which one is the odd one out?**
**Short:** Atomicity, isolation, and durability are database-enforced guarantees, but consistency is really an application-defined invariant, the odd one out.
Atomicity means all of a transaction's writes apply or none do, so a failed transaction aborts and is safely retryable (it's about abortability, not concurrency). Isolation means concurrent transactions don't see each other's intermediate state, with serializability being the strongest form. Durability means committed data survives crashes. Consistency is the odd one out: it means preserving application invariants, but those are defined and largely enforced by the *application*, not the database, and Kleppmann notes the "C" was somewhat shoehorned in to complete the acronym.

**Q: What is the difference between a dirty read and a dirty write, and which level prevents them?**
**Short:** A dirty read sees another transaction's uncommitted write, and a dirty write overwrites one; read committed isolation prevents both.
A dirty read is reading data another transaction has written but not yet committed — you might see a value that gets rolled back, or a partial multi-object update. A dirty write is overwriting data another transaction has written but not yet committed, letting concurrent writes interleave and corrupt each other. Both are prevented by the read committed isolation level, which guarantees you only read committed data and only overwrite committed data (typically via row locks for writes plus serving the old committed value to readers).

**Q: What is read skew (non-repeatable read), and how does snapshot isolation fix it?**
**Short:** Snapshot isolation fixes read skew by giving each transaction one consistent, frozen view.
Read skew is when a transaction reads the database at two moments and sees different committed states because another transaction committed in between — e.g. summing two bank balances mid-transfer and seeing money apparently missing. Read committed allows it. Snapshot isolation fixes it by giving each transaction a consistent snapshot: it reads all data as of the instant it began, ignoring later commits, so every read within the transaction sees the same self-consistent view. It's implemented with MVCC, keeping multiple timestamped versions of each object.

**Q: How does MVCC let readers and writers avoid blocking each other?**
**Short:** MVCC keeps multiple committed versions per object, so readers use an old version instead of waiting and writers add new ones instead of blocking.
MVCC (multi-version concurrency control) keeps several committed versions of each object, each tagged with the transaction ID that created it. A reading transaction sees the version that was committed before it started and ignores any created later or still in progress, so it never has to wait for a writer — and a writer creates a new version without overwriting the old one a reader might be using, so it never has to wait for a reader. This "readers never block writers, writers never block readers" property is what makes snapshot isolation efficient.

**Q: What is a lost update, and what are the ways to prevent it?**
**Short:** A lost update silently drops one of two concurrent read-modify-writes to the same object.
A lost update happens when two transactions concurrently do read-modify-write on the same object (incrementing a counter, editing a document), both read the old value, and the second write overwrites the first, silently losing one update. Snapshot isolation alone doesn't prevent it. Remedies: atomic write operations (`UPDATE ... SET value = value + 1`) that do the read-modify-write in the database under a lock; explicit `SELECT ... FOR UPDATE` locking; compare-and-set (`UPDATE ... WHERE value = old`); or databases that automatically detect the lost update and force the loser to retry.

**Q: What is write skew, and why is it harder to prevent than a lost update?**
**Short:** Write skew lets two transactions each preserve an invariant alone but violate it together.
Write skew is when two transactions read the same set of data, then each writes to *different* objects based on what they read, and the combined effect violates an invariant each transaction individually preserved — like two on-call doctors each checking "are there ≥2 on call?" and both going off call, leaving zero. It's harder than a lost update because the transactions don't write the same object, so locking a single row or detecting an overwrite doesn't catch it; the conflict is on a *premise* (the count) that spans rows, and only serializability reliably prevents it.

**Q: Walk through the on-call-doctor example of write skew.**
**Short:** Both doctors' transactions see two on-call doctors under snapshot isolation and each go off call, leaving zero; only serializable isolation catches this.
The invariant is that at least one doctor must remain on call. Two doctors are on call and both want to take sick leave. Under snapshot isolation, both transactions read "2 doctors on call, so it's safe for me to leave," then each updates its *own* row to off-call, and both commit — leaving zero doctors on call. Neither transaction did a lost update (they wrote different rows), and each saw a consistent snapshot showing two doctors, so snapshot isolation permits it. Only serializable isolation, which considers that both relied on a now-falsified premise, prevents it.

**Q: What is a phantom, and why doesn't `SELECT ... FOR UPDATE` prevent it?**
**Short:** A phantom is a write that changes another transaction's query result set, and SELECT FOR UPDATE can't lock rows that don't exist yet.
A phantom is when a write in one transaction changes the result set of a search query in another transaction — a row that matches a condition appears or disappears. `SELECT ... FOR UPDATE` locks the rows that *currently* match, but it can't lock rows that don't exist yet, so another transaction can still INSERT a new row that would have matched the condition (e.g. booking a meeting room for a time slot that "looked free"). Preventing phantoms needs predicate or index-range (next-key) locks, or serializable isolation, or the materialize-conflicts workaround.

**Q: What are the three ways to implement serializable isolation?**
**Short:** The three approaches are actual serial execution, two-phase locking, and serializable snapshot isolation.
Actual serial execution: run transactions literally one at a time on a single thread, viable now that datasets fit in RAM and OLTP transactions are short (VoltDB, Redis). Two-phase locking (2PL): pessimistic shared/exclusive locks held until commit, where readers block writers and writers block readers, with predicate/index-range locks for phantoms. Serializable snapshot isolation (SSI): optimistic — run on a snapshot with no read locks and, at commit, abort any transaction whose reads were invalidated by another committed write (PostgreSQL serializable, FoundationDB).

**Q: How can running everything on a single thread (actual serial execution) ever be a good idea?**
**Short:** Kleppmann says serial execution works once RAM holds the dataset and transactions are short.
Because two trends made it viable: RAM is cheap enough that the active dataset often fits entirely in memory, eliminating the disk-wait stalls that single-threading would otherwise expose; and OLTP transactions are typically short and make few requests. Removing concurrency removes all locking overhead and all the anomaly problems at once. The constraints are that transactions must be small and fast (one slow one stalls everything), submitted as stored procedures to avoid app round-trips, and write throughput must fit a single CPU core (or the data is partitioned).

**Q: How does two-phase locking differ from the locking in read committed?**
**Short:** Two-phase locking holds every read and write lock until the transaction ends, so readers and writers block each other, unlike read committed.
Read committed uses short-lived write locks and lets reads proceed against the last committed value without locking, so readers don't block writers. Two-phase locking is far stricter: a transaction acquires a shared lock to read and an exclusive lock to write, holds *all* locks until it ends, and consequently readers block writers and writers block readers. This much stronger locking is what gives 2PL full serializability, but it sharply reduces concurrency and makes deadlocks common.

**Q: How does serializable snapshot isolation (SSI) achieve serializability without read locks?**
**Short:** SSI runs transactions on a snapshot with no read locks, then aborts at commit time if another committed write invalidated its earlier reads.
SSI is optimistic: transactions read from a consistent MVCC snapshot with no read locks, so nothing blocks during execution. The database tracks what each transaction read, and at commit time it checks whether another transaction has committed a write to data this transaction read — meaning the premise behind its decisions is now outdated. If so, it aborts this transaction, which then retries. Because it only aborts on a genuine serialization conflict and never takes read locks, it offers serializability with much better concurrency than 2PL when contention is moderate.

**Q: What are the trade-offs that make SSI better or worse than 2PL?**
**Short:** SSI beats 2PL under low contention since neither reads nor writes block, but under high contention its commit-time aborts waste more work.
SSI is better when contention is low to moderate: reads never block and writes never block reads, so it scales read-heavy workloads far better than 2PL, and it avoids 2PL's deadlock storms. SSI is worse when contention is high: many transactions read data that others then modify, so the commit-time conflict checks abort a large fraction of transactions, causing repeated retries and wasted work. SSI also depends on transactions being short, since long ones accumulate more reads and are more likely to be invalidated before they commit.

**Q: Why is retrying an aborted transaction the right default, but with caveats?**
**Short:** Retrying an aborted transaction is safe by default only if it's idempotent, backs off under overload, and skips non-database side effects.
Abort-and-retry is the clean recovery model for transient problems (deadlocks, serialization conflicts, brief network issues) because atomicity guarantees a failed transaction left no partial state. The caveats: the transaction may have actually committed before its acknowledgment was lost, so a blind retry double-applies it unless it's idempotent; retrying during overload makes the overload worse, so you need exponential backoff; retrying a permanent error like a constraint violation is pointless; and any side effects outside the database, such as a sent email, can't be undone by the retry.

**Q: Why does the book warn that isolation-level names are unreliable?**
**Short:** Kleppmann warns vendors reuse isolation-level names for different actual guarantees.
Because vendors use the same names for different guarantees: "repeatable read" denotes snapshot isolation in PostgreSQL and MySQL but a weaker level in the SQL standard, and Oracle's "serializable" is actually snapshot isolation, not true serializability. So the label tells you little about which anomalies are actually prevented — you must consult the specific database's documentation and verify whether dirty reads, read skew, lost updates, write skew, and phantoms are each prevented, rather than trusting the marketing name.

**Q: What is the difference between single-object and multi-object transactions, and why do many distributed databases drop the latter?**
**Short:** Single-object atomicity is per-row; multi-object transactions many distributed stores drop.
Single-object operations need atomicity and isolation too (a partially written 20 KB document or a half-updated value read concurrently is bad), and storage engines provide this per object via logs and atomic compare-and-set. Multi-object transactions keep *several* objects consistent — a denormalized counter and its rows, foreign keys, a row and its secondary index. Many distributed/NoSQL stores dropped multi-object transactions because they're hard to implement across partitions and can reduce availability — but the need doesn't vanish, it just becomes error-prone application code that must handle partial failures by hand.

**Q: What does "two-phase" actually refer to in two-phase locking?**
**Short:** Two-phase locking names a growing phase that acquires locks, then a shrinking phase.
It names the lock lifecycle of a single transaction: a growing phase, during which the transaction acquires shared or exclusive locks as it touches objects, and a shrinking phase, right at the end, during which it releases every lock it holds (typically all at once, at commit or abort). The rule that makes it correct is that a transaction may never acquire a new lock once it has released any lock — no re-entering the growing phase after the shrinking phase has begun. It's a statement about lock *ordering* within one transaction, not about there being exactly two kinds of lock.

**Q: Why does actual serial execution scale by partitioning, and what happens to a cross-partition transaction?**
**Short:** Partitioning gives each partition its own thread; cross-partition transactions coordinate and slow sharply.
A single CPU core can only execute one transaction at a time, so to scale beyond it, actual serial execution assigns each partition its own dedicated thread — a transaction confined to one partition runs with no coordination overhead at all. A transaction that touches more than one partition must coordinate across every thread whose partition it touches, and that coordination is expensive: the chapter notes cross-partition transactions running around an order of magnitude slower than single-partition ones on systems like VoltDB. The technique is therefore attractive only when transactions are overwhelmingly single-partition.

**Q: What are the two distinct checks SSI performs at commit time?**
**Short:** SSI checks for stale MVCC reads and for writes that invalidated a transaction's earlier reads.
The first checks for reads of a stale MVCC object version: if a transaction ignored an update that was still uncommitted when it took its snapshot, and that update commits before the transaction itself commits, the original read turns out to have been stale. The second checks for writes that affect prior reads: the database tracks which rows and index ranges each transaction has read, and when a write commits, it checks whether any other active transaction's earlier read is now invalidated by that write. Either check firing aborts the affected transaction and forces a retry.

**Q: Why doesn't MySQL/InnoDB's "repeatable read" protect against lost updates the way PostgreSQL's does?**
**Short:** MySQL/InnoDB's repeatable read is a case where a familiar isolation-level name hides a weaker guarantee.
PostgreSQL's repeatable read, Oracle's serializable, and SQL Server's snapshot isolation all detect a lost update automatically and abort one of the racing transactions — but MySQL/InnoDB's repeatable read does not perform this detection, despite carrying the same name as PostgreSQL's stronger guarantee. This is a concrete instance of the book's broader warning that isolation-level names are not portable between vendors: code that relies on "repeatable read will catch my read-modify-write race" is only safe on the databases that actually implement that check, and needs an explicit remedy (atomic write, `FOR UPDATE`, or CAS) on MySQL/InnoDB.

---

## Cross-links in this repo

- [database/concurrency_control_and_locking/ — MVCC, deadlocks, gap locks, SELECT FOR UPDATE](../../../database/concurrency_control_and_locking/concurrency_control_and_locking.md)
- [database/database_fundamentals/ — ACID, isolation levels, anomalies overview](../../../database/database_fundamentals/database_fundamentals.md)
- [database/postgresql_internals/ — MVCC, VACUUM, serializable (SSI) in PostgreSQL](../../../database/postgresql_internals/postgresql_internals.md)
- [database/distributed_transactions/ — extending transactions across partitions (2PC, Saga)](../../../database/distributed_transactions/distributed_transactions.md)

## Further Reading

- Kleppmann, DDIA Ch 7 — original text and references.
- Berenson et al., "A Critique of ANSI SQL Isolation Levels," 1995 — the precise anomaly definitions.
- Cahill, Röhm & Fekete, "Serializable Isolation for Snapshot Databases," 2008 — the SSI paper.
