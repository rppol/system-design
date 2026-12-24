# Database Selection Framework

> **See also:** [DynamoDB Deep Dive](../dynamodb_deep_dive/dynamodb_deep_dive.md) (partitions, capacity arithmetic, single-table design and Global Tables).

## 1. Concept Overview

Database selection is one of the highest-leverage architectural decisions in a system. The choice of database engine shapes data models, query capabilities, operational complexity, scaling behavior, and team expertise requirements for years. Unlike most software components, migrating between database engines is enormously expensive — a decision made at system inception with 100 rows often proves catastrophic (or irreversible without significant rework) at 100 billion rows.

The framework: first define requirements precisely (consistency, scale, query patterns, team expertise, cost, operational complexity), then evaluate candidate databases against those requirements, and finally make an explicit tradeoff decision. The worst database selection processes skip requirements definition and jump straight to "what's trendy."

---

## 2. Intuition

Choosing a database without requirements is like buying a vehicle without knowing whether you're transporting one person across a city, 50 people on a highway, or freight across mountains. A Ferrari is not a bad vehicle — it is the wrong vehicle for freight. PostgreSQL is not a bad database — it might be the wrong database for a globally distributed system requiring sub-millisecond writes from 6 continents. The framework is the questions you must answer before evaluating candidates.

---

## 3. Core Principles

**Requirements first**: Consistency model, access patterns, scale expectations, query complexity, and operational constraints must be documented before evaluating databases.

**Prove it with benchmarks**: Benchmark candidates under production-realistic load (not synthetic TPC-C). A database that performs well at 1000 QPS may perform differently at 1M QPS.

**Operational cost matters as much as feature set**: A database that requires 3 senior DBAs to operate (Cassandra) has a different total cost than a managed cloud database with the same capabilities (DynamoDB).

**Avoid the sunk cost trap**: If you discover the wrong database was chosen, migrating is painful but less painful than scaling the wrong database further. Make the migration decision early, on a leading indicator (headroom falling below ~5x on the binding dimension, or workarounds accumulating for a missing engine feature) rather than a lagging one — a lagging indicator leaves less runway than the migration needs. Write that threshold down in the same document that records the choice.

**Start with PostgreSQL**: For most applications at startup stage, PostgreSQL is the right default. Add specialized databases only when proven requirements cannot be met.

---

## 4. Types / Architectures / Strategies

### Selection Decision Tree

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    root{"Primary access<br/>pattern?"}
    root -->|"Structured relational<br/>+ ACID required"| rdbms(["PostgreSQL default<br/>MySQL legacy"])
    root -->|"Time-ordered<br/>+ retention policies"| ts(["TimescaleDB, InfluxDB,<br/>ClickHouse"])
    root -->|"Durable writes<br/>over 50K TPS by key"| wide(["Cassandra self-managed<br/>DynamoDB managed"])
    root -->|"Full-text search<br/>+ facets + ranking"| search(["Elasticsearch /<br/>OpenSearch"])
    root -->|"Semantic / vector<br/>similarity search"| vec(["pgvector, Pinecone,<br/>Weaviate, Qdrant"])
    root -->|"Graph traversal<br/>+ path finding"| graphdb(["Neo4j, Neptune,<br/>TigerGraph"])
    root -->|"Session, cache,<br/>leaderboard, rate limit"| cache(["Redis data structures<br/>Memcached simple"])
    root -->|"Global ACID +<br/>horizontal write scale"| dist(["CockroachDB, TiDB,<br/>Spanner GCP"])
    root -->|"Flexible schema /<br/>document model"| doc(["MongoDB, Firestore,<br/>CouchDB"])
    root -->|"Large-scale OLAP<br/>+ columnar scan"| olap(["ClickHouse, BigQuery,<br/>Snowflake, Redshift, DuckDB"])

    class root mathOp
    class rdbms,ts,wide,search,vec,graphdb,cache,dist,doc,olap base
```

Follow the branch matching your dominant access pattern to its recommended engines — most production systems land on 2-4 branches at once (Section 7's Instagram example pairs PostgreSQL, Cassandra, and Redis in a single architecture).

---

## 5. Architecture Diagrams

```
Database Selection Decision Matrix
====================================

Requirement Dimensions:
  C = Consistency (Strong / Eventual)
  S = Scale (Vertical / Horizontal)
  Q = Query (Simple lookups / Complex SQL / Graph / Search / Time-series)
  O = Operations (Self-managed / Managed cloud)
  T = Team expertise (SQL / NoSQL / Specialized)

                         Consistency  Scale     Query       Managed   Notes
                         -----------  -----     -----       -------   -----
PostgreSQL               Strong       Vertical  Full SQL    Yes/Self  Default; extension rich
MySQL                    Strong       Vertical  Full SQL    Yes/Self  Legacy; InnoDB solid
CockroachDB              Strong       Horiz     SQL         Yes/Self  Distributed ACID
TiDB                     Strong       Horiz     MySQL SQL   Yes/Self  HTAP (TiKV+TiFlash)
Cassandra                Tunable      Horiz     CQL         Self      Write-heavy time-series
DynamoDB                 Tunable      Horiz     Key-value   Yes       AWS-native; ops-free
MongoDB                  Tunable      Horiz     Doc queries Yes/Self  Primary reads + w:majority
Elasticsearch            Eventual     Horiz     Full-text   Yes/Self  Search + analytics
Redis                    Eventual     Horiz     Data struct Yes/Self  Cache + leaderboard
ClickHouse               Eventual     Horiz     OLAP SQL    Yes/Self  Analytics, 10-100x compr
TimescaleDB              Strong       Vertical  SQL + time  Yes/Self  Time-series on PG
Neo4j                    Strong       Vertical  Graph (Cyph)Yes/Self  Graph traversal
pgvector                 Strong       Vertical  Vector sim  Yes/Self  Embedded in PostgreSQL
Pinecone                 Eventual     Horiz     Vector sim  Yes       Managed vector DB
Spanner                  Strong       Horiz     SQL         Yes(GCP)  Global ACID
```

---

## 6. How It Works — Detailed Mechanics

### Requirement Dimensions in Detail

**Consistency requirements**:
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    cq{"Consistency<br/>requirement?"}
    cq -->|"Strong ACID<br/>payments, inventory, auth"| strong(["PostgreSQL, MySQL,<br/>CockroachDB, TiDB, Spanner"])
    cq -->|"Eventual BASE<br/>feeds, counts, search"| eventual(["Cassandra, DynamoDB,<br/>Elasticsearch, Redis"])
    cq -->|"Read-your-writes<br/>profile updates"| ryw(["PG primary,<br/>DynamoDB strong read,<br/>Cassandra QUORUM,<br/>MongoDB primary"])

    class cq mathOp
    class strong,eventual,ryw base
```
Pick the tier per data type, not per system — Section 7's Instagram example pairs strong-ACID PostgreSQL for accounts with eventually-consistent Cassandra for the feed.

**Scale dimensions**:
```
Read scale:
  → PostgreSQL + read replicas (handles 99% of cases)
  → Redis cache layer (100x read reduction before DB)
  → Elasticsearch (read-heavy search with horizontal scale)

Write scale:
  → Cassandra / DynamoDB (leaderless, horizontal write scale)
  → CockroachDB / TiDB (distributed SQL, horizontal write scale)
  → ClickHouse (batch writes at massive scale)
  → Redis (in-memory; ~100-200K ops/second per node unpipelined, ~1M with deep pipelining)

Dataset scale:
  → PostgreSQL: up to 10TB practical (single node + replicas)
  → Cassandra: petabyte scale
  → ClickHouse: petabyte scale
  → DynamoDB: effectively unlimited (managed)
```

