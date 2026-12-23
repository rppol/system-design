# System Migrations

How to replace a live system with another one, while users keep working and you can still go back.

---

## 1. Concept Overview

A system migration moves traffic, data or both from a running system to its replacement. The new system is usually the
smaller problem. The hard part is the period when both systems exist, both hold data, and the business must see one answer.

Every online migration solves three problems:

1. **Traffic.** How do requests move to the new system in small, reversible steps? The strangler fig pattern answers this.
2. **Data.** How does the new store receive old records and live changes, and how do you prove that it is right? Dual writes, a
   backfill and shadow reads answer this.
3. **Authority.** Which system is allowed to accept a write at each moment, and how does that change? Cutover and rollback
   answer this.

This module owns the sequence, the authority rules and the go or no-go decisions. It links to the pages that own the mechanics:

| Neighbouring topic | Owner |
|---|---|
| Changing a schema inside one database, expand-contract, online DDL | [Zero-Downtime Database Migrations](../../database/database_migrations_zero_downtime/database_migrations_zero_downtime.md) |
| Flyway, Liquibase and migration files | [Database Migrations](../../backend/database_migrations/database_migrations.md), [Spring Database Migrations](../../spring/database_migrations/database_migrations.md) |
| Where to cut a monolith | [Microservices](../microservices/microservices.md), [Microservices Fundamentals](../../backend/microservices_fundamentals/microservices_fundamentals.md) |
| Change data capture tooling | [Debezium](../../technologies/debezium_change_data_capture/debezium_change_data_capture.md) |
| Canary and blue-green releases of one service | [Deployment Strategies](../../devops/deployment_strategies/deployment_strategies.md) |
| Copies that all keep accepting writes, with no cutover | [Sync and Conflict Resolution](../sync_and_conflict_resolution/sync_and_conflict_resolution.md) |
| Moving one tenant between cells | [Cell-Based Architecture](../cell_based_architecture/cell_based_architecture.md) |

---

## 2. Intuition

**A migration is moving a hospital, not moving a house.** You cannot empty the old building first. Patients arrive during the
move. For a while both buildings are open, and every patient record must have exactly one official copy. The move is complete
when the old building is locked, and not when the new one opens.

**Mental model.** Treat the migration as a state machine. Each state names one authority for writes, one source for reads, and
one way back. If you cannot fill in all three for a state, do not enter it.

**Why it matters.** Migrations fail in the middle. A half-finished one costs two systems, two on-call rotations and a sync
pipeline, and it gives the benefit of neither.

**Key insight.** Rollback depends on one fact: does the old system have every write that the new one accepted? While the answer
is yes, going back is a configuration change. Once it is no, going back is a data-repair project.

---

## 3. Core Principles

**One authority per record at every moment.** Two systems may both receive a write. Only one may decide whether the write is
accepted. The other one follows. If both decide, they diverge, and no later comparison can say which one was right.

**Each step is small, observable and reversible.** Move one route, one tenant group or one percentage at a time. Define the
metric and the threshold before the step, because a threshold chosen during an incident always looks acceptable.

**Never derive the second write from application code alone.** A process can crash between two database calls. Record the
change in the same transaction as the write, and copy it from there.

**Applying a change must be idempotent and ordered by version.** Backfills, retries and replays all deliver old data late. The
target must reject anything older than what it has.

**Verify with evidence that could fail.** An empty comparison is not a pass. Count comparisons, set a minimum, and check cold
data separately, because live reads only touch hot data.

**Keep the way back open until you no longer need it.** After the cutover, sync changes from new to old. Give this reverse path
an end date.

**Plan the deletion first.** The value of a migration arrives when the old system is gone. Give the removal an owner and a date,
and fund it as part of the project.

---

## 4. Types / Architectures / Strategies

### 4.1 Overall strategy

| Strategy | How it moves | Way back | Fits |
|---|---|---|---|
| Big bang | Everything in one window | Restore, or repeat the window backwards | Small systems, a real maintenance window, short rehearsal |
| Strangler fig | Route by route behind a proxy | Point the route back | Systems with separable request paths |
| Parallel run | Both compute, one answers, results compared | Stop the new one | Pricing, ledgers, ranking, any logic with hidden rules |
| Branch by abstraction | Old and new behind one interface in the code | Flip the flag | Libraries and components inside one codebase |
| Tenant by tenant | One customer group at a time | Move that group back | Multi-tenant systems |

These combine. A common plan is a strangler fig for traffic, a parallel run for logic, and tenant groups for data.

### 4.2 Strangler fig: where the seam goes

The name comes from Martin Fowler, who saw strangler figs in Queensland in 2001. They grow around a host tree until they can
stand alone. The pattern needs a **seam**: a place where you can intercept a call and send it somewhere else.

| Seam | Intercepts | Watch for |
|---|---|---|
| Reverse proxy or gateway | HTTP routes | Session state and shared cookies |
| Message consumer | Events on a topic | Both consumers acting on one event |
| Interface in the code | In-process calls | Hidden calls that skip the interface |
| Database view or change stream | Reads and writes by unknown clients | Batch jobs and reports that connect directly |

