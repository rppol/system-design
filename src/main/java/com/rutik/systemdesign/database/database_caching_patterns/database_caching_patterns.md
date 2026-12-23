# Database Caching Patterns

## 1. Concept Overview

Database caching places a fast, in-memory store (typically Redis or Memcached) between the application and the database to reduce database load and lower read latency. A cache hit returns data in ~0.5ms versus ~5–50ms for a database read. At high throughput, effective caching can reduce database read QPS by 90–99%, enabling a single database to serve traffic that would otherwise require 10–100× the compute.

The key engineering decisions: which data to cache, how long to cache it (TTL), when to invalidate it, and which read/write pattern to use. Every caching choice trades consistency for performance.

---

## 2. Intuition

A database is a filing cabinet: reliable, complete, but slow to access. A cache is a sticky-note collection on your desk: fast to access, limited space, and you must remember to update the sticky note when the filing cabinet changes. If you forget to update the sticky note, someone reads stale information. The art of caching is deciding which sticky notes to keep, how long to trust them, and when to throw them away.

---

## 3. Core Principles

**Cache hit rate is the primary metric**: A 90% hit rate means 10% of requests hit the database. A 99% hit rate means 1%. Going from 90% to 99% reduces database load by 10x.

**What it means.** "Your average latency is a weighted blend of the fast path and the slow
path — and because the slow path is ~40x more expensive, the misses dominate the average long
after they stop dominating the request count."

Written out, effective latency is `L_eff = h x L_hit + (1 - h) x L_miss`. The framing matters
because engineers read "90% hit rate" as "90% of the win" and it is not close: at h = 0.90 the
10% of requests that miss still contribute 82% of the average latency (2.05 ms of the 2.50 ms).

| Symbol | What it is |
|--------|------------|
| `h` | Hit rate as a fraction. 0.90, not 90 |
| `L_hit` | Latency of a cache hit. ~0.5 ms per the numbers above |
| `L_miss` | Latency of a miss: the failed cache probe *plus* the database read. ~0.5 + 20 = 20.5 ms |
| `1 - h` | Miss rate. Multiplied by request volume, this is the QPS your database actually sees |
| `L_eff` | The blended average one request experiences |

**Walk one example.** `L_hit = 0.5 ms`, `L_miss = 20.5 ms`, 100,000 requests/second:

```
    h       L_eff = h x 0.5 + (1-h) x 20.5        DB QPS      speedup vs no cache
  0.00      0.00 +  20.50               = 20.50 ms   100,000        1.00x
  0.50      0.25 +  10.25               = 10.50 ms    50,000        1.95x
  0.80      0.40 +   4.10               =  4.50 ms    20,000        4.56x
  0.90      0.45 +   2.05               =  2.50 ms    10,000        8.20x
  0.95      0.475+   1.025              =  1.50 ms     5,000       13.67x
  0.99      0.495+   0.205              =  0.70 ms     1,000       29.29x
  0.999     0.4995+  0.0205             =  0.52 ms       100       39.42x
```

Read the last two columns together. Going 0.90 to 0.99 is only 9 percentage points of hit
rate, but it cuts database QPS by 10x (10,000 to 1,000) and latency by 3.6x (2.50 to 0.70 ms).
That is the nonlinear payoff: the same 9-point move from 0.00 to 0.09 would barely register.
Every point of hit rate is worth more than the one before it, which is why cache work that
looks like chasing diminishing returns is usually the opposite.

**Why the "100x load" claim in Cold cache is exactly this formula.** A cold cache is `h = 0`,
so the database sees `(1 - 0) x QPS = 100,000`. A warm cache at `h = 0.99` sees
`(1 - 0.99) x 100,000 = 1,000`. The ratio is `1 / 0.01 = 100`. Nothing about the traffic
changed — the database was simply sized for the 1% and now receives all of it. The higher your
steady-state hit rate, the more violent your cold start, which is the uncomfortable corollary
nobody plans for.

**What actually sets `h`: working-set coverage, not cache size.** `h` is the fraction of
requests whose key is resident, so it is decided by how much of the *frequently requested* key
space fits. Access is typically heavily skewed, so the first slice of memory buys the first
0.90 cheaply and every point after that reaches further into a flatter tail — pushing 0.90 to
0.99 can cost several times the memory that bought the original 0.90. Size the cache against
measured key frequency, and read the table above to decide whether that memory is worth it.

**TTL is the consistency dial**: A shorter TTL keeps data fresher but increases cache miss rate and database load. A longer TTL reduces database load but increases the stale data window.

**Cache invalidation is one of the hardest problems in CS**: Invalidating a cache entry at exactly the right time without missing invalidations or over-invalidating is fundamentally hard. Design for bounded staleness (TTL) rather than exact invalidation when possible.

**Cold cache amplifies failures**: After a deployment, cache flush, or Redis restart, every request is a cache miss. The database receives traffic equivalent to 100× its normal load. Plan for graceful cache warming.

---

## 4. Types / Architectures / Strategies

| Pattern | Read Path | Write Path | Consistency |
|---------|-----------|------------|-------------|
| Cache-aside (Lazy loading) | App checks cache, on miss reads DB, populates cache | App writes to DB only | Eventual (TTL) |
| Read-through | Cache checks DB on miss | App writes to DB only | Eventual (TTL) |
| Write-through | Cache checks DB on miss | App writes to both | Strong (on write) |
| Write-behind (Write-back) | Cache checks DB on miss | App writes to cache, async persist to DB | Eventual (async) |
| Write-around | App reads from DB (bypass) | App writes to DB only | N/A (no cache for writes) |

---

## 5. Architecture Diagrams

**Cache-Aside (Most Common)**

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
        direction LR
        A(["Application"]) -->|"GET key"| B{"Redis hit<br/>or miss?"}
        B -->|"HIT"| C(["return data<br/>~0.5ms"])
        B -->|"MISS"| D["DB query"]
        D --> E["populate cache<br/>SET key value EX ttl"]
        E --> F(["return data"])
    end

    subgraph Write["Write Path"]
        direction LR
        G(["Application"]) -->|"UPDATE row"| H["DB"]
        H -->|"DEL key<br/>(or SET new value)"| I
        I@{ icon: "logos:redis", form: "square", label: "Redis", pos: "b", h: 44 }
    end

    class A,G,C,F io
    class B mathOp
    class D,H,E base
```

Reads check Redis first and fall through to the database only on a miss, repopulating the cache with a TTL; writes go straight to the database and then invalidate (or update) the cache key.

**Write-Through**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Application"]) -->|"UPDATE row<br/>wait for commit"| B["DB"]
    B -->|"SET key, value, TTL<br/>after the commit"| C
    C@{ icon: "logos:redis", form: "square", label: "Redis", pos: "b", h: 44 }
    C -.->|"SET fails"| D["stale cache<br/>until TTL expires"]

    class A io
    class B base
    class D lossN
```

The cache write follows the DB commit but is not atomic with it: if the Redis SET fails after the DB commit, the cache stays stale until TTL expiry (the red path above).

