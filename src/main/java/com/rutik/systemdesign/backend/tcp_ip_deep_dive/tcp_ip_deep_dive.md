# TCP/IP Deep Dive

## 1. Concept Overview

TCP (Transmission Control Protocol) is the foundation of reliable communication on the internet. It provides ordered, error-checked delivery of a stream of bytes between applications running on hosts in an IP network. Every HTTP request, database query, and gRPC call rides on TCP. Understanding TCP internals — handshakes, flow control, congestion control, connection state management — is essential for diagnosing latency problems, tuning servers under high connection rates, and understanding why services misbehave under load.

This module covers TCP deeply: the complete state machine, flow and congestion control algorithms, TIME_WAIT implications for servers, socket-level tuning parameters, and Nagle's algorithm — a silent killer of low-latency applications.

---

## 2. Intuition

> **One-line analogy**: TCP is a reliable pipe built on top of an unreliable postal service (IP). It guarantees that all letters arrive, in order, exactly once — by numbering every letter, requiring acknowledgment, and retransmitting if none arrives.

**Mental model**: TCP is a sliding window protocol. The sender maintains a window of bytes that can be "in flight" (sent but not acknowledged). The receiver's window (rwnd) limits how fast the sender can push data. The congestion window (cwnd) limits how fast the network can absorb data. At most min(rwnd, cwnd) bytes may be in flight at one time.

**Why it matters**: TIME_WAIT sockets accumulate on busy servers and can exhaust ephemeral ports. Nagle's algorithm batches small writes, and when the peer also uses delayed ACK this pairing adds ~40ms of latency to request-response protocols unless Nagle is disabled. Congestion control algorithms determine throughput over long-distance or lossy links. Getting these wrong causes production latency spikes and connection failures.

**Key insight**: TCP was specified in 1981 (RFC 793, rewritten as RFC 9293 in 2022) for reliability on unreliable networks. Its defaults (port range, socket backlog, TIME_WAIT duration) were set for servers handling hundreds of connections. Modern servers handle hundreds of thousands — you must tune the kernel.

---

## 3. Core Principles

- **Reliability**: Sequence numbers + acknowledgments ensure ordered, exactly-once delivery.
- **Flow control**: Receiver advertises rwnd (receive window) to prevent sender from overwhelming it.
- **Congestion control**: Sender maintains cwnd to avoid overwhelming the network; adjusts based on loss signals.
- **Connection-oriented**: Explicit setup (3-way handshake) and teardown (4-way close or RST).
- **Full-duplex**: Both sides can send and receive simultaneously.
- **Byte stream**: No message boundaries — application must delimit messages (e.g., HTTP Content-Length header).

---

## 4. Types / Architectures / Strategies

### 4.1 TCP Header Fields

| Field | Size | Purpose |
|-------|------|---------|
| Source Port | 16 bit | Sender's port |
| Destination Port | 16 bit | Receiver's port |
| Sequence Number | 32 bit | Position of first byte in this segment |
| Acknowledgment Number | 32 bit | Next byte receiver expects |
| Data Offset | 4 bit | Header length in 32-bit words |
| Control Bits (Flags) | 8 bit | CWR, ECE, URG, ACK, PSH, RST, SYN, FIN (RFC 9293; 4 further bits are Reserved) |
| Window Size | 16 bit | Receiver's available buffer (rwnd) |
| Checksum | 16 bit | Error detection |
| Urgent Pointer | 16 bit | Out-of-band data offset |

### 4.2 Congestion Control Algorithms

| Algorithm | Loss Signal | Behavior | Use Case |
|-----------|------------|----------|----------|
| TCP Reno | Packet loss | Additive increase / multiplicative decrease | Default on many older systems |
| TCP CUBIC | Packet loss | Cubic function for cwnd growth | Linux default since kernel 2.6.19 |
| TCP BBR (v1, mainline Linux `tcp_bbr`) | Bandwidth + RTT; no direct reaction to loss | Model-based, probes BDP | Google, high-latency/high-BDP links |
| BBRv3 (`draft-ietf-ccwg-bbr-06`, Experimental) | Bandwidth + RTT, plus loss above 2% per round trip and ECN CE marks | Model-based, caps inflight when loss or CE marks appear | Specified by Google and Meta authors; on Linux, a kernel built from the `google/bbr` v3 branch |
| QUIC | Packet loss + ECN | Per-connection CC (NewReno-style by default, RFC 9002); per-stream flow control | HTTP/3 |

BBR versions differ in behavior, not only in name. The mainline Linux `tcp_bbr` module is BBRv1, whose source states that "the core algorithm does not react directly to packet losses". The IETF CCWG draft `draft-ietf-ccwg-bbr-06` (July 2026, authors from Google and Meta) specifies BBRv3, which treats a per-round-trip loss rate above `BBR.LossThresh` = 2% and any ECN CE mark as congestion. `sysctl net.ipv4.tcp_congestion_control=bbr` on a stock kernel selects v1.

### 4.3 TCP State Machine

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> CLOSED
    CLOSED --> SYN_SENT: active open<br/>send SYN
    CLOSED --> LISTEN: passive open
    LISTEN --> SYN_RECEIVED: SYN received<br/>send SYN+ACK
    SYN_SENT --> ESTABLISHED: SYN+ACK received<br/>send ACK
    SYN_RECEIVED --> ESTABLISHED: ACK received
    ESTABLISHED --> FIN_WAIT_1: app close<br/>send FIN
    ESTABLISHED --> CLOSE_WAIT: FIN received<br/>send ACK
    FIN_WAIT_1 --> FIN_WAIT_2: ACK received<br/>of local FIN
    CLOSE_WAIT --> LAST_ACK: app close<br/>send FIN
    FIN_WAIT_2 --> TIME_WAIT: FIN received<br/>send ACK
    LAST_ACK --> CLOSED: ACK received
    TIME_WAIT --> CLOSED: 2×MSL timeout

    class CLOSED io
    class LISTEN req
    class SYN_SENT,SYN_RECEIVED mathOp
    class ESTABLISHED train
    class FIN_WAIT_1,CLOSE_WAIT,LAST_ACK frozen
    class TIME_WAIT lossN
