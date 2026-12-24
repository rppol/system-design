# Caching

## 1. Concept Overview

Caching is the process of storing copies of frequently accessed data in a high-speed storage layer (the cache) so that future requests can be served faster without hitting the slower, authoritative data source. It is one of the most impactful performance optimizations in system design — the difference between a 1ms response and a 100ms response often comes down to whether data was served from cache.

Caches exploit **temporal locality** (recently accessed data will likely be accessed again soon) and **spatial locality** (data near recently accessed data will likely be accessed). They exist at virtually every layer of modern systems: CPU L1/L2/L3 caches, OS page cache, DNS caches, HTTP caches, CDN edge caches, application-level caches, and database query caches.

In distributed systems, caching reduces:
- **Latency**: Serving from memory (microseconds) vs. disk or network (milliseconds)
- **Load**: Fewer requests reaching the database or downstream services
- **Cost**: Fewer compute/storage operations on expensive resources
- **Cascading failures**: A warm cache can shield backends during traffic spikes

---

## 2. Intuition

> **One-line analogy**: Caching is like keeping a notepad of recent answers on your desk — instead of walking to the library (database) for every question, you check the notepad first.

**Mental model**: The database is the library — authoritative, but slow (10-100ms). Redis is the notepad on your desk — limited space, but instant (< 1ms). For data accessed repeatedly (user profiles, product listings, session data), serving from cache eliminates 99% of database load. The challenge: when the notepad gets stale, you need a strategy to know when to update it.

**Why it matters**: Caching is the single highest-leverage optimization in web systems. Moving from no cache to a properly warmed cache can reduce database load by 80-95%, reduce latency from 100ms to 1ms, and dramatically improve throughput. Almost every scalable system relies heavily on caching.

**Key insight**: Cache eviction policy (LRU, LFU) and cache invalidation strategy (TTL, explicit invalidation, write-through) are the two hardest problems. "Cache invalidation" is famously called one of the two hard things in computer science.

---

## 3. Core Principles

- **Cache Hit**: Requested data is found in cache — fast path.
- **Cache Miss**: Data not found in cache — must fetch from the source, then optionally populate the cache.
- **Hit Rate**: `hits / (hits + misses)` — a key metric. Above 90% is typically good.
- **Eviction**: When the cache is full, old entries must be removed to make room for new ones.
- **Expiration (TTL)**: Entries have a time-to-live after which they are considered stale.
- **Invalidation**: Proactively removing or updating a cache entry when the underlying data changes. This is the hard part.
- **Cache Coherence**: Ensuring all cache nodes (in a distributed cache) reflect a consistent view of the data.

### Decoding the hit rate and what it buys you

```
L_eff = h x L_cache + (1 - h) x L_db
```

**In plain terms.** "Hit rate is the fraction of requests you never had to ask the database about — and because a miss costs roughly 100x a hit, the average latency your users feel is dominated by the small slice that misses, not the large slice that hits."

That framing matters because hit rate is not a vanity metric: it is the weight in a weighted average. Going from 90% to 96% sounds like a 6-point improvement, but it more than halves the misses, and misses are the only expensive thing happening.

| Symbol | What it is |
|--------|------------|
| `hits` | Requests where the key was found in cache and served from memory |
| `misses` | Requests where the key was absent, forcing a fetch from the authoritative source |
| `h` | Hit rate, `hits / (hits + misses)`. A fraction in `[0, 1]`; `0.96` means 96 of every 100 requests skip the DB |
| `1 - h` | Miss rate — the fraction that still pays full backend cost |
| `L_cache` | Latency of a cache hit. Redis on the same network: about `1ms` (Intuition section) |
| `L_db` | Latency of the authoritative fetch. The library walk: about `100ms` (Intuition section) |
| `L_eff` | Effective (average) latency actually observed: `h x L_cache + (1 - h) x L_db` |

**Walk one example.** Using the 1ms cache and 100ms database from the Intuition section:

```
  h = 0.90   ->  0.90 x 1ms  +  0.10 x 100ms
                 = 0.90ms    +  10.00ms      = 10.90 ms

  h = 0.96   ->  0.96 x 1ms  +  0.04 x 100ms
                 = 0.96ms    +   4.00ms      =  4.96 ms

  h = 0.99   ->  0.99 x 1ms  +  0.01 x 100ms
                 = 0.99ms    +   1.00ms      =  1.99 ms

  90% -> 96% hit rate  : 10.90ms -> 4.96ms   (2.2x faster)
  96% -> 99% hit rate  :  4.96ms -> 1.99ms   (2.5x faster)
```

Notice the shape: each equal-sized step in hit rate near the top buys a bigger multiplier than the one before, because you are halving and re-halving the only term that costs anything. This is also why "above 90% is typically good" is a floor, not a target — the last few points are where the latency actually lives.

> "There are only two hard things in Computer Science: cache invalidation and naming things." — Phil Karlton

---

## 4. Types / Architectures / Strategies

### 4.1 Cache-Aside (Lazy Loading)

The application is responsible for reading from and writing to the cache. The cache does NOT interact with the database directly.

**Read flow:**
1. Check cache for key.
2. On HIT: return cached data.
3. On MISS: fetch from DB, store in cache, return data.

**Write flow:**
- Write directly to DB. Optionally invalidate or update the cache entry.

**Pros:** Cache only holds data that is actually requested; resilient to cache failures.
**Cons:** Cache miss penalty (3 round trips); risk of stale data if invalidation is missed.

**Best for:** Read-heavy workloads with infrequent writes (e.g., product catalog, user profiles).

---

### 4.2 Write-Through

Every write goes through the cache to the database synchronously.

**Write flow:**
1. Write to cache.
2. Cache writes to DB synchronously.
3. Return success only after DB confirms.

**Pros:** Cache is always consistent with DB; no stale reads after writes.
**Cons:** Write latency doubles; cache holds data that may never be read again (cache pollution).

**Best for:** Write-heavy + read-heavy workloads where consistency is critical (e.g., financial ledgers, inventory).

---

### 4.3 Write-Back (Write-Behind)

Writes go to cache immediately; the cache asynchronously flushes to DB later.

**Write flow:**
1. Write to cache.
2. Return success immediately.
3. Cache batches writes and flushes to DB asynchronously.

**Pros:** Very low write latency; batching reduces DB load.
**Cons:** Risk of data loss if cache crashes before flush; complex consistency guarantees.

**Best for:** High-throughput write scenarios where eventual persistence is acceptable (e.g., analytics counters, session data, shopping cart).

---

### 4.4 Write-Around

Writes bypass the cache and go directly to DB. Cache is only populated on reads (like cache-aside).

**Pros:** Avoids polluting cache with write-once data.
**Cons:** First read after write always results in a cache miss.

**Best for:** Data that is written once and rarely read back immediately (e.g., log files, bulk data imports).

---

### 4.5 Read-Through

The cache sits in front of the database. On a miss, the cache itself fetches from DB and populates itself.

