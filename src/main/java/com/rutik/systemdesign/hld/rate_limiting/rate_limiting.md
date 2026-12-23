# Rate Limiting

## 1. Concept Overview

**Rate limiting** is a control mechanism that caps how many requests a client — identified by IP address, user ID, API key, or tenant — can make to a service within a given time window. It is one of the first lines of defense in any production system: a gate between untrusted traffic and the resources (compute, database connections, third-party API budgets) that traffic would otherwise consume without bound.

Architecturally, a rate limiter is almost never the business logic itself — it is **middleware**. It can live at several points in the request path (the API gateway, a service mesh sidecar, the application's own request-handling layer, or even the client SDK), and the choice of where to place it materially changes its effectiveness, latency overhead, and failure modes (covered in §5 and §9).

At its core, every rate-limiting algorithm answers two questions:
1. **How much state must be tracked per client**, and where does that state live (in-process memory vs. a shared store like Redis)?
2. **How is "rate" measured** — as a hard ceiling per fixed time window, a continuously refilling budget (token bucket), or a precise sliding measurement?

The answers produce the five canonical algorithms in §4, each trading off **accuracy** (can it be gamed at window boundaries?), **memory cost** (O(1) counters vs. O(N) timestamp logs), and **burst tolerance** (can a client bank "credit" while idle?).

---

## 2. Intuition

> **One-line analogy**: Rate limiting is like a nightclub bouncer with a capacity limit — no matter how many people arrive, only N per minute get in, protecting the venue from overcrowding.

**Mental model**: Without rate limiting, a single misbehaving client (or DDoS attack) can flood your servers, starving legitimate users. Rate limiters enforce a maximum request rate per client (API key, IP, user ID). Token bucket is the most natural model: a bucket fills at a constant rate (e.g., 100 tokens/minute); each request costs one token; no tokens = rejected. The bucket absorbs short bursts while enforcing long-term rate limits.

**Why it matters**: Rate limiting protects systems from abuse, DDoS attacks, runaway clients, and cascading failures. It's the first line of defense for public APIs and is required by most cloud providers. Without it, one bad actor can take down service for all users.

**Key insight**: Distributed rate limiting (Redis-backed, sliding window log) is necessary when you have multiple API gateway nodes — a per-node rate limit of 100 req/min on 10 nodes = 1000 req/min effective limit, which may be unacceptable. Centralized state (Redis) solves this but adds latency.

---

## 3. Core Principles

Rate limiting is a technique used to control the rate at which clients can make requests to a server or service. It is a foundational component of any production-grade API or distributed system.

### Core Motivations

**1. DDoS Protection**
Distributed Denial of Service attacks flood a service with requests to exhaust its resources. Rate limiting caps the request rate per IP or client, making volumetric attacks far less effective. Even if an attacker controls thousands of IPs, per-IP limits reduce the blast radius.

**2. Fair Usage / Resource Equity**
Without limits, a single heavy consumer can monopolize shared infrastructure — CPU, memory, DB connections — starving other users. Rate limiting enforces fairness so all clients get a reasonable share of system capacity.

**3. Cost Control**
APIs backed by paid third-party services (LLM APIs, SMS gateways, payment processors) can incur runaway costs if clients make unbounded calls. Rate limits act as a circuit breaker on cost exposure.

**4. SLA Enforcement**
Service Level Agreements define guaranteed throughput for each customer tier. Rate limiting is the mechanism that enforces those tiers — a "Free" plan might get 100 req/min while "Enterprise" gets 10,000 req/min.

**5. Preventing Cascading Failures**
When a downstream service is slow, clients often retry aggressively, causing a feedback loop. Rate limiting at ingress prevents this retry storm from propagating.

**6. Business Policies**
Some APIs are rate-limited for business reasons: limiting free-tier scraping, enforcing trial constraints, metering usage-based billing.

---

## 4. Types / Architectures / Strategies — Rate Limiting Algorithms

### Token Bucket

#### Concept
The Token Bucket algorithm models a bucket that holds tokens. Tokens are added at a fixed rate (the "refill rate"). Each incoming request consumes one or more tokens. If the bucket has enough tokens, the request is allowed; otherwise it is rejected or queued.

The key insight: the bucket has a maximum capacity ("burst size"). You can accumulate tokens up to this limit, enabling short bursts of traffic above the average rate.

#### ASCII Diagram

<!-- clip tokens-fill-the-bucket instead -->
```mermaid
xychart-beta
    title "Token Bucket Fill Over Time (refill 10 tok/s, capacity 50)"
    x-axis ["0s start", "0s after burst", "1s refilled", "1s after 5 req", "6s capped"]
    y-axis "Tokens in bucket" 0 --> 50
    bar [10, 0, 10, 5, 50]
```

At 6s the bucket is full at its 50-token cap; when 100 requests arrive at once, only 50 are allowed and 50 are rejected — the bucket absorbs bursts up to capacity, then sheds the rest.

#### Pseudocode

```python
class TokenBucket:
    def __init__(self, capacity: int, refill_rate: float):
        self.capacity = capacity          # max tokens (burst size)
        self.refill_rate = refill_rate    # tokens added per second
        self.tokens = capacity            # start full
        self.last_refill = current_time()

    def allow_request(self, tokens_needed: int = 1) -> bool:
        self._refill()
        if self.tokens >= tokens_needed:
            self.tokens -= tokens_needed
            return True
        return False  # rate limited

    def _refill(self):
        now = current_time()
        elapsed = now - self.last_refill
        new_tokens = elapsed * self.refill_rate
        self.tokens = min(self.capacity, self.tokens + new_tokens)
        self.last_refill = now
```

**In plain terms.** "Don't run a timer that drips tokens in — just check the clock, credit however many tokens should have arrived since you last looked, and never let the pile grow past the burst cap."

This lazy-refill trick is the reason token bucket costs nothing at rest. There is no background job per client; a million idle buckets consume zero CPU because refill only happens when a request forces you to look.

| Symbol | What it is |
|--------|------------|
| `capacity` | Burst size — the highest number of tokens the bucket can ever hold. `50` in the chart above |
| `refill_rate` | Tokens credited per second. This is the sustained rate the limit converges to. `10/s` above |
| `elapsed` | Seconds since the last time this bucket was touched, `now - last_refill` |
| `elapsed * refill_rate` | Tokens owed for the idle period. The whole refill, computed in one multiply |
| `min(capacity, ...)` | The cap. Truncates unused credit so idleness cannot be banked forever |
| `tokens_needed` | Cost of this request, usually `1` — but a heavy endpoint can charge more |

**Walk one example.** Using the chart's bucket (`capacity = 50`, `refill_rate = 10/s`), starting with 10 tokens in the bucket:

```
  t = 0.0s   burst of 100 requests arrives, bucket had 10 tokens
             allowed = 10, rejected = 90, tokens -> 0

  t = 0.5s   next request calls _refill()
             elapsed     = 0.5 - 0.0 = 0.5 s
             new_tokens  = 0.5 x 10  = 5.0
             tokens      = min(50, 0 + 5.0) = 5.0     -> request allowed

  t = 6.0s   client has been idle; a request arrives
             elapsed     = 6.0 - 0.5 = 5.5 s
             new_tokens  = 5.5 x 10  = 55.0
             uncapped    = 4.0 + 55.0 = 59.0
             tokens      = min(50, 59.0) = 50          -> capped

  Time to refill an empty bucket completely:
             capacity / refill_rate = 50 / 10 = 5.0 s
```

The `min` is the term that makes this a rate limiter rather than a quota. Delete it and a client idle for an hour accumulates `3600 x 10 = 36,000` tokens, then dumps all of them at once — precisely the burst the limiter exists to prevent. The `capacity` value is therefore a direct statement of "the largest spike I am willing to absorb."

#### Pros
- Allows controlled bursting — ideal for APIs where users occasionally need short bursts
- Smooth average rate enforcement
- Memory efficient: only store token count and timestamp per user
- Used by AWS, Stripe, and many API gateways

#### Cons
- Two parameters to tune (capacity and refill rate), which can be non-intuitive
- In a distributed system, token state must be shared (e.g., via Redis)
- The wait until the next token is not stored; compute it for `Retry-After` as shortfall / refill rate

---

### Leaky Bucket

#### Concept
The Leaky Bucket algorithm treats incoming requests like water poured into a bucket with a small hole at the bottom. Water (requests) drains at a constant rate regardless of input. If the bucket overflows (queue is full), excess requests are dropped.

The key difference from Token Bucket: output rate is constant and smooth. There is no concept of burst — requests are processed at a fixed, steady rate.

#### ASCII Diagram

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    input(["Bursty input<br/>20 req at once"]) --> queue("Queue<br/>capacity 20")
    queue --> leak("Leak rate<br/>5 req/sec")
    leak --> output(["Smooth output<br/>constant rate"])
    queue -.->|"req21, req22, ..."| dropped(["Dropped<br/>overflow"])

    class input io
    class queue req
    class leak mathOp
    class output io
    class dropped lossN
```

The queue absorbs the burst up to its 20-request capacity; anything past that is dropped, while the leak rate drains it at a fixed 5 requests/sec regardless of how bursty the input was.

#### Pseudocode

```python
class LeakyBucket:
    def __init__(self, capacity: int, leak_rate: float):
        self.capacity = capacity        # max queue size
        self.leak_rate = leak_rate      # requests processed per second
        self.queue = deque()
        self.last_leak = current_time()

    def add_request(self, request) -> bool:
        self._leak()
        if len(self.queue) < self.capacity:
            self.queue.append(request)
            return True  # accepted (queued)
        return False  # dropped (overflow)

    def _leak(self):
        now = current_time()
        elapsed = now - self.last_leak
        leaked = int(elapsed * self.leak_rate)
        for _ in range(min(leaked, len(self.queue))):
            process(self.queue.popleft())
        self.last_leak = now
```

**What this actually says.** "Work out how many requests the drain could have processed while you weren't looking, process exactly that many, and drop anything that arrives while the queue is already full."

Token bucket and leaky bucket use the same lazy clock trick, but they meter opposite ends: token bucket credits *permission* to enter, leaky bucket credits *service* on the way out. That is why one produces bursts and the other cannot.

| Symbol | What it is |
|--------|------------|
| `capacity` | Maximum queue depth — `20` in the diagram. Requests beyond this are dropped, not delayed |
| `leak_rate` | Requests drained per second — `5/s`. The constant output rate the downstream sees |
| `elapsed` | Seconds since `_leak` last ran |
| `elapsed * leak_rate` | How many requests the drain owes for that interval |
| `int(...)` | Floor to a whole request — you cannot process 12.5 requests |
| `min(leaked, len(queue))` | Never drain more than is actually queued |

**Walk one example.** The diagram's bucket (`capacity = 20`, `leak_rate = 5/s`) hit by a burst of 20, then left alone:

```
  t = 0.0s   20 requests arrive at once
             queue = 20 (exactly at capacity)
             requests 21, 22, ... -> dropped immediately

  t = 2.5s   _leak() runs
             elapsed = 2.5 s
             leaked  = int(2.5 x 5) = int(12.5) = 12
             process min(12, 20) = 12
             queue   = 20 - 12 = 8

  Drain time for the full queue:
             capacity / leak_rate = 20 / 5 = 4.0 s

  Worst-case latency for the request at the back of a full queue:
             4.0 s of pure waiting -- it is never rejected, just late.
```

Two things fall out of this arithmetic. First, the output rate is `5/s` no matter what the input looked like — a 20-request burst and a 20-request trickle produce identical downstream load, which is the whole point of a traffic shaper. Second, note the `int()`: the code floors the leak but then sets `last_leak = now`, silently discarding the `0.5` request of credit. Over many small intervals that rounding makes the effective drain slightly slower than `leak_rate`. A production implementation carries the fractional remainder forward instead of advancing `last_leak` all the way.

#### Pros
- Guarantees a constant, smooth output rate — ideal for systems sensitive to traffic spikes
- Prevents downstream overload by acting as a traffic shaper
- Simple conceptual model

#### Cons
- No burst allowance — a legitimate user who was idle cannot use accumulated quota
- Queue introduces latency; requests don't fail fast, they wait
- Queue depth tuning is critical — too small drops too much, too large adds latency

---

### Fixed Window Counter

#### Concept
Divide time into fixed windows (e.g., each minute). Count requests per client in the current window. If count exceeds the limit, reject the request. At the start of a new window, reset the counter.

#### The Boundary Spike Problem

This is the critical flaw of fixed windows. If a user sends requests at the very end of window 1 and the very start of window 2, they can effectively double the allowed rate.

#### ASCII Diagram

<!-- clip minute-edge-lets-double-through instead -->
```mermaid
xychart-beta
    title "Boundary Spike: 200 Requests in a 2-Second Span"
    x-axis ["Window 1 (0-59s)", "Window 2 (60-119s)", "Boundary span (~2s)"]
    y-axis "Requests" 0 --> 200
    bar [100, 100, 200]
```

Both windows individually stay within the 100/min limit, but the 2-second span straddling the boundary (00:59-01:00) sees all 200 requests — double the intended rate. The sliding-window approaches below close this gap.

#### Pseudocode

```python
class FixedWindowCounter:
    def __init__(self, limit: int, window_size: int):
        self.limit = limit
        self.window_size = window_size  # seconds
        self.counters = {}  # key -> (window_start, count)

    def allow_request(self, client_id: str) -> bool:
        now = current_time()
        window_start = int(now / self.window_size) * self.window_size

        if client_id not in self.counters or \
           self.counters[client_id][0] != window_start:
            self.counters[client_id] = (window_start, 0)

        window_start, count = self.counters[client_id]
        if count < self.limit:
            self.counters[client_id] = (window_start, count + 1)
            return True
        return False
```

#### Pros
- Very simple to implement and understand
- Memory efficient: one counter per client per window
- Works well when traffic is evenly distributed

#### Cons
- Boundary spike allows 2x burst at window boundaries
- Not suitable for strict rate enforcement

---

### Sliding Window Log

#### Concept
Instead of a fixed window counter, store the exact timestamp of every request in the last window. To check a new request, count how many timestamps fall within [now - window_size, now]. If below the limit, allow and log the timestamp.

#### Pseudocode

```python
class SlidingWindowLog:
    def __init__(self, limit: int, window_size: int):
        self.limit = limit
        self.window_size = window_size  # seconds
        self.logs = {}  # client_id -> sorted list of timestamps

    def allow_request(self, client_id: str) -> bool:
        now = current_time()
        window_start = now - self.window_size

        if client_id not in self.logs:
            self.logs[client_id] = []

        # Remove timestamps outside the window
        self.logs[client_id] = [
            t for t in self.logs[client_id] if t > window_start
        ]

        if len(self.logs[client_id]) < self.limit:
            self.logs[client_id].append(now)
            return True
        return False
```

#### Pros
- Perfectly accurate — no boundary spike problem
- True sliding window behavior

#### Cons
- Memory intensive: must store every request timestamp
- For high-traffic clients, the log grows large (1000 req/min = 1000 entries)
- Cleanup/pruning adds computational cost

---

### Sliding Window Counter

#### Concept
A hybrid approach that combines the memory efficiency of Fixed Window Counter with the accuracy of Sliding Window Log. It uses a weighted approximation to estimate requests in the current sliding window.

#### Formula

```
rate = current_window_count + previous_window_count * (1 - elapsed / window_size)
```

Where `elapsed` is the time elapsed since the start of the current window.

**Read it like this.** "Count this window's requests for real, then pretend the previous window's requests were spread out evenly and bill yourself for the slice of it that still overlaps your sliding view."

The formula buys the accuracy of a sliding window log using two integers instead of a timestamp per request. The whole approximation lives in one assumption — uniform arrival inside the previous window — and everything you need to know about the algorithm's failure mode follows from that.

| Symbol | What it is |
|--------|------------|
| `current_window_count` | Exact count so far in the current fixed window. No approximation here |
| `previous_window_count` | Exact count from the window that just ended. `84` in the chart |
| `elapsed` | Seconds into the current window. `15` at t = 01:15 |
| `window_size` | Length of a window in seconds. `60` here |
| `1 - elapsed / window_size` | The overlap weight — what fraction of the previous window is still inside the sliding view |
| `rate` | The estimated request count over the trailing `window_size`, compared against the limit |

**Walk one example.** Reproducing the chart's numbers at t = 01:15, `limit = 100`:

```
  elapsed / window_size = 15 / 60           = 0.25
  weight                = 1 - 0.25          = 0.75

  previous contribution = 84 x 0.75         = 63
  current  contribution = 36                = 36
                                              ----
  rate estimate         = 36 + 63           = 99

  99 < 100  -> request ALLOWED, with 1 request of room left.
```

Watch how the weight decays as the current window advances, holding the counts fixed:

```
  t = 01:00   elapsed  0s   weight 1.00   est = 36 + 84.0 = 120.0  BLOCK
  t = 01:15   elapsed 15s   weight 0.75   est = 36 + 63.0 =  99.0  allow
  t = 01:30   elapsed 30s   weight 0.50   est = 36 + 42.0 =  78.0  allow
  t = 01:45   elapsed 45s   weight 0.25   est = 36 + 21.0 =  57.0  allow
  t = 02:00   elapsed 60s   weight 0.00   est = 36 +  0.0 =  36.0  allow

  The previous window's influence fades smoothly to zero instead of
  vanishing all at once -- which is exactly the boundary spike the
  fixed window counter suffers.
```

The `1 - elapsed / window_size` term is the entire fix. Set it to `0` and you have a fixed window counter, with the `2x` boundary burst back. Set it to `1` and the previous window never expires, so a client is throttled forever by traffic it sent minutes ago. The linear decay in between is the uniform-arrival assumption made concrete, and it is why the error stays under `1%` for evenly spread traffic but can under-count a client who crammed all `84` previous requests into the final second of that window.

#### How It Works

```mermaid
xychart-beta
    title "Sliding Window Estimate at t=01:15 (elapsed 15s of 60s window)"
    x-axis ["Previous Window", "Current Window", "Weighted Estimate", "Limit"]
    y-axis "Requests" 0 --> 100
    bar [84, 36, 99, 100]
```

We assume the 84 previous-window requests were uniformly distributed, so the 75% of the previous window that still overlaps the sliding view contributes 75% of them (63) to the estimate: 36 + 63 = 99, just under the limit of 100, so the request is allowed.

#### Why It Works
The approximation is statistically sound when traffic is roughly uniform. In practice, the error is very small (usually < 1%). Redis documents this two-counter construction as one of the standard limiter recipes in its own rate-limiting tutorials, alongside the fixed-window and sorted-set sliding-log variants.

#### Pseudocode

```python
class SlidingWindowCounter:
    def __init__(self, limit: int, window_size: int):
        self.limit = limit
        self.window_size = window_size
        # Store: client_id -> {prev_window_start, prev_count, curr_window_start, curr_count}
        self.state = {}

    def allow_request(self, client_id: str) -> bool:
        now = current_time()
        curr_window_start = int(now / self.window_size) * self.window_size
        elapsed = now - curr_window_start

        state = self.state.get(client_id, {
            'prev_count': 0,
            'curr_count': 0,
            'curr_window_start': curr_window_start
        })

        # Advance window if needed
        if state['curr_window_start'] != curr_window_start:
            state['prev_count'] = state['curr_count']
            state['curr_count'] = 0
            state['curr_window_start'] = curr_window_start

        # Weighted estimate
        weight = 1 - (elapsed / self.window_size)
        estimated = state['curr_count'] + state['prev_count'] * weight

        if estimated < self.limit:
            state['curr_count'] += 1
            self.state[client_id] = state
            return True
        return False
```

#### Pros
- Memory efficient: only 2 counters per client (vs. N timestamps in sliding log)
- Eliminates the boundary spike of fixed windows
- Approximation error is negligible for most use cases
- Easy to implement in Redis with atomic operations

#### Cons
- Approximate, not exact — rare edge cases near the limit may be slightly off
- Slightly more complex logic than fixed window

---

### Distributed Rate Limiting

### The Problem

In a horizontally scaled system with multiple API servers, each server has its own local memory. If you run a fixed-window counter locally on each server, each server independently tracks counts — a client can hit all N servers and consume N times the intended limit.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client"]) --> serverA("Server A<br/>90/100")
    client --> serverB("Server B<br/>90/100")
    client --> serverC("Server C<br/>90/100")
    serverA --> backend(["Backend"])
    serverB --> backend
    serverC --> backend

    class client io
    class serverA,serverB,serverC mathOp
    class backend train
```

Each server tracks its own local counter against the same 100/min limit; a client load-balanced across all three effectively gets 270 requests through — 2.7x the intended cap.

### Solutions

#### 1. Centralized Redis (Recommended)

All API servers share a single Redis instance for rate limiting state. Redis is ideal because:
- Single-threaded atomic operations prevent race conditions
- Sub-millisecond latency (in-memory)
- Built-in TTL for automatic counter expiry
- Lua scripts for atomic read-modify-write

**Redis + Lua Script (Atomic Increment)**

```lua
-- KEYS[1] = rate limit key (e.g., "rl:user:123:1700000060")
-- ARGV[1] = limit
-- ARGV[2] = window TTL in seconds
-- Returns: 1 if allowed, 0 if rate limited

local key = KEYS[1]
local limit = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])

local count = redis.call('INCR', key)
if count == 1 then
    redis.call('EXPIRE', key, ttl)
end

if count <= limit then
    return 1  -- allowed
else
    return 0  -- rate limited
end
```

```python
# Application code
def is_allowed(client_id: str, limit: int, window: int) -> bool:
    now = int(time.time())
    window_key = int(now / window) * window
    key = f"rl:{client_id}:{window_key}"

    result = redis_client.eval(lua_script, 1, key, limit, window)
    return result == 1
```

#### 2. Local + Periodic Sync

Each server keeps a local counter and periodically syncs with a central store. This reduces Redis load at the cost of slight over-counting.

- Trade-off: allows some over-limit requests in the sync interval
- Useful when Redis latency is a concern or for high-throughput scenarios
- Each server "reserves" a chunk of quota from the central store

#### 3. Sticky Sessions

Route each client to the same server (via consistent hashing on client ID). That server owns the client's rate limit state locally.

- Pro: no external dependency for rate limiting
- Con: server failure loses state; uneven load distribution

#### 4. API Gateway Layer

Move rate limiting entirely to the API Gateway (Kong, AWS API Gateway, Nginx). The gateway is the single entry point and can maintain state centrally.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client"]) --> gw("API Gateway<br/>+ Rate Limiter")
    gw --> svcA(["Service A"])
    gw --> svcB(["Service B"])
    gw --> svcC(["Service C"])
    gw --> redis

    redis@{ icon: "logos:redis", form: "square", label: "Redis", pos: "b", h: 44 }

    class client io
    class gw mathOp
    class svcA,svcB,svcC train
```

The gateway is the single chokepoint: it checks Redis once per request, then fans out to whichever service the route targets. This is the most common production architecture. The gateway handles:
- Rate limit checks (Redis-backed)
- Response headers (X-RateLimit-*)
- 429 responses with Retry-After

---

## 5. Architecture Diagrams

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client<br/>Mobile / Web"]) --> gw("API Gateway<br/>Kong / NGINX / AWS GW")
    gw -->|"extract client id"| check{"Rate check<br/>rl:user:123<br/>84/100"}
    check -->|"within limit"| backend(["Backend Services<br/>+ X-RateLimit headers"])
    check -->|"exceeds limit"| reject(["429 Too Many Requests<br/>+ Retry-After"])
    gw -->|"INCR rl:key:window"| redis

    redis@{ icon: "logos:redis", form: "square", label: "Redis Cluster<br/>HA", pos: "b", h: 44 }

    class client io
    class gw mathOp
    class check mathOp
    class backend train
    class reject lossN
```

The gateway extracts the client ID, increments the count in Redis, and branches on the result: within limit forwards to the backend with rate-limit headers attached, over limit returns 429 with `Retry-After`.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    primary -->|replication| replica1
    primary -->|replication| replica2

    primary@{ icon: "logos:redis", form: "square", label: "Redis Primary<br/>writes", pos: "b", h: 44 }
    replica1@{ icon: "logos:redis", form: "square", label: "Redis Replica 1<br/>reads", pos: "b", h: 44 }
    replica2@{ icon: "logos:redis", form: "square", label: "Redis Replica 2<br/>reads", pos: "b", h: 44 }
```

Writes always go to the primary; reads can be served from either replica. Redis Sentinel or Cluster promotes a replica to primary automatically on failure.

### Where Rate Limiting Lives in the Request Path

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client SDK<br/>self-throttle"]) --> gw("Edge / API Gateway<br/>Kong / AWS / NGINX")
    gw --> sidecar("Service Mesh Sidecar<br/>Envoy / Istio local")
    sidecar --> app(["Application Code<br/>business-aware"])
    gw --- redis

    redis@{ icon: "logos:redis", form: "square", label: "Redis / ratelimit<br/>shared counters", pos: "b", h: 44 }

    class client io
    class gw mathOp
    class sidecar mathOp
    class app train
```

Each layer can reject early (saving downstream resources) or pass through with headers for the next layer to make a finer decision. Most production systems combine at least two of these layers.

---

## 6. How It Works — Detailed Mechanics

### Rate Limiting Headers

Standard headers clients should receive so they can back off gracefully:

```http
HTTP/1.1 200 OK
X-RateLimit-Limit: 100          # Total requests allowed in window
X-RateLimit-Remaining: 42       # Requests remaining in current window
X-RateLimit-Reset: 1700000120   # Unix timestamp when window resets
X-RateLimit-Window: 60          # Window size in seconds

# When rate limited (HTTP 429):
HTTP/1.1 429 Too Many Requests
Retry-After: 30                  # Seconds until client can retry
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1700000120
Content-Type: application/json

{
  "error": "rate_limit_exceeded",
  "message": "Too many requests. Retry after 30 seconds.",
  "retry_after": 30
}
```

**Why these headers matter:**
- Clients can implement exponential backoff using `Retry-After`
- Monitoring systems can track `X-RateLimit-Remaining` trends
- Well-behaved SDK clients automatically throttle before hitting limits

---

### Rate Limiting Dimensions

Rate limiting can be applied at multiple granularities:

| Dimension | Key | Use Case | Example |
|-----------|-----|----------|---------|
| IP Address | `rl:ip:1.2.3.4` | DDoS, anonymous abuse | Block scrapers |
| User ID | `rl:user:u123` | Per-account fairness | API tier limits |
| API Key | `rl:key:abc123` | B2B API metering | Partner quotas |
| Route | `rl:route:/search` | Protect expensive endpoints | Search rate limit |
| Tenant | `rl:tenant:acme` | Multi-tenancy SLAs | Enterprise vs. free |
| Global | `rl:global` | System capacity cap | Total QPS ceiling |

### Multi-Tenancy Example

| Tier | Requests/min | Burst | Monthly Quota |
|------|--------------|-------|----------------|
| Free | 60 | 10 | 10,000 |
| Pro | 600 | 100 | 500,000 |
| Enterprise | 6,000 | 1,000 | Unlimited |

**Key design decision:** Use composite keys to apply multiple limits simultaneously.

```python
# A single request might check multiple limits:
checks = [
    f"rl:ip:{client_ip}",          # IP-level limit (anti-abuse)
    f"rl:user:{user_id}",          # User-level limit (fairness)
    f"rl:tenant:{tenant_id}",      # Tenant-level limit (SLA)
    f"rl:route:{route}:{user_id}", # Route-specific limit
]
# ALL must pass for the request to be allowed
```

---

### Concurrency Limiting — the Second Axis

Every algorithm in §4 meters **arrival rate**: requests per unit of time. A concurrency limiter
meters something different — how many of a client's requests are **in flight simultaneously**.
Stripe runs both, which is why its `Stripe-Rate-Limited-Reason` header can come back as
`global-concurrency` or `endpoint-concurrency` rather than `global-rate`/`endpoint-rate` (§7).
Its own engineering post describes the concurrent-requests limiter as "you can only have 20 API
requests in progress at the same time", and reports it firing on the order of 12,000 requests a
month against millions for the rate limiter — rare, but catching a failure mode the rate limiter
structurally cannot see.

Why a rate limit alone does not cover it: Little's Law ties the two together as
`concurrency = rate x latency`. A 100 req/s limit means 10 concurrent requests when the endpoint
runs at 100 ms, but 1,000 concurrent requests when the same endpoint degrades to 10 s. The rate
limiter is perfectly satisfied in both cases while the second one has silently claimed 100x the
server-side resources. Slow, expensive, long-running endpoints (report generation, bulk export,
search over a large corpus) are exactly where this bites.

The implementation is a counter, not a bucket: increment on entry, decrement in a `finally`, and
reject when the count is already at the limit.

```lua
-- KEYS[1] = "cc:{api_key}:{endpoint}"   ARGV[1] = max in flight   ARGV[2] = ttl seconds
local n = tonumber(redis.call('GET', KEYS[1]) or "0")
if n >= tonumber(ARGV[1]) then return 0 end
redis.call('INCR', KEYS[1])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))   -- leak guard for crashed callers
return 1
```

The `EXPIRE` is load-bearing. A rate-limit counter self-heals because the window rolls over; a
concurrency counter does not — every caller that dies between increment and decrement leaks a
permanently held slot, and enough leaks lock the client out forever. Always pair the counter with
a TTL comfortably longer than the endpoint's timeout, and derive the decrement from a `finally`
block rather than the success path.

This is the server-side mirror of the bulkhead in
[Resilience Patterns §4.2](../resilience_patterns/resilience_patterns.md) — same mechanism (bounded concurrent
slots, fast rejection when full), applied to inbound callers rather than outbound dependencies.

---

## 7. Real-World Examples

### X (Twitter) API
- Limits are per endpoint; most use a 15-minute window, with documented exceptions annotated `/24hrs` or `/sec`
- Headers: `x-rate-limit-limit`, `x-rate-limit-remaining`, `x-rate-limit-reset`
- Two separate budgets per endpoint: per-user (OAuth token) and per-app (bearer token)
- Exceeding a limit returns `429` with error code 88; rate limits and billing are tracked separately

### GitHub API
- Unauthenticated: 60 requests/hour per IP
- Authenticated: 5,000 requests/hour per user (15,000 acting for a GitHub Enterprise Cloud org)
- Search API: 30 requests/minute authenticated, 10 unauthenticated (code search: 10/minute)
- GraphQL: 5,000 points/hour (complexity-weighted)
- Secondary limits on top: max 100 concurrent requests, 900 REST points/minute

### Stripe
- Live mode: 100 requests/sec per account; sandbox: 25 requests/sec
- Individual endpoints default to 25 requests/sec, with documented exceptions (Files 20 reads + 20 writes/sec, Payouts 15 creates/sec, Search 20 reads/sec)
- Uses a Redis-backed token bucket per user, plus a concurrency limiter and two load shedders (Stripe engineering, "Scaling your API with rate limiters")
- Returns `429 Too Many Requests` with a `Stripe-Rate-Limited-Reason` header naming the limiter that fired (`global-rate`, `endpoint-rate`, `global-concurrency`, `endpoint-concurrency`, `resource-specific`)

### AWS API Gateway
- Default: 10,000 requests/sec per account per Region with burst of 5,000 (some newer Regions default to 2,500 / 1,250)
- The rate quota is adjustable on request; the burst quota is not
- Per-stage and per-client (API key) throttling; Usage Plans define rate + quota per API key
- Uses Token Bucket algorithm

### OpenAI API
- Rate limits by tokens per minute (TPM) and requests per minute (RPM), plus daily RPD/TPD caps — breaching any one returns 429
- Limits are set per model, and models are retired and replaced often enough that you should read them from the account's limits page rather than hard-coding them
- Scoped to the organization/project, with usage tiers that raise limits as cumulative spend grows

---

## 8. Tradeoffs

### Algorithm Comparison

| Algorithm | Burst Handling | Memory / Key | Accuracy | Implementation Complexity | Best For |
|-----------|----------------|--------------|----------|---------------------------|----------|
| Token Bucket | Up to bucket capacity | O(1) — 2 fields | Exact (within refill granularity) | Low-Medium | Bursty client traffic, public APIs |
| Leaky Bucket | None — smooths to constant rate | O(1) — queue size or counter | Exact | Low-Medium | Traffic shaping in front of fragile downstreams |
| Fixed Window Counter | Up to 2x at window boundary | O(1) — 1 counter | Approximate (boundary flaw) | Very Low | Coarse, low-stakes limits where simplicity wins |
| Sliding Window Log | None (precise) | O(N) — 1 timestamp/request | Exact | Medium | Low-volume, compliance-sensitive limits |
| Sliding Window Counter | Bounded, no 2x spike | O(1) — 2 counters | ~99% accurate (uniform-traffic assumption) | Medium | High-volume APIs needing accuracy + low memory (most production systems) |

The table above lists each algorithm's burst handling and complexity separately; plotting them together shows the actual tradeoff space you're choosing from:

```mermaid
quadrantChart
    title Rate Limiting Algorithm Tradeoff Space
    x-axis Low Complexity --> High Complexity
    y-axis Poor Burst Control --> Good Burst Control
    quadrant-1 Complex and bursty
    quadrant-2 Simple and bursty
    quadrant-3 Simple and smooth
    quadrant-4 Complex and smooth
    Fixed Window: [0.12, 0.12]
    Token Bucket: [0.42, 0.88]
    Leaky Bucket: [0.42, 0.08]
    Sliding Log: [0.8, 0.15]
    Sliding Counter: [0.72, 0.62]
```

Token Bucket and Sliding Window Counter sit in the upper half because they tolerate bursts; Fixed Window's apparent simplicity comes at the cost of the worst burst control (the 2x boundary spike from §4); Sliding Window Log buys exactness with the most memory and no burst allowance at all.

### Distributed Enforcement Strategy Comparison

| Strategy | Consistency | Latency Added | Operational Cost | Failure Mode |
|----------|-------------|----------------|-------------------|--------------|
| Centralized Redis (Lua) | Strong (atomic) | +0.5-1 ms per request | Redis cluster to operate | Redis down → must choose fail-open/fail-closed |
| Local + periodic sync | Eventually consistent | ~0 ms (local) | Low — async background sync | Temporary over-limit during sync interval |
| Sticky sessions (consistent hashing) | Strong per-node | ~0 ms (local) | Load balancer config | Node failure loses that node's client state |
| API Gateway layer | Strong (single chokepoint) | +0.5-1 ms (gateway hop) | Gateway licensing/scaling | Gateway becomes a SPOF if not HA |

---

## 9. When to Use / When NOT to Use

### When to Use

- **Public-facing APIs** — any API consumed by external clients (partners, third-party developers, mobile apps) needs rate limiting so a single integration bug can't degrade service for everyone.
- **Multi-tenant SaaS platforms** — to enforce per-tenant SLA tiers (Free vs. Pro vs. Enterprise) and prevent noisy-neighbor effects.
- **In front of cost-bearing third-party dependencies** — LLM APIs, SMS gateways, payment processors — where unbounded calls translate directly into unbounded cost.
- **Protecting expensive endpoints** — search, report generation, bulk export, and other operations with disproportionate resource cost relative to simple CRUD.
- **Authentication endpoints** — to slow down credential-stuffing and brute-force attacks (combined with account lockout and CAPTCHA).
- **Internal service-to-service calls during incidents** — a downstream slowdown can trigger a retry storm from upstream callers; rate limiting at ingress breaks this feedback loop.

### When NOT to Use (or Not Sufficient Alone)

- **As a substitute for authentication/authorization** — rate limiting controls *volume*, not *identity* or *permission*. An attacker with a valid (if low) quota can still attempt unauthorized actions within that quota.
- **As the sole defense against application-layer DDoS** — a botnet with thousands of distinct IPs/accounts, each staying under its individual limit, can still aggregate to an overwhelming volume. This requires WAF rules, bot detection, and anomaly-based blocking in addition to per-client limits.
- **As a substitute for capacity planning** — rate limiting protects against *abuse*, not against *underprovisioning*. If normal expected load exceeds infrastructure capacity, the fix is autoscaling/capacity, not a tighter limit on legitimate users.
- **When limits are set so high they never trigger** — a rate limiter configured far above realistic usage adds latency and operational complexity for no protective benefit, while creating a false sense of security.
- **For fine-grained, business-aware throttling decisions** — "allow this user one more request because they're mid-checkout" requires application-level logic, not a generic gateway-level rate limiter.

---

## 10. Common Pitfalls

**1. Per-instance counters in a horizontally scaled deployment**
*Broken:* Each of N API server instances runs its own in-memory counter for a "100 requests/minute" limit. A client load-balanced across all N instances effectively gets `100 x N` requests/minute — at N=10, a 100/min limit becomes a 1000/min limit.
*Fix:* Use a centralized store (Redis) for the counter, or explicitly divide the limit by N for per-instance local enforcement (`limit / N`) as a fallback.

**2. The fixed-window boundary spike**
*Broken:* A "100 req/min" fixed window allows 100 requests at 00:59 and another 100 at 01:00 — 200 requests in a 2-second span, double the intended rate.
*Fix:* Use Sliding Window Counter (or Sliding Window Log for exactness) instead of Fixed Window Counter for any limit where boundary gaming matters.

**3. Clock skew across distributed rate-limit nodes**
*Broken:* Each API server computes token-bucket refill using its own local clock. A 500ms drift between nodes causes buckets to "refill in the past" on lagging nodes, silently inflating the effective limit by ~10% on a 1000/min bucket.
*Fix:* Use the rate-limit store's clock as the single source of truth (e.g., Redis `TIME` command) rather than each caller's wall clock.

**4. No defined behavior when the rate limiter's own dependency fails**
*Broken:* The Redis instance backing the rate limiter goes down. The rate-limit check throws an exception, and the API gateway returns 500 to *every* request — a rate-limiter outage becomes a full API outage.
*Fix:* Wrap the rate-limit check in a timeout + circuit breaker. Decide explicitly: fail-open (allow traffic, log for post-hoc analysis — appropriate when availability matters more than strict enforcement, e.g. payments) or fail-closed (reject traffic — appropriate when unmetered access is dangerous, e.g. auth endpoints).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    down{"Rate-limit store<br/>unreachable?"} -->|"no"| normal(["Enforce limit<br/>normally"])
    down -->|"yes"| priority{"Availability matters<br/>more than enforcement?"}
    priority -->|"yes, e.g. payments"| failopen(["Fail-open:<br/>allow + log bypass"])
    priority -->|"no, e.g. auth"| failclosed(["Fail-closed:<br/>reject the request"])

    class down,priority mathOp
    class normal train
    class failopen train
    class failclosed lossN
```

The payments case study (§14) chooses fail-open — payment availability outweighs brief unmetered traffic — while an authentication endpoint should fail-closed instead, since unmetered access there is the more dangerous failure.

**5. Shared quota across logically distinct clients**
*Broken:* A platform issues one API key per top-level account, but that account has 1,000 sub-merchants making calls under it. One misbehaving sub-merchant exhausts the shared bucket, blocking all 999 others.
*Fix:* Key the rate limiter at the actual unit of isolation (per sub-merchant, per integration), with an optional higher-level aggregate limit for billing visibility — not for throttling.

**6. Missing or unhelpful 429 responses**
*Broken:* A rate-limited request returns a bare `429` with no `Retry-After` header. Clients without a backoff strategy retry immediately, creating a thundering herd that keeps the limit perpetually exceeded.
*Fix:* Always include `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Well-built SDKs use these to implement exponential backoff with jitter automatically.

---

## 11. Technologies & Tools

| Tool / Library | Algorithm(s) | Layer | Notes |
|-----------------|-------------|-------|-------|
| **Redis** (`INCR`+`EXPIRE`, or Lua scripts) | Fixed window, token bucket, sliding window counter | Shared state store, any layer | The de facto standard for distributed rate limiting; single-threaded atomicity makes Lua scripts race-free |
| **Envoy / Lyft `ratelimit`** | Generic, descriptor-based | Service mesh sidecar / gateway | gRPC rate-limit service called per-request; open-sourced by Lyft and the reference global rate-limit backend for Envoy and Istio |
| **Kong API Gateway** (rate-limiting plugin) | Fixed window, sliding window | API gateway | Per-consumer, per-route limits with Redis or cluster-wide policy stores |
| **AWS API Gateway** (Usage Plans) | Token bucket | Managed gateway | Per-API-key throttle (steady-state rate) + burst (bucket capacity) configured declaratively |
| **NGINX** (`limit_req` module) | Leaky bucket | Edge / reverse proxy | `limit_req zone=... burst=... nodelay;` — classic edge-layer traffic shaping |
| **Resilience4j `RateLimiter`** | Fixed window-ish (permits per period) | Java application code | In-process; pairs naturally with Resilience4j CircuitBreaker for layered resilience |
| **Guava `RateLimiter`** | Token bucket (with "warm-up" period) | Java application code | Smooths sudden load spikes after idle periods via a warm-up ramp |
| **Bucket4j** | Token bucket | Java, distributed via JCache/Redis/Hazelcast | Distributed token buckets with pluggable backends; popular for Spring Boot APIs |
| **Istio (Envoy-based mesh)** | Local + global descriptors | Service mesh | Local rate limiting per-pod (no extra hop) plus global limits via the `ratelimit` service |

> See [`spring/spring_cloud_patterns`](../../spring/spring_cloud_patterns/spring_cloud_patterns.md) for Spring-specific rate limiter integration and [`backend/rate_limiting_in_depth`](../../backend/rate_limiting_in_depth/rate_limiting_in_depth.md) for production Redis/Lua implementations referenced throughout this module.

---

## 12. Interview Questions with Answers

**Q: What is the difference between Token Bucket and Leaky Bucket?**
**Short:** Token bucket allows bursting from accumulated tokens; leaky bucket enforces a strict constant output rate.

A: Token Bucket allows bursting — tokens accumulate when idle, enabling short bursts above average rate. Leaky Bucket enforces a strict constant output rate regardless of input pattern. Token Bucket is better for APIs where users need burst capacity; Leaky Bucket is better for traffic shaping where downstream systems need steady input.

**Q: How would you implement rate limiting in a distributed system with 10 API servers?**
**Short:** Use a centralized Redis instance with an atomic Lua script incrementing a counter per client and window.

A: Use a centralized Redis instance. Each API server runs a Lua script that atomically increments a counter and checks against the limit. The key includes client ID and time window. Redis's single-threaded model ensures no race conditions. For high availability, use Redis Sentinel or Cluster with replication.

**Q: What is the boundary spike problem in Fixed Window Counter?**
**Short:** Fixed window counters let a client double its rate by bursting across the boundary between two windows.

A: If a window is 1 minute, a client can send 100 requests at 00:59 and 100 more at 01:00. Both windows see 100 requests (within limit), but in the 2-second boundary period, 200 requests were processed — twice the intended rate. Sliding window approaches solve this.

**Q: How does the Sliding Window Counter avoid the boundary spike while being memory efficient?**
**Short:** The sliding window counter weights the previous window's count by its remaining overlap, so it stores two counters per client instead of every timestamp.

A: It uses the formula: `rate = curr_count + prev_count * (1 - elapsed/window_size)`. It only stores 2 counters per client (current and previous window counts), unlike Sliding Window Log which stores every timestamp. The approximation is accurate within ~1% for uniform traffic.

**Q: How do you handle the "celebrity problem" in rate limiting?**
**Short:** Pre-warm caches, raise limits for verified accounts, or rate-limit the content resource rather than only the requester.

A: A celebrity's posts trigger massive fan request spikes. Solutions: (1) pre-warm caches before scheduled events, (2) apply higher limits to verified accounts, (3) use adaptive rate limiting that temporarily raises limits for legitimate viral spikes, (4) apply rate limits on the content resource, not just the requester.

**Q: What HTTP status code should a rate-limited request return?**
**Short:** A rate-limited request returns HTTP 429 Too Many Requests with a Retry-After header.

A: HTTP 429 Too Many Requests (RFC 6585). The response should include a `Retry-After` header indicating when the client can retry. Some systems use 503 Service Unavailable, but 429 is the standard and more informative.

**Q: How would you rate limit by both IP and User ID simultaneously?**
**Short:** Check both an IP-keyed and a user-keyed counter and reject if either limit is exceeded.

A: Check both limits and reject if either is exceeded. Use separate Redis keys: `rl:ip:{ip}:{window}` and `rl:user:{uid}:{window}`. A single request increments both counters. This prevents both anonymous abuse (IP limit) and authenticated abuse (user limit).

**Q: What are the tradeoffs between rate limiting at the API Gateway vs. at the application level?**
**Short:** Gateway-level limiting is centralized but context-poor; application-level has full context but duplicates logic per service.

A: Gateway-level: centralized, no code changes per service, enforced before request hits application, but less context (can't rate limit based on business logic). Application-level: full context available, can make business-aware decisions, but duplicated logic across services and requests hit application before being rejected.

**Q: How does Redis help implement atomic rate limiting?**
**Short:** Redis runs each command and each Lua script to completion on one thread, so a script makes the check, increment, and TTL one unit.

A: Redis runs each command, and each Lua script, to completion on one thread, so nothing interleaves with it. `INCR` alone is already atomic: two concurrent `INCR` calls on a counter at 99 return 100 and 101, and only the first passes a `<= 100` check. The race appears when application code does `GET`, compares, then `SET`: two simultaneous requests both read count=99, both write 100, and both are allowed when only one should be. Using INCR + EXPIRE in a Lua script puts the increment, the limit check, and the TTL-setting into one unit, so no other client sees an intermediate state, and a client crash between `INCR` and `EXPIRE` cannot leave a counter with no TTL.

**Q: How would you design rate limiting for a GraphQL API where queries have variable cost?**
**Short:** Assign each query a complexity score and track a points budget per client instead of a flat request count.

A: Implement cost-based rate limiting. Assign a complexity score to each query (e.g., fetching a list of 100 items = 10 points, nested relations add more). Each client has a points budget per window. Track `used_points` instead of `request_count` in Redis. Reject queries that would exceed the budget before executing them.

**Q: What is the difference between rate limiting and throttling?**
**Short:** Rate limiting rejects excess requests outright; throttling slows or queues them instead of hard-capping.

A: Rate limiting rejects excess requests (hard cap — 429 response). Throttling degrades service for excess requests — slows them down, queues them, or returns partial results. Rate limiting protects the system; throttling tries to serve everyone at reduced quality.

**Q: How would you implement graceful degradation when the Redis rate limiter is down?**
**Short:** Fall back to local in-memory rate limiting with a conservative per-server limit when Redis is unavailable.

A: Use a circuit breaker around the Redis call. Options: (1) fail open — allow all traffic when Redis is unavailable (risky but maintains availability), (2) fail closed — reject all traffic (too strict), (3) fall back to local in-memory rate limiting with conservative limits. Option 3 is usually best — each server enforces limit/N where N is server count.

**Q: Why does clock skew across API servers silently inflate a distributed token bucket's effective limit?**
**Short:** Clock skew across servers lets a lagging node compute refills from the past, silently inflating the effective limit.

A: When each server computes bucket refill from its own local clock, a lagging node calculates a refill "from the past" and grants tokens the bucket shouldn't have yet. Common Pitfall 3 and the §14 case study both quantify it: roughly 500ms of drift across nodes inflated a 1000/min bucket to an effective ~1100/min — about 10% of free extra quota, invisible in any single node's logs because each node's math is locally correct. The fix is to make the rate-limit store the single source of time truth — the case study's Lua script takes `redis.call('TIME')` instead of the caller's wall clock, so every refill calculation uses the same clock regardless of which datacenter the request landed in. Never mix caller-side timestamps into shared rate-limit state; time must come from the same place the counters live.

**Q: Why should a rate-limit check move from the application layer out to the NGINX edge?**
**Short:** Rejecting abuse at the edge avoids burning app-server CPU and Redis round trips on requests already destined for denial.

A: An application-layer check means abusive traffic still consumes the very resources the limiter exists to protect — connections, threads, and CPU on the app servers, plus a Redis round trip per malicious request. The §14 case study's first pitfall shows the consequence: a 100k req/sec flood drove app-server CPU to 100% even though every request was being correctly rejected, because rejection happened after the request had already traversed the expensive part of the stack. Moving the check into NGINX/OpenResty at the edge meant bad traffic received its 429 before touching an app server, cutting app CPU during attacks by 95%. Enforce volume limits as early in the request path as the needed context allows — the module's request-path diagram (§5) shows each layer can reject early, and cheap rejection is the entire point.

**Q: Why should unauthenticated and authenticated clients sit on separate rate-limit tiers instead of sharing one limit?**
**Short:** Unauthenticated traffic is keyed on a cheaply-rotated IP, so it needs a far more conservative limit than authenticated users.

Unauthenticated requests are keyed only by IP, an identity cheap to rotate and often shared behind a NAT, so its ceiling must stay far more conservative than an authenticated user's. GitHub's public API makes the split concrete: 60 requests/hour per IP when unauthenticated versus 5,000 requests/hour per user once a token is presented (§7) — an 80x gap that rewards clients for authenticating instead of forcing everyone through the same anonymous-abuse-sized bucket. Best Practice 2 generalizes this into a full tier ladder — Unauthenticated < Authenticated Free < Paid < Enterprise — because a verified identity (API key or OAuth token) can't be swapped as trivially as an IP, so its quota can safely be far more generous without opening the door to the scraping and enumeration abuse anonymous traffic invites. Key the limiter on the strongest identity a request actually presents, `rl:ip:{ip}` with no token or `rl:user:{uid}` once there is one, rather than forcing every request through the same conservative anonymous rate.

**Q: A parent account has 1,000 sub-merchants sharing one rate-limit bucket — what goes wrong, and what's the right keying?**
**Short:** A shared bucket lets one misbehaving sub-merchant throttle every innocent sibling under the same account.

A: One misbehaving sub-merchant exhausts the shared bucket and blocks all 999 innocent siblings, because the limiter's unit of isolation doesn't match the actual unit of independent behavior. Common Pitfall 5 describes the general failure and the §14 case study makes it concrete: a large platform customer issues an API key per merchant, and a single merchant's runaway integration consumes the parent account's shared quota, throttling every other merchant under that account. The fix is to key the rate limiter at the real unit of isolation — per sub-merchant or per integration — while keeping an optional higher-level aggregate limit for billing visibility only, never for throttling. When designing rate-limit keys, ask "whose bad behavior should be able to affect whom?" — the answer defines the key granularity, and it's usually finer than the billing relationship.

**Q: A client is comfortably inside its 100 req/s rate limit and still exhausts the server — what did the limiter miss?**
**Short:** A rate limiter only meters arrivals, so a compliant client can still exhaust the server via high concurrency on slow endpoints.

A: It missed concurrency — how many of that client's requests are in flight at the same instant, which is a different quantity from how many arrive per second. A rate limiter meters only arrivals, and Little's Law (`concurrency = rate x latency`) means the same 100 req/s is 10 simultaneous requests at 100 ms latency but 1,000 at 10 s. Slow or degraded endpoints therefore let a perfectly compliant client claim orders of magnitude more server-side resources than the rate limit implies. The fix is a second, independent control — a concurrency limiter that caps in-flight requests per key, which is why Stripe runs one alongside its token bucket and returns `global-concurrency`/`endpoint-concurrency` in the `Stripe-Rate-Limited-Reason` header. Implement it as an INCR-on-entry / DECR-in-`finally` counter with a TTL longer than the endpoint timeout, because unlike a windowed rate counter it never self-heals: every caller that dies mid-request leaks a slot permanently. Apply it to the expensive, variable-latency endpoints (export, report generation, search) where rate alone is a poor proxy for cost.

---

## 13. Best Practices

### 1. Graceful Degradation
Never make your rate limiter a hard single point of failure. If Redis goes down, fall back to local rate limiting rather than allowing all traffic or rejecting all traffic.

### 2. Differentiate by Tier
Not all clients are equal. Define multiple rate limit tiers and apply them based on subscription, authentication status, or client type:
- Unauthenticated < Authenticated Free < Paid < Enterprise
- Read endpoints vs. write endpoints (writes are usually more restricted)
- Expensive operations (search, export) vs. cheap operations (status check)

### 3. Per-Endpoint Limits
Global limits are a blunt instrument. Apply specific limits to expensive endpoints (search, report generation, bulk operations) that consume disproportionate resources.

### 4. Use Retry-After Consistently
Always include `Retry-After` in 429 responses. This enables well-behaved clients to implement exponential backoff and avoid hammering the system during recovery.

### 5. Monitor and Alert
Track these metrics:
- Rate limit hit rate per client/endpoint
- `X-RateLimit-Remaining` distribution (clients hovering near 0 are at risk)
- Redis latency for rate limit checks
- False positive rate (legitimate users being blocked)

### 6. Whitelist Internal Services
Internal service-to-service calls should bypass or get much higher rate limits. Use API key classification to identify internal callers.

### 7. Shard Redis for High Traffic
For very high QPS, shard the rate limiting Redis by client ID range to distribute load across multiple Redis instances.

### 8. Test Boundary Conditions
Always test:
- Requests at exactly the limit
- Requests at limit +1
- Concurrent requests that race to the limit
- Window boundary behavior

### 9. Communicate Limits Clearly in Documentation
Developers integrating with your API need to know limits upfront. Document per-endpoint limits, burst allowances, and quota reset schedules clearly.

### 10. Consider Client-Side Rate Limiting
Provide SDK helpers that track and respect rate limits proactively, sending `X-RateLimit-Remaining` values to application code so clients can self-throttle before hitting 429s.

---

**Cross-references:** [backend/rate_limiting_in_depth](../../backend/rate_limiting_in_depth/rate_limiting_in_depth.md) (production implementation: Redis Lua scripts, sliding-window counters, header conventions), [llm/token_economics_and_cost_optimization](../../llm/token_economics_and_cost_optimization/token_economics_and_cost_optimization.md) (token-bucket rate limiting for LLM API quotas). Related HLD pages: [Scaling Reads and Writes](../scaling_reads_and_writes/scaling_reads_and_writes.md) (limiting before the ladder runs out), [Design a Distributed Cache](../case_studies/design_distributed_cache.md) (rate-limit counters on the same cluster technology), [Design an Online Auction](../case_studies/design_online_auction.md) (bid-rate limits), [Design an Online Judge](../case_studies/design_online_judge.md) (per-user, per-lane token buckets), [Design Tinder](../case_studies/design_tinder.md) (limiting abusive location jumps), [Design Video Conferencing](../case_studies/design_video_conferencing.md) (meeting-join limits and enumeration defence).

---

### Cross-Perspective: LLD Connections

**LLD View — Design Patterns That Implement Rate Limiting**

- **Strategy** — Rate limiting algorithms (token bucket, leaky bucket, fixed window, sliding window, sliding window log) are interchangeable Strategy implementations behind a `RateLimitingStrategy` interface. The algorithm can be configured per-client tier, per-endpoint, or per-API key.
- **Decorator** — Rate limiting is applied as a Decorator wrapping service handlers: the rate limit check executes before delegating to the actual handler, transparently enforcing quotas without modifying business logic.
- **Chain of Responsibility** — In an API gateway, rate limiting is one middleware link: auth → rate limit → validation → business logic. Each handler decides to process, reject (429), or forward to the next link.
- **Singleton** — The token bucket / sliding window counter store (backed by Redis or in-memory `AtomicLong`) is managed by a Singleton `RateLimiterRegistry`, shared across all request-handling threads.

---

## 14. Case Study: Rate Limiting a Payments API with a Redis Token Bucket

> **How to read this case study.** It is a *worked design*, not a leaked architecture. Only
> two things here come from Stripe's public record: that Stripe runs a Redis-backed **token
> bucket** per user alongside a concurrent-request limiter and two load shedders (their
> engineering post "Scaling your API with rate limiters"), and their published limits — 100
> requests/sec in live mode, 25 in sandbox, 25/sec for most individual endpoints, `429` with
> a `Stripe-Rate-Limited-Reason` header. Every specific number below — node counts, latency
> percentiles, per-endpoint splits, datacenter layout, cost — is a plausible design exercise
> chosen to make the arithmetic legible, not a Stripe measurement. Treat it as "how you would
> build this for a payments API", and cite only the two published facts as Stripe's.

### Problem Statement

A payments platform exposes a public REST API used by millions of integrations. Rate limiting must protect the platform from abuse and from accidental client bugs (runaway loops, retry storms) while not blocking legitimate bursty traffic. Design targets:

- Total API calls: 5M/day baseline, 50M/day during shopping holidays
- API keys: ~500k active across all merchants
- Requests/sec global: 60 baseline, 600 peak (a shopping-holiday spike)
- Per-key limit: 1000 requests/minute (default), customizable per customer tier
- Rate-limit check overhead budget: < 1 ms (so it never dominates a 30 ms API call)
- Availability: 99.99% — rate limiter outage must not block API requests (fail-open with logging)
- Distributed across 3 datacenters, requests can land on any of them

```
average_rate = calls_per_day / 86,400

  peak_factor  = peak_rate / average_rate
  blast_radius = 1 / nodes
```

**Put simply.** "Convert every daily total into a per-second rate, then check that no single tenant and no single Redis shard is left carrying a number that could hurt."

Scale estimation in a rate-limiter design is really two questions: what rate must the limiter sustain, and what is the worst thing one abusive key can do to the limiter itself. The bullet list answers the first; the shard count answers the second.

| Symbol | What it is |
|--------|------------|
| calls/day | Total API volume — `5M` baseline, `50M` on shopping holidays |
| `86,400` | Seconds in a day. The divisor that turns any daily total into an average rate |
| peak factor | Peak rate ÷ baseline rate. How much burst headroom the limiter must carry |
| per-key limit | `1000 requests/minute` default — the tenant-level ceiling, before endpoint splits |
| Redis nodes | `6`, with `RF=2`. Keys are sharded by API key hash, so one key lives on one shard |
| blast radius | Share of Redis capacity one rogue key can consume — `1 / nodes` |

**Walk one example.** Push the stated scale through each division:

```
  Baseline rate
    5,000,000 calls/day / 86,400 s = 57.9 req/sec   -> the stated "60"

  Holiday peak rate
    50,000,000 / 86,400 s          = 578.7 req/sec  -> the stated "600"
    peak factor = 600 / 60         = 10x

  What one tenant is allowed
    1000 requests/minute / 60 s    = 16.7 req/sec per key
    at 600 req/sec global, a single key at its full limit is
    16.7 / 600 = 2.8% of peak traffic -- comfortably contained.

  Blast radius of one rogue key on the Redis cluster
    a key hashes to exactly ONE of the 6 shards
    worst-case CPU share = 1 / 6 = 16.7%   -> the stated "~16%"
    the other 83.3% of the cluster keeps serving everyone else.

  Memory for the bucket state
    ~500,000 active keys x ~100 bytes = ~50 MB
    trivially resident, which is why PEXPIRE at 2 min is about
    hygiene rather than capacity.
```

The interesting number is `16.7%`, not the traffic rates. A single-node Redis would give a rogue key a `100%` blast radius: saturate that instance and every tenant's rate check starts timing out, which under the fail-open policy means the limiter silently stops limiting for everyone. Sharding converts a total bypass into a partial one, and the fail-open rule is what keeps that partial failure invisible to payments.

The mechanism: a token bucket per API key per endpoint stored in Redis. A Lua script executes atomically (single Redis command) to refill and decrement, so two concurrent requests cannot both consume the last token.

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

    merchant(["Merchant integrations"]) --> gw
    gw -->|"EVALSHA script_sha<br/>key:api_key:endpoint"| redis
    redis -->|"allow / deny<br/>+ headers"| svc(["API Service<br/>charges, etc."])

    gw@{ icon: "logos:nginx", form: "square", label: "NGINX + Lua<br/>extracts key", pos: "b", h: 44 }
    redis@{ icon: "logos:redis", form: "square", label: "Redis Cluster<br/>6 nodes, RF=2", pos: "b", h: 44 }

    class merchant io
    class svc train
```

Sharded by API key hash across 6 nodes (RF=2) — e.g. `key:sk_live_abc:charges` maps to node 2 — so the Lua token-bucket script executes atomically on whichever shard owns that key.

### Key Design Decisions

1. **Token bucket over sliding window** — Token bucket allows burst up to capacity (good UX for legitimate bursty workloads like batch invoicing) and uses constant memory per key. Sliding window log uses O(N) memory per key (one entry per request).
   - *Alternative rejected*: fixed window — allows 2x bursts at boundaries (1000 at 0:59 + 1000 at 1:00).

2. **Redis Lua for atomicity** — A single Lua script reads bucket state, refills based on elapsed time, decrements, and writes back — atomically. Avoids MULTI/EXEC transactions and the race conditions of GET-then-SET.
   - *Alternative rejected*: WATCH + MULTI — works but adds round-trips and retry logic.

3. **API-key-level limits, not IP** — large platform customers front many merchants behind one IP/load balancer. IP-based limits would penalize big customers and miss attackers using rotating IPs.

4. **Per-endpoint limits** — POST /charges (expensive) limited to 100/min; GET /charges (cheap, read-replica) at 1000/min; webhooks unlimited. Keys are `<api_key>:<endpoint_class>` so a noisy GET loop doesn't starve a critical POST.

5. **429 response with `Retry-After` header** — Clients know exactly when to retry. SDKs auto-retry with exponential backoff. Also include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` so well-behaved clients self-throttle.

6. **Sharded Redis cluster on API key hash** — Spreads load across 6 nodes. A single rogue key cannot saturate one Redis instance (only consumes that shard's CPU, ~16% of total).

7. **Fail-open on Redis outage** — If Redis is unreachable for > 100 ms, the limiter allows the request and logs the bypass. Rationale: payment availability matters more than enforcing limits during a Redis incident; abuse during the bypass window can be detected post-hoc from logs.

### Implementation

Token bucket Lua script (executed via `EVALSHA`):

```lua
-- KEYS[1] = bucket key (e.g., "rl:sk_live_abc:charges")
-- ARGV[1] = capacity (tokens)
-- ARGV[2] = refill_rate (tokens per second)
-- ARGV[3] = requested tokens (usually 1)

local key       = KEYS[1]
local capacity  = tonumber(ARGV[1])
local rate      = tonumber(ARGV[2])
local requested = tonumber(ARGV[3])

-- Redis server time, so every caller in every datacenter uses one clock
local t      = redis.call('TIME')
local now_ms = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)

local bucket = redis.call('HMGET', key, 'tokens', 'last_refill')
local tokens      = tonumber(bucket[1]) or capacity
local last_refill = tonumber(bucket[2]) or now_ms

-- Refill based on elapsed time
local elapsed_sec = (now_ms - last_refill) / 1000.0
tokens = math.min(capacity, tokens + elapsed_sec * rate)

local allowed = 0
local retry_after_ms = 0
if tokens >= requested then
    tokens = tokens - requested
    allowed = 1
else
    retry_after_ms = math.ceil((requested - tokens) / rate * 1000)
end

redis.call('HSET', key, 'tokens', tokens, 'last_refill', now_ms)
redis.call('PEXPIRE', key, 120000)  -- evict idle keys after 2 min

return {allowed, math.floor(tokens), retry_after_ms}
```

**The idea behind it.** "You are short by some fraction of a token, and tokens arrive at a known rate — so divide the shortfall by the rate and you have told the client exactly when to come back."

This is the one line that turns a `429` from a rude "no" into a usable contract. Without it clients guess, and guessing is what produces the retry storms the limiter was built to stop.

| Symbol | What it is |
|--------|------------|
| `requested - tokens` | The shortfall — how many tokens are still missing for this request to pass |
| `rate` | Refill rate in tokens per second, the same `refill_rate` from the pseudocode above |
| `/ rate` | Shortfall ÷ rate = seconds until enough tokens exist. The core of the calculation |
| `* 1000` | Convert seconds to milliseconds, since Redis is working in `now_ms` |
| `math.ceil` | Round up. Rounding down would tell the client to retry a hair too early and fail again |
| `elapsed_sec` | `(now_ms - last_refill) / 1000.0` — the lazy refill, in Redis server time |

**Walk one example.** A key on the `POST /charges` policy (`100/min`, so `rate = 100/60 = 1.67 tok/s`) that has just run dry, and the same key on a `1000/min` GET policy:

```
  POST /charges, rate = 1.67 tokens/sec
    tokens    = 0.4, requested = 1
    shortfall = 1 - 0.4          = 0.6 tokens
    seconds   = 0.6 / 1.667      = 0.360 s
    ms        = 0.360 x 1000     = 360.0
    ceil      = 360 ms           -> Retry-After tells the client 360 ms

  GET /charges, rate = 1000/60 = 16.67 tokens/sec
    same 0.6-token shortfall
    seconds   = 0.6 / 16.67      = 0.036 s
    ceil      = 36 ms

  Same deficit, a 10x faster refill, a 10x shorter wait. The client is
  never told to sleep longer than its own tier actually requires.
```

Two supporting details are easy to skim past. `now_ms` comes from `redis.call('TIME')`, not from the application server — with requests landing in any of 3 datacenters, using local clocks would make `elapsed_sec` negative under clock skew and mint free tokens. And `math.floor(tokens)` in the return is only for the `X-RateLimit-Remaining` header; the stored value keeps its fractional part, so partial tokens are never silently thrown away across calls.

Java caller using Jedis:

```java
public RateLimitResult check(String apiKey, String endpoint) {
    String key = "rl:" + apiKey + ":" + endpoint;
    EndpointPolicy p = policies.get(endpoint);

    // The script reads Redis TIME itself, so the caller sends no timestamp
    List<Long> result = (List<Long>) jedis.evalsha(
        SCRIPT_SHA,
        List.of(key),
        List.of(String.valueOf(p.capacity),
                String.valueOf(p.refillPerSec),
                "1"));

    return new RateLimitResult(
        result.get(0) == 1L,
        result.get(1).intValue(),
        result.get(2).intValue());
}
```

NGINX response wiring:

```nginx
location /v1/ {
    access_by_lua_block { ratelimit.check_or_429() }
    proxy_set_header X-RateLimit-Limit     $rl_limit;
    proxy_set_header X-RateLimit-Remaining $rl_remaining;
    proxy_pass http://api_upstream;
}
```

### Tradeoffs

| Approach | Burst handling | Memory/key | Atomicity | Best for |
|----------|---------------|-----------|-----------|----------|
| Token bucket (chosen) | Up to capacity | O(1) — 2 fields | Lua atomic | Bursty APIs |
| Leaky bucket | Smoothed only | O(1) | Lua atomic | Constant-rate flows |
| Sliding window log | Exact | O(N) per window | ZADD/ZREMRANGEBYSCORE | Compliance audit |
| Fixed window counter | 2x burst at boundary | O(1) | INCR (atomic) | Coarse limits |

### Metrics & Results (design targets, not measurements)

- p50 rate-limit check: 0.4 ms; p99: 0.9 ms (budget: < 1 ms)
- Throughput: 8k checks/sec sustained per Redis shard; 48k cluster-wide
- Target 429 rate for legitimate (non-abusive) traffic: well under 0.1% — worth stating as an explicit SLO, since a limiter that throttles good clients is a product bug, not a security win. No public vendor figure is cited here because none of the major payment APIs publish one
- At the 600 req/sec holiday peak the limiter is the cheap part of the request: 0.9 ms p99 against a ~30 ms API call is 3% of the budget
- Memory per active key: ~80 bytes; 500k keys × 80 = 40 MB cluster-wide, so under 7 MB on each of the 6 shards (the ~50 MB figure in the scale estimate above rounds the per-key cost up to 100 bytes)
- Cost: 6 × `cache.r6g.large` at the current us-east-1 on-demand list price of ~$0.206/node-hour is ~$150/node-month, so ~$900/month before reserved-node discounts. Re-price before quoting it: ElastiCache list prices change, and AWS now recommends the Valkey engine for new clusters, which is priced ~20% below the Redis OSS engine for node-based deployments
- Mean time to detect abuse (post-rate-limit alert): 8 min

### Common Pitfalls / Lessons Learned

1. **Rate limiting at the app layer instead of the edge** — Broken: early implementation ran rate limit checks inside the Java API server. A 100k req/sec DDoS still hit the app servers (and the Redis check itself), driving CPU to 100%. Fix: moved the rate-limit check into NGINX/OpenResty at the edge; bad traffic gets 429 before reaching app servers. App CPU during attacks dropped 95%.

2. **Shared bucket across all of a customer's API keys** — Broken: a large platform customer generates a key per merchant (~1,000 keys under one parent account). A single misbehaving merchant's integration consumed the shared bucket, blocking all other merchants for the parent account. Fix: per-key limits by default, with optional account-level shared quota for billing/visibility but not throttling.

3. **Clock skew between rate-limit nodes** — Broken: API servers in 3 datacenters each used their local clock when computing the bucket refill. Clock drift of 500 ms caused buckets to "refill in the past" on some nodes, granting extra tokens. Effective limit became ~1100/min instead of 1000. Fix: the Lua script reads `redis.call('TIME')` itself instead of taking a caller timestamp, so Redis is the single source of time truth for all buckets.

4. **No fail-open behavior on Redis outage** — Broken: when Redis became unreachable, the rate limiter threw exceptions and the API gateway returned 500 to every request. A 30-second Redis blip caused a 30-second total API outage. Fix: wrap rate-limit check with a 100 ms timeout + fallback that allows requests and logs `rate_limiter_bypassed`. Post-incident analysis covers any abuse during the bypass window.

### Interview Discussion Points

**Q1: Why use Lua scripting in Redis for rate limiting?**
Lua scripts execute atomically on the Redis single thread — no interleaving with other commands. This means a check-and-decrement is one indivisible operation, eliminating the race condition where two concurrent requests both see the last token available. Without Lua, you'd need MULTI/EXEC with WATCH + retry loops, adding round-trips and complexity.

**Q2: How does the token bucket handle bursts vs sustained traffic?**
The bucket holds up to `capacity` tokens (e.g., 1000). A client that's been idle has a full bucket and can burst 1000 requests instantly. Sustained traffic is throttled to `refill_rate` (e.g., 1000/60 = 16.67/sec). This matches real API usage patterns: idle SDKs occasionally burst, abusers send steady high-rate traffic.

**Q3: Why per-endpoint limits rather than one global limit per key?**
Different endpoints have different costs and abuse potential. POST /charges hits payment processors (real money, fraud risk); GET /charges hits a read replica (cheap). One global limit forces tradeoffs: low enough to protect /charges throttles legitimate read traffic; high enough for reads enables charge abuse. Per-endpoint lets you tune each.

**Q4: How do you handle a customer who legitimately needs more than the default limit?**
Expose higher tiers (Enterprise) with custom `capacity` and `refill_rate` stored in a per-key policy table loaded into Redis at the start of each request. The policy is also cached in-process for ~30 seconds to avoid lookup overhead. Self-service quota requests are processed via a Slack-integrated approval workflow.

**Q5: What's the difference between rate limiting and throttling?**
Rate limiting hard-rejects requests above the limit (429 response). Throttling queues or slows requests but eventually serves them. A payments API should use hard rate limiting because queueing payment requests can cause client timeouts and duplicate charges (the client retries while the queued request is still pending). For lower-stakes APIs (e.g., metrics ingestion), throttling can be appropriate.

**Q6: How would you detect abuse despite the rate limiter?**
Look for patterns the limiter doesn't catch: 429-rate spikes per key (someone is hammering against the limit), distribution of requests across endpoints (an actor probing the API), geographic anomalies (key suddenly used from a new country), and request payload similarity (replay attacks). Feed these into a fraud detection pipeline that can revoke keys or apply stricter limits.

**Q7: Why fail-open instead of fail-closed when Redis is down?**
For a payments API specifically, availability outweighs the risk of brief unmetered traffic. A 30-second Redis outage at fail-closed = 30 seconds of failed payments globally = millions in lost merchant revenue. Fail-open = potential overuse by a small number of clients, detectable and recoverable post-hoc. For systems where abuse is more harmful than unavailability (e.g., authentication endpoints), fail-closed is correct.