```

The active opener (client) walks CLOSED → SYN_SENT → ESTABLISHED while the passive opener (server) walks CLOSED → LISTEN → SYN_RECEIVED → ESTABLISHED; on close, the active closer's path (FIN_WAIT_1 → FIN_WAIT_2 → TIME_WAIT) forces the 2×MSL wait (a hardcoded 60s on Linux; up to 240s on stacks that use the RFC's 2-minute MSL) that drives the TIME_WAIT accumulation problem in Section 6.2, while the passive closer takes the shorter CLOSE_WAIT → LAST_ACK path straight to CLOSED.

---

## 5. Architecture Diagrams

### 3-Way Handshake

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    C->>S: SYN (seq=x)
    Note over C: enters SYN_SENT
    Note over S: enters SYN_RECEIVED
    S-->>C: SYN+ACK (seq=y, ack=x+1)
    Note over S: reserves buffer
    C->>S: ACK (ack=y+1)
    Note over C: enters ESTABLISHED
    Note over S: enters ESTABLISHED
    Note over C,S: Data transfer begins

    Note over C,S: SYN flood: attacker sends many SYNs, never completes ACK<br/>Defense: SYN cookies encode state in the initial sequence number
```

Three steps are required because both sides must independently confirm their initial sequence numbers before data flows; SYN cookies defend the handshake against floods by encoding connection state in the ISN instead of consuming a SYN-backlog entry (see Section 6.6).

### 4-Way Teardown (Active Close)

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    C->>S: FIN (seq=m)
    Note over C: enters FIN_WAIT_1
    S-->>C: ACK (ack=m+1)
    Note over S: enters CLOSE_WAIT<br/>(can still send data)
    Note over C: FIN_WAIT_2:<br/>waiting for FIN
    S->>C: FIN (seq=n)
    Note over S: enters LAST_ACK
    C-->>S: ACK (ack=n+1)
    Note over C: enters TIME_WAIT<br/>(2×MSL: 60s on Linux)
    Note over S: enters CLOSED
    Note over C: after 2×MSL wait,<br/>enters CLOSED
```

The active closer (here, the client) pays the 2×MSL TIME_WAIT cost (a fixed 60s on Linux) while the passive closer (server) reaches CLOSED immediately after its final ACK — the asymmetry behind TIME_WAIT accumulation on servers that initiate their own outbound closes (Section 6.2).

### Sliding Window Flow Control

```
Sender Buffer
[SENT+ACK'd] [SENT, not ACK'd] [Can send now] [Cannot send yet]
             |<---------- window ----------->|

window = min(cwnd, rwnd), counted from the oldest byte that is not ACK'd

If rwnd=0: sender stops, sends 1-byte "window probe" periodically
Window scale option (WSopt): allows rwnd up to 1GB (beyond 64KB default)
```

**In plain terms.** "You may have at most one window's worth of unacknowledged bytes in flight, and the window is whichever limit is tighter — what the receiver can store, or what the network can absorb."

That single sentence is the whole reason a fast link can still be slow: the sender is not rate-limited by bandwidth, it is limited by how many bytes it is allowed to leave unacknowledged while it waits one round trip for permission to send more.

| Symbol | What it is |
|--------|------------|
| `cwnd` | Congestion window — the sender's own guess at what the network can carry, adjusted by loss/delay signals |
| `rwnd` | Receive window — how much free buffer the receiver advertises in every ACK |
| `min(cwnd, rwnd)` | Effective window. Whichever side is more pessimistic wins; the other limit is irrelevant |
| `rwnd = 0` | Receiver buffer is full. Sender freezes and sends periodic 1-byte probes to learn when it reopens |
| WSopt | Window scale — a shift factor negotiated at handshake that lifts the 16-bit `rwnd` ceiling from 64 KB to 1 GB |

**Walk one example.** Why the 64 KB default caps a fast intercontinental link:

```
  throughput = effective window / RTT

  window = 64 KB, RTT = 80 ms
    65,536 bytes / 0.080 s  =  819,200 B/s  =  0.82 MB/s  =  6.6 Mbps

  window = 4 MB (window scaling on), RTT = 80 ms
    4,194,304 bytes / 0.080 s  =  52.4 MB/s  =  419 Mbps      64x more

  window = 64 KB, RTT = 1 ms (same-datacenter)
    65,536 / 0.001  =  65.5 MB/s  =  524 Mbps                 64 KB is fine here
```

The RTT is the denominator, so the same 64 KB window that saturates a datacenter link
delivers 6.6 Mbps across an ocean. This is the bandwidth-delay product (BDP) argument:
to keep a 1 Gbps link busy at 80 ms RTT you need `1 Gbps / 8 x 0.080 s = 10,000,000 bytes`
— about 9.5 MB — in flight at once, which is 150x the unscaled 64 KB ceiling. That is
exactly why the tuning table in Section 8 raises `SO_RCVBUF`/`SO_SNDBUF` to 4–16 MB on
high-BDP links: the buffer *is* the window, and the window *is* the throughput.

<!-- clip window-used-up-sender-waits -->

### Slow Start & Congestion Avoidance

<!-- clip tcp-congestion-window -->

The diagram shows TCP Reno. CUBIC, the Linux default, has the same states with other numbers, compared in the table below it.

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    state "Slow Start<br/>(exponential: 10,20,40 MSS...)" as SlowStart
    state "Congestion Avoidance<br/>(linear: about 1 MSS/RTT)" as CongestionAvoidance
    state "Fast Recovery" as FastRecovery

    [*] --> SlowStart
    SlowStart --> SlowStart: cwnd doubles per RTT
    SlowStart --> CongestionAvoidance: cwnd reaches<br/>ssthresh (e.g. 64 KB)
    CongestionAvoidance --> CongestionAvoidance: cwnd += MSS·(MSS/cwnd)<br/>per ACK
    CongestionAvoidance --> FastRecovery: triple dup ACK<br/>ssthresh = FlightSize / 2
    FastRecovery --> CongestionAvoidance: cwnd = ssthresh
    CongestionAvoidance --> SlowStart: timeout<br/>ssthresh = FlightSize / 2,<br/>cwnd = 1 MSS

    class SlowStart mathOp
    class CongestionAvoidance train
    class FastRecovery lossN
```

Slow start doubles cwnd every RTT from an initial window of 10 MSS on Linux (10, 20, 40 MSS…) until ssthresh (e.g. 64 KB), then congestion avoidance takes over. A triple-duplicate ACK triggers fast recovery, while a full timeout resets to slow start.