**Query pattern mapping**:
```
Point lookups (by primary key or indexed field):
  Any database → PostgreSQL simplest if no other requirements

Range queries (date ranges, numeric ranges):
  PostgreSQL (B+tree), Cassandra (clustering key ordering within partition),
  TimescaleDB (time-range pruning), ClickHouse (ORDER BY as primary index)

Full-text search (tokenized, relevance-ranked):
  Elasticsearch / OpenSearch — not substitutable by PostgreSQL FTS at scale

Aggregations over large datasets:
  ClickHouse, BigQuery, Snowflake — columnar storage is 10-100x faster than row stores

Graph traversal (find all friends of friends within 3 hops):
  Neo4j (index-free adjacency, O(1) per hop) vs
  PostgreSQL recursive CTE (O(log N) per hop via index, acceptable for small graphs)

Vector similarity (semantic search, recommendation):
  pgvector (HNSW index fits in RAM: about 82 GB for 10M vectors of 1536 dimensions)
  Pinecone/Weaviate/Qdrant (more than about 50M vectors, dedicated infrastructure)

Time-series (sensor readings, metrics, logs):
  TimescaleDB (SQL + time compression), InfluxDB (DevOps metrics), ClickHouse (analytics)
```

### Benchmark Traps

```
Trap 1: Vendor benchmarks on synthetic workloads
  → Use TPC-C / TPC-H / YCSB results as comparison only
  → Always reproduce with production-realistic data and access patterns

Trap 2: Wrong dataset size
  → Benchmark on 1GB for a system that will have 10TB
  → B+tree height changes, buffer pool hit rates change, query plans change

Trap 3: Wrong concurrency
  → Benchmark at 10 connections for a system with 1000 concurrent connections
  → Lock contention, MVCC overhead, and pool exhaustion only appear at production concurrency

Trap 4: Cold benchmark
  → First run after loading data hits cold caches
  → Warm the database first; then run the benchmark

Trap 5: Not testing worst-case queries
  → P99 and P999 latency matters more than average
  → Include pagination queries, aggregations, and cross-shard operations

Correct approach:
  1. Load production-representative data (same size, same cardinality distribution)
  2. Warm the buffer pool (pre-run read workload)
  3. Run at production peak concurrency
  4. Measure P50, P95, P99, P999 latency
  5. Measure throughput at multiple concurrency levels (find the knee)
  6. Run for 30+ minutes (not 5-minute burst)
  7. Include write workload (mix reads + writes per production ratio)
```

### Total Cost of Ownership (TCO)

All list prices below are AWS us-east-1 on-demand, July 2026, at 730 hours/month. Prices move; the *shape* of the comparison is what to remember.

```
Self-hosted PostgreSQL HA pair (2 x EC2 r6g.xlarge, 4 vCPU / 32GB, 2TB gp3 each):
  Compute: 2 x $0.2016/hr x 730     = $294/month
  Storage: 2 x 2,048GB x $0.08/GB   = $328/month
  Engineer time: 0.25 FTE x $250K   = $62,500/year for ops/upgrades/HA/patching
  Total: ~$70K/year   (of which $7.5K is infrastructure)

AWS RDS PostgreSQL (db.r6g.xlarge Multi-AZ, 2TB gp3):
  Instance: $0.899/hr x 730         = $656/month   (the Multi-AZ rate is already 2x Single-AZ)
  Storage:  2,048GB x $0.23/GB      = $471/month   (Multi-AZ storage bills at 2x Single-AZ)
  Total: ~$13.5K/year (no dedicated ops time)

AWS Aurora PostgreSQL (db.r6g.xlarge writer + 1 reader, 2TB, Standard storage):
  Instances: 2 x ~$0.52/hr x 730    = ~$758/month
  Storage:   2,048GB x $0.10/GB     = ~$205/month
  I/O:       $0.20 per million requests -- the variable line RDS does not have
  Total: ~$12K/year plus I/O, which on a read-heavy workload can exceed the instances

Self-hosted CockroachDB (9 nodes for 3-region HA, r6g.xlarge + 500GB gp3 each):
  Compute: 9 x $0.2016/hr x 730     = $1,325/month
  Storage: 9 x 500GB x $0.08/GB     = $360/month
  Engineer time: 1 FTE for distributed systems expertise = $250K/year
  Total: ~$270K/year   (of which $20K is infrastructure)

CockroachDB Cloud (managed; tiers are Basic / Standard / Advanced):
  Standard: from $146/month per 2 vCPU   -> ~$32K/year for the same 36 vCPU
  Advanced: from $295/month per 2 vCPU   -> ~$64K/year for the same 36 vCPU
  Plus storage and request units. Note this lands FAR under self-hosting the
  same cluster, because the $250K FTE dwarfs any managed-service margin.

DynamoDB on-demand (100M writes/day, 1B eventually-consistent reads/day, 5TB):
  Writes:  100M x 30 = 3,000M x $0.625/million        = $1,875/month
  Reads:   1B x 30 = 30,000M reads, 0.5 RRU each
           = 15,000M RRU x $0.125/million             = $1,875/month
  Storage: 5,000GB x $0.25/GB                         = $1,250/month
  Total: ~$60K/year (no operational overhead)
  Strongly consistent reads would double the read line to $3,750/month.
```

```mermaid
xychart-beta
    title "Annual TCO by Deployment Option ($K/year)"
    x-axis ["Aurora", "RDS Postgres", "CRDB Standard", "DynamoDB", "CRDB Advanced", "Self-hosted PG", "Self-hosted CRDB"]
    y-axis "Annual cost ($K)" 0 --> 280
    bar [12, 14, 32, 60, 64, 70, 270]
```
Two things jump out. First, every managed option sits in the same $12-64K band while the two self-hosted options are the expensive ones — because a fraction of an engineer costs more than the entire infrastructure bill at this size. Second, the distributed-SQL tax is real but it is an *operational* tax, not a hosting one: managed CockroachDB is a few tens of thousands per year, self-hosting the same nine nodes is $270K because it demands a full-time distributed-systems engineer. That is the concrete form of Section 9's advice to avoid the added complexity until a proven requirement demands it.

**The idea behind it.** "The invoice is only part of the bill — the engineer time spent operating a database is a real, recurring line item, and on small deployments it is the largest one." TCO comparisons that stop at the hosting cost systematically favour self-hosting, which is exactly why self-hosting keeps getting chosen and then regretted.

| Symbol | What it is |
|--------|------------|
| Compute + storage | The monthly invoice — the only figure most comparisons look at |
| FTE fraction | Share of one engineer's year the database consumes. `0.25` for self-hosted here |
| Loaded engineer cost | Fully loaded annual cost of that engineer, `$250K` |
| TCO | `12 x monthly infra  +  FTE fraction x loaded cost` |

**Walk one example.** Self-hosted against RDS, both configured for HA, at the same 4 vCPU / 32 GB / 2 TB workload:

```
  self-hosted PostgreSQL, HA pair
    compute 2 x $147/mo   +  storage 2 x $164/mo        =    $622 /mo
    infra per year        12 x $622                      =    $7.5K
    ops time              0.25 FTE x $250K               =    $62.5K
                                                              -------
    total                                                     $70.0K

  RDS PostgreSQL Multi-AZ
    instance $656/mo      +  storage $471/mo             =  $1,127 /mo
    infra per year        12 x $1,127                     =  $13.5K
    ops time              none required                   =  $0
                                                             -------
    total                                                    $13.5K

  RDS costs 1.8x more per month and still wins TCO by 5x, because the
  $62.5K of ops time is 89% of the self-hosted total.
```

That 89% is the whole lesson. The infrastructure line items differ by about six thousand dollars a year; the operational line item differs by sixty-two thousand. It also tells you when the comparison flips: the ops cost is roughly fixed regardless of instance size, so as the fleet grows the managed-service premium (a percentage of compute) eventually overtakes a fixed 0.25 FTE. At this size that crossover is nowhere near — you would need roughly ten times the compute before the RDS premium reached $62.5K/year. Run this arithmetic with your own numbers rather than inheriting the conclusion; the crossover point is specific to your scale and your loaded engineer cost, and it moves every time AWS reprices.

### Constraints Filter, Preferences Score

Before the scorecard runs, separate the two kinds of requirement. A **constraint** is binary and eliminates a candidate outright; a **preference** is a matter of degree and gets a weighted score. Mixing them is how a disqualified database survives into the final round on the strength of a high score elsewhere.

Typical constraints: data residency ("patient data must not leave the EU"), a certification the vendor either holds or does not, an air-gapped or on-prem deployment requirement, a hard licence prohibition, an existing platform mandate. Typical preferences: query expressiveness, operational burden, team familiarity, cost.

The trap runs in both directions. On one side, a team disqualifies a candidate on a constraint that is not actually a constraint — the case study below rejects DynamoDB partly on "HIPAA complexity," but DynamoDB, RDS, Aurora and ElastiCache are all on AWS's HIPAA-eligible services list, so the honest reason is the query model, not the regulation. On the other, "eligible" is not "compliant": eligibility only means the service *may* hold protected data once a BAA is signed and the encryption, access-control and audit settings are actually configured. Check the vendor's published list, then check that your configuration meets the control, and record which of the two you are relying on.

### Evaluation Scorecard

For each candidate database, score 1-5 on each dimension:

| Dimension | Weight | PostgreSQL | DynamoDB | Cassandra |
|-----------|--------|------------|----------|-----------|
| Consistency model match | 30% | 5 | 3 | 3 |
| Query pattern match | 25% | 5 | 2 | 3 |
| Scale to requirements | 20% | 3 | 5 | 5 |
| Operational complexity | 15% | 4 | 5 | 2 |
| Team expertise | 10% | 5 | 3 | 2 |
| Weighted score | 100% | 4.45 | 3.45 | 3.15 |

Context: Strong consistency required, SQL queries, moderate scale, no NoSQL expertise → PostgreSQL wins clearly.

Same scorecard with: no consistency requirement, 1M writes/second, managed cloud → DynamoDB might score higher (flip operational and scale weights).

```
weighted_score = Sigma over i of (weight_i x score_i)

  weight_i = share of the decision dimension i owns (weights sum to 1.00)
  score_i  = candidate's rating on dimension i, on a 1-5 scale
```

**What this actually says.** "Make each candidate earn its score on the dimensions you actually care about, weighted by how much you care — so the decision is settled by the requirements you agreed on before anyone had a favourite." The scorecard's value is not the number it produces; it is that it forces the weights to be argued first, in the abstract, rather than reverse-engineered to justify a preferred answer.

| Symbol | What it is |
|--------|------------|
| Weight | Share of the decision one dimension owns. The five must sum to `100%` |
| Score `1-5` | How well a candidate meets that dimension. `5` = fully meets, `1` = does not |
| `weight x score` | One dimension's contribution to the total |
| Weighted score | Sum of the contributions — lands back on the same `1-5` scale |
| Ranking gap | Distance between the top two totals. Under ~0.3 means the scorecard did not decide |

**Walk one example.** PostgreSQL's column, term by term, then the two NoSQL candidates:

```
  dimension                    weight    score     weight x score
  consistency model match       0.30       5           1.50
  query pattern match           0.25       5           1.25
  scale to requirements         0.20       3           0.60
  operational complexity        0.15       4           0.60
  team expertise                0.10       5           0.50
                                ----                   ----
                                1.00                   4.45

  same arithmetic, other candidates:
    DynamoDB   0.90 + 0.50 + 1.00 + 0.75 + 0.30   =   3.45
    Cassandra  0.90 + 0.75 + 1.00 + 0.30 + 0.20   =   3.15

  gap between 1st and 2nd:  4.45 - 3.45  =  1.00   ->  decisive, not a coin flip
```

The gap is the part worth reading. A 1.00 spread on a 1-5 scale means no single scoring judgement flips the outcome — PostgreSQL could lose a full point on scale and still win. Compare that to the sensitivity noted just above: change the *context* rather than the scores, weighting scale at 30% and consistency at 10%, and DynamoDB overtakes. That is the honest reading of any scorecard — it is a record of which requirements you decided mattered, not an objective measurement of the databases.

---

## 7. Real-World Examples

**Stripe (DocDB, built on MongoDB)**: Stripe's core financial data does *not* live in a relational database. They chose MongoDB in 2011 for developer velocity and, rather than migrating away as they grew, built **DocDB** — their own database-as-a-service layer over MongoDB Community's storage engine, adding a proxy tier, their own replication, and online data-movement machinery. Stripe reports DocDB serving over five million queries per second across 5,000+ collections on 2,000+ shards, with petabytes of financial data. This is the counterexample worth carrying into an interview: the "obvious" answer for payments is PostgreSQL, and the company with the most payments at stake got there by investing in the engine it already had rather than by picking the theoretically right one.

**Instagram (PostgreSQL + Cassandra + Redis)**: PostgreSQL for user accounts and social graph metadata; Cassandra for feed storage (time-series, partition by user_id); Redis for session state, rate limiting, and leaderboards. Each database chosen for its access pattern.

**Netflix (Cassandra + DynamoDB + EVCache)**: Cassandra for viewing history and user data at petabyte scale; DynamoDB for operational data; EVCache (Memcached-based) as the primary cache tier. Netflix published their Cassandra operational expertise extensively.

**Airbnb (MySQL + Elasticsearch + Druid)**: MySQL on RDS for core transactional data, partitioned by hand rather than with an off-the-shelf sharding layer; Elasticsearch for listing search (full-text + geo + facets); Apache Druid, fed by Spark Streaming and queried through Airbnb's own Superset, for real-time analytics dashboards.

**Uber (Docstore + Cassandra)**: Uber's in-house document store, Docstore, sits on sharded MySQL and succeeded the earlier Schemaless system; Cassandra carries trip data at write-heavy scale. Analytics is a separate stack on Presto/Hive. The pattern to notice across Stripe, Uber and Airbnb: at extreme scale, none of them switched engines — all three wrapped the engine they had in their own sharding and routing layer.

---

## 8. Tradeoffs

### PostgreSQL vs Cassandra at 10M Writes/Day