**Write-Behind (Write-Back)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Application"]) -->|"SET key, value"| B
    B@{ icon: "logos:redis", form: "square", label: "Redis", pos: "b", h: 44 }
    B -->|"success<br/>returns immediately"| C(["response"])
    B -.->|"async background"| D["DB UPDATE<br/>persisted later"]
    D -.->|"crash before flush"| E["data loss"]

    class A,C io
    class D base
    class E lossN
```

Use for write-heavy counters and analytics, not financial data: if Redis crashes before the async persist completes, the unsynced writes are lost.

**Cache Stampede Prevention — Unprotected**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["10K requests<br/>same expired key"]) --> B
    B@{ icon: "logos:redis", form: "square", label: "Redis: MISS", pos: "b", h: 44 }
    B --> C["10K DB queries<br/>at once"]
    C --> D["DB overloaded"]

    class A req
    class C base
    class D lossN
```

When a popular key expires, every concurrent request misses the cache at the same instant and queries the database simultaneously, overloading it.

**Cache Stampede Prevention — Techniques**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph PEE["Probabilistic Early Expiration"]
        direction LR
        A(["GET key<br/>+ remaining TTL"]) --> B{"ttl below<br/>random threshold?"}
        B -->|"yes"| C["refresh proactively<br/>before expiry"]
        B -->|"no"| D(["return value"])
    end

    subgraph LOCK["Mutex / Distributed Lock"]
        direction LR
        E@{ icon: "logos:redis", form: "square", label: "Redis GET key", pos: "b", h: 44 }
        E --> F{"hit or<br/>miss?"}
        F -->|"hit"| G(["return value"])
        F -->|"miss"| H{"SET lock<br/>NX PX 5000?"}
        H -->|"acquired"| I["query DB<br/>SET key, value, TTL<br/>DEL lock"]
        H -->|"already locked"| J["sleep 100ms<br/>retry"]
    end

    class A,G,D io
    class B,F,H mathOp
    class C,I train
    class J mathOp
```

Probabilistic early expiration refreshes a key proactively before it expires once the remaining TTL drops below a random cutoff, so refreshes spread out instead of clustering; the mutex lock lets only the request that acquires the lock query the database, while every other concurrent request sleeps and retries instead of piling onto the database.

---

## 6. How It Works — Detailed Mechanics

### Cache-Aside (Lazy Loading) in Java

```java
@Service
public class UserService {

    private final RedisTemplate<String, User> redis;
    private final UserRepository db;
    private static final Duration TTL = Duration.ofMinutes(30);

    public User getUser(long userId) {
        String key = "user:" + userId;

        // 1. Check cache
        User cached = redis.opsForValue().get(key);
        if (cached != null) {
            return cached;  // cache hit: ~0.5ms
        }

        // 2. Cache miss: query DB
        User user = db.findById(userId)
            .orElseThrow(() -> new NotFoundException("User " + userId));

        // 3. Populate cache
        redis.opsForValue().set(key, user, TTL);  // expires in 30 minutes
        return user;
    }

    public void updateUser(long userId, UpdateUserRequest req) {
        // 1. Update DB (source of truth)
        User updated = db.save(/* ... */);

        // 2. Invalidate or update cache
        String key = "user:" + userId;
        redis.delete(key);  // invalidate; next read populates fresh
        // Alternative: redis.opsForValue().set(key, updated, TTL); // update
    }
}
```

**Delete vs update on write**: Deleting the cache key is safer than updating it because update requires the new value to be computed correctly (risk: stale data from a race if two concurrent updates write different values). Delete ensures the next read fetches fresh data from DB. Update avoids one DB round-trip but introduces a race window.

**When to delete: before the DB write, after it, or both.** The order is a separate decision from delete-vs-update, and it is where cache-aside actually goes wrong in production.

```
  delete BEFORE the DB write
    DEL key ; UPDATE row
    a concurrent reader can miss, read the OLD row (not yet committed),
    and repopulate the cache before the write lands -> stale until TTL

  delete AFTER the DB write            <- the correct default
    UPDATE row ; DEL key
    the window shrinks to the invalidation-race case in Section 10:
    only a reader whose DB read STARTED before the write can still lose

  delete after, then delete again on a short delay ("double delete")
    UPDATE row ; DEL key ; sleep(d) ; DEL key
    the second DEL removes anything the slow reader repopulated
```

Delete-after is right because the write is the event that makes the cache wrong; deleting first invalidates a value that is still correct and opens a window for a reader to re-cache it. The residual race — a read that began before the write and finishes after the delete — is the sequence diagram in Section 10, and the second delete is what closes it. Size `d` as the longest plausible read-plus-repopulate, and where the cache reads from a replica, add the replication lag: delete before the replica has the new row and the next miss simply re-caches the old one.

The second delete must be durable, not a `Thread.sleep` in the request thread: enqueue it (a delayed message, or the outbox event that already drives CDC invalidation) so a process crash between the two deletes cannot leave the stale entry in place until TTL. This is also the argument for the version-based keys below, which sidestep the ordering question entirely — a stale writer targets a key nobody will ever read.

### Write-Through

```java
@Transactional
public void updateProduct(long productId, ProductUpdate req) {
    // 1. Write to DB (atomic)
    Product product = productRepository.findById(productId)
        .orElseThrow();
    product.apply(req);
    productRepository.save(product);

    // 2. Update cache synchronously (before returning success)
    String key = "product:" + productId;
    redis.opsForValue().set(key, product, Duration.ofHours(1));
}
// Risk: if Redis fails, the DB has the new data but cache is stale/old
// Fix: use cache.delete() as fallback if SET fails (degraded but safe)
```

### Write-Behind Pattern

```java
// Write immediately to cache
public void incrementPageView(long articleId) {
    String key = "pageviews:" + articleId;
    redis.opsForValue().increment(key);
    // No DB write here — fast path
}

// Background job persists to DB every 30 seconds
@Scheduled(fixedDelay = 30_000)
public void flushPageViews() {
    // SCAN, never KEYS: KEYS is O(N) over the whole keyspace and blocks the
    // single Redis command thread for the duration, stalling every other client.
    ScanOptions opts = ScanOptions.scanOptions().match("pageviews:*").count(500).build();
    List<String> keys = new ArrayList<>();
    try (Cursor<String> cursor = redis.scan(opts)) {
        cursor.forEachRemaining(keys::add);
    }
    for (String key : keys) {
        Long views = redis.opsForValue().get(key);
        if (views != null) {
            long articleId = extractId(key);
            db.updatePageViews(articleId, views);
            // Note: do NOT delete the key — counter continues accumulating
            // Alternatively: use GETDEL (or SET key 0 GET) to atomically read and reset
        }
    }
}
// Risk: Redis crash between increments and flush = lost view counts
// Acceptable for analytics; NOT acceptable for financial counters
```

### Cache Stampede — The Thundering Herd

A cache stampede occurs when a popular cache entry expires and many concurrent requests simultaneously miss the cache, all query the database, and all try to repopulate the cache at the same time.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["page TTL expires<br/>10K req/s (normal: 100 req/s)"]) --> B["10K requests<br/>hit DB at once"]
    B --> C["DB overwhelmed<br/>cascade failure"]

    A -.-> D["Option 1: Mutex lock<br/>serialize to 1 DB query"]
    D --> E(["others wait + retry<br/>latency during lock hold"])

    A -.-> F["Option 2: Background refresh<br/>refresh before expiry"]
    F --> G(["no stampede, no stale serving"])

    A -.-> H["Option 3: TTL jitter<br/>base + random(0, 20%)"]
    H --> I(["expirations spread out<br/>3600s to 4320s"])

    class A req
    class B base
    class C lossN
    class D,F,H mathOp
    class E,G,I train
```

