# Scalability

## 1. Concept Overview

Scalability is the ability of a system to handle a growing amount of work by adding resources. A scalable system maintains acceptable performance levels as the load increases — whether that load is more users, more data, more transactions, or more geographic regions.

**Why it matters:**
- Systems that cannot scale either crash under load or require expensive rewrites
- Scaling decisions made early in architecture have long-lasting impact
- Poor scalability leads to degraded user experience, lost revenue, and reputation damage
- Modern distributed systems are designed from the ground up for scalability

Scalability is not just about handling more traffic — it also encompasses data volume growth, geographic expansion, and feature complexity over time. A system might scale in compute but not in storage, or scale in reads but not writes.

**Two dimensions of scalability:**
- **Load scalability**: Handle more concurrent users or requests
- **Data scalability**: Handle larger datasets without degradation

---

## 2. Intuition

> **One-line analogy**: Scalability is like a restaurant that can add more tables and waitstaff as customers increase, rather than making one waiter run faster.

**Mental model**: Vertical scaling (bigger server) is like hiring a superhero waiter — there's a physical ceiling to how fast one person can work. Horizontal scaling (more servers) is like hiring more normal waiters — you can keep adding indefinitely, but now you need a host to route customers (load balancer) and a way to share information between waiters (distributed coordination). The goal: make the system stateless so any server can handle any request.

**Why it matters**: Scalability is the difference between a startup app that crashes at 1000 users and a production system serving 1 billion users. The architectural decisions made early (stateless services, database replication, caching) determine how easily you can scale later.

**Key insight**: The hardest part of scaling isn't adding more servers — it's managing shared state (databases, sessions, caches) as the system grows. Stateless application servers are trivial to scale; stateful databases are the bottleneck.

---

## 3. Core Principles

### 1. Statelessness
Each request contains all information needed to process it. No server-side session state means any server can handle any request, enabling horizontal scaling.

### 2. Loose Coupling
Components communicate through well-defined interfaces. Changing or scaling one component does not require changing others. This allows independent scaling of bottlenecks.

### 3. Asynchronous Processing
Offload slow or non-critical work to background queues. The user gets an immediate response; the heavy lifting happens later. This prevents blocking under load.

### 4. Partitioning / Sharding
Divide data and work into independent chunks that can be distributed across machines. No single node should become a bottleneck due to data concentration.

### 5. Caching
Serve repeated reads from fast in-memory stores instead of hitting the database every time. Reduces load on backend systems dramatically.

### 6. Avoiding Single Points of Failure (SPOF)
Redundancy at every layer. If any single component can take down the system, it will become a scaling bottleneck at high traffic.

### 7. Elastic Capacity
Provision resources dynamically in response to actual load rather than peak estimates. Cloud infrastructure enables this through auto-scaling groups.

---

## 4. Types / Architectures / Strategies

### Vertical Scaling (Scale Up)
Add more resources to a single machine — more CPU cores, RAM, or faster disks.

- **Pros**: Simple, no code changes required, no distributed systems complexity
- **Cons**: Hardware limits exist, single point of failure, downtime during upgrades, expensive at the high end
- **Use when**: Application is hard to distribute (e.g., relational database primary), load increase is modest, team lacks distributed systems experience

### Horizontal Scaling (Scale Out)
Add more machines to a pool. Traffic is distributed across all instances.

- **Pros**: No upper limit (theoretically), commodity hardware, fault tolerant, can scale down to save cost
- **Cons**: Requires stateless application design, more complex operations, data consistency challenges
- **Use when**: Application is stateless or can be made stateless, load is highly variable, fault tolerance is required

### Database Scaling Strategies

**Read Replicas**: Route read queries to replicas, writes only to primary. Works well when read:write ratio is high (most apps).

**Sharding (Horizontal Partitioning)**: Split data across multiple databases by a shard key (user ID, geography, etc.).

**Vertical Partitioning**: Split tables across databases by column groups. E.g., user profile columns in one DB, user activity in another.

**CQRS (Command Query Responsibility Segregation)**: Separate read and write models entirely. Optimized data stores for each.

### Auto-Scaling
Automatically add or remove instances based on metrics:
- **Reactive scaling**: Scale based on current CPU/memory/request-rate thresholds
- **Predictive scaling**: Scale based on historical patterns (e.g., pre-warm before daily traffic spike)
- **Scheduled scaling**: Manual schedule for known traffic events
- **Scale to zero**: Remove every instance while idle. Kubernetes v1.37 lets the HPA do this (`minReplicas: 0`, `HPAScaleToZero` feature gate, Beta and on by default), but only with an object or external metric such as queue depth, because CPU and memory come from running Pods and read nothing at zero

### Stateless Design Strategies
- Store session data in external stores (Redis, DynamoDB)
- Use JWT tokens instead of server-side sessions
- Store uploaded files in object storage (S3), not local disk
- Externalize all configuration (environment variables, config service)

### Back-of-the-Envelope Capacity Estimation

Every scaling decision on this page is downstream of an arithmetic question: *how much?* A
design that cannot say how many servers, how many terabytes, and how many dollars is a
diagram, not a design — and a 2026 interview grades cost and sizing explicitly rather than
treating them as bonus points. The estimate does not have to be right. It has to be **fast,
stated aloud, and within about 2x**, because its only job is to decide which architecture is
even in scope.

**Estimate four axes, always in this order.** Each falls out of the one before it:

| Axis | Derived from | Decides |
|---|---|---|
| **QPS** | DAU x actions/user/day, converted to peak | Server count, connection-pool sizing, whether a cache is mandatory |
| **Storage** | writes/day x bytes/write x retention x replication | Database choice, sharding, whether it fits on one machine |
| **Bandwidth** | QPS x payload size | CDN necessity, egress cost, NIC saturation |
| **Connections** | concurrent users x connections/user | Push vs. poll, load-balancer and gateway fleet size |

**The four rules that keep the arithmetic honest.**

1. **Peak, never average.** `avg QPS = daily_ops / 86,400` (round 86,400 to 100k and take the
   error). Real traffic is not flat: apply a peak factor of **3x** for a consumer app with a
   daily cycle, and 5-10x if the product has scheduled events (a match kickoff, a flash sale,
   a daily reset). Sizing on average QPS is the single most common estimation error, and it
   fails at exactly the moment anyone is watching.
2. **Replication multiplies storage; it does not multiply QPS capacity for writes.** Three
   replicas means **3x** the bytes on disk, and every write is applied three times. Read
   capacity scales with replicas; write capacity does not.
3. **Indexes are not free.** Budget **20-40%** on top of raw row bytes for secondary
   indexes, and remember that every added index taxes every write.
4. **Storage is meaningless without a retention window.** "1 TB/day" is not a number; "1
   TB/day retained 90 days, then downsampled" is.

**Worked example — a photo-sharing service at 10M DAU.**

```
Given: 10M DAU, 5 photo views/user/day, 0.2 uploads/user/day, 500 KB average photo,
       3x replication, 1 year retention.

READ QPS
  10M DAU x 5 views/day        = 50M views/day
  50M / 86,400 s               ~ 580 QPS average
  x 3 peak factor              ~ 1,700 QPS peak     <- size the read tier for this

WRITE QPS
  10M DAU x 0.2 uploads/day    = 2M uploads/day
  2M / 86,400                  ~ 23 QPS average
  x 3                          ~ 70 QPS peak        <- trivially small; writes are not the problem

STORAGE
  2M uploads/day x 500 KB      = 1 TB/day raw
  x 3 replication              = 3 TB/day
  x 365 days                   ~ 1.1 PB/year        <- object storage, not a database

BANDWIDTH (egress)
  1,700 QPS x 500 KB           ~ 850 MB/s ~ 6.8 Gbps sustained
  50M views/day x 500 KB       = 25 TB/day egress = 750 TB/month
  at AWS tiered list price     ~ $41,000/month      <- a CDN is not an optimization here,
                                                      it is the difference between viable
                                                      and not
SERVERS
  1,700 QPS / 500 QPS per node ~ 4 nodes, x2 for headroom and AZ redundancy = 8
```

Four lines of arithmetic changed the design: writes are negligible, reads are large but
cacheable, storage belongs in object storage rather than a database, and **egress is the
dominant cost** — so the CDN and the cache-hit-rate target are the load-bearing decisions,
not the application tier. That is what the estimate is for.

**Re-size at 10x before you commit.** Multiply DAU by ten and re-read the four numbers:
17,000 QPS, 11 PB/year, 68 Gbps, about $380k/month egress. If an architecture survives the 10x
pass with the same shape and only more instances of each box, it scales. If a box has to
change *kind* — one Postgres becomes a sharded fleet, one region becomes many — that is
where the interesting design work is, and naming it is worth more than the estimate itself.