```
10M writes/day = ~116 writes/second (sustainable, not peak)

PostgreSQL handles this easily on a single node.

There is NO published PostgreSQL TPS limit. The 50K figure used throughout this module
is an arbitrary planning THRESHOLD for sustained durable writes, chosen so the decision
trees have a number — it is not a measured constant and not a property of the engine.
Read and write ceilings differ by three orders of magnitude:

  reads   a single node has been measured at 3.75M TPS (pgbench -S, PG 16.3,
          360-vCPU EPYC, everything cached, clients on the same box over a Unix
          socket). Reads scale with cores and cache; they do not touch the WAL.
  writes  bounded by WAL flush, not by CPU. With synchronous_commit=on every commit
          must be physically flushed before it is acknowledged, and those flushes
          serialize. Group commit amortizes one flush across all sessions that
          arrive during the previous flush, so throughput depends on CONCURRENCY
          and on your storage's flush latency, which pg_test_fsync measures.

That is why a single-row-per-transaction OLTP workload and a batched bulk INSERT on
identical hardware can differ by more than 10x. Benchmark your own shape with pgbench
before any migration decision rests on the number.

No sharding needed. Full ACID, SQL queries, joins, subqueries — all available.

Cassandra is appropriate when:
  - Peak durable writes significantly exceed what one benchmarked node sustains (> 50K TPS)
  - Data access is always by partition key (no ad-hoc queries)
  - Multi-datacenter replication with leaderless writes is required
  - Dataset exceeds 10TB (Cassandra scales to petabytes)
  - Team has Cassandra expertise (operational overhead is significant)

At 10M writes/day, Cassandra is premature optimization.
At 1B writes/day (~11.5K TPS sustained, 100K TPS peak), evaluate both.
```

```mermaid
xychart-beta
    title "Write Throughput vs the 50K Planning Threshold (writes/sec)"
    x-axis ["Current (10M/day)", "1B/day sustained", "Planning threshold", "1B/day peak"]
    y-axis "Writes per second" 0 --> 110000
    bar [116, 11500, 50000, 100000]
```
Today's 116 writes/second is a rounding error against the 50K planning threshold, and even the 1B/day-sustained case (11.5K/s) stays under it — only the 1B/day peak (100K/s) crosses the line, the one scenario worth benchmarking Cassandra for. Read the third bar as "the point at which you stop assuming and start benchmarking", not as a wall PostgreSQL hits.

**Read it like this.** "Divide the daily number by 86,400 before you let it frighten you — a figure that sounds enormous per day is usually unremarkable per second." Almost every premature-scaling decision starts with someone quoting a per-day number in a room where nobody converted it.

| Symbol | What it is |
|--------|------------|
| `86,400` | Seconds in a day. The only conversion this entire argument needs |
| sustained rate | Daily total spread evenly. The smaller and less interesting of the two numbers |
| peak rate | The actual burst. Commonly 5-10x sustained for consumer traffic |
| planning threshold | `50,000` durable writes/second -- an arbitrary line for deciding when to benchmark, not a PostgreSQL limit (see §8) |

**Walk one example.** Every write figure in this section, converted and measured against that threshold:

```
                             per day        / 86,400   =   per second     % of threshold
  today                   10,000,000                          115.7            0.23%
  1B/day sustained     1,000,000,000                       11,574.1           23.1%
  1B/day peak (stated)            --                      100,000.0          200.0%

  Only the last row exceeds 100% -- and it is a peak, not a sustained load.
```

Two things fall out of the table. First, the current workload uses under a quarter of one percent of a single node — the gap to the threshold is a factor of 432, which is years of growth, not months. Second, the 1B/day *sustained* case still fits, at 23% utilization; it is only the peak that breaks through, and peaks have cheaper answers than a database migration (queueing, batching, a write-through buffer). Reach for Cassandra when the *sustained* number crosses the line, because that is the one you cannot smooth out.

### When Distributed SQL Outweighs PostgreSQL + Read Replicas

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    dq{"Write scale + region<br/>requirements?"}
    dq -->|"under 50K durable<br/>writes/s, one region"| pgreplica
    dq -->|"over 50K durable writes/s<br/>or multi-region active-active"| distsql(["CockroachDB / TiDB"])
    pgreplica@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL Replicas", pos: "b", h: 44 }

    class dq mathOp
    class distsql base
```
Distributed SQL earns its 2-5x cost premium only when write scale or multi-region active-active consistency genuinely exceeds what vertical PostgreSQL scaling (and Vitess/Citus sharding) can provide.

### PostgreSQL for Everything: Where It Holds and Where It Breaks

"Just use Postgres" is a consolidation argument: one engine, one backup and HA story, one set of skills, transactions across what would otherwise be five systems. Extensions make most of the specialized stores optional at small and medium scale:

| Workload | In PostgreSQL | Holds until roughly | Then move to |
|----------|---------------|---------------------|--------------|
| Job queue | `SELECT ... FOR UPDATE SKIP LOCKED` | Low thousands of jobs/s; dead-tuple churn and vacuum become the limit | Kafka, SQS, a dedicated broker |
| Full-text search | `tsvector` + GIN | Basic keyword search; no BM25 relevance tuning, weak facets | Elasticsearch / OpenSearch |
| Vector search | `pgvector` (HNSW, IVFFlat) | Tens of millions of vectors when the index fits in RAM | Dedicated vector database or sharded pgvector |
| Documents | `JSONB` + GIN | Shapes that fit one primary; no native sharding | MongoDB, or Citus for scale-out |
| Time series | TimescaleDB hypertables and compression | Billions of rows on one node | ClickHouse for wide analytical scans |
| Cache | `UNLOGGED` tables, materialized views | Thousands of reads/s; every read is still a SQL query and a connection | Redis / Valkey |
| Analytics | Read replica, `pg_duckdb`, columnar extensions | Moderate ad hoc queries | ClickHouse, a warehouse, a lakehouse |

The shared limit is the single primary: every extension competes for one node's write throughput, `shared_buffers`, vacuum capacity and `max_connections`. The pattern that works is to start consolidated, measure each workload, and split one out when it starts hurting the others (the queue's dead tuples bloating the OLTP tables, the vector index evicting hot pages), not on day one.

### Managed-PostgreSQL Vendor Risk

Consolidating on Postgres moves the risk from the engine to the vendor that runs it. In 2025 two independent managed-Postgres companies were bought by data-platform vendors:

| Date | Event |
|------|-------|
| 2025-05-14 | Databricks announced an agreement to acquire Neon, the serverless Postgres provider (separated compute and storage, branching) |
| 2025-06-02 | Snowflake announced the acquisition of Crunchy Data and a Snowflake Postgres offering |

The engine stays open source after such a deal; what can change is the service around it: roadmap, pricing model, regions, support terms, or the product's existence as a standalone offering. Earlier examples show the same shape for features: MongoDB ended Atlas Device Sync on 30 September 2025, and Fly.io states it cannot provide support for LiteFS. Score a managed provider on how cheaply you can leave:

1. **Wire and extension portability.** Use only extensions that exist on at least one other provider and self-managed. Proprietary APIs (branching endpoints, a custom serverless driver, a vendor-only extension) are the lock-in.
2. **A tested exit path.** Logical replication out to another provider (publication plus subscription, or `pg_dump` for small databases), rehearsed once a year with a measured cutover time.
3. **Data in your account.** Backups or a continuous replica in object storage you own, so an outage or account dispute does not hold the data.
4. **Contract terms.** Change-of-control notice, minimum notice before end of life, and a data-export commitment.

---

## 9. When to Use / When NOT to Use

**Use PostgreSQL by default** until you have a proven requirement that PostgreSQL cannot meet. This is not a conservative choice — it is the correct choice for the vast majority of applications.

**Add Redis when**: read latency from PostgreSQL (5–50ms) is too high for hot data; rate limiting, leaderboard, or session data is required. Redis is an addition, not a replacement.

**Add Elasticsearch when**: full-text search with relevance scoring, faceted filtering, or complex text analysis is required. PostgreSQL FTS (`tsvector`) handles simple cases; Elasticsearch handles complex ones.

**Add ClickHouse when**: analytical queries over billions of rows need sub-second response. Never run OLAP queries on the OLTP primary.

**Avoid polyglot persistence** until you have clear evidence that no single database can handle all requirements. Each additional database adds operational complexity, synchronization overhead, and potential data inconsistency. Premature polyglot persistence is a common architectural mistake.

---

## 10. Common Pitfalls

**Using Cassandra for a use case that needs relational queries**: Team chooses Cassandra because it "scales" and they have 1M rows. They then need multi-column filtering, joins, and aggregations. Cassandra supports none of these. They work around it with denormalization and application-layer joins for 18 months before migrating back to PostgreSQL. Fix: profile access patterns before choosing.

**Choosing MongoDB for "flexible schema" before understanding the access patterns**: Team uses MongoDB because they are uncertain about the schema. After 6 months, schema settles and every query needs an aggregation pipeline with multiple `$lookup` stages — equivalent to a 5-table join. MongoDB performance degrades. Fix: if the schema is genuinely dynamic (user-defined fields, product attributes varying by category), MongoDB or JSONB columns in PostgreSQL are appropriate. If the schema is just unknown at design time, use PostgreSQL and evolve the schema with migrations.

**Premature sharding**: Team shards a PostgreSQL database at 10K rows "because it will grow." Sharding adds operational complexity, eliminates cross-shard joins, and complicates transactions. The database is never larger than 50GB — vertical scaling would have been trivially sufficient. Fix: add sharding only when profiling proves you are approaching single-node limits.

**DynamoDB's eventual consistency in transactional context**: Team chooses DynamoDB for "high throughput" on a payment processing flow. They do not read the consistency model documentation. With default eventually consistent reads, a payment status check reads a replica 500ms behind — causing duplicate payment processing. Fix: use `ConsistentRead=true` for transactional reads; understand DynamoDB's consistency model before committing.

**Elasticsearch as the primary store**: Team stores their canonical data in Elasticsearch because they need full-text search. Elasticsearch is not designed as a primary store — it lacks ACID transactions, requires tuning for write throughput, and has data loss risk from improper shard configuration. Fix: store canonical data in PostgreSQL; sync to Elasticsearch via CDC (Debezium) as a read model for search.

---

## 11. Technologies & Tools

### Decision Tool: Structured Requirements Questionnaire

```
1. Consistency: What is the acceptable stale read window? (0ms / <1s / <60s / hours)
2. Access patterns:
   a. Primary key lookups: what percentage of queries?
   b. Range queries: needed? On which fields?
   c. Full-text search: needed? Language(s)?
   d. Graph traversal: needed? Maximum depth?
   e. Aggregations: ad-hoc or pre-defined?
