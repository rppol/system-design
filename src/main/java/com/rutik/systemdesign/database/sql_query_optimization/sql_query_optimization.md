# SQL Query Optimization

> **See also:** [Query Execution and Join Algorithms](../query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) (Volcano vs vectorized execution, nested-loop, sort-merge and hash joins, spills and memory grants).

## 1. Concept Overview

SQL query optimization is the practice of making database queries execute faster by choosing better execution plans, improving data access patterns, and restructuring queries to match what the query planner can efficiently handle. The goal: transform O(n) sequential scans into O(log n) index lookups, eliminate redundant I/O, and push work down to the database rather than the application.

---

## 2. Intuition

The query planner is a cost estimator, not a mind reader. It uses statistics to estimate row counts and chooses the plan with the lowest estimated cost. When estimates are wrong (stale statistics, non-uniform distributions), plans are wrong. Understanding the plan lets you guide the optimizer.

- **Key insight**: The biggest wins come from eliminating N+1 queries (application-level), adding covering indexes (eliminate heap fetches), and fixing keyset pagination (eliminate O(n) OFFSET scans). Micro-optimizations rarely matter if these fundamentals are wrong.

---

## 3. Core Principles

### Reading EXPLAIN ANALYZE

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT u.name, COUNT(o.id) AS order_count
FROM users u
LEFT JOIN orders o ON u.id = o.user_id
WHERE u.created_at > '2024-01-01'
GROUP BY u.id, u.name
ORDER BY order_count DESC
LIMIT 10;

-- Example output:
Limit  (cost=12500..12500 rows=10 width=36) (actual time=450.2..450.2 rows=10 loops=1)
  ->  Sort  (cost=12500..12600 rows=40000 width=36) (actual time=450.1..450.2 rows=10 loops=1)
        Sort Key: (count(o.id)) DESC
        Sort Method: top-N heapsort  Memory: 25kB
        ->  HashAggregate  (cost=10000..11000 rows=40000 width=36) (actual time=380.0..420.0 rows=40000 loops=1)
              ->  Hash Right Join  (cost=500..8000 rows=200000 width=20) (actual time=10.0..300.0 rows=200000 loops=1)
                    Hash Cond: (o.user_id = u.id)
                    ->  Seq Scan on orders o  (cost=0..5000 rows=200000 width=8) (actual time=0.05..100.0 rows=200000 loops=1)
                    ->  Hash  (cost=400..400 rows=40000 width=12) (actual time=9.0..9.0 rows=40000 loops=1)
                          ->  Seq Scan on users u  (cost=0..400 rows=40000 width=12) (actual time=0.05..6.0 rows=40000 loops=1)
                                Filter: (created_at > '2024-01-01')
                                Rows Removed by Filter: 5000

-- Key numbers:
-- cost=first_row..total (in planner cost units, not ms)
-- actual time=startup_ms..total_ms
-- rows=actual  (vs cost= estimate — mismatch means bad stats)
-- loops=N means this node executed N times (common in nested loop inner side)
-- "Hash RIGHT Join" for a LEFT JOIN is not a typo: the planner put the small
--   side (users) in the hash table and streamed the big side (orders) past it,
--   which flips which input is "outer" and so flips the reported join direction
-- Buffers: shared hit=N (buffer pool) read=N (disk)
```

PostgreSQL 18 prints the `Buffers:` lines on every `EXPLAIN ANALYZE`, so `BUFFERS` only needs spelling out on PG17 and older. PostgreSQL 19 adds `EXPLAIN (ANALYZE, IO)`, which reports per scan node the prefetch distance, the number and average size of I/O requests, and the I/O waits. Use it to tell whether a slow scan is waiting on storage or on CPU; `auto_explain.log_io` logs the same data for slow queries.

---

## 4. Types / Architectures / Strategies

### Join Algorithms

**Nested Loop Join**: For each row in outer table, scan inner table (ideally via index).

```
FOR each outer_row IN outer_table:
    FOR each inner_row in index_scan(inner_table, outer_row.join_key):
        emit(outer_row, inner_row)
```

Best when: outer table is small (< ~1000 rows) AND inner table has an index on join column. Cost: O(outer_rows × inner_index_lookup_cost). Terrible without inner index.

**Hash Join**: Build a hash table from the smaller table, probe with the larger.

```
hash_table = {}
FOR each build_row IN smaller_table:
    hash_table[build_row.join_key].append(build_row)
FOR each probe_row IN larger_table:
    emit(probe_row, hash_table[probe_row.join_key])
```

Best when: both tables are large, no useful index, result needs many rows from both. Memory: `work_mem` x `hash_mem_multiplier` (4MB x 2 = 8MB by default in PostgreSQL). If hash table spills to disk, performance degrades significantly.

**Merge Join**: Both inputs sorted on join key, merge in one pass.

```
sorted_outer = sort(outer_table, join_key)  -- or use existing index order
sorted_inner = sort(inner_table, join_key)
merge(sorted_outer, sorted_inner)
```

Best when: both inputs are already sorted (index scan output), or sort is cheap. CPU efficient, minimal memory.

**What the formula is telling you.** The three join costs have three different *shapes*, and that
is the only thing you need to remember: nested loop is `outer_rows x lookup_cost` (grows with the
outer row count), hash join is `pages(A) + pages(B)` (grows with table size but is scanned once
each), merge join is `n log n` sorting plus one linear pass. Because one shape is per-row and the
others are per-table, they always cross at a specific outer-row count — which you can compute.

| Symbol | What it is |
|--------|------------|
| `outer_rows` | Rows the outer (driving) side feeds into the join, after its own filters |
| `lookup_cost` | Pages touched per inner index probe. About 4 for a height-4 B+tree |
| `pages(T)` | `rows(T) / rows_per_page` — sequential pages a full scan of `T` reads |
| build side | The smaller input a hash join loads into memory. Must fit in `work_mem` x `hash_mem_multiplier` |
| probe side | The larger input streamed past the hash table, one pass, no memory held |

**Walk one example.** The exact tables from the `EXPLAIN ANALYZE` output above — `users` at
40,000 rows / 400 pages, `orders` at 200,000 rows / 5,000 pages:

```
  NESTED LOOP  (users outer, index on orders.user_id)
    scan users        :       400 pages
    inner probes      : 40,000 x 4  = 160,000 pages
    total             : 160,400 pages

  HASH JOIN  (build on users, probe with orders)
    scan users        :       400 pages
    scan orders       :     5,000 pages
    total             :     5,400 pages

    160,400 / 5,400 = 29.7x  -> the planner picks the hash join. Correctly.
```

Now shrink the outer side and watch it flip:

```
  outer_rows      nested loop pages      hash join pages     winner
       100        400 + 100x4 =   800         5,400          nested loop
     1,000        400 + 1,000x4 = 4,400       5,400          nested loop
     1,250        400 + 1,250x4 = 5,400       5,400          exact tie
     1,500        400 + 1,500x4 = 6,400       5,400          hash join
    40,000        160,400                     5,400          hash join

  crossover: both plans pay the 400-page outer scan, so it cancels --
             outer_rows = pages(orders) / lookup_cost = 5,000 / 4 = 1,250 rows
