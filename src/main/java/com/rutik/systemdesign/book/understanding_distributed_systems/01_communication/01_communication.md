# Part I: Communication

> Part I of 5 · Understanding Distributed Systems (Vitillo) · covers book Ch 1–5 · leads to Part II (Coordination)

## Chapter Map

A distributed system is a group of nodes cooperating over a network to do something a single
machine can't — and the very first thing those nodes must do is *talk to each other reliably over
an unreliable network*. Part I builds the communication stack from the wire up: the IP substrate
that loses, duplicates, corrupts, and reorders packets; **TCP**, which turns that mess into a
reliable ordered byte stream (Ch 2); **TLS**, which makes the stream private, authenticated, and
tamper-evident (Ch 3); **DNS**, which lets you find a service by name instead of by address
(Ch 4); and **HTTP/REST APIs**, the request-response contract services actually speak (Ch 5).
Every later part of the book — coordination, scalability, resiliency, operations — assumes these
fundamentals hold, so this part is the foundation the other four stand on.

**TL;DR:**
- **IP is best-effort and unreliable**; TCP layers sequence numbers, ACKs, retransmission, flow
  control, and congestion control on top to deliver a reliable, ordered, congestion-friendly
  stream — at the cost of a **1-RTT handshake** and a **slow-start ramp** on every new connection.
- **Latency caps throughput**: TCP throughput ≈ `WindowSize / RTT`, so on a "long fat pipe" a small
  window starves a fast link regardless of its capacity — window scaling exists precisely to fix this.
- **TLS** bootstraps fast symmetric encryption using slow asymmetric key exchange, authenticates the
  peer via a **certificate chain to a root CA**, and protects integrity with per-record MACs;
  **TLS 1.3 completes in 1 RTT** (0-RTT on resumption, with a replay caveat). Forgetting to rotate a
  certificate is one of the most common self-inflicted outages there is.
- **DNS** is an eventually-consistent, hierarchical, cached key-value store; its **TTL** is the dial
  between fast failover (short TTL, more load) and low load (long TTL, stale during failover). It is
  a classic hidden single point of failure (the 2016 Dyn attack).
- **HTTP APIs**: safe vs idempotent methods decide what's safe to retry; **exactly-once delivery is
  impossible**, but **exactly-once processing** is achievable with **idempotency keys** + server-side
  dedup. HTTP/1.1 → HTTP/2 → HTTP/3 is a story of progressively defeating head-of-line blocking.

## The Big Question

> "The network under me can drop, duplicate, corrupt, delay, and reorder every packet, and the
> machine I want to reach might be moved, renamed, or impersonated. How do I get two programs on
> two continents to exchange data *reliably, privately, and by name* — and what does each layer of
> that guarantee cost me in round-trips?"

Analogy: sending data over IP is like mailing a novel one unnumbered postcard at a time through a
postal service that loses some, delivers others out of order, and occasionally slips a forged one
into the pile. TCP numbers the postcards and asks for receipts (reliability); TLS seals each one in
a tamper-evident envelope only the recipient can open (security); DNS is the address book that turns
"my friend Alice" into a street address that might change tomorrow (discovery); and HTTP is the
agreed-upon letter format so both sides know where the greeting ends and the request begins (APIs).
The recurring cost you pay for each guarantee is measured in **round-trips (RTTs)** — and the whole
engineering art of this part is spending as few of them as possible.

---

## 1.1 Introduction (Ch 1)

### Why build a distributed system at all

Vitillo opens with Lamport's definition of the problem — *"a distributed system is one in which the
failure of a computer you didn't even know existed can render your own computer unusable"* — and then
answers the obvious follow-up: why bother? He gives **four** reasons, each with a named example:

- **Some applications are inherently distributed.** The web is the one you already use every day: you
  reach it from a phone, tablet, desktop, or Xbox, and together with billions of other devices
  worldwide *that* is the distributed system. There was never a single-node version of it to choose
  instead. This reason is easy to overlook precisely because it isn't a design decision — it's the
  shape of the problem.
- **High availability — resilience to single-node failures.** A single machine is a single point of
  failure. Dropbox replicates your data across multiple nodes so that losing one of them doesn't lose
  your data. Redundancy across independent machines is the whole point.
- **Workloads too big for one node, no matter how powerful.** Google receives tens of thousands of
  search requests per second from all over the globe. There is no way a single node could handle
  that, so the work is spread across many. This is *scaling out* (more machines) versus *scaling up*
  (a bigger machine).
- **Performance requirements that are physically impossible on one node.** Netflix streams movies to
  your TV at high resolution because it has a datacenter close to *you*. Distance is a hard floor no
  amount of single-node engineering removes, so the fix is placing copies of the service near users —
  which inherently means many geographically distributed nodes.

### The five challenges the book is organized around

Chapter 1 is a tour of the five problems that give the book its five parts. Each gets a section of
its own, and each is stated as a *challenge* rather than a topic — the framing matters, because every
later part is an answer to one of these.

**Communication (Part I, this one).** The first challenge derives from nodes needing to talk over the
network. When your browser loads a website it resolves the server's IP address from the URL and sends
an HTTP request; the server returns a response with the page's content. Vitillo's three questions are
the outline of the whole part: how are request and response represented *on the wire*? What happens
when there's a temporary network outage, or a faulty switch flips a few bits? How does the server
guarantee no intermediary can snoop on the conversation? It would be convenient to assume a
networking library abstracts all of this away, but **abstractions leak** — Vitillo cites Joel
Spolsky's Law of Leaky Abstractions — and you need to understand the stack for the day one does.

**Coordination (Part II).** Some form of coordination is needed to make individual nodes work in
unison toward a shared objective, and it is particularly hard in the presence of failures. The
**two generals problem** is the thought experiment that makes this concrete. Two generals, each
commanding an army, need to agree on a time to jointly attack a city. There is distance between the
armies (the network) and the only way to communicate is via messengers, who can be captured (network
failure). General 1 sends a proposed time — but since the messenger can be captured, general 1 can't
know it was delivered. General 2 could send a confirmation — but general 2 then can't know *that* was
delivered, so another confirmation is needed. **No matter how many rounds of confirmation are made,
neither general can ever be certain the other will attack at the same time.** A problem that looked
trivial turns out to be unsolvable, which is why Part II is devoted to the algorithms that get as
close as is possible.

**Scalability (Part III).** Performance is how efficiently an application handles **load**, and load
is anything that consumes the system's resources — CPU, memory, network bandwidth. Because the nature
of load depends on the use case and architecture, it is measured differently in different systems:
the number of concurrent users and the ratio of writes to reads are both forms of load. For the
applications this book discusses, performance is measured as **throughput** (requests processed per
second) and **response time** (seconds elapsed between sending a request and receiving a response).

As load increases the application eventually reaches its **capacity** — the maximum load it can
withstand, hit when some resource is exhausted. At that point performance plateaus or worsens, and if
load keeps growing the system eventually reaches a point where most operations fail or time out. The
throughput that can be served without errors and with low response times is the system's **goodput**.

Capacity depends on architecture, implementation, and an intricate web of physical limits — node
memory size and clock cycle, link bandwidth and latency. For an application to be **scalable**, a
load increase must not degrade performance, which requires increasing capacity at will. The quick way
is **scaling up**: buy more expensive hardware. That approach is bound to hit a brick wall sooner or
later, when such hardware simply doesn't exist. The alternative is **scaling out**: add more
commodity machines and have them work together. Procuring machines at will was daunting a few decades
ago; Amazon launched AWS in **2006** with EC2's rentable virtual machines, and the growth of cloud
providers since has democratized the ability to build scalable applications.

**Resiliency (Part IV).** A distributed system is resilient when it continues to do its job even when
failures happen — and **at scale, anything that can go wrong will go wrong**. Every component has a
probability of failing: nodes crash, links get severed. No matter how small that probability, the
more components there are and the more operations the system performs, the higher the *number* of
failures. And it compounds: the failure of one component can increase the probability that another
fails, if the components are not well isolated.

Unchecked failures hit **availability** — the percentage of time the system is available for use,
defined as uptime divided by total time measured (uptime plus downtime). Availability is described in
**nines**:

| Availability | Downtime per day |
|---|---|
| 90% ("one nine") | 2.40 hours |
| 99% ("two nines") | 14.40 minutes |
| 99.9% ("three nines") | 1.44 minutes |
| 99.99% ("four nines") | 8.64 seconds |
| 99.999% ("five nines") | 864 milliseconds |

Three nines is typically considered acceptable by users; anything above four is considered highly
available. A system that isn't resilient will see its availability inevitably drop, so it needs to
*embrace* failure and be prepared to withstand it — with redundancy, fault isolation, and
self-healing mechanisms, which are Part IV's subject.

**Maintainability (Part V).** It is well known that the majority of software cost is spent *after*
initial development, on maintenance: fixing bugs, adding features, operating the thing. So systems
should be easy to modify, extend, and operate. Any change is a potential incident waiting to happen,
which makes good testing — unit, integration, end-to-end — the *minimum* requirement for changing a
system without worrying it will break. Once a change is merged it must be released to production
safely, without affecting availability. And operators need to monitor health, investigate
degradations, and restore service when it can't self-heal, which requires altering behavior *without
code changes* — toggling a feature flag, scaling out a service with a configuration change.

Historically developers, testers, and operators were separate teams; microservices and DevOps changed
that, and now the same team that designs and implements a system also tests and operates it. Vitillo
counts that a good thing: **there is no better way to discover where a system falls short than being
on call for it.**

### Anatomy of a distributed system

Distributed systems come in all shapes and sizes; this book is mainly concerned with **backend
applications running on commodity machines that implement some kind of business service**. Vitillo
notes there are three equally valid ways to look at such a system, and the book switches between them
depending on which is more useful for the topic at hand:

| Viewpoint | A distributed system is… |
|---|---|
| Physical | a group of **machines** communicating over network links |
| Run-time | a group of software **processes** communicating via inter-process communication (IPC) mechanisms like HTTP |
| Implementation | a group of loosely-coupled **components (services)** communicating via APIs |

The book's vocabulary, used throughout:

- A **service** implements a specific business capability (say, a payments service or a catalog
  service). At its core sits the **business logic**, which exposes **interfaces** to the outside
  world: some define the operations the service offers to its users, others define the operations the
  service can invoke on *other* services — data stores, message brokers, and so on.
- Since processes can't call each other's interfaces directly, **adapters** connect IPC mechanisms to
  service interfaces. An **inbound adapter** is part of the service's API: it handles requests
  arriving over an IPC mechanism like HTTP by invoking operations defined in the service interfaces.
  An **outbound adapter** grants the business logic access to external services like data stores.
  This is the **ports and adapters** architectural style, and the point of it is the **dependency
  inversion principle** — the business logic does not depend on technical details; the technical
  details depend on the business logic.
- A service runs as one or more **processes** on **servers** (also called nodes/hosts). The same
  service is typically run as *many* identical process replicas across many servers for scale and
  fault tolerance.
- Processes communicate over **network links**. There is no shared memory between nodes — the *only*
  way one node influences another is by sending a message over the network, and that network can and
  will fail.
- The **client-server** relationship is the basic building block: a client sends a request, a server
  processes it and returns a response. A single process is often a server to some peers and a client
  to others (a web server is a client of the database it calls). Vitillo fixes the terms for the rest
  of the book here — a process *running* a service is a **server**, a process *sending requests* to
  one is a **client**, and sometimes a process is both.

Two simplifying assumptions are stated up front and hold for the rest of the book: an individual
instance of a service runs **entirely within a single server process**, and a process has a **single
thread**. They aren't true of real deployments; they let the discussion skip implementation details
that would complicate it without adding much.

The central, sobering fact that makes all of this hard: **the network is unreliable**. Messages get
lost, delayed, duplicated, corrupted, and reordered; a node can't distinguish "the peer is slow"
from "the peer is dead" (a theme Part II makes precise). Everything in Part I is a technique for
building *some* guarantee on top of a substrate that offers *none*.

### The internet protocol suite and layered encapsulation

Communication is organized as a stack of layers, each providing a service to the layer above and
relying on the layer below. This is the **TCP/IP model** (four layers):

| Layer | Job | Unit | Examples | What it does / doesn't guarantee |
|-------|-----|------|----------|-----------------------------------|
| **Application** | App-specific messages | message | HTTP, DNS, gRPC | Whatever the app defines |
| **Transport** | Process-to-process channel | segment (TCP) / datagram (UDP) | TCP, UDP, QUIC | TCP: reliable ordered stream. UDP: none |
| **Internet (IP)** | Host-to-host addressing + routing | packet | IPv4, IPv6 | Best-effort only — may lose/dup/reorder/corrupt |
| **Link** | Node-to-node on one physical hop | frame | Ethernet, Wi-Fi | Local delivery over one medium |