Without protection, 10K requests per second hit the database at once when a popular page's TTL expires (versus a normal load of 100 req/s), overwhelming it; mutex locking, background refresh, and TTL jitter each prevent the pile-up in a different way.

**In plain terms.** "The size of the herd is not the request rate — it is the request rate
multiplied by how long the database takes to answer, because every request that arrives during
that window also misses."

The multiplication is the part people miss. A slow query does not just cost you one slow
query; it widens the window in which duplicates pile up, so herd size and query latency grow
together.

| Symbol | What it is |
|--------|------------|
| `R` | Requests per second for the one expired key. 10,000 here, against a normal 100 |
| `T_db` | How long the repopulating query takes. The width of the vulnerable window |
| `R x T_db` | Concurrent duplicate queries — the herd. All computing the identical answer |
| mutex | Lets exactly 1 of them through; the other `R x T_db - 1` wait on the winner |
| jitter | `base + random(0, base x 0.2)` — spreads expiry so the herd never forms |

**Walk one example.** One popular key expiring at 10,000 req/s:

```
  T_db = 50 ms  ->  10,000 x 0.05 = 500 duplicate queries in flight
  T_db = 500 ms ->  10,000 x 0.50 = 5,000 duplicate queries in flight

  with a mutex, either case ->  1 query. The other 499 (or 4,999) wait.

  499 of the 500 queries computed an answer that was already being computed.
```

Note the feedback loop hiding in the first two lines: the 500 duplicate queries themselves
slow the database, which raises `T_db`, which admits more duplicates. That is the mechanism
behind "DB overwhelmed, cascade failure" — a stampede is self-amplifying, not a fixed spike.

**Why the three fixes are not interchangeable.** The mutex caps the herd at 1 but converts the
other 499 requests' latency into `T_db` of waiting, so it trades a database outage for a
latency spike. Background refresh removes the herd entirely by repopulating *before* expiry,
at the cost of refreshing keys nobody will ask for. Jitter does not shrink any single herd —
it prevents a million keys from herding *simultaneously*, which is a different failure. In
production you usually want jitter plus one of the other two.

### Memcache Leases (Facebook, NSDI 2013)

Facebook's "Scaling Memcache at Facebook" (Nishtala et al., NSDI 2013) fixes two look-aside cache bugs with one mechanism, the **lease**. A lease is a 64-bit token the cache server hands to a client on a miss, bound to that key.

**Stale sets.** Client A misses, reads the database, and stalls. Meanwhile B updates the row and deletes the key. A then writes its old value into the cache, where it stays until TTL. With leases, A's `set` must carry its token. B's delete invalidates every outstanding token for that key, so the server rejects A's late `set` and the stale value never lands.

```mermaid
sequenceDiagram
    participant A as Client A (reader)
    participant MC as memcached
    participant DB as Database
    participant B as Client B (writer)

    A->>MC: get user:42
    MC-->>A: miss + lease token 7
    A->>DB: SELECT user 42
    DB-->>A: old row (A then stalls)
    B->>DB: UPDATE user 42
    B->>MC: delete user:42
    Note over MC: token 7 invalidated
    A->>MC: set user:42 old row, token 7
    MC-->>A: rejected, token no longer valid
    Note over A,MC: next reader misses, gets a new token, caches the new row
```

**Thundering herds.** The server issues a token for a given key at most once every 10 seconds. Any other client that misses on the key inside that window gets no token, only a notice to wait briefly and retry. The token holder usually refills the key within milliseconds, so the retries hit. Facebook reports this cut the peak database query rate from 17K/s to 1.3K/s.

**Stale values.** When a key is deleted, memcached keeps the old value in a short-lived holding area. A client that can tolerate slightly stale data (a like count, a profile photo URL) can take that value instead of waiting for the lease holder, trading staleness for latency per call site.

| Approach | Herd size | Stale-set race | Where the logic lives |
|----------|-----------|----------------|-----------------------|
| TTL jitter | Unchanged per key | Not addressed | Client |
| Mutex key (`SET NX`) | 1 | Not addressed | Client, plus a second key |
| Background refresh | 0 | Not addressed | Client or worker |
| Lease | 1 per key per 10 s | Rejected by the server | Cache server |

The lease is a mutex that the cache server owns and that a delete revokes, which is why it covers both bugs. Stock memcached and Redis do not issue leases; you build the equivalent with a token stored under the key (a version or a random value set on miss and checked with a Lua `SET`-if-token-matches script). For pushing invalidations to clients that keep a local copy, Redis 6+ offers server-assisted `CLIENT TRACKING`; see [Redis Internals](../redis_internals/redis_internals.md).

### Hot Key Problem

A hot key is a cache key accessed at a rate far exceeding what a single Redis node can handle. Redis executes commands on one core, so the ceiling is per-node, not per-cluster: `redis-benchmark` on a modern Xeon reports around 180,000 SET/s without pipelining, but a real workload with larger values, TLS, and no pipelining lands far below that, so **100,000 ops/second per key is the number to plan against** — treat anything approaching it as a hot key.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["trending:top10<br/>500K ops/sec"]) --> B
    B@{ icon: "logos:redis", form: "square", label: "single Redis node<br/>limit ~100K ops/sec", pos: "b", h: 44 }
    B --> C["node CPU-bound<br/>latency spikes for all keys"]

    C -.-> D["1. Local L1 cache<br/>Caffeine, 100ms TTL"]
    D --> E(["1M app-level hits<br/>10K Redis hits"])

    C -.-> F["2. Key replication<br/>10 shards, random read"]
    F --> G(["10x storage<br/>temporary inconsistency"])

    C -.-> H["3. Read from replicas<br/>REPLICA_PREFERRED"]
    H --> I(["reads spread out<br/>slight replication lag"])

    class A req
    class D,F base
    class C lossN
    class H frozen
    class E,I train
    class G mathOp