**Read flow:**
1. Application reads from cache only.
2. On MISS: cache fetches from DB, stores data, returns to application.

**Pros:** Application logic is simpler (no cache management code).
**Cons:** First request for any key always misses (can be mitigated with cache warming).

**Best for:** Read-heavy workloads; used by many managed caching solutions.

---

### Eviction Policies

| Policy | Full Name | Evicts | Best For |
|--------|-----------|--------|----------|
| LRU | Least Recently Used | Item accessed least recently | General purpose |
| LFU | Least Frequently Used | Item accessed least often | Long-lived hot-key scenarios |
| FIFO | First In First Out | Oldest inserted item | Simple, predictable workloads |
| MRU | Most Recently Used | Most recently accessed | Streaming, batch scan workloads |
| ARC | Adaptive Replacement Cache | Hybrid LRU + LFU | Adaptive workloads |
| Random | Random | Random item | Low overhead, acceptable hit rate |

**LRU Implementation:** Doubly-linked list + HashMap. O(1) get and put. The list tracks access order; the map provides O(1) lookup. On access, move node to head. On eviction, remove tail.

<!-- clip use-moves-to-the-front -->

**LFU Implementation:** Two HashMaps (key→freq, freq→LinkedHashSet of keys) + min-freq tracker. O(1) for all operations.

---

## 5. Architecture Diagrams

### Cache-Aside Pattern

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client([Client]) --> app("Application Server") --> decision{"In cache?"}
    decision -->|"HIT"| cache("Cache")
    decision -->|"MISS"| db("Database")
    db -.->|"populate"| cache
    cache -.->|"return"| app

    class client io
    class app req
    class decision mathOp
    class cache base
    class db frozen
```

The application checks the cache first; a hit returns immediately, while a miss falls through to the database and then populates the cache so the next request for that key is a hit.

### Distributed Cache Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    redis@{ icon: "logos:redis", form: "square", label: "Redis Cluster", pos: "b", h: 44 }

    lb("Load Balancer") --> app1("App1")
    lb --> app2("App2")
    lb --> app3("App3")
    app1 --> redis
    app2 --> redis
    app3 --> redis
    redis --> shard1("Shard1")
    redis --> shard2("Shard2")
    redis --> shard3("Shard3")
    redis --> shard4("Shard4")

    class lb mathOp
    class app1,app2,app3 req
    class shard1,shard2,shard3,shard4 base
```

Every shard is a primary + replica pair; the load balancer fans requests out across stateless app servers that all share the same Redis cluster, so any app node can serve any key.

### Write-Through Flow

```mermaid
sequenceDiagram
    participant App as Application
    participant Cache as Cache
    participant DB as Database

    App->>Cache: write(key, value)
    Cache->>DB: write(key, value)
    DB-->>Cache: ack
    Cache-->>App: ack
    Note over App,DB: Synchronous — write only completes after both confirm
```

The write only returns success once the database has confirmed, so cache and DB are never out of sync — at the cost of doubled write latency.

### Write-Back Flow

```mermaid
sequenceDiagram
    participant App as Application
    participant Cache as Cache
    participant DB as Database

    App->>Cache: write(key, value)
    Cache-->>App: ack (immediate)
    Note right of Cache: buffers and batches writes
    Cache->>DB: flush batch (async)
    DB-->>Cache: ack
```

The application gets an immediate ack from cache; the database write happens later in an asynchronous batch, so throughput is high but a cache crash before flush loses data.

### Cache Stampede (Thundering Herd)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ttl("TTL expires") --> miss("1000 concurrent<br/>requests MISS")
    miss --> queries("1000 parallel<br/>DB queries")
    queries --> down("DB overwhelmed<br/>/ timeout")

    class ttl mathOp
    class miss,queries,down lossN
```

One hot key's expiry turns into 1000 simultaneous misses and 1000 parallel DB queries — exactly the cascade that mutex locks, XFetch, or TTL jitter (below) are designed to break.

---

## 6. How It Works — Detailed Mechanics

### Consistent Hashing for Cache Sharding
In a distributed cache cluster, requests must be routed to the correct shard. Consistent hashing maps keys to nodes on a ring, minimizing remapping when nodes are added/removed. Virtual nodes improve load distribution. The ring, virtual nodes and the cost of adding a node are derived in [Consistent Hashing](../consistent_hashing/consistent_hashing.md).

### Cache Warming
Pre-populating a cache before traffic hits it. Prevents cold-start performance degradation after deployments or cache node restarts. Typically done by replaying recent access logs or pre-fetching known hot keys.

### Cache Stampede Prevention
When a popular cache entry expires, many concurrent requests all miss and hit the backend simultaneously.

Solutions:
1. **Mutex/Lock**: Only one request fetches from DB; others wait. Use a distributed lock (Redis `SET key value NX PX 5000`).
2. **Probabilistic Early Expiration (XFetch)**: Before TTL expires, probabilistically refresh the cache with a small chance proportional to how close to expiration.
3. **Background refresh**: Serve stale data while asynchronously refreshing in the background.
4. **Jitter on TTL**: Add randomness to TTLs so entries don't all expire simultaneously.

**What this actually says.** "A mutex turns N simultaneous misses on one key into exactly 1 backend query plus N-1 waiters — the DB load from an expiry event stops depending on how popular the key is."

The reason this term exists is that without it, backend load scales with *concurrency at the moment of expiry*, a number you do not control. With request collapsing it scales with *number of distinct expired keys*, a number you do control (via TTL and jitter).

| Symbol | What it is |
|--------|------------|
| `N` | Concurrent requests that arrive for the same key while it is missing |
| `Q_naive` | Backend queries without collapsing — one per requester, so `Q_naive = N` |
| `Q_mutex` | Backend queries with a lock — one winner rebuilds, so `Q_mutex = 1` |
| `SET ... NX` | Redis "set if not exists"; it succeeds for exactly one caller, which elects the rebuilder |
| `PX 5000` | Lock lease in milliseconds. If the winner crashes, the lock self-expires so the key is not stuck |
| `collapse ratio` | `Q_naive / Q_mutex = N` — the load reduction factor |

**Walk one example.** The Section 5 stampede diagram: one hot key, 1000 concurrent requests.

```
  without mutex :  N = 1000 misses -> 1000 parallel DB queries
  with mutex    :  1 winner rebuilds, 999 wait or serve stale
                   Q_mutex = 1

  collapse ratio = 1000 / 1 = 1000x fewer DB queries

  and the lock is bounded : PX 5000 = 5s lease, so a crashed
  winner delays the rebuild by at most 5s -- it never wedges the key