**Latency numbers worth memorizing.** Every capacity claim eventually reduces to "how long
does this operation take". Carry one ladder, in orders of magnitude, and scale it to human
time so the ratios stick:

| Operation | Time | If 1 ns were 1 second |
|---|---|---|
| L1 cache reference | ~1 ns | 1 second |
| Branch mispredict | ~3 ns | 3 seconds |
| L2 cache reference | ~4 ns | 4 seconds |
| Main memory reference | ~100 ns | 1.7 minutes |
| Compress 1 KB (Snappy) | ~2 us | 33 minutes |
| SSD random read | ~16 us | 4.4 hours |
| Read 1 MB sequentially from memory | ~50 us | 14 hours |
| Read 1 MB sequentially from NVMe SSD | ~200 us | 2.3 days |
| Round trip within the same datacenter | ~500 us | 5.8 days |
| Disk seek (spinning) | ~2 ms | 23 days |
| Read 1 MB sequentially from disk | ~5 ms | 58 days |
| Round trip California to Netherlands | ~150 ms | 4.8 years |

The two ratios that decide architectures: **a memory reference is roughly 100x faster than
an SSD random read and about a million times faster than a cross-continent round trip**, which is why a cache hit and a cache miss
are different products; and a **same-datacenter round trip is ~500 us**, which is why a
request that makes 20 sequential service calls has already spent 10 ms before doing any work
— the argument for parallel fan-out over a call chain.

---

## 5. Architecture Diagrams

### Vertical vs Horizontal Scaling

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph V["Vertical Scaling<br/>(Scale Up)"]
        direction LR
        vsrc(["All traffic"]) --> big["Big Server<br/>64 cores · 512GB RAM<br/>10TB SSD"]
    end

    subgraph H["Horizontal Scaling<br/>(Scale Out)"]
        direction LR
        hsrc(["All traffic"]) --> lb{"Load Balancer"}
        lb --> a["Server A"]
        lb --> b["Server B"]
        lb --> c["Server C"]
    end

    V ~~~ H

    class vsrc,hsrc io
    class big lossN
    class lb mathOp
    class a,b,c train
```

The single big server (red) has a hard ceiling and is a single point of failure; the load balancer (orange) turns "add a server" into a routing decision instead of a hardware upgrade, so the horizontally scaled fleet (green) can keep growing indefinitely.

### Three-Tier Scalable Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    users(["Users / Clients"]) --> cdn["CDN<br/>Edge Cache"]
    cdn --> lb{"Load Balancer"}

    subgraph AppTier["Stateless App Tier"]
        direction LR
        s1["App S1"]
        s2["App S2"]
        s3["App S3"]
    end

    lb --> s1
    lb --> s2
    lb --> s3

    join1((" "))
    s1 --> join1
    s2 --> join1
    s3 --> join1

    subgraph Shared["Shared Services"]
        direction LR
        cache@{ icon: "logos:redis", form: "square", label: "Redis", pos: "b", h: 44 }
        queue@{ icon: "logos:kafka", form: "square", label: "Kafka", pos: "b", h: 44 }
    end

    join1 --> cache
    join1 --> queue

    subgraph DataLayer["Data Layer"]
        direction LR
        dbp[("DB Primary")]
        dbr[("DB Read<br/>Replica")]
    end

    cache --> dbp
    queue --> dbp
    dbp -.->|"replication"| dbr

    class users io
    class cdn base
    class lb mathOp
    class s1,s2,s3 train
    class dbp base
    class dbr frozen
    class join1 mathOp
```

Every app instance in the stateless tier (green) is identical and horizontally scaled, so the load balancer (orange) can route to any of them; the primary database (gold) takes all writes and ships a replication stream to the read replica (purple) exactly as described in the Database Scaling Mechanics below.

### Auto-Scaling Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    metrics(["Metrics<br/>CPU · RPS · Latency"]) --> ctrl["Auto-Scaling Controller<br/>(CloudWatch / HPA)"]
    ctrl --> decision{"Scale Out<br/>Decision"}
    decision --> n1["Instance N+1"]
    decision --> n2["Instance N+2"]

    class metrics req
    class ctrl mathOp
    class decision mathOp
    class n1,n2 train
```

The controller (orange) continuously watches incoming metric signals (teal) and, once a threshold is breached, provisions new instances (green) that register with the load balancer's target group.

---

## 6. How It Works — Detailed Mechanics

### Horizontal Scaling Mechanics

1. A load balancer sits in front of the application tier
2. Multiple identical stateless application instances run behind it
3. Each incoming request is routed to one of the available instances
4. Because instances are stateless (no local session), any instance can handle any request
5. When CPU or memory thresholds are breached, the auto-scaler provisions new instances
6. New instances register with the load balancer's target group and start receiving traffic
7. When load drops, instances are decommissioned (drain connections first, then terminate)

### Stateless Design Mechanics

Without statelessness, horizontal scaling breaks:
- User logs in on Server A, session stored in memory
- Next request goes to Server B (different server) — session not found — user appears logged out

Solution: Externalize all state.
- Sessions go into Redis (shared across all servers)
- File uploads go to S3 (shared object storage)
- Config comes from environment or a config service
- Any server in the pool can pick up any request

### Database Scaling Mechanics

**Read Replicas:**
1. Primary handles all writes
2. Replication stream (binary log) ships changes to replicas
3. Application routes read queries to replicas via a read endpoint
4. Replicas may lag slightly (replication lag) — acceptable for non-critical reads

**Sharding:**
1. Choose a shard key (e.g., `user_id % N`)
2. Each shard is an independent database storing a subset of rows
3. Application or a shard router determines which shard to query
4. Cross-shard queries are expensive — design queries to stay within one shard

### Why Throughput Stops Tracking Node Count

The Tradeoffs table calls horizontal scaling's upper bound "theoretically unlimited," and the
word doing the work is *theoretically*. Real fleets stop scaling, and then get **slower** as you
add nodes. Neil Gunther's Universal Scalability Law (1993) puts a name and a shape on why:

```
C(N) = N / (1 + a(N - 1) + b * N * (N - 1))
```

- `N` — nodes, cores, or threads you added
- `C(N)` — throughput relative to one node (`C(1) = 1`)
- `a` (**contention**) — the fraction of work that must serialize: a lock, the single database
  primary, a shared queue. Grows **linearly** with `N`
- `b` (**coherency**) — the cost of keeping `N` copies of state agreed: cache invalidation
  chatter, gossip, cross-shard reads, distributed locks. Grows **quadratically**, because every
  node may have to talk to every other one

Set `b = 0` and this collapses to Amdahl's Law, whose ceiling is `1/a` — with 3% serial work you
never exceed 33x however many machines you buy. The coherency term is the part distributed
systems add, and it does something Amdahl's Law cannot: the curve turns over. Throughput peaks
at `N* = sqrt((1 - a) / b)` and **declines past it** — the retrograde region, where the honest
capacity action is to remove nodes.

Worked, with `a = 0.03` and `b = 0.0001`:

```
  C(10)  =  10 / (1 + 0.03x9   + 0.0001x10x9)   =  10 / 1.279  =  7.8x
  C(50)  =  50 / (1 + 0.03x49  + 0.0001x50x49)  =  50 / 2.715  = 18.4x
  C(100) = 100 / (1 + 0.03x99  + 0.0001x100x99) = 100 / 4.960  = 20.2x
  C(200) = 200 / (1 + 0.03x199 + 0.0001x200x199)= 200 / 10.95  = 18.3x   <- worse than 100

  peak at N* = sqrt((1 - 0.03) / 0.0001) = sqrt(9,700) = 98.5 nodes
  Amdahl ceiling if coherency were free (b = 0): 1 / 0.03 = 33x
```

```mermaid
xychart-beta
    title "Relative throughput vs node count (a = 0.03, b = 0.0001)"
    x-axis ["10 nodes", "50 nodes", "100 nodes", "200 nodes"]
    y-axis "Throughput vs 1 node" 0 --> 25
    bar [7.8, 18.4, 20.2, 18.3]