```

A single key at 500K ops/second exceeds one Redis node's ~100K ops/second limit and makes that node CPU-bound; a local L1 cache, key replication across shards, and reading from replicas each redistribute the load differently.

**The idea behind it.** "Once an L1 cache is in front of it, the traffic Redis sees for a hot
key stops depending on how often the application asks and starts depending only on how many
processes are asking and how fast their local copies expire."

That substitution is the whole trick. `application QPS` is set by your users and you cannot
control it; `processes / L1_ttl` is set by your deployment and you can.

| Symbol | What it is |
|--------|------------|
| app QPS | Reads of the hot key across the fleet. 500,000/s here. Not under your control |
| node limit | ~100,000 ops/second planning figure for one Redis node before it becomes CPU-bound |
| `P` | Application processes, each holding its own L1 copy (Caffeine, Guava) |
| `t` | L1 TTL. 100 ms in the diagram — the freshness you are willing to give up |
| `P / t` | Redis ops/second after L1. Each process refreshes at most once per `t` |

**Walk one example.** The hot key at 500,000 app reads/second, with different fleet shapes:

```
  no L1                                   -> 500,000 ops/s   5x over the node limit

  P =   100 processes, t = 100 ms         ->   1,000 ops/s   500x reduction
  P =   100 processes, t = 1 s            ->     100 ops/s
  P = 1,000 processes, t = 100 ms         ->  10,000 ops/s   50x reduction
  P = 1,000 processes, t = 1 s            ->   1,000 ops/s

  Every row is independent of the 500,000. Ten times the user traffic
  changes nothing -- the L1 absorbs it.
```

The `P = 1,000, t = 100 ms` row is the diagram's "1M app-level hits, 10K Redis hits" case, and
it is also why the flash-sale-flag pitfall in Section 10 reports a 99% reduction from one line
of Caffeine config. The staleness you buy this with is bounded and explicit: at most `t`
seconds, or 100 ms.

**Why L1 is the first fix and replication the last.** Key replication across 10 shards divides
read load by 10 but multiplies storage by 10 and introduces a window where the copies disagree
after a write. Replica reads spread load without extra storage but inherit replication lag.
The L1 cache costs almost nothing, scales with the fleet, and its staleness window is a number
you choose — so it is the default answer, and the other two are for when even `P / t` exceeds
the node limit.

### Cache Invalidation Strategies

| Strategy | Mechanism | Tradeoff |
|----------|-----------|----------|
| TTL (time-based) | Entry expires after N seconds | Simple; bounded staleness |
| Event-driven | Write event triggers cache DEL | Low latency; complex routing |
| CDC-based | DB change → Debezium → cache DEL | Accurate; infrastructure cost |
| Version-based keys | key = "user:42:v7" (include version); version in DB, incremented on write | No invalidation needed; old versions naturally expire |
| Two-level (L1+L2) | Caffeine (local) + Redis (shared) | High hit rate; stale risk |
| Lease token | Cache issues a token on miss; a delete revokes it; `set` without a valid token is rejected | Closes the stale-set race; needs server support or a Lua check |
| Server-assisted tracking | Redis `CLIENT TRACKING` remembers which keys a client read and pushes an invalidation on change | Keeps L1 copies fresh; server memory per tracked key |

**Version-based key approach**:
```java
// DB stores: user_version alongside user data
public User getUser(long userId) {
    // 1. Get current version (lightweight — cached separately or from DB)
    int version = versionCache.get(userId); // short TTL

    String key = "user:" + userId + ":v" + version;
    User cached = redis.opsForValue().get(key);
    if (cached != null) return cached;

    User user = db.findById(userId).orElseThrow();
    redis.opsForValue().set("user:" + userId + ":v" + user.getVersion(), user, TTL);
    return user;
}

public void updateUser(long userId, UpdateUserRequest req) {
    // DB: UPDATE users SET ... , version = version + 1 WHERE id = userId
    db.updateWithVersionIncrement(userId, req);
    // Old cache keys become unreachable (version changed) and expire via TTL
    // No explicit delete needed
}
```

### CDN as Cache Tier

For read-heavy content (product pages, static assets, API responses for public data), CDN functions as a distributed HTTP cache.

```mermaid
sequenceDiagram
    participant C as Client
    participant CDN as CDN Edge Cache
    participant O as Origin Server

    C->>CDN: GET /products/42
    CDN->>O: forward (cache empty)
    O-->>CDN: 200 OK, Cache-Control max-age=3600, stale-while-revalidate=60
    CDN-->>C: 200 OK (cached 1 hour)

    Note over C,CDN: after max-age expires, within the 60s SWR window
    C->>CDN: GET /products/42, If-None-Match "abc123"
    CDN->>O: revalidate
    O-->>CDN: 304 Not Modified
    CDN-->>C: 304 Not Modified (serves cached body)

    Note over O,CDN: on a price update
    O->>CDN: POST purge_cache, files /products/42
    CDN-->>O: purge acknowledged
```

The first request is a cache miss and gets a fresh response carrying Cache-Control directives (1-hour max-age plus a 60-second stale-while-revalidate window); a later conditional GET with the ETag returns 304 without re-sending the body; the origin can force-evict one URL via the purge API on a price update. `Cache-Control: private, no-store` skips the CDN tier entirely for user-specific responses.

---

## 7. Real-World Examples

**Facebook**: TAO (The Associations and Objects) is a two-tier write-through cache of the social graph in front of MySQL. The USENIX ATC 2013 paper reports over one billion reads per second at a **96.4%** overall read hit rate. The two tiers matter as much as the write-through: followers serve reads locally and forward misses to a leader, which coordinates writes and absorbs the thundering herd so MySQL never sees it.

**Twitter**: Used a multi-level cache: Memcached for tweet objects, Redis for timelines (sorted sets), and CDN for media. Timelines were precomputed by fanning out at write time, with high-follower accounts excluded from fan-out and merged in at read time instead — the hybrid fan-out design that keeps a single celebrity post from generating tens of millions of writes.

**Stack Overflow**: Runs SQL Server as the single source of truth with a layered cache in front: a local in-process cache per web server, plus Redis as the shared L2 (a separate Redis database ID per site in the multi-tenant setup). Published 2019 figures: ~1.58 billion Redis commands per day on the primaries against ~308 million HTTP hits, peaking around 87,000 commands/second, with 124 million active keys held in under 96GB on 256GB servers — and Redis CPU averaging ~2%, which is the real lesson: a correctly sized cache tier is almost never the bottleneck.

**Shopify**: Uses Redis with the cache-aside pattern, with TTL-based expiration on every key and TTLs graded by volatility — short for data whose staleness a customer would notice (prices, inventory), long for effectively static descriptive content.

---

## 8. Tradeoffs

| Pattern | Consistency | Write Latency | Read Latency | Complexity |
|---------|-------------|---------------|--------------|------------|
| Cache-aside | Eventual (TTL) | DB only | Cache + DB on miss | Low |
| Read-through | Eventual (TTL) | DB only | Cache + DB on miss | Medium |
| Write-through | Strong on write | Cache + DB | Cache only | Medium |
| Write-behind | Eventual | Cache only | Cache only | High |
| Write-around | N/A | DB only | DB only | Low |

---

## 9. When to Use / When NOT to Use

**Use caching for**: Read-heavy data with tolerable staleness (user profiles, product catalogs, configuration). Computationally expensive queries whose results change infrequently. Rate limiting (Redis counters). Session state.

**Avoid caching for**: Data requiring strict freshness (financial balances, real-time inventory for checkout). Data that is never read twice (unique per-request). Very large objects that don't fit in a cache tier cost-effectively. Data where cache inconsistency causes correctness bugs that the business cannot tolerate.

**Cache-aside vs write-through**: Cache-aside is simpler; the cache is populated on demand. Write-through ensures the cache is always warm after writes. Choose write-through when read latency on cache misses is unacceptable (e.g., initial user session load must be < 50ms).

**Which caching pattern should I use?**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["new data path"]) --> B{"read-heavy with<br/>tolerable staleness?"}
    B -->|"no"| C["avoid caching<br/>(write-around)"]
    B -->|"yes"| D{"can writes tolerate<br/>eventual loss?"}
    D -->|"yes, write-heavy<br/>e.g. counters"| E["write-behind"]
    D -->|"no"| F{"cache-miss read<br/>latency unacceptable?"}
    F -->|"yes, e.g. must<br/>be under 50ms"| G["write-through"]
    F -->|"no"| H["cache-aside<br/>(default)"]

    class A io
    class B,D,F mathOp
    class C,E,G,H train
```