```

That 1,250 is where the quoted heuristic "nested loop when outer is under ~1,000 rows" comes
from. It is not a magic constant — it is `pages(inner_table) / lookup_cost`, so it moves whenever
the inner table grows or the index gets deeper. Double the `orders` table and the crossover
roughly doubles too.

**Why merge join exists at all.** Its sort term is the expensive part:
`200,000 x log2(200,000) = 3,521,928` comparisons for `orders` alone. Pay that and merge join
loses to hash join almost always. But if *both* inputs already arrive sorted — an index scan on
the join key on each side — the sort cost is zero and merge join becomes a single linear pass
with no hash table and no `work_mem` exposure at all. That is the entire condition for choosing
it, which is why the planner picks it far less often than the other two.

The three algorithms are not interchangeable — the planner routes to whichever fits the join's size and sort profile, and a hash join that outgrows `work_mem` x `hash_mem_multiplier` degrades into slow, multi-batch disk spilling:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["Join needed"]) --> Pick{"Which access<br/>pattern fits?"}
    Pick -->|"outer under ~1,000 rows<br/>+ inner indexed"| NL["Nested Loop<br/>O(outer × index lookup)"]
    Pick -->|"both already sorted<br/>on join key"| MJ["Merge Join<br/>CPU-efficient, low memory"]
    Pick -->|"both large, unsorted,<br/>no useful index"| HJ["Hash Join<br/>build + probe in memory"]
    HJ -.->|"build side exceeds work_mem<br/>x hash_mem_multiplier<br/>(8MB by default)"| Spill["Batched to disk<br/>(Batches: N, much slower)"]

    class Start req
    class Pick mathOp
    class NL,MJ,HJ train
    class Spill lossN
```

### CBO Statistics

The cost-based optimizer (CBO) estimates rows using:
- `pg_statistic`: per-column histograms (100 buckets default), most-common values (MCVs) with frequencies, n_distinct, correlation
- `pg_class.reltuples`: estimated total rows

```sql
-- Check statistics quality:
SELECT attname, n_distinct, correlation
FROM pg_stats
WHERE tablename = 'orders' AND attname = 'customer_id';
-- n_distinct: negative = fraction of total rows that are distinct
--             positive = absolute count
-- correlation: 1.0 = perfectly correlated with physical order (good for range scans)
--              0.0 = random (range scans have random I/O, planner prefers bitmap scan)
--             -1.0 = reverse order

-- Improve statistics resolution:
ALTER TABLE orders ALTER COLUMN customer_id SET STATISTICS 500; -- More histogram buckets
ANALYZE orders;
```

**In plain terms.** Every `rows=` you see in an `EXPLAIN` plan comes from one formula:
`rows = rows(A) x rows(B) / max(n_distinct_A, n_distinct_B)`. Read it as "the bigger key space
wins" — the side with more distinct values sets how finely the join splits. `n_distinct` is a
*single sampled number*, so the whole plan hangs off one statistic, and that is exactly why
Section 2 calls the planner a cost estimator rather than a mind reader.

| Symbol | What it is |
|--------|------------|
| `rows(A)`, `rows(B)` | Estimated input rows on each side, after each side's own filters |
| `n_distinct` | Distinct values in the join column. Sampled by `ANALYZE`, not counted exactly |
| `max(...)` | The larger key space. Divides the cross product down to the real join size |
| `1 / max(...)` | Join selectivity — the fraction of all possible pairs that actually match |
| `SET STATISTICS n` | Histogram buckets, default 100. More buckets = better `n_distinct` and MCVs |

**Walk one example.** Reproduce the `rows=200000` on the `Hash Right Join` node above:

```
  rows(users after filter) = 40,000       n_distinct(users.id)       = 40,000  (unique)
  rows(orders)             = 200,000      n_distinct(orders.user_id) = 40,000

  selectivity = 1 / max(40,000, 40,000) = 1 / 40,000

  rows = 40,000 x 200,000 / 40,000 = 200,000     <- matches the plan exactly
```

Now break one statistic and watch the plan follow it off a cliff:

```
  stale ANALYZE reports n_distinct(orders.user_id) = 400,000   (10x too high)

  rows = 40,000 x 200,000 / 400,000 = 20,000     <- 10x UNDER-estimate

  Planner reasoning at 20,000 estimated rows:
    "small result, small outer side -> nested loop is cheap"
    actual outer rows delivered = 200,000
    actual probes = 200,000 x 4 = 800,000 pages, against 5,400 for a hash join
```

**Why estimation error compounds, not adds.** Each join multiplies its inputs, so an error in an
input propagates multiplicatively. A single join off by 10x makes a three-table join off by up to
`10 x 10 = 100x`. This is the mechanism behind Pitfall 5's rule of thumb — once `actual rows`
exceeds the `rows` estimate by more than 10x at any node, every node *above* it in the plan tree
was chosen on fiction, and re-running `ANALYZE` is a cheaper first move than rewriting the query.

### CTEs and the Optimization Fence

```sql
-- A CTE referenced exactly once, with no side effects and no RECURSIVE, is
-- INLINED: the planner folds it into the outer query and pushes predicates in.

WITH active_users AS (
    SELECT id, name FROM users WHERE status = 'active'
)
SELECT * FROM active_users WHERE id = 42;
-- Planner pushes "id = 42" inside → index scan, same plan as a subquery

-- The fence is now opt-IN, and it is a tool rather than a tax:
WITH active_users AS MATERIALIZED (
    SELECT id, name FROM users WHERE status = 'active'
)
SELECT * FROM active_users a1 JOIN active_users a2 ON ...;
-- MATERIALIZED forces one evaluation. Use it when the CTE is expensive and
-- referenced many times, or when it wraps a volatile function you must not
-- have re-executed per reference.

-- And opt-OUT, for the reverse case:
WITH recent AS NOT MATERIALIZED (SELECT ... FROM huge)
SELECT * FROM recent WHERE id = 42;
-- NOT MATERIALIZED forces inlining even when referenced more than once.
```

The one case that still fences automatically: a CTE referenced **more than once** is
materialized by default, so a predicate on the outer query will not reach inside it. If a
multiply-referenced CTE is scanning more than it should, `NOT MATERIALIZED` is the fix.

---

## 5. Architecture Diagrams