The last row is where most surprises are. A nightly report with its own database login appears in no route table.

The code that lets both systems coexist is **transitional architecture**. It will be thrown away, and that makes teams reluctant
to build it well. Fowler argues that the lower risk and earlier value outweigh its cost.

### 4.3 Getting live changes into the new store

| Method | Atomic with the write? | Order | Use when |
|---|---|---|---|
| Application writes both stores | No | None across processes | Rarely. Only with a repair job and tolerant data. |
| Transactional outbox | Yes | Per record | You own the code that writes |
| Change data capture from the log | Yes | Commit order | Many writers, or code that you cannot change |
| Triggers | Yes | Commit order per table | Legacy database, moderate write rate |
| New system writes, old one follows | Yes, from the new side | Per record | After the cutover, for the way back |

The term "dual write" is used for all of these. The first row is the dangerous one. The next three give both stores the
write with one authority.

### 4.4 Backfill

A backfill copies the records that existed before change capture started. Capture must start **first**. Any change made during
the copy is then in the change stream.

- **Snapshot plus stream.** Read a consistent snapshot, then apply changes from the matching log position.
- **Chunked scan plus stream.** Page through live rows by key while changes flow. It needs version-guarded writes (section 6.1).
- **Lazy copy.** Copy a record when it is next touched. Hot data moves fast, and cold data never moves without a final sweep.

### 4.5 Verification

| Check | Finds | Misses |
|---|---|---|
| Shadow reads on live traffic | Wrong values, slow queries, missing hot rows | Cold rows |
| Range checksums or counts | Missing and extra rows, cold data | Wrong logic in the read path |
| Full offline comparison | Everything at one point in time | Drift after that moment |
| Business totals | Errors that matter to finance | Two errors that cancel |

Use at least the first two together.

### 4.6 Cutover styles

- **Reads first, then writes.** Reads move by percentage while the old store keeps authority. Writes move afterwards.
- **Per-entity cutover.** Each tenant or account changes authority on its own. A mistake affects one group.
- **Time-boundary cutover.** For streams, the old pipeline owns every window that ends before time T, and the new one owns the rest.
- **Fenced cutover.** The old store refuses writes, the change queue drains, and then the new store accepts writes. This gives a
  short write pause and no divergence.

---

## 5. Architecture Diagrams

### 5.1 Migration states: authority, reads and the way back

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    s1(1. Capture<br/>changes) --> s2(2. Backfill<br/>history)
    s2 --> s3(3. Shadow<br/>reads)
    s3 --> s4(4. Serve reads<br/>from new)
    s4 --> s5(5. Move write<br/>authority)
    s5 --> s6(6. Reverse sync<br/>new to old)
    s6 --> s7(7. Delete<br/>the old system)
    s4 -.->|flag| s3
    s6 -.->|fence and flip| s4

    class s1,s2 io
    class s3,s4 train
    class s5,s6 mathOp
    class s7 mathOp
```

Blue and green states keep the old store as the authority, so going back is a flag. Orange states need a fence. The red state
has no way back.

### 5.2 Write and read paths during the shadow phase

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    app([Service]) -->|"write: row and<br/>change, one txn"| old[(Old store<br/>authority)]
    old -->|change stream| apply(Versioned<br/>apply)
    old -->|history| back(Backfill)
    back --> apply
    apply --> new[(New store)]
    app -->|"read: answer used"| old
    app -.->|"read: sampled"| cmp{Compare}
    new -.-> cmp
    cmp --> rep(Mismatch<br/>counts)

    class app io
    class old frozen
    class new train
    class apply,back,cmp mathOp
    class rep base
```

The backfill and the live stream share one apply step. That step holds the version rule, so arrival order does not matter.

### 5.3 The race that a blind backfill loses

<!-- clip online-table-copy-swap instead -->
```mermaid
sequenceDiagram
    participant B as Backfill
    participant O as Old store
    participant S as Change stream
    participant N as New store

    B->>O: read page, order 2 is "placed" v1
    O->>S: live write, order 2 is "shipped" v2
    S->>N: apply v2
    B->>N: write page with v1
    Note over N: blind write keeps "placed"<br/>versioned write keeps "shipped"
```

The backfill held old data for a moment and wrote it late. Section 6.1 runs exactly this interleaving.

### 5.4 Fenced cutover

```mermaid
sequenceDiagram
    participant C as Clients
    participant R as Router
    participant O as Old store
    participant N as New store

    R->>O: 1. refuse writes from epoch 7
    Note over C,O: writes wait or retry
    O->>N: 2. drain remaining changes
    R->>N: 3. confirm last position applied
    R->>N: 4. accept writes for epoch 8
    C->>N: 5. writes resume
    N-->>O: 6. reverse sync starts
```

The pause lasts from step 1 to step 4. Its length is the drain time, which section 6.4 calculates.

---