A quick decision path from the guidance above: tolerance for write loss favors write-behind, an unacceptable cache-miss read latency favors write-through, and everything else defaults to cache-aside.

---

## 10. Common Pitfalls

**Cache stampede on Black Friday**: A popular product page cached for 5 minutes. At midnight, the TTL was set identically for all products loaded in one batch. At exactly 00:05, all 1 million product cache entries expire simultaneously. 50K requests/second all miss cache and query the database. Database saturates. Fix: TTL jitter (`base_ttl + random(0, base_ttl * 0.2)`) prevents synchronized expiration.

**Read it like this.** "Give every key its own randomly-offset deadline, so a batch loaded in
one instant does not die in one instant."

The failure was authored at load time, not at expiry time. One batch write with one constant
TTL is a scheduled outage set five minutes into the future.

| Symbol | What it is |
|--------|------------|
| `base_ttl` | The freshness you actually want. 300 s (5 minutes) here |
| `0.2` | Jitter fraction. Sets the spread width as a share of the base |
| `random(0, base_ttl x 0.2)` | Per-key offset, drawn independently. 0 to 60 s in this case |
| spread window | `base_ttl x 0.2` = 60 s. The interval expirations land in |
| `keys / window` | Average misses per second once spread |

**Walk one example.** 1,000,000 product entries loaded in one batch at midnight,
`base_ttl = 300 s`:

```
  without jitter
    every key expires at 00:05:00 exactly
    -> 1,000,000 entries expire in the same instant
    -> the observed 50,000 requests/second all miss -> database saturates

  with jitter: 300 + random(0, 300 x 0.2) = 300 to 360 s
    spread window                 = 60 seconds
    average expirations/second    = 1,000,000 / 60 = 16,667
    peak miss rate falls to       = 50,000 / 3 = 16,667 req/s

  Total misses: unchanged. Peak misses: one third.
```

**Why 20% and not 200%.** The jitter fraction is bounded above by how much extra staleness you
will tolerate: at 20%, a key may live 360 s instead of 300 s. Widen it to 200% and the spread
window becomes 600 s — a 10x lower peak — but some entries now serve data 15 minutes old,
which for the product prices in this story is a pricing bug rather than a cache policy. Choose
the fraction from the staleness budget first, then check whether the resulting
`keys / window` is a rate the database can absorb. If it is not, the real answer is fewer keys
sharing a batch, not more jitter.

**Thundering herd after Redis restart**: Redis is restarted for maintenance. All 10M cache keys are gone. Application traffic continues at full rate. Every request hits the database. Database saturates within seconds. Fix: pre-warm cache before cutting traffic back; use blue-green Redis with data migration; implement circuit breaker on DB if Redis is unavailable.

**Write-behind losing financial data**: Team uses write-behind (async persist) for order counts. Redis server crashes before the 30-second flush. 3 minutes of order count increments are lost. Financial reports are incorrect. Fix: write-behind is only appropriate for data where loss is acceptable (view counts, non-critical analytics). Financial data must use write-through or cache-aside with synchronous DB writes.

**Hot key causing Redis node saturation**: A "flash sale active" flag is checked on every request (100K/second). All requests go to one Redis key on one node. That node hits 100% CPU. Other keys on that node also slow down. Fix: cache the flag locally in the application process (Caffeine/Guava cache) with a 100ms TTL; check Redis only on miss. This reduces Redis reads for that key by 99%.