A troubleshooting decision tree for turning `EXPLAIN ANALYZE` symptoms into a concrete fix — each branch maps one observable symptom to its root cause and remedy.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start(["Is the query slow?"])
    Start --> Q1{"Seq Scan over<br/>millions of rows?"}
    Start --> Q2{"Correct index, but rows<br/>estimate far off actual?"}
    Start --> Q3{"N+1 pattern in<br/>ORM logs?"}
    Start --> Q4{"Large OFFSET<br/>over 10,000?"}
    Start --> Q5{"Hash Join<br/>spilling to disk?"}
    Start --> Q6{"Correct plan, just<br/>high data volume?"}

    Q1 -->|"yes"| F1["Missing/wrong index<br/>Fix: CREATE INDEX CONCURRENTLY"]
    Q2 -->|"yes"| F2["Stale statistics<br/>Fix: ANALYZE + SET STATISTICS 500"]
    Q3 -->|"yes"| F3["Fix: JOIN FETCH,<br/>includes, or DataLoader"]
    Q4 -->|"yes"| F4["Fix: keyset pagination<br/>(cursor-based)"]
    Q5 -->|"yes"| F5["Fix: raise work_mem<br/>for this session"]
    Q6 -->|"yes"| F6["Fix: partition, covering<br/>index, or denormalize"]

    class Start io
    class Q1,Q2,Q3,Q4,Q5,Q6 mathOp
    class F1,F2,F3,F4,F5,F6 train
```

---

## 6. How It Works — Detailed Mechanics

### Keyset Pagination vs OFFSET

```sql
-- OFFSET/LIMIT: O(n) problem
SELECT id, title, created_at FROM posts
ORDER BY created_at DESC
LIMIT 20 OFFSET 100000;
-- Database MUST fetch and discard 100,000 rows before returning 20
-- At page 1000: fetches 20,000 rows and discards 19,980 of them each time
-- Latency grows linearly with page number

-- Keyset pagination: O(log n) always
-- First page:
SELECT id, title, created_at FROM posts
ORDER BY created_at DESC, id DESC
LIMIT 20;
-- Returns last row: created_at='2024-07-01 10:00', id=9876

-- Next page (cursor = last seen values):
SELECT id, title, created_at FROM posts
WHERE (created_at, id) < ('2024-07-01 10:00', 9876)  -- Row-value comparison
ORDER BY created_at DESC, id DESC
LIMIT 20;
-- Index on (created_at DESC, id DESC) → O(log n) to find cursor position, O(1) per page
-- Latency is constant regardless of page depth

-- Index to support this:
CREATE INDEX idx_posts_cursor ON posts (created_at DESC, id DESC);
```

**Read it like this.** `OFFSET` is not a seek, it is a *count*. The engine has no way to jump to
row 100,000 — it must produce rows 1 through 100,000, throw them away, and then start returning
results. So the work per page is `(page_number - 1) x page_size + page_size`, while keyset pagination
does one `O(log n)` index descent and then reads exactly `page_size` rows, forever.

| Symbol | What it is |
|--------|------------|
| `page_size` | Rows per page, the `LIMIT`. 20 here |
| `page_number` | Which page is being requested. The multiplier `OFFSET` cannot escape |
| rows touched | `(page_number - 1) x page_size + page_size` for OFFSET; `page_size` for keyset |
| cursor | The last row's sort-key values, `(created_at, id)`. Replaces the counter with a seek |
| row-value compare | `(a, b) < (x, y)` — one index seek, not `a < x OR (a = x AND b < y)` |

**Walk one example.** The numbers behind the chart above, then the cost of a full crawl:

```
  page     OFFSET rows touched            keyset rows touched
     1     0      + 20 =      20                 20
   100     1,980  + 20 =   2,000                 20
 1,000     19,980 + 20 =  20,000                 20
 5,000     99,980 + 20 = 100,000                 20

  Reading ALL 1,000 pages in sequence:
    OFFSET : sum of 20p for p = 1..1,000 = 20 x 1,000 x 1,001 / 2 = 10,010,000 rows
    keyset : 1,000 x 20                                          =     20,000 rows

    10,010,000 / 20,000 = 500.5x more work for the identical output
```

The per-page cost is linear, so the cost of *paginating through the whole set* is quadratic —
`O(P^2)` in page count. This is why OFFSET pagination feels fine in testing (page 1-5) and melts
in production the moment a crawler or an export job walks to page 5,000.

**Why the cursor must include `id`.** Sorting on `created_at` alone is not a total order — two
posts sharing a timestamp have no defined relative position, so a page boundary landing between
them can repeat or skip rows on the next request. Appending the unique `id` makes the sort key
unique, which makes `(created_at, id) < (cursor_ts, cursor_id)` a well-defined seek point. Drop
`id` from either the ORDER BY or the index and the pagination silently loses rows under
concurrent inserts.

The gap compounds with depth: at page 1,000, OFFSET has already discarded 19,980 rows to serve one 20-row page, while keyset pagination touches roughly the same handful of rows no matter how deep the page:

```mermaid
xychart-beta
    title "Rows touched per page: OFFSET grows linearly, keyset stays flat"
    x-axis "Page number" [1, 1000, 2000, 3000, 4000, 5000]
    y-axis "Rows touched to build the page" 0 --> 100000
    line "OFFSET" [20, 20000, 40000, 60000, 80000, 100000]
    line "keyset" [20, 20, 20, 20, 20, 20]
```

<!-- clip offset-counts-keyset-seeks -->

### N+1 Detection and Fix

```java
// Broken (N+1): Hibernate/JPA
List<Order> orders = orderRepo.findByCustomerId(42L);
for (Order order : orders) {
    String productName = order.getProduct().getName(); // Fires a separate query per order!
}
// 1 query for orders + N queries for products = N+1

// Fix 1: JOIN FETCH
List<Order> orders = entityManager.createQuery(
    "SELECT DISTINCT o FROM Order o JOIN FETCH o.product WHERE o.customerId = :cid",
    Order.class).setParameter("cid", 42L).getResultList();
// 1 query with JOIN

// Fix 2: @EntityGraph
@EntityGraph(attributePaths = {"product", "customer"})
List<Order> findByCustomerId(Long customerId);

// Fix 3: Batch loading
@BatchSize(size = 100)  // Hibernate: load products in batches of 100
private Product product;
```

Detection: enable `spring.jpa.show-sql=true` or use Datadog APM with N+1 detection. Look for the same query repeated N times with different ID parameters.

**What it means.** N+1 is a latency problem, not a database problem. Total time is
`(1 + N) x round_trip`, and `round_trip` is dominated by network and statement overhead, not by
the work the database does. Each of those N queries may be a sub-millisecond indexed lookup and
the request still takes seconds — which is why "the queries are all fast" is the most misleading
observation in an N+1 investigation.

| Symbol | What it is |
|--------|------------|
| `N` | Rows in the parent result set. The loop count, entirely data-dependent |
| `round_trip` | Network latency + parse + plan + execute + result transfer for one query |
| `(1 + N) x rt` | N+1 total. Linear in the parent row count |
| `1 x rt_join` | JOIN FETCH total. One round trip, larger result payload |
| `@BatchSize(k)` | Middle ground: `1 + ceil(N/k)` round trips instead of `1 + N` |

**Walk one example.** The Django incident from Section 7 — 500 queries, 2.5s:

```
  round_trip = 2,500 ms / 500 queries = 5.0 ms per query

  N+1        : (1 + 499) x 5.0 ms   = 2,500 ms
  JOIN FETCH :  1 query, measured   =    50 ms
  speedup    : 2,500 / 50           =    50x

  Same query cost, different round-trip count:
    N =    10  ->  (1 + 10)  x 5.0 =    55 ms   feels fine in dev
    N =   100  ->  (1 + 100) x 5.0 =   505 ms   noticeable
    N =   500  ->  (1 + 500) x 5.0 = 2,505 ms   the production incident
    N = 5,000  ->  (1 + 5000) x 5.0 = 25 s      timeout

  With @BatchSize(size = 100) at N = 500:
    round trips = 1 + ceil(500 / 100) = 6
    total       = 6 x 5.0 ms = 30 ms