```

Twenty times the throughput for two hundred times the hardware, and the last hundred nodes made
it worse. Practically: this is the model behind "we doubled the fleet and p99 got worse." The
lever is never more nodes — it is shrinking `a` (remove the serialization: shard the write
primary, drop the distributed lock) and shrinking `b` (remove the chatter: partition so nodes
need not agree, accept eventual consistency, stop broadcasting invalidations). Fit `a` and `b`
from two or three real load tests before buying capacity, because the fit tells you whether you
are short of nodes or short of independence.

---

## 7. Real-World Examples

### Netflix
- Runs entirely on AWS, using horizontal scaling across hundreds of microservices
- Each microservice scales independently based on its own load profile
- Uses Cassandra (horizontally scalable NoSQL) for user viewing history — petabytes of data
- CDN (Open Connect) scales content delivery by caching popular video at edge nodes globally
- During the 2020 COVID surge, Netflix scaled rapidly by adding AWS capacity within hours

### Amazon
- "The Bezos API Mandate" — all teams must expose functionality as services, enabling independent scaling
- DynamoDB was invented by Amazon to replace relational databases that couldn't scale horizontally
- EC2 Auto Scaling Groups automatically add capacity during Prime Day traffic spikes
- SQS decouples order processing — the order intake can scale independently of fulfillment

### Google
- Google Search is horizontally scaled across thousands of machines globally
- Bigtable (and later Spanner) were built specifically to scale beyond what traditional RDBMS could handle
- Colossus (successor to GFS) scales distributed file storage across data centers
- GKE (Google Kubernetes Engine) auto-scales containers based on CPU/memory/custom metrics

### Twitter
- Through the late 2000s Twitter was famous for the "Fail Whale" — the Rails monolith and its single MySQL primary were not horizontally scalable, and the re-architecture ran through roughly 2010-2013
- Rewrote core systems to be stateless, moved sessions to Memcached
- Sharded MySQL by user ID to scale the database tier
- Moved to fanout-on-write home timelines kept in Redis lists to scale feed reads

---

## 8. Tradeoffs

| Aspect | Vertical Scaling | Horizontal Scaling |
|--------|-----------------|-------------------|
| Complexity | Low | High |
| Cost at scale | Very high | Moderate |
| Upper bound | Hard limit | Theoretically unlimited |
| Fault tolerance | Low (SPOF) | High |
| Latency | Low (no network hops) | Slightly higher (distributed) |
| Data consistency | Simple | Challenging |
| Operational overhead | Low | High |

### What You Gain
- Higher throughput (more requests per second)
- Better fault tolerance (redundant instances)
- Cost efficiency (scale down when idle)
- Geographic distribution (serve users closer to their location)

### What You Lose
- Simplicity — distributed systems are fundamentally harder to reason about
- Consistency guarantees — CAP theorem forces tradeoffs
- Operational predictability — more moving parts means more failure modes
- Development velocity early on — premature optimization is real
- Cold-start latency when scaling from zero: the autoscaler must see the metric, schedule a Pod, and boot the app before the first request is served, and a Kubernetes Service does not buffer requests while no Pod is ready, so request-driven workloads need a buffering layer in front (Knative, KEDA HTTP add-on) or a floor of one replica

---

## 9. When to Use / When NOT to Use

### When to Use

- **Expecting 10x+ traffic growth** in the next 12-18 months
- **Traffic is highly variable** (e.g., retail with Black Friday spikes)
- **High availability requirements** — users expect 99.9%+ uptime
- **Multiple geographic regions** need to be served with low latency
- **Data volume is growing** beyond what a single machine can handle efficiently
- **Team is large enough** to manage distributed system complexity
- **Cost optimization matters** — need to scale down during off-peak hours

---

### When NOT to Use

- **Early-stage startup** with no proven traffic — over-engineering kills velocity
- **Internal tool or low-traffic service** — YAGNI (You Ain't Gonna Need It)
- **Strong consistency is required** and the team lacks distributed systems expertise
- **Budget is extremely tight** — horizontal scaling infrastructure has overhead costs
- **Team size is 1-3 engineers** — operational complexity of distributed systems is a burden
- **Compliance or data residency** requirements prevent distributing data across regions

---

## 10. Common Pitfalls

### 1. Premature Optimization
Designing for 100M users before you have 1,000. The "premature scalability" tax is real — it slows down feature development and adds complexity before it's needed.

### 2. Shared Mutable State
Storing state (sessions, uploads, config) on the local server filesystem or in-process memory. The moment you add a second server, things break in subtle, hard-to-debug ways.

### 3. The N+1 Query Problem
Loading a list of 100 items and then making 100 individual database queries (one per item). At scale, this becomes catastrophic. Use eager loading or batch queries.

### 4. Missing Database Indexes
A query that runs in 10ms on 10,000 rows may run in 10 seconds on 10,000,000 rows without proper indexes. Indexes are the first line of defense before scaling the database.

### 5. Ignoring the Database Tier
Scaling the application tier without addressing the database. The database becomes the bottleneck. Always look at query counts, slow query logs, and connection pool exhaustion.

### 6. Not Testing at Scale
System tests run on 1% of production data. Bugs only surface at 100x load. Load test regularly in a staging environment.

### 7. Unbounded Connection Pools
Each application server opens N connections to the database. With 50 app servers each with a pool of 20, that's 1,000 connections to the DB — often exceeding its limit. Use a connection pooler (PgBouncer).

### 8. Synchronous Fanout
Sending an email, updating analytics, and refreshing a cache all synchronously as part of a user request. Each dependency increases latency and failure risk. Move non-critical work to async queues.

### 9. Sizing on Average QPS Instead of Peak

*Broken:* "50M requests a day divided by 86,400 is 580 QPS, so four servers at 500 QPS each
with one spare." The fleet is correctly sized for 3 a.m. and 40% short at 8 p.m., and the
first thing that happens under real peak is that queues build, latency climbs, health checks
start timing out, and the load balancer removes healthy nodes — turning a 40% shortfall into
an outage.

*Fix:* size for peak, and derive peak explicitly rather than assuming it. `peak = average x
peak_factor`, with a peak factor of 3x for a normal consumer diurnal cycle and 5-10x when the
product has scheduled events. Then add headroom for the AZ you are willing to lose: with
three AZs, the surviving two must carry 100% of peak, so provision to 150% of peak, not 100%.
For the 580 QPS example that is 1,700 QPS peak, ~4 nodes of capacity, provisioned as 8.

### 10. Storage Estimates That Forget the Multipliers

Raw row bytes are never the answer. A "100 GB of user data" estimate becomes ~450 GB in
practice: **x3** for replication, **+20-40%** for secondary indexes, plus WAL and backup
copies, and the number is meaningless anyway until a retention window is attached — "10 GB
per day" without "kept for 2 years" does not size anything. Quote every storage figure as
`raw x replication x (1 + index overhead) x retention`, and say the retention aloud.

### 11. Ignoring Egress Cost Until the Bill Arrives

Compute and storage are the numbers people estimate; **egress is usually the one that
dominates** for any media-serving system. At AWS tiered list prices ($0.09/GB for the first
10 TB, falling to $0.05/GB past 150 TB), 750 TB of monthly cloud egress is about $41,000/month — often more than the entire application tier. This is why
"add a CDN" is a capacity decision, not a latency optimization: moving the cache-hit rate
from 80% to 95% cuts that bill by 75%. Estimate bandwidth as its own axis, in dollars, every
time.

---

## 11. Technologies & Tools

### Application Scaling
- **Kubernetes (k8s)** - Container orchestration with the Horizontal Pod Autoscaler (HPA), which scales to zero replicas on object or external metrics since v1.37
- **Auto Scaling** — EC2 auto-scaling groups with lifecycle hooks
- **Cloud Run** — Google serverless containers that scale to zero
- **AWS Lambda**, **Cloud Run functions** — function-level scaling, no server management

### Load Balancers
- **Nginx** — High-performance L7 load balancer and reverse proxy
- **HAProxy** — Extremely fast L4/L7 load balancer
- **Managed load balancers:** **AWS ALB**, **AWS NLB** — auto-scaling integration
- **Envoy** — Modern L7 proxy used in service meshes

### Stateless Session Management
- **Redis** — In-memory key-value store for session externalization
- **JWT (JSON Web Tokens)** — Stateless authentication tokens — no server-side storage needed

### Database Scaling
- **ProxySQL / PgBouncer** — Database proxy and connection pooler
- **Vitess** — MySQL sharding and scaling (built at YouTube)
- **Citus** — PostgreSQL extension for horizontal sharding
- **Amazon RDS Aurora** — Auto-scaling storage, read replicas, multi-AZ

### Distributed Databases (Built for Scale)
- **Cassandra** — Masterless, linear horizontal scaling, built for write-heavy workloads
- **DynamoDB** — Fully managed, single-digit millisecond at any scale
- **CockroachDB** — Distributed SQL with horizontal scaling and strong consistency

---

## 12. Interview Questions with Answers

**Q: What is the difference between horizontal and vertical scaling?**
**Short:** Vertical scaling upgrades one machine; horizontal scaling adds more machines with no hard upper bound.

Vertical scaling adds resources (CPU, RAM) to one machine. Horizontal scaling adds more machines. Horizontal scaling is preferred for large-scale systems because it has no hard upper bound, enables fault tolerance, and allows cost-efficient auto-scaling.

**Q: What does it mean for an application to be "stateless," and why does it matter for scalability?**
**Short:** A stateless application keeps no per-user data in server memory, so any instance can serve any request.

A stateless application stores no per-user data in server memory between requests. All state lives in external stores (databases, caches). This matters because any server instance can handle any request, enabling unrestricted horizontal scaling.

**Q: How would you scale a read-heavy application?**
**Short:** Add read replicas, a caching layer, a CDN for static assets, and horizontally scale the app tier.

Add read replicas to the database and route reads to them. Add a caching layer (Redis/Memcached) for frequently read data. Use a CDN for static assets. Scale the application tier horizontally with a load balancer.

**Q: What is database sharding and what problem does it solve?**
**Short:** Sharding partitions data across servers by a shard key so no single database has to hold or serve it all.

Sharding partitions data across multiple database servers by a shard key. It solves the problem of a single database being too slow or too full for the workload. Each shard handles a subset of the data, enabling both read and write scaling.

**Q: What is the CAP theorem and how does it relate to scaling?**
**Short:** During a network partition a distributed system must give up either consistency or availability, and partitions are unavoidable at scale.

CAP states that when a network partition happens, a distributed system must choose between consistency and availability. It cannot opt out of partition tolerance. Since network partitions are unavoidable at scale, systems must choose between strong consistency (CP, e.g., HBase) and high availability (AP, e.g., Cassandra).

**Q: How does auto-scaling work in AWS?**
**Short:** An Auto Scaling Group adds or removes instances when a CloudWatch metric crosses a policy threshold.

Auto Scaling Groups monitor CloudWatch metrics (CPU, network I/O, custom metrics). When a metric breaches a threshold, a scaling policy triggers: add instances (scale out) or remove instances (scale in). New instances launch from an AMI or launch template and register with a load balancer.

**Q: What is the thundering herd problem and how do you mitigate it?**
**Short:** A thundering herd hits the database with many simultaneous regeneration requests right after a cache expires.

When a cache expires, many concurrent requests simultaneously hit the database to regenerate the cache, overwhelming it. Mitigate with: mutex locking (only one request regenerates), probabilistic early expiration, or staggered TTLs.

**Q: How would you design a system to handle 10x its current traffic in 6 months?**
**Short:** Combine caching, read replicas, horizontal app scaling, async queues, autoscaling, and a CDN — each multiplies capacity.

Profile current bottlenecks. Likely: add caching layer, add read replicas, scale app tier horizontally (if not already), move background jobs to async queues, set up auto-scaling, add a CDN for static assets. Each step gives a multiplier; combined they handle 10x.

**Q: What is connection pooling and why is it important at scale?**
**Short:** Connection pooling reuses pre-opened database connections instead of paying a new connection's setup cost per request.

Opening a database connection is expensive (auth, network handshake). Connection pooling maintains a pool of pre-opened connections that are reused across requests. Without it, each request opens a new connection — at scale this exhausts the database's connection limit and adds latency.

**Q: Explain the difference between latency and throughput. Which matters more?**
**Short:** Latency is time per request and throughput is requests per second, and a system can excel at one while lagging the other.

Latency is time per request (ms). Throughput is requests per second. Both matter: latency for user experience, throughput for capacity. They are not the same — a system can have low latency at low load but poor throughput. Load testing reveals both dimensions.

**Q: What is the shared-nothing architecture?**
**Short:** In a shared-nothing architecture, independent nodes share no disk or memory, removing contention points that block scaling.

Each node in the cluster is independent — no shared disk, no shared memory. Nodes communicate only via network messages. This maximizes horizontal scalability because there are no contention points. Cassandra and many NoSQL systems use this.

**Q: How would you scale a global application to serve users across 3 continents?**
**Short:** Deploy to multiple regions behind a latency-based global load balancer and replicate data across them.

Deploy instances in multiple geographic regions (AWS regions or GCP regions). Use a global load balancer (AWS Route 53 latency routing, Cloudflare) to route users to the nearest region. Replicate data across regions (active-active or active-passive). Use a CDN for static content.

**Q: A rolling deploy disconnects 1M WebSocket clients at once — what happens if they all reconnect immediately, and what's the fix?**
**Short:** Synchronized mass reconnects can exceed backend capacity, so clients need jittered exponential backoff to spread the wave.

Immediate reconnects arrive as a single synchronized wave that can exceed the backend's capacity by orders of magnitude, taking down infrastructure that was healthy seconds earlier. The Discord case study's third pitfall shows the blast: 1M simultaneous reconnects each triggered a Cassandra presence-load query, and Cassandra collapsed under 1M QPS — the original naive `on('disconnect', () => connect())` handler caused an 8-minute outage. The fix is two-sided: client-side exponential backoff with jitter (`delay = min(rand(0.5, 1.5) * 2^attempt seconds, 60s)`) spreads the reconnect wave over a full minute instead of one instant, and server-side, the presence cache is warmed in Redis before nodes accept new connections so each reconnect stops costing a cold database query — recovery improved to 95% of clients reconnected within 45 seconds. Build jittered backoff into any client that auto-reconnects, because a fleet of well-meaning clients retrying in lockstep is indistinguishable from a DDoS.

**Q: Why does adding more app servers sometimes make the database fall over, and what limits total connections at scale?**
**Short:** Each new app server adds its own connection pool, so scaling the app tier multiplies total database connections until the limit is hit.

Every app server holds its own pool of database connections, so scaling the app tier multiplies total connections until the database's limit is exhausted. Common Pitfall 7 gives the arithmetic: 50 app servers each with a modest pool of 20 is already 1,000 connections — often past a Postgres instance's practical limit, where each connection costs server-side memory and context-switching overhead even when idle. This is also why Common Pitfall 5 warns against scaling the application tier without looking at the database: the app tier is stateless and trivially scalable, but every new instance transfers more concurrency pressure onto the stateful tier that can't scale the same way. Put a connection pooler (PgBouncer, ProxySQL) between the app fleet and the database so thousands of app-side connections multiplex over a few dozen real database connections, and treat the total-connection budget as a first-class capacity constraint when sizing auto-scaling limits.

**Q: In the Discord case study, why does a message to a 500k-member guild fan out to only ~30k recipients?**
**Short:** Fan-out should target only currently connected sessions, since offline members can't receive a push anyway.

Discord fans out to currently connected sessions, not to all members, because pushing to offline members is pure waste — they can't receive a WebSocket write anyway. The case study's second pitfall shows the broken version: looping over all 500k members monopolized the gateway's event loop for 4 seconds, stalling every other message on that node, when only 5-10% of a large guild's members are online at any moment. The fix — presence-filtered fan-out from an in-memory presence map (`presence.online(guild_id)`) — cut 500k writes to ~30k, and pairs with per-session bounded queues (1024 messages, drop-from-head with a resync signal) so a slow client can't cause gateway OOM. When designing any fan-out path, ask what fraction of the nominal audience can actually consume the message right now, and filter to that set before doing the work.

**Q: The Discord-style case study grows through four scaling phases. Why not build the final actor-model architecture from day one?**
**Short:** Each architecture fit its own scale, and building the final complex design too early wastes effort on an unproven bottleneck.

Each architecture was the right one for its scale, and the bottleneck that forces the next phase can't be reliably predicted before you hit it. The case study's inflection table (a design exercise, not Discord's published history) shows the progression: a single Go server sufficed to 25k users, sharding the gateway by user_id carried it to 100k (the C10K file-descriptor wall), the Elixir actor model solved per-guild fan-out cost at 100k-5M, and moving member lists to ScyllaDB fixed Cassandra's GC-driven read latency beyond 5M. Building the BEAM actor fleet on day one would have been the "premature optimization" pitfall (Common Pitfall 1) — enormous operational complexity (the tradeoff table rates BEAM ops "Hard") purchased years before any bottleneck justified it, slowing feature development the whole time. Scale architecture in response to measured bottlenecks, but keep the cheap early options open — statelessness and clean sharding keys from day one are what make each migration possible without a rewrite.

**Q: You doubled the fleet from 100 to 200 nodes and throughput went DOWN — how is that possible?**
**Short:** Past a peak node count, coordination overhead in the Universal Scalability Law grows faster than added capacity, so throughput falls.

You entered the retrograde region of the Universal Scalability Law, where the cost of keeping nodes coherent grows faster than the capacity they add. Gunther's model, `C(N) = N / (1 + a(N-1) + b*N*(N-1))`, has two drag terms: contention `a` — work that must serialize, like a single write primary or a shared lock — which grows linearly with N, and coherency `b` — the cost of keeping N copies of state agreed, like cache invalidation chatter, gossip or cross-shard reads — which grows quadratically because every node may have to talk to every other one. With `a = 0.03` and `b = 0.0001`, throughput peaks at `N* = sqrt((1-a)/b) = 98.5` nodes at about 20.2x, and 200 nodes deliver 18.3x — measurably worse than 100 for twice the money. Set `b = 0` and the formula collapses to Amdahl's Law, which merely flattens at `1/a` (33x here); the turn-downward is what distributed coordination adds on top. The fix is never more nodes: shrink `a` by removing the serialization point and shrink `b` by partitioning so nodes do not need to agree, and fit both parameters from two or three real load tests before approving the next capacity purchase.

**Q: You are given "10 million daily active users" and nothing else — how do you get to a peak QPS number?**
**Short:** Multiply DAU by actions per user per day, divide by 86,400 for average QPS, then multiply by a peak factor of about 3.

Multiply DAU by an assumed actions-per-user-per-day, divide by 86,400 seconds, then apply a peak factor. For 10M DAU at 5 reads per user per day: 50M reads/day, divided by 86,400 gives roughly 580 QPS average, and a 3x peak factor gives about 1,700 QPS — the number you actually size for. Three things make or break this. State the actions-per-user assumption aloud, because it is the one number the interviewer may want to change and everything downstream moves with it. Use peak, never average: traffic follows a daily cycle, and a fleet sized for the mean is roughly 40% short at the evening peak, which is precisely when queueing turns a shortfall into an outage. And pick the peak factor from the product's shape — 3x for a normal consumer diurnal curve, 5-10x when there are scheduled events like a match kickoff, a flash sale, or a daily quest reset. Round aggressively while you do it (86,400 is 100k); a 15% arithmetic error changes nothing, and a 10x error changes the architecture.

**Q: How much storage does a 10M-DAU photo service need for a year, and what do people forget?**
**Short:** About 1.1 PB, because raw bytes must be multiplied by replication and retention and then padded for index overhead.

Roughly 1.1 PB, and the raw upload volume is only a third of it. Work it forward: 10M DAU at 0.2 uploads per user per day is 2M uploads/day; at 500 KB each that is 1 TB/day of raw bytes; three replicas make it 3 TB/day; over 365 days that is about 1.1 PB. The three things routinely forgotten are all multipliers rather than rounding errors — the **replication factor** (3x is the default assumption, and it multiplies bytes even though it does not multiply write capacity), **index and metadata overhead** (budget 20-40% on top of raw rows for anything stored in a database), and the **retention window**, without which a storage figure means nothing at all. Note what the number then tells you: a petabyte a year is not a database question, it is an object-storage question with a metadata index in front of it — so the estimate has already made an architectural decision before any boxes were drawn.

**Q: When is a 2x error in an estimate perfectly acceptable, and when is it disqualifying?**
**Short:** A 2x error is fine when it does not change the architecture, and disqualifying when it moves you across a capability boundary.

A 2x error is fine whenever both answers land on the same side of an architectural boundary, and fatal when they straddle one. The estimate exists to choose between designs, not to size a purchase order: 4 servers or 8 is a scaling-group parameter, so being 2x off costs nothing. But 200 GB versus 400 GB straddles nothing while 2 TB versus 20 TB decides single-node Postgres versus a sharded fleet, 500 GB versus 5 TB decides whether the working set fits in RAM, and 5 Gbps versus 50 Gbps decides whether a single region can serve the traffic at all. So the discipline is to notice which boundary you are near and tighten only that number — and to be conservative in the direction that is expensive to be wrong about, since under-provisioning storage is a migration and over-provisioning it is a line item. Order-of-magnitude errors are always disqualifying, which is why carrying units through every step and sanity-checking against a known scale ("this is claiming more photos per day than Instagram") matters more than precision.

**Q: You estimate 1,700 peak QPS and each node handles 500 QPS — how many nodes do you provision, and why not four?**
**Short:** Provision eight, because capacity must survive losing an availability zone and must leave headroom above the knee of the latency curve.

Eight, not four, and both extra factors are things a bare division hides. Start with the arithmetic: 1,700 / 500 is 3.4, so four nodes of raw capacity. Then apply failure headroom — if you run across three AZs and must survive losing one, the remaining two-thirds of the fleet has to carry 100% of peak, which means provisioning to roughly 150% of peak. Then apply utilization headroom: a queueing system's latency curve turns sharply upward as utilization approaches 100%, so the practical target is 60-70% utilization at peak, not 95%. Four nodes running at 85% during a normal peak have no room for a deployment, a GC pause, or a retry storm. Eight nodes gives about 4,000 QPS of capacity against 1,700 QPS of peak demand, survives an AZ loss, and leaves room for the traffic to be 50% larger than you guessed. Say the per-node 500 QPS aloud as an assumption too — it comes from a load test, and if you have not run one, it is a guess that everything above inherits.

---

## 13. Best Practices

1. **Measure before you optimize.** Profile first — identify the actual bottleneck before adding complexity.
2. **Design for statelessness from day one.** Retrofitting statelessness is painful. Use external session stores from the start.
3. **Use connection pooling.** Never connect application servers directly to the database without a pooler at scale.
4. **Index your queries.** Review the slow query log weekly. Add indexes for common query patterns.
5. **Separate read and write paths.** Even before sharding, using read replicas doubles your database capacity.
6. **Async everything non-critical.** Emails, notifications, analytics, audit logs — none of these need to happen in the request path.
7. **Set resource limits and circuit breakers.** A single slow dependency should not cascade and take down the entire system.
8. **Test at production scale.** Load test in staging regularly. Know your system's breaking point before users find it.
9. **Plan for graceful degradation.** When at capacity, shed non-critical load gracefully (return cached stale data, disable non-essential features) rather than crashing.
10. **Document your scaling runbook.** When the pager goes off at 2am, engineers need clear, practiced steps — not improvisation.

---

### Metrics and Monitoring

### Application Metrics
| Metric | Description | Alert Threshold |
|--------|-------------|-----------------|
| Request Rate (RPS) | Requests per second | Baseline + 2 std dev |
| P99 Latency | 99th percentile response time | > 500ms (web), > 5s (API) |
| Error Rate | Percentage of 5xx responses | > 0.1% |
| Active Connections | Current open connections | > 80% of max |
| Queue Depth | Messages waiting in async queues | > 10,000 |

### Infrastructure Metrics
| Metric | Description | Alert Threshold |
|--------|-------------|-----------------|
| CPU Utilization | Average across all instances | > 70% (trigger scale-out) |
| Memory Usage | % used | > 80% |
| Disk I/O | IOPS consumed | > 80% of provisioned |
| Network Throughput | Bytes in/out | > 80% of bandwidth |

### Database Metrics
| Metric | Description | Alert Threshold |
|--------|-------------|-----------------|
| Query Latency | Time per query | P99 > 100ms |
| Replication Lag | Seconds behind primary | > 10s |
| Active Connections | Open connections | > 80% of max_connections |
| Slow Query Count | Queries > threshold | > 10/min |
| Lock Wait Time | Time waiting for row locks | > 1s |

### Tools
- **Prometheus + Grafana**: Industry standard for metrics collection and dashboards
- **Datadog**: Full-stack observability platform
- **AWS CloudWatch**: Native AWS metrics and alarms for auto-scaling
- **New Relic APM**: Application performance monitoring with request tracing

---

### Cross-Perspective: LLD Connections

**LLD View — Design Patterns That Implement Scalability**

- **Strategy** — Horizontal scaling policies, load-shedding strategies, and auto-scaling triggers (CPU threshold, queue depth, RPS) are Strategy implementations: the scaler holds a `ScalingPolicy` interface and swaps algorithms at runtime.
- **Observer** — Health check monitors observe service state changes and notify auto-scalers, load balancers, and alerting systems. When a node's CPU crosses a threshold, observer subscribers react without polling.
- **Proxy** — Service mesh sidecars (Envoy, Linkerd) are Proxy pattern at infrastructure scale: they intercept all traffic to transparently add retries, circuit breaking, mTLS, and distributed tracing.
- **Facade** — A scaled-out backend fleet (10 replicas) is presented as a single virtual endpoint via a load-balancing facade, hiding fleet topology from consumers.

---

**Cross-references:** Core Principle 5 (Caching) is developed in [hld/caching](../caching/caching.md) (cache-aside, write-through, TTL and eviction, CDN as cache) and Core Principle 4 (Partitioning / Sharding) in [hld/database_sharding](../database_sharding/database_sharding.md) and [hld/consistent_hashing](../consistent_hashing/consistent_hashing.md) (shard-key selection, resharding cost, virtual nodes) — this module states them as principles and points there for the mechanics rather than duplicating them. Also [database/replication_and_high_availability](../../database/replication_and_high_availability/replication_and_high_availability.md) (read replicas, leader election, failover), [backend/distributed_system_operational_patterns](../../backend/distributed_system_operational_patterns/distributed_system_operational_patterns.md) (autoscaling, capacity planning), [devops/kubernetes_scheduling_and_autoscaling](../../devops/kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) (HPA/VPA, cluster autoscaling). Related HLD pages: [Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md) (the concrete decision ladder for these principles).

---

## 14. Case Study: Scaling Discord's Real-Time Gateway to Millions of Concurrent Users

> **How to read this case study.** The architecture and its rationale come from Discord's
> public record: one Elixir/BEAM `GenServer` process per guild, session processes per
> WebSocket connection, publish fanned out from the guild process to every connected
> session, and the Manifold library added because a single process doing all the sends
> made large-guild publishes take 900 ms to 2.1 s. Two figures are also published: the
> platform reached **~5 million concurrent users** on that architecture (July 2017), and
> the **message store moved off Cassandra to ScyllaDB in May 2022**, going from 177
> Cassandra nodes to 72 ScyllaDB nodes holding trillions of messages. Note what Discord
> published about guild size: its largest servers at the time, such as /r/Overwatch, ran
> to about **30,000 concurrent users**, not a million. Everything below that is a
> **design exercise** — the per-channel targets, node counts, latency percentiles and
> costs are chosen so the arithmetic is legible and the scaling *shape* is realistic, not
> because Discord published them. Cite the architecture and the two figures above as
> Discord's; treat the rest as a worked example.

### Problem Statement

A design exercise: size a real-time messaging platform of Discord's shape for major gaming
events (game launches, esports tournaments). Design targets:

- **Peak concurrent users on one hot channel:** 1M (a design target; Discord's published
  largest-guild figure is ~30k concurrent)
- **Total daily message volume:** 2.5 billion messages/day
- **Active servers (guilds):** 19M servers, 6.7M of which have > 100 members
- **Latency SLA:** p99 message delivery < 100ms in-region, < 250ms cross-region
- **Voice/video calls:** 4M concurrent voice sessions, requires < 80ms WebRTC RTT
- **Availability:** 99.95% (4.4 hours downtime/year budget)
- **Reconnection storm scale:** 1M users may reconnect within 60s after backend deploy

```
sent_QPS = daily_volume / 86,400

  fan_out_factor = delivered_volume / daily_volume