## 6. How It Works - Detailed Mechanics

### 6.1 BROKEN -> FIX: backfill against live writes

The listing uses two SQLite databases. The old store has six orders. While the backfill holds the first page in memory, order
2 ships and order 3 is cancelled. Both apply functions see the same rows in the same order.

```python
import sqlite3

SCHEMA = "CREATE TABLE orders (id INTEGER PRIMARY KEY, status TEXT, version INTEGER, deleted INTEGER)"


def make_stores():
    old, new = sqlite3.connect(":memory:"), sqlite3.connect(":memory:")
    for db in (old, new):
        db.execute(SCHEMA)
    old.execute("CREATE TABLE outbox (seq INTEGER PRIMARY KEY, id INT, status TEXT, version INT, deleted INT)")
    old.executemany("INSERT INTO orders VALUES (?, 'placed', 1, 0)", [(i,) for i in range(1, 7)])
    old.commit()
    return old, new


def live_write(old, order_id, status, deleted=0):
    """Old store is the authority. The row and its change record commit together."""
    with old:
        old.execute("UPDATE orders SET status = ?, deleted = ?, version = version + 1 WHERE id = ?",
                    (status, deleted, order_id))
        old.execute("INSERT INTO outbox (id, status, version, deleted) "
                    "SELECT id, status, version, deleted FROM orders WHERE id = ?", (order_id,))


# BROKEN: whichever writer arrives last wins, even when it carries older data.
def apply_blind(new, row):
    order_id, _, _, deleted = row
    with new:
        if deleted:
            new.execute("DELETE FROM orders WHERE id = ?", (order_id,))
        else:
            new.execute("INSERT OR REPLACE INTO orders VALUES (?, ?, ?, ?)", row)


# FIX: only a newer version may replace a row, and a delete is a row too (a tombstone).
def apply_versioned(new, row):
    with new:
        new.execute("INSERT INTO orders VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET "
                    "status = excluded.status, version = excluded.version, deleted = excluded.deleted "
                    "WHERE excluded.version > orders.version", row)


def drain(old, new, apply, position):
    for seq, *row in old.execute("SELECT * FROM outbox WHERE seq > ? ORDER BY seq", (position,)).fetchall():
        apply(new, tuple(row))
        position = seq
    return position


def migrate(apply, page=3):
    old, new = make_stores()
    position, last_id = 0, 0
    while True:
        rows = old.execute("SELECT * FROM orders WHERE id > ? ORDER BY id LIMIT ?", (last_id, page)).fetchall()
        if not rows:
            break
        if last_id == 0:                         # live traffic lands between read and write
            live_write(old, 2, "shipped")
            live_write(old, 3, "cancelled", deleted=1)
            position = drain(old, new, apply, position)
        for row in rows:
            apply(new, row)
        last_id = rows[-1][0]
    drain(old, new, apply, position)
    return visible(old), visible(new)


def visible(db):
    return dict(db.execute("SELECT id, status FROM orders WHERE deleted = 0"))


if __name__ == "__main__":
    for apply in (apply_blind, apply_versioned):
        old, new = migrate(apply)
        wrong = {i: (old.get(i), new.get(i)) for i in old.keys() | new.keys() if old.get(i) != new.get(i)}
        print(apply.__name__, "mismatches (old, new):", wrong)
    assert old == new
```

The output:

```
  apply_blind mismatches (old, new): {2: ('shipped', 'placed'), 3: (None, 'placed')}
  apply_versioned mismatches (old, new): {}
```

The blind version made two kinds of damage. Order 2 lost an update. Order 3 came back from the dead, because the delete left no
trace for the late write to lose against. The fix needs both parts: the version comparison and the tombstone. Remove
tombstones only after the backfill has finished and the change stream has passed the last backfilled position.

Three details matter in production:

- **The version must come from the authority.** Use a row version, or the source log position. A wall clock on several writers can go
  backwards. See [Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md).
- **A table without a version column needs one first.** That is an expand step in the old schema.
- **The backfill must yield.** Watch replication lag and latency on the old store, and slow down when they rise.
  [The 10 TB table migration](../../database/case_studies/design_10tb_table_migration/design_10tb_table_migration.md) builds that throttle.

### 6.2 Shadow reads and the evidence they give

A shadow read sends the same query to both stores, returns the old answer and records whether they agree.