```

Note what the batch row buys: it does not remove a single row of database work, only 495 round
trips. That is also why the same code is fast on a developer laptop — a local socket has a
`round_trip` near 0.2 ms, so the identical N=500 loop costs 100 ms and never gets noticed until
the app runs across a network.

<!-- clip n-plus-one-round-trips -->

### Window Functions

```sql
-- Without window function: correlated subquery (O(n²))
SELECT id, customer_id, total,
    (SELECT SUM(total) FROM orders o2 WHERE o2.customer_id = o.customer_id
     AND o2.created_at <= o.created_at) AS running_total
FROM orders o;

-- With window function: single pass (O(n log n))
SELECT id, customer_id, total,
    SUM(total) OVER (PARTITION BY customer_id ORDER BY created_at ROWS UNBOUNDED PRECEDING) AS running_total,
    ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY total DESC) AS rank_by_total,
    LAG(total, 1) OVER (PARTITION BY customer_id ORDER BY created_at) AS prev_order_total,
    LEAD(total, 1) OVER (PARTITION BY customer_id ORDER BY created_at) AS next_order_total
FROM orders;
-- Window functions computed in one scan, massively more efficient

-- Top-N per group (efficient with window functions):
SELECT * FROM (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC) AS rn
    FROM products
) ranked WHERE rn <= 3;
-- Returns top 3 products per category
```

### Batch Inserts

```sql
-- Single row inserts: N network round trips
INSERT INTO events (user_id, type) VALUES (1, 'click');
INSERT INTO events (user_id, type) VALUES (2, 'view');
... × 10000 rows → 10000 network round trips

-- Multi-value INSERT: 1 network round trip
INSERT INTO events (user_id, type) VALUES
    (1, 'click'),
    (2, 'view'),
    ...; -- up to a few thousand rows per statement

-- COPY (PostgreSQL): fastest bulk load
-- NOTE: the data rows below are TAB-delimited. That is COPY's default text
-- format, not a formatting slip -- replacing the tabs with spaces makes the
-- load fail or read the spaces as part of the value.
COPY events (user_id, type) FROM stdin;
1	click
2	view
\.
-- COPY is 10-100x faster than INSERT for bulk loads
-- The win is entirely per-STATEMENT overhead removed: one parse, one plan, one
-- round trip for the whole stream instead of N of each. COPY does NOT skip
-- work per row -- CHECK constraints, NOT NULL, unique indexes, foreign keys and
-- row triggers all still fire, and a violation aborts the COPY mid-stream.

-- JDBC batch (Java):
PreparedStatement ps = conn.prepareStatement("INSERT INTO events VALUES (?, ?)");
for (Event e : events) {
    ps.setLong(1, e.userId);
    ps.setString(2, e.type);
    ps.addBatch();
    if (++count % 1000 == 0) ps.executeBatch(); // Flush every 1000 rows
}
ps.executeBatch();
```

---

## 7. Real-World Examples

- **Keyset pagination**: The X (formerly Twitter) API v2 pages timelines with `until_id` and `since_id`, the post ID of the last post seen, plus an opaque `pagination_token`. O(log n) regardless of how far back you scroll.
- **N+1 in production**: A Python/Django app making 500 queries per request — 1 for the order list + 499 for related data. Query time: 2.5s. After `select_related()`: 1 query, 50ms.
- **Statistics failure**: A SaaS app bulk-imported 50M new rows. Planner still thought the table had 500K rows (stats from before load). After ANALYZE: query plan changed from seq scan to index scan, latency dropped 10x.
- **work_mem too low**: A hash join query was spilling to disk (HashJoin node showing "Batches: 8"). Setting `SET work_mem = '512MB'` for the session: Batches dropped to 1, query time from 45s to 3s.

**Stated plainly.** `Batches: N` is a division you can do yourself: `N = build_side_bytes /
(work_mem x hash_mem_multiplier)`, rounded up to a power of two (the multiplier is 2 by default). `Batches: 1` means the hash table fit in memory and
nothing touched disk; anything above 1 means the engine partitioned *both* sides, wrote
`(N-1)/N` of each to temp files, and read them all back. The jump from 1 to 2 is where a query
changes character, not the jump from 8 to 16.

| Symbol | What it is |
|--------|------------|
| `work_mem` | Per-operation memory budget. Default 4 MB. One plan can use it many times over |
| build side | Smaller input, hashed into memory. Its size alone decides the batch count |
| probe side | Larger input, streamed. Never sized against `work_mem`, but spills alongside |
| `Batches: N` | Partitions the join was split into. `1` = fully in memory, no temp files |
| `(N-1)/N` | Fraction of each side written to temp files and read back |

**Walk one example.** A build side of 1,000,000 rows at 64 bytes per hash entry, probed by
10,000,000 rows, under the default `work_mem`:

```
  build side = 1,000,000 x 64 =  64,000,000 bytes =  61.0 MiB
  probe side = 10,000,000 x 64 = 640,000,000 bytes = 610.4 MiB

  AT work_mem = 4 MB, a hash grant of 4 x 2 = 8 MB
    batches      = ceil(61.0 / 8) = 8           <- the "Batches: 8" in the plan
    spilled      = (8-1)/8 = 87.5% of each side
    written      = 0.875 x (61.0 + 610.4) = 587.5 MiB
    read back    = 587.5 MiB
    extra disk I/O                          = 1,175.0 MiB

  AT work_mem = 512 MB, a hash grant of 1,024 MB
    batches      = ceil(61.0 / 1,024) = 1
    extra disk I/O                          = 0 MiB