```

**In plain terms.** "Divide the daily volume by 86,400 to get the sustained rate, then multiply by the fan-out to get what the system actually moves — the two numbers differ by 5.6x here."

Every capacity estimate in system design starts with this one division, and the fan-out multiplier is what separates the number the product team quotes from the number the infrastructure must carry.

| Symbol | What it is |
|--------|------------|
| daily volume | Messages *sent* per day: `2.5 billion` |
| `86,400` | Seconds in a day (`60 x 60 x 24`) — the constant that converts daily to per-second |
| sent QPS | `daily volume / 86,400` — the write rate |
| delivered volume | Messages *received* after fan-out: `14 billion/day` |
| fan-out factor | `delivered / sent` — average recipients per message |
| availability target | `99.95%`, leaving `0.05%` of the year as the error budget |

**Walk one example.** Both rates, then the error budget:

```
  sent QPS      = 2,500,000,000 / 86,400 =  28,935 messages/sec written
  delivered QPS = 14,000,000,000 / 86,400 = 162,037 messages/sec pushed

  fan-out factor = 14 B / 2.5 B = 5.6 recipients per message

  So the write path and the push path are sized against DIFFERENT numbers:
      Cassandra sees ~29k writes/sec
      the gateway fleet sees ~162k pushes/sec   (5.6x larger)

  Error budget:
      unavailable fraction = 1 - 0.9995 = 0.0005
      hours per year       = 365 x 24   = 8,760
      budget = 0.0005 x 8,760 = 4.38 hours/year   (the stated "4.4 hours")

  What one reconnect storm costs against it:
      8-minute outage = 0.133 h  ->  0.133 / 4.38 = 3.0% of the annual budget