3. Scale:
   a. Current data size: GB / TB / PB?
   b. Expected write throughput: writes/second (sustained, peak)?
   c. Expected read throughput: reads/second (sustained, peak)?
   d. Growth rate: 2× per year? 10× per year?
4. Latency requirements: P99 read / write acceptable latency?
5. Operational:
   a. Team database expertise: SQL? NoSQL? Distributed systems?
   b. Cloud provider: AWS / GCP / Azure / on-prem?
   c. Preference: managed / self-hosted?
   d. Budget: monthly database TCO target?
6. Compliance: GDPR / HIPAA / PCI DSS / SOC 2? Implications for data residency?
7. Integration: What other systems must the DB integrate with (Kafka, Spark, BI tools)?
```

---

## 12. Interview Questions with Answers

**Q: How do you decide between PostgreSQL and Cassandra for a product at 10M writes/day?**
**Short:** 10M writes/day is only about 116/sec, well within a single PostgreSQL node, so Cassandra is unjustified without multi-region writes.

10M writes/day equals ~116 writes/second sustained — well within a single PostgreSQL instance's capacity (simple batched INSERTs reach 50K+ TPS on a well-provisioned node; measure your own shape). The decision favors PostgreSQL unless there are additional requirements that PostgreSQL cannot meet: (1) Multi-region active-active writes with leaderless replication (Cassandra strength). (2) Dataset exceeding 10–20TB requiring horizontal storage scaling. (3) Sustained durable writes above the 50K planning threshold, confirmed by benchmarking rather than assumed. (4) Access patterns exclusively by partition key with no joins or complex queries needed. If none of these apply, PostgreSQL is the correct choice — it provides stronger consistency, full SQL, extensions (PostGIS, pgvector, TimescaleDB), and lower operational complexity.

**Q: Your team is building a fraud detection system — walk me through your database selection.**
**Short:** A fraud detection system typically combines PostgreSQL for canonical storage, Redis for hot-path lookups, and Neo4j for graph-based ring detection.

Fraud detection requires: (1) Real-time transaction lookup (< 5ms) to check if a card/account has recent suspicious activity — Redis for hot-path lookups (sub-millisecond). (2) Graph analysis — finding ring transactions (account A → B → C → A) is a graph problem — Neo4j or a graph algorithm library. (3) Historical transaction analysis — querying 12 months of transaction history for pattern matching — PostgreSQL for relational structure + temporal queries, or ClickHouse for analytical aggregations over large datasets. (4) Model feature store — features needed for the ML model at inference time — Redis (sub-millisecond) backed by a periodic batch update from PostgreSQL. Final architecture: PostgreSQL (canonical store) + Redis (hot-path cache + feature store) + Neo4j (graph analysis) + ClickHouse (analytical queries). Not all four are needed day one — start with PostgreSQL + Redis, add others as proven requirements emerge.

**Q: When is it worth the operational complexity of CockroachDB over PostgreSQL with read replicas?**
**Short:** CockroachDB earns its complexity only once writes exceed a benchmarked PostgreSQL primary's ceiling or true multi-region write consistency is required.

PostgreSQL with read replicas is sufficient for: single-region deployments up to roughly 50K sustained durable writes/sec, where team has SQL expertise and wants full extension ecosystem. CockroachDB becomes worth the complexity when: (1) Writes must be horizontally scaled beyond what a single benchmarked PostgreSQL primary sustains (> 50K TPS durable). (2) Multi-region active-active writes with strong consistency are required — PostgreSQL cannot provide this (Postgres primary is single-region). (3) Auto-sharding eliminates the manual sharding complexity of Citus/Vitess. The costs to accept: ~2× higher infrastructure cost, no PostgreSQL extension ecosystem (CockroachDB ships native vector indexing and built-in spatial types, but there is no PostGIS extension, no TimescaleDB and no way to install an arbitrary extension), required distributed systems expertise for operation, ~2ms minimum write latency (Raft coordination floor). If any of these costs are unacceptable, optimize PostgreSQL further before switching.

**Q: How do you evaluate a database for a high-traffic e-commerce product?**
**Short:** A high-traffic e-commerce product is evaluated component by component, pairing PostgreSQL with Elasticsearch and ClickHouse only where proven necessary.

Decompose by component: (1) Product catalog: read-heavy, structured, complex queries (facets, search) — PostgreSQL for source of truth + Elasticsearch for search. (2) Inventory: high write throughput during flash sales, strong consistency required (no oversell) — PostgreSQL with `SELECT FOR UPDATE` or `UPDATE ... WHERE stock > 0 RETURNING`. (3) Sessions: ephemeral, sub-millisecond reads — Redis. (4) Orders: transactional, ACID required, complex queries — PostgreSQL. (5) Analytics: aggregate sales data, reports — ClickHouse or BigQuery (not the OLTP database). The selection is component-by-component, not a single database for all. PostgreSQL handles most components; specialized databases are added only for search (Elasticsearch) and analytics (ClickHouse).

**Q: What is the polyglot persistence tradeoff and when does it become a liability?**
**Short:** Polyglot persistence becomes a liability once cross-database sync drift, onboarding cost, and operational burden outweigh its performance gain.

Polyglot persistence uses different databases for different access patterns within the same system. It becomes a liability when: (1) Synchronization between databases drifts — Elasticsearch index is 5 minutes behind PostgreSQL primary; users see stale search results. (2) Developer onboarding time increases — new engineers must learn 4+ database systems to contribute. (3) Debugging cross-database consistency bugs requires tracing through multiple data stores. (4) Operational burden multiplies — backup, monitoring, alerting, and scaling procedures per database. It is a liability when the complexity overhead exceeds the performance/capability benefit. Evaluate: can PostgreSQL handle this access pattern with proper indexing, partitioning, or extensions (pgvector, TimescaleDB)? Add a specialized database only when the answer is definitively no, with benchmark evidence.

**Q: What is the difference between a constraint and a preference in database selection, and why does it matter?**
**Short:** A constraint disqualifies a database outright regardless of score, while a preference only earns weighted points in the scorecard.

A constraint is binary and eliminates a candidate outright; a preference is a matter of degree and gets a weighted score. Data residency, a required certification, an air-gapped deployment or a platform mandate are constraints — no amount of excellence on query expressiveness compensates for failing one. Query model, operational burden, team familiarity and cost are preferences and belong in the scorecard. Mixing them lets a disqualified database survive into the final round on a high score elsewhere, and it lets a team disqualify a perfectly eligible candidate on a constraint that turns out to be imaginary: teams routinely reject DynamoDB for HIPAA workloads when DynamoDB, RDS, Aurora and ElastiCache are all on AWS's HIPAA-eligible services list. Two disciplines follow: filter on constraints first and score only what survives, and remember that a vendor being "eligible" for a regime is not the same as your deployment being compliant with it — eligibility permits the data, your configuration is what satisfies the control.

**Q: When should you decide to migrate off a database, and what makes that decision reversible or not?**
**Short:** Migrate off a database when a leading indicator like shrinking headroom crosses a pre-set threshold, not once a symptom already hurts.

Decide when a leading indicator crosses a threshold you set in advance, not when a lagging one hurts — because the migration takes longer than the runway the lagging indicator leaves you. Useful leading indicators: headroom to the engine's ceiling dropping below roughly 5x on the dimension that binds (write TPS, dataset size, p99 on the hot query), the rate of workarounds accumulating in application code to compensate for a missing engine feature, and the growth rate itself, since a workload doubling every six months converts 10x headroom into zero in under two years. Set the threshold in the same document where the database was chosen. The reversibility question is separate and is what actually sets the cost: a migration that preserves the data model (PostgreSQL to a distributed SQL engine, pgvector to a dedicated vector store) is a re-host and can run behind a dual-write plus shadow-read cutover; a migration that changes the model (relational to a partition-key-only store) rewrites every query and every consistency assumption in the application, and there is no incremental path back. Prefer the reversible option when the two are close on the scorecard, and price the irreversible one as if you will have to undo it.

**Q: How do you migrate from PostgreSQL to a NoSQL database without downtime?**
**Short:** Migrating PostgreSQL to NoSQL without downtime uses dual-writes, a batched backfill, and a shadow-read comparison before shifting reads over.

Use the strangler fig pattern: (1) Keep PostgreSQL as the source of truth. (2) Add dual-write: new writes go to both PostgreSQL and the NoSQL database. (3) Backfill historical data from PostgreSQL to NoSQL in batches (off-peak). (4) Verify: run a shadow comparison — for each production read, compare results from both databases; alert on differences. (5) Gradually route read traffic to the NoSQL database (start with 1%, ramp to 100%). (6) After 100% reads are on NoSQL: remove PostgreSQL writes (or keep as audit backup). The dual-write period is the critical window — it requires both databases to stay in sync. Use the outbox pattern (write to PostgreSQL + outbox in one transaction; CDC publishes to NoSQL asynchronously) for reliable dual-write.

**Q: When would you use DynamoDB over PostgreSQL?**
**Short:** DynamoDB fits access purely by key at throughput beyond a single PostgreSQL node, but loses to PostgreSQL once complex queries or joins are needed.

DynamoDB is appropriate when: (1) Access is exclusively by primary key or GSI (no complex SQL queries). (2) Sustained durable write throughput exceeds what one benchmarked PostgreSQL node handles (> 50K TPS). (3) AWS native managed service is required (no operational overhead). (4) Serverless architecture (Lambda) requires a database that can scale to 0 and back instantly. (5) Multi-region active-active through DynamoDB Global Tables, either last-writer-wins replication (MREC) or multi-Region strong consistency (MRSC). DynamoDB is inappropriate when: complex queries, joins, or transactions larger than the 100-item `TransactWriteItems` limit are needed; full SQL expressiveness is required; team expertise is SQL-based; cost is a concern (DynamoDB pricing is high for read-heavy workloads with ConsistentRead=true).

**Q: How do you select a time-series database?**
**Short:** Selecting a time-series database comes down to write rate, query style, and retention, defaulting to TimescaleDB when the team knows SQL.

Start with requirements: (1) Write rate: thousands/second (InfluxDB handles well), millions/second (ClickHouse, TimescaleDB, or InfluxDB 3 clusters). (2) Query types: operational monitoring with PromQL (Prometheus), device telemetry with SQL (TimescaleDB), business analytics with SQL (ClickHouse). (3) Retention: short (weeks) → InfluxDB; long-term with downsampling → TimescaleDB continuous aggregates or ClickHouse TTL + materialized views. (4) Team expertise: SQL → TimescaleDB (PostgreSQL extension) or ClickHouse; DevOps tooling → Prometheus/InfluxDB; (5) Scale: series cardinality was the ceiling of InfluxDB 1.x and 2.x; InfluxDB 3 stores data as Parquet and queries it with Apache DataFusion (SQL and InfluxQL), which removes that ceiling, so at hundreds of millions of series the choice is InfluxDB 3, TimescaleDB, or ClickHouse on query language and operations rather than on cardinality. Default: TimescaleDB if team knows SQL and dataset is on PostgreSQL already. ClickHouse if aggregation over billions of events with high compression is the primary workload.

**Q: What are the database selection criteria for a global B2C application serving 100M users?**
**Short:** A 100M-user global application splits data by type across PostgreSQL, Redis, Cassandra, and Elasticsearch rather than one database for everything.

Decompose by data type: (1) User accounts (ACID, relational, moderate write rate): PostgreSQL with Patroni HA + regional read replicas for low-latency reads. Consider CockroachDB with `REGIONAL BY ROW` if multi-region writes are required. (2) User sessions (ephemeral, sub-millisecond): Redis Cluster per region. (3) Content/feed (high write rate, eventual consistency acceptable): Cassandra with multi-datacenter replication. (4) Search (full-text, faceted): Elasticsearch/OpenSearch per region. (5) Analytics (aggregate metrics over 100M users): ClickHouse or BigQuery. (6) Media files: not a database — S3 + CDN. The key insight: no single database serves all 100M users' needs. Start with PostgreSQL for the user account core; add specialized databases as each specific requirement is proven necessary.

**Q: How do you benchmark two database candidates before making a selection?**
**Short:** Benchmarking two candidates requires production-sized, skewed data, realistic indexes and concurrency, and measuring P99 over a 30+ minute run.

Methodology: (1) Generate representative data: production-sized dataset with realistic cardinality distributions (not uniformly random — real data has skew). (2) Define benchmark scenarios: the 10 most critical query patterns from production logs. Include P99, not just average. (3) Load data into both databases with representative indexing (don't benchmark without the indexes you'd use in production). (4) Warm the buffer pool (run the workload for 10 minutes before measuring). (5) Run at realistic concurrency (match production peak connection count). (6) Measure: throughput (TPS), P50/P95/P99/P999 latency, CPU, memory, I/O utilization. (7) Run for 30+ minutes (short runs hide warming and compaction effects). (8) Include write workload in the mix (not read-only benchmarks for write-heavy systems). (9) Test failure scenarios: one node down, high memory pressure.

**Q: What is the right database for a high-frequency trading system?**
**Short:** A high-frequency trading system keeps the execution path fully in-memory with async disk writes, since disk latency breaks the sub-1ms requirement.

HFT requires: P99 latency < 1ms for trade execution reads/writes; strict ACID for position management; no complex analytics on the hot path. Selection: Volt Active Data (formerly VoltDB) or another in-memory RDBMS of the H-Store family for the execution engine — stored procedures avoid network overhead, serializable isolation without lock overhead (partitioned execution). For the audit log: append-only Cassandra or ClickHouse (high write throughput, never reads in hot path). For risk calculations: Redis or in-memory compute (Apache Ignite). Key principle: the hot execution path must be in-memory with no disk I/O; all disk writes are async (command log in Volt Active Data, AOF in Redis).

**Q: How do you choose between self-hosted and managed database?**
**Short:** Self-hosting only wins once the managed price premium on your fleet exceeds a loaded DBA's salary, which rarely holds at small scale.

Managed database (RDS, Cloud SQL, Atlas, PlanetScale): lower operational burden (no OS patching, automatic backups, managed HA failover), faster time-to-value, higher cost at scale. Choose managed when: team lacks DBA expertise, time-to-production matters, operational cost savings justify higher hosting cost, or compliance requires managed service with specific certifications (SOC 2, HIPAA — managed services have these). Self-hosted: lower infrastructure cost — at us-east-1 list prices an RDS PostgreSQL Multi-AZ db.r6g.xlarge is roughly 2x the EC2-plus-EBS cost of running the same HA pair yourself — plus full control over configuration and extensions (managed services restrict some extensions), and it is sometimes required for compliance (data sovereignty, no third-party access). Calculate the breakeven rather than assuming one: the ops FTE is a roughly fixed cost while the managed premium scales with compute, so self-hosting only wins once the premium on your fleet exceeds a loaded DBA salary. For a single 4 vCPU pair that is not close — the premium is about $6K/year against $62.5K of engineer time — so run the arithmetic on your own fleet size and your own loaded cost.

**Q: When does "just use PostgreSQL for everything" stop being the right call?**
**Short:** When one workload's load on the single primary (write rate, vacuum, memory, connections) starts degrading the others, or when it needs a capability an extension only approximates, such as BM25 search relevance.

Consolidating queues (`SKIP LOCKED`), search (`tsvector`), vectors (`pgvector`), documents (`JSONB`) and time series (TimescaleDB) into one PostgreSQL buys one backup, HA and skills story plus transactions across all of them. Every one of those workloads shares one primary's write throughput, `shared_buffers`, autovacuum workers and `max_connections`. The signals to split are measurable: queue churn creating dead tuples faster than vacuum clears them and bloating OLTP tables, an HNSW index too large for RAM evicting hot pages, search needing relevance tuning and facets that GIN cannot give, or write volume past what vertical scaling and a replica buy. Start consolidated, watch each workload's share of WAL, buffer hits and vacuum time, and move out the one that hurts the rest, not every workload on day one.

**Q: How do you assess vendor risk when choosing a managed PostgreSQL provider?**
**Short:** Score how cheaply you can leave: portable extensions only, a rehearsed logical-replication exit, backups in your own account, and change-of-control terms, since providers like Neon and Crunchy Data were acquired in 2025.

In 2025 Databricks agreed to acquire Neon (announced 2025-05-14) and Snowflake acquired Crunchy Data (2025-06-02), so an independent provider can become part of a larger platform with a different roadmap, pricing model or product line. The PostgreSQL engine stays portable; the lock-in is in the service features you adopt: branching APIs, a proprietary serverless driver, vendor-only extensions, or backups you cannot export. Assess four things: whether every extension you use exists elsewhere, whether you have rehearsed a cutover by logical replication to another provider and timed it, whether backups or a replica land in object storage you own, and whether the contract gives change-of-control notice and an end-of-life notice period. A provider that scores well on these is cheap to keep because it is cheap to leave.

**Q: When would you add vector search to an existing system?**
**Short:** Vector search is worth adding once semantic similarity, recommendations, or deduplication are needed, starting with pgvector first.

Add vector search when: (1) Users need semantic search (find documents similar in meaning, not just keyword matches). (2) Recommendation system requires similarity search over embeddings. (3) Deduplication requires finding near-duplicate records. Implementation path: (1) Start with pgvector (PostgreSQL extension) if your data is already in PostgreSQL and the HNSW index fits in RAM (about 82 GB for 10M vectors of 1536 dimensions). No additional infrastructure. (2) Migrate to a dedicated vector database (Pinecone, Qdrant, Weaviate) when: dataset exceeds pgvector's practical scale, multi-modal search is required (text + images), or query patterns (filtering + vector search, multi-tenant isolation) exceed pgvector's capabilities. The pgvector-to-dedicated-vector-DB migration is straightforward (same vectors, same embedding model, just different index store).

**Q: How do you handle a team disagreeing on database selection?**
**Short:** Resolving a database selection disagreement means agreeing on requirements first, then running a time-boxed proof of concept instead of debating.

Structure the decision: (1) Document requirements explicitly and agree on them first — most database selection disagreements are actually requirement disagreements. (2) Run a time-boxed proof of concept with both candidates: 2 weeks, production-realistic benchmark, specific acceptance criteria agreed in advance. (3) Weight the scorecard by requirements, not by opinion. (4) Consider team expertise explicitly — a technically superior database with no internal expertise has hidden costs. (5) Accept that there is rarely a "wrong" answer among the top candidates — PostgreSQL, MySQL, and MongoDB can all work for many applications. The cost of the wrong process (heated debate, long meetings, no decision) often exceeds the cost of a reasonable but suboptimal choice. Make a decision with explicit requirements and a revisit date (6 months).

**Q: What went wrong when a team chose DynamoDB for payment processing without checking its consistency model?**
**Short:** A team double-charged a payment because DynamoDB's default eventually consistent read missed a just-completed write, which ConsistentRead=true would have caught.

The team relied on DynamoDB's default eventually consistent reads for a payment status check, which can return a replica lagging behind the latest write. A read landing roughly 500ms behind the primary meant the status check didn't see a payment that had just completed, and the application processed the same payment a second time as a result. This is a direct consequence of not reading the consistency model documentation before building a transactional flow on top of a database whose default read mode trades consistency for latency and cost. Use `ConsistentRead=true` for any read that gates a state-changing decision, and confirm a database's default consistency guarantees match your correctness requirements before committing to it.

**Q: Why might self-hosted PostgreSQL cost more per year than AWS RDS despite RDS's higher per-hour price?**
**Short:** Self-hosted PostgreSQL often costs more overall because engineer operational time dwarfs the managed service's hourly price premium.

Self-hosted PostgreSQL's true annual cost includes engineer time for operations, HA setup, and upgrades, and that operational cost dwarfs what a managed service charges as its premium. A self-hosted HA pair of 4 vCPU / 32GB nodes with 2TB each runs about $622 a month in EC2 and gp3 at us-east-1 on-demand list, roughly $7,500 a year, but adding about $62,500 for a quarter of an engineer's time brings the real total near $70,000 — while RDS PostgreSQL Multi-AZ for the same workload is about $1,127 a month, roughly $13,500 a year, with no dedicated ops time. RDS costs 1.8x more per month and still wins TCO by about 5x, because the ops line is 89% of the self-hosted total. The comparison flips at large enough scale, since the FTE cost is roughly fixed while the managed premium scales with compute — here you would need roughly ten times the compute before it crossed over — or when a team already has full-time DBA capacity that other work is paying for anyway. Calculate total cost of ownership including engineer time, not just the infrastructure line items, and re-run it with current list prices rather than inheriting anyone else's numbers.

---

## 13. Best Practices

- **Document requirements before evaluating databases** — start with an access pattern matrix, not a feature comparison.
- **Default to PostgreSQL** for new projects; add specialized databases only when requirements prove they are necessary.
- **Benchmark with production data, not synthetic data** — cardinality distribution, query patterns, and skew must match reality.
- **Calculate TCO including operational cost** — a managed database that costs 2× more in compute may save 1 DBA FTE.
- **Define your polyglot persistence exit criteria** — before adding a second database, define the conditions that would make you remove it.
- **Test the migration path before committing** — can you migrate from Database A to Database B if requirements change? How painful is it?
- **Align with cloud provider capabilities** — AWS-native shops benefit from DynamoDB, ElastiCache, and Aurora ecosystem (IAM auth, native monitoring, managed HA).
- **Never let a vendor make the selection** — vendors optimize for their own product; your decision must optimize for your requirements.

---

## 14. Case Study

**Scenario**: A Series A healthcare startup is building a patient engagement platform: patient profiles, appointment booking, care plan tracking, and clinical messaging. Initial scale: 50K patients, growing to 5M in 3 years. HIPAA compliance required. Engineering team of 8, all with SQL experience.

**Requirements analysis**:
```
Consistency:     Strong ACID required (appointments, care plans)
Query patterns:  Complex SQL (patient history, provider schedule, care plan joins)
Write throughput: Low (50K patients × 5 writes/day = 250K/day = ~3 writes/second)
Read throughput: Moderate (50K DAU × 20 reads/day = 1M/day = ~12 reads/second)
Scale (3yr):    5M patients × same ratios = ~1.4K TPS combined (easily single DB)
Team expertise:  SQL (all 8 engineers)
Compliance:     HIPAA (encryption, access controls, audit logging)
Budget:         $5-10K/month database budget
```

**What the formula is telling you.** "Users times actions per user per day, divided by 86,400 — that is the entire capacity estimate, and when it lands three orders of magnitude below the engine's ceiling, the selection question has already answered itself." The purpose of this arithmetic is not precision; it is to establish that precision does not matter here.

| Symbol | What it is |
|--------|------------|
| patients / DAU | The population generating load |
| actions/user/day | Writes or reads a single user causes in a day |
| `/ 86,400` | Converts a daily total into a sustained per-second rate |
| headroom | Ceiling divided by required rate — what buys years without re-architecting |

**Walk one example.** Day one and the three-year projection, against the same single PostgreSQL node:

```
  writes   50,000 patients  x   5 writes/day  =    250,000/day  /86,400  =    2.9 /sec
  reads    50,000 DAU       x  20 reads/day   =  1,000,000/day  /86,400  =   11.6 /sec
                                                                            --------
  combined day-one load                                                       14.5 /sec

  3-year projection: 5,000,000 patients at the same ratios  ->  100x everything
     writes  289.4 /sec     reads  1,157.4 /sec     combined  1,446.8 /sec

  Headroom, measured per path. Reads and writes do not contend for the same
  resource, so dividing a WRITE threshold into a combined read+write figure
  answers the wrong question.

  writes, against the 50,000 planning threshold for sustained durable writes
     day one       50,000 /     2.9   =  17,241x
     year three    50,000 /   289.4   =     173x

  reads, against nothing close to a ceiling
     year three  1,157 /sec, on an engine measured in the millions of read TPS
     per node -- and a read replica is available long before that matters