```python
import random
from collections import Counter

IGNORED = {"served_by"}                          # differs by design, never a mismatch


def same(a, b):
    strip = lambda r: None if r is None else {k: v for k, v in r.items() if k not in IGNORED}
    return strip(a) == strip(b)


class ShadowReader:
    def __init__(self, old, new, sample, rng=random.random):
        self.old, self.new, self.sample, self.rng = old, new, sample, rng
        self.seen = Counter()

    def read(self, key):
        served = self.old(key)
        if self.rng() < self.sample:             # production runs this part off the request path
            self.seen[self.verdict(key, served)] += 1
        return served                            # the caller always gets the old store's answer

    def verdict(self, key, served):
        try:
            shadow = self.new(key)
        except Exception:
            return "error"
        if same(served, shadow):
            return "match"
        # A write can land between the two reads. Read the old store again before blaming the new one.
        return "mismatch" if same(served, self.old(key)) else "raced"

    def may_cut_over(self, max_mismatch_rate):
        """Rule of three: zero mismatches in n gives a 95% upper bound of about 3 / n."""
        compared = self.seen["match"] + self.seen["mismatch"]
        clean = self.seen["mismatch"] == 0 and self.seen["error"] == 0
        return clean and compared > 0 and 3 / compared <= max_mismatch_rate


if __name__ == "__main__":
    old = {i: {"total": i * 10, "served_by": "old"} for i in range(1_000)}
    new = {i: {"total": i * 10, "served_by": "new"} for i in range(1_000)}

    reader = ShadowReader(old.get, new.get, sample=1.0)
    assert not reader.may_cut_over(1e-2)         # no data is not a pass
    for i in range(1_000):
        reader.read(i)
    assert reader.may_cut_over(1e-2) and not reader.may_cut_over(1e-4)

    new[7]["total"] = 71
    assert reader.read(7)["total"] == 70         # the user never sees the bad row
    assert not reader.may_cut_over(1e-2)
    print(dict(reader.seen))
```

Four rules are in that code:

- **The user always gets the old answer.** An error or a slow response in the new store changes a counter and nothing else.
- **A race is not a mismatch.** The comparator reads the old store again. If the old value changed in between, the sample is excluded.
- **Expected differences are listed by name.** Remove each ignored field before cutover, or accept in writing that it differs.
- **No data is not a pass.** The gate needs enough comparisons for the claim it makes.

How many comparisons are enough? With zero mismatches in `n` independent samples, the 95% upper bound on the true rate is about `3 / n`:

```
  claim to support            comparisons needed     time at 20 samples per second
  ------------------------    ------------------     -----------------------------
  under 1 in 10,000                 30,000                    25 minutes
  under 1 in 1,000,000           3,000,000                    42 hours
```

Twenty samples per second is a 1% sample of 2,000 reads per second. Live reads repeat hot keys, so they are not independent
samples of the table. Add range checksums for the rows that nobody reads.

Shadow only reads. Do not run a write twice to compare it, unless the second run goes to an isolated store and calls no outside
service. A shadowed "send email" sends a second email.

### 6.3 Backfill time

A backfill finishes only if it copies faster than the source changes, and only if the old store can bear it.

```
  Illustrative table: 4 billion rows, 2 TB, 2,000 writes per second
  Copy rate that keeps old-store latency within target: 20,000 rows per second

  copy time        = 4,000,000,000 / 20,000        = 200,000 s = 55.6 hours
  changes captured = 2,000 x 200,000               = 400 million
  catch-up         = 400,000,000 / (10,000 - 2,000) = 50,000 s  = 13.9 hours
                     at an apply rate of 10,000 per second, with writes still arriving
```

The catch-up line applies when changes queue until the copy is complete. With a versioned apply, both can run at the same time and the
queue stays short. Check that the change log is retained for longer than the whole copy. If it expires at 48 hours, this
backfill must start again.

### 6.4 The write pause at cutover

A fenced cutover pauses writes while the last changes drain:

```
  pause = queued changes / apply rate + checks and flip

  lag 5 s at 2,000 writes/s    = 10,000 queued   / 10,000 per second = 1 s   + 2 s = 3 s
  lag 10 min at 2,000 writes/s = 1,200,000 queued / 10,000 per second = 120 s + 2 s = 2 min
```

The lag at the start sets the pause, so make low lag an entry condition. A pause of three seconds can hide behind client retries
with idempotency keys. A pause of two minutes is a visible outage.

The fence must be in the store or in a component that every writer uses. A flag in the application is not enough, because one
server with a stale flag keeps writing to the old store. Revoke the write permission of the application's database role, or have the
store reject an old epoch. [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md) covers
fencing tokens.

### 6.5 Rollback by state

| State | Authority | Rollback action | Data at risk |
|---|---|---|---|
| Capture, backfill | Old | Stop the pipeline | None |
| Shadow reads | Old | Set the sample to zero | None |
| Reads from new | Old | Point reads back | None. Users may see a small lag change. |
| Writes on new, reverse sync on | New | Fence new, drain to old, flip | None if the reverse queue drains |
| Writes on new, no reverse sync | New | Repair by hand | Every write since the cutover |
| Old deleted | New | Restore from backup | Everything after the backup |

The fifth row is the trap. A plan that says "we can switch back" without a reverse sync is in that row from the first write.

Rehearse the reverse direction before the cutover. The new schema may hold values that the old one cannot store. For example,
an order with two addresses does not fit a table with one. Block such features until the old system is gone.

### 6.6 Moving the clients

Data and traffic have an owner. Clients often do not. Find them from evidence: access logs, database logins and consumer groups.
Then give each a date. Finish with a planned short outage of the old interface, sometimes called a brownout. The callers that
nobody listed will announce themselves while you can still turn it back on.