```

The gap between 29k and 162k is the whole argument for presence-aware fan-out: the write path is a fixed cost set by user behaviour, but the push path is a *design* cost that multiplies with how many recipients you choose to deliver to. Shrinking the multiplier is cheaper than scaling the fleet that absorbs it.

### Architecture Overview

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    cf(["Cloudflare<br/>DDoS · TLS · anycast"]) --> gw["API Gateway (Go)<br/>REST /api/v9/* · WS /gateway"]
    gw --> sess["Session Svc<br/>sticky by user_id"]
    gw --> wspool["Gateway WS Pool<br/>sharded by guild_id"]
    sess --> shard["Guild Shard<br/>Erlang/Elixir actor<br/>1 process per guild"]
    wspool --> shard
    shard --> cass
    shard --> scylla[("ScyllaDB<br/>members")]
    shard --> redis

    cass@{ icon: "logos:cassandra", form: "square", label: "Cassandra", pos: "b", h: 44 }
    redis@{ icon: "logos:redis", form: "square", label: "Redis", pos: "b", h: 44 }

    class cf frozen
    class gw io
    class sess mathOp
    class wspool req
    class shard train
    class scylla base
```

Cloudflare (purple) is the external edge dependency; the gateway routes each connection by two independent keys — sticky by `user_id` for session affinity, sharded by `guild_id` for the WebSocket pool — both funneling into the per-guild actor (green), which is the only process that touches the three backing stores (gold).

