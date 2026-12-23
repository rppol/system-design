# Load Balancing

## 1. Concept Overview

A load balancer is a component that distributes incoming network traffic across multiple backend servers. Its core purpose is to ensure no single server bears too much demand, increasing responsiveness and availability of applications.

**Why it matters:**
- A single server has finite CPU, memory, and network capacity
- Without distribution, one server becomes the bottleneck and eventually fails under load
- Load balancers enable horizontal scaling by making a pool of servers look like one endpoint
- They provide automatic failover — if a server dies, traffic routes around it

Load balancing operates at multiple layers of the network stack. Choosing the right layer and algorithm directly affects performance, cost, and the capabilities you can build on top.

**Key responsibilities of a load balancer:**
- Traffic distribution across healthy backend instances
- Health checking — continuously detecting and removing failed servers
- SSL termination — handling TLS encryption/decryption so backends don't have to
- Connection persistence — ensuring stateful sessions hit the same backend (sticky sessions)
- Request routing — routing based on URL path, headers, cookies, or content type

---

## 2. Intuition

> **One-line analogy**: A load balancer is like a restaurant host who directs arriving customers to tables — ensuring no single waiter is overwhelmed while others stand idle.

**Mental model**: Without load balancing, all traffic hits one server — it becomes the bottleneck and single point of failure. A load balancer sits in front of a pool of servers, distributing incoming requests so each server handles a fair share. Health checks ensure unhealthy servers are removed from the pool. Round-robin is the simplest strategy; consistent hashing is best for stateful workloads.

**Why it matters**: Load balancers are the entry point of every large-scale web system. They enable horizontal scaling (add more servers without changing clients), provide redundancy (one server dies, traffic reroutes), and enable zero-downtime deployments (remove one server, update it, re-add).

**Key insight**: L4 (transport layer) load balancers are fast but dumb — they see only IP/port. L7 (application layer) load balancers are smart but slower — they see HTTP headers, URL paths, and cookies, enabling sticky sessions, path-based routing, and SSL termination.

---

## 3. Core Principles

### 1. Health Awareness
The load balancer must know which backends are healthy. It runs periodic health checks (TCP ping, HTTP probe) and removes unhealthy instances from rotation immediately.

### 2. Algorithm-Driven Distribution
Traffic is distributed according to a configurable algorithm. The choice of algorithm determines whether load is distributed evenly, whether connection cost is considered, or whether client identity drives routing.

### 3. Transparency
From the client's perspective, the load balancer is the server. The existence of the backend pool is invisible. This abstraction enables backend changes (additions, removals, upgrades) without client impact.

### 4. Session Persistence
When applications have server-side state, the load balancer must route a client's subsequent requests to the same server. This is done via sticky sessions (cookie-based or IP-hash-based).

### 5. Failure Isolation
The load balancer is the first line of defense against backend failures. It detects failures through health checks and stops sending traffic to failed instances, improving overall availability.

---

## 4. Types / Architectures / Strategies

### Load Balancing Algorithms

#### Round Robin
Requests are distributed sequentially across servers in a loop: S1 → S2 → S3 → S1 → ...

- **Best for**: Servers with identical hardware and similar request costs
- **Problem**: Ignores server load. A slow, CPU-bound request on S1 means S1 is overloaded while S2 and S3 are idle
- **Variant**: Weighted Round Robin — assign more traffic to more powerful servers

#### Least Connections
Route each new request to the server with the fewest active connections.

- **Best for**: Workloads with variable request duration (e.g., video streaming, file uploads)
- **Problem**: Slight overhead to track connection counts; not ideal for very short-lived connections
- **Variant**: Weighted Least Connections — factor in server capacity along with connection count

#### Least Response Time
Route to the server with the fewest connections AND the lowest average response time.

- **Best for**: Latency-sensitive applications where backend performance varies
- **Problem**: More complex to implement; requires active response time measurement