```

<!-- clip cache-stampede-one-refill -->

The other three fixes attack a different variable. Jitter and XFetch reduce how many keys expire at the same instant; the mutex reduces what each expiry costs. Production systems use both, because either one alone still leaves a bad case.

### Cache Penetration
Requests for keys that NEVER exist in cache or DB (e.g., `user_id=-1`). Attackers can exploit this to bypass cache and hammer the DB.

Solutions:
1. **Cache null values** with a short TTL.
2. **Bloom filter**: Before hitting cache/DB, check if key could possibly exist. Bloom filters have no false negatives — if it says "doesn't exist," it definitely doesn't.

### Cache Avalanche
Many cache entries expire at the same time, causing a flood of DB queries.

Solutions:
1. **TTL jitter**: Randomize expiration times.
2. **Circuit breaker**: Stop forwarding requests to DB if it's struggling.
3. **Multi-level cache**: L1 (local in-process) + L2 (distributed Redis). L1 absorbs the spike.

Stampede, penetration, and avalanche are frequently confused in interviews — the diagram below distinguishes them by trigger condition and fix.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start{"What failed?"}
    start -->|"1 hot key<br/>expires"| stampede("Stampede<br/>N requests race to<br/>refill same key")
    start -->|"key never<br/>existed"| penetration("Penetration<br/>misses cache AND<br/>DB every time")
    start -->|"many keys<br/>expire together"| avalanche("Avalanche<br/>flood of DB queries<br/>across many keys")

    stampede --> fixS(["mutex + XFetch"])
    penetration --> fixP(["null-cache +<br/>Bloom filter"])
    avalanche --> fixA(["TTL jitter +<br/>circuit breaker"])

    class start mathOp
    class stampede,penetration,avalanche lossN
    class fixS,fixP,fixA train
```

All three look like "the DB got slammed," but the trigger differs — one key (stampede), a key that never existed (penetration), or many keys at once (avalanche) — which is why TTL jitter shows up as a fix for two of the three but not penetration.

### Keeping Cache Nodes Coherent

Section 3 lists cache coherence as a core property. In a single-node cache it is free; across a fleet of cache nodes plus a local L1 in every application process, it is the hardest thing the tier does. Three mechanisms, in increasing order of guarantee:

**1. Invalidate from the write path (weakest).** The service that writes the row also deletes the key. Simple, and wrong the moment anything else writes that row — a migration script, a DBA fixing data by hand, a second service sharing the table. Every such writer must remember to invalidate, and one that forgets leaves stale data until TTL.

**2. Invalidate from the database's replication log (the production answer).** Instead of trusting writers, tail the authoritative change stream. Facebook's `mcsqueal` daemon reads the MySQL commit log, extracts the deletes implied by each committed statement, and broadcasts them to the memcache tier in every frontend cluster. Because the log is the same record the replicas consume, no writer can bypass it, and the invalidation is batched over a link that already exists rather than fanning out from every application server. The generic form of this is CDC — Debezium plus a Kafka topic per table does the same job.

**3. Leases (closing the stale-set race).** Log-driven invalidation still loses the race in Section 10's pitfall #3: a reader that missed *before* the write can land its stale value in the cache *after* the delete. Facebook's fix is a lease: a miss returns a token, the delete invalidates outstanding tokens for that key, and a `set` presenting a token issued before the invalidation is rejected outright. The same token doubles as stampede protection — a memcached server issues a lease for a given key only once every 10 seconds, so the second through thousandth concurrent misser is told to wait or serve stale instead of querying the database.

<!-- clip stale-set-lease -->

An in-process L1 cache does not participate in any of this. It has no connection to the invalidation stream, so its coherence budget is exactly its TTL — which is why the case study's Caffeine layer runs a 5-second TTL while the Redis tier runs 24 hours.

---

## 7. Real-World Examples

### Netflix
- Uses **EVCache** (built on Memcached) for session data, user preferences, and metadata.
- Caches at multiple layers: CDN (video chunks), API gateway (rate limiting), microservices (user state).
- Netflix has described EVCache at about **400 million cache operations per second** on about 22,000 memcached server instances in 200 clusters (InfoQ, October 2024).
- Uses cache-aside with aggressive TTLs for recommendation data.