| Event | Reno (RFC 5681) | CUBIC (RFC 9438) |
|-------|-----------------|------------------|
| Growth in congestion avoidance | Linear, about 1 MSS per RTT | A cubic curve of the time since the last cut, or a Reno-like linear estimate when that is larger |
| Triple-duplicate ACK | `ssthresh = max(FlightSize / 2, 2 MSS)`, `cwnd = ssthresh` | `ssthresh = max(FlightSize × 0.7, 2 MSS)`, `cwnd = ssthresh` |
| Timeout | `ssthresh = max(FlightSize / 2, 2 MSS)`, `cwnd = 1 MSS` | `ssthresh = max(FlightSize × 0.7, 2 MSS)`, `cwnd = 1 MSS` |

`FlightSize` is the data that is sent but not acknowledged. It equals `cwnd` only when the sender fills its window. RFC 5681 calls the use of `cwnd` in its place "an easy mistake". Linux does compute the cut from `cwnd`, but it lets `cwnd` grow only while the sender uses it.

**What this actually says.** "Probe aggressively while you know nothing, then creep once you have found the edge — and treat a lost packet as proof you went too far."

The asymmetry is deliberate: growth is multiplicative going up (doubling) but the response to loss is multiplicative going *down* (a 50% cut under Reno, 30% under CUBIC). This is AIMD's cousin, and it is what keeps many independent TCP flows from collectively collapsing a shared link.

| Symbol | What it is |
|--------|------------|
| MSS | Maximum segment size — the largest payload one TCP segment carries, typically 1460 bytes on Ethernet |
| `cwnd` | Current congestion window, counted in MSS units |
| `ssthresh` | Slow-start threshold. Above it, switch from doubling to congestion avoidance |
| `cwnd += MSS·(MSS/cwnd)` per ACK | Congestion avoidance under Reno. Summed over one full window of ACKs this adds exactly 1 MSS per RTT |
| `cwnd = ssthresh` | Fast recovery after triple dup-ACK. Loss was mild, so continue from the reduced window |
| `cwnd = 1 MSS` | Timeout. No ACKs came back at all, so assume the worst and restart from scratch |

**Walk one example.** How many round trips a connection needs to reach 64 KB, with MSS = 1460 bytes and the Linux initial window of 10 MSS (RFC 6928, the default since kernel 2.6.39). The example assumes ssthresh = 64 KB. A fresh connection starts with ssthresh set very high (RFC 5681 section 3.1), so it doubles until the first loss. Under Linux CUBIC, HyStart can end slow start before that:

```
  RTT 0    cwnd = 10 MSS  =  14,600 bytes
  RTT 1    cwnd = 20 MSS  =  29,200
  RTT 2    cwnd = 40 MSS  =  58,400          still under 65,536
  RTT 3    cwnd = 45 MSS  =  65,700          stops at ssthresh, not at 80
  RTT 4    cwnd = 46 MSS  =  67,160          Reno: +1 MSS per RTT from here

  ssthresh 65,536 / 1,460  =  44.9 MSS
```

Three round trips to reach 64 KB. On an 80 ms intercontinental RTT that is `3 x 80 = 240 ms`
spent before the connection is even warm — and a short HTTP response finishes long before
then, so it never leaves slow start at all. That is the arithmetic behind connection reuse:
every new TCP connection pays the ramp again, which is why the Nginx `keepalive 32` upstream
pool in Section 7 and HikariCP's long-lived connections matter more than any congestion-control
tuning flag.

**Why Reno's linear phase looks so strange.** `cwnd += MSS·(MSS/cwnd)` per ACK is written per-ACK
but is designed to be read per-RTT. One full window generates `cwnd/MSS` ACKs, and each adds
`MSS²/cwnd` bytes, so the round-trip total is `(cwnd/MSS) × (MSS²/cwnd) = MSS` — one segment
per RTT, exactly. Without the `/cwnd` divisor a large window would grow proportionally to its
own size and the ramp would never flatten.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Sequence Numbers and Acknowledgments

TCP numbers every byte in the stream. The SYN itself consumes one sequence number. Each data byte increments the sequence number. The ACK number is the next byte the receiver expects (cumulative ACK). If the receiver gets bytes 0-999 and 2000-2999 but not 1000-1999, it ACKs only 1000 (cumulative). The gap is filled by retransmission.

Selective Acknowledgment (SACK) option allows the receiver to inform the sender of non-contiguous blocks received, enabling selective retransmission instead of retransmitting everything after a gap.

### 6.2 TIME_WAIT and Its Server-Side Implications

After active close, the closer enters TIME_WAIT for 2*MSL (Maximum Segment Lifetime). RFC 9293 §3.4.2 takes MSL to be 2 minutes, which would make TIME_WAIT 240 seconds; Linux does not derive it from MSL at all — it hardcodes `TCP_TIMEWAIT_LEN` in `include/net/tcp.h` at **60 seconds** and exposes no sysctl to change it (only a kernel rebuild does). Windows and the BSDs sit nearer the 120-second mark. The purpose: ensure the final ACK reaches the other side, and absorb stale duplicate packets from previous connection incarnations.