---

## 7. Real-World Examples

- **Stripe, subscriptions (2017).** Stripe moved hundreds of millions of subscription objects between tables with four phases: dual
  write, change reads, change writes, remove old data. It ran the backfill from snapshots in Hadoop to spare production
  databases, and compared reads with GitHub's Scientist library. Source: [Online migrations at scale](https://stripe.com/blog/online-migrations).
- **GitHub, merge rewrite (2015).** GitHub ran a new merge implementation beside the old one, starting at 1% of requests. It ended
  with 24 hours at 100% and no mismatches, over tens of millions of merges. The comparison also found two serious bugs in
  the **old** path. Source: [Move Fast and Fix Things](https://blog.github.com/engineering/engineering-principles/move-fast/).
- **Notion, sharding Postgres (2021).** Notion captured writes in an audit log and used a catch-up script. The backfill took about
  three days on a 96-CPU instance and skipped rows with newer versions. Dark reads compared both stores. Different people wrote
  the migration and the verification. The switch took about five minutes of planned downtime. A reverse log was ready and was not
  needed. Source: [Notion](https://www.notion.com/blog/sharding-postgres-at-notion).
- **Shopify, extracting from the Shop model (2020).** A seven-step strangler fig moved settings out of a class of over 3,000 lines:
  interface, callers, new table, dual writes, backfill, reads, removal. Source: [Shopify Engineering](https://shopify.engineering/refactoring-legacy-code-strangler-fig-pattern).
- **Meta, batch to streaming (2026).** Meta uses three phases: shadow, reverse shadow and cleanup. After cutover the original keeps
  running for at least a week. Its checks report "no verdict" when there is too little data, so an empty comparison cannot
  pass. Source: [Engineering at Meta](https://engineering.fb.com/2026/12/14/data-infrastructure/from-batch-to-streaming-reusing-a-migration-methodology-at-meta-scale/).

---

## 8. Tradeoffs

| Dimension | Big bang | Strangler fig with online data move |
|---|---|---|
| Calendar time | Short if it works | Months |
| Period with two systems | Hours | Weeks to years |
| Failure size | All users | One route, tenant group or percentage |
| Transitional code | Little | Proxy, sync, comparator, flags |
| Run cost during the move | About one system | Close to two systems plus the pipeline |
| Main risk | One night goes wrong | The project never finishes |

| Decision | Option A | Option B | Choose A when |
|---|---|---|---|
| Change source | Outbox | Change data capture | You own all writers |
| Write pause | Fenced, seconds of pause | Per-entity cutover, no global pause | Clients retry safely |
| Copy method | Snapshot plus stream | Lazy copy | You need an end date |
| Rewrite scope | Same behaviour first | Improve during the move | Almost always. Two changes at once make mismatches unreadable. |

---

## 9. When to Use / When NOT to Use

**Use an incremental online migration when:**

- The system cannot stop for the length of a full copy plus checks.
- The old system has behaviour that nobody has written down. Comparison finds it.
- You can create a seam in front of it.
- The move takes longer than one release cycle, so the business needs value on the way.

**Use a single planned window when:**

- The data copies in minutes and the business accepts a pause. A two-hour window on a Sunday is cheaper than three months of dual writes.
- The systems are so entangled that no seam exists, and you can rehearse the full move several times with production data.

**Do not migrate when:**

- The only reason is that the technology is old. Name the cost that it causes, and compare it with the cost of the move.
- One index, one extracted module or one version upgrade removes the pain.
- Nobody will fund the last 20%. Two permanent systems are worse than one old one.
- The team plans to redesign the product at the same time. Split the two projects.

---

## 10. Common Pitfalls

**1. A single-event migration without enough evidence.** TSB, a UK bank, moved its corporate and customer data to a new
platform in April 2018. All branches and a significant share of its 5.2 million customers were affected. Normal service returned
only in December 2018. The bank paid £32.7 million in redress, and regulators
[fined it £48.65 million](https://www.bankofengland.co.uk/news/2022/december/tsb-fined-for-operational-resilience-failings)
for failures in planning, governance and supplier risk. Press coverage of the independent
Slaughter and May review [pinned the failure on the "big bang" approach](https://www.itpro.com/business-strategy/digital-transformation/354155/tsbs-it-disaster-pinned-on-big-bang-approach-to). *Fix:* move customers in groups, and make the size of each group depend on evidence from the last one.

**2. Two stores that both accepted writes.** On October 21, 2018, GitHub lost the link between two sites for 43 seconds. Automation
promoted databases on the other coast. The old side held writes that had not replicated, 954 of them on one busy cluster, and the new
side then took about 40 minutes of writes. Neither side was complete, so failing back was unsafe. Service was
[degraded for 24 hours and 11 minutes](https://blog.github.com/news-insights/company-news/oct21-post-incident-analysis/). This was a
failover and not a migration, but an unfenced cutover creates the same state. *Fix:* fence the old authority before the new one accepts
a write.

**3. Old code left in place, then woken up.** Knight Capital reused a flag that had once started an old order routine called Power Peg. The
routine was unused since 2003 but never deleted. On August 1, 2012, one of eight servers still ran the old code. In 45 minutes it sent
orders that led to over 4 million executions and a loss of over $460 million. During the incident, staff removed the **new** code from the
other seven servers, which made those run Power Peg too. Source: [SEC order 34-70694](https://www.sec.gov/files/litigation/admin/2013/34-70694.pdf).
*Fix:* delete retired paths, never reuse a flag, check that every server runs the same version, and rehearse the rollback.

**4. A backfill that starts before change capture (illustrative).** A team copied 300 million rows in nine hours and then turned on
dual writes. Every row updated in those nine hours was stale. At 400 updates per second, that is up to 13 million rows. *Fix:* start
capture first, prove that it works, then copy.

**5. The comparison that passed because it was empty (illustrative).** A comparator timed out on the new store and skipped the sample.
The dashboard showed a mismatch rate of zero for a week. The real comparison count was also zero. After cutover, 4% of reads failed for
50 minutes. *Fix:* count errors as failures, and require a minimum number of comparisons.

**6. The migration that stopped at 80% (illustrative).** A team moved the 12 easiest of 15 services in seven months and was then
reassigned. The last three kept the old database, the sync pipeline and an on-call rotation alive for two years, at $18,000 per month, which
is $432,000. *Fix:* move one hard piece early, and count the project as done only when the old system is deleted.

**7. A silent writer (illustrative).** A finance script updated the old database directly every month. After the cutover its changes went to a
store that nobody read, and 2,100 refunds were missing at month end. *Fix:* list writers from database logins, and revoke write access at
the cutover so that a forgotten writer fails loudly.

---

## 11. Technologies & Tools

| Need | Tools | Note |
|---|---|---|
| Intercept traffic | Envoy, NGINX, an API gateway | Route by path, header or tenant |
| Capture changes | Debezium, AWS DMS, PostgreSQL logical replication | Check log retention against the copy time |
| Compare results | GitHub Scientist (Ruby) and its ports in other languages | Reads only. The library warns against wrapping writes. |
| Control the percentage | OpenFeature with a flag service | Key on a stable id, so a user stays on one side |
| Large copy | Spark, or a chunked worker | Read from a snapshot or replica if you can |
| Move shards | Vitess `MoveTables` and `Reshard` | Compares with `VDiff`, and starts reverse replication when writes switch |
| Drive the steps | Temporal, or a runbook with a checklist | The state must survive a restart |

---

## 12. Interview Questions with Answers

**Q: How do you migrate a live system to a new data store with no data loss?**
**Short:** Capture changes, backfill history, compare with shadow reads, move reads, fence and move writes, keep a reverse sync, then delete.

Run it as a sequence in which one store is the authority at every step. Start change capture on the old store, then backfill history into the new one with version-guarded writes. Compare live reads and range checksums. Move reads by percentage. Then fence writes on the old store, drain the last changes and let the new store accept writes. Keep a reverse sync until you trust the new system, and only then delete the old one.

**Q: What is wrong with writing to both databases from application code?**
**Short:** The two writes are not atomic, so a crash or timeout between them leaves the stores different and nothing records that it happened.

The application can fail between the two calls, and then one store has the write and the other does not. Two processes can also reach the stores in opposite orders, so the final values differ even when no call fails. Record the change in the same transaction as the write, with an outbox or the database log, and apply it to the second store from there. If you must write twice in code, add a repair job and keep one store as the authority.

**Q: Why must change capture start before the backfill?**
**Short:** Any row changed after it was copied and before capture starts is stale in the new store, and nothing will correct it.

Starting capture first closes the gap between the copy and the stream. A row that changes during the copy is then also in the change stream, so the newer value arrives eventually. The price is that old and new values can arrive in either order. The target handles that by comparing versions and keeping the higher one. Also check that the change log is retained for longer than the backfill takes.

**Q: How can a backfill overwrite newer data, and how do you prevent it?**
**Short:** It reads a row, a live update lands, then it writes the old copy; prevent it by accepting a row only if its version is higher.

The backfill holds rows in memory between its read and its write, and live traffic does not wait. An unconditional write then replaces a newer value with an older one. Use an upsert with a condition on the version, and take the version from the source. Deletes need a tombstone with a version. Without it, the late write recreates the deleted row.

**Q: What makes a cutover reversible?**
**Short:** The old system must have every write the new one accepted, which needs a reverse sync running from the moment of the cutover.

Reversibility depends on the data in the old store, not on a flag. If the new system accepts writes and nothing copies them back, each minute adds records that a rollback would lose. Start a reverse sync at the cutover and monitor its lag as a production metric. To go back, fence the new store, drain the reverse queue and flip. Block features whose data the old schema cannot hold.

**Q: How do shadow reads work, and what do they not prove?**
**Short:** They run live queries on both stores, return the old answer and count differences; they say nothing about rows that nobody reads.

A shadow read sends a sampled query to the new store as well and compares the answers off the request path. It finds wrong values, missing hot rows and slow queries under real traffic. It does not cover cold rows, so add range counts or checksums. It does not test writes either. Treat timeouts as failures, exclude samples where the old value changed between the reads, and require a minimum count.

**Q: How many clean comparisons do you need before a cutover?**
**Short:** With zero mismatches in n samples, the 95% upper bound on the error rate is about 3/n, so one in a million needs 3 million.

Use the rule of three. Zero failures in 30,000 comparisons supports "under 1 in 10,000", and 3 million supports "under 1 in 1,000,000". At 20 samples per second the second claim takes about 42 hours. The rule assumes independent samples, and live traffic repeats hot keys, so stratify or add a scan. Also cover a full business cycle, because month-end code does not run on a Tuesday.

**Q: What is the strangler fig pattern and what does it need to work?**
**Short:** It replaces a system route by route behind an intercepting layer until the old one has no traffic; it needs a seam to intercept calls.

The strangler fig pattern puts a proxy or interface in front of the old system and moves one capability at a time. Each move is small and can be pointed back. It needs a seam where every call can be intercepted. HTTP routes are easy. Direct database connections, batch jobs and shared session state are the usual obstacles. It also needs a decision about data, since moved routes often still share tables with the old system.

**Q: When is a big-bang migration the right choice?**
**Short:** When the full copy and checks fit in an accepted window, the move is rehearsed on real data, and going back also fits in the window.

It is right for small systems with a real maintenance window. Dual writes, comparators and flags cost weeks of work, and a two-hour pause may cost nothing. The conditions are strict. You have rehearsed with production-sized data, the measured time leaves a margin, and the rollback also fits. Write down the time at which you turn back. The TSB case shows the result when a large single-event move lacks evidence.

**Q: Which goes first at cutover, reads or writes?**
**Short:** Usually reads, because the old store keeps authority and going back is only a routing change, as long as readers accept the sync lag.

Move reads first in most migrations. The old store still accepts all writes, so a problem in the new store is fixed by routing reads back. The cost is that reads from the new store lag behind writes, so a user may not see their own change. Send those users to the old store for a short time, or wait for the position of their write. Move writes only after reads run at 100% with normal latency.

**Q: How long is the write pause in a fenced cutover?**
**Short:** It equals the queued changes divided by the apply rate, plus the final checks, so start only when the lag is a few seconds.

The pause is the drain time plus the flip. With a 5-second lag at 2,000 writes per second and an apply rate of 10,000 per second, it is about 1 second plus checks. With a 10-minute lag it is about 2 minutes. Make low lag an entry condition and cancel if it rises. Clients should retry with an idempotency key, so the pause appears as slow requests and not as errors.

**Q: Why is a feature flag not enough to fence the old store?**
**Short:** One server with a stale flag can still write to the old store, so the store itself must refuse writes from the old epoch.

Flags reach servers at different times, and some writers never read the flag. A batch job or a paused process can write to the old store minutes later. Enforce the fence where the write lands. Revoke the write permission, make the store read-only, or check an epoch number on each write. Then a late writer gets an error, which you can see and fix.

**Q: How do you migrate a system whose behaviour nobody understands?**
**Short:** Run the new system in parallel on real inputs, compare outputs, and classify each difference as a new bug, an old bug or an accepted change.

Use the old system as the specification. Send real inputs to both, serve the old output and study the differences. Each one is a bug in the new system, a bug in the old one, or a behaviour that you choose to change. GitHub's merge rewrite found two serious bugs in the old path this way. Keep behaviour identical first and improve it after the cutover, or every difference needs an argument.

**Q: How do you shadow a write path safely?**
**Short:** Send the copy to an isolated store and stub every outside call, because running a real write twice repeats its side effects.

A write has effects, so it cannot simply run twice. Give the shadow an isolated store and replace payment, email and partner calls with recorders. Then compare the resulting rows and the recorded calls with the real ones. Another option is to write to both stores through one change stream and compare at read time. Label shadow traffic, so it stays out of metrics, billing and rate limits.

**Q: How do you order the pieces of a large migration?**
**Short:** Start with one small piece to prove the machinery, then take a hard piece early, so the largest risk appears while change is cheap.

Begin with a low-risk piece that uses the whole pipeline: proxy, sync, comparison and rollback. Next take one of the hardest pieces. Teams that leave every hard piece for last discover the blocking problem after the budget is spent. Weigh each piece by value, risk and coupling. Move data that is written together in one step, or you create a distributed transaction for the transition.

**Q: How do you stop a migration from stalling at 80%?**
**Short:** Define done as the old system deleted, fund that work from the start, publish the cost of running both, and block new use of the old one.

Make deletion the goal and not the launch. Publish one number that falls to zero, such as routes or tables left on the old system. Report the monthly cost of running both. Block new features on the old system, or the target moves away. Keep the team until the last piece is done. If the business will not fund the end, say so at the start, because two permanent systems are worse than one.

**Q: What do you do when a problem appears two days after the write cutover?**
**Short:** Check whether the old store is still in sync; if so, fence and flip back, and if not, fix forward and repair data from the change log.

Look at the reverse sync first. If it is healthy, a rollback is a fence, a drain and a flip, and you decide by the impact on users. If there is no reverse sync, going back loses two days of writes, so fix forward. Limit the damage with a flag on the faulty feature, and repair affected rows from the change log. Set the rule for this before the cutover: which symptom causes a rollback, and who decides.

---

## 13. Best Practices

- Write the state table before the design: authority, read source and way back for each step.
- Start capture, then copy. Use one versioned apply function for both.
- Keep tombstones until the backfill and the stream have passed them.
- Let different people write the migration and the verification.
- Set the gate in advance: mismatch rate, minimum comparisons, lag, latency and a full business cycle.
- Fence in the store. Then test the fence with a writer that ignores the flag.
- Rehearse the rollback in production on one small tenant.
- Change one thing at a time. Move first, improve later.
- Monitor the reverse sync as strictly as the forward one, and give it an end date.
- Delete old code, flags, credentials, dashboards and data. Record the date on which the last one went.

---

## 14. Case Study

### Moving the orders service out of a shared database (illustrative)

**Problem.** A retailer keeps orders in a shared PostgreSQL database with nine other domains. The table has 4 billion rows and takes
2,000 writes per second. Index maintenance on it now slows checkout. The team wants a separate, sharded orders store. The limits are no
lost order, at most 5 seconds of write pause, and a way back for 14 days.

**Architecture.** The service writes the order and an outbox row in one transaction. A worker applies outbox rows to the new store. The
backfill uses the same apply function. A router in the service holds the read percentage and the write epoch for each customer group.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    api([Orders API]) --> router{"Router<br/>by group, epoch"}
    router -->|not moved| old[(Shared<br/>database)]
    router -->|moved| new[(Orders<br/>shards)]
    old -->|outbox| fwd(Forward<br/>apply)
    fwd --> new
    new -->|outbox| rev(Reverse<br/>apply)
    rev --> old
    old --> rpt(Reports and<br/>old readers)

    class api io
    class router,fwd,rev mathOp
    class old frozen
    class new train
    class rpt base
```

Each customer group has one authority at a time, so the two arrows between the stores never carry the same group. The reverse path
also keeps the old reports correct while they move.

**Schedule and gates.**

| Week | Step | Gate to continue |
|---|---|---|
| 1 to 2 | Add the version column and the outbox | Outbox count equals write count for 7 days |
| 3 | Backfill at 20,000 rows per second, 56 hours | Range counts equal, lag under 5 s |
| 4 to 5 | Shadow reads at 1% | 3 million comparisons, no unexplained mismatch |
| 6 | Reads from new: 1%, 10%, 50%, 100% | 99th percentile latency no worse than before |
| 7 | Write cutover for employees, then 1% of customers | Pause under 5 s, rollback rehearsed on this group |
| 8 to 9 | Write cutover for the remaining groups | Reverse lag under 5 s |
| 11 | Stop reverse sync after 14 days, move the last reports | No login except the migration role |
| 12 | Drop the old table | Final backup restored in a test |

**What went wrong.** The shadow phase found that 0.3% of orders differed in the total. The old code rounded tax per line, and the new code
rounded per order. The team copied the old behaviour, and opened a separate change to discuss the rule. A second problem appeared in week
7. A nightly job updated order status with its own login. The revoked permission made it fail on the first night, for 1% of
customers. The job was then moved to the API.

**Decisions and alternatives.**

- **Outbox against change data capture.** The team owned every known writer, so it chose the outbox. Change capture would have included
  the nightly job, and that was its strongest argument.
- **Groups against one global cutover.** Groups need a router and two sync directions. They limited both faults to a small set of customers.
- **14 days of reverse sync.** The dates are chosen so that they cover two weekly cycles and a month-end run, at the cost of running both stores.

**Discussion questions:**

1. An order moves from a customer in a migrated group to one in a group that has not moved. Which store decides?
2. The new store must hold split shipments, which the old schema cannot represent. When can you release the feature?
3. The reverse sync fails for six hours on day 3. Do you still have a way back?

---

**Related pages:** [Monolith to Polyglot Migration](../../database/case_studies/design_monolith_to_polyglot_migration/design_monolith_to_polyglot_migration.md)
works through a data split. [Microservices Migration](../../backend/case_studies/design_microservices_migration/design_microservices_migration.md)
works through service extraction. [Zero-Downtime Infrastructure Migration](../../devops/case_studies/design_zero_downtime_infra_migration.md)
works through a data-centre exit. [Sync and Conflict Resolution](../sync_and_conflict_resolution/sync_and_conflict_resolution.md) covers
systems in which several writers are permitted for good.