```

1,175 MiB of temp-file traffic that did not need to exist — which is what 45s versus 3s buys.
Note the asymmetry worth remembering: the *build* side is what you must size `work_mem` against
(61.0 MiB here), but the *probe* side is what dominates the spill volume (610.4 MiB, 91% of it).
Sizing on the small number protects you from the big one.

**Why `work_mem` is not just "set it high".** As Section 9 notes, the budget is per *operation*,
not per query. This plan has a hash join and a sort; at `work_mem = 512MB` one session can hold
1.5 GB, and 100 concurrent sessions can request 150 GB. That is why the fix here is `SET work_mem`
for the one heavy session rather than an edit to `postgresql.conf`.

---

## 8. Tradeoffs

| Technique | Benefit | Cost |
|-----------|---------|------|
| Covering index | Eliminates heap fetches | Larger index, more write overhead |
| Keyset pagination | O(log n) vs O(n) | Less flexible (no random page access), requires cursor state |
| JOIN FETCH | Eliminates N+1 | May fetch too much data (Cartesian if multiple collections) |
| work_mem increase | Faster hash/sort | Memory pressure if many concurrent sessions × high work_mem |
| Partial index | Smaller, faster index | Only useful for constant filter conditions |
| Denormalization | Eliminate joins | Data duplication, update anomalies |
| Materialized views | Pre-computed aggregates | Stale if not refreshed; maintenance overhead |

---

## 9. When to Use / When NOT to Use

**Increase work_mem**: For a single heavy analytics session. Do not set globally to high values — each query can use N×work_mem (N = sort/hash operations in the plan), and at 100 concurrent sessions this exhausts RAM.

**Denormalization**: When join overhead is measured and proven to be the bottleneck, and consistency can be maintained via triggers or application logic. Do not denormalize prematurely.

**Materialized views**: For expensive aggregations needed by many queries. Refresh frequency depends on data freshness requirements. Do not use if data changes frequently and stale aggregates are unacceptable.

**Lateral joins**: For correlated top-N queries (e.g., top 3 products per category). Use `LATERAL` in PostgreSQL to reference outer query columns in a subquery FROM clause.

---

## 10. Common Pitfalls

**Pitfall 1: LIKE with leading wildcard prevents index use**
```sql
-- Cannot use index on (email):
SELECT * FROM users WHERE email LIKE '%@example.com';
-- Fix 1: pg_trgm extension + GIN trigram index (supports any LIKE)
CREATE EXTENSION pg_trgm;
CREATE INDEX idx_trgm_email ON users USING GIN (email gin_trgm_ops);
-- Now LIKE '%@example.com' uses index

-- Fix 2: Store domain separately and index it
ALTER TABLE users ADD COLUMN email_domain TEXT GENERATED ALWAYS AS (split_part(email, '@', 2)) STORED;
CREATE INDEX idx_email_domain ON users (email_domain);
```

**Pitfall 2: A cast on the COLUMN side breaks the index**
```sql
-- Table: sessions, column: user_id INTEGER, index on (user_id)

-- These are FINE. A quoted literal is not the problem people think it is:
SELECT * FROM sessions WHERE user_id = '42';   -- Index Scan. PostgreSQL resolves
                                               -- the unknown-type literal to integer
SELECT * FROM sessions WHERE user_id = 42;     -- Index Scan

-- These are NOT. The rule is: whenever the cast lands on the COLUMN, the index
-- on that column no longer matches the expression and is skipped:
SELECT * FROM sessions WHERE user_id::text = '42';  -- Seq Scan
SELECT * FROM sessions WHERE user_id = 42.0;        -- Seq Scan
-- The second is the one that bites in production: there is no integer = numeric
-- operator, so PostgreSQL promotes the COLUMN to numeric on every row. An ORM
-- binding a Python Decimal or a JSON number produces exactly this.

-- Fix 1: bind the parameter with the column's own type
SELECT * FROM sessions WHERE user_id = 42::integer;
-- Fix 2: if the expression is genuinely needed, index the expression
CREATE INDEX idx_sessions_user_id_text ON sessions ((user_id::text));
```
PostgreSQL is stricter than MySQL here, and the strictness is protective: comparing a
`text` column to a bare number is not a silent seq scan, it is `ERROR: operator does not
exist: text = integer`. MySQL instead coerces both sides to `DOUBLE` and quietly abandons
the index, so the same schema mistake fails loudly on one engine and invisibly on the other.

**Pitfall 3: EXISTS vs IN — different behavior with NULLs**
```sql
-- IN with subquery that can return NULLs:
SELECT * FROM orders WHERE customer_id NOT IN (SELECT id FROM customers WHERE vip = false);
-- If ANY row in subquery returns NULL, NOT IN returns 0 rows (SQL NULL semantics)

-- Fix: use NOT EXISTS (handles NULLs correctly)
SELECT * FROM orders o WHERE NOT EXISTS (
    SELECT 1 FROM customers c WHERE c.id = o.customer_id AND c.vip = false
);
```

PostgreSQL 19 plans `NOT IN` as an anti-join, the same plan as `NOT EXISTS`, when it can prove that neither the outer expression nor the subquery column is NULL (for example, both are `NOT NULL` columns). On PG18 and older, and on any nullable column in PG19, `NOT IN` stays a SubPlan and the NULL trap above still applies, so `NOT EXISTS` remains the safe default.

**Pitfall 4: statistics_target too low for a LONG-TAILED column**
The failure is not the dominant value — it is everything after the hundredth one. A `country`
column that is 99% `'US'` needs no tuning at all: `'US'` is the first entry in the
most-common-values list at the default `default_statistics_target = 100`, recorded at
frequency 0.989, and the planner correctly picks a seq scan for it and an index scan for the
rare codes. MCVs handle a spike; that is what they are for.

The real case is a column with thousands of distinct values whose frequencies decay — a
`tag`, `merchant_id`, `error_code`. Only the top 100 fit in the MCV list; every value below
the cut shares one flat "average of the remainder" estimate, so genuinely frequent values
just outside the top 100 are under-estimated and inherit nested-loop plans sized for a
handful of rows. Measured on an 809K-row table with 3,000 skewed tags:
```sql
-- default_statistics_target = 100  ->  100 MCVs stored
--   WHERE tag = 'tag150'   estimate 62 rows, actual 133   (2.1x low)

ALTER TABLE orders ALTER COLUMN tag SET STATISTICS 1000;
ANALYZE orders;
-- now 453 MCVs stored
--   WHERE tag = 'tag150'   estimate 154 rows, actual 133  (1.2x, plan is now right)
```
Raise the target on columns whose distinct count exceeds the MCV slots and whose frequencies
are uneven. Do not raise it on a column that is one value 99% of the time — there is nothing
there for the extra slots to learn, and every `ANALYZE` pays for them.

**Pitfall 5: Forgetting EXPLAIN ANALYZE uses real data**
EXPLAIN without ANALYZE shows estimated costs only. EXPLAIN ANALYZE actually executes the query. For slow queries: always use `EXPLAIN (ANALYZE, BUFFERS)`. Check: if `actual rows` >> `rows` estimate by >10x, statistics are stale.

**Pitfall 6: The same query, same data, two different plans — generic vs custom plans**
This is the plan flip that survives every check the other pitfalls suggest. Statistics are
fresh, the data has not changed, `EXPLAIN` in psql shows a perfect index scan — and the
application is slow anyway, because the application does not send the query the way psql does.

A prepared statement (which every ORM and every driver-level parameterised query creates) is
planned twice over its life. The first five executions get a **custom plan**: PostgreSQL
re-plans with the actual parameter values visible, so a selective value gets an index scan.
From the sixth execution it may switch to a **generic plan**, planned once with the parameters
unknown and reused thereafter, sized against *average* selectivity. It makes that switch only
when the generic plan's estimated cost is no worse than the average custom plan's — a decent
heuristic that fails exactly where it matters, on skewed columns where "average" describes no
real query.

The two plans are distinguishable at a glance by what appears in the `Index Cond`:

```sql
PREPARE q(text) AS SELECT count(*) FROM gp WHERE country = $1;