```

A hundred and seventy times write headroom *after* a hundredfold growth is what "boring choice, correct choice" looks like as a number. It also frames the deferred decisions honestly: the Citus sharding milestone noted below is not a hedge, it is the point where headroom finally becomes single-digit. Notice too what dominates the estimate — reads outnumber writes 4 to 1, which is why a read replica appears in the chosen architecture and sharding does not.

**Decision: PostgreSQL (RDS Multi-AZ)**

```
Primary: RDS PostgreSQL 18, db.r6g.xlarge (4 vCPU, 32GB RAM, Multi-AZ)
  Cost: ~$656/month instance (us-east-1 on-demand) + storage at $0.23/GB Multi-AZ

Replica: 1 Single-AZ read replica for reporting queries
  Cost: ~$329/month instance + storage at $0.115/GB

Security:
  - Encryption at rest (AWS KMS)
  - TLS 1.2+ required (sslmode=verify-full)
  - RLS for patient data isolation (provider sees only their patients)
  - pgAudit for DDL + sensitive table DML
  - Credentials in AWS Secrets Manager (auto-rotated 30 days)

Extensions:
  - pgAudit (HIPAA audit logging)
  - pg_stat_statements (performance monitoring)

Monitoring:
  - CloudWatch: CPU, connections, replica lag
  - pganalyze: query performance, index recommendations

3-year scaling plan:
  At 5M patients → ~1,450 TPS combined → same instance class, scale vertically
  At 100M patients → evaluate Citus extension for sharding (milestone, not now)

Not chosen:
  MongoDB: team lacks NoSQL expertise; ACID requirements; migration risk
  DynamoDB: no complex SQL; team lacks NoSQL expertise; HIPAA complexity
  Aurora: comparable list price, but its per-request I/O billing makes the monthly
          number vary with workload for no benefit at 15 TPS; RDS is predictable
  Cassandra: massive operational overhead for a 3-writes/second workload
```

**Result after 18 months**: Platform at 800K patients — about 230 requests/second sustained at the same per-user ratios, peaking near 700. PostgreSQL at 12% CPU. Zero performance issues. Team shipped 40 new features without any database operational incidents. The "boring" choice proved to be correct.