**Cache invalidation race condition**: Application reads user from DB, starts writing to cache. Simultaneously, another request updates the user in DB and deletes the cache key. The first request finishes and writes the OLD user to cache (the delete happened before the write). Cache now has stale data until TTL. `SET NX` does not fix this: the delete left the key absent, so the stale `SET NX` succeeds. Fix: version-based keys, a lease-style token (store a token on miss, write only if it still matches, and have the writer's delete remove it), or a delayed second delete.

```mermaid
sequenceDiagram
    participant A as Request A (reader)
    participant B as Request B (writer)
    participant DB as Database
    participant R as Redis

    A->>DB: read user (cache miss)
    Note over A,DB: A's read is in flight (slow)
    B->>DB: UPDATE user to v2
    DB-->>B: commit ok
    B->>R: DEL user key
    R-->>B: ack
    DB-->>A: return user v1
    A->>R: SET user key = v1
    Note over R: delete already ran first,<br/>cache now holds stale v1 until TTL expiry
```

Request A's read started first but is slow; Request B's update-and-delete completes while A's read is still in flight, so A's stale v1 arrives after the delete and repopulates the cache, leaving stale data until TTL expiry (the fix above: version-based keys, a lease-style token, or a delayed second delete).

---

## 11. Technologies & Tools

| Tool          | Purpose                          | Key Feature                    |
|---------------|----------------------------------|--------------------------------|
| Redis         | Primary cache store              | Rich data structures, Cluster  |
| Memcached     | Simple string cache              | Multi-threaded, low overhead   |
| Caffeine      | JVM in-process cache (L1)        | W-TinyLFU algorithm, high hit  |
| Ehcache       | JVM in-process cache             | JCache (JSR-107) compatible    |
| Varnish       | HTTP reverse proxy cache         | VCL configuration language     |
| Nginx         | HTTP caching + proxy             | proxy_cache, fastcgi_cache     |
| CloudFront    | CDN for HTTP responses           | Global edge caching            |
| Hazelcast     | Distributed in-memory cache grid | Near-cache, partition-aware    |

---

## 12. Interview Questions with Answers

**Q: What is a cache stampede and how do you prevent it?**
**Short:** A cache stampede is a thundering herd hitting the database when a popular key expires; a mutex lock or TTL jitter prevents it.

A cache stampede (thundering herd) occurs when a popular cache entry expires and many concurrent requests simultaneously miss the cache, all query the database at once. With 10K requests/second hitting the database instead of 100 (normal non-cached load), the database saturates. Prevention strategies: (1) Mutex lock: only one request queries the database when a key is missing; others wait and retry. (2) Background refresh: detect entries nearing expiration and refresh before they expire, serving stale data to current requests. (3) TTL jitter: add random variance to TTL so bulk-loaded entries don't all expire at the same time. (4) Local L1 cache: a short-TTL in-process cache means cache misses are rare even when Redis is unavailable.

**Q: When would you use write-behind caching and what are the durability risks?**
**Short:** Write-behind risks losing every write since the last async flush if Redis crashes, so it must never hold financial or inventory data.

Write-behind (write-back) caches writes in Redis and asynchronously persists them to the database. Use it when write throughput far exceeds database capacity and the data can tolerate loss — view counts, like counts, non-financial analytics counters. The durability risk: if Redis crashes before the async persist completes, all unsynced writes are lost. For a 30-second flush interval, up to 30 seconds of data is at risk. Never use write-behind for financial transactions, inventory counts that affect checkout, or any data where loss causes business or compliance issues.

**Q: How do you invalidate cache entries in a microservices architecture where multiple services write to the same data?**
**Short:** Event-driven invalidation over a message bus gives the most accurate cross-service cache invalidation among the available options.

Options: (1) Event-driven invalidation: the service that owns the data publishes a change event to a message bus (Kafka); all services with cached copies subscribe and invalidate. (2) CDC-based invalidation: Debezium tails the database WAL, detects row changes, publishes invalidation events to Kafka; a cache invalidation service consumes events and deletes keys. (3) TTL-only: accept bounded staleness (e.g., 60-second TTL) and rely on TTL expiration. (4) Version-based keys: the DB version column is part of the cache key; old versions expire naturally. Event-driven is most accurate but requires reliable message delivery and idempotent consumers. TTL-only is simplest and handles most cases.

**Q: What is the difference between cache-aside and read-through caching?**
**Short:** Cache-aside has the application manage cache population explicitly, while read-through delegates that job to the cache layer itself.

Cache-aside: the application manages the cache explicitly. On a read miss, the application queries the database, then populates the cache. On a write, the application updates the database and optionally invalidates/updates the cache. The cache is populated on demand. Read-through: the cache layer transparently queries the database on a miss, returning the result and caching it. The application interacts only with the cache interface. Difference: cache-aside gives the application full control (useful for complex caching logic or non-standard data types); read-through is simpler for the application (implemented by frameworks like Spring Cache, Caffeine LoadingCache) but requires the cache layer to know how to query the database.

**Q: What is the hot key problem in Redis and how do you solve it?**
**Short:** A hot Redis key overwhelms one node regardless of cluster size; a local L1 cache or key sharding across shards fixes it.

A hot key is a single Redis key receiving more traffic than a single Redis node can handle (typically > 100K ops/second). Since Redis keys are pinned to specific nodes in a cluster, one node becomes a CPU bottleneck regardless of cluster size. Solutions: (1) Local in-process cache (Caffeine with 100–500ms TTL): application checks in-process cache before Redis; reduces Redis access rate by 99% for hot keys. (2) Key sharding: replicate the hot key across N Redis keys (e.g., trending:1 through trending:10), read from a randomly chosen shard, write to all. (3) Read from Redis replicas: use `ReadFrom.REPLICA_PREFERRED` to distribute reads across primary and replicas. (4) Use Redis Cluster's read-from-replica mode.

**Q: How does the write-through pattern ensure cache consistency?**
**Short:** Write-through updates the database and cache synchronously on every write, guaranteeing freshness at the cost of slower writes.

Write-through updates both the database and the cache synchronously during each write, ensuring the cache always reflects the current database state for any key that was previously cached. If the write to the database succeeds but the cache update fails, the cache entry should be explicitly deleted (fallback) to prevent stale data. The benefit: any key in the cache is guaranteed to be current as of the last write. The cost: every write pays the latency of updating both the database and cache; writes are slower than pure cache-aside (which only writes to the database). Most appropriate when cache misses are expensive and reads far outnumber writes.

**Q: How do you handle cache warming after a Redis restart?**
**Short:** Cache warming after a restart can rely on Redis persistence, a pre-warming script, or gradual lazy fill-in from normal traffic.

Strategies: (1) Lazy warming: let the cache fill naturally from cache misses. Use a circuit breaker on the database to shed load while the cache warms. (2) Pre-warming script: before cutting traffic over, run a script that reads frequently accessed keys from the database and populates the cache. Identify hot keys from historical access logs. (3) Redis persistence: configure RDB or AOF so Redis restores its state from disk on restart — no warming needed for data that was cached before shutdown. (4) Blue-green cache: maintain a second Redis instance, gradually shift traffic while the new instance warms from the primary's replication stream. (5) Staggered deployment: deploy to a subset of servers, let them warm the cache, then expand.

**Q: What metrics indicate caching is working and when it is degrading?**
**Short:** A cache hit rate falling below roughly 90% is the primary sign of trouble, alongside rising evictions and memory pressure.

Primary metric: cache hit rate = hits / (hits + misses). Target: ≥ 95% for frequently accessed data. Alert if it drops below 90%. Secondary metrics: (1) Cache eviction rate — high evictions (from Redis INFO: evicted_keys) indicate cache is undersized. (2) Average cache miss latency — a spike indicates the database is slow on cache misses. (3) Key TTL distribution — if most keys have very short TTL, they expire before being accessed, contributing to low hit rate. (4) Memory usage vs maxmemory — if approaching 90%, add capacity or reduce TTL. (5) Per-key access frequency (`redis-cli --hotkeys`, which requires an LFU `maxmemory-policy`) — identify hot keys for dedicated treatment.

**Q: What is the stale-while-revalidate CDN pattern?**
**Short:** stale-while-revalidate lets a CDN serve an expired copy instantly while refreshing it in the background, avoiding a latency spike.

`stale-while-revalidate` is a Cache-Control directive telling the CDN to serve the expired copy immediately and fetch a fresh one in the background. The current request never waits on the origin; the next one gets the refreshed copy. This eliminates the latency spike that occurs when an entry expires and the CDN must wait for the origin server to respond before serving the request. The syntax: `Cache-Control: max-age=3600, stale-while-revalidate=60` means: fresh for 1 hour; after expiry, serve stale for up to 60 more seconds while revalidating. The user always gets a fast response; the stale-serving window is bounded to 60 seconds.

**Q: How does Spring Cache abstraction simplify caching?**
**Short:** Spring Cache's AOP annotations add declarative caching to methods, with only per-JVM stampede protection via sync=true and no per-entry TTL control.

Spring Cache (`@Cacheable`, `@CachePut`, `@CacheEvict`) provides declarative caching as an AOP-based abstraction. Annotate methods; Spring intercepts calls, checks the cache, and either returns cached results or calls the method and caches the result. The backing store (Redis, Caffeine, EhCache) is swappable via `CacheManager` configuration.

```java
@Cacheable(value = "products", key = "#productId", unless = "#result == null")
public Product getProduct(long productId) {
    return productRepository.findById(productId).orElse(null);
}

@CacheEvict(value = "products", key = "#product.id")
public void updateProduct(Product product) {
    productRepository.save(product);
}

@CachePut(value = "products", key = "#result.id")
public Product createProduct(CreateProductRequest req) {
    return productRepository.save(new Product(req));
}
```
Limitation: `@Cacheable(sync = true)` locks a key only inside one JVM, so Spring Cache does not handle cross-node stampede prevention, TTL per-entry, or cache-aside logic for complex multi-key operations.

**Q: What is the N+1 caching problem and how do you fix it?**
**Short:** The N+1 caching problem is fixed by replacing N separate lookups with one MGET plus a single batched database query for the misses.

The N+1 caching problem occurs when an application fetches N entity IDs and then makes N individual cache lookups (one per ID). With 100 entities, this is 100 separate Redis round trips (N×RTT). Fix: use `MGET` (Redis multi-get) to fetch all N keys in a single round trip. The cache miss handling: for missing keys, query the database in a single `WHERE id IN (...)` query (not N individual queries). Then populate all N missing keys with a pipeline of SET commands.

```java
public List<User> getUsers(List<Long> userIds) {
    List<String> keys = userIds.stream().map(id -> "user:" + id).toList();

    // Single MGET: one network round trip for all N keys
    List<User> cached = redis.opsForValue().multiGet(keys);

    // Find which IDs had cache misses
    List<Long> missingIds = new ArrayList<>();
    for (int i = 0; i < userIds.size(); i++) {
        if (cached.get(i) == null) missingIds.add(userIds.get(i));
    }

    if (!missingIds.isEmpty()) {
        // Single DB query for all missing IDs
        List<User> dbUsers = userRepository.findAllById(missingIds);

        // Populate cache for misses (pipeline: single round trip)
        // multiSet (MSET) cannot carry a TTL, so pipeline SET ... EX instead —
        // MSET-populated keys never expire and the cache grows without bound.
        // SessionCallback, not RedisCallback: only it binds the template's
        // operations to the pipelined connection.
        redis.executePipelined(new SessionCallback<Object>() {
            @Override
            @SuppressWarnings("unchecked")
            public <K, V> Object execute(RedisOperations<K, V> ops) {
                var users = (RedisOperations<String, User>) ops;
                dbUsers.forEach(u -> users.opsForValue()
                    .set("user:" + u.getId(), u, TTL));
                return null;
            }
        });

        // Merge DB results into cached list
        Map<Long, User> dbMap = dbUsers.stream().collect(toMap(User::getId, identity()));
        for (int i = 0; i < userIds.size(); i++) {
            if (cached.get(i) == null) {
                cached.set(i, dbMap.get(userIds.get(i)));
            }
        }
    }
    return cached;
}
```

**Q: How do you prevent cache-related security issues (cache poisoning)?**
**Short:** Cache poisoning is prevented by never caching per-user responses under a shared key and sanitizing user input used in cache keys.

Cache poisoning: a malicious user causes an incorrect response to be cached and served to other users. Prevention: (1) Never cache responses that vary per-user or include authorization — use `Cache-Control: private` or `Vary: Authorization`. (2) Validate all cache keys: if the cache key contains user input, sanitize it to prevent key collision between users. (3) Use separate cache namespaces per tenant in multi-tenant systems: key prefix = `tenant:{tenant_id}:user:{user_id}`. (4) For CDN: validate `X-Forwarded-Host` and `X-Forwarded-For` headers before using them in cache keys — these can be spoofed to poison other users' caches.

**Q: How does two-level caching (L1 + L2) work?**
**Short:** A local L1 cache answers most reads in sub-microsecond time, falling through to a shared L2 cache and only then to the database.

L1 (local in-process cache, e.g., Caffeine) is checked first. L2 (shared distributed cache, e.g., Redis) is checked on L1 miss. Database is queried only on L2 miss.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["App read"]) --> B{"Caffeine L1<br/>hit?"}
    B -->|"hit (sub-microsecond)"| C(["return"])
    B -->|"miss"| D{"Redis L2<br/>hit?"}
    D -->|"hit (0.5ms)"| E["populate L1"]
    E --> C
    D -->|"miss"| F["DB query (10ms)"]
    F --> G["populate L2 + L1"]
    G --> C

    class A,C io
    class B,D mathOp
    class E,F,G base