-- custom plan: the value was visible to the planner
--   Index Only Scan using gp_country_idx
--     Index Cond: (country = 'RARE'::text)

SET plan_cache_mode = force_generic_plan;
-- generic plan: the parameter is still a parameter, sized for the average
--   Parallel Index Only Scan using gp_country_idx
--     Index Cond: (country = $1)
```

A literal in `Index Cond` means custom; a bare `$1` means generic. Diagnose by running
`EXPLAIN EXECUTE` six or more times rather than once, and fix with
`SET plan_cache_mode = force_custom_plan` for the affected statement — the extra planning cost
per execution is trivial next to the wrong plan it prevents. Reach for it only for the specific
skewed query; forcing custom plans globally gives up plan caching for every statement that was
benefiting from it.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `EXPLAIN (ANALYZE, BUFFERS)` | Query plan with actual timing and I/O |
| `pg_stat_statements` | Top queries by total time, mean time, calls |
| `auto_explain` | Auto-log plans for slow queries |
| `pgBadger` | PostgreSQL log analyzer, slow query report |
| `pev2` (explain.dalibo.com) | Visual EXPLAIN ANALYZE rendering |
| `hypopg` | PostgreSQL: test hypothetical indexes without building |
| MySQL `pt-query-digest` | Analyze MySQL slow query log |
| MySQL `sys.statement_analysis` | Top queries by exec time |
| Datadog APM | Trace N+1 patterns in production |
| `New Relic` | Database query tracing and analysis |

---

## 12. Interview Questions with Answers

**Q: Walk me through how the query planner decides between hash join and nested loop.**
**Short:** The planner compares nested loop and hash join cost estimates from statistics and picks the cheaper plan.

The planner estimates cost for each join algorithm using statistics. Nested loop: outer_rows × inner_index_cost — excellent when outer is small (< 1000 rows) and inner has an index. Hash join: cost to build hash table from smaller input + cost to probe with larger input — excellent when both tables are large and no sorting is needed. The planner compares: if nested loop cost < hash join cost → nested loop; otherwise hash join. It also considers the available `work_mem` — a hash join that spills to disk costs much more. Merge join is chosen when both inputs are already sorted on the join key (index scan output in sorted order).

**Q: How does keyset pagination outperform OFFSET/LIMIT at scale?**
**Short:** Keyset pagination seeks directly to a cursor position in the index instead of discarding all prior rows.

OFFSET N requires the database to fetch and discard N rows before returning the requested page. At page 1000 of 20 results, that's discarding 19,980 rows — O(n) per page request. With an index on the sort column, the database still does an index scan to position N entries and then discards them. Keyset pagination: stores the last-seen values (e.g., `created_at` and `id`) as a cursor. The next query uses `WHERE (created_at, id) < (cursor_ts, cursor_id)` — the planner seeks directly to that position in the index using O(log n) traversal, then returns the next 20 rows. Constant time regardless of page depth.

**Q: What is the N+1 problem and how do you detect it in production ORM code?**
**Short:** N+1 means one query per parent row instead of a single batched join, spotted via repeated identical queries.

The N+1 problem: loading N parent records, then executing one query per parent to load associated child records. Example: fetching 100 orders then loading the product for each → 1 + 100 = 101 queries. Detection: (1) Enable SQL logging — look for the same query repeated N times with different IDs. (2) Database-side: `pg_stat_statements` — queries with 1000+ calls and identical normalized form. (3) APM tools (Datadog, New Relic) — N+1 detection alerts. (4) In tests: assert that only N queries fired for an operation. Fix: use JOIN FETCH (JPA), select_related/prefetch_related (Django), includes (ActiveRecord), or DataLoader pattern (GraphQL). The DataLoader batches N individual loads into one batch query per tick.

**Q: What are window functions and when do they replace subqueries?**
**Short:** Window functions compute per-row aggregates in one pass, replacing repeated correlated subquery scans.

Window functions compute aggregations over a sliding window of rows related to the current row, without collapsing rows (unlike GROUP BY). They replace correlated subqueries that scan the same table multiple times: `ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC)` replaces "SELECT MAX(revenue) FROM products WHERE category = t.category" repeated per row. Common functions: `ROW_NUMBER()` (unique sequential number), `RANK()` (handles ties), `DENSE_RANK()` (rank without gaps), `LAG(col, n)` (value from n rows before), `LEAD(col, n)` (value from n rows after), `SUM/AVG/MAX OVER (PARTITION BY ... ORDER BY ... ROWS ...)`. A correlated subquery with N rows executes N subqueries; the equivalent window function executes one pass.

**Q: What are the performance implications of CTEs in PostgreSQL?**
**Short:** A singly-referenced non-recursive CTE inlines like a subquery; anything else materializes as an optimization fence.

A CTE referenced once is inlined and plans identically to a subquery, so predicates from the outer query are pushed inside and indexes are used. Three conditions must hold for that inlining: the CTE is referenced exactly once, it is not `RECURSIVE`, and it contains no volatile functions and no data-modifying statement. Break any of them and PostgreSQL materialises the CTE into a temporary result instead, at which point it becomes an optimization fence — `WITH base AS (SELECT * FROM large_table) SELECT * FROM base b1 JOIN base b2 ...` scans `large_table` in full despite an index on `id`, because the two references force materialisation. Both behaviours are controllable: `AS MATERIALIZED` forces the fence (useful to evaluate an expensive CTE once rather than per reference), `AS NOT MATERIALIZED` forces inlining even for a multiply-referenced CTE. Read the plan rather than guessing — a materialised CTE appears as its own `CTE Scan` node.

**Q: How does the hash join use work_mem and what happens when it spills?**
**Short:** A hash join spills to disk in batches once its build side exceeds work_mem x hash_mem_multiplier, adding costly re-reads.

The planner allocates `work_mem` (default 4MB) times `hash_mem_multiplier` (default 2) for the hash table of the smaller input. If the smaller input fits in that grant, all rows are in memory and the probe phase is pure memory operations. If the input exceeds the grant, PostgreSQL uses "batch hashing": splits the hash table into batches that fit in memory, processes one batch at a time. EXPLAIN output: `Batches: 8` means the join was partitioned 8 ways; batch 1 is processed in memory while batches 2-8 of BOTH sides are written to temp files and read back once each, so roughly `(N-1)/N` = 87.5% of each input makes a round trip to disk. Fix: `SET work_mem = 'N MB'` for the session before the query. Warning: work_mem applies per sort/hash operation, per query. At 100 concurrent sessions, global `work_mem = 1GB` could allocate 200GB with one hash join each.

**Q: What is the difference between EXISTS and IN for subqueries in performance terms?**
**Short:** PostgreSQL pulls both IN and EXISTS up into the same semi-join, so speed matches; the real difference is NOT IN returning no rows when the subquery has a NULL.

PostgreSQL pulls up both `WHERE id IN (SELECT user_id FROM premium_users)` and `WHERE EXISTS (SELECT 1 FROM premium_users WHERE user_id = o.id)` into a semi-join, usually a hash semi-join that reads `premium_users` once and builds a hash set. Both stop at the first match per outer row, so plans and speed are the same. Old MySQL (before 5.6) ran `IN (subquery)` as a dependent subquery per outer row, which is where the folk rule "EXISTS beats IN" comes from. When the subquery cannot be pulled up (it sits under `OR`, or references a volatile function), EXISTS runs as a correlated SubPlan that still stops at the first match, while IN runs as a hashed SubPlan over the full subquery result when that fits in `work_mem`. The critical behavioral difference: `NOT IN` with NULLs in the subquery returns no results (NULL semantics), while `NOT EXISTS` handles NULLs correctly. PostgreSQL 19 turns `NOT IN` into an anti-join only when both sides are provably non-null; on nullable columns it is still a SubPlan with the NULL trap. Always prefer NOT EXISTS over NOT IN.

**Q: Explain lateral joins and when to use them.**
**Short:** LATERAL lets a FROM-clause subquery reference columns from tables to its left, enabling per-row top-N queries.

A lateral join allows a subquery in the FROM clause to reference columns from tables to its left. Without LATERAL, a subquery cannot reference outer columns. Use case: top-N per group without window functions, or calling a set-returning function per row. Example:
```sql
SELECT u.id, recent.title, recent.created_at
FROM users u
CROSS JOIN LATERAL (
    SELECT title, created_at FROM posts
    WHERE user_id = u.id
    ORDER BY created_at DESC
    LIMIT 3
) recent;
-- For each user, fetches the 3 most recent posts (using index)
-- Window function alternative works too but LATERAL can be simpler for joins
```
LATERAL is essential when the subquery result depends on the outer row.

**Q: How do you identify and fix a query causing excessive disk reads (Buffers: read=N in EXPLAIN)?**
**Short:** High shared read in EXPLAIN BUFFERS means pages came from disk, so warm the cache or add a covering index.

High `shared read` in EXPLAIN BUFFERS means pages were fetched from disk (not from buffer pool). Steps: (1) Check if the table/index fits in `shared_buffers` — if not, the working set doesn't fit in memory. (2) Check if this is a first run (cold cache) vs steady-state — warm the cache with a dummy query or `pg_prewarm`. (3) Check index usage — seq scan reads entire table (all pages from disk); index scan reads only needed pages. (4) Check for unnecessary columns in SELECT — `SELECT *` reads more pages than `SELECT id, status`. Fix: add index, increase `shared_buffers`, or use a covering index so fewer pages are needed.

**Q: What is the purpose of ANALYZE and when should you run it manually?**
**Short:** ANALYZE refreshes the planner's column-distribution statistics and should run manually after bulk loads or upgrades.

ANALYZE collects statistics about column distributions and stores them in `pg_statistic`. The planner uses these to estimate result sizes and choose optimal plans. Run manually: (1) After bulk loads (`COPY`, large INSERT) — autovacuum won't fire quickly enough. (2) After `pg_upgrade` — upgrading to PG18 or later carries most planner statistics over, but not everything (extended statistics from an older source are missing), so run `vacuumdb --all --analyze-in-stages --missing-stats-only` afterwards. (3) After changing `default_statistics_target` or per-column statistics. (4) When EXPLAIN shows estimate vs actual rows differ by >10x. In production, autovacuum handles ANALYZE automatically when `n_mod_since_analyze` > `autovacuum_analyze_threshold + autovacuum_analyze_scale_factor × reltuples`. Do not disable autovacuum for ANALYZE.

**Q: How do you optimize a GROUP BY query that runs too slowly?**
**Short:** Speed up a slow GROUP BY with a supporting index, more work_mem, or a pre-aggregated materialized view.

Analysis steps: (1) Check if there's an index on the GROUP BY + WHERE columns. If not, add one. (2) EXPLAIN: if "HashAggregate" node shows large memory usage or "Disk: NNN bytes" → increase `work_mem`. (3) If aggregating over nearly all rows, consider a materialized view that pre-aggregates and refreshes periodically. (4) Check if a partial aggregate pushdown is possible (PostgreSQL supports parallel aggregation). (5) For real-time dashboard queries, consider moving to ClickHouse or TimescaleDB continuous aggregates for heavy OLAP. (6) Ensure statistics are up-to-date — wrong cardinality estimate causes wrong join order in GROUP BY + JOIN queries.

**Q: What is the difference between seq_page_cost and random_page_cost in PostgreSQL?**
**Short:** random_page_cost models random I/O against sequential I/O and should be lowered for SSD storage.

`seq_page_cost` (default 1.0) and `random_page_cost` (default 4.0) are cost model constants in arbitrary units. They represent the planner's estimate of I/O cost: sequential I/O (reading pages in order) vs random I/O (seeking to a random page). The ratio random/sequential = 4.0 is below the real HDD ratio because it assumes that most random reads hit the cache. For SSD storage, random I/O is much cheaper (10-50x faster than HDD random I/O). Set `random_page_cost = 1.1` for SSD or NVMe storage. Impact: with `random_page_cost=4`, 40 rows per page and rows in random order, a sequential scan is cheaper than an index scan from about 0.6% of the rows on. With `random_page_cost=1.1`, the index scan stays cheaper up to about 2.3% — the right choice whenever the working set is already resident in `shared_buffers` or the OS page cache, since a "random" page then costs no seek at all.

**Q: What is partial aggregate and how does it enable parallel query?**
**Short:** Parallel workers each compute a partial aggregate, and a Finalize Aggregate node in the leader combines them into the result.

Parallel query: PostgreSQL starts N worker processes that each scan a share of the table's blocks (Parallel Seq Scan hands out block ranges). Each worker computes a partial aggregate over its data (e.g., partial SUM, partial COUNT). `Gather` collects the partial states in the leader, and a `Finalize Aggregate` node above it combines them into the final result (e.g., SUM all partial SUMs). This enables near-linear speedup for aggregation queries, up to the number of workers (`max_parallel_workers_per_gather`, default 2). Partial aggregation works only for aggregates that define a combine function and are marked `PARALLEL SAFE` (SUM, COUNT, MIN, MAX and AVG are; a user-defined aggregate needs `COMBINEFUNC`). `EXPLAIN` shows `Partial Aggregate`, `Gather` and `Finalize Aggregate` nodes.

**Q: Why can a query be fast in psql but slow from the application with identical data and fresh statistics?**
**Short:** A prepared statement can silently switch to a generic plan sized for average selectivity, unlike psql's custom plan.

Because the application sends it as a prepared statement, and PostgreSQL may be running a generic plan for it while psql runs a custom one. A prepared statement is planned with the actual parameter values for its first five executions (custom plans); from the sixth, PostgreSQL may switch to a generic plan built once with the parameters unknown and reused thereafter. It only switches when the generic plan's estimated cost is no worse than the average custom plan's, which is sound on a uniformly distributed column and wrong on a skewed one, where the "average" selectivity the generic plan is sized for matches no query anyone actually runs. Tell them apart in `EXPLAIN` output by the `Index Cond`: a custom plan shows the literal, `country = 'RARE'::text`, while a generic plan shows the unbound parameter, `country = $1`. Reproduce it by running `EXPLAIN EXECUTE` at least six times rather than once, then pin the affected statement with `SET plan_cache_mode = force_custom_plan` — never globally, since that discards plan caching for every statement it was helping.

**Q: How do you analyze and fix a query that performs well in development but slowly in production?**
**Short:** Dev-to-prod query regressions usually trace to data volume, skewed statistics, or concurrency, not the query text.

Common causes: (1) Data volume: dev has 10K rows, prod has 100M. Plans that work for small data (sequential scan) are catastrophic for large data. Fix: always test with production-scale data or statistics-only clone. (2) Statistics difference: dev data is uniform, prod data is skewed. Fix: `ANALYZE` prod regularly, increase statistics target. (3) Connection pool settings: dev uses 5 connections, prod uses 200 — different `work_mem` effective usage. (4) Concurrent load: dev is single-user, prod has 500 concurrent. Lock waits, buffer contention. Fix: load test in staging with realistic concurrency. (5) Planner settings difference: dev uses defaults, prod uses custom settings. Always maintain parity.

**Q: What is the cost of a count(*) on a large table and how do you optimize it?**
**Short:** COUNT(*) on a large table scans every visible row under MVCC, so approximate it or narrow it with a WHERE clause.

`SELECT COUNT(*) FROM large_table` requires scanning all visible rows to count non-deleted ones (MVCC requirement: deleted rows are still physically present). For a 100M-row table, this can take 30-60 seconds. Optimizations: (1) Use `pg_class.reltuples` for approximate count (updated by VACUUM/ANALYZE, not exact): `SELECT reltuples::BIGINT FROM pg_class WHERE relname = 'large_table'`. (2) Add a WHERE clause so an index can narrow the scan: `SELECT COUNT(*) WHERE status = 'active' AND created_at > now() - interval '7 days'` — can use a partial index. (3) Maintain a counter table with triggers. (4) Use TimescaleDB continuous aggregates or materialized views for periodic count refreshes.

---

## 13. Best Practices

1. Run `EXPLAIN (ANALYZE, BUFFERS)` on every query added to production code paths.
2. Use keyset pagination for any paginated API — never use OFFSET > 10,000.
3. Detect N+1 in code review by enabling SQL logging in tests and asserting query count.
4. Set per-column statistics target to 500 for highly non-uniform columns (user_id, country).
5. For heavy analytic queries: set `work_mem = 'N MB'` at the session level, not globally.
6. After any bulk data load, run `ANALYZE table_name` explicitly.
7. Use EXISTS instead of IN for nullable subqueries; use NOT EXISTS instead of NOT IN always.
8. Index the join columns, not just the filter columns — poorly indexed joins cause full scans.
9. Use window functions instead of correlated subqueries for running totals, rankings, lag/lead.
10. Avoid `SELECT *` in application code — fetch only needed columns, especially for tables with TOAST.

---

## 14. Case Study

**Scenario**: An analytics API endpoint (`/api/reports/top-customers`) returns 500ms+ p99 latency. The query calculates the top 50 customers by total spend in the last 30 days.

**Original query (slow)**:
```sql
SELECT u.id AS customer_id,
    (SELECT SUM(total) FROM orders WHERE customer_id = u.id
     AND created_at > now() - interval '30 days') AS spend_30d,
    (SELECT COUNT(*) FROM orders WHERE customer_id = u.id
     AND created_at > now() - interval '30 days') AS orders_30d