### Key Design Decisions

1. **Erlang/Elixir actor model per guild.** Each guild is a lightweight BEAM process (2KB stack). 19M guilds run as 19M concurrent actors across a fleet of 200 nodes. *Alternative rejected:* thread-per-guild in JVM — 1MB stack x 19M = 19TB RAM, infeasible.

**Stated plainly.** "Total memory is `per-unit cost x unit count` — and when the count is 19 million, a 512x difference in per-unit cost is the difference between a rack and a datacenter."

Per-concurrency-unit memory is the number that decides which concurrency model is even available to you. At small counts nobody notices; at 19M the multiplication makes the choice for you.

| Symbol | What it is |
|--------|------------|
| unit count | Concurrent things needed: `19,000,000` guilds, one actor each |
| BEAM process | Erlang's unit of concurrency, `~2 KB` initial stack |
| OS/JVM thread | The alternative unit, `~1 MB` stack — `512x` heavier |
| total footprint | `unit count x per-unit stack` |
| per-node share | `total / nodes` — what one of the `200` machines must actually hold |

**Walk one example.** Both concurrency models at the same 19M count:

```
  per-unit ratio = 1 MB / 2 KB = 1,048,576 / 2,048 = 512x

  BEAM actors:
      19,000,000 x 2 KB = 38,000,000 KB = 38.0 GB total
      spread over 200 nodes: 38.0 / 200 = 0.19 GB = 190 MB per node

  JVM threads:
      19,000,000 x 1 MB = 19,000,000 MB = 19.0 TB total   (the stated 19TB)
      spread over 200 nodes: 19,000 / 200 = 95 GB per node, stacks alone

  Actors per node = 19,000,000 / 200 = 95,000 actors on each machine

  Nodes required to hold the JVM version at 256 GB/node:
      19,000 GB / 256 GB = 75 nodes just for thread stacks -- before any
      heap, message buffers, or the OS scheduler collapsing under 19M threads
```

The 190 MB-per-node figure is the one that makes the design work: guild state fits comfortably in RAM alongside everything else the node does, so there is no paging, no external state store on the hot path, and per-guild isolation comes free. The JVM column is not "expensive" so much as structurally impossible — 19M preemptively scheduled OS threads would spend all their time context-switching regardless of how much RAM you bought.