#### IP Hash (Source IP Affinity)
Hash the client IP address to determine which server handles the request. The same client IP always maps to the same server (as long as the pool doesn't change).

- **Best for**: Session persistence without cookies; consistent routing for a given client
- **Problem**: Poor distribution if many clients share a NAT IP (e.g., corporate networks); adding/removing servers changes the entire hash mapping

#### Consistent Hashing
A more sophisticated version of IP hash. Servers are placed on a "hash ring." Adding or removing a server only remaps a small fraction of clients.

- **Best for**: Cache servers, where you want the same client to always hit the same cache node
- **Problem**: More complex to implement than simple IP hash

**Why a load balancer cares.** Plain IP hash is `server = hash(key) % N`, which is not a stable mapping — it is redefined every time `N` changes, so a single scale-out or a single failed backend moves roughly **100%** of clients to a different server. A hash ring moves about **1/N** instead: at a 200-node tier, 0.5% rather than ~100%, a 200x difference in how much is disturbed. For a stateless web tier that only costs some churn in sticky routing; for a cache tier it is the difference between a normal deploy and a full-tier cache stampede where every lookup misses at the same instant — the gap between the 41% and 94% flash-sale hit rates in this module's case study.

The ring mechanics themselves — virtual nodes, hotspot handling, rebalancing cost, and the rendezvous-hashing alternative — belong to [Consistent Hashing](../consistent_hashing/consistent_hashing.md) and are derived in full there. What matters here is only the routing consequence: choose ring-based hashing whenever the backend holds per-key state, and plain IP hash only when the pool is genuinely static.

#### Random
Route requests to a randomly selected backend.

- **Best for**: Simple, roughly even distribution without any state
- **Problem**: Can lead to uneven distribution in small pools by chance

The four stateful/stateless algorithms above trade off two things at once — how evenly they spread load, and how strongly they pin a client to one server. Plotting them on both axes together makes the split obvious in a way the per-algorithm bullet points above don't:

```mermaid
quadrantChart
    title Distribution Evenness vs Session Affinity
    x-axis Low Affinity --> High Affinity
    y-axis Low Evenness --> High Evenness
    quadrant-1 Ideal, rare in practice
    quadrant-2 Stateless workloads
    quadrant-3 Rarely used
    quadrant-4 Cache / session workloads
    Round Robin: [0.08, 0.85]
    Least Connections: [0.16, 0.66]
    Consistent Hashing: [0.8, 0.45]
    IP Hash: [0.75, 0.2]
```

*Round Robin and Least Connections cluster top-left — great evenness, no affinity — which is why they suit stateless web/API tiers. Consistent Hashing and IP Hash cluster bottom-right — strong affinity at the cost of perfectly even load — which is why they suit caches and sticky sessions instead.*

### Layer 4 vs Layer 7 Load Balancing

#### Layer 4 (Transport Layer)
Operates on IP and TCP/UDP. Routes based on source/destination IP and port. Does not inspect packet contents.

- **Pros**: Extremely fast, low latency, no decryption needed
- **Cons**: Cannot route based on application content (URL, headers, cookies)
- **Examples**: AWS NLB, HAProxy TCP mode

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C([Client]) --> LB(L4 Load Balancer)
    LB --> BE([Backend])
    LB -.->|"sees"| Sees("src_ip, dst_ip, port")
    LB -.->|"blind to"| Blind("headers, path, cookies")

    class C io
    class LB mathOp
    class BE frozen
    class Sees train
    class Blind lossN
```

*L4 only ever inspects IP/port — it forwards packets without ever parsing the HTTP layer, which is why it's fast but cannot make content-aware decisions.*

#### Layer 7 (Application Layer)
Operates on the full HTTP/HTTPS request. Can inspect headers, URL paths, cookies, and body content.

- **Pros**: Content-based routing (route /api/* differently from /static/*), SSL termination, cookie-based sticky sessions, HTTP rewrites
- **Cons**: Slightly higher latency due to full request parsing; must decrypt HTTPS
- **Examples**: AWS ALB, Nginx, HAProxy HTTP mode

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    C([Client]) --> LB(L7 Load Balancer)
    LB --> BE([Backend])
    LB -.->|"sees"| Sees("HTTP method, path,<br/>headers, cookies, body")
    LB -.->|"can do"| Can("path routing, header<br/>injection, auth offload")

    class C io
    class LB mathOp
    class BE frozen
    class Sees train
    class Can train
```

*L7 fully parses the request, so both visibility and routing power go up — at the cost of decrypting and inspecting every packet.*

### HTTP/3 and QUIC — Why the 4-Tuple Stops Working

Every L4 load balancer above routes on the TCP 4-tuple (source IP, source port, destination
IP, destination port), and that identity holds for the life of the connection. **QUIC breaks
both halves of that assumption**, so HTTP/3 changes L4 load balancing structurally rather than
incrementally.

- **QUIC runs over UDP**, so there is no connection state in the kernel for the balancer to
  track and no SYN to mark a connection's start. A UDP-mode listener is required — AWS NLB,
  GCP's L4 balancer, and HAProxy/Nginx all need QUIC/UDP explicitly enabled, and an ACL that
  permits only TCP/443 silently blocks HTTP/3 while HTTP/2 keeps working, which is a
  genuinely confusing incident to debug.
- **Connection migration** (RFC 9000) means the client's IP and port can change mid-connection
  — a phone moving from Wi-Fi to 5G keeps the same QUIC connection alive rather than
  reconnecting. This is the feature QUIC is largely *for*, and it invalidates 4-tuple hashing:
  after migration, the same connection hashes to a different backend, which has none of its
  state.

The fix is to route on the **connection ID** rather than the 4-tuple. QUIC lets the *server*
choose the connection IDs it wants clients to use, so a fleet encodes routing information —
effectively a backend identifier — into the connection ID it issues. The load balancer then
parses the connection ID from the QUIC header and forwards on that, and migration becomes a
non-event because the ID travels with the client. The IETF QUIC-LB Internet-Draft
(`draft-ietf-quic-load-balancers`, still a draft at revision 22 in October 2026) specifies this
encoding, and large CDNs already run their own versions of it.

Two further consequences worth naming: **0-RTT resumption** lets a returning client send
application data in its very first flight, so a backend can receive real requests before any
handshake round trip completed — replay protection becomes the application's problem for
non-idempotent requests. And because QUIC terminates TLS itself, a QUIC-aware L7 balancer
must terminate QUIC to see HTTP semantics at all; there is no plaintext-header shortcut of the
kind an L7 proxy has with cleartext HTTP/1.1.

### eBPF and XDP — L4 Load Balancing Below the Network Stack

The classic software L4 balancer receives a packet, the kernel walks it up the network stack,
a userspace process (or `iptables`/IPVS rules) decides a backend, and the packet goes back
down. Two costs dominate at scale: the per-packet trip through the stack, and rule matching
that is **O(n) in the number of services** for `iptables` chains. eBPF moves the decision far
earlier and makes the lookup **O(1)**:

- **XDP (eXpress Data Path)** runs an eBPF program in the NIC driver, *before* the kernel
  allocates an `sk_buff`. Meta's **Katran** is the canonical example: an XDP-based L4 balancer
  that rewrites and forwards packets at the driver hook, with backend selection by a hash-map
  lookup and consistent hashing (Maglev-style) so backend churn barely disturbs existing
  flows. Forwarding never enters userspace at all.
- **Cilium** replaces `kube-proxy` entirely, implementing Kubernetes Service load balancing in
  eBPF hash maps rather than iptables chains. On a cluster with thousands of Services this is
  the difference between a linear rule scan per packet and a single map lookup, and it removes
  the iptables rule-reload stall that shows up as latency spikes during large deployments.

The tradeoff is capability, not speed: XDP works at L4 on packets, so anything needing HTTP
semantics — path routing, header rewriting, cookie-based stickiness — still requires an L7
proxy behind it. The mature architecture is both tiers: eBPF/XDP for the high-volume L4 hop at
the edge, Envoy or Nginx for L7 behind it.

### Sticky Sessions (Session Persistence)

#### Cookie-Based Sticky Sessions
Load balancer inserts a cookie (e.g., `SERVERID=s1`) into the first response. Subsequent requests from that client include the cookie, and the load balancer routes to the server specified in the cookie.

- Survives IP changes (mobile clients switching from WiFi to cellular)
- Works with any load balancing algorithm underneath

#### IP-Hash Sticky Sessions
Client IP is hashed to determine the backend. Consistent for a given IP.

- Does not require cookie support
- Breaks if client changes IP; poor distribution behind NAT

---

## 5. Architecture Diagrams

### Basic Load Balancer Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Internet([Internet]) --> LB("Load Balancer<br/>HAProxy / Nginx / AWS ALB")
    LB --> S1(Web Server S1)
    LB --> S2(Web Server S2)
    LB --> S3(Web Server S3)

    class Internet io
    class LB mathOp
    class S1 frozen
    class S2 frozen
    class S3 frozen
```

*The load balancer sits between the internet and an interchangeable pool of web servers, fanning traffic out across S1–S3 so no single server is the bottleneck.*

### L7 Content-Based Routing

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    LB("L7 Load Balancer<br/>AWS ALB / Nginx")
    LB -->|"/api/*"| API("API Servers (Node.js)<br/>S1 S2 S3")
    LB -->|"/static/*"| STATIC("Static File Servers<br/>S4 S5")

    class LB mathOp
    class API frozen
    class STATIC frozen
```

*The L7 load balancer parses the URL path and routes `/api/*` to one server pool and `/static/*` to a completely different pool — impossible at L4, which never sees the path.*

### Global Load Balancing (Multi-Region)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    US([Users US]) --> M((Global<br/>Entry))
    EU([Users EU]) --> M
    APAC([Users APAC]) --> M

    M --> DNS
    DNS@{ icon: "logos:aws-route53", form: "square", label: "Route 53", pos: "b", h: 44 }
    M --> ANY(Anycast IP<br/>Cloudflare)

    DNS --> USLB(US-EAST-1<br/>Regional LB) --> USPOOL(App Pool<br/>US servers)
    ANY --> EULB(EU-WEST-1<br/>Regional LB) --> EUPOOL(App Pool<br/>EU servers)

    class US io
    class EU io
    class APAC io
    class M mathOp
    class ANY mathOp
    class USLB frozen
    class EULB frozen
    class USPOOL base
    class EUPOOL base
```

*Users worldwide funnel through a global entry layer — DNS latency-based routing or anycast — which fans out to the nearest region's load balancer and app pool.*

### Health Check Flow

```mermaid
stateDiagram-v2
    [*] --> Healthy

    state "1/3 failures" as Fail1
    state "2/3 failures" as Fail2
    state "1/2 healthy" as Recover1

    Healthy --> Healthy: 200 OK<br/>(every 10s)
    Healthy --> Fail1: timeout
    Fail1 --> Fail2: timeout
    Fail2 --> Unhealthy: timeout<br/>(3/3, removed)
    Unhealthy --> Recover1: 200 OK<br/>(server restarted)
    Recover1 --> Healthy: 200 OK<br/>(2/2, back in rotation)
```

*S1 passes every 10s check and stays HEALTHY throughout. S2 accumulates 3 consecutive timeouts before being pulled from rotation, then needs 2 consecutive successes to rejoin — this hysteresis is what prevents a single blip from flapping a server in and out.*

---

## 6. How It Works — Detailed Mechanics

### Request Lifecycle Through a Load Balancer

1. **DNS Resolution**: Client resolves `api.example.com` — DNS returns the load balancer's IP
2. **TCP Connection**: Client opens a TCP connection to the load balancer
3. **Algorithm Selection**: Load balancer applies its routing algorithm to select a backend server
4. **Request Forwarding**: L7 LB parses the full HTTP request, optionally modifies headers (adds `X-Forwarded-For`), and forwards to the selected backend
5. **Backend Response**: Backend processes the request and returns the response to the load balancer
6. **Response Forwarding**: Load balancer forwards the response to the client
7. **Connection Management**: Connection may be kept alive (persistent connections) or closed

The same seven steps as an actor sequence make the two-hop nature of the round trip explicit — the backend never talks to the client directly, and the load balancer mediates both directions:

```mermaid
sequenceDiagram
    participant C as Client
    participant D as DNS
    participant LB as Load Balancer
    participant BE as Backend

    C->>D: resolve api.example.com
    D-->>C: load balancer IP
    C->>LB: open TCP connection
    LB->>LB: select backend<br/>(routing algorithm)
    LB->>BE: forward request,<br/>X-Forwarded-For
    BE-->>LB: response
    LB-->>C: forward response
    Note over C,LB: connection kept alive<br/>or closed
```

*DNS resolution and algorithm selection both happen before the backend ever sees the request — the backend only ever talks to the load balancer, never directly to the client.*

### SSL Termination at the Load Balancer

The load balancer decrypts HTTPS traffic from clients, then communicates with backends over plain HTTP (on the internal network). Benefits:
- Backend servers don't need TLS certificates or the CPU overhead of encryption
- Centralized certificate management at the load balancer
- The load balancer can inspect decrypted request content for routing decisions

Note: If end-to-end encryption is required (e.g., PCI compliance), the load balancer can re-encrypt before forwarding to backends (SSL passthrough or re-encryption).

### Health Check Mechanics

The load balancer sends periodic health checks to each backend:
- **TCP health check**: Opens a TCP connection to the backend port. Success = server is up
- **HTTP health check**: Sends `GET /health` and expects an HTTP 2xx response
- **Custom health check**: Application-specific logic (check DB connection, verify cache is warm)

A backend is marked unhealthy after N consecutive failures (configurable). It is marked healthy again after M consecutive successes. This hysteresis prevents flapping.

**In plain terms.** "How long a dead server keeps receiving traffic is not a tuning mystery — it is exactly the check interval multiplied by the failure threshold."

Detection time is a product of two numbers you configure, and it trades directly against false positives. Every configuration argument about health checks is really an argument about which of the two factors to change.

| Symbol | What it is |
|--------|------------|
| interval | Seconds between consecutive health checks, `10s` in the case study |
| N (unhealthy threshold) | Consecutive failures required before removal from rotation, `3` |
| M (healthy threshold) | Consecutive successes required to rejoin, `2` |
| detection time | `interval x N` — worst-case seconds a failed backend keeps serving traffic |
| recovery time | `interval x M` — seconds a recovered backend waits before rejoining |

**Walk one example.** The case study's `interval = 10s`, `unhealthy_threshold = 3`, `healthy_threshold = 2`:

```
  detection time = 10 s x 3 = 30 s   <- bad traffic window before removal
  recovery time  = 10 s x 2 = 20 s   <- delay before a healed server returns

  Compare the pitfall configurations:
      interval 60 s, threshold 1  ->  60 x 1 = 60 s of bad traffic
      interval 10 s, threshold 2  ->  10 x 2 = 20 s  (the flapping config)
      interval  5 s, threshold 3  ->   5 x 3 = 15 s  (fast AND tolerant)

  Requests lost during detection, at 50,000 req/sec across 500 instances:
      per-instance rate = 50,000 / 500 = 100 req/sec
      100 x 30 s = 3,000 requests hit the dead backend before removal
```

Note the third row: dropping the interval to 5s while *raising* the threshold to 3 detects failure faster than the 2-threshold config yet survives a 4-second GC pause, because a pause shorter than `interval x (N - 1)` can never accumulate N consecutive failures. Shortening the interval is almost always the better lever than lowering the threshold.

### Passive Health Checking (Outlier Ejection)

Everything above is **active** health checking: the load balancer sends its own synthetic probe on a fixed interval. That probe is a different request from the ones real users send, which is exactly the failure mode Core Principle 5 (Failure Isolation) runs into — a backend can answer `GET /health` in 2ms while returning 503s or 10-second latencies to actual traffic. Detection time also has a floor of `interval x N`, so between probes the LB has no opinion at all.

**Passive health checking** closes both gaps by judging a backend on the real responses it is already producing, and ejecting it the moment they go bad. Envoy calls this *outlier detection* and offers these independent triggers:

| Trigger | Ejects a host when… | Use it for |
|---------|---------------------|-----------|
| `consecutive_5xx` | N real responses in a row are 5xx | a backend that has hard-failed |
| `consecutive_gateway_failure` | N in a row are 502/503/504 specifically | a dead or refusing upstream |
| Success rate | its success rate falls statistically below the *cluster mean* | one bad host in an otherwise healthy pool |
| Failure percentage | its failure rate crosses a flat configured threshold | small pools, where a "mean" is meaningless |

Two guardrails make ejection safe. `base_ejection_time` bounds how long a host stays out and grows multiplicatively on repeat offences, so a flapping host is penalised harder each time instead of rejoining instantly. `max_ejection_percent` caps how much of the pool may be ejected at once — the single most important setting, because a dependency outage makes *every* backend return 5xx, and without the cap the LB would eject the entire fleet and turn a degraded service into a total one.

AWS ships the same idea on ALB as a routing algorithm rather than an ejection rule: set the target group's `load_balancing.algorithm.type` to `weighted_random` and turn on `load_balancing.algorithm.anomaly_mitigation`, and the ALB shifts traffic share away from targets whose observed error rate is anomalous relative to their peers — a soft version of ejection that never removes a target outright.

Run both layers. Active checks catch a process that is gone; passive checks catch a process that is present, answering probes, and useless.

One Envoy-specific caveat that decides whether any of this fires: each detector is gated by an `enforcing_*` percentage, and three of them — `enforcing_consecutive_gateway_failure`, `enforcing_failure_percentage` and `enforcing_failure_percentage_local_origin` — default to **0**, so the detector runs and ejects nothing. Envoy's `max_ejection_percent` also defaults to **10**, not the 50 that appears in Istio examples. See [`technologies/envoy_proxy`](../../technologies/envoy_proxy/envoy_proxy.md) for the full defaults table and the interaction with priority failover and panic mode.

---

## 7. Real-World Examples

### Google
- Google Front End (GFE) handles all external traffic before it reaches any Google service
- GFE is a globally distributed L7 load balancer / reverse proxy running on thousands of machines
- Uses Maglev (Google's software-based load balancer) for consistent hashing across backend pools
- Routers spread packets across the Maglev machines via ECMP (Equal Cost Multi-Path); each Maglev machine then hashes each packet to a backend using "Maglev hashing," a lookup-table consistent-hashing scheme
- A single Maglev machine saturates a 10 Gbps link with small packets — the NSDI 2016 paper sizes that as 9.06 Mpps at a 100-byte average packet size (813 Kpps at 1500 bytes)

### AWS (Amazon Elastic Load Balancing)
- ALB (Application Load Balancer): L7, content-based routing, WebSocket support, targets ECS/Lambda
- NLB (Network Load Balancer): L4, ultra-low latency, millions of RPS, static IP support
- CLB (Classic, legacy): Simple L4/L7, superseded by ALB/NLB — still supported in VPC, but AWS steers all new deployments to ALB or NLB
- AWS uses its own Hyperplane network service as the backend for NLB, capable of handling millions of flows

### Netflix
- Netflix uses Eureka (service discovery) with client-side load balancing in its microservices; the internal RPC path is gRPC, whose load-balancing and discovery interceptors replaced the older Ribbon library (Ribbon is in maintenance mode and takes no new features)
- Client-side load balancing means each service knows about all instances of its dependencies and makes routing decisions locally — no central load balancer hop
- Zuul is Netflix's API gateway that acts as an L7 load balancer for external traffic into the microservices cluster

### Cloudflare
- Cloudflare's global anycast network means the load balancer is geographically distributed
- Every PoP (Point of Presence) announces the same anycast IPs, so BGP carries each client to a nearby PoP rather than to a single server
- Within each data center, Unimog, an XDP-based L4 balancer, spreads connections across servers and shifts weight away from servers whose measured load is high
- Cloudflare Load Balancer supports active health checks, failover, and geo-steering

---

## 8. Tradeoffs

| Factor | L4 Load Balancing | L7 Load Balancing |
|--------|-------------------|-------------------|
| Performance | Higher (no content parsing) | Slightly lower |
| Routing granularity | IP/port only | URL, headers, cookies |
| SSL termination | Optional (pass-through) | Natural fit |
| Cost | Lower | Slightly higher |
| Observability | Limited (IP/port metrics) | Rich (request-level metrics) |

### What You Gain
- Higher availability — no single point of failure in the server tier
- Horizontal scalability — add backend servers without changing the client-facing endpoint
- Operational flexibility — replace, upgrade, or scale backends without downtime (rolling deploys)
- Security — backends are not directly exposed to the internet

### What You Lose
- Added network hop — small latency cost (typically 1-2ms for L4, 2-5ms for L7)
- The load balancer itself can become a SPOF if not made redundant
- Complexity — SSL certificates, health check configuration, algorithm tuning
- Cost — managed load balancers (AWS ALB) have hourly charges plus data processing charges

---

## 9. When to Use / When NOT to Use

### When to Use

- **Serving more traffic than one server can handle** — the primary use case
- **High availability is required** — zero-tolerance for a single server failure taking down the service
- **Rolling deployments** — replace backend instances one at a time while keeping the service up
- **Geographic load distribution** — route users to the nearest regional server pool
- **A/B testing or canary deployments** — route a percentage of traffic to a new version
- **SSL offloading** — centralize TLS management at the load balancer

---

### When NOT to Use

- **Single-server deployments during early development** — adds unnecessary complexity
- **Internal microservice-to-microservice calls at low volume** — direct service discovery may be simpler
- **When client-side load balancing suffices** — e.g., gRPC clients with built-in load balancing

---

## 10. Common Pitfalls

### 1. The Load Balancer as a SPOF
A single load balancer handling all traffic is itself a single point of failure. Always run load balancers in an active-active or active-passive HA pair. Managed solutions (AWS ALB) handle this automatically.

### 2. Sticky Sessions Defeating the Purpose of Scaling
If sticky sessions route all users of a popular account to one server, that server is overloaded while others are idle. The real fix is to make the application stateless.

### 3. Health Checks That Don't Reflect True Health
A health check endpoint that returns 200 even when the instance cannot serve provides false confidence. The opposite error is as common: a deep check that fails whenever a shared dependency fails. If every instance uses the same database and the database goes down, every instance fails its check at the same time and the LB has no healthy backend left. AWS ALB then fails open and routes to all targets anyway, so the check removed nothing. Make the LB health check test what is local to the instance (process responsive, worker pool not exhausted, its own connection pool open), and handle a shared-dependency outage with circuit breakers and degraded responses.

### 4. Slow Health Check Intervals
If the health check runs every 60 seconds, a failed server serves bad traffic for up to 60 seconds. Use short intervals (5-10s) with a failure threshold of 2-3 for fast failover.

### 5. Not Accounting for Draining
When deregistering a server (e.g., for deployment), abruptly stopping it kills in-flight requests. Configure connection draining — give in-flight requests time to complete before removing the instance.

### 6. Backend Servers Seeing the Load Balancer's IP
Without `X-Forwarded-For` headers, backend servers see the load balancer's internal IP as the client IP. This breaks rate limiting, geo-blocking, and logging. Always configure the LB to pass the real client IP.

### 7. Ignoring the Long-Tail
Round Robin routes evenly by request count but not by cost. One request that takes 30 seconds blocks a connection slot. Least Connections handles this better for workloads with variable request duration.

---

## 11. Technologies & Tools

### Software Load Balancers
| Tool | Layer | Key Feature |
|------|-------|-------------|
| Nginx | L7 | Most popular; doubles as web server and reverse proxy |
| HAProxy | L4 + L7 | Extremely fast; excellent for TCP and HTTP; battle-tested |
| Envoy | L7 | Modern; used in service meshes (Istio); gRPC support |
| Traefik | L7 | Dynamic configuration; native Docker/Kubernetes integration |
| Caddy | L7 | Automatic HTTPS; simple config |

### Kernel-Bypass / eBPF Load Balancers
| Tool | Layer | Key Feature |
|------|-------|-------------|
| Katran (Meta) | L4 | XDP program in the NIC driver path; consistent hashing for backend selection; forwarding never reaches userspace |
| Cilium | L4 | eBPF replacement for `kube-proxy`; O(1) hash-map service lookup instead of O(n) iptables chains; no per-pod sidecar |
| IPVS | L4 | In-kernel L4 balancing; the pre-eBPF answer. kube-proxy `ipvs` mode is deprecated since Kubernetes v1.35, goes off by default in v1.40 and is to be removed in v1.43; `iptables` stays the default mode and `nftables` (GA since v1.33) is the replacement |

### Cloud Managed Load Balancers
| Service | Layer | Key Feature |
|---------|-------|-------------|
| AWS ALB | L7 | Content-based routing, WAF integration, Lambda targets |
| AWS NLB | L4 | Ultra-low latency, static IPs, millions of RPS |
| GCP Cloud Load Balancing | L4 + L7 | Global, anycast-based, single IP worldwide |
| Azure Load Balancer | L4 | Regional, fast |
| Azure Application Gateway | L7 | WAF, URL-based routing |
| Cloudflare LB | L7 | Global with health checks and geo-steering |

### Service Mesh Load Balancing
| Tool | Description |
|------|-------------|
| Istio + Envoy | Service mesh with per-service load balancing, circuit breaking, retries |
| Linkerd | Lightweight service mesh with automatic L7 load balancing |
| Consul Connect | HashiCorp's service mesh with built-in health-aware load balancing |

---

## 12. Interview Questions with Answers

**Q: What is the difference between L4 and L7 load balancing?**
**Short:** L4 routes on IP/port at the transport layer; L7 routes on URL, headers, and cookies at the application layer.

L4 operates at the TCP/IP layer — it routes based on IP address and port without inspecting request content. L7 operates at the HTTP layer — it can route based on URL path, headers, cookies, and body. L7 is more flexible; L4 is faster.

**Q: What algorithms do load balancers use to distribute traffic?**
**Short:** Round robin, least connections, IP hash, weighted variants, and consistent hashing, chosen by workload shape.

Round Robin (sequential), Weighted Round Robin, Least Connections, Weighted Least Connections, IP Hash (source affinity), Least Response Time, Random, and Consistent Hashing. The choice depends on whether servers are homogeneous, whether sessions matter, and whether request duration varies.

**Q: What is a sticky session and when would you use it?**
**Short:** A sticky session pins a client to one backend server, needed only when session state lives in server memory.

A sticky session (session persistence) routes all requests from a given client to the same backend server. It's needed when the application stores session state server-side (e.g., in memory). The better long-term solution is to make the application stateless, but sticky sessions work as a bridge.

**Q: How does a load balancer detect that a backend is unhealthy?**
**Short:** Periodic TCP or HTTP probes mark a backend unhealthy after N consecutive failures and remove it from rotation.

Through health checks — periodic probes (TCP or HTTP) sent to each backend. If a backend fails N consecutive checks, it's marked unhealthy and removed from the rotation. After M consecutive successes, it's marked healthy and traffic resumes.

**Q: What is SSL termination and why is it done at the load balancer?**
**Short:** SSL termination decrypts HTTPS at the load balancer to offload crypto work and centralize certificates.

SSL termination means the load balancer decrypts HTTPS traffic and forwards plain HTTP to backends. This offloads CPU-intensive cryptographic operations from backend servers, centralizes certificate management, and allows the LB to inspect decrypted content for routing.

**Q: How do you prevent the load balancer itself from being a single point of failure?**
**Short:** Run multiple load balancer instances active-active or active-passive behind a shared virtual IP or managed service.

Run multiple load balancer instances in active-active (all handle traffic) or active-passive (one standby, promoted on failure) configuration. Use a virtual IP (VIP) with VRRP/HSRP, or use a cloud-managed load balancer (AWS ALB is inherently highly available across AZs).

**Q: What is connection draining?**
**Short:** Connection draining lets in-flight requests finish on a server being removed before it's taken out of rotation.

Connection draining (deregistration delay) is a grace period during which the load balancer stops sending new requests to a server being removed, but waits for in-flight requests to complete before fully removing it. This enables zero-downtime deployments.

**Q: Explain the difference between client-side and server-side load balancing.**
**Short:** Server-side routes through a central load balancer; client-side lets each client pick a backend directly.

Server-side: a central load balancer intercepts all traffic and routes it. Client-side: the client (or a sidecar) knows all server instances and makes routing decisions locally. Client-side (used by gRPC's built-in load balancing policies, and by Envoy sidecars in a service mesh) eliminates the central LB hop but requires clients to maintain server lists.

**Q: How would you design a load balancer for WebSocket connections?**
**Short:** WebSocket load balancing needs upgrade support, no idle-connection timeouts, and sticky routing to the established backend.

WebSockets are long-lived connections — once established, traffic flows bidirectionally on the same connection. The load balancer must support WebSocket upgrade (L7 feature) and not close idle connections. Sticky sessions are needed to ensure WebSocket traffic stays on the established backend connection.

**Q: What is the role of a load balancer in a blue-green deployment?**
**Short:** The load balancer is the control plane that instantly switches all traffic between blue and green deployments.

In a blue-green deployment, the new version (green) is deployed alongside the old (blue). The load balancer is switched to route traffic to green. If green has issues, the LB is switched back to blue instantly. The load balancer is the routing control plane for zero-downtime deployments.

**Q: What is consistent hashing and why is it better than simple IP hash for caching?**
**Short:** Consistent hashing remaps only about K/N keys on a topology change, while simple IP hashing remaps most of them.

Consistent hashing places servers on a virtual ring. Each key maps to the nearest server on the ring. When a server is added or removed, only K/N keys need remapping (K = keys, N = servers), compared to simple hash where most keys remap. This minimizes cache misses when the pool changes.

**Q: How can an overly aggressive health check turn a brief GC pause into a cascading failure?**
**Short:** An aggressive health check can eject a server mid-GC-pause, shifting load onto peers and triggering the same pauses there.

A health check tuned tighter than the application's normal pause behavior can eject a healthy-but-momentarily-slow server, shifting its load onto the rest of the pool and triggering the same pauses there. The case study's second pitfall shows the chain: a 12-second G1 mixed-GC pause spanned two consecutive 10s health checks (`unhealthy_threshold = 2`, so a pause only has to outlast one interval to trip it), the ALB pulled the instance, traffic spiked on the remaining servers, their JVMs hit GC pauses too, and the failure cascaded. The fix was two-sided — raise `unhealthy_threshold` to 3, which widens the survivable pause to `interval x (N - 1)` = 20 seconds and the full detection window to 30 and have the `/health` endpoint return a tolerant "warming up" 200 for 5 seconds after a GC ends, so the JVM can stabilize before the LB decides. Tune health-check thresholds against your application's real worst-case pause profile, not against an idealized always-responsive server.

**Q: Why must a load balancer inject an `X-Forwarded-For` header, and what breaks without it?**
**Short:** Without X-Forwarded-For, backends see only the load balancer's IP, breaking per-client rate limiting and geo-routing.

Without it, every backend sees the load balancer's internal IP as the client IP, because the LB opens its own connection to the backend on the client's behalf. Common Pitfall 6 lists the concrete casualties: per-client rate limiting collapses (all traffic appears to come from one IP), geo-blocking and geo-routing make decisions on the LB's location, and access logs become useless for debugging or abuse investigation. An L7 load balancer fixes this by appending the real client IP to the `X-Forwarded-For` (or `X-Real-IP`) header before forwarding — this is exactly the header-modification step in the module's request-lifecycle sequence. Configure the header at the LB and have backends trust it only from the LB's known IP range, since a client can spoof the same header if it reaches a backend directly.

**Q: A flash sale drives 80% of traffic to one product page — why do sticky sessions make this worse, and what's the fix?**
**Short:** Sticky sessions concentrate a surge onto whichever few servers received the first requests, defeating horizontal scaling.

Sticky sessions pin each user to one server, so a surge of users arriving for the same hot content gets concentrated onto the few servers that received them first instead of spread across the fleet. The case study's first pitfall quantifies this: a TikTok-driven flash sale with cookie stickiness pinned the surge onto 6 servers (12% of the fleet) at 100% CPU while the other 88% sat idle — the sticky-session-defeats-scaling failure that Common Pitfall 2 warns about. The fix replaced cookie stickiness on `/product/*` with consistent hashing on `product_id` via a dedicated Envoy tier using `ring_hash` (an NLB could not do this, because it hashes only the L4 flow tuple and never sees the URL), spreading the hot SKU across 12 hash-selected servers while keeping their caches warm — hit rate rose from 41% to 94%. Reserve stickiness for genuinely stateful sessions, and never apply it to read-heavy content paths where cache-warmth hashing on the content key does the job without pinning users.

**Q: When hundreds of new instances boot during an auto-scale event, how do you stop the load balancer from overwhelming them with cold traffic?**
**Short:** Pre-warm new instances and ramp their traffic share gradually instead of a full load right after the first health check.

Ramp traffic into new instances gradually instead of sending them a full share the instant they pass their first health check. The case study, which scaled from 50 to 487 instances in 14 minutes on Black Friday, uses three layers: hit a `/warmup` endpoint to pre-warm the JVM (JIT compilation, class loading) before registering with the LB, enable the target group's `slow_start = 60s` so the LB linearly ramps each new instance's traffic share over a minute, and pre-initialize connection pools with min-idle connections so the first real requests don't pay lazy-connect latency. Without these, a cold instance receives its full 1/N of peak traffic while still JIT-compiling, its latency spikes, health checks fail, and it gets ejected — wasting the scale-out. Treat instance readiness as "warmed up and ramped," not merely "process started and port open."

**Q: Why does the case study use three different load-balancing algorithms behind one ALB instead of a single algorithm for everything?**
**Short:** Different traffic classes need different algorithms — round robin for assets, least-connections for APIs, hashing for WebSockets.

Because the three traffic classes have opposite needs, and no single algorithm serves all of them well. Static assets are uniform-cost, so round robin's perfect evenness is optimal; API requests vary 16x in duration (50ms product page to 800ms checkout), so least-connections is needed to stop long requests from piling onto one server — the switch cut server-utilization variance from 35% to 8%; and WebSockets are long-lived (average 30 minutes), so consistent hashing on `user_id` is required to keep a user on the same server across the connection's life. ALB itself offers only round robin, least outstanding requests and weighted random, so that hashing runs in an Envoy tier behind the ALB. This is the module's evenness-versus-affinity quadrant made operational: round robin and least-connections maximize evenness for stateless tiers, while consistent hashing trades some evenness for the affinity that stateful and cache-warm workloads demand. Match the algorithm to each target group's workload shape — request-cost variance and connection lifetime — rather than standardizing on one default.

**Q: What is passive health checking (outlier ejection), and why isn't an active `/health` probe enough on its own?**
**Short:** Passive health checking ejects backends based on real response failures, catching bad responses an active probe alone would miss.

Passive health checking ejects a backend based on the real responses it is already returning, rather than on a separate synthetic probe. An active check only proves the backend can answer `GET /health` — a server can pass that in 2ms while returning 503s or 10-second latencies to actual user requests, and between probes the load balancer has no signal at all, so detection has a hard floor of `interval x unhealthy_threshold`. Envoy's outlier detection supplies the missing signal with four triggers: consecutive 5xx, consecutive gateway failure (502/503/504), success rate measured against the cluster mean, and a flat failure-percentage threshold for pools too small for a meaningful mean; AWS exposes a softer form on ALB by combining the `weighted_random` routing algorithm with `anomaly_mitigation`, which shifts traffic share away from anomalous targets instead of removing them. The setting that matters most is `max_ejection_percent`, because a shared-dependency outage makes every backend return 5xx at once and an uncapped ejector would remove the entire fleet. Run both layers — active checks catch a process that is gone, passive checks catch a process that is present and useless.

**Q: HTTP/3 breaks 4-tuple L4 load balancing — what replaces it?**
**Short:** Route HTTP/3 on the QUIC connection ID rather than the 4-tuple, because connection migration changes the client's IP and port mid-connection.

Route on the **QUIC connection ID**, not the 4-tuple. Two properties of QUIC break the classic scheme at once. It runs over UDP, so there is no kernel connection state and no SYN marking the start of a flow — the balancer needs an explicit UDP listener, and a firewall rule permitting only TCP/443 blocks HTTP/3 while HTTP/2 keeps working, which is a nasty way to discover the difference. More fundamentally, QUIC supports **connection migration**: a phone moving from Wi-Fi to cellular keeps the same connection while its source IP and port change, so any hash of the 4-tuple sends the migrated packets to a backend holding none of that connection's state. QUIC solves this by letting the server choose the connection IDs clients present, so the fleet encodes backend routing information into the connection ID it issues, and the balancer parses and forwards on that — the identity now travels with the client, and migration becomes a non-event. The IETF QUIC-LB Internet-Draft specifies this encoding (it is still a draft, not an RFC), and large CDNs already run their own versions of it. Two follow-ups worth pre-empting: 0-RTT resumption means a backend can receive application data before any round trip completed, so replay protection for non-idempotent requests is the application's job; and because QUIC carries TLS internally, an L7 proxy must terminate QUIC to see HTTP at all.

**Q: Why would you run an eBPF/XDP load balancer instead of iptables or IPVS?**
**Short:** eBPF does backend selection with an O(1) hash-map lookup in the NIC driver path, while iptables walks O(n) rules through the full network stack.

Because the packet never has to climb the network stack and the backend lookup stops being linear. With `iptables`, every Service adds rules to a chain that is walked **per packet** — the match cost is O(n) in the number of Services, so a cluster with thousands of them pays a measurable per-packet tax and suffers latency spikes whenever a large deployment triggers a rule reload. An XDP program runs in the NIC driver hook, *before* the kernel even allocates an `sk_buff`, and selects a backend with a single **O(1)** eBPF hash-map lookup; Meta's **Katran** does exactly this, pairing it with Maglev-style consistent hashing so adding or removing a backend barely disturbs existing flows, and forwarding never enters userspace. **Cilium** applies the same idea to Kubernetes by replacing `kube-proxy` outright. The honest limitation is that this is L4: XDP sees packets, not requests, so path routing, header rewriting, and cookie stickiness still need an L7 proxy. The production shape is both tiers — eBPF/XDP absorbing the high-volume L4 hop at the edge, Envoy or Nginx doing L7 behind it.

---

## 13. Best Practices

1. **Always run load balancers in HA pairs.** A single load balancer is a SPOF. Use active-active or deploy behind a managed service.
2. **Use meaningful health check endpoints.** `/health` should prove the instance can serve (process responsive, worker pool not exhausted, its own pools open), not just return 200. Do not fail it on a dependency that every instance shares, or all instances fail together.
3. **Set aggressive health check intervals.** 5-10 second intervals with a threshold of 2-3 failures for fast failover (30-second detection max).
4. **Always configure connection draining.** 30-60 second draining period prevents request drops during deployments.
5. **Pass real client IPs.** Configure `X-Forwarded-For` / `X-Real-IP` headers so backends can log, rate-limit, and geo-filter correctly.
6. **Prefer Least Connections for variable workloads.** If request duration varies significantly, Round Robin creates hot spots.
7. **Terminate SSL at the load balancer.** Simplifies certificate management and reduces backend CPU load.
8. **Monitor backend response time distribution.** P99 latency per backend reveals slow instances that should be scaled or debugged.
9. **Avoid sticky sessions where possible.** Make the application stateless; use sticky sessions only as a last resort.
10. **Log everything at the load balancer.** Access logs with upstream response time, backend IP, and client IP are invaluable for debugging.

---

### Metrics and Monitoring

### Load Balancer Metrics
| Metric | Description | Alert Threshold |
|--------|-------------|-----------------|
| Request Rate | RPS through the LB | Sudden drop > 20% |
| Active Connections | Open connections | > 80% of max |
| Healthy Host Count | Backends in rotation | Any drop |
| 4xx Rate | Client error rate | > 5% |
| 5xx Rate | Backend error rate | > 0.5% |
| Target Response Time | P50/P95/P99 backend latency | P99 > SLA target |
| Processed Bytes | Throughput in/out | > 80% of bandwidth |

### Per-Backend Metrics
| Metric | Description |
|--------|-------------|
| Request Count | Per-backend RPS (check for uneven distribution) |
| Error Rate | Per-backend 5xx rate |
| Response Time | Per-backend P99 latency |
| Connection Count | Active connections per backend |
| Health Check Status | Pass/fail per backend |

### Monitoring Tools
- **AWS ALB Access Logs** -> S3 -> Athena for query analysis
- **Nginx access logs** -> Filebeat -> Elasticsearch -> Kibana
- **HAProxy stats socket** -> Prometheus exporter -> Grafana
- **Datadog Load Balancer dashboards** — pre-built for AWS ALB/NLB

---

### Cross-Perspective: LLD Connections

**LLD View — Design Patterns That Implement Load Balancing**

- **Strategy** — Load balancing algorithms (round-robin, weighted round-robin, least-connections, random, consistent-hash) are the textbook Strategy pattern: interchangeable algorithms behind a `LoadBalancingStrategy` interface, selected per-deployment.
- **Proxy** — The load balancer itself is a Proxy: clients connect to the LB address; the LB forwards requests to backends transparently. Layer 4 (TCP) and Layer 7 (HTTP) LBs are both Proxy variants.
- **Observer** — Health check results are broadcast to observer subscribers. When a backend fails its health check, the LB removes it from the pool and notifies alert systems — reactive, not polling.
- **Iterator** — Round-robin selection is a circular Iterator over the server pool: it cycles through servers, advancing the pointer on each request and wrapping around at the end.

---

**Cross-references:** [backend/fault_tolerance_patterns](../../backend/fault_tolerance_patterns/fault_tolerance_patterns.md) (retries, circuit breakers, and timeouts behind the LB), [devops/cloud_networking_and_cdn](../../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md) (ALB/NLB, Route 53 weighted/latency routing, global server load balancing), [devops/kubernetes_networking](../../devops/kubernetes_networking/kubernetes_networking.md) (Service/Ingress/IPVS load balancing in Kubernetes), [spring/spring_cloud_patterns](../../spring/spring_cloud_patterns/spring_cloud_patterns.md) (client-side load balancing with Spring Cloud LoadBalancer). Related HLD pages: [Failure Detection and Membership](../failure_detection_and_membership/failure_detection_and_membership.md) (health checks as one kind of failure detector), [Design Video Conferencing](../case_studies/design_video_conferencing.md) (steering a call to its nearest region).

---

## 14. Case Study: Load Balancing a High-Traffic E-Commerce Platform

### Problem Statement

An e-commerce platform preparing for Black Friday:

- **App servers:** 500 instances across 3 AZs (us-east-1a/b/c)
- **Peak traffic:** 50,000 req/sec, 8M concurrent users
- **Traffic mix:** 60% static (product images), 30% API, 10% WebSocket (live inventory)
- **Latency SLA:** p99 < 200ms for API, p99 < 50ms for static
- **Availability target:** 99.99% (52 min downtime/year budget)
- **Deployment cadence:** 8 deploys/day, zero downtime required
- **Hot products:** 1 SKU may receive 80% of read traffic during a flash sale

```
per_instance_load = peak x share / tier_fleet
```

**Read it like this.** "Fleet size per tier is not the traffic share — it is traffic share divided by what one instance of *that* tier can absorb, which is why the 60% tier gets fewer boxes than the 30% tier."

The instinct is to split 500 instances 60/30/10 to match the traffic mix. The actual split (150/200/150) is the opposite for static versus API, and the per-instance arithmetic below is what justifies it.

| Symbol | What it is |
|--------|------------|
| peak req/sec | Total offered load, `50,000` req/sec |
| traffic share | Fraction of requests hitting a tier: `60%` static, `30%` API, `10%` WebSocket |
| tier fleet | Instances assigned to that tier: `150` static, `200` API, `150` WebSocket |
| per-instance load | `peak x share / tier fleet` — what one box in that tier must sustain |
| availability target | `99.99%`, i.e. `0.01%` of the year may be downtime |

**Walk one example.** Per-tier load, then the yearly error budget:

```
  static : 50,000 x 0.60 = 30,000 req/s  /  150 =  200 req/s per instance
  API    : 50,000 x 0.30 = 15,000 req/s  /  200 =   75 req/s per instance
  WS     : 50,000 x 0.10 =  5,000 req/s  /  150 =   33 conn/s per instance

  fleet average = 50,000 / 500 = 100 req/s per instance

  Static carries 200/75 = 2.7x the API tier's per-instance rate, on 25% fewer
  boxes -- because a cached image is orders of magnitude cheaper than a
  checkout that can run 800ms.

  Availability budget:
      unavailable fraction = 1 - 0.9999 = 0.0001
      minutes per year     = 365 x 24 x 60 = 525,600
      budget = 0.0001 x 525,600 = 52.6 minutes/year   (the stated "52 min")

  What one slow failover costs: 60 s of bad traffic (the 60 s health-check
  pitfall) = 60 / (52.6 x 60) = 1.9% of the annual budget, per occurrence.
```

The last line closes the loop with the health-check math above: detection time is not an isolated tuning knob, it is a direct withdrawal from the availability budget stated in this same problem statement.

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

    R53 -->|"latency-based"| ALB("AWS ALB L7 :443<br/>TLS terminate<br/>path/host routing")
    R53@{ icon: "logos:aws-route53", form: "square", label: "Route 53", pos: "b", h: 44 }

    ALB -->|"/api/*<br/>Least-Conn"| APITG(API target group<br/>200 instances)
    ALB -->|"static<br/>Round Robin"| STATICTG(Static group<br/>150 instances)
    ALB -->|"/ws/*"| WSTG(Envoy ring hash<br/>150 WS instances)

    APITG --> HOTNLB(Hot-key Envoy tier<br/>ring hash on product_id)

    WSTG -->|"sticky by<br/>user_id hash"| BLUE("Blue Group - current<br/>A B C")
    WSTG -->|"sticky by<br/>user_id hash"| GREEN("Green Group - new ver<br/>A' B' C'")

    class ALB mathOp
    class APITG frozen
    class STATICTG frozen
    class WSTG frozen
    class HOTNLB mathOp
    class BLUE io
    class GREEN train
```

*One ALB fans traffic into three algorithm-matched groups by path. ALB has no hash-based algorithm, so both hashing hops run in Envoy with `ring_hash`: the hot-SKU tier hashes on `product_id`, and the WebSocket tier hashes on `user_id` and splits into blue (current) and green (new version) groups for zero-downtime deploys.*

### Key Design Decisions

1. **L7 (ALB) over L4 (NLB) at the edge.** Need content-based routing for `/api/*` vs `/static/*` and WebSocket upgrade detection. *Alternative rejected:* L4 NLB — cannot inspect HTTP path, would require separate IPs per route.

2. **Least-Connections for `/api/*`.** API duration varies 50ms (product page) to 800ms (checkout). Round-robin would overload servers handling long checkouts. *Alternative rejected:* round-robin — observed 3x latency variance across hot/cold servers during load tests.

**Put simply.** "Round Robin equalizes the number of requests each server has received; Least Connections equalizes the amount of work each server is currently holding — and those are only the same thing when every request costs the same."

The choice between them is decided by one ratio: how far apart the cheapest and most expensive request are. Below that ratio the two algorithms are indistinguishable; above it, Round Robin systematically overloads whichever server drew the long requests.

| Symbol | What it is |
|--------|------------|
| duration spread | `slowest / fastest` request time — `800ms / 50ms` on this API tier |
| Round Robin | Assigns request `i` to server `i mod N`; counts requests, ignores cost |
| Least Connections | Assigns to the server with the fewest in-flight requests; tracks cost implicitly |
| occupancy | Concurrent requests a server holds = `arrival rate x average duration` |
| utilization variance | Spread in per-server busyness — `35%` before the switch, `8%` after |

**Walk one example.** Eight requests, alternating expensive and cheap, one every 20 ms, across two servers:

```
  duration spread = 800 ms / 50 ms = 16x

  Round Robin (strict alternation, S1 gets every odd request):
      S1 <- 800, 800, 800, 800 ms  = 3,200 ms of work
      S2 <-  50,  50,  50,  50 ms  =   200 ms of work
      imbalance = 3,200 / 200 = 16x   <- exactly the duration spread

  Least Connections (routes to the server with fewer open requests, S1 on a tie):
      S1 <- 800, 800, 50 ms                = 1,650 ms
      S2 <-  50, 50, 800, 800, 50 ms       = 1,750 ms
      imbalance = 1,750 / 1,650 = 1.06x

  Occupancy check on the API tier (75 req/s per instance, from above):
      cheap-only  : 75 x 0.05 s = 3.75 concurrent requests
      checkout-only: 75 x 0.80 s = 60 concurrent requests
```

That 16x is not a coincidence — under strict alternation Round Robin's worst-case imbalance *is* the duration spread, which is why the metric that moved after the switch was utilization variance (35% to 8%), not throughput. Note also the occupancy line: the same arrival rate needs 16x more concurrent slots when it is checkouts rather than product pages, which is the number that should drive connection-pool and thread-pool sizing behind the load balancer.

<!-- clip long-requests-pile-up -->

3. **Consistent hashing for WebSocket (by `user_id`).** Long-lived (avg 30 min) connections must survive deploys; consistent hashing keeps the same user on the same server until that server leaves the pool. ALB offers only round robin, least outstanding requests and weighted random, so `/ws/*` forwards to an Envoy tier that runs `ring_hash` on a `user_id` header. *Alternative rejected:* cookie-based sticky sessions — cookie loss (incognito mode, app reinstall) breaks session affinity.

4. **Blue/Green deployment with 30s deregistration delay.** New target group registered, traffic shifted via weighted target groups (5% → 50% → 100%), old group deregistered with 30s drain. *Alternative rejected:* rolling deploy in-place — risk of mid-request termination during JVM restart.

5. **Health checks: HTTP `/health`, interval 10s, threshold 2/3.** Health endpoint validates DB connection + Redis + downstream payment service. *Alternative rejected:* TCP-only check — passes even when JVM is in long GC pause and unable to serve traffic.

6. **Hot-key NLB layer for flash-sale SKUs.** A dedicated Envoy tier with `ring_hash` on `product_id` routes `/product/{id}` so all reads for one SKU hit a small subset of cache-warm servers. An NLB cannot do this: it hashes only the L4 flow tuple and never sees the URL. *Alternative rejected:* uniform distribution — cache miss rate climbed to 60% during flash sales as every server cold-loaded the hot SKU.

7. **Circuit breaker (Resilience4j) at app tier behind LB.** When downstream payment p99 > 1s, breaker opens and ALB receives 503; ALB removes the instance from rotation after 3 consecutive 503s. *Alternative rejected:* LB-only failure detection — slow-but-alive servers continue receiving traffic.

### Implementation

ALB target group config (Terraform):

```hcl
resource "aws_lb_target_group" "api" {
  name                 = "ecom-api-tg"
  port                 = 8080
  protocol             = "HTTP"
  vpc_id               = var.vpc_id
  deregistration_delay = 30
  load_balancing_algorithm_type = "least_outstanding_requests"

  health_check {
    path                = "/health"
    interval            = 10
    timeout             = 3
    healthy_threshold   = 2
    unhealthy_threshold = 3
    matcher             = "200"
  }

  stickiness {
    enabled = false
  }
}
```

Java health endpoint with grace period for GC pauses:

```java
@RestController
public class HealthController {
    private final AtomicLong lastGcEndMs = new AtomicLong(System.currentTimeMillis());
    private static final long GC_GRACE_MS = 5000;

    @GetMapping("/health")
    public ResponseEntity<?> health() {
        if (System.currentTimeMillis() - lastGcEndMs.get() < GC_GRACE_MS) {
            return ResponseEntity.ok("warming up");        // tolerate post-GC pause
        }
        if (!db.isConnected() || !redis.ping() || circuitBreaker.isOpen()) {
            return ResponseEntity.status(503).body("unhealthy");
        }
        return ResponseEntity.ok("ok");
    }
}
```

Blue/Green traffic shift (AWS CLI):

```bash
aws elbv2 modify-listener --listener-arn $LISTENER \
  --default-actions Type=forward,ForwardConfig='{
    "TargetGroups":[
      {"TargetGroupArn":"'$BLUE'","Weight":50},
      {"TargetGroupArn":"'$GREEN'","Weight":50}]}'
```

### Tradeoffs

| Strategy             | Round Robin | Least-Conn  | Consistent Hash | IP Hash |
|----------------------|-------------|-------------|-----------------|---------|
| Distribution evenness| Excellent   | Good        | Fair            | Poor    |
| Long-conn affinity   | None        | None        | Strong          | Strong  |
| Cache warmth         | Poor        | Poor        | Excellent       | Good    |
| Reshuffling on scale | None        | None        | Minimal (~1/N)  | High    |
| Latency-variance fit | Poor        | Excellent   | Poor            | Poor    |
| Use case             | Static      | API         | WebSocket/Cache | Affinity without a cookie |

### Metrics & Results

- **Peak throughput:** 52,400 req/sec sustained for 6 hours (Black Friday)
- **p99 latency:** API 178ms, static 38ms, WebSocket connect 95ms
- **Cache hit rate during flash sales:** improved from 41% to 94% after the hot-key hashing tier
- **Zero-downtime deploys:** 1,247 deploys YTD, 0 customer-impacting incidents
- **Server utilization variance:** dropped from 35% to 8% after switch to least-connections
- **Auto-scale events:** scaled from 50 to 487 instances in 14 minutes during Black Friday surge

**What it means.** "Scale-out speed is a rate, not an event: instances added per minute, measured against how fast the traffic it is chasing is growing."

An auto-scaling result is only meaningful next to the load curve it was racing. Converting "50 to 487 in 14 minutes" into a per-minute rate is what lets you check whether the fleet could ever have kept up.

| Symbol | What it is |
|--------|------------|
| start / end fleet | Instances before and after the surge: `50` -> `487` |
| ramp window | Wall-clock time to complete the scale-out: `14` minutes |
| provisioning rate | `(end - start) / window` — instances added per minute |
| growth factor | `end / start` — how many times the fleet multiplied |
| slow start | Per-instance traffic ramp (`60s`) before a new box takes full share |

**Walk one example.** The stated surge, converted to rates and capacity:

```
  instances added   = 487 - 50 = 437
  provisioning rate = 437 / 14 min = 31.2 instances/minute
  growth factor     = 487 / 50 = 9.7x

  Capacity gained per minute, at the fleet average of 100 req/s per instance:
      31.2 x 100 = 3,120 req/s of new capacity per minute

  Time to cover the full 50,000 req/s peak from a cold 50-instance fleet:
      50,000 / 3,120 = 16.0 minutes of pure provisioning

  Plus the 60 s slow_start ramp on the last batch, so usable capacity trails
  the instance count by about a minute throughout.
```

The 16-minute figure is the reason the case study also lists predictive/scheduled scaling as part of Black Friday prep: at 3,120 req/s of capacity added per minute, reactive scaling alone cannot follow a demand curve that goes from idle to 50,000 req/s in less time than that. Auto-scaling absorbs the surprise; it does not replace pre-warming for a known event.

### Common Pitfalls / Lessons Learned

1. **Sticky session overload on viral product.** A TikTok-driven flash sale sent 80% of traffic to one product page; cookie-based stickiness pinned all those users to 6 servers (12% of fleet), pushing them to 100% CPU while the other 88% sat idle.
   - *Broken:* `stickiness { enabled = true; type = "lb_cookie"; duration = 3600 }`
   - *Fix:* removed cookie stickiness for `/product/*`, added an Envoy tier with ring hashing on `product_id` — distributes hot product across 12 servers (a subset chosen by hash ring) while preserving cache warmth.

2. **Health-check flapping during GC pause.** A 12-second G1 mixed-GC pause spanned two consecutive 10s health checks, marking the server unhealthy. The LB pulled it out, traffic spiked on remaining servers, triggering more GC pauses — cascading failure.
   - *Broken:* `healthy_threshold = 2; unhealthy_threshold = 2;` (any pause past ~10s trips it)
   - *Fix:* raise `unhealthy_threshold = 3` (30s grace) + the post-GC `warming up` 200 response above, giving the JVM time to stabilize before removal.

3. **Connection draining not configured.** During a deploy, in-flight checkout requests were killed when the instance terminated, causing duplicate orders when clients retried.
   - *Broken:* `deregistration_delay = 0` (immediate)
   - *Fix:* `deregistration_delay = 30` + SIGTERM handler that completes in-flight requests and returns `Connection: close`, allowing graceful shutdown.

### Interview Discussion Points

**Q: Why not use a single LB algorithm for everything?**
Workload heterogeneity. Static assets are uniform-cost (round-robin is optimal). API requests have 16x duration variance (least-connections wins). WebSockets are long-lived (consistent hashing preserves affinity). One algorithm cannot serve all three well.

**Q: How do you avoid a thundering herd when 487 new instances boot during auto-scale?**
Three layers: (1) pre-warm the JVM by hitting `/warmup` before registering with the LB, (2) `slow_start = 60s` on the target group ramps traffic linearly over 60 seconds, (3) connection pools pre-initialized with min-idle = 10 to avoid lazy connect storms.

**Q: What happens if a whole AZ fails?**
Route 53 health checks detect the failed regional ALB endpoint in ~30s and remove it from DNS. ALB is multi-AZ by default, so traffic shifts to remaining AZs. Auto-scaling adds capacity to surviving AZs. Total recovery: ~2 minutes with no manual intervention.

**Q: How do you load-balance gRPC?**
ALB load-balances gRPC natively: set the target group's protocol version to `GRPC` (or `HTTP2`), which requires an HTTPS listener, a `forward` action, and `instance`/`ip` targets, and give the health check a `/package.service/method` path plus the gRPC status codes that count as healthy. The ALB then parses each call and routes by package, service, and method, so per-call balancing works instead of pinning every call to one long-lived HTTP/2 connection. The alternative is NLB plus client-side load balancing via gRPC's `round_robin` policy with xDS discovery from Envoy, which is what you want when you also need per-endpoint outlier ejection.

**Q: Why consistent hashing over modulo hashing for the cache tier?**
Modulo hashing (`server = hash(key) % N`) reshuffles most keys when N changes (scale-out, server failure). Consistent hashing reshuffles only `1/N` of keys. At 200 servers, scale-out moves 0.5% of keys vs 99.5% with modulo.

**Q: How do you handle LB itself becoming a SPOF?**
ALB is regionally redundant by design — AWS runs it across all AZs. For multi-region failover, Route 53 health checks + DNS failover. For belt-and-suspenders, some teams run dual LBs (ALB + CloudFront) so a full ALB regional outage still has CloudFront paths.