### Twitter
- **Twemcache** (Twitter's Memcached fork) for general object caching; home timelines were moved to Redis, whose native list type appends a tweet without re-parsing the whole value.
- A single tweet is fanned out to millions of followers' home timelines by a fan-out daemon.
- **FlockDB** — the "Flock" social-graph service — supplies the follower list the daemon iterates. Each pre-computed home timeline is capped at 800 entries and held in three Redis replicas.

### Facebook
- **Memcached** at massive scale — the NSDI 2013 paper "Scaling Memcache at Facebook" describes a tier serving billions of requests per second and holding trillions of items.
- **TAO** (The Associations and Objects) — a distributed data store with built-in caching for the social graph.
- Landmark paper: "Scaling Memcache at Facebook" — describes regional pools, cold cluster warmup, and lease-based cache invalidation.

### Amazon
- **ElastiCache** (managed Valkey/Redis/Memcached) across virtually all AWS services. AWS steers new clusters to the Valkey engine and prices it below Redis OSS — roughly 20% less for node-based clusters and 33% less for serverless.
- Product pages use cache-aside; pricing uses write-through; cart uses write-back.
- DynamoDB Accelerator (DAX) provides in-memory caching directly in front of DynamoDB.

### Google
- **Bigtable** and **Spanner** have internal caching layers.
- YouTube uses aggressive CDN caching with LRU at edge nodes.
- Gmail uses local browser caching + server-side caching of thread metadata.

---

## 8. Tradeoffs

| Dimension | Caching Benefit | Caching Cost |
|-----------|----------------|--------------|
| Latency | Much lower (memory vs disk) | Added complexity |
| Throughput | Higher (fewer DB hits) | Cache node is a bottleneck if not distributed |
| Consistency | - | Stale reads possible |
| Durability | - | Cache is typically volatile |
| Cost | Reduce DB costs | Cache infra costs |
| Complexity | - | Invalidation, stampedes, penetration |

---

## 9. When to Use / When NOT to Use

### Use When:
- Read-heavy workloads with a well-defined "hot set" of data (Pareto principle: 20% of data = 80% of reads).
- Data is expensive to compute or retrieve (complex joins, API calls, ML inference).
- Tolerable staleness window exists (e.g., displaying follower count 30s stale is fine).
- Rate limiting, session management, leaderboards — all naturally fit caching.

```
memory = D x p x s
```

**Read it like this.** "You do not size a cache to hold the dataset — you size it to hold the working set, and the Pareto principle says a fifth of the data carries four fifths of the reads, so a fifth of the storage bill buys you most of the benefit."

That is the whole economic argument for caching. If reads were spread uniformly across the dataset there would be no working set, every entry would be equally cold, and the cache would just be an expensive smaller copy of the database — which is exactly the "uniformly random with no locality" entry in the Do-NOT list below.

| Symbol | What it is |
|--------|------------|
| `D` | Total number of entities in the authoritative store |
| `p` | Fraction of entities you choose to cache — the working-set coverage, `0.20` under 80/20 |
| `h` | Read fraction that coverage `p` captures. Under 80/20, `p = 0.20` yields `h = 0.80` |
| `s` | Bytes per cached entry, including data-structure overhead (not just the raw payload) |
| `memory` | Cache capacity needed: `D x p x s` |

**Walk one example.** Using the case study's 500M registered users and its ~12KB per cached timeline (800 IDs plus sorted-set overhead), decimal units:

```
  entities cached : D x p = 500,000,000 x 0.20 = 100,000,000 entries
  memory needed   : 100,000,000 x 12KB         = 1.2 TB

  latency at h = 0.80 :  0.80 x 1ms + 0.20 x 100ms
                      =  0.80ms     + 20.00ms     = 20.80 ms

  compare: caching all 200M daily-active users instead
  memory needed   : 200,000,000 x 12KB         = 2.4 TB
  -- 2x the memory to chase the last slice of reads
```

So the first 1.2TB removes 80% of database load, and the second 1.2TB is what you spend to push past it. Whether that second half is worth buying is exactly the tradeoff the effective-latency formula in Section 3 lets you price.

### Do NOT Use When:
- Data changes every request (real-time financial tickers, live sensor streams).
- Every request requires the freshest possible data (medical records, payment processing).
- Data access is uniformly random with no locality (caching provides no benefit).
- Cache size would need to equal dataset size (just use a fast DB).
- Strong consistency is non-negotiable and your invalidation strategy cannot guarantee it.

---

## 10. Common Pitfalls

1. **Over-caching**: Caching data that doesn't benefit (low access frequency, trivial compute cost).
2. **Missing invalidation**: Writing to DB but forgetting to invalidate cache — stale reads persist until TTL.
3. **Race condition on write + invalidate**: Thread B misses and reads the old value from the DB, Thread A writes the DB, Thread A deletes the cache key, Thread B stores the old value. Use distributed locks or compare-and-swap.
4. **Hot key problem**: A single key receives millions of requests/sec (e.g., celebrity tweet). Single cache shard becomes a bottleneck. Mitigate with local in-process caching or key sharding.
5. **Large values blocking**: Redis is single-threaded; a large serialized object blocks all other operations. Keep values small; use hashing or compression.
6. **Unbounded memory growth**: Forgetting to set TTLs or maxmemory policy leads to OOM.
7. **Caching mutable aggregates**: Caching a user object that contains 50 fields — one field changes, entire object invalidated. Consider caching smaller, more stable sub-objects.

---

## 11. Technologies & Tools

| Tool | Type | Notes |
|------|------|-------|
| **Valkey** | In-memory data structure store | BSD-3, Linux Foundation. The Redis fork created when Redis left BSD in March 2024; wire- and command-compatible, so clients and Lua scripts port unchanged. Valkey 9.x adds hash-field TTLs, multi-DB in cluster mode, and a redesigned I/O threading model. The default choice for new deployments. |
| **Redis** | In-memory data structure store | Persistence, pub/sub, Lua scripting, cluster mode, streams. Redis Open Source 8.0 (May 2025) is tri-licensed **RSALv2, SSPLv1, or AGPLv3**: RSALv2 bars offering it as a managed service, SSPLv1 makes a service provider release its whole management stack, and AGPLv3 is copyleft with a network clause. |
| **Memcached** | Pure cache | Simpler, multi-threaded, slightly faster for pure caching. No persistence. |
| **Hazelcast** | Distributed in-memory grid | Java ecosystem, supports JCache (JSR-107). |
| **Apache Ignite** | In-memory compute + cache | SQL support, distributed transactions. |
| **Caffeine** | In-process JVM cache | Excellent LRU/LFU implementation for local caching. |
| **Guava Cache** | In-process JVM cache | Google's library, simpler than Caffeine. |
| **Varnish** | HTTP accelerator | Reverse proxy cache for HTTP responses. |
| **AWS ElastiCache / MemoryDB** | Managed Valkey/Redis/Memcached | Auto failover, multi-AZ, cluster mode. Valkey 9.1 is supported and priced ~20% below Redis OSS on node-based clusters, ~33% below on serverless. Google Memorystore and Azure equivalents offer Valkey the same way. |
| **AWS DAX** | DynamoDB Accelerator | Microsecond latency for DynamoDB reads. |
| **CDN (CloudFront, Fastly)** | Edge cache | HTTP-layer caching geographically distributed. |

---

## 12. Interview Questions with Answers

**Q: What is the difference between cache-aside and read-through caching?**
**Short:** Cache-aside lets the app manage cache population; read-through has the cache layer fetch on a miss.

A: In cache-aside, the application manages cache population — it checks the cache, and on a miss, fetches from DB and writes to cache itself. In read-through, the cache layer handles fetching from DB on a miss transparently. Cache-aside gives more control; read-through simplifies application code.

**Q: How would you handle a cache stampede?**
**Short:** Let one request refill the key with a distributed lock, or refresh it early, or serve stale data while one refresh runs.

A: Use distributed locking (Redis `SET key value NX PX`) so only one request repopulates the cache while others wait or serve stale. Alternatively, use probabilistic early expiration (XFetch) or background refresh with stale-while-revalidate semantics.

**Q: What is cache penetration and how do you prevent it?**
**Short:** Cache penetration is requests for nonexistent keys, prevented by caching nulls or using a Bloom filter.

A: Cache penetration occurs when requests are made for keys that don't exist in the cache or DB (often malicious). Prevention: cache null/empty results with a short TTL, or use a Bloom filter to quickly reject impossible keys before touching the cache or DB.

**Q: When would you prefer LFU over LRU?**
**Short:** LFU beats LRU when hot keys are frequently accessed but not necessarily the most recent.

A: LFU is better when access patterns have long-lived "hot" keys that are not necessarily the most recent (e.g., popular product pages). LRU can evict frequently accessed items if there's a temporary scan workload. LFU resists this. Downside: LFU can be slow to adapt to changing access patterns (frequency counts persist).

**Q: How does Redis achieve high throughput despite being single-threaded?**
**Short:** Redis stays fast while single-threaded because its event loop avoids lock contention and I/O is the bottleneck, not CPU.

A: Redis uses a single-threaded event loop (I/O multiplexing via epoll/kqueue) avoiding lock contention. Since most operations are O(1) or O(log n) in-memory, CPU is rarely the bottleneck — network I/O is. Redis 6+ added threaded I/O for reading/writing, keeping command processing single-threaded.

**Q: What is the difference between write-through and write-back?**
**Short:** Write-through writes to cache and DB synchronously; write-back writes to cache and flushes to DB later.

A: Write-through: writes go to cache AND DB synchronously — strong consistency, higher write latency. Write-back: writes go to cache only, DB is updated asynchronously — lower latency, risk of data loss.

**Q: How would you design a cache for a leaderboard?**
**Short:** A leaderboard cache is best built with a Redis sorted set, giving O(log n) rank and range queries.

A: Use a Redis Sorted Set (ZSET). Member = user ID, score = points. `ZADD`, `ZRANK`, `ZRANGE` are O(log n). For top-N queries, `ZRANGE key 0 N-1 REV` is O(log n + N). No TTL needed; update in real-time. Persist to DB periodically.

**Q: What is cache coherence in a distributed cache?**
**Short:** Cache coherence means every node sees a consistent value after an update, often via invalidation or versioning.

A: Ensuring all cache nodes have a consistent view when data is updated. Strategies: invalidate all nodes on write, use a versioning/ETag scheme, use a single writer pattern, or accept eventual consistency with short TTLs.

**Q: How does Facebook handle cache invalidation at scale?**
**Short:** Facebook invalidates Memcached keys by reading the MySQL binlog and deleting keys for changed rows.

A: Facebook's McSqueal reads MySQL binlog and invalidates Memcached keys when the underlying database rows change. This decouples invalidation from the write path and ensures eventual consistency across all caches.

**Q: What is the N+1 caching problem?**
**Short:** The N+1 caching problem is fetching a list plus N separate per-item cache lookups instead of batching.

A: When fetching a list of N items, each item requires an individual cache lookup — resulting in N+1 total operations (1 for the list, N for items). Use batch operations (Redis MGET) or cache the entire list as a single key to avoid this.

**Q: How would you implement rate limiting using a cache?**
**Short:** Cache-based rate limiting uses Redis INCR plus EXPIRE, or a sorted set for sliding windows.

A: Use Redis with a sliding window counter. Key = `rate_limit:{user_id}:{window}`. Use INCR + EXPIRE for fixed windows, or a sorted set for sliding windows. Atomic Lua scripts ensure race-condition-free increments.

**Q: What metrics do you monitor for a cache?**
**Short:** Key cache metrics are hit rate, miss rate, eviction rate, memory usage, and p50/p99 latency.

A: Hit rate, miss rate, eviction rate, memory usage, latency (p50/p99), connection count, replication lag (for read replicas), keyspace size, and slow log for long-running commands.

**Q: What is cache avalanche, and how is it different from a cache stampede?**
**Short:** Cache avalanche is many keys expiring together; a cache stampede is many requests racing to refill one key.

A: Cache avalanche is many different keys expiring around the same time and flooding the database across a wide keyspace, while a stampede is many concurrent requests racing to refill one single hot key. Section 6's decision diagram distinguishes them by trigger: one key expiring (stampede) versus many keys expiring together (avalanche) versus a key that never existed (penetration). The fix differs too — TTL jitter and a multi-level L1/L2 cache address avalanche by spreading out expirations and absorbing the spike locally, while a per-key mutex or XFetch fixes a stampede on a single key. In the Twitter case study, a Redis cluster restart that reloaded every key with the same 86400s TTL caused exactly this: 200M timelines expired simultaneously 24 hours later and took down the Manhattan DB for 8 minutes.

**Q: Why can invalidating the cache right after a DB write still leave stale data behind?**
**Short:** A naive write-then-delete-cache sequence can still leave stale data due to a race with a concurrent reader.

A: A concurrent reader that missed before the DB write can store the pre-write value after the cache delete, so a naive "write DB, then delete cache" sequence is not race-free. Concretely: Thread B misses and reads the old row, Thread A writes the DB, Thread A deletes the cache key, then Thread B's slower set lands in the cache after the delete — leaving stale data with no TTL-independent way to self-correct. Section 10's pitfall #3 calls this out directly; mitigations include a distributed lock around the read-repopulate path, a short delayed double-delete (delete again 500ms-1s later), or versioning cache values so a stale write is detected and dropped. Prefer deleting the cache entry over updating it on writes — a delete costs one future cache miss, while an update can itself race and cache the wrong value.

**Q: How do you protect a cache cluster from a single "hot key" receiving millions of requests per second?**
**Short:** A hot key is protected by adding a local L1 cache in front of the distributed cache to absorb the traffic.

A: Add an in-process L1 cache (like Caffeine) in front of the distributed L2 cache so the hottest keys are served from local memory without a network hop, and cap or skip expensive per-key operations above a threshold. Section 10's pitfall #4 flags this directly — a single key like a celebrity tweet can overwhelm the one Redis shard it hashes to, since a shard has a practical per-key ceiling (the Twitter case study cites ~100k QPS). The case study's fix layered a 100MB, 5-second-TTL Caffeine cache on each app server for the top 1000 accounts, eliminating roughly 80% of Redis hits for celebrity content, and skipped fan-out entirely for authors above 1M followers instead of writing to every follower's key. A single distributed cache tier alone cannot fix a hot key — replicate the hot value locally (L1) or shard the key itself (key plus random suffix on write, merged on read).

**Q: Why is invalidating the cache from the database's replication log better than invalidating it from the application's write path?**
**Short:** Invalidating from the replication log guarantees every write is caught, since no writer can bypass it.

A: The replication log is the one record every writer must pass through, so no code path can update a row without producing an invalidation. Application-path invalidation depends on every writer remembering to delete the key — and a migration script, a manual DBA fix, or a second service sharing the table will not, leaving stale data until TTL. Section 6 describes Facebook's `mcsqueal` daemon doing exactly this: it reads the MySQL commit log, extracts the deletes implied by each committed statement, and broadcasts them to the memcache tier in every frontend cluster, batching over a replication link that already exists instead of fanning out from every application server. The generic form is change data capture — Debezium plus a Kafka topic per table. Log-driven invalidation still does not close the stale-set race in pitfall #3, where a reader that missed before the write completes its `set` after the delete; for that you need leases, where the miss hands out a token, a delete invalidates outstanding tokens, and a `set` presenting a pre-invalidation token is rejected.

**Q: How would you estimate the memory footprint of a distributed timeline cache?**
**Short:** Estimate cache memory by multiplying per-entity size by active entities, then adding overhead and retention buffers.

A: Multiply the per-entity cache size by the number of active entities, then add headroom for data-structure overhead and burst or retention buffers. In the Twitter case study, each user's timeline caps at 800 tweet IDs (Key Design Decision #3); at 8 bytes per ID that's 6.4KB raw, but Redis sorted-set overhead brings it to roughly 12KB per user, and multiplying by 200M DAU gives a 2.4TB theoretical minimum. Yet the design provisions a 50TB/200-node cluster (38TB actually used, 76% utilization) to cover celebrity-merge buffers and 30 days of inactive-user retention. Compute the theoretical minimum first, then size the real cluster several times higher once you account for overhead, replication, and retention beyond the "active" set — provisioning exactly to the minimum leaves no room for growth or failover.

**Q: Would you still pick Redis for a new cache tier, or Valkey?**
**Short:** Pick Valkey for a new cache tier: it is BSD-3 under the Linux Foundation, wire-compatible with Redis, and cheaper on managed services.

A: Valkey, unless something forces Redis. Redis left BSD in March 2024 for RSALv2 and SSPLv1: RSALv2 bars offering the engine as a managed service and SSPLv1 makes a provider release its whole service stack, so the cloud vendors forked it. Redis Open Source 8.0 (May 2025) added AGPLv3 as a third option, a copyleft licence that still puts source-disclosure obligations on anyone hosting a modified engine. Valkey is that fork: BSD-3, stewarded by the Linux Foundation, built by the same long-time Redis contributors, and command- and wire-compatible, so existing clients, Lua scripts, and `redis-cli` habits carry over unchanged. Practically it is now the path of least resistance: AWS ElastiCache and MemoryDB support Valkey 9.1 and price it roughly 20% below the Redis OSS engine on node-based clusters and 33% below on serverless, and Google Memorystore offers it too. The cases for staying on Redis are narrow and specific — a dependency on a Redis module the fork has no equivalent for (RedisTimeSeries) or on Redis Enterprise's Active-Active CRDT geo-replication. JSON and search are no longer among them: the valkey-json and valkey-search modules, shipped together in the valkey-bundle image, cover JSON documents and full-text, tag, numeric, and vector queries. If your design's answer is a plain `ZSET`, `HASH`, or `SET NX`, the licence is the only thing distinguishing them, and it points at Valkey.

---

## 13. Best Practices

1. **Set TTLs on everything** — no TTL means data lives forever and you'll run out of memory.
2. **Add jitter to TTLs** — prevents cache avalanche from synchronized expiration.
3. **Use small, focused cache keys** — avoid giant objects; cache the minimal unit needed.
4. **Instrument your cache** — track hit rate per key namespace, not just globally.
5. **Version your cache keys** — `v2:user:{id}` makes schema migrations easy without flushing.
6. **Use connection pooling** — don't create new cache connections per request.
7. **Plan for cache-cold scenarios** — what happens after a restart? Have a warm-up strategy.
8. **Test invalidation logic thoroughly** — write tests that verify stale data cannot persist beyond TTL.
9. **Use read replicas for read-heavy caches** — distribute read load across replicas.
10. **Limit value size** — large blobs slow serialization and block single-threaded caches.

---

### Cross-Perspective: LLD Connections

**LLD View — Design Patterns That Implement Caching**

- **Proxy** — The canonical caching pattern. A `CachingProxy` implements the same interface as the real service, checks the cache on every request, and delegates to the real object only on a cache miss. Transparent to the caller.
- **Decorator** — Wraps a service with a caching layer that can be stacked with other decorators (logging, metrics). Unlike Proxy, Decorator is composable and chosen explicitly by the caller.
- **Strategy** — Cache eviction policies (LRU, LFU, TTL, ARC) are interchangeable strategies. The cache holds a reference to an `EvictionStrategy` that can be swapped at runtime without changing the cache structure.
- **Singleton** — Cache managers and connection pool clients (Redis client) are Singletons — one instance per JVM shared across all request threads to prevent connection storms.

---

**Cross-references:** [backend/caching_strategies_deep_dive](../../backend/caching_strategies_deep_dive/caching_strategies_deep_dive.md) (cache stampede protection, multi-tier caching, write-behind implementation), [database/database_caching_patterns](../../database/database_caching_patterns/database_caching_patterns.md) (DB-level caching and materialized views), [database/in_memory_databases](../../database/in_memory_databases/in_memory_databases.md) (Redis/Memcached internals), [spring/spring_caching](../../spring/spring_caching/spring_caching.md) (`@Cacheable`/`@CacheEvict` and Spring's cache abstraction), [llm/llm_caching](../../llm/llm_caching/llm_caching.md) (KV-cache and prompt caching for LLM inference). Related HLD pages: [Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md) (where a cache sits on the read ladder), [Design a Distributed Cache](../case_studies/design_distributed_cache.md) (the cache tier itself: routing, hot keys, fills and invalidation), [Design Instagram Photo Sharing](../case_studies/design_instagram_photo_sharing.md) (metadata hydration cache in front of a media product), [Design a Local Delivery Service](../case_studies/design_local_delivery_service.md) (short-TTL availability pages per store), [Design an Online Auction](../case_studies/design_online_auction.md) (snapshot cache for listing pages while the owner holds committed state).

---

## 14. Case Study: Designing a Cache for a Twitter-Scale Social Feed

### Problem Statement

Build the timeline cache for a Twitter-scale social network.

- **Users:** 500M registered, 200M DAU
- **Content:** 100B tweets stored, 500M new tweets/day
- **Read traffic:** 300k req/sec peak (timeline reads)
- **Write traffic:** 6k tweets/sec average, 150k/sec during major events (World Cup)
- **Latency SLA:** p99 < 100ms for timeline read, p50 < 20ms
- **Followers distribution:** median 200 followers, p99 = 50k, top 1000 accounts each > 1M followers
- **Storage budget:** 50TB Redis cluster across 200 nodes (256GB each)

### Architecture Overview

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Read["Read Path"]
        redis@{ icon: "logos:redis", form: "square", label: "Redis Cluster<br/>200 shards", pos: "b", h: 44 }
        client(["Client<br/>mobile/web"]) --> gateway("API Gateway")
        gateway --> timeline("Timeline Service<br/>L1 Caffeine")
        timeline -->|"L1 MISS"| redis
        timeline -.->|"L1 HIT"| returned(["Timeline"])
        redis -.->|"L2 HIT"| returned
    end

    subgraph Write["Write Path"]
        kafka@{ icon: "logos:kafka", form: "square", label: "Kafka topic", pos: "b", h: 44 }
        writeapi(["Tweet Write API"]) --> kafka
        kafka --> fanout("Fan-out Worker")
    end

    redis -->|"L2 MISS"| tweetdb("Tweet DB<br/>Manhattan")
    fanout <--> tweetdb

    class client,writeapi,returned io
    class gateway,timeline req
    class tweetdb frozen
    class fanout mathOp
```

The read path forks on two cache tiers — an L1 Caffeine miss falls through to the Redis cluster, and only a Redis miss reaches the Manhattan-backed Tweet DB; the write path fans out asynchronously through Kafka, decoupling the write API from the per-follower fan-out cost.

### Key Design Decisions

1. **Hybrid fan-out (write vs read).** Fan-out on write for normal users (< 10k followers): push tweet_id into each follower's `feed:{uid}` sorted set. Fan-out on read for celebrities (> 1M followers): timeline read merges follower's base feed with celebrity tweets fetched live. *Alternative rejected:* pure fan-out-on-write — Justin Bieber posting would queue 100M Redis writes, saturating the cluster.

2. **Celebrity threshold detection.** Author with > 10k followers flagged at write time; > 1M followers skipped from fan-out entirely. *Alternative rejected:* static threshold for all users — sub-celebrities (50k followers) still benefit from pre-computation since their tweets are rare.

3. **Redis sorted sets with tweet_id as score.** ZADD with timestamp-derived score; `ZRANGE key +inf -inf BYSCORE REV LIMIT 0 N` returns the latest N tweets in O(log N + N). Cap each timeline at 800 entries (ZREMRANGEBYRANK). *Alternative rejected:* Redis list (LPUSH/LTRIM) — sorted set allows efficient merge with celebrity tweets by timestamp.

4. **Two-tier caching (L1 Caffeine + L2 Redis).** Hot celebrity tweets cached in JVM-local Caffeine (100MB, 5s TTL). Eliminates ~80% of Redis hits for top 1000 accounts. *Alternative rejected:* Redis-only — a single shard holding a celebrity's tweet sees roughly 150k QPS, well past the ~100k practical single-key ceiling.

5. **Jittered TTL + XFetch probabilistic early expiration.** Each timeline cached with TTL = 24h + uniform(-1h, +1h). Reads with `now - delta * log(rand()) >= expiry` trigger early background refresh. *Alternative rejected:* fixed 24h TTL — after a Redis failover, all 200M entries repopulate simultaneously (stampede).

6. **Write-through invalidation on delete.** Tweet deletion publishes to a `tombstone` Kafka topic; fan-out workers ZREM the tweet from all follower timelines within 2s. *Alternative rejected:* TTL-based eventual cleanup — deleted tweets visible for up to 24h.

7. **Per-key mutex for cache reconstruction.** On L2 miss, use `SET feed:{uid}:lock NX PX 5000` before rebuilding from DB. Other readers serve stale entry or block briefly. *Alternative rejected:* unbounded reconstruction — 1000 concurrent misses on the same key hammer the DB with identical queries.

The hybrid fan-out decision (points 1 and 2 above) in one picture:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    tweet(["New tweet"]) --> check{"Follower count?"}
    check -->|"under 10k"| write("Fan-out on write<br/>sync push to feeds")
    check -->|"10k to 1M"| degraded("Fan-out on write<br/>async, lower priority")
    check -->|"over 1M"| read("Fan-out on read<br/>merge live, skip push")

    write --> feed("follower feed list")
    degraded --> feed
    read --> l1("L1 Caffeine cache")

    class tweet io
    class check mathOp
    class write train
    class degraded req
    class read frozen
    class feed,l1 base
```

Below 10k followers the tweet is pushed synchronously to every follower's feed; between 10k and 1M it is still pushed but asynchronously and lower-priority; above 1M followers (~1000 accounts) fan-out is skipped entirely and the timeline read merges celebrity tweets live from the L1 cache.

### Implementation

Fan-out worker (write path):

```java
@KafkaListener(topics = "tweet-published")
public void onTweet(TweetEvent ev) {
    long authorFollowers = followGraph.countFollowers(ev.authorId());
    if (authorFollowers > CELEBRITY_THRESHOLD) {
        celebrityCache.put(ev.authorId(), ev);          // L1, skip fan-out
        return;
    }
    double score = ev.timestampMs();
    try (var pipeline = redis.pipelined()) {
        followGraph.streamFollowers(ev.authorId()).forEach(followerId -> {
            String key = "feed:" + followerId;
            pipeline.zadd(key, score, String.valueOf(ev.tweetId()));
            pipeline.zremrangeByRank(key, 0, -801);     // cap at 800
            pipeline.expire(key, jitteredTtl());
        });
    }
}

private long jitteredTtl() {
    return 86400 + ThreadLocalRandom.current().nextLong(-3600, 3600);
}
```

Timeline read (XFetch + mutex):

```java
public List<Tweet> getTimeline(long userId) {
    String key = "feed:" + userId;
    CachedFeed cached = redis.getWithTtl(key);
    if (cached != null && !shouldEarlyRefresh(cached)) {
        return mergeCelebrities(userId, cached.tweetIds());
    }
    // Jedis returns "OK" when the NX set wins and null when another caller holds the lock
    boolean won = "OK".equals(redis.set(key + ":lock", "1", SetParams.setParams().nx().px(5000)));
    if (cached != null) {
        if (won) CompletableFuture.runAsync(() -> rebuildAndCache(userId));
        return mergeCelebrities(userId, cached.tweetIds());   // serve stale
    }
    if (won) return rebuildAndCache(userId);                  // cold miss, one rebuilder
    return waitForRebuild(userId);                            // losers poll the key, never the DB
}

private boolean shouldEarlyRefresh(CachedFeed c) {
    double delta = 30.0;                                 // beta factor
    double remaining = c.ttlSeconds();
    return remaining < -delta * Math.log(Math.random());
}
```

**What the formula is telling you.** "Roll a random number on every read; the closer the entry is to expiring, the more likely that roll says refresh me now — so the key gets rebuilt by one early reader before it ever expires, and there is never a moment where everyone misses at once."

The reason `-log(random())` appears rather than a plain threshold is that a fixed "refresh in the last 5 seconds" rule just moves the stampede 5 seconds earlier — every reader in that window still fires. Drawing from `-log(uniform)` gives an unbounded tail: most rolls are small, a few are large, so refreshes scatter across a widening window instead of clustering at one instant.

| Symbol | What it is |
|--------|------------|
| `remaining` | Seconds of TTL left on the cached entry (`c.ttlSeconds()`) |
| `delta` | Aggressiveness knob, `30.0` here. Larger `delta` = refresh earlier and more often |
| `Math.random()` | Uniform draw in `(0, 1)` |
| `-log(random())` | An exponentially distributed number, mean `1.0`. Usually below 1, occasionally much larger |
| `-delta x log(random())` | The randomized refresh threshold in seconds. Mean is `delta` = 30s before expiry |
| `remaining < threshold` | Refresh trigger — true more and more often as `remaining` shrinks toward 0 |

**Walk one example.** With `delta = 30.0`, four different reads land four different thresholds:

```
  random() = 0.90  ->  -30 x log(0.90)  =    3.16 s
  random() = 0.50  ->  -30 x log(0.50)  =   20.79 s
  random() = 0.10  ->  -30 x log(0.10)  =   69.08 s
  random() = 0.01  ->  -30 x log(0.01)  =  138.16 s

  entry with remaining = 25s :
    0.90 roll -> 25 < 3.16   is false -> serve cached
    0.50 roll -> 25 < 20.79  is false -> serve cached
    0.10 roll -> 25 < 69.08  is TRUE  -> one reader refreshes early
    0.01 roll -> 25 < 138.16 is TRUE  -> refresh even earlier

  entry with remaining = 2s :
    every roll above returns TRUE -> refresh is now near-certain
```

Read the two blocks together: at 25s out only the unlucky-tail readers refresh (a trickle), and by 2s out essentially every reader would refresh — but by then the first trickle already rebuilt the key, so nobody is left to stampede. The per-key mutex in decision 7 is the safety net for the case where the trickle never fires.

### Tradeoffs

| Strategy           | Fan-out on Write | Fan-out on Read | Hybrid (chosen)  |
|--------------------|------------------|-----------------|------------------|
| Read latency       | ~5ms             | ~80ms           | ~15ms p50        |
| Write amplification| O(followers)     | O(1)            | O(min(F, 10k))   |
| Storage cost       | High (duplicated)| Low             | Medium           |
| Celebrity scaling  | Broken           | Fine            | Fine             |
| Code complexity    | Low              | Low             | High             |
| Stale window       | None             | None            | Up to 5s         |

### Metrics & Results

- **Cache hit rate:** 96.4% (L1+L2 combined), 88% Redis-only
- **Timeline read p50:** 18ms, p99: 72ms, p99.9: 140ms
- **Fan-out latency:** 95% of followers receive tweet within 1.2s
- **DB read QPS:** reduced from theoretical 300k to 11k (27x reduction)
- **Redis memory:** 38TB used of 50TB budget (76% utilization)
- **Cost:** $180k/month for Redis cluster vs estimated $2.1M/month if served from DB

**Put simply.** "Every timeline is a capped list of 800 IDs, so its size is fixed and knowable — multiply that fixed size by the number of users you intend to keep warm and you have the cluster floor, before you add anything for overhead, celebrities, or retention."

The cap is the load-bearing decision. Without `ZREMRANGEBYRANK` holding each feed to 800 entries, per-user size grows with tweet volume and no capacity number is ever stable.

| Symbol | What it is |
|--------|------------|
| `n` | Tweet IDs retained per timeline — capped at `800` by decision 3 |
| `b` | Bytes per ID — `8` (a 64-bit snowflake ID) |
| `raw` | Payload per user: `n x b` |
| `overhead factor` | Redis sorted-set bookkeeping (ordered index, hash index, pointers) on top of raw |
| `s` | Realistic bytes per user after overhead: about `12KB` |
| `U` | Users kept warm — `200,000,000` DAU |
| `floor` | Theoretical minimum cluster memory: `U x s` |

**Walk one example.** Decimal units (1KB = 1000 bytes), the convention the case study uses:

```
  raw per user   : 800 x 8 bytes            =  6,400 bytes  =  6.4 KB
  with overhead  : ~12 KB per user          (roughly 1.9x raw)

  cluster floor  : 200,000,000 x 12 KB      =  2.4 TB
  actually used  :                             38   TB   (~16x the floor)
  provisioned    :                             50   TB
  utilization    : 38 / 50                  =  0.76  =  76%
```

The 16x gap between floor and reality is the point of the exercise. Celebrity-merge buffers, replication, and 30 days of inactive-user retention are not rounding errors on top of the floor — they are the majority of the bill. Compute the floor to sanity-check the order of magnitude, never to size the purchase order.

**Stated plainly.** "Hit rate converts directly into backend QPS: whatever fraction misses is the fraction of peak traffic the database still has to answer."

| Symbol | What it is |
|--------|------------|
| `QPS_peak` | Peak request rate arriving at the service — `300,000` timeline reads/sec |
| `h` | Combined L1 + L2 hit rate — `0.964` |
| `1 - h` | Miss rate that falls through to Manhattan |
| `QPS_db` | Database load: `QPS_peak x (1 - h)` |
| `reduction` | `QPS_peak / QPS_db`, equivalently `1 / (1 - h)` |

**Walk one example.** Peak read traffic against the measured combined hit rate:

```
  miss rate  : 1 - 0.964                    = 0.036
  DB QPS     : 300,000 x 0.036              = 10,800  ~= the reported 11k
  reduction  : 300,000 / 11,000             = 27.3x

  what the L1 tier alone is worth:
    Redis-only hit rate 0.88 -> 300,000 x 0.12 = 36,000 QPS
    combined      0.964      -> 300,000 x 0.036 = 10,800 QPS
    the Caffeine L1 removes about 25,200 QPS of Redis and DB work
```

That last comparison is the argument for the second cache tier in one line: 88% to 96.4% looks like a small percentage move, but it is the difference between 36k and 11k queries per second hitting the store behind it.

### Common Pitfalls / Lessons Learned

1. **Synchronized cache expiry stampede.** After a Redis cluster restart, every key was re-loaded with the same default TTL, causing all to expire simultaneously 24h later — a 300k QPS DB spike took out Manhattan for 8 minutes.
   - *Broken:* `redis.expire(key, 86400);`
   - *Fix:* `redis.expire(key, 86400 + ThreadLocalRandom.current().nextLong(-3600, 3600));` plus XFetch early refresh.

2. **Celebrity hot-key on a single Redis shard.** A K-pop star with 100M followers triggered a fan-out that targeted one shard (the followers happened to hash to a hot range), pushing that node to 100% CPU and breaking timeline reads cluster-wide.
   - *Broken:* unconditional fan-out for all authors.
   - *Fix:* `if (followers > 1_000_000) skipFanout(); else fanoutAsync();` plus L1 Caffeine layer on app servers for celebrity content.

3. **Stale tweet count after delete.** Users reported deleted tweets appearing in their timeline for hours. Cache eviction relied on TTL expiry only.
   - *Broken:* `deleteTweet(id); /* cache will expire eventually */`
   - *Fix:* publish to `tombstone` topic, fan-out workers issue `ZREM feed:{uid} {tweetId}` across all affected timelines.

### Interview Discussion Points

**Q: Why sorted set instead of a list?**
A sorted set lets you merge celebrity tweets (fetched separately) with the base timeline by score (timestamp) in a single pass. Lists force you to do an O(N) merge in application code, and inserting an out-of-order tweet costs O(N).

**Q: How do you handle a user who follows 5000 celebrities?**
You cap the celebrity merge: fetch the latest 50 tweets from each celebrity's per-author cache, then take the top 200 by timestamp. Worst case is 5000 GETs, but those keys are L1-cached on every app server, so it's effectively zero Redis traffic.

**Q: Why not use write-through for everyone?**
Write-through synchronously updates cache on every write, blocking the producer. For a viral tweet with 1M followers, the publisher would wait minutes. Fan-out via Kafka makes the write fast (50ms) and the cache update happens asynchronously.

**Q: How would you handle a Redis shard failure?**
Each shard has a replica; Redis Cluster promotes it after the primary misses `cluster-node-timeout` (15s by default) plus about a second for the replica election. During failover, timeline reads on affected users fall back to DB reconstruction, protected by the per-key mutex to prevent stampede. The 800-tweet cap keeps reconstruction queries bounded.

**Q: What's the memory cost per user timeline?**
800 tweet IDs at 8 bytes each = 6.4KB raw, ~12KB with sorted-set overhead. 200M active users x 12KB = 2.4TB minimum. We provision 38TB to allow oversize celebrity-merge buffers and inactive user retention (last 30 days).

**Q: How do you decide the celebrity threshold of 10k?**
Empirically: at 10k followers, fan-out completes in < 500ms with our Kafka throughput. Beyond 1M followers, fan-out latency exceeds the user's expected freshness window, and storage cost becomes prohibitive. Between 10k and 1M, fan-out is degraded (async, lower priority) but still pre-computed.

**Q: Could you use Memcached instead of Redis?**
No — Memcached has no native sorted-set type, no atomic ZADD/ZREMRANGEBYRANK, no replication for failover, no Lua scripting for the XFetch logic. You'd end up reimplementing half of Redis in application code.