**Problem**: A high-throughput HTTP server making many outbound connections (reverse proxy, service mesh, database client) accumulates TIME_WAIT sockets. The Linux ephemeral port range defaults to 32,768–60,999 (IANA's own suggested range is 49,152–65,535). Once TIME_WAIT sockets to one destination IP:port fill the 28,232 ports of that range, new connections to it fail with "Cannot assign requested address" (EADDRNOTAVAIL).

**Read it like this.** "A port is not free the moment you close it — it is rented for 2×MSL afterwards, so your sustainable connection rate is the port pool divided by how long each rental lasts."

This is Little's Law wearing a networking costume: sockets in TIME_WAIT are the "items in the system", the connection rate is the arrival rate, and 2×MSL is the service time. Nothing about it is specific to TCP; it is the same arithmetic as sizing a connection pool.

| Symbol | What it is |
|--------|------------|
| MSL | Maximum segment lifetime — how long the network may plausibly still hold a stray packet. RFC 9293 takes it as 2 min |
| TIME_WAIT | 2×MSL in the RFC. Linux ignores the derivation and hardcodes 60 s (`TCP_TIMEWAIT_LEN`); other stacks use ~120 s |
| Port pool | Ephemeral range width, `60999 − 32768 + 1` = 28,232 ports by default |
| Sustainable rate | `port pool ÷ 2×MSL` — new connections per second before ports run out |
| Ports in use | `connection rate × 2×MSL` — the steady-state TIME_WAIT count |

**Walk one example.** Both directions of the same equation, per destination IP:port pair:

```
  How fast can I go?      rate = ports / TIME_WAIT

    28,232 / 60 s   =   470 conn/s        (Linux, TCP_TIMEWAIT_LEN = 60 s)
    28,232 / 120 s  =   235 conn/s        (a stack using a 60 s MSL)

  How many ports will I burn?    ports = rate x TIME_WAIT

      500 conn/s  x 60 s  =  30,000 sockets     survivable
    1,000 conn/s  x 60 s  =  60,000 sockets     EADDRNOTAVAIL

  After widening the range to 1024-65000:
    63,977 / 60 s   =  1,066 conn/s       roughly 2.3x headroom
```

The 60,000 figure above is not arbitrary — it is exactly what 1,000 connections/second
sustains for 60 seconds. Note how modest 470 conn/s is: a reverse proxy that opens a fresh
upstream connection per request hits the wall at traffic levels a single core handles
comfortably. Widening the port range buys about 2.3x, and `tcp_tw_reuse` buys more, but both
are second-best. Keep-alive is the real fix because it changes the *rate* term to near zero
rather than stretching the pool — one pooled connection serving 10,000 requests consumes one
port instead of 10,000 rentals.

```bash
# Check TIME_WAIT count
ss -s | grep TIME-WAIT

# Check ephemeral port range
cat /proc/sys/net/ipv4/ip_local_port_range
# default: 32768 60999 (28,232 ports, inclusive)

# Tuning options:
# 1. Widen port range
echo "1024 65000" > /proc/sys/net/ipv4/ip_local_port_range

# 2. Enable tcp_tw_reuse for all outbound connections (safe for client-side)
#    Current kernels default this to 2 = loopback traffic only; 1 = everywhere
echo 1 > /proc/sys/net/ipv4/tcp_tw_reuse

# 3. Keep-Alive reduces connections created (prefer over TIME_WAIT tuning)
echo 60 > /proc/sys/net/ipv4/tcp_keepalive_time
echo 10 > /proc/sys/net/ipv4/tcp_keepalive_intvl
echo 6  > /proc/sys/net/ipv4/tcp_keepalive_probes
```

`tcp_tw_reuse`: allows reuse of TIME_WAIT sockets for new outbound connections when it is safe (requires TCP timestamps to distinguish old vs new segments). Safe for client-side connections (databases, upstream HTTP). Note the kernel default is now **2** — reuse enabled for loopback traffic only — so you must explicitly set it to 1 to get the effect on real network traffic. Do NOT use `tcp_tw_recycle` (removed in kernel 4.12) — it breaks connections through NAT.

### 6.3 Nagle's Algorithm

Nagle's algorithm (RFC 896, 1984) batches small TCP writes: it holds outgoing data until either a full MSS can be sent or all outstanding unacknowledged data is ACKed. On its own that only reduces packet count on congested networks. The latency damage comes from the **interaction** with the receiver's delayed ACK (RFC 813, 1982): Nagle waits for an ACK that delayed ACK is deliberately withholding. The stall therefore lasts one delayed-ACK timeout. On Linux that timer starts at 40ms (`TCP_DELACK_MIN`) and can grow to 200ms (`TCP_DELACK_MAX`); these are Linux implementation constants, not values in either RFC.

<!-- clip two-waits-make-forty-ms -->

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    data([Data to send]) --> chk{"Unacked data pending<br/>AND size under MSS?"}
    chk -->|yes| buf[Buffer write<br/>wait for ACK]
    chk -->|no| send([Send immediately])
    buf -.->|"delayed ACK<br/>40ms or more"| wait((ACK arrives))
    wait --> send
    nodelay[TCP_NODELAY<br/>disables Nagle] -.->|bypass| chk

    class data,send io
    class chk mathOp
    class buf lossN
    class wait frozen
    class nodelay train
```

Nagle's algorithm buffers a small write until the prior write is ACKed; paired with a receiver's 40ms delayed-ACK timer, this is the classic request-response latency bug — TCP_NODELAY bypasses the check entirely (see Section 14's case study for a production example of this exact interaction).

```java
// In Java, disable Nagle's for low-latency connections
ServerSocket serverSocket = new ServerSocket(8080);
Socket socket = serverSocket.accept();
socket.setTcpNoDelay(true);  // TCP_NODELAY

// For java.net.http.HttpClient: there is no socket-option API on
// the builder, but you do not need one — the JDK sets TCP_NODELAY itself on
// every connection it opens (jdk.internal.net.http.PlainHttpConnection calls
// chan.setOption(StandardSocketOptions.TCP_NODELAY, true)).
// If you need explicit control, use a Netty-based client (see Section 14).
HttpClient client = HttpClient.newBuilder().build();
```

Redis clients, gRPC, and mainstream JDBC drivers enable TCP_NODELAY by default — MySQL Connector/J exposes it as the `tcpNoDelay` connection property, documented default `true` since 5.0.7. The 40ms symptom therefore comes from the clients that do *not* set it: hand-rolled socket code, and HTTP clients whose channel options were never configured (the Netty case in Section 14).

[OS & I/O Performance](../os_and_io_performance/os_and_io_performance.md) covers the diagnosis side: the bimodal histogram with a mode at exactly 40 ms, the `tcpdump` that confirms it, and a war story where the same stall came from a hand-rolled binary protocol.

### 6.4 Half-Open Connections

A half-open connection occurs when one end of a TCP connection has closed but the other does not know. Common cause: network partition, process crash without graceful close, idle connection through a stateful firewall that expired the state.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    crash([Client crashes<br/>no FIN sent]) --> stale[Server socket<br/>stays ESTABLISHED]
    stale --> chk{Does server<br/>send data?}
    chk -->|yes| rst[Gets RST<br/>connection removed]
    chk -->|no| leak[Connection leak<br/>socket held forever]
    leak -.->|prevention| ka[TCP Keep-Alive<br/>probes]
    leak -.->|prevention| hb[App-level<br/>heartbeat]
    leak -.->|prevention| to[Short read<br/>timeout]

    class crash frozen
    class stale mathOp
    class chk mathOp
    class rst train
    class leak lossN
    class ka,hb,to base
```

A half-open connection leaks memory silently when no data is ever sent on the stale socket; TCP Keep-Alive, application heartbeats, and short read timeouts are the three standard mitigations, with application heartbeats preferred as the most reliable.

### 6.5 SO_REUSEPORT

`SO_REUSEPORT` allows multiple sockets to bind to the same port. The kernel load-balances incoming connections across sockets. This enables:
- Multiple threads/processes to accept on the same port without a shared accept mutex
- Zero-downtime restarts (new process binds port, old process drains)

Nginx uses `SO_REUSEPORT` when a `listen` directive carries the `reuseport` flag, and Netty's epoll transport exposes it as `EpollChannelOption.SO_REUSEPORT` for per-thread acceptors.

### 6.6 SYN Backlog and Accept Queue

The TCP handshake creates two queues:
- **SYN backlog** (incomplete queue): half-open connections (SYN received, SYN+ACK sent, waiting for ACK). `net.ipv4.tcp_max_syn_backlog` has no fixed default — the kernel scales it with RAM, with a floor of 128 on low-memory machines (commonly 512–4096 on servers).
- **Accept queue** (complete queue): completed 3-way handshakes waiting for `accept()` call. `net.core.somaxconn` defaults to **4096** since Linux 5.4 (it was 128 before that — a value still quoted by most older tuning guides).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    syn([Client SYN<br/>arrives]) --> synq{"SYN backlog full?<br/>(tcp_max_syn_backlog)"}
    synq -->|no| halfopen[Half-open:<br/>SYN+ACK sent]
    synq -->|yes| dropsyn[SYN dropped<br/>client retransmits]
    halfopen --> finalack([Client ACK<br/>arrives])
    finalack --> acceptq{"Accept queue full?<br/>(somaxconn)"}
    acceptq -->|no| ready[Completed conn<br/>queued for accept]
    acceptq -->|yes| dropack[Final ACK dropped<br/>or RST sent]
    ready --> app([Application<br/>calls accept])

    class syn,finalack,app io
    class synq,acceptq mathOp
    class halfopen,ready train
    class dropsyn,dropack lossN
```

A SYN traverses two queues before reaching the application: the incomplete SYN backlog (half-open connections) and the complete accept queue (finished handshakes awaiting `accept()`); either one filling under burst load silently drops packets instead of erroring, which is why "Accept queue overflow under burst load" (Section 10) is so easy to misdiagnose.

When queues fill, new SYNs are dropped (causing client retransmit). For high-traffic servers:

```bash
echo 65535 > /proc/sys/net/core/somaxconn
echo 65535 > /proc/sys/net/ipv4/tcp_max_syn_backlog
# Also set in the application:
# new ServerSocket(port, 65535)  // backlog parameter
```

---

## 7. Real-World Examples

**Nginx as reverse proxy**: Nginx accepts HTTP connections on port 80/443, terminates TLS, and proxies to backend servers. It uses `SO_REUSEPORT` for worker processes (with `listen 443 reuseport`) and HTTP Keep-Alive with upstream servers (configured via `upstream` block with `keepalive 32`). Without upstream keepalive, Nginx creates a new TCP connection per request — causing connection rate spikes and TIME_WAIT accumulation.

**HikariCP and TCP Keep-Alive**: HikariCP uses `connectionTestQuery` or JDBC4 `isValid()` to validate connections. But at the TCP level, a silent firewall can drop the underlying socket without either end knowing. HikariCP's `connectionTimeout`, `idleTimeout`, and `maxLifetime` settings exist partly for this reason. Configuring `socketTimeout` in the JDBC URL ensures the driver closes stale connections.

**BBR congestion control at Google**: Google switched its B4 internal WAN from CUBIC to BBR (all B4 TCP traffic since 2016) and reported BBR throughput **2–25 times** greater than CUBIC's on those paths — a multiple, not a percentage. The far more modest public-internet figure comes from YouTube: about **4% higher network throughput on average globally**, over 14% in some countries. The bigger YouTube gain was latency: the ACM Queue paper (Cardwell et al., 2016) reports that BBR cut median RTT by 53% on average globally and by more than 80% in the developing world. BBR does not react to packet loss alone — it models bandwidth and RTT to find the optimal operating point. On high-bandwidth, high-latency links (inter-continental), BBR dramatically outperforms CUBIC.

---

## 8. Tradeoffs

| Parameter | Default | Tuned | Tradeoff |
|-----------|---------|-------|---------|
| Ephemeral port range | 32768–60999 | 1024–65000 | More ports, but low ports may conflict with services |
| tcp_tw_reuse | 2 (loopback only) | 1 (all outbound) | Reduces TIME_WAIT pressure; safe only with TCP timestamps |
| TCP_NODELAY | Off | On | Lower latency, more packets, higher CPU |
| SO_RCVBUF/SO_SNDBUF | Auto | 4 MB–16 MB | Higher throughput on high-BDP links; more memory per socket |
| tcp_keepalive_time | 7200s | 60s | Detects stale connections faster; more probe traffic |

| Congestion Algorithm | Fairness | High-BDP | Lossy | CPU |
|---------------------|---------|---------|-------|-----|
| CUBIC | Good | Medium | Poor | Low |
| BBR | Variable | Excellent | Good | Medium |
| Reno | Good | Poor | Poor | Low |

```mermaid
quadrantChart
    title Congestion algorithm fit: high-BDP vs lossy-link performance
    x-axis Low BDP-link throughput --> High BDP-link throughput
    y-axis Poor lossy-link robustness --> Good lossy-link robustness
    quadrant-1 Satellite / long-haul links
    quadrant-2 Bandwidth-limited niches
    quadrant-3 "Reno: legacy / simple nets"
    quadrant-4 "CUBIC: datacenter / low-loss"
    CUBIC: [0.55, 0.25]
    BBR: [0.85, 0.7]
    Reno: [0.2, 0.2]
```

BBR's bandwidth-and-RTT model — rather than reacting to loss alone — lets it dominate the high-BDP, lossy quadrant where Google measured 2–25x the throughput of CUBIC on its B4 WAN (Section 7), while CUBIC remains the safer default for low-loss, high-BDP datacenter networks.

---

## 9. When to Use / When NOT to Use

**TCP_NODELAY**: Always enable for request-response protocols (Redis, JDBC, gRPC, HTTP/1.1 without pipelining). Do not enable for bulk data transfer (file upload) — Nagle's batching improves throughput there.

**tcp_tw_reuse**: Enable on servers making many outbound connections (reverse proxies, service meshes). Do not enable when connections go through NAT hardware that does not support timestamps, or when using raw sockets.

**Large socket buffers (SO_SNDBUF)**: Enable for long-haul data transfer between data centers. Do not increase buffers blindly for many-connections workloads — each socket consumes the buffer memory.

---

## 10. Common Pitfalls

**Missing TCP_NODELAY on database connections**: JDBC drivers without TCP_NODELAY interact with delayed ACK to produce 40ms latency spikes on every small SQL query. The symptom is query latency consistently around 40ms when the database is on a separate host, even for simple `SELECT 1`. Fix: add `tcpNoDelay=true` to the JDBC URL or configure it in the connection pool.

**tcp_tw_recycle causing NAT breakage**: The `tcp_tw_recycle` option (removed in Linux 4.12) enabled aggressive TIME_WAIT recycling but relied on per-host timestamp state. When multiple clients behind a NAT gateway connected to the same server, the server would see decreasing timestamps from the NAT IP and drop connections. This caused intermittent connection failures in cloud environments. The lesson: `tcp_tw_recycle` was always dangerous; `tcp_tw_reuse` is the safe alternative.

**SYN flood and exhausted SYN backlog**: Without SYN cookies, a SYN flood exhausts the SYN backlog and legitimate connections are refused. `net.ipv4.tcp_syncookies=1` enables SYN cookies as a defense, encoding the state in the initial sequence number so no queue entry is needed until the handshake completes.

**Accept queue overflow under burst load**: When a service restarts and suddenly receives burst traffic, completed connections fill the accept queue faster than the application calls `accept()`. The kernel silently drops the final ACK or sends RST. The client retries, eventually succeeding, but initial requests timeout. Fix: increase `somaxconn`, ensure the application's acceptor loop is fast (do not do work in the acceptor thread).

**Half-open connections through firewalls**: Stateful firewalls expire TCP state after an inactivity timeout (typically 350–1800 seconds depending on the vendor). If no data flows during this period, the firewall drops the session entry but does not send RST. Both ends still think the connection is ESTABLISHED. The next packet (typically a health check or query) times out waiting for a response that will never come because the firewall silently drops it. Fix: TCP Keep-Alive at the OS level, or application heartbeats shorter than the firewall timeout.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `ss -tan` | TCP socket states with addresses |
| `netstat -s` | TCP statistics (retransmits, resets, etc.) |
| `tcpdump -i eth0 port 5432` | Capture database TCP traffic |
| `sysctl net.ipv4` | View/set TCP kernel parameters |
| `nmap --scan-flags SYN` | TCP SYN scan |
| `iperf3 -c server` | TCP throughput measurement |
| Wireshark TCP stream stats | RTT, retransmit, window size graphs |
| `ip tcp_metrics` | Per-host TCP performance metrics cache |
| `ethtool -K eth0 tso off gso off` | Disable TCP segmentation offload (NIC hardware) and generic segmentation offload (software) so captures show real on-wire segments |

---

## 12. Interview Questions with Answers

**Q: Describe the TCP 3-way handshake and why each step is necessary.**
**Short:** Three steps let both sides independently confirm they know each other's initial sequence number before data flows.

Client sends SYN with its initial sequence number. Server responds with SYN+ACK, acknowledging the client's sequence and sending its own sequence. Client sends ACK, acknowledging the server's sequence. Three steps are required because both sides need to agree on initial sequence numbers independently. A 2-way handshake would not establish the server's sequence number acknowledgment before data flows.

**Q: What is TIME_WAIT and why does it exist?**
**Short:** TIME_WAIT is the closer's post-close wait state, ensuring the final ACK lands and stale packets from the connection expire.

TIME_WAIT is the state the active closer enters after sending the final ACK, nominally lasting 2*MSL but fixed at 60 seconds on Linux. Linux hardcodes this as `TCP_TIMEWAIT_LEN` and offers no sysctl for it, while stacks that follow RFC 9293's 2-minute MSL sit closer to 120–240 seconds. It serves two purposes: ensuring the final ACK reaches the other side (if lost, the passive closer retransmits FIN and the active closer re-sends ACK), and ensuring all duplicate packets from the previous connection expire before the port pair is reused (preventing data corruption in a new connection).

**Q: How does TIME_WAIT cause problems on busy servers and how do you fix it?**
**Short:** Reduce connection churn with pooling, widen the ephemeral port range, and enable tcp_tw_reuse for outbound sockets.

High-throughput servers making many short-lived outbound connections accumulate TIME_WAIT sockets that hold ports until expiry. If the ephemeral port range is exhausted, new connections fail with EADDRNOTAVAIL. Fix: (1) use persistent connections/connection pooling to reduce connection churn; (2) widen ephemeral port range to 1024–65000; (3) enable tcp_tw_reuse=1 for outbound connections; (4) never use tcp_tw_recycle (broken with NAT).

**Q: What is Nagle's algorithm and when should you disable it?**
**Short:** Nagle buffers small writes until a full MSS or ACK arrives; disable it with TCP_NODELAY for request-response protocols.

Nagle's algorithm holds small TCP writes in a buffer until a full MSS is available or all outstanding data is ACKed, reducing small-packet overhead. It is specified in RFC 896 (1984), not in the base TCP spec. Disable it (TCP_NODELAY=true) for request-response protocols like Redis, JDBC, or gRPC, where a single small request must be sent immediately. The 40ms penalty is not caused by Nagle alone — it needs a peer running delayed ACK (RFC 813) so that the ACK Nagle is waiting for is itself deliberately delayed, and 40ms specifically is Linux's minimum delayed-ACK timeout (`TCP_DELACK_MIN`); the timer can stretch to 200ms (`TCP_DELACK_MAX`).

**Q: Explain TCP slow start and congestion avoidance.**
**Short:** Slow start doubles cwnd each RTT until ssthresh, then congestion avoidance grows it more slowly: one MSS per RTT under Reno, a cubic curve under CUBIC.

Slow start begins each new connection with an initial window of 10 MSS on Linux (RFC 6928; RFC 5681 allows up to 4) and doubles cwnd per RTT until reaching the slow start threshold (ssthresh). This avoids overwhelming the network immediately. Once ssthresh is reached, congestion avoidance takes over: Reno increases cwnd by 1 MSS per RTT (linear), and CUBIC, the Linux default, follows a cubic curve of the time since the last cut. On packet loss (triple duplicate ACK), ssthresh is set to half of the unacknowledged data in flight under Reno (0.7 times under CUBIC), but at least 2 MSS, and cwnd is reduced to it; on timeout, ssthresh is set the same way and cwnd is reset to 1 MSS (full slow start restart).

**Q: What is the difference between FIN and RST?**
**Short:** FIN starts a graceful close where data can still flow one way; RST aborts the connection immediately.

FIN initiates a graceful close: the sender has finished sending but can still receive data. The other side may still send data. RST is an abrupt close: immediately terminates the connection with no data loss tolerance. RST is sent when a packet arrives for a closed socket, when a connection must be immediately aborted (e.g., SO_LINGER with l_onoff=1, l_linger=0), or to reject a SYN for a port with no listener.

**Q: What is the SYN backlog and how does SYN flooding exploit it?**
**Short:** The SYN backlog holds half-open connections; SYN cookies let the server survive a flood without keeping queue state.

The SYN backlog holds half-open connections (SYN received, SYN+ACK sent, waiting for final ACK). A SYN flood attack sends many SYNs from spoofed IPs without completing handshakes, exhausting the backlog so legitimate connections are rejected. Defense: SYN cookies (tcp_syncookies=1) encode connection state in the ISN so no queue entry is needed until the ACK arrives.

**Q: How does TCP flow control work?**
**Short:** The receiver's advertised window caps how much unacknowledged data the sender may have in flight at once.

The receiver advertises its available buffer space as the window size (rwnd) in each ACK. The sender never sends more bytes than the current rwnd. If rwnd reaches 0, the sender stops and sends 1-byte probes (window probes) periodically. Once the receiver drains its buffer and sends a window update with rwnd > 0, the sender resumes. This prevents the sender from overwhelming the receiver's buffer.

**Q: What is TCP Keep-Alive and when should you use it?**
**Short:** TCP Keep-Alive sends idle-connection probes to detect a dead peer, but application heartbeats are more reliable.

TCP Keep-Alive sends probe packets on idle connections to detect if the other end is still alive. Configured via tcp_keepalive_time (default 7200s), tcp_keepalive_intvl (probe interval, default 75s), tcp_keepalive_probes (number of probes before declaring dead, default 9). Use it when connections must traverse stateful firewalls or NAT gateways that expire idle sessions, and when detecting half-open connections from crashed peers. Application-level heartbeats are more reliable and should be preferred.

**Q: What is BBR and how does it differ from CUBIC?**
**Short:** CUBIC treats packet loss as the congestion signal; BBR models bandwidth and RTT to size the send window, and BBRv3 also backs off on heavy loss or ECN marks.

CUBIC (Linux default) reacts to packet loss as a congestion signal: it reduces cwnd on each loss event. BBR (Bottleneck Bandwidth and RTT) probes for available bandwidth and RTT to model the network's operating point, then maintains cwnd at the bandwidth-delay product. BBR handles high-latency, high-bandwidth links better because it does not interpret every packet loss as congestion. Version matters: BBRv1, which is what mainline Linux `tcp_bbr` ships, ignores loss in its core model, so on shallow-buffer paths it can sustain high retransmit rates and take more than its share from competing CUBIC flows. BBRv3, specified in the IETF draft `draft-ietf-ccwg-bbr-06` (Experimental, July 2026), keeps the model but backs off when per-round-trip loss exceeds 2% or ECN CE marks arrive, aimed at fewer retransmits and a fairer share against CUBIC. Running v3 on Linux means a kernel built from Google's `google/bbr` v3 branch.

**Q: What is the difference between SO_REUSEADDR and SO_REUSEPORT?**
**Short:** SO_REUSEADDR lets a socket rebind a TIME_WAIT port; SO_REUSEPORT lets many sockets share one port for load spreading.

SO_REUSEADDR allows binding a socket to a port still held in TIME_WAIT, which is what lets a server restart immediately instead of waiting the state out (60 seconds on Linux). SO_REUSEPORT allows multiple sockets (in different processes or threads) to bind to the same IP:port; the kernel load-balances incoming connections across them. Nginx (with `listen ... reuseport`) and Netty's epoll transport use SO_REUSEPORT for worker-per-core architectures.

**Q: What are half-open connections and how do they cause memory leaks?**
**Short:** A half-open connection holds OS socket buffers indefinitely because no FIN or RST ever arrived to close it.

A half-open connection occurs when one end has closed (process crash, network partition) but the other end's socket is still ESTABLISHED. The OS holds the socket and its buffers indefinitely because no signal (FIN or RST) was received. This leaks file descriptors and memory. Detection: `ss -tan | grep ESTABLISHED` growing without bound. Fix: TCP Keep-Alive with aggressive timers, application heartbeats, and connection idle timeouts.

**Q: What happens to in-flight data during a server restart?**
**Short:** An abrupt process exit sends RST to clients; a graceful close sends FIN so clients can read buffered data first.

If the server process exits without calling close() on sockets, the OS sends RST to all connected clients. If the server calls close() gracefully (sends FIN), clients receive the FIN and can read remaining buffered data. For zero-downtime restarts: (1) stop accepting new connections but finish processing in-flight requests; (2) use SO_REUSEPORT for the new process to accept new connections immediately; (3) drain the old process with a timeout.

**Q: What is ECN (Explicit Congestion Notification)?**
**Short:** ECN lets a router mark congestion in the IP header instead of dropping the packet, avoiding a loss-triggered slowdown.

ECN lets a congested router set the CE (Congestion Experienced) codepoint in the IP header's 2-bit ECN field instead of dropping the packet. Note the split defined by RFC 3168: the router marks CE in the **IP** header, and the signal is then carried back through two **TCP header flag bits** — the receiver sets ECE to echo the mark, and the sender sets CWR to confirm it shrank its congestion window. ECE and CWR are control bits in the fixed TCP header, not a TCP option. Benefits: faster congestion response without packet loss, lower latency. Requirement: both endpoints and the path must support ECN; some middleboxes still drop ECN-marked packets, requiring fallback. Linux tunes this via `net.ipv4.tcp_ecn`, which now defaults to 2 (accept ECN on inbound connections, do not request it on outbound); set it to 1 to also request ECN when initiating.

**Q: How does TCP handle out-of-order delivery?**
**Short:** TCP buffers out-of-order segments and ACKs only the last contiguous byte received until the gap is filled.

TCP buffers out-of-order segments at the receiver. The receiver sends ACKs for the last contiguous byte received. If segment 1000–1999 arrives, then 3000–3999 arrives before 2000–2999, the receiver ACKs only 2000 (edge of contiguous delivery) but buffers 3000–3999. With SACK, the receiver can also report 3000–3999 as received, allowing the sender to retransmit only 2000–2999.

**Q: What is the significance of the sequence number space and why are initial sequence numbers (ISN) random?**
**Short:** Randomized initial sequence numbers prevent attackers from blindly guessing them to inject forged segments.

The 32-bit sequence number wraps around at 4 GB. ISNs are randomized to prevent blind packet injection attacks: an attacker who knows the IP:port pair cannot inject forged segments without guessing the current sequence number. The ISN randomization makes this guessing computationally infeasible, preventing TCP hijacking attacks.

**Q: What happens when a server calls listen(sockfd, backlog) with a small backlog?**
**Short:** A small listen() backlog silently drops or resets completed connections that arrive faster than accept() drains them.

The second argument to listen() sets the maximum length of the accept queue (completed connections waiting for accept()). If the backlog is 5 and 10 connections complete the handshake before the application calls accept(), 5 will be queued and the other 5 will have their final ACKs silently dropped (or RST sent). The client will see a timeout or reset. Under burst traffic, a small backlog causes connection failures even when the server is healthy. Always set backlog to at least 1024, and increase somaxconn/tcp_max_syn_backlog accordingly.

**Q: Why do load balancers sometimes send RST to upstream connections?**
**Short:** Load balancers send RST to backend connections that sit idle past their configured idle timeout.

Load balancers have idle connection timeouts. When a backend connection has been idle for the configured timeout (commonly 60–300 seconds), the load balancer closes it, often by sending RST. If the backend application has no connection validation and reuses the connection, the next request will fail with a broken pipe error. This is why connection pools should have maxLifetime shorter than the LB idle timeout, and why keepalive probes should be shorter than the LB timeout.

**Q: Explain the relationship between TCP window size and throughput.**
**Short:** Throughput equals window size divided by RTT, so a small window caps throughput regardless of available bandwidth.

Throughput = window_size / RTT. A TCP window of 64 KB over a 100ms RTT link gives 640 KB/s maximum throughput, regardless of bandwidth. The TCP window scale option (RFC 7323) extends the window to about 1 GB via a shift factor capped at 14. For high-BDP (bandwidth-delay product) links, increasing socket buffers is critical. `net.core.rmem_max` and `net.core.wmem_max` control maximum buffer sizes.

---

## 13. Best Practices

- Always set TCP_NODELAY for request-response protocols (JDBC, Redis clients, gRPC).
- Configure connection pool maxLifetime to be 30–60s shorter than load balancer / firewall idle timeouts.
- Set tcp_keepalive_time to 60s for production database connections to detect stale connections within a minute.
- Enable tcp_syncookies=1 on all public-facing servers to mitigate SYN floods.
- Monitor TIME_WAIT count via `ss -s`; if approaching ephemeral port range, enable tcp_tw_reuse.
- Always validate connections in connection pools (HikariCP connectionTestQuery or isValid).
- Use SO_REUSEPORT on high-connection-rate servers for per-thread/worker acceptors.
- Enable SACK (tcp_sack=1, default on Linux) to reduce retransmission overhead on lossy networks.
- For inter-datacenter traffic, consider BBR congestion control (`sysctl net.ipv4.tcp_congestion_control=bbr`).

---

## 14. Case Study

**Problem**: A Spring Boot API gateway proxying to 8 backend microservices was experiencing intermittent 40ms latency spikes on ~5% of requests. Metrics showed p50 at 2ms and p95 at 42ms — a suspiciously bimodal distribution suggesting a timeout mechanism, not variable load.

**Investigation**:
1. `tcpdump` on the gateway host during a slow request showed: gateway sent a small HTTP header (146 bytes), then 40.003ms later sent the body (892 bytes). The total time matched the 40ms spike exactly.
2. `ss -tn` showed the backend connections had TCP_NODELAY not set.
3. The gateway was using Spring WebClient over Reactor Netty. Netty enables `TCP_NODELAY` by default on every platform except Android, so this was not a framework default — a shared connector `@Bean` in the gateway's config had explicitly set `ChannelOption.TCP_NODELAY, false` (copied years earlier from a bulk-transfer service where the batching was wanted), silently overriding it.

**Root Cause**: The gateway was sending the HTTP request headers and body as two separate write() calls (by the HTTP codec). Nagle's algorithm held the second write until the first was ACKed. The backend was using delayed ACK (40ms window). Together: gateway writes headers → Nagle buffers body → backend delays ACK 40ms → ACK arrives → Nagle releases body. Every request with a body suffered this 40ms penalty.

**Fix**:
```java
// Configure Netty channel option for TCP_NODELAY
WebClient webClient = WebClient.builder()
    .clientConnector(new ReactorClientHttpConnector(
        HttpClient.create()
            .option(ChannelOption.TCP_NODELAY, true)
    ))
    .build();
```

After fix: p95 dropped to 4ms. The bimodal distribution vanished.

**Lesson**: Do not assume a library default survives your own configuration — verify TCP_NODELAY on the live socket (`ss -tni`, or a packet capture) rather than in the docs. The 40ms delayed-ACK + Nagle interaction is one of the most common and most misdiagnosed sources of latency spikes, and note it takes both sides to produce it: Nagle on the sender, delayed ACK on the receiver.