FROM customers u
ORDER BY spend_30d DESC NULLS LAST
LIMIT 50;
-- EXPLAIN: 2 correlated subqueries × 100,000 customers = 200,000 index lookups
-- Time: 4.2 seconds
```

**Optimization step 1: Replace correlated subqueries with window functions/GROUP BY**:
```sql
SELECT
    o.customer_id,
    SUM(o.total) AS spend_30d,
    COUNT(*) AS orders_30d
FROM orders o
WHERE o.created_at > now() - interval '30 days'
GROUP BY o.customer_id
ORDER BY spend_30d DESC
LIMIT 50;
-- EXPLAIN: one scan of orders (last 30 days with index), hash aggregate, sort
-- Time: 180ms (with index on created_at)
```

**Optimization step 2: Add covering index**:
```sql
CREATE INDEX CONCURRENTLY idx_orders_30d_covering
ON orders (created_at, customer_id) INCLUDE (total)
WHERE created_at > now() - interval '60 days';
-- Wait: partial index with now() is not immutable → cannot use as partial
-- Fix: use absolute date or no partial predicate:
CREATE INDEX CONCURRENTLY idx_orders_recent
ON orders (created_at DESC, customer_id) INCLUDE (total);
-- Query time: 25ms (index-only scan for last 30 days)
```

**Optimization step 3: Materialized view for sub-5ms response**:
```sql
CREATE MATERIALIZED VIEW customer_spend_30d AS
SELECT customer_id, SUM(total) AS spend_30d, COUNT(*) AS orders_30d
FROM orders WHERE created_at > now() - interval '30 days'
GROUP BY customer_id;

CREATE UNIQUE INDEX ON customer_spend_30d (customer_id);
CREATE INDEX ON customer_spend_30d (spend_30d DESC);

-- Refresh every 5 minutes (CONCURRENTLY lets readers keep reading; needs the unique index):
REFRESH MATERIALIZED VIEW CONCURRENTLY customer_spend_30d;

-- API query:
SELECT customer_id, spend_30d, orders_30d
FROM customer_spend_30d ORDER BY spend_30d DESC LIMIT 50;
-- Time: 1ms (pure index scan on small materialized view)
```

**Result**: 4,200ms → 1ms. The key insight was replacing correlated subqueries (a quadratic problem: one inner scan per outer row) with a single aggregation pass, then pre-computing the result with a materialized view for near-instant API responses.