Two more pieces of vocabulary the rest of Part I leans on:

- **Ports and sockets.** IP addresses a *host*; the transport layer's **port** number addresses a
  *process* on that host (HTTP servers listen on 443, DNS on 53). A connection is uniquely identified
  by its **4-tuple** — `(source IP, source port, destination IP, destination port)` — and the OS
  endpoint of that connection is a **socket**. **Ephemeral ports** (the ~28k–64k range) are the
  short-lived source ports the OS hands out to *outbound* connections; exhausting them is the failure
  mode behind the TIME_WAIT war story below.
- **Best-effort vs reliable is a choice you make per connection** by picking the transport (TCP for a
  reliable stream, UDP for raw datagrams) — IP itself never changes.

The two facts that matter most:

- **IP is best-effort and unreliable.** IP routes packets from source host to destination host by IP
  address, hop by hop through routers, with no promise of delivery, ordering, or integrity. Packets
  can be dropped (a router's queue is full), duplicated, reordered (different packets take different
  routes), or corrupted. IP also caps packet size: the **MTU** (Maximum Transmission Unit) is
  typically **1500 bytes** on Ethernet, so anything larger is fragmented. Every reliability guarantee
  above IP is something a higher layer had to *add back*.
- **Encapsulation** is how the layers compose. As a message travels down the stack on the sender,
  each layer wraps the data from the layer above with its own header (and sometimes trailer); on the
  receiver each layer strips its header and hands the payload up. An HTTP request becomes a TCP
  segment (adds ports, sequence numbers) becomes an IP packet (adds source/destination IP) becomes an
  Ethernet frame (adds MAC addresses). Each layer is oblivious to the contents it carries.

```
+--------------------------------------------------------------+
| Ethernet frame                                               |
|  +--------------------------------------------------------+  |
|  | IP packet                                              |  |
|  |  +--------------------------------------------------+  |  |
|  |  | TCP segment                                      |  |  |
|  |  |  +--------------------------------------------+  |  |  |
|  |  |  | HTTP message  (GET /orders/42 ...)         |  |  |  |
|  |  |  +--------------------------------------------+  |  |  |
|  |  | seq#, ack#, ports, window, flags                 |  |  |
|  |  +--------------------------------------------------+  |  |
|  | src IP, dst IP, TTL, protocol                          |  |
|  +--------------------------------------------------------+  |
| src MAC, dst MAC, frame check sequence                       |
+--------------------------------------------------------------+
```

Caption: encapsulation nests each layer's payload inside the next layer's header — the HTTP message
is the innermost cargo, and every outer layer adds only its own addressing/control fields, never
touching the bytes it wraps. This is why you can swap Wi-Fi for Ethernet (link layer) without the
HTTP request ever noticing.

---

## 1.2 Reliable Links (Ch 2)