```

L1 is an in-process hash lookup and returns in well under a microsecond — three orders of magnitude faster than L2, not a few times faster, which is the whole reason the tier exists; an L1 miss falls through to L2 (about 0.5ms, dominated by the network round trip), which repopulates L1; only an L2 miss reaches the database (about 10ms), which then repopulates both cache levels.

L1 caches ultra-hot data locally, reducing Redis network traffic by 90%+ for the hottest keys. Tradeoff: L1 entries on different application instances may be stale relative to each other for up to the L1 TTL. On L2 invalidation (explicit delete), L1 entries continue serving stale data until their own TTL expires. Acceptable for configuration data and slowly changing reference data; not acceptable for user-facing profile data that must reflect writes quickly.

**Q: What causes the cache invalidation race condition where a stale read repopulates the cache after a delete?**
**Short:** A slow read that outlasts a concurrent write can repopulate the cache with stale data right after the write's own delete.

A slow read that started before a write can finish after the write's cache delete, so it repopulates the cache with the old value and leaves it stale until the next TTL expiry. Request A begins reading the database while it's still slow to respond; meanwhile Request B updates the database and deletes the cache key; Request A's read then finally completes and writes the pre-update value back into what is now an empty cache slot, and nothing triggers another invalidation until TTL. `SET NX` does not close it, because the writer's delete left the key absent and the stale write succeeds anyway. Fix: use version-based keys so a stale write targets a version that's already obsolete and never gets read back, a lease-style token that the writer's delete revokes, or a delayed second delete that removes the stale value.

**Q: In cache-aside, should you delete the cache key before or after the database write?**
**Short:** The cache key should be deleted after the database write, never before, since deleting first widens the stale-read window.

Delete after the database write, never before, because the write is the event that makes the cached value wrong. Deleting first invalidates a value that is still correct and leaves a window in which a concurrent reader misses, reads the pre-update row, and re-caches it — stale until TTL. Deleting after narrows the exposure to one residual race: a read whose database query started before the write can still finish after the delete and repopulate with the old value. Close that with a delayed second delete ("double delete") sized to the longest plausible read-plus-repopulate, plus replication lag if the read path uses a replica; enqueue the second delete durably rather than sleeping in the request thread, so a crash between the two deletes cannot strand the stale entry. Version-based cache keys avoid the whole ordering question, because a stale writer populates a key nobody will look up again.

**Q: How do memcache leases stop both the stale-set race and the thundering herd?**
**Short:** On a miss the cache hands out a token, at most one per key every 10 seconds; a delete revokes it and a set without a valid token is rejected, so late stale writes fail and other misses wait instead of querying.

In Facebook's design (NSDI 2013) a miss returns a 64-bit lease token bound to the key. The client must present the token with its `set`; if a delete for that key arrived after the token was issued, the token is void and the server rejects the `set`, so a slow reader can no longer write a pre-update value back after the writer's delete. For herds, the server issues a token for a key at most once every 10 seconds; other clients that miss in that window are told to wait briefly and retry, and by then the token holder has usually refilled the key. Facebook reports this cut peak database load from 17K to 1.3K queries per second. A stale-values option lets tolerant callers read the just-deleted value instead of waiting.

**Q: Why is a lease better than a client-side mutex key for cache refills?**
**Short:** A client mutex only limits concurrent refills, while a lease is owned by the cache server and revoked by deletes, so it also blocks a stale refill that finishes after a concurrent update.

A `SET lock:key NX PX 5000` mutex lets one client refill and makes the rest wait, which solves the herd, but the cache does not connect the lock to the data: if the winner read the database before a concurrent update and writes after that update's delete, the stale value is cached anyway, and the lock key itself can expire or leak if the winner crashes. A lease ties the right to write to the key's state on the server: the delete revokes the token, so the late write is rejected without any client coordination, and an expired lease simply lets the next miss take a new one. Redis and stock memcached do not issue leases, so emulate one by storing a random token under the key on miss and writing with a Lua script that sets the value only if the token still matches, with the writer's invalidation deleting the token.

**Q: What is write-around caching and when should you use it?**
**Short:** Write-around sends writes straight to the database and skips the cache, trading a first-read miss for never caching unread data.

Write-around sends writes straight to the database and bypasses the cache entirely, so a key is only populated later by a normal read (cache-aside style) rather than at write time. This differs from write-through, which populates the cache immediately on every write — write-around deliberately avoids caching data that may never be read again, which suits write-heavy, rarely-re-read data such as bulk imports, audit logs, or write-once event records. The tradeoff is that the very first read after a write is always a cache miss, a cold read that pays full database latency, which makes write-around a poor fit for data that's read immediately after being written. Use write-around for write-heavy data with low read-after-write likelihood, and pair it with cache-aside to handle the read path.

**Q: What is negative caching and why does it need a shorter TTL than a normal cache entry?**
**Short:** Negative caching stores lookup misses to stop repeated retries hitting the database, but needs a far shorter TTL than positive entries.

Negative caching stores the fact that a lookup found nothing — a `null` or a sentinel value for a missing user ID or a 404 response — so repeated requests for that same absent key stop reaching the database. Without it, a client retrying a bad ID, or an attacker enumerating IDs that don't exist, sends every single request straight through to the database because a cache-aside layer only populates on a hit; caching the miss itself closes that gap. The catch is that negative entries need a much shorter TTL than positive ones — 30-60 seconds rather than the 10+ minutes typical for real data — because the underlying row can be created moments later, and a long-lived negative entry would then mask genuinely new data as still-missing. Apply negative caching to any high-cardinality lookup key exposed to retries or scans, and keep its TTL an order of magnitude shorter than the positive-entry TTL for the same cache.

---

## 13. Best Practices

- **Monitor cache hit rate continuously** and alert on drops below 90% — a silent hit rate drop means the database absorbs unexpected load.
- **Set maxmemory and an appropriate eviction policy** (allkeys-lfu for general caches) before production; never run without memory limits. Policy-by-policy tradeoffs and the `volatile-*` traps are in [`key_value_stores/`](../key_value_stores/key_value_stores.md) and [`in_memory_databases/`](../in_memory_databases/in_memory_databases.md).
- **Add TTL jitter** to all bulk-loaded cache entries to prevent synchronized expiration.
- **Use MGET/pipeline** for bulk cache operations — individual round trips for N keys cost N×RTT.
- **Cache at the right granularity** — cache full objects rather than individual fields; avoid partial object caching which leads to inconsistency.
- **Implement circuit breaker** on the database layer for cache miss path — if the database is slow, don't let cache misses cascade into database overload.
- **Test cache failure modes** — disable Redis and verify the application degrades gracefully (slower, not broken).
- **Never cache unbounded results** — cache paginated results, not full table scans; set reasonable value size limits.

---

## 14. Case Study

**Scenario**: An e-commerce platform with 2M daily active users serves product detail pages at 50K requests/second. Each page requires: product data (DB), inventory count (DB), pricing data (DB), and user-specific discount (DB with user_id). Database handles 8K queries/second at 70% CPU utilization. A seasonal event will triple traffic to 150K requests/second in 2 days.

**Before caching**: 4 DB queries per page × 50K req/s = 200K DB queries/second. Impossible.

**Caching design**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["50K req/s"]) --> B["Layer 1: Caffeine<br/>JVM in-process, 500ms TTL"]
    B -->|"80% hit rate<br/>sub-microsecond<br/>no network"| C(["return"])
    B -.->|"miss"| D
    D@{ icon: "logos:redis", form: "square", label: "Layer 2: Redis<br/>shared, 5-min TTL", pos: "b", h: 44 }
    D -->|"95% hit rate"| C
    D -.->|"miss"| E
    E@{ icon: "logos:postgresql", form: "square", label: "Layer 3: PostgreSQL<br/>cache-miss path only", pos: "b", h: 44 }
    E -->|"~500 QPS<br/>20% x 5% of 50K req/s"| C

    class A req
    class B base
    class C io
```