2. **Guild sharding by `guild_id % N`.** Each guild lives on exactly one shard; all members of that guild connect to that shard. Eliminates cross-shard fan-out for in-guild messages. *Alternative rejected:* random sharding — every message would require N-way fan-out lookup.

3. **Presence-aware fan-out.** Messages are pushed only to currently connected WebSocket sessions (from in-memory presence map), not to all guild members. *Alternative rejected:* broadcast to all members — a message to a 500k-member guild would trigger 500k WebSocket writes (the message itself is a single Cassandra write either way); only ~30k of those members are online at any time, so 94% of the writes would go nowhere.

4. **WebSocket sticky routing by `user_id` hash.** The `Sec-WebSocket-Key` header is random on every handshake, so it cannot pin a user. The gateway LB hashes by user_id to keep the user on the same gateway node, preserving the connection and avoiding session migration. *Alternative rejected:* round-robin WS — every reconnect rebuilds presence state from Cassandra (50ms cold start).

5. **Cassandra for messages, ScyllaDB for the member list.** Messages are an append-heavy, partition-ordered workload a Cassandra-family store fits well; the member-list read path is latency-sensitive and is the first thing to suffer when JVM GC pauses land, so in this exercise it gets its own C++-based store. *Alternative rejected:* a single store — Cassandra's read p99 at 200k QPS exceeded 50ms during compaction.
   - *What Discord actually did was more decisive, and is the published fact worth memorising:* they moved the **message store itself** off Cassandra to ScyllaDB in **May 2022**, going from **177 Cassandra nodes to 72 ScyllaDB nodes** holding trillions of messages (about 9 TB of disk per ScyllaDB node against roughly 4 TB per Cassandra node). ScyllaDB reimplements Cassandra's data model and wire protocol in C++ with a shard-per-core design and no JVM garbage collector, which is exactly the class of latency problem this decision is reacting to. If GC pauses are what is hurting you, replacing the runtime beats tuning it.

6. **Backpressure-aware push.** Each WS session has a 1024-message bounded queue; if a client cannot drain (slow network), additional messages are dropped from queue head with `MISSED_MESSAGES_RESYNC` signal. *Alternative rejected:* unbounded buffer — slow clients cause OOM on gateway nodes.

7. **Exponential backoff + jitter on reconnect.** After a gateway restart, clients reconnect with `delay = min(rand(0.5, 1.5) * 2^attempt seconds, 60s)`. *Alternative rejected:* immediate reconnect — observed a 1M-RPS reconnect storm taking down the entire gateway fleet for 8 minutes.

### Scaling Inflection Points

| Phase | Users      | Bottleneck                          | Architectural change                             |
|-------|------------|-------------------------------------|--------------------------------------------------|
| 1     | 0 - 25K    | Single Go server, in-memory state   | None — vertical scaling sufficed                 |
| 2     | 25K - 100K | C10K limit, OS file descriptors     | Sharded gateway by user_id, tuned `ulimit`       |
| 3     | 100K - 5M  | Per-guild fan-out cost              | Migrated guild logic to Elixir actor model       |
| 4     | 5M+        | Cassandra read latency under GC     | Member list moved to ScyllaDB (C++, no GC)       |

### Implementation

Elixir guild actor (simplified):

```elixir
defmodule Discord.GuildActor do
  use GenServer

  def init(guild_id) do
    {:ok, %{guild_id: guild_id, sessions: %{}}}
  end

  # Member connects — register their session pid
  def handle_cast({:connect, user_id, session_pid}, state) do
    Process.monitor(session_pid)
    {:noreply, put_in(state.sessions[user_id], session_pid)}
  end

  # Incoming message — fan out only to connected sessions
  def handle_cast({:publish, msg}, state) do
    Enum.each(state.sessions, fn {_uid, pid} ->
      send(pid, {:dispatch, msg})    # bounded mailbox, non-blocking
    end)
    Cassandra.write_async(state.guild_id, msg)
    {:noreply, state}
  end

  # Cleanup on session death
  def handle_info({:DOWN, _ref, _, pid, _}, state) do
    sessions = state.sessions
               |> Enum.reject(fn {_, p} -> p == pid end)
               |> Map.new()
    {:noreply, %{state | sessions: sessions}}
  end
end
```

Reconnect with jittered backoff (client-side TypeScript):

```typescript
async function connectWithBackoff(maxAttempts = 10): Promise<WebSocket> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await openWebSocket("wss://gateway.discord.gg");
    } catch (err) {
      const jitter = 0.5 + Math.random();             // [0.5, 1.5)
      const delay = Math.min(jitter * Math.pow(2, attempt) * 1000, 60_000);
      await sleep(delay);
    }
  }
  throw new Error("gateway unreachable");
}
```

The `min(jitter * 2^attempt, 60s)` formula is easiest to see as a curve — delay doubles each attempt until the 60s cap flattens it, which is exactly what spreads a 1M-client reconnect storm over a full minute instead of one instant:

```mermaid
xychart-beta
    title "Reconnect Backoff Delay by Attempt (jitter midpoint = 1.0x)"
    x-axis "Reconnect attempt" [0, 1, 2, 3, 4, 5, 6, 7]
    y-axis "Delay (seconds)" 0 --> 70
    bar [1, 2, 4, 8, 16, 32, 60, 60]
```

**What the formula is telling you.** `delay = min(rand(0.5, 1.5) * 2^attempt, 60s)` says: "wait roughly twice as long as last time, nudged up or down by up to 50%, and never longer than a minute."

Each of the three pieces defends against a different failure. The doubling drains the herd, the random factor breaks the lockstep, and the cap stops a client from disappearing for an hour after a long outage.

| Symbol | What it is |
|--------|------------|
| `attempt` | Retry counter starting at `0` — an exponent, so it doubles rather than adds |
| `2^attempt` | Base delay in seconds: `1, 2, 4, 8, 16, 32, 64, ...` |
| `rand(0.5, 1.5)` | Jitter multiplier — spreads each client's delay across a `+/-50%` band |
| `min(..., 60s)` | Hard ceiling, so a client always retries at least once a minute |
| spread width | `1.5x - 0.5x = 1.0x` of the base delay — the window clients land across |

**Walk one example.** Attempt 4, then the point where the cap takes over:

```
  attempt 4:
      base       = 2^4 = 16 s
      jitter band = 0.5 x 16 = 8 s   to   1.5 x 16 = 24 s
      delay      = somewhere in [8 s, 24 s], midpoint 16 s
      spread width = 24 - 8 = 16 s of arrival window

  Where the cap starts binding (upper edge first):
      attempt 5 : 1.5 x 32 = 48 s   -> under the cap
      attempt 6 : 1.5 x 64 = 96 s   -> CAPPED to 60 s
      attempt 7 : 1.5 x 128 = 192 s -> CAPPED to 60 s

  The 1M-client reconnect storm, attempt 0 vs no jitter:
      no jitter      : 1,000,000 clients land in one instant  -> 1M RPS spike
      rand(0.5,1.5)  : base 1 s, band [0.5 s, 1.5 s] = 1.0 s wide
                       1,000,000 / 1.0 s = 1,000,000 RPS -- still too fast

      which is why the storm is only tamed by later attempts:
      by attempt 4 the band is 16 s wide -> 1,000,000 / 16 = 62,500 RPS
      by attempt 6 every client is spread across the 60 s cap window

  Stated result: 95% reconnected within 45 s, versus 8 minutes of downtime.
```

The attempt-0 line is worth sitting with: jitter at the first attempt spreads 1M clients over just one second, which is still a 1M-RPS spike. The storm is survivable only because the *failed* first attempts push clients onto attempts 4 through 6, where the bands are 16 to 60 seconds wide. That is why the server-side fix (pre-warming the Redis presence cache) is listed alongside the client-side backoff — backoff alone does not make the first wave safe.

### Tradeoffs

| Approach           | Single Server | Sharded Gateway | Actor Model (chosen) | Microservices |
|--------------------|---------------|-----------------|----------------------|---------------|
| Max concurrent     | ~10K          | ~500K           | 1M+ per channel      | Limited by RPC|
| State location     | In-process    | Per-shard       | Per-actor (BEAM)     | External store|
| Failure blast      | All users     | 1/N users       | 1 guild              | Service-wide  |
| Operational ease   | Easy          | Medium          | Hard (BEAM ops)      | Hard          |
| Cost per million   | Infeasible    | $20k/mo         | $8k/mo               | $35k/mo       |

Plotting operational ease against max concurrent capacity makes the tradeoff Discord accepted explicit: the Actor Model is the only option that scales past the top-left quadrant, and no approach reaches the "ideal" quadrant at all — Microservices is dominated outright, matching the Actor Model's operational cost with none of its capacity payoff.