TCP's job is to turn IP's unreliable packet delivery into a **reliable, ordered stream of bytes**
between two processes. It does this with four cooperating mechanisms: reliability (recover lost
data), connection management (the handshake and teardown), flow control (don't overwhelm the
*receiver*), and congestion control (don't overwhelm the *network*).

### Reliability

TCP delivers bytes reliably and in order over lossy IP using three ideas:

- **Sequence numbers.** Every byte in the stream has a sequence number. TCP breaks the stream into
  **segments**, each carrying a sequence number for its first byte. The receiver uses these to
  **reassemble in order** even if segments arrive scrambled, and to **detect gaps** (a missing
  segment) and **deduplicate** (a segment that arrives twice — because a retransmission raced the
  original — is discarded because its sequence range was already delivered).
- **Positive acknowledgments (ACKs).** The receiver sends back an ACK naming the next sequence number
  it expects (i.e. acknowledging everything before it). The sender knows data arrived only when it
  sees the ACK.
- **Retransmission on timeout.** Every segment sent needs to be acknowledged by the receiver. When
  that doesn't happen, **a timer fires on the sending side and the segment is retransmitted**. That is
  the whole of the mechanism as Vitillo states it — the sender does not need to know *why* the ACK
  never came.
- **Checksums.** To ensure the data hasn't been corrupted in transit, the receiver uses a **checksum**
  to verify the integrity of a delivered segment. Sequence numbers catch loss, duplication, and
  reordering; the checksum catches the flipped bit that all three would otherwise wave through.

Together these give the illusion of a perfect pipe: the application `write()`s bytes on one side and
`read()`s exactly those bytes, in order, on the other — TCP hides every loss, duplicate, and reorder
underneath. Vitillo's summary of the whole chapter is this pattern rather than the details: **build a
reliable abstraction on top of an unreliable one**, which is a move the rest of the book makes again
and again.

*(How TCP actually sizes that retransmission timer, and the optimizations that beat it, are not part
of Chapter 2 — see [Beyond the book](#beyond-the-book--tcp-retransmission-timing-and-quic) below.)*

### Connection lifecycle

TCP is **connection-oriented**: before any data flows, the two endpoints establish shared state
(sequence numbers, window sizes) via the **three-way handshake**.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server (LISTEN)
    Note over C,S: 1 RTT of setup before any application data
    C->>S: SYN (seq=x)
    Note right of C: state → SYN_SENT
    S->>C: SYN-ACK (seq=y, ack=x+1)
    Note left of S: state → SYN_RECEIVED
    C->>S: ACK (ack=y+1)  — may carry first data byte
    Note over C,S: both → ESTABLISHED, data flows
```

Caption: SYN → SYN-ACK → ACK. The client can begin sending data with the third packet, so the setup
cost is effectively **1 round-trip** before the first byte of a request even leaves — a fixed tax
paid on every new connection, and the reason short-lived connections are expensive.

Key states in the lifecycle: `CLOSED` → `LISTEN` (server waiting) → `SYN_SENT`/`SYN_RECEIVED` (mid
handshake) → `ESTABLISHED` (data phase) → teardown. Closing is a **four-way** exchange (each side
sends a `FIN`, the other `ACK`s it), because either side can stop sending independently.

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> LISTEN: passive open (server)
    CLOSED --> SYN_SENT: active open (send SYN)
    LISTEN --> SYN_RCVD: recv SYN, send SYN-ACK
    SYN_SENT --> ESTABLISHED: recv SYN-ACK, send ACK
    SYN_RCVD --> ESTABLISHED: recv ACK
    ESTABLISHED --> FIN_WAIT: active close (send FIN)
    ESTABLISHED --> CLOSE_WAIT: passive close (recv FIN)
    FIN_WAIT --> TIME_WAIT: recv FIN+ACK
    TIME_WAIT --> CLOSED: after 2xMSL timer
    CLOSE_WAIT --> LAST_ACK: app calls close (send FIN)
    LAST_ACK --> CLOSED: recv ACK
```

Caption: the active closer (left path) ends in **TIME_WAIT** for 2×MSL — the state that hoards
ephemeral ports — while the passive closer (right path) sits in **CLOSE_WAIT** until *its own
application* calls `close()`. The two operational landmines below are exactly these two states going
wrong.

Two teardown states are operational landmines:

- **TIME_WAIT.** The endpoint that closes *actively* (usually the one that sent the first `FIN`)
  parks the socket in `TIME_WAIT` for **2×MSL** (Maximum Segment Lifetime; ~1–4 minutes, commonly
  **60 seconds** on Linux) before fully releasing it. This is deliberate: it lets any straggler
  segments from the old connection die out, and ensures the final ACK can be retransmitted if lost, so
  the same 4-tuple (src IP, src port, dst IP, dst port) isn't reused while ghosts of the old
  connection are still in flight. The **cost**: each `TIME_WAIT` socket holds an ephemeral
  **port/socket** for that minute. A client (or a server acting as a client to a backend) that opens
  **thousands of short-lived connections per second** accumulates `TIME_WAIT` sockets faster than they
  drain and **runs out of ephemeral ports** (the range is ~28,000–64,000 ports), at which point new
  connections fail with "cannot assign requested address." The fix is to *stop opening so many
  connections* — use **connection pooling / keep-alive** — not to blindly shrink the timer.
- **CLOSE_WAIT.** The *passive* side enters `CLOSE_WAIT` after receiving the peer's `FIN`, waiting for
  its **own application** to call `close()`. A pile of stuck `CLOSE_WAIT` sockets is a **code bug** — the
  application received the peer's close but never closed its end, leaking file descriptors until it
  hits the process's FD limit and can accept no more connections.

### Flow control

Flow control protects the **receiver** from a fast sender. The receiver advertises a **receive window
(rwnd)** in every ACK: the number of bytes of free buffer space it currently has. The sender must
keep its **unacknowledged in-flight bytes ≤ the advertised window** — a **sliding window** that
advances as ACKs free up space. If the receiver's application is slow to `read()`, its buffer fills,
it advertises a smaller window (eventually zero), and the sender is forced to slow or stop. This is
**backpressure** built into the transport: the receiver literally tells the sender "I can take this
much and no more." The original 16-bit window field caps at 64 KB; the **window scaling** option
(RFC 7323) multiplies it so windows can reach up to ~1 GB — essential for high-bandwidth paths (see
below).

### Congestion control

Flow control protects the receiver; **congestion control** protects the **network** (the routers and
links between the two endpoints, which are shared with everyone else). The sender maintains a
**congestion window (cwnd)** — its own estimate of how much data the network can absorb without
dropping packets — and the actual amount it may send is `min(cwnd, rwnd)`.

- **Slow start (exponential ramp).** A new connection has no idea of the path's capacity, so it starts
  cautiously with a small cwnd (modern Linux: **10 MSS**, ~14.6 KB; historically 1 MSS) and **doubles
  cwnd every RTT** — exponential growth — until it hits a threshold (`ssthresh`) or a packet is lost.
  "Slow start" is a misnomer: it's slow to *begin* but ramps *fast*.
- **Congestion avoidance (AIMD).** After slow start, TCP switches to **Additive Increase /
  Multiplicative Decrease**: add ~1 MSS per RTT (probe gently for more bandwidth), but on a loss
  **halve cwnd** (back off hard). This produces the classic sawtooth and shares bandwidth fairly among
  flows.
- **Timeout collapse.** A loss detected by *timeout* (worse than a triple-dup-ACK) is read as severe
  congestion: cwnd collapses back to 1 MSS and slow start restarts. This is why a lossy path can have
  throughput far below its raw capacity.

The AIMD sawtooth above describes the *classic* algorithm (Reno). Modern stacks use refinements —
**CUBIC** (Linux default) grows the window on a cubic curve that recovers to the prior operating point
faster on high-BDP paths, and **BBR** (Google) abandons loss-as-congestion-signal entirely, instead
*modeling* the path's bandwidth and RTT to pace sending. The book's point stands regardless of the
variant: the sender maintains an estimate of what the network can absorb and adjusts it based on
feedback, and loss (or delay) is that feedback.

```
cwnd
(MSS)
 80 |                              /|                      /
    |                            /  |                    /
 40 |            slow start    /    | loss: cwnd/2     /  <- AIMD sawtooth
    |          (x2 per RTT)  /      |    additive    /       (congestion
 20 |                     /         |  +1 MSS/RTT  /          avoidance)
 10 |___________________/           |____________/
    |  (initial cwnd)               v (multiplicative decrease)
  1 +----+----+----+----+----+----+----+----+----+----+---- RTTs
     R1   R2   R3   R4   R5   R6   R7   R8   R9  R10
```

Caption: cwnd ramps *exponentially* during slow start (doubling each RTT), then grows *linearly*
(+1 MSS/RTT) in congestion avoidance, and **halves on every loss** — the AIMD sawtooth. A timeout
(not shown) would instead drop cwnd all the way back to 1 and restart slow start.

**Why latency caps throughput — the single most important number in this chapter.** The sender can
have at most one window of data in flight, and it can't send the next window until ACKs for the
current one return — one RTT later. So the throughput ceiling is:

```
Throughput ≈ WindowSize / RTT
```

Worked example — a **"long fat pipe"** (high bandwidth, high latency):

- Link capacity **1 Gbps**, RTT **30 ms**. The **bandwidth-delay product (BDP)** — the amount of data
  needed *in flight* to keep the pipe full — is `1e9 bits/s × 0.03 s = 30 Mbit = 3.75 MB`.
- With only the classic **64 KB** window (no window scaling), throughput = `64 KB / 0.03 s ≈ 2.1 MB/s
  ≈ 17 Mbps` — a pathetic **1.7%** of the 1 Gbps link. The link is 98% idle, *waiting for ACKs*.
- To actually fill the pipe you need a window of ~3.75 MB in flight, which is why **window scaling**
  exists. And even then, slow start means you don't *reach* that window instantly.

The taxonomy the book draws: a **"long" pipe** has high RTT (latency-bound); a **"fat" pipe** has high
bandwidth; a **"long fat pipe"** (satellite links, intercontinental paths) needs both a large window
*and* time to ramp before it performs. The practical lesson: on high-latency paths, **throughput is
bounded by the window, not the link** — you can't buy your way out of it with more bandwidth alone.

**What the formula is telling you.** "You may put one window of bytes on the wire, then you must stop
and wait a full round trip for the ACKs that grant permission to send the next one — so your speed is
window divided by RTT, and buying more bandwidth does not change either number."

| Symbol | What it is |
|--------|------------|
| `WindowSize` | Bytes allowed unacknowledged at once — in practice `min(cwnd, rwnd)` |
| `RTT` | Round-trip time: send a byte, receive its acknowledgment |
| `Throughput` | Bytes per second the connection can actually sustain, whatever the link is rated at |
| `BDP` | `Bandwidth x RTT` — the window you would need in flight to keep the link 100% busy |

**Walk one example.** The same classic 64 KB window on three different paths:

```
  window    RTT       throughput = window / RTT           as a link rate
   64 KB     30 ms    65,536 / 0.030 = 2,184,533 B/s        17.48 Mbps
   64 KB     50 ms    65,536 / 0.050 = 1,310,720 B/s        10.49 Mbps
   64 KB    200 ms    65,536 / 0.200 =   327,680 B/s         2.62 Mbps

  BDP that a 1 Gbps link would need kept in flight
     30 ms  ->  1e9 x 0.030 =  30 Mbit =   3.75 MB
     50 ms  ->  1e9 x 0.050 =  50 Mbit =   6.25 MB
    200 ms  ->  1e9 x 0.200 = 200 Mbit =  25.00 MB

  64 KB measured against the 30 ms BDP:  0.065536 / 3.75 = 1.75% of the pipe filled
```

Read the table as one statement: **RTT is a divisor, so doubling it exactly halves throughput** — the
30 ms and 200 ms rows differ by 6.67x in latency and 6.67x in speed, with the window held constant.
Nothing about the link's rating appears in the formula, which is why upgrading that 1 Gbps path to
10 Gbps moves the 17.48 Mbps figure not at all. The only two levers are a bigger window (window
scaling) or a shorter RTT (move the server closer), and the BDP column tells you exactly how big
"bigger" has to be.

**The slow-start ramp adds a second tax on top of the window ceiling.** Even with window scaling in
place, a fresh connection doesn't *start* at the full window — it climbs there exponentially. To fill
the 3.75 MB BDP above (≈ 2,570 segments at a 1,460-byte MSS) starting from an initial cwnd of 10 MSS
and doubling each RTT, you need `log2(2570 / 10) ≈ 8` round-trips — about **240 ms at 30 ms RTT** — of
ramp-up before the connection reaches full speed. A short transfer that completes in a handful of
RTTs may *finish before slow start ever opened the window*, spending its entire life bandwidth-starved.
This is the concrete reason short-lived connections are inefficient and long-lived, reused connections
(keep-alive, HTTP/2) are so much faster: they pay the ramp once and then stay at cruising altitude.

**Read it like this.** "cwnd doubles once per round trip, so the number of round trips needed to
reach a target window is simply how many times you must double the starting window to get there —
that count is `log2(target / initial)`."

| Symbol | What it is |
|--------|------------|
| `cwnd` | Congestion window, counted here in MSS-sized segments |
| initial cwnd | Where a fresh connection begins — 10 MSS on modern Linux, 1 MSS historically |
| `MSS` | Maximum segment size, 1,460 bytes on a standard 1,500-byte-MTU path |
| `log2(target / initial)` | Number of doublings, and therefore the number of RTTs, to climb between them |

**Walk one example.** Ramping to the 3.75 MB BDP from the previous section:

```
  target = 3,750,000 / 1,460 = 2,568 segments
  ramp   = log2(2,568 / 10)  = 8.00 doublings

  RTT    cwnd (MSS)    bytes in flight
    0          10         0.015 MB     <- initial window, ~1.5% of the BDP
    1          20         0.029 MB
    2          40         0.058 MB
    3          80         0.117 MB
    4         160         0.234 MB
    5         320         0.467 MB
    6         640         0.934 MB
    7       1,280         1.869 MB     <- still only half the pipe
    8       2,560         3.738 MB     <- essentially the full 3.75 MB BDP

  wall-clock ramp at  30 ms RTT:  8 x  30 ms =   240 ms
  wall-clock ramp at 200 ms RTT:  8 x 200 ms = 1,600 ms
```

Two things are worth reading off that table. First, the exponential is deceptive from the inside:
**after 7 of the 8 round trips the connection is still running at half speed**, so a transfer that
finishes in 5 RTTs never sees more than about 12% of the link. Second, `log2` is extremely forgiving
at the top end — raising the initial window from 1 MSS to 10 MSS removes `log2(10) = 3.3` round trips
of ramp, which is the entire reason the initial-cwnd default was raised. (Strictly, 8 doublings land
at 2,560 segments, 8 shy of the 2,568 the BDP wants; the 9th RTT closes that sliver, which is why the
text above says "about 8".)

### Custom protocols (UDP)

TCP's reliability and stability come at a price: **lower bandwidth and higher latencies than the
underlying network can actually deliver**. Every new connection pays the handshake plus the
slow-start ramp before it reaches full speed. Drop TCP's stability and reliability mechanisms and
what's left is **UDP** — a connectionless transport-layer protocol you can use as an alternative.

Unlike TCP, UDP does not expose the abstraction of a byte stream. Clients can only send discrete,
size-limited packets called **datagrams**. UDP offers no reliability: datagrams have no sequence
numbers and are not acknowledged. It implements neither flow control nor congestion control. It is,
in Vitillo's words, a lean and bare-bones protocol — and its purpose is to **bootstrap custom
protocols** that provide *some*, but not all, of the guarantees TCP does.

The book's example is multiplayer games. Clients sample gamepad events several times per second and
send them to a server that tracks the global game state; the server samples the game state several
times per second and sends snapshots back. **If a snapshot is lost in transmission there is no value
in retransmitting it** — the game evolves in real time, so by the time the retransmitted snapshot
arrived it would already be obsolete. This is where UDP shines and where TCP actively hurts: TCP
would keep trying to redeliver the missing data and degrade the game's experience.

Vitillo notes in passing that **HTTP/3 is based on UDP** to avoid some of TCP's shortcomings; the
mechanics of the protocol it uses to do so are not part of this chapter — see
[Beyond the book](#beyond-the-book--tcp-retransmission-timing-and-quic).

---

## 1.3 Secure Links (Ch 3)

TCP gives you a *reliable* link, but anyone on the path can read it, tamper with it, or impersonate
either end. **TLS (Transport Layer Security)** adds three guarantees on top of TCP: **confidentiality**
(encryption), **authentication** (you're talking to who you think), and **integrity** (nobody altered
the bytes). This is the "S" in HTTPS.

### Encryption

The problem: you want a private channel with a stranger you've never shared a secret with. TLS solves
it with a **hybrid** scheme, because the two families of cryptography have opposite strengths:

- **Symmetric encryption** (e.g. **AES**) uses one shared key for both encrypt and decrypt. It's
  **fast** — hardware-accelerated, gigabytes/second — so it's used for the **bulk data**. Its problem:
  both sides need the *same* key, and you can't send it in the clear.
- **Asymmetric encryption** (public/private key pairs, e.g. RSA/ECDHE) lets anyone encrypt with a
  public key such that only the private-key holder can decrypt. It **solves key distribution** but is
  **orders of magnitude slower**, so you never use it for bulk data.

TLS uses asymmetric crypto **only during the handshake to agree on a symmetric session key**, then
switches to fast symmetric encryption for the actual traffic. Best of both: secure key establishment
without a pre-shared secret, plus fast bulk encryption.

**Forward secrecy.** If the session key were derived directly from the server's long-term private key,
then an attacker who *records* your encrypted traffic today and *steals the server's private key next
year* could decrypt all of it retroactively. **Ephemeral key exchange** (ECDHE — Elliptic Curve
Diffie-Hellman Ephemeral) prevents this: a **fresh key pair is generated per session** and discarded
afterward, so each session's key can't be reconstructed later even if the long-term key leaks. Every
session is a sealed box whose key no longer exists once the session ends.

### Authentication

Encryption alone is useless if you encrypted your data *to an impostor*. Authentication answers "is
this really `bank.com`?" via **certificates**:

- A **certificate** is a document binding a **public key** to an **identity** (a domain name), signed
  by a trusted **Certificate Authority (CA)**. When you connect, the server presents its certificate;
  you verify the CA's signature to trust that this public key really belongs to this domain.
- **Chain of trust.** A server's certificate is signed by an intermediate CA, whose certificate is
  signed by another, up to a **root CA** whose certificate is pre-installed in your OS/browser **trust
  store**. You validate the whole chain from the server's cert up to a root you already trust.
- **Name verification.** You must check the certificate's **Common Name / Subject Alternative Name
  (SAN)** matches the hostname you intended to reach. A valid certificate *for the wrong domain* is an
  attack, not a match.

**War story — certificate expiry.** Certificates carry an **expiry date** (Let's Encrypt: 90 days;
commercial CAs historically 1–2 years). When a cert expires and nobody renewed it, **every TLS
handshake fails** and the service is instantly, totally down — even though the servers are healthy and
the code is fine. This has taken down major services repeatedly (expired certs have caused outages at
Microsoft, Spotify, and countless internal APIs). It's insidious because the failure is on a **timer,
not a deploy** — nothing changed the day it broke. The fix is **never renew by hand**: automate
rotation with **ACME / Let's Encrypt / cert-manager**, and **alert well before expiry** (e.g. 30 days
out) so a human has runway. Treat "days until cert expiry" as a first-class monitored metric.

### Integrity

Even an encrypted stream can be **tampered** (an attacker flips ciphertext bits) or **corrupted** (a
faulty NIC flips a bit). TLS protects integrity with a **MAC (Message Authentication Code)** — with a
shared key, each **record** carries an **HMAC** (or, with modern **AEAD** ciphers like **AES-GCM**, an
authentication tag) computed over its contents. The receiver recomputes the MAC and rejects any record
whose MAC doesn't match, catching both malicious tampering and accidental bit-flips. Encryption gives
*secrecy*; the MAC gives *"and nobody changed it."* You need both — confidentiality without integrity
still lets an attacker corrupt your data undetected.

### Handshake

The **TLS handshake** negotiates the protocol version and cipher, exchanges the ephemeral keys, and
verifies the certificate — all before any application data flows, and each round-trip is latency you
pay on top of the TCP handshake.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    Note over C,S: TLS 1.3 — 1 RTT (TLS 1.2 needed 2 RTT)
    C->>S: ClientHello (versions, ciphers, key share)
    S->>C: ServerHello (chosen cipher, key share) + Certificate + Finished
    Note over C,S: client verifies cert chain and name, derives session key
    C->>S: Finished + first application data (encrypted)
    Note over C,S: secure channel established
```

Caption: **TLS 1.3 needs just 1 round-trip** — the client sends its key share in the very first
message, so the server can reply with everything needed to derive the session key. TLS 1.2 required
**2 RTT**. Stacked on TCP's own 1-RTT handshake, a fresh HTTPS connection over TCP costs ~2 RTT of
setup before the first byte of the request is processed.

- **0-RTT resumption.** If the client has resumed from a prior session (a cached **pre-shared key**),
  TLS 1.3 can send the request *with the first packet* — **0 RTT**, no setup latency at all. The
  **caveat**: 0-RTT "early data" is **replayable** — an attacker can capture and resend it — so it must
  be used **only for idempotent requests** (a `GET`, never a "transfer money"). This is the same
  safe-to-retry logic that governs HTTP methods (Ch 5).
- **TLS termination cost.** The handshake's asymmetric crypto is **CPU-expensive**, and every record
  must be encrypted/decrypted. At scale this is offloaded to a dedicated **TLS-terminating** layer (a
  load balancer or reverse proxy) that does the crypto once at the edge and speaks plain HTTP to
  backends inside the trusted network — trading a security boundary for CPU savings and simpler
  certificate management.

**In plain terms.** "Before your response can start coming back, a fresh HTTPS request pays a fixed
number of round trips — count them, multiply by the path's RTT, and that product is the floor no
server tuning can get under."

| Symbol | What it is |
|--------|------------|
| `RTT` | One round trip on the path between client and server |
| DNS lookup | 1 RTT to the recursive resolver on a cache miss; 0 when the record is already cached |
| TCP handshake | 1 RTT — SYN, SYN-ACK, then the ACK that may already carry request bytes |
| TLS handshake | 1 RTT for TLS 1.3, 2 RTT for TLS 1.2, 0 RTT on a TLS 1.3 resumption |
| request/response | 1 final RTT before the first response byte lands |

**Walk one example.** The same request in four connection states, on a 50 ms path:

```
  scenario                              round trips             time to first byte
  cold, DNS miss, TLS 1.2         1 + 1 + 2 + 1 = 5 RTT              250 ms
  cold, DNS miss, TLS 1.3         1 + 1 + 1 + 1 = 4 RTT              200 ms
  warm DNS, new connection        0 + 1 + 1 + 1 = 3 RTT              150 ms
  pooled keep-alive connection    0 + 0 + 0 + 1 = 1 RTT               50 ms

  the same four rows on a 200 ms intercontinental path
    1,000 ms  /  800 ms  /  600 ms  /  200 ms
```

The arithmetic settles two arguments that otherwise get made on vibes. **Upgrading TLS 1.2 to 1.3
buys exactly one RTT** — 50 ms here, 200 ms across an ocean — a real but bounded win. **Connection
pooling buys three**, taking 200 ms down to 50 ms, a 75% cut, and it is the single largest latency
lever in this list. That is also why QUIC's 0-RTT resumption is such an aggressive design: it folds
DNS-warm setup down to nothing and puts the request itself in the very first packet, making the
bottom row the *default* rather than the reward for keeping a socket alive.

A few mechanics that fill in the picture:

- **Cipher-suite negotiation.** The handshake agrees on a **cipher suite** — the concrete algorithms
  for key exchange, bulk encryption, and integrity (e.g. `TLS_AES_128_GCM_SHA256`). TLS 1.3
  deliberately **pruned the menu** to a handful of strong, forward-secret suites, removing the
  legacy/broken options that made older TLS both slower to negotiate and easier to downgrade-attack.
- **The record protocol.** After the handshake, application data is split into **records**, each
  independently encrypted and authenticated with an **AEAD** cipher (encryption and integrity in one
  pass, e.g. AES-GCM). Records are the unit the MAC covers, so tampering is caught per record rather
  than per connection.
- **Mutual TLS (mTLS).** Ordinary TLS authenticates only the *server* to the client. **mTLS** adds a
  **client certificate** so the server also verifies the caller's identity — the standard way services
  inside a mesh authenticate each other machine-to-machine, without passwords.
- **Revocation.** A certificate can be compromised before it expires, so CAs publish revocation
  status via **CRLs** (certificate revocation lists) and **OCSP** (an online status query, often
  **stapled** into the handshake so the client doesn't make a separate round-trip). Revocation checking
  is the weak link in practice — clients often "soft-fail" (accept the cert if the check is
  unreachable) rather than block the connection, which is why **short-lived certificates** (rotate
  fast, don't bother revoking) are increasingly favored over long-lived ones plus revocation.

---

## 1.4 Discovery (Ch 4)

Services move: they're redeployed, rescaled, and failed over to new machines with new IP addresses.
Hardcoding an IP is brittle. **DNS (Domain Name System)** is the internet's discovery layer — a
distributed, hierarchical, cached database that maps a **human-readable name** (`www.example.com`) to
an **IP address**, so callers can find a service by a stable name even as its addresses churn.

### DNS resolution, end to end

Resolving a name is a walk **down the naming hierarchy**, from the most general (root) to the most
specific (the authoritative server for the exact domain):

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    App(["App / browser<br/>stub resolver"]) -->|"resolve<br/>example.com"| RR(["Recursive<br/>resolver<br/>(cache first)"])
    RR -->|"who serves<br/>.com?"| Root(["Root<br/>name server"])
    Root -->|"ask the<br/>.com TLD"| TLD(["TLD server<br/>(.com)"])
    TLD -->|"ask its<br/>authoritative"| Auth(["Authoritative<br/>name server"])
    Auth -->|"A record<br/>93.184.216.34"| RR
    RR -->|"cache by TTL<br/>+ return IP"| App

    class App io
    class RR req
    class Root,TLD base
    class Auth train
```

Caption: the **stub resolver** in the OS asks a **recursive resolver** (your ISP's, or `8.8.8.8`),
which — on a cache miss — walks **root → TLD (.com) → authoritative** and caches the answer. Each hop
narrows the namespace by one label. On a warm cache the whole walk collapses to a single cached
lookup, which is why DNS feels instant most of the time.

The pieces:

- **Stub resolver** — the thin DNS client in your OS; it delegates the real work to a recursive
  resolver.
- **Recursive resolver** — does the legwork of walking the hierarchy on the client's behalf and
  **caches** results. This is where most caching and load live.
- **Root name servers** — the 13 logical root server addresses; they don't know your IP, only which
  **TLD** servers handle `.com`, `.org`, etc.
- **TLD name servers** — know which **authoritative** server is responsible for `example.com`.
- **Authoritative name server** — the source of truth for the zone; returns the actual **A record**
  (IPv4) / **AAAA record** (IPv6).

The value a name maps to depends on the **record type** you ask for — DNS stores more than IPs:

| Record | Maps a name to | Typical use |
|--------|----------------|-------------|
| **A / AAAA** | An IPv4 / IPv6 address | The core name → IP lookup |
| **CNAME** | Another name (an alias) | Point `www` at `app.cloudprovider.net` |
| **NS** | The authoritative name servers for a zone | Delegation down the hierarchy |
| **MX** | A mail server (with priority) | Email routing |
| **SOA** | Zone metadata (serial, refresh, TTLs) | Zone administration |
| **TXT** | Arbitrary text | Domain verification, SPF/DKIM |

The root and TLD tiers are themselves served by **anycast**: the same IP is announced from many
locations worldwide, and BGP routes each query to the nearest instance — which is how "13 root
servers" actually withstands global query volume and localized outages. And because record types like
`A` can return **multiple addresses** (rotated per response) or be steered by the resolver's location,
DNS doubles as a coarse **load-balancing and geo-routing** layer (a theme Part III's load-balancing
chapter develops).

### Caching and the TTL tradeoff

**Caching happens at every hop** — browser, OS, recursive resolver — and every DNS record carries a
**TTL (time to live)** telling caches how long they may keep it. The TTL is a direct dial with a
**fundamental tradeoff**:

| TTL | Failover speed | DNS load / latency | Risk |
|-----|----------------|--------------------|------|
| **Short** (e.g. 60 s) | Fast — clients pick up new IPs quickly | Higher — caches expire often, more queries | Little staleness risk |
| **Long** (e.g. 24 h) | Slow — clients keep hitting the old IP for hours | Lower — mostly served from cache | Stale entries during failover/migration |

- **Short TTL** → changes (a failover to a new IP) propagate fast, but every cache expires frequently,
  so you pay **more DNS queries and more resolution latency**. This is what you want for records that
  might need rapid failover.
- **Long TTL** → far less DNS load and faster average resolution (mostly cache hits), but when you
  *do* need to move (a server died, you're migrating), clients keep resolving to the **dead/old IP**
  until their caches expire — hours of stale routing you can't recall. Cutting a long TTL *just before*
  a planned migration (so caches are short-lived when you flip) is a standard operational move.

Crucially, **you cannot force-expire caches you don't control** — once a resolver caches your record
for its TTL, that's how long clients may keep the old answer. The TTL is a *promise you made in
advance*, which is why it's a leading operational lever.

**Put simply.** "A cached record is refetched once per TTL no matter how many clients ask for it, so
the TTL sets both how little upstream DNS traffic you generate and how long a stale answer can
outlive a failover."

| Symbol | What it is |
|--------|------------|
| `TTL` | Seconds a cache may keep the record before it must refetch |
| `R` | Query rate for that name arriving at one resolver, per second |
| upstream misses | `1 / TTL` per second — one refetch per TTL window, no matter how large `R` is |
| cache hit rate | `1 - 1/(R x TTL)` — the share of queries the cache answers by itself |
| stale window | Up to `TTL` seconds during which a client may still use the pre-failover IP |

**Walk one example.** One resolver fielding R = 500 queries/second for the name:

```
  TTL          queries served per upstream miss      hit rate        worst stale window
      60 s        500 x     60 =        30,000       99.99667%           1 minute
     300 s        500 x    300 =       150,000       99.99933%           5 minutes
   3,600 s        500 x  3,600 =     1,800,000       99.99994%           1 hour
  86,400 s        500 x 86,400 =    43,200,000       99.999998%         24 hours

  upstream load    1/60 = 0.0167 qps   vs   1/86,400 = 0.0000116 qps   -> 1,440x less
  failover cost      60 s of stale routing   vs   86,400 s of stale routing
```

**Why the tradeoff is less symmetric than the table above suggests.** Look at what each column does
as TTL grows: the hit rate is *already* 99.997% at 60 seconds and can only crawl the remaining
0.003% of the way to 100%, while the stale window grows linearly and without limit — 60 seconds
becomes a full day. The load axis saturates; the risk axis does not. At any serious query volume the
marginal DNS traffic you save by going from a 1-minute TTL to a 1-day TTL is a rounding error, and
what you buy with it is a 24-hour window in which a failover you already executed has not reached
your users. This is the arithmetic behind the standard operational move of cutting TTLs to 60 s a
day *before* a planned migration: you pre-pay a trivial load increase to shrink an untouchable
staleness window.

### DNS as an eventually-consistent hierarchical KV store

Conceptually DNS is a **distributed, hierarchical key-value store** — keys are domain names, values
are records — that is **eventually consistent**: an update at the authoritative server propagates
outward only as caches expire per their TTLs, so different clients can see different answers for a
while. That's the price of its massive scalability and availability; DNS trades strong consistency for
being globally cached and nearly always reachable.

### When DNS goes down

Because *everything* resolves through it, DNS is a classic **hidden single point of failure**: if a
service's authoritative DNS provider becomes unreachable, clients can't find the service **even though
the service itself is perfectly healthy** — the servers are up, but nobody can look up their address.
The canonical incident is the **2016 Dyn DDoS attack**: a massive botnet flooded the DNS provider
Dyn, and because Twitter, GitHub, Reddit, Spotify, Netflix and others relied on Dyn for authoritative
DNS, all of them went effectively dark for hours. The lessons: DNS is critical infrastructure, use
**multiple DNS providers** for redundancy, and recognize that a dependency everyone shares is a
correlated failure waiting to happen (a theme Part IV returns to).

---

## 1.5 APIs (Ch 5)

With reliable, secure, discoverable links in place, services still need an **agreed contract** for the
messages they exchange. Chapter 5 covers direct, synchronous, request-response APIs — in practice,
**HTTP + REST** — and the discipline of designing, versioning, and safely retrying them.

### Direct vs indirect communication

Two fundamental styles:

- **Direct communication** — the client sends a request straight to the server and (usually) waits for
  the response. This is **request-response**, embodied by HTTP and RPC. It's simple and immediate, but
  couples the two services: if the callee is down or slow, the caller feels it now.
- **Indirect communication** — the client sends a message to a **broker / message queue**, and the
  server consumes it later, decoupling the two in time and space (covered in Part III's messaging
  chapter). Neither has to be up at the same instant.

This chapter is about **direct, synchronous request-response** over HTTP. Within direct communication
there's a further spectrum of styles the book situates REST against:

- **RPC (remote procedure call)** — model the call as *invoking a function* on the remote service
  (`createOrder(cart)`), hiding the network behind what looks like a local call. **gRPC** (over HTTP/2,
  with Protocol Buffers) is the modern incarnation: compact binary payloads, streaming, and codegen'd
  stubs. The risk is the **leaky abstraction** — a "function call" that can be slow, fail, or be
  retried is *not* a local call, and pretending otherwise hides the distributed-systems reality.
- **REST** — model the domain as *resources* and use HTTP's uniform methods (below). More
  self-describing and cache-friendly than RPC; the web's default.
- **GraphQL** — let the *client* specify exactly which fields it wants in one query, avoiding
  over-/under-fetching across many REST round-trips, at the cost of caching and complexity.

The book's focus is REST over HTTP because it's the lingua franca, but the safety/idempotency and
evolution disciplines below apply to all of them.

### HTTP and its evolution

**HTTP** is the application-layer request-response protocol of the web: a request has a **method**, a
**URL/path**, **headers**, and an optional **body**; a response has a **status code**, headers, and a
body. Its evolution is one long war against **head-of-line (HOL) blocking**:

| Version | Transport | Concurrency model | Head-of-line blocking |
|---------|-----------|-------------------|-----------------------|
| **HTTP/1.1** | TCP | One request at a time per connection (keep-alive reuses the connection; pipelining rarely used). Browsers open **~6 parallel connections per origin** to fake concurrency. | **Application-level**: a slow response blocks the connection behind it. |
| **HTTP/2** | TCP | **Multiplexed streams**: many concurrent requests interleaved over **one** connection; binary framing; **HPACK** header compression; server push. | **Solves app-level HOL**, but still suffers **TCP-level HOL** — one lost TCP segment stalls *all* streams. |
| **HTTP/3** | **QUIC (UDP)** | Independent streams with per-stream sequencing (from QUIC). | **Eliminates transport HOL** — a lost packet stalls only its own stream. Faster (0/1-RTT) setup. |

- **HTTP/1.1 keep-alive** was the first big win: reuse one TCP connection for many requests, so you
  pay the TCP+TLS handshake once instead of per request. But a keep-alive connection still serves
  requests **serially** — response *N* must finish before *N+1* starts on that connection — so browsers
  work around it by opening a **pool of ~6 connections per origin** and spraying requests across them.
- **HTTP/2** multiplexes many logical **streams** over a single TCP connection, killing the app-level
  HOL blocking and the need for 6 connections. But because it still rides **one TCP connection**, a
  single lost segment forces TCP to withhold *all* subsequent bytes (from every stream) until the
  retransmit arrives — **TCP-level HOL blocking** it can't escape.
- **HTTP/3** moves onto **QUIC**, whose independent per-stream sequencing means a lost packet blocks
  only the stream that needed it, finally defeating HOL blocking end to end — plus QUIC's 0/1-RTT setup
  and connection migration.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    H1(["HTTP/1.1<br/>~6 TCP conns/origin<br/>serial per conn"]) -->|"multiplex<br/>1 conn"| H2(["HTTP/2 over TCP<br/>many streams<br/>but TCP-level HOL"])
    H2 -->|"move to<br/>QUIC/UDP"| H3(["HTTP/3 over QUIC<br/>independent streams<br/>no transport HOL"])

    class H1 lossN
    class H2 mathOp
    class H3 train
```

Caption: the three HTTP versions are one continuous attack on head-of-line blocking — HTTP/2 removes
it at the application layer, HTTP/3 removes the residual TCP-level HOL by switching the transport to
QUIC.

<!-- clip one-lost-packet-stops-every-answer -->

### Resources

**REST (Representational State Transfer)** models a service's domain as **resources** — nouns —
identified by **URIs** and manipulated through a uniform set of HTTP methods:

- A **collection** resource (`/orders`) and its **item** resources (`/orders/42`).
- State is transferred as a **representation**, typically **JSON**. `GET /orders/42` returns the JSON
  representation of order 42.
- Large collections need **pagination** (offset/limit, or a **cursor** for stable paging), **filtering**
  (`?status=shipped`), and **sorting** (`?sort=-created_at`) — all via query parameters, so the client
  asks for exactly the slice it needs rather than downloading everything.

On pagination specifically, the choice matters at scale: **offset/limit** (`?offset=2000&limit=20`) is
simple but degrades and *skips or repeats rows* when the underlying collection changes between pages
(a new insert shifts everyone's offset). **Cursor-based** pagination returns an opaque cursor pointing
at the last item seen (`?after=eyJpZCI6...`) and asks the database for "the next 20 after this key,"
which is both **stable under concurrent inserts** and efficient (an indexed key range, not a large
offset scan). Cursors are the right default for large, mutating collections.

The design goal is a **uniform, predictable interface**: once you know the resource model and the
method semantics, you can guess the API.

### Request methods — safety and idempotency

Methods map to **CRUD**, but the properties that actually matter operationally are **safety** and
**idempotency**, because they decide *what is safe to retry*:

| Method | CRUD | Safe? (no side effects) | Idempotent? (repeat = same effect) |
|--------|------|:-----------------------:|:----------------------------------:|
| `GET` | Read | ✓ | ✓ |
| `HEAD` | Read (headers) | ✓ | ✓ |
| `PUT` | Update/replace | ✗ | ✓ |
| `DELETE` | Delete | ✗ | ✓ |
| `POST` | Create | ✗ | ✗ |
| `PATCH` | Partial update | ✗ | ✗ (not guaranteed) |

- **Safe** = no observable side effect; purely read-only (`GET`, `HEAD`, `OPTIONS`). A crawler or a
  retry can call it freely.
- **Idempotent** = calling it **N times has the same effect as calling it once**. `PUT /orders/42
  {…}` sets order 42 to a specific state — doing it twice leaves the same state. `DELETE /orders/42`
  deletes it; a second `DELETE` finds it already gone (same end state). All safe methods are trivially
  idempotent.
- **`POST` is neither.** `POST /orders` **creates a new order each time** — retrying it after a lost
  response can create *two* orders. This is exactly the case that needs **idempotency keys** (below).

The payoff: **safe and idempotent requests can be retried freely** (network blip? just resend). A
**`POST` cannot** be blindly retried without risking duplicates — the single most important
distinction for building reliable clients.

### Status codes

HTTP responses carry a **3-digit status code** whose first digit is the class; the class tells a
client whether a retry could ever help:

| Class | Meaning | Examples | Retryable? |
|-------|---------|----------|------------|
| **2xx** | Success | 200 OK, 201 Created, 202 Accepted, 204 No Content | N/A (it worked) |
| **3xx** | Redirection | 301 Moved, 304 Not Modified | Follow the redirect |
| **4xx** | Client error | 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, **429 Too Many Requests** | **No** — the request is wrong; it'll fail again. **Except 429** (retry after backoff) |
| **5xx** | Server error | 500 Internal, 502 Bad Gateway, 503 Service Unavailable, 504 Gateway Timeout | **Often yes** — usually transient; retry with backoff *if idempotent* |

The rule of thumb: **don't retry 4xx** (you sent a bad request — retrying repeats the mistake), the
exception being **429** (you're rate-limited — back off and retry, honoring `Retry-After`); **do retry
5xx** (transient server trouble), but **only if the request is idempotent**, and **always with
exponential backoff** so you don't hammer a struggling server (a Part IV theme: retry storms).

### OpenAPI / IDLs — contract-first

An API is a contract, and contracts are best written down in a machine-readable **Interface Definition
Language (IDL)**: **OpenAPI (Swagger)** for REST, **Protocol Buffers** for gRPC. Benefits of
**contract-first** design:

- **Codegen** — generate server stubs, typed client SDKs, and request/response validators from the
  spec, so client and server can't drift apart.
- **Documentation** — the spec *is* the docs, always in sync.
- **Validation** — reject malformed requests automatically against the schema.

Writing the contract before the code forces you to design the interface deliberately rather than
letting it ooze out of the implementation.

### Evolution — changing an API without breaking clients

APIs live for years and must evolve while old clients keep working. The discipline splits changes into
two buckets:

- **Backward-compatible (safe) changes** — **adding** an optional field, a new endpoint, a new
  optional query parameter. Existing clients ignore what they don't understand (the **tolerant
  reader** / must-ignore-unknown-fields principle), so nothing breaks.
- **Breaking changes** — **removing** or **renaming** a field, changing a field's **type**, making an
  optional field **required**, or changing an endpoint's semantics. These break clients that relied on
  the old shape.

To ship breaking changes, you **version** the API:

- **URL versioning** — `/v1/orders`, `/v2/orders`. Explicit, cache-friendly, easy to route; the most
  common approach.
- **Header versioning** — `Accept: application/vnd.example.v2+json`. Keeps URLs stable but is less
  visible and harder to test by hand.

**Broken → fix — a compatibility break that passes every test.** Suppose v1 of an endpoint returns:

```json
// v1 response — clients read `name` and `email`
{ "id": 42, "name": "Ada Lovelace", "email": "ada@example.com" }
```

A well-meaning refactor "cleans up" the schema by **renaming** `name` to `full_name` and **removing**
`email` in favor of a nested object:

```json
// BROKEN change — every v1 client that reads `.name`/`.email` now gets null/undefined
{ "id": 42, "full_name": "Ada Lovelace", "contact": { "email": "ada@example.com" } }
```

Nothing in the *server's* test suite fails — the server is internally consistent — but every deployed
v1 client silently breaks, because the fields they read vanished. The **fix** is additive-only within
a version: **keep** `name` and `email`, **add** the new fields alongside, and if you truly must change
the shape, ship it as **v2** and run both:

```json
// SAFE change — old fields retained, new fields added; v1 clients unaffected
{ "id": 42, "name": "Ada Lovelace", "full_name": "Ada Lovelace",
  "email": "ada@example.com", "contact": { "email": "ada@example.com" } }
```

The discipline: **never break existing clients silently**; when you must break, introduce a new
version, run old and new **side by side**, **deprecate** the old with a timeline, and remove it only
after clients migrate. (This is the same forward/backward-compatibility problem DDIA covers for
data encoding — see the cross-link.)

### Idempotency — exactly-once processing without exactly-once delivery

The deepest idea in the chapter. In any system where the network can drop a response, the client
**can't tell** "the server never got my request" from "the server processed it but the ack was lost."
Its only recovery is to **retry** — which means the server may **receive the same request twice**.
This is **at-least-once delivery**, and it's the best a reliable client can do.

There are only three deliverable guarantees, and the strong-sounding one is a mirage:

| Guarantee | How | What can go wrong |
|-----------|-----|-------------------|
| **At-most-once** | Send, never retry | Message silently lost if the response is dropped |
| **At-least-once** | Retry until acked | Message may be **delivered twice** (duplicate) |
| **Exactly-once (delivery)** | — | **Impossible** over an unreliable network |

The consequence: **exactly-once *delivery* is impossible.** You can never guarantee a message is
delivered *exactly* once over an unreliable network, because guaranteeing "at least once" forces
retries and guaranteeing "at most once" forces giving up on lost messages — you can't have both. But
you **can** achieve **exactly-once *processing*** — the *effect* happens once even if the request
arrives many times — via **idempotency keys** and server-side dedup:

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    participant DB as Dedup store
    Note over C,S: POST is not idempotent — but an idempotency key makes processing exactly-once
    C->>S: POST /payments  Idempotency-Key: abc-123
    S->>DB: seen key abc-123?
    DB-->>S: no — first time
    S->>S: charge card, create payment
    S->>DB: store abc-123 → response(201, payment#35;42)
    S-->>C: 201 Created (payment#35;42)
    Note over C,S: response lost — client times out and retries
    C->>S: POST /payments  Idempotency-Key: abc-123 (retry)
    S->>DB: seen key abc-123?
    DB-->>S: yes — return stored response
    S-->>C: 201 Created (payment#35;42)  — no second charge
```

Caption: the client attaches a unique **idempotency key** per logical operation; the server records
each processed key with its response and, on a duplicate key, **returns the stored response instead of
re-executing** — so a retried `POST` charges the card **once**, not twice. Delivery was at-least-once
(two requests arrived); *processing* was exactly-once.

Mechanics that matter:

- The **client generates a unique key** (a UUID) for each *logical* operation and reuses that same key
  across all retries of that operation, sending it in an `Idempotency-Key` header.
- The **server stores** each key with the outcome/response. On a first sighting it executes and
  records; on a repeat it **short-circuits** and replays the stored response — no double effect.
- Storing-the-key and doing-the-work should be **atomic** (same transaction) so a crash between them
  can't leave a charge with no recorded key (or a key with no charge).
- Keys need a **retention window** (you can't remember every key forever) — long enough to outlast any
  realistic retry.

This is why **idempotency is a prerequisite for safe retries** everywhere in distributed systems, and
why it reappears in messaging (Part III) and in downstream-resiliency retries (Part IV).

---

## Beyond the book — TCP retransmission timing and QUIC

> **This section is not in Vitillo.** Everything above sits under a `## 1.x (Ch N)` heading and
> reports what that chapter says. What follows is the summarizer's addition: it is accurate and it is
> useful next to Part I, but Chapter 2 does not contain it. Chapter 2 §2.1 says only that "a timer
> fires on the sending side and the segment is retransmitted" — no estimator, no formula. And Chapter
> 2 §2.5 "Custom protocols" is a single page about **UDP**; **QUIC is never mentioned in it**, and
> HTTP/3 appears only in a footnote noting it is based on UDP. Read this as commentary, not as the
> author's.

### How TCP actually sizes the retransmission timer

The timer Vitillo mentions has a name and a formula — the **retransmission timeout (RTO)**, specified
in RFC 6298 and originally due to Jacobson and Karels. The idea in one sentence: *wait a bit longer
than this path's usual round trip, plus a margin for how jittery that round trip has been, and if the
retransmission also goes unanswered, double the wait every time.*

| Symbol | What it is |
|--------|------------|
| `SRTT` | Smoothed round-trip time: a running average of the RTTs actually measured on this connection |
| `RTTVAR` | How much recent RTTs bounced around — the jitter margin |
| `RTO` | `SRTT + 4 x RTTVAR`, the deadline for an ACK before the sender retransmits |
| doubling | Each successive retransmission of the *same* segment doubles the RTO (exponential backoff) |

**Walk one example.** Two paths sized by the same rule, then a run of failed retries:

```
  path             SRTT     RTTVAR    RTO = SRTT + 4 x RTTVAR
  datacenter LAN    20 ms     5 ms     20 +  20  =    40 ms
  satellite        600 ms    50 ms    600 + 200  =   800 ms

  exponential backoff, starting from a 200 ms RTO
    retry 1    wait   0.2 s     elapsed   0.2 s
    retry 2    wait   0.4 s     elapsed   0.6 s
    retry 3    wait   0.8 s     elapsed   1.4 s
    retry 4    wait   1.6 s     elapsed   3.0 s
    retry 5    wait   3.2 s     elapsed   6.2 s
    retry 6    wait   6.4 s     elapsed  12.6 s
    retry 7    wait  12.8 s     elapsed  25.4 s
```

**Why the `4 x RTTVAR` term exists.** Without it the RTO would sit right on top of the average RTT,
so roughly half of all ACKs would arrive *after* the timer fired and the sender would retransmit data
that was never lost — pouring extra traffic onto a path that is already the slow one. The variance
term buys headroom proportional to how unpredictable the path is: a steady LAN gets a tight 40 ms
deadline, a jittery satellite link gets 800 ms, and neither one fires spuriously. The doubling is the
other half of the same instinct — if the path is not answering, asking louder makes it worse.

**Fast retransmit and SACK beat the timer.** Waiting for the full RTO on every loss would be slow, so
TCP treats **three duplicate ACKs** (the receiver re-acknowledging the same sequence number because
later segments arrived but the gap wasn't filled) as an early loss signal and retransmits the missing
segment **immediately**. **Selective ACK (SACK)** lets the receiver name exactly which non-contiguous
ranges it already holds, so the sender retransmits *only* the truly missing segments instead of
everything after the gap.

The distinction matters for performance: a loss caught by **fast retransmit** costs roughly one RTT
and only halves the congestion window, whereas a loss that falls through to an **RTO timeout**
collapses the window and restarts slow start — an order of magnitude more expensive. This is why
bursty loss on a high-throughput connection is far worse than the same loss rate spread out.

### QUIC — the custom protocol Chapter 2's footnote points at

Chapter 2 explains that UDP exists to **bootstrap custom protocols** and footnotes that HTTP/3 is
built on UDP. **QUIC** is that custom protocol: a user-space transport that adds TCP-like reliability
back on top of UDP, and the transport under HTTP/3. Its three wins over TCP+TLS:

- **Faster setup.** QUIC folds the transport and TLS 1.3 handshakes together into **1 RTT** for a new
  connection, and **0 RTT** when resuming a prior session (the request goes out with the very first
  packet). This attacks exactly the cold-start penalty §2.2 describes.
- **No head-of-line blocking across streams.** QUIC multiplexes independent **streams** within one
  connection, each with its own sequence space, so a lost packet stalls **only the stream it belongs
  to**. TCP by contrast delivers one ordered byte stream, so a single lost segment stalls everything
  layered on that connection — the flaw HTTP/2 still inherits.
- **Connection migration.** A connection is identified by a **connection ID** rather than the
  IP/port 4-tuple, so it survives a client changing networks (Wi-Fi to cellular) without a new
  handshake.

For production-depth treatment see [backend/udp_and_quic/](../../../backend/udp_and_quic/udp_and_quic.md).

---

## Visual Intuition

### End-to-end: one HTTPS request, layer by layer

Every concept in Part I fires in sequence for a single `GET https://api.example.com/orders/42`. This
is the map that ties the five chapters together:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    U(["Client<br/>GET /orders/42"]) -->|"1. resolve name<br/>(Ch 4 DNS)"| D(["DNS → IP<br/>93.184.216.34"])
    D -->|"2. connect<br/>(Ch 2 TCP)"| T(["TCP handshake<br/>3-way · 1 RTT"])
    T -->|"3. secure<br/>(Ch 3 TLS)"| L(["TLS 1.3 handshake<br/>1 RTT"])
    L -->|"4. request<br/>(Ch 5 HTTP)"| H(["HTTP request<br/>over the stream"])
    H -->|"reliable ordered bytes"| Svc(["Service<br/>200 OK + JSON"])

    class U,Svc io
    class D req
    class T base
    class L frozen
    class H train
```

Caption: **DNS → TCP → TLS → HTTP**, in order, for a single request — roughly **2 RTT of setup**
(TCP 1 RTT + TLS 1.3 1 RTT) plus the DNS lookup before the first byte of the response. Reusing the
connection (keep-alive / HTTP/2 multiplexing) is what lets subsequent requests skip steps 2–3 and pay
only the round-trip for the request itself.

### The setup-cost ladder (why connection reuse matters)

```
Fresh HTTPS connection, cold cache:
  DNS lookup .............  ~1 RTT (or 0 if cached)
  TCP handshake ..........   1 RTT   ]
  TLS 1.3 handshake ......   1 RTT   ]-- ~2 RTT of pure setup
  HTTP request/response ..   1 RTT
                            -------
  total (cold) ..........   ~4 RTT before you hold the response

Warm keep-alive / HTTP/2 (connection already open):
  HTTP request/response ..   1 RTT   <-- setup amortized away
```

Caption: on a 50 ms RTT path, a cold HTTPS request spends ~200 ms in setup alone; reusing the
connection collapses that to a single ~50 ms round-trip. This is the concrete payoff of keep-alive,
connection pooling, HTTP/2 multiplexing, and QUIC's 0/1-RTT resumption — every one of them exists to
stop paying the setup ladder over and over.

---

## Key Concepts Glossary

- **Distributed system** — nodes cooperating over a network to accomplish a task, with no shared memory.
- **Scale out vs scale up** — add more machines vs use a bigger machine.
- **Service / interface / adapters** — a business capability, its API, and the connectors to the outside.
- **TCP/IP model** — four layers: link, internet (IP), transport (TCP/UDP), application (HTTP/DNS).
- **Encapsulation** — each layer wraps the payload above it in its own header.
- **IP** — best-effort host-to-host packet delivery; may lose/duplicate/reorder/corrupt.
- **MTU** — max packet size on a link (~1500 bytes Ethernet).
- **TCP** — reliable, ordered, connection-oriented byte-stream transport over IP.
- **Sequence number / ACK / retransmission** — TCP's reliability primitives (order, confirm, recover).
- **RTO (retransmission timeout)** — adaptive timer (smoothed RTT + variance) before assuming loss.
- **Fast retransmit / SACK** — resend on three duplicate ACKs; selectively resend only missing ranges.
- **RTT (round-trip time)** — time for a packet to reach the peer and its reply to return.
- **Three-way handshake** — SYN / SYN-ACK / ACK; 1 RTT of connection setup.
- **TIME_WAIT** — post-close state (2×MSL) on the active closer; can exhaust ephemeral ports.
- **CLOSE_WAIT** — passive-close state awaiting the app's `close()`; a pile of them is a code leak.
- **Flow control** — receiver-protecting; receive window (rwnd) bounds in-flight bytes; sliding window.
- **Congestion control** — network-protecting; congestion window (cwnd), slow start, AIMD.
- **Slow start** — cwnd starts small (~10 MSS) and doubles per RTT until loss/ssthresh.
- **AIMD** — additive increase (+1 MSS/RTT), multiplicative decrease (halve on loss); the sawtooth.
- **Bandwidth-delay product (BDP)** — bandwidth × RTT; data needed in flight to fill the pipe.
- **Throughput ≈ WindowSize / RTT** — why latency, not just bandwidth, caps TCP throughput.
- **Window scaling** — TCP option raising the 64 KB window ceiling for long fat pipes.
- **Long/fat/long-fat pipe** — high-RTT / high-bandwidth / both.
- **UDP** — connectionless, unreliable transport; a base for custom protocols.
- **QUIC** — UDP-based transport under HTTP/3; 0/1-RTT setup, per-stream sequencing, connection migration.
- **Head-of-line (HOL) blocking** — one stalled item blocking everything behind it.
- **TLS** — adds confidentiality, authentication, and integrity over TCP.
- **Symmetric vs asymmetric encryption** — one shared key (fast, bulk) vs key pair (slow, key exchange).
- **Forward secrecy** — ephemeral per-session keys so a later key leak can't decrypt past traffic.
- **Certificate / CA / chain of trust / trust store** — signed identity binding, verified up to a root CA.
- **Common Name / SAN** — the domain(s) a certificate is valid for.
- **Certificate expiry** — certs have an expiry date; forgetting to rotate causes total TLS outage.
- **MAC / HMAC / AEAD** — per-record integrity/authentication tag detecting tampering and bit-flips.
- **TLS 1.3 1-RTT / 0-RTT** — one round-trip handshake; zero on resumption (replay caveat).
- **Cipher suite** — the negotiated set of key-exchange, encryption, and integrity algorithms.
- **Record protocol** — post-handshake data split into individually AEAD-encrypted/authenticated records.
- **mTLS (mutual TLS)** — both sides present certificates; service-to-service authentication.
- **Revocation (CRL / OCSP / stapling)** — invalidating a cert before expiry; soft-fail weakness.
- **TLS termination** — offloading TLS crypto to an edge proxy/load balancer.
- **DNS** — hierarchical, cached, eventually-consistent name-to-IP key-value store.
- **Stub / recursive / root / TLD / authoritative resolver** — the DNS resolution chain.
- **A / AAAA / CNAME / NS / MX / SOA / TXT records** — DNS record types (address, alias, delegation, mail, zone, text).
- **Anycast** — one IP announced from many locations; BGP routes to the nearest (root/TLD servers, CDNs).
- **TTL** — how long a DNS record may be cached; the failover-speed vs load tradeoff.
- **RPC / gRPC / GraphQL** — function-call, binary-Protobuf-over-HTTP/2, and client-shaped-query API styles.
- **Cursor pagination** — opaque key-based paging, stable under inserts, vs fragile offset/limit.
- **REST / resource / URI / representation** — modeling a domain as addressable nouns with JSON state.
- **Safe method** — no side effects (GET, HEAD); freely retryable.
- **Idempotent method** — N calls = 1 call's effect (GET, PUT, DELETE); POST/PATCH are not.
- **Status code classes** — 2xx success, 3xx redirect, 4xx client error, 5xx server error.
- **Keep-alive** — reusing one TCP connection for many HTTP requests.
- **HTTP/1.1 / HTTP/2 / HTTP/3** — serial-per-conn / multiplexed-over-TCP / multiplexed-over-QUIC.
- **OpenAPI / Protobuf (IDL)** — machine-readable API contracts enabling codegen and validation.
- **Backward-compatible change** — additive change old clients tolerate; vs a breaking change.
- **API versioning** — URL (`/v1/`) vs header versioning to ship breaking changes.
- **At-least-once delivery** — retries may duplicate a request; the realistic delivery guarantee.
- **Exactly-once delivery (impossible) vs exactly-once processing (achievable)** — the idempotency payoff.
- **Idempotency key** — a per-operation unique key + server-side dedup for exactly-once processing.

---

## Tradeoffs & Decision Tables

**TCP vs UDP vs QUIC**

| Property | TCP | UDP | QUIC (HTTP/3) |
|----------|-----|-----|---------------|
| Reliability / ordering | Yes (built-in) | No (DIY) | Yes, per-stream |
| Handshake setup | 1 RTT (+TLS) | 0 (connectionless) | 1 RTT new, 0 RTT resume (TLS folded in) |
| Head-of-line blocking | Yes (one ordered stream) | N/A | No (independent streams) |
| Congestion control | Yes | No (DIY) | Yes |
| Connection migration | No (tied to 4-tuple) | N/A | Yes (connection ID) |
| Best for | General reliable request-response | Real-time media, DNS, custom | Modern web, high-latency/mobile |

**Flow control vs congestion control** (constantly confused)

| | Flow control | Congestion control |
|-|--------------|--------------------|
| Protects | The **receiver** (its buffers) | The **network** (shared routers/links) |
| Signal | Advertised receive window (rwnd) | Packet loss / delay → cwnd |
| Mechanism | Sliding window ≤ rwnd | Slow start + AIMD; effective = min(cwnd, rwnd) |

**HTTP method retry-safety**

| Method | Safe | Idempotent | Retry after timeout? |
|--------|:----:|:----------:|----------------------|
| GET / HEAD | ✓ | ✓ | Yes, freely |
| PUT / DELETE | ✗ | ✓ | Yes (same end state) |
| POST | ✗ | ✗ | Only with an idempotency key |
| PATCH | ✗ | ✗ (usually) | Only with an idempotency key |

**DNS TTL**

| | Short TTL | Long TTL |
|-|-----------|----------|
| Failover / change propagation | Fast | Slow (stale until expiry) |
| DNS query load & latency | Higher | Lower (more cache hits) |
| Use when | Records that may fail over | Stable records; drop TTL before a planned migration |

---

## Common Pitfalls / War Stories

- **Ephemeral-port exhaustion from TIME_WAIT.** A service that opens a *new* connection per outbound
  call (no pooling) piles up `TIME_WAIT` sockets faster than the 60 s timer drains them, exhausts the
  ~28k–64k ephemeral ports, and new connections fail with "cannot assign requested address" — while
  CPU and memory look fine. Fix: **connection pooling / keep-alive**; reuse connections instead of
  shrinking the timer.
- **Leaked CLOSE_WAIT sockets.** A growing count of `CLOSE_WAIT` sockets means the application received
  the peer's `FIN` but never called `close()` — a file-descriptor leak that eventually hits the FD
  limit and stops accepting connections. It's a code bug, not a tuning problem.
- **"We bought more bandwidth and it didn't get faster."** On a high-RTT path, throughput is capped by
  `WindowSize / RTT`, not the link rate. A 64 KB window on a 30 ms RTT path tops out at ~17 Mbps no
  matter how fat the pipe. Fix: enable **window scaling** (and remember slow start needs several RTTs
  to ramp).
- **Expired TLS certificate = instant total outage.** Nothing deployed, no code changed — a cert hit
  its expiry date at midnight and every handshake now fails. Fix: automate rotation (ACME / Let's
  Encrypt / cert-manager) and **alert 30 days before expiry**; treat cert expiry as a monitored SLO.
- **Retrying non-idempotent POSTs and double-charging.** A client times out, retries the `POST
  /payments`, and creates a second charge because `POST` isn't idempotent. Fix: **idempotency keys**
  with server-side dedup so processing is exactly-once even though delivery is at-least-once.
- **Retrying 4xx.** Retrying a `400`/`404`/`401` just repeats a request that is *wrong*; it will fail
  identically and waste the callee's capacity. Retry only transient **5xx** (and **429** with
  backoff), and only when the method is idempotent.
- **Long DNS TTL during an incident.** You fail over to a new IP, but a 24 h TTL means clients keep
  resolving to the dead server for hours and you can't recall the cached answer. Fix: keep TTLs short
  for records that may fail over, or **lower the TTL in advance** of a planned migration.
- **DNS as a hidden single point of failure.** A single authoritative DNS provider going down (the
  2016 Dyn attack) takes your service dark even though your servers are healthy. Fix: **multiple DNS
  providers**; recognize shared dependencies as correlated-failure risks.
- **0-RTT replay.** Sending a non-idempotent request as TLS 1.3 0-RTT early data lets an attacker
  replay it (double-submit). Fix: allow 0-RTT only for **idempotent** requests.
- **Breaking an API by making a field required.** Turning an optional field required, or removing one,
  breaks every client that didn't send/expect it. Fix: additive-only changes for compatibility; ship
  breaking changes under a **new version** and run old + new side by side.
- **HTTP/2 over a lossy path underperforming.** Multiplexing many streams over one TCP connection means
  a single lost segment stalls *all* streams (TCP-level HOL). On lossy/mobile networks, **HTTP/3
  (QUIC)** — independent streams — is the fix.

---

## Real-World Systems Referenced

TCP/IP and UDP (the internet protocol suite); **QUIC / HTTP/3** (Google-originated, now the web
standard); **TLS 1.2 / TLS 1.3** and **AES-GCM / ECDHE**; **Let's Encrypt / ACME** and
**cert-manager** for certificate automation; **DNS** with recursive resolvers such as Google Public
DNS (`8.8.8.8`); the **2016 Dyn DDoS** incident (Twitter, GitHub, Reddit, Spotify, Netflix outage);
**HTTP/1.1, HTTP/2 (HPACK), HTTP/3**; **REST** and **JSON**; **OpenAPI/Swagger** and **Protocol
Buffers / gRPC** as IDLs; browser connection-pool limits (~6 per origin); Stripe-style
**idempotency keys** for payment APIs.

---

## Summary

Part I builds the communication stack a distributed system stands on, one guarantee per chapter.
**IP** offers only best-effort host-to-host delivery — packets may be lost, duplicated, reordered, or
corrupted — and everything above it is a guarantee added back. **TCP** (Ch 2) turns that into a
reliable, ordered byte stream with sequence numbers, ACKs, and retransmission; it sets up connections
with a **1-RTT three-way handshake**, protects the receiver with **flow control** (receive window) and
the network with **congestion control** (slow start + AIMD). Its defining constraint —
**throughput ≈ WindowSize / RTT** — means latency, not bandwidth, caps a connection's speed, and its
`TIME_WAIT` sockets can exhaust ephemeral ports under connection churn. **UDP** and **QUIC** exist to
escape TCP's handshake/slow-start tax and its head-of-line blocking. **TLS** (Ch 3) makes the link
private, authenticated, and tamper-evident by bootstrapping fast symmetric encryption with slow
asymmetric key exchange, verifying a **certificate chain to a root CA**, and MAC-protecting each
record; **TLS 1.3 does this in 1 RTT** (0 on resumption), and forgetting to rotate a certificate is a
classic total outage. **DNS** (Ch 4) is the eventually-consistent, hierarchical, cached name-to-IP
store whose **TTL** trades failover speed against load, and whose centrality makes it a hidden single
point of failure. **HTTP APIs** (Ch 5) are the request-response contract: **safe vs idempotent**
methods decide what's retryable, status-code classes decide whether a retry can help, HTTP/1.1 → 2 → 3
is a war on head-of-line blocking, APIs must evolve backward-compatibly and be versioned for breaking
changes, and — the deepest idea — **exactly-once delivery is impossible but exactly-once processing is
achievable** via **idempotency keys** and server-side dedup. Everything the rest of the book does
assumes these fundamentals hold.

---

## Interview Questions

**Q: Why does a service that opens many short-lived connections eventually fail with "cannot assign requested address"?**
**Short:** Ephemeral port exhaustion: closed sockets sit in TIME_WAIT for about 60s, and if new connections open faster than that drains, the port pool runs out.

It has exhausted its ephemeral ports because thousands of sockets are stuck in TIME_WAIT. The endpoint that actively closes a TCP connection holds the socket in TIME_WAIT for 2×MSL (commonly 60 s on Linux) to let stray segments die and guarantee the final ACK; each such socket ties up an ephemeral port from the ~28k–64k range. If new connections open faster than the old ones drain, the port pool runs dry. The fix is connection pooling / keep-alive to stop opening so many connections — not blindly shrinking the timer.

**Q: Why does latency limit TCP throughput even on a very fast link?**
**Short:** Throughput is capped at WindowSize/RTT, since the sender can have only one window of unacked data in flight before waiting a round-trip for ACKs.

Because throughput is bounded by WindowSize / RTT — the sender can only have one window of unacknowledged data in flight before it must wait a full round-trip for ACKs. On a 30 ms RTT path a 64 KB window tops out at about 17 Mbps regardless of whether the link is 100 Mbps or 10 Gbps, since the pipe sits idle waiting for ACKs. Filling a high bandwidth-delay-product ("long fat") pipe requires a much larger window, which is why TCP window scaling exists.

**Q: A service that was healthy went completely down at midnight with no deploy — what's the classic cause?**
**Short:** An expired TLS certificate — every handshake fails from the moment it lapses, so a timer takes the service down with no change to code or servers.

An expired TLS certificate. Certificates carry an expiry date, and when one lapses, every TLS handshake fails and the service is totally unreachable even though the servers and code are fine — the failure is triggered by a timer, not a change. The remedy is to automate certificate rotation (ACME / Let's Encrypt / cert-manager) and alert well before expiry (e.g. 30 days out), treating "days to cert expiry" as a monitored metric.

**Q: What is the DNS TTL tradeoff?**
**Short:** A short TTL enables fast failover and propagation at the cost of more queries, while a long TTL cuts load but leaves clients using stale IPs longer.

A short TTL gives fast failover and change propagation but generates more DNS queries and latency, while a long TTL reduces load via cache hits but leaves clients resolving to stale/dead IPs until their caches expire. You cannot force-expire caches you don't control, so the TTL is a promise made in advance. A common operational move is to lower a long TTL shortly before a planned migration so caches are short-lived when you flip the record.

**Q: How do idempotency keys give exactly-once processing when delivery is only at-least-once?**
**Short:** The client reuses one key across retries and the server, on seeing a key it already processed, returns the stored response instead of re-executing the work.

The client attaches a unique key per logical operation and reuses it across retries; the server records each processed key with its response and, on seeing a duplicate key, returns the stored response instead of re-executing. So even if a POST arrives twice (because a lost response triggered a retry), the effect — like charging a card — happens exactly once. Storing the key and doing the work should be atomic so a crash can't leave one without the other.

**Q: What is the difference between a safe and an idempotent HTTP method, and why does it matter for retries?**
**Short:** A safe method like GET has no side effects; an idempotent one like PUT gives the same result on repeat, so only those can be retried freely, unlike POST.

A safe method has no side effects (GET, HEAD) so it's purely read-only; an idempotent method produces the same result whether called once or many times (GET, PUT, DELETE). All safe methods are idempotent, but PUT and DELETE are idempotent without being safe. It matters because safe and idempotent requests can be retried freely after a timeout, whereas POST is neither — retrying it can create duplicate resources, so it needs an idempotency key.

**Q: Why is exactly-once delivery impossible over an unreliable network?**
**Short:** A sender can't tell a lost message from a lost acknowledgment, so its only option is to retry, which risks delivering the message twice.

Because a sender can never distinguish "the message was lost" from "the message arrived but the acknowledgment was lost," so its only recovery is to retry — which can deliver the message twice (at-least-once). Guaranteeing "at most once" instead means giving up on lost messages, and you can't have both simultaneously. What is achievable is exactly-once processing: make the effect idempotent via dedup so duplicates are harmless even though delivery duplicates them.

**Q: Walk through the TCP three-way handshake and its cost.**
**Short:** Client sends SYN, server replies SYN-ACK, client sends ACK; data can piggyback on that ACK, costing one round-trip before the first byte is processed.

The client sends SYN with an initial sequence number, the server replies SYN-ACK (acknowledging the client's SYN and sending its own), and the client sends ACK — after which both are ESTABLISHED and data flows. The client can piggyback its first data on that third packet, so the effective setup cost is one round-trip before the first request byte is processed. This fixed 1-RTT tax per new connection is why keep-alive and connection pooling matter, and why QUIC folds setup into fewer round-trips.

**Q: What's the difference between flow control and congestion control in TCP?**
**Short:** Flow control uses the receiver's advertised window to protect the receiver from overload; congestion control uses cwnd to protect the shared network.

Flow control protects the receiver from being overwhelmed, using the receiver's advertised receive window (rwnd) to bound how many unacknowledged bytes the sender may have in flight. Congestion control protects the shared network, using the sender-side congestion window (cwnd) governed by slow start and AIMD to avoid overloading routers. The sender is limited by min(cwnd, rwnd); people confuse them because both throttle the sender, but one guards the endpoint and the other guards the path.

**Q: How do slow start and AIMD shape a TCP connection's sending rate?**
**Short:** Slow start doubles cwnd each RTT until a threshold or loss, then congestion avoidance adds about 1 MSS per RTT and halves cwnd on loss, forming a sawtooth.

Slow start begins with a small congestion window (~10 MSS today) and doubles it every RTT — exponential growth — until it hits a threshold or a loss. Then congestion avoidance takes over with AIMD: additive increase of about 1 MSS per RTT, and multiplicative decrease (halving cwnd) on each loss, producing the classic sawtooth. A loss detected by timeout is treated as severe, collapsing cwnd back to 1 and restarting slow start, which is why lossy paths underperform their raw capacity.

**Q: Why does TLS use both asymmetric and symmetric encryption instead of just one?**
**Short:** Asymmetric crypto solves key exchange between strangers but is slow, so TLS uses it only to set up a symmetric session key, then encrypts traffic with fast AES.

Because the two have opposite strengths, and TLS wants both. Asymmetric (public/private key) crypto solves key distribution — letting two strangers agree on a secret without a pre-shared key — but is far too slow for bulk data; symmetric crypto (AES) is very fast but needs both sides to already share a key. TLS uses asymmetric crypto only during the handshake to establish a symmetric session key, then encrypts all traffic symmetrically, getting secure key exchange and fast bulk encryption at once.

**Q: What is forward secrecy and how does TLS provide it?**
**Short:** Forward secrecy means a leaked long-term key can't decrypt past traffic; TLS achieves it with ephemeral ECDHE keys generated fresh per session and discarded.

Forward secrecy means that compromising the server's long-term private key in the future cannot decrypt traffic captured in the past. TLS achieves it with ephemeral key exchange (ECDHE): a fresh key pair is generated for each session and discarded afterward, so the session key can't be reconstructed later even if the long-term key leaks. Without it, an attacker who recorded your encrypted traffic today could decrypt it all after stealing the private key later.

**Q: How many round-trips does the TLS 1.3 handshake take, and what's the 0-RTT caveat?**
**Short:** TLS 1.3 completes in one round-trip, and 0-RTT resumption sends data with the first packet, but that early data is replayable so must stay idempotent-only.

TLS 1.3 completes in one round-trip because the client includes its key share in the first ClientHello, letting the server respond with everything needed to derive the session key (TLS 1.2 needed two). On resumption, TLS 1.3 supports 0-RTT, sending application data with the very first packet. The caveat is that 0-RTT early data is replayable by an attacker, so it must be used only for idempotent requests, never for operations like a payment.

**Q: Walk through DNS resolution from a cold cache.**
**Short:** Stub resolver to recursive resolver, then root server to TLD server to authoritative server, which returns the A record; the recursive resolver caches it for its TTL.

The OS stub resolver asks a recursive resolver, which on a cache miss queries a root name server (which points to the TLD servers for, say, .com), then the .com TLD server (which points to the authoritative server for the domain), then the authoritative server, which returns the A record IP. The recursive resolver caches the answer per its TTL and returns it. On a warm cache the whole walk collapses to a single cached lookup, which is why DNS is usually instant.

**Q: Why is DNS a common hidden single point of failure?**
**Short:** Every request first resolves a name through DNS, so an unreachable DNS provider takes down healthy services, as the 2016 Dyn attack showed.

Because every request first resolves a name through DNS, so if a service's authoritative DNS provider becomes unreachable, clients can't find the service even though its servers are perfectly healthy. The 2016 Dyn DDoS attack demonstrated this: flooding one DNS provider took Twitter, GitHub, Reddit, and others dark simultaneously. Mitigations include using multiple DNS providers for redundancy and recognizing shared dependencies as correlated-failure risks.

**Q: In what sense is DNS an eventually-consistent key-value store?**
**Short:** DNS maps names to records but caches at every hop, so a record change propagates only as caches expire per TTL, leaving clients briefly inconsistent.

DNS maps keys (domain names) to values (records) but is cached at every hop, so a changed record only propagates as caches expire per their TTLs. That means different clients can see different answers for a while, and record changes are never instantaneous. It trades strong consistency for enormous scalability and availability. This is why record changes aren't instantaneous and why TTL directly governs how quickly the world converges on the new value.

**Q: Which HTTP status codes are safe to retry, and which aren't?**
**Short:** Retry transient 5xx errors and 429 with backoff on idempotent requests; never retry other 4xx codes, since those mean the request itself was wrong.

Retry transient 5xx server errors (500, 502, 503, 504) with exponential backoff, and retry 429 (Too Many Requests) after honoring Retry-After — but only when the request is idempotent. Do not retry other 4xx codes (400, 401, 403, 404): they indicate the request itself is wrong, so retrying repeats the same failure and wastes the callee's capacity. The first digit tells you the class; 4xx (except 429) is the client's fault and won't improve on retry.

**Q: How do HTTP/2 and HTTP/3 differ in handling head-of-line blocking?**
**Short:** HTTP/2 still suffers TCP-level head-of-line blocking from one lost segment; HTTP/3's QUIC avoids it via independent per-stream sequencing over UDP.

HTTP/2 removes application-level HOL blocking by multiplexing streams, but still suffers TCP-level HOL blocking. Because TCP is one ordered byte stream, a single lost segment stalls every multiplexed stream until it's retransmitted. HTTP/3 runs over QUIC (on UDP), whose independent per-stream sequencing means a lost packet stalls only its own stream. So on lossy or mobile networks HTTP/3 avoids the transport HOL blocking that still limits HTTP/2.

**Q: What does keep-alive fix in HTTP/1.1, and what limitation remains?**
**Short:** Keep-alive reuses one TCP connection across requests, avoiding repeated handshakes, but requests on that connection still serve serially, one at a time.

Keep-alive reuses one TCP connection for multiple requests, so you pay the TCP (and TLS) handshake once instead of per request. The remaining limitation is that a keep-alive connection still serves requests serially — one response must finish before the next begins on that connection — so browsers open a pool of about six connections per origin to fake concurrency. HTTP/2's multiplexing is what finally removed the need for those parallel connections.

**Q: What changes to a REST API are backward-compatible, and how do you ship a breaking change?**
**Short:** Additive changes like new optional fields or endpoints are backward-compatible; breaking changes ship under a new version run alongside the old one.

Backward-compatible (additive) changes — adding an optional field, a new endpoint, or a new optional parameter — are safe because tolerant-reader clients ignore what they don't understand. Breaking changes — removing or renaming a field, changing its type, or making an optional field required — break existing clients. You ship those under a new version (URL versioning like /v2/ or header versioning), run old and new side by side, deprecate the old with a timeline, and remove it only after clients migrate.

**Q: What do UDP and QUIC give you that plain TCP doesn't, and when would you choose them?**
**Short:** UDP is bare and connectionless for building custom reliability; QUIC adds reliability, independent streams, and folded-in TLS with 1-RTT setup over UDP.

UDP is a bare connectionless transport with no handshake, ordering, or congestion control, so you build exactly the reliability you need. That suits real-time media, DNS, or custom protocols where TCP's setup tax and strict ordering hurt. QUIC, built on UDP and used by HTTP/3, adds back reliability with independent streams (no cross-stream HOL blocking), folds in TLS for a 1-RTT (or 0-RTT resumed) setup, and supports connection migration — making it strong for modern, mobile, high-latency web traffic.

**Q: What are Vitillo's four reasons for building a distributed system, and what do they cost?**
**Short:** Vitillo gives four: some applications are inherently distributed (the web), high availability (Dropbox), workloads too big for one node (Google), and latency physics (Netflix).

Vitillo gives four, each with a named example. Some applications are **inherently distributed** — the web is one, and there was never a single-node alternative to pick instead. Some need **high availability** and resilience to single-node failures, like Dropbox replicating your data across nodes. Some face **workloads too big to fit on one node**, no matter how powerful, like Google's tens of thousands of search requests per second. And some have **performance requirements physically impossible on a single node**, like Netflix streaming high-resolution video from a datacenter near you. What every one of them costs is the same: you accept an unreliable network as the only channel between nodes — messages can be lost, delayed, duplicated, or reordered, and you can't tell a slow node from a dead one. The first reason is the one people forget, because it isn't a design decision at all; the other three are, and where none of them applies a single machine is simpler.

**Q: What does IP guarantee, and what does TCP add on top?**
**Short:** IP guarantees only best-effort, unordered host-to-host delivery; TCP adds ordering, retransmission, flow control, and congestion control on top of it.

IP guarantees only best-effort host-to-host delivery: packets are routed by address but may be lost, duplicated, reordered, or corrupted, and are capped at the link MTU (~1500 bytes on Ethernet). TCP adds a reliable, ordered, process-to-process byte stream using sequence numbers (order and dedup), positive ACKs plus retransmission on timeout (recover losses), flow control (protect the receiver), and congestion control (protect the network). Everything TCP provides is a guarantee it had to build back on top of IP's unreliability.

**Q: Why is a loss detected by fast retransmit much cheaper than one detected by an RTO timeout?**
**Short:** Fast retransmit resends within about one RTT and only halves cwnd, while an RTO timeout collapses cwnd to 1 MSS and restarts slow start, costing far more.

A loss caught by three duplicate ACKs triggers fast retransmit, which resends the missing segment within about one RTT and only halves the congestion window, so the connection keeps most of its speed. A loss that falls through to the retransmission-timeout (RTO) instead is read as severe congestion: cwnd collapses all the way to 1 MSS and slow start restarts, costing many RTTs to recover. This is why bursty loss is far more damaging to throughput than the same loss rate spread evenly, and why SACK — which lets the sender resend only the truly missing ranges — matters.

**Q: Why is offset/limit pagination a poor default for large, mutating collections, and what's better?**
**Short:** Offset/limit shifts under concurrent inserts and deletes, causing skipped or duplicated rows; cursor-based pagination stays stable by keying off the last item seen.

Because offset/limit re-scans from the start each page and, when rows are inserted or deleted between requests, shifts every subsequent offset — so clients skip or duplicate rows and deep offsets get slow. Cursor-based pagination instead returns an opaque cursor pointing at the last item seen and fetches "the next N after this key," which maps to an efficient indexed key-range scan and is stable under concurrent inserts. Cursors are the right default for large collections that change while being paged.

**Q: What is the leaky-abstraction risk in RPC-style APIs like gRPC?**
**Short:** RPC disguises a remote call as a local function call, hiding that it can be slow, fail, time out, or be retried and duplicated unlike a true local call.

RPC frames a remote call as if it were a local function invocation, which hides that the call can be slow, fail, time out, or be retried and duplicated — none of which a local call does. Treating it as local leads to missing timeouts, no retry/idempotency handling, and surprise latency when the network or callee misbehaves. gRPC's benefits (binary Protobuf payloads, HTTP/2 streaming, generated stubs) are real, but you must still design for partial failure exactly as you would with REST.

**Q: What is head-of-line blocking, and where does it appear across the stack?**
**Short:** Head-of-line blocking is one stalled item blocking everything behind it, appearing in HTTP/1.1 and HTTP/2's TCP layer, and eliminated by HTTP/3's QUIC.

Head-of-line blocking is when one stalled item blocks everything queued behind it. It appears in HTTP/1.1 at the application layer (a slow response blocks the connection, so browsers open ~6 connections per origin), in HTTP/2 at the transport layer (one lost TCP segment stalls all multiplexed streams because TCP is a single ordered stream), and is finally eliminated in HTTP/3 by QUIC's independent per-stream sequencing, where a lost packet stalls only its own stream. Recognizing which layer the blocking lives at tells you which fix applies.

---

## Cross-links in this repo

- [backend/tcp_ip_deep_dive/ — TCP internals, handshake, TIME_WAIT, congestion control in depth](../../../backend/tcp_ip_deep_dive/tcp_ip_deep_dive.md)
- [backend/udp_and_quic/ — UDP, QUIC, and HTTP/3 mechanics](../../../backend/udp_and_quic/udp_and_quic.md)
- [backend/http_protocols/ — HTTP/1.1 vs 2 vs 3, keep-alive, multiplexing, HOL blocking](../../../backend/http_protocols/http_protocols.md)
- [backend/rest_api_design/ — REST resources, methods, versioning, idempotency keys](../../../backend/rest_api_design/rest_api_design.md)
- [hld/api_design/ — API design at system-design scope](../../../hld/api_design/api_design.md)
- [cs_fundamentals/networking_fundamentals/ — the layered network stack and IP fundamentals](../../../cs_fundamentals/networking_fundamentals/networking_fundamentals.md)
- [cs_fundamentals/cryptography_fundamentals/ — symmetric/asymmetric crypto, certificates, HMAC](../../../cs_fundamentals/cryptography_fundamentals/cryptography_fundamentals.md)
- [book/DDIA Ch 4 — Encoding and Evolution (backward/forward-compatible schema changes)](../../designing_data_intensive_applications/04_encoding_and_evolution/04_encoding_and_evolution.md)
- Next in this book: Part II — Coordination (`../02_coordination/02_coordination.md`) — consensus, replication, and time, all of which assume the reliable, secure links built here.

## Further Reading

- Vitillo, *Understanding Distributed Systems* (2nd ed.), Part I (Ch 1–5) — the source text.
- RFC 9293 (TCP), RFC 7323 (TCP window scaling and timestamps) — the reliability and window mechanics.
- RFC 9000 (QUIC), RFC 9114 (HTTP/3) — the QUIC transport and HTTP/3 mapping.
- RFC 8446 (TLS 1.3) — the 1-RTT / 0-RTT handshake and forward secrecy.
- RFC 1034 / 1035 (DNS concepts and specification) — the naming hierarchy and record model.
- RFC 9110 / 9111 (HTTP semantics and caching) — methods, status codes, safety, idempotency.
- Jacobson, "Congestion Avoidance and Control," 1988 — the origin of slow start and AIMD.