Product and pricing keys are cached in both layers; user-specific discounts vary per user and live only in Caffeine (Layer 1), while inventory keys live only in Layer 2 (Redis) with acceptable 60-second staleness. The design projects roughly 500 database queries per second at 50K req/s: the two miss rates multiply, so 50,000 x 0.20 x 0.05 = 500, not the 2,500 you would get by counting only the Redis layer.

**Cache invalidation**:
- Product data updated: outbox event → Debezium → Kafka → cache invalidation service deletes Redis key
- Pricing updated: delete Redis key; Caffeine entries expire within 500ms
- Inventory updated: delete Redis key; show 60-second staleness for inventory (acceptable)

**Results at 50K req/s**:
- Caffeine hit rate: 82% (41K requests served from JVM)
- Redis hit rate: 94% of remaining 9K (8.46K from Redis)
- DB QPS: 540 (from 200K theoretical; 99.7% reduction)
- DB CPU: 8% (from 70%)

**At 150K req/s (3× event)**:
- Caffeine: 123K requests (82% of 150K)
- Redis: 25.4K requests (94% of the remaining 27K)
- DB QPS: 1,620 — exactly 3× the 540 measured at 50K req/s, because the hit rates are unchanged and only the input scaled (well within capacity)
- Action: increase Redis memory from 16GB to 32GB for larger working set; no DB scaling needed