```mermaid
quadrantChart
    title Architecture Tradeoff: Capacity vs Operational Ease
    x-axis Low Operational Ease --> High Operational Ease
    y-axis Low Max Concurrent --> High Max Concurrent
    quadrant-1 Ideal - unreached by any
    quadrant-2 Scales but hard to run
    quadrant-3 Hard to run, still limited
    quadrant-4 Simple, but capped
    Single Server: [0.85, 0.05]
    Sharded Gateway: [0.55, 0.45]
    Actor Model: [0.20, 0.95]
    Microservices: [0.15, 0.35]
```

### Metrics & Results

- **Peak concurrent users (single channel):** 1.05M against the 1M design target (an exercise figure — Discord's published record is ~5M concurrent platform-wide in July 2017, with its largest single guild around 30k concurrent)
- **Message delivery p99:** 78ms in-region, 220ms cross-region
- **Daily messages:** 2.5B sent, 14B delivered (with fan-out)
- **Gateway nodes:** 850 instances handling 11M concurrent WS connections
- **Cost per 1M messages delivered:** $0.0008 (industry avg ~$0.005)

**Read it like this.** "Fleet capacity is `nodes x per-node capacity` — so the same 11M connections is either 850 nodes at 13k each or 200 nodes at 55k each, and which one you get is set by the per-node ceiling, not by the node count."

Connection capacity is the clearest case where horizontal scaling is bounded by a per-machine limit you must measure rather than assume. Every number below is a division of one stated figure by another.

| Symbol | What it is |
|--------|------------|
| fleet connections | Total concurrent WebSocket connections carried: `11,000,000` |
| gateway nodes | Machines sharing that load: `850` instances |
| per-node capacity | `fleet / nodes` — connections one machine actually holds |
| per-box ceiling | The single-process connection limit that ended Phase 2: `~100,000` per box |
| headroom | `per-node capacity / ceiling` — how close the fleet runs to the wall |

**Walk one example.** The stated fleet, then the earlier 200-node configuration:

```
  current fleet:
      11,000,000 connections / 850 nodes = 12,941 connections per node

  earlier configuration (from Lesson 1):
      200 nodes x 50,000 connections     = 10,000,000 connection capacity

  headroom against the ~100,000-per-box ceiling:
      12,941 / 100,000 = 13% utilized  -> 7.7x headroom per node
      50,000 / 100,000 = 50% utilized  -> 2.0x headroom per node

  Nodes required if per-node capacity were the old 50,000:
      11,000,000 / 50,000 = 220 nodes

  Nodes lost before the fleet cannot hold 11M at 12,941 each:
      850 - (11,000,000 / 100,000) = 850 - 110 = 740 nodes of slack
```

The 13%-utilization figure looks like massive over-provisioning until you read it as failure-domain sizing rather than capacity sizing: at 12,941 connections per node, losing one node drops 0.1% of connections, and the surviving fleet absorbs them without any node approaching the ~100,000-per-box wall. Running at 50,000 per node would need 3.9x fewer nodes and would turn every single node failure into a reconnect storm — which is precisely the failure the backoff formula above exists to survive.
- **Reconnect storm recovery:** previously 8 min downtime; now 95% reconnected within 45s

### Common Pitfalls / Lessons Learned

1. **Vertical scaling wall at 100k concurrent users.** Original Go gateway used a single process; OS file-descriptor limit and event-loop saturation capped it at ~100k connections per box. Adding bigger boxes (32-core, 256GB RAM) helped only marginally.
   - *Broken:* `runtime.GOMAXPROCS(32); /* one giant server */`
   - *Fix:* horizontal sharding by user_id across 200 gateway nodes, each handling ~50k connections.

2. **Fan-out storm on large-server message.** A message to a 500k-member guild triggered 500k WebSocket writes in a tight loop, monopolizing the gateway's event loop for 4 seconds during which all other messages stalled.
   - *Broken:* `for member in guild.members: send_ws(member, msg)`
   - *Fix:* presence-filtered fan-out — `for session in presence.online(guild_id): send_ws(session, msg)`. Reduced 500k writes to ~30k (only currently-connected).

**The idea behind it.** "Fan-out cost is `members x online fraction`, and the online fraction is the only one of the two you control — filtering by presence is a 94% cost cut with no change to what any user sees."

Broadcasting to membership rather than to presence is the classic fan-out bug: it looks correct, it scales linearly with a number that grows forever, and the wasted work is invisible because every write "succeeds" into nowhere.

| Symbol | What it is |
|--------|------------|
| guild members | Total accounts in the guild: `500,000` |
| online fraction | Share currently holding a WebSocket: `~6%` here, `5-10%` typically |
| naive fan-out | `members` writes — one per member, connected or not |
| presence fan-out | `members x online fraction` — one per live session |
| wasted writes | `naive - presence` — work that could never reach anyone |

**Walk one example.** The 500k-member guild in this pitfall:

```
  naive fan-out    = 500,000 writes per message
  presence fan-out =  30,000 writes per message

  online fraction = 30,000 / 500,000 = 6.0%
  wasted writes   = 500,000 - 30,000 = 470,000 per message (94% of the work)
  reduction factor = 500,000 / 30,000 = 16.7x

  Event-loop time, at the observed 4 s to push 500,000 writes:
      per-write cost = 4 s / 500,000 = 8 microseconds
      presence cost  = 30,000 x 8 us = 0.24 s

  So the stall drops from 4 s to 0.24 s -- from "every other message in this
  guild is blocked" to "unnoticeable" -- purely by not writing to absent users.
```

Note that this is one of the few optimizations with no tradeoff to name: an offline member cannot receive a push regardless, so the 470,000 skipped writes were pure waste. The corollary is that the fan-out ceiling is set by *concurrent* users, not registered ones — which is why the case study's headline metric is 1M concurrent per channel rather than total membership.

3. **Thundering herd on reconnect after gateway deploy.** A rolling restart triggered 1M simultaneous reconnects; gateway nodes accepted 1M `INIT` requests, each spawning a Cassandra presence-load query — cassandra collapsed under 1M QPS.
   - *Broken:* `client.on('disconnect', () => connect());`
   - *Fix:* client-side exponential backoff with jitter (snippet above) spreads reconnects over 60s. Server-side: presence cache in Redis warmed before accepting new connections.

### Interview Discussion Points

**Q: Why Elixir/Erlang instead of Go or Java?**
BEAM (Erlang VM) supports millions of lightweight processes with preemptive scheduling and per-process garbage collection — a slow GC in one guild doesn't block others. Go goroutines share one heap and one collector, so GC work in one hot path adds latency to all of them. Discord saw this in its Go Read States service, where forced GC runs every two minutes caused latency spikes, and rewrote that service in Rust in 2020. JVM threads are too heavy (1MB stacks).

**Q: How do you handle a guild with 1M members?**
The guild actor itself stays on one node. Member-list reads are paginated and cached client-side. Voice/video for that guild use a separate Mediasoup SFU cluster (one SFU per voice channel, not per guild). The actor only fans out to currently-connected sessions, which is typically 5-10% of members.

**Q: What's the consistency model for messages?**
Eventual consistency at the per-channel level — messages may arrive out of order across regions during partition. Each message has a Snowflake ID (timestamp-based), so clients can re-sort. For strict ordering, Discord uses Cassandra's per-partition write order within a single guild.

**Q: How do you migrate a guild between shards?**
Manually triggered for re-balancing: pause writes to the guild (clients see brief "rate limited"), replicate state to the target shard, atomically update the routing table in ZooKeeper, resume writes. Takes ~5s per guild; done off-peak.

**Q: What happens if BEAM node hosting a popular guild crashes?**
Erlang supervisors restart the actor on another node; presence is rebuilt from Redis (warm cache, < 200ms). Clients see a 1-2s message delivery gap. Cassandra-backed message history is unaffected. Recovery is automatic.

**Q: Why sticky sessions when you could use stateless workers?**
WebSocket connections are stateful (TCP). Even with stateless app servers, the TCP socket lives on one machine. Sticky routing avoids the cost of state migration on every message. Discord pushes 14B messages/day — even a 1ms state-lookup cost adds 14M CPU-seconds/day.

**Q: How do you load-test a 1M concurrent-user channel?**
Custom load generator (Tsung-derived) simulating 1M WebSocket clients across 500 EC2 instances. Each generator sends randomized presence updates, chat messages, and reconnect events. Measures per-message delivery latency from publish to last receiver acknowledgment.
