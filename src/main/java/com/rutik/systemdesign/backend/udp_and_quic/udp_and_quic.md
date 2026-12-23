# UDP & QUIC

## 1. Concept Overview

UDP (User Datagram Protocol) is the minimal transport protocol — it provides multiplexing (ports) and error detection (checksum) but nothing else. No connection, no ordering, no retransmission. QUIC is a modern transport protocol built on top of UDP that delivers TCP-level reliability with better performance: 0-RTT connection establishment, per-stream multiplexing without head-of-line blocking, and built-in TLS 1.3. HTTP/3 runs entirely on QUIC.

Understanding UDP is essential for designing low-latency systems (gaming, VoIP, live video) where freshness matters more than completeness. Understanding QUIC is essential for building modern APIs and understanding how HTTP/3 eliminates the performance bottlenecks of HTTP/2 over TCP.

---

## 2. Intuition

> **One-line analogy**: UDP is a postcard — you write it, drop it in a mailbox, and hope for the best. There is no tracking number, no signature required, no guaranteed delivery. QUIC is express courier service — guaranteed delivery with digital signature, but the courier runs on the same streets as the postcards (UDP datagrams), just with better business processes on top.

**Mental model**: UDP delivers datagrams independently. Each datagram is self-contained — it either arrives intact (checksum verified) or is dropped. No state is maintained between datagrams. QUIC adds a connection layer on top: it tracks streams, sequence numbers, and acknowledgments, but does this in user-space, enabling faster iteration and deployment than kernel-level TCP changes.

**Why it matters**: DNS uses UDP (fast, stateless, single-response queries). Video streaming uses UDP-based RTP because a dropped frame is better than a 200ms pause waiting for retransmission. QUIC eliminates the "head-of-line blocking" problem that plagues HTTP/2 over TCP: a single lost TCP segment stalls all HTTP/2 streams, but a single lost QUIC packet only stalls the stream it belongs to.

**Key insight**: QUIC's key innovation is moving reliability into user-space. This enables 0-RTT handshakes (resume known connections with no roundtrip), per-stream flow control independent of per-connection flow control, and protocol evolution without kernel changes.

---

## 3. Core Principles

- **UDP datagrams**: Variable-size (the Length field says how long), self-contained. No state between datagrams. Drop on error, never retransmit.
- **Checksum**: UDP has a 16-bit checksum (optional in IPv4, mandatory in IPv6). Detects corruption but does not prevent it.
- **Multiplexing**: Port numbers distinguish services. Source port is ephemeral (client); destination port is well-known (server).
- **QUIC connection**: Identified by a Connection ID (not IP:port) — a variable-length value of 0 to 20 bytes chosen by the endpoint that has to route on it — enabling connection migration when the client's IP changes.
- **QUIC streams**: Independent byte streams multiplexed over one QUIC connection. Loss in one stream does not block others.
- **0-RTT**: QUIC clients with a cached TLS 1.3 session ticket from an earlier connection can send application data in the first packet (0 round trips to establish).

---

## 4. Types / Architectures / Strategies

### 4.1 UDP Header

```
UDP Header (8 bytes):
  Source Port:      16 bits
  Destination Port: 16 bits
  Length:           16 bits  (header + data)
  Checksum:         16 bits  (optional in IPv4)
```

Entire UDP header is 8 bytes vs TCP's 20+ bytes. Minimal overhead for small messages.

### 4.2 UDP Use Cases

| Use Case | Why UDP | Notes |
|----------|---------|-------|
| DNS | Single request/response; latency critical | Query fits in one datagram; DNSSEC uses TCP for large responses |
| DHCP | Broadcast before IP assigned; no connection possible | Client IP unknown; must use broadcast |
| NTP | Time synchronization; single datagram per query | Ordering irrelevant; fresh data preferred |
| VoIP/RTP | Real-time audio; late packet worse than missing | RTP adds sequence numbers for ordering; playback buffers absorb small loss |
| Online gaming | 60 FPS state updates; stale state is useless | Game engines implement selective retransmit for critical events |
| Live video streaming | MPEG-TS over UDP; decoder handles loss gracefully | Forward error correction added at application layer |
| QUIC | Foundation for HTTP/3 | Reliability implemented in user-space on top of UDP |

### 4.3 QUIC vs TCP Comparison

| Feature | TCP | QUIC |
|---------|-----|------|
| Connection establishment | 1 RTT, plus 2 RTT for TLS 1.2 or 1 RTT for TLS 1.3 | 0–1 RTT (TLS 1.3 built in) |
| Head-of-line blocking | Yes (all streams stall on segment loss) | No (only affected stream stalls) |
| Multiplexing | No (HTTP/2 adds at app layer, loses to TCP HoL) | Yes (native streams) |
| Connection migration | No (tied to IP:port 4-tuple) | Yes (Connection ID survives IP change) |
| TLS | Optional (separate) | Mandatory (integrated) |
| Packet loss handling | Retransmit + cwnd reduction | Per-stream retransmit; cwnd per-connection |
| Ossification risk | High (middleboxes interfere with new TCP options) | Lower (encrypted headers, runs as UDP) |
| User-space implementation | No (kernel) | Yes (can ship library updates without kernel upgrade) |
| Deployment | Universal | All major browsers and curl; servers include nginx, Envoy, HAProxy, and Caddy; falls back to TCP where UDP 443 is blocked |

### 4.4 QUIC Stream Types

| Stream Type | Description |
|-------------|-------------|
| Bidirectional stream | Both ends send on it; HTTP/3 opens one client-initiated bidirectional stream per request/response |
| Server-initiated unidirectional | Server's HTTP/3 control stream (SETTINGS), its QPACK encoder and decoder streams, and server push streams |
| Client-initiated unidirectional | Client's HTTP/3 control stream and its QPACK encoder and decoder streams |

---

## 5. Architecture Diagrams

### TCP vs QUIC Connection Setup

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server

    Note over C,S: TCP + TLS 1.2 — 3 RTTs before data
    C->>S: SYN
    S-->>C: SYN+ACK
    C->>S: ACK
    Note over C,S: RTT 1 — TCP handshake
    C->>S: ClientHello
    S-->>C: ServerHello + Certificate + ServerHelloDone
    Note over C,S: RTT 2 — TLS handshake
    C->>S: Finished
    S-->>C: Finished
    Note over C,S: RTT 3 — TLS key exchange
    C->>S: Application Data
    Note over C,S: First data arrives after 3 RTTs

    Note over C,S: TCP + TLS 1.3 — 2 RTTs
    C->>S: SYN
    S-->>C: SYN+ACK
    Note over C,S: RTT 1 — TCP handshake
    C->>S: ACK + ClientHello
    S-->>C: ServerHello + Finished
    Note over C,S: RTT 2 — TLS 1.3 combined
    C->>S: Application Data
    Note over C,S: First data after 2 RTTs

    Note over C,S: QUIC first connection — 1 RTT
    C->>S: Initial + ClientHello
    S-->>C: Initial + ServerHello
    S-->>C: Handshake + Finished
    Note over C,S: RTT 1 — QUIC + TLS 1.3 combined
    C->>S: Handshake + Finished
    C->>S: Application Data
    Note over C,S: First data after 1 RTT

    Note over C,S: QUIC resumed connection — 0-RTT
    C->>S: Initial + 0-RTT Data
    Note over C,S: 0 RTT — client sends data immediately
    S-->>C: ServerHello + Finished
    C->>S: Application Data
    Note over C,S: Data in flight before handshake completes
```

Every extra round trip before data flows is pure setup tax: TCP with TLS 1.2 spends 3 RTTs before the first application byte, TCP with TLS 1.3 folds the handshake down to 2, and QUIC collapses transport and crypto into a single combined handshake — 1 RTT on a fresh connection, 0 RTT when resuming with a cached session ticket.

**Put simply.** "Time wasted before your first byte = number of round trips × how long one round trip takes. You cannot make the network faster, so the only lever is doing fewer round trips."

RTT count is a protocol property; RTT duration is a physics property. Interviews probe this because candidates reach for compression or bigger servers when the real cost is a fixed multiple of the speed of light.

| Symbol | What it is |
|--------|------------|
| RTT | One round trip — request out, response back. Set by distance and link type |
| RTT count | How many full round trips the protocol demands before app data flows |
| setup latency | `RTT count × RTT`. Pure overhead, identical for a 1-byte and 1-MB response |
| 0-RTT | Resumption: app data rides in the very first packet, using a cached key |

**Walk one example.** The four rows of the diagram above, priced on a 60 ms mobile RTT:

```
  protocol stack            RTTs   setup latency = RTTs x 60 ms
  ------------------------  -----  ---------------------------
  TCP + TLS 1.2               3        180 ms
  TCP + TLS 1.3               2        120 ms
  QUIC, fresh connection      1         60 ms
  QUIC, 0-RTT resumption      0          0 ms

  TLS 1.2  -> QUIC fresh  : 180 - 60 = 120 ms saved   (67% of setup gone)
  TLS 1.2  -> QUIC 0-RTT  : 180 - 0  = 180 ms saved   (all of it)
```

A page that pulls from 4 separate origins at the same time still saves 120 ms, because the four handshakes overlap. Only origins that are found one after another add up: 4 × 120 ms = 480 ms. Note also that 0-RTT is not free of tradeoffs: the first flight is replayable by an attacker, so 0-RTT data must be restricted to idempotent requests — which is why browsers send `GET` but never `POST` in a 0-RTT flight.

### QUIC Head-of-Line Blocking vs TCP

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph TCP["HTTP/2 over TCP — Stream 1 segment lost"]
        direction LR
        T1a(["S1-A"]) --> T1x{"segment<br/>LOST"}
        T2a(["S2-A"]) --> T2b("S2-B") --> T2c("S2-C")
        T3a(["S3-A"]) --> T3b("S3-B") --> T3c("S3-C")
        T1x -.-> Tapp((" app gets<br/>nothing "))
        T2c -.-> Tapp
        T3c -.-> Tapp
    end

    subgraph QUIC["HTTP/3 over QUIC — Stream 1 packet lost"]
        direction LR
        Q1a(["P1-A"]) --> Q1x{"packet<br/>LOST"}
        Q1x -.-> Qretx("stream 1<br/>retransmits")
        Q2a(["P2-A"]) --> Q2b("P2-B") --> Q2c("P2-C") --> Qd2(["delivered"])
        Q3a(["P3-A"]) --> Q3b("P3-B") --> Q3c("P3-C") --> Qd3(["delivered"])
    end

    class T1a,T2a,T3a,Q1a,Q2a,Q3a io
    class T2b,T2c,T3b,T3c frozen
    class T1x,Q1x,Tapp lossN
    class Qretx frozen
    class Q2b,Q2c,Q3b,Q3c,Qd2,Qd3 train
```

TCP's strict in-order delivery means one lost segment on Stream 1 freezes bytes already received for Streams 2 and 3 in the kernel buffer (purple), never reaching the app; QUIC's independent per-stream sequencing means only Stream 1 waits on retransmission while Streams 2 and 3 (green) are delivered immediately.

<!-- clip one-lost-packet-stops-every-answer -->

### QUIC Connection Migration

```mermaid
sequenceDiagram
    participant C as Client (mobile)
    participant S as Server

    Note over C,S: Connected over WiFi — 192.168.1.5:50000 to Server:443
    Note over C: Client hands off WiFi to LTE<br/>new IP 10.0.0.5:50000

    Note over C,S: TCP path
    C->>S: Packet from new IP:port (new 4-tuple)
    S-->>C: Unrecognized — connection dropped
    Note over C,S: Full reconnect + TLS handshake required

    Note over C,S: QUIC path
    C->>S: Packet from new IP, same Connection ID 0xABCDEF1234567890
    S-->>C: Connection ID recognized — path validated
    Note over C,S: No reconnect and no TLS re-handshake, path check costs one RTT
```

TCP identifies a connection by its 4-tuple, so a WiFi-to-LTE IP change looks like a brand-new connection and forces a full reconnect plus TLS re-handshake; QUIC identifies the connection by a Connection ID — variable length, 0 to 20 bytes — that survives the IP change, so the server only needs to validate the new path.

---

## 6. How It Works — Detailed Mechanics

### 6.1 QUIC Packet Structure

QUIC packets are encrypted (unlike TCP headers which are plaintext). Middleboxes see only the header form bit, the version and Connection IDs (long header) or the Destination Connection ID (short header). Header protection masks the packet number:

```
QUIC Packet:
  Header Form:        1 bit (long vs short header)
  Connection ID:      0–160 bits (variable length)
  Packet Number:      1–4 bytes (per-packet space)
  Payload:            QUIC frames (encrypted with TLS 1.3)

QUIC Frames (inside encrypted payload):
  STREAM frame:       stream ID, offset, data
  ACK frame:          ACK ranges, delays
  CRYPTO frame:       TLS handshake data
  RESET_STREAM:       abort a stream
  STOP_SENDING:       request stream abort
  MAX_DATA:           connection-level flow control
  MAX_STREAM_DATA:    stream-level flow control
  NEW_CONNECTION_ID:  for migration
  RETIRE_CONNECTION_ID: garbage collect old connection IDs
```

### 6.2 0-RTT Security Considerations

0-RTT data can be replayed by an attacker who intercepts the ClientHello. A server that processes 0-RTT data must make it idempotent (safe to execute multiple times). Neither QUIC nor HTTP/3 enforces this. RFC 8470 gives the tools: a proxy marks forwarded early data with `Early-Data: 1`, and a server answers `425 Too Early` to make the client retry after the handshake. Browsers send only safe methods (GET, HEAD, OPTIONS) in 0-RTT. Applications must not use 0-RTT for non-idempotent operations.

### 6.3 DTLS (Datagram TLS)

DTLS adapts TLS for datagram transport. It adds:
- Sequence numbers and replay protection (UDP provides no ordering)
- Retransmission for handshake messages
- Record epoch tracking (to handle reordering)

DTLS is used for WebRTC data channels, VPN tunnels (WireGuard uses its own crypto but similar approach), and any UDP protocol needing encryption without switching to TCP.

### 6.4 UDP Amplification Attacks

DNS servers answer short queries with large responses. An attacker sends DNS queries with a spoofed source IP (the victim's IP). The DNS server sends large responses to the victim, amplifying traffic 10–100x. This is a UDP amplification DDoS attack. Mitigation: resolvers apply Response Rate Limiting (RRL) per source prefix and refuse recursion to clients outside their own network, and networks apply BCP 38 ingress filtering so spoofed source addresses never leave the attacker's ISP. DNSSEC does not help here, because signed responses are larger and amplify more.

QUIC includes anti-amplification limits: until the server validates the client's address (3-way equivalent), the server sends at most 3x the bytes received. This prevents QUIC from being used as an amplification attack vector.

```mermaid
sequenceDiagram
    participant A as Attacker
    participant R as DNS Resolver
    participant V as Victim

    A->>R: DNS query, about 50 bytes<br/>spoofed source = Victim IP
    Note over A,R: attacker's real address is never revealed
    R-->>V: DNS response, up to 5 KB<br/>sent to the spoofed victim IP
    Note over R,V: 10x to 100x amplification —<br/>the resolver becomes an unwitting cannon

    Note over R: mitigation — Response Rate Limiting<br/>plus BCP 38 ingress filtering
    Note over A,V: QUIC's anti-amplification rule — server replies with<br/>at most 3x bytes received until the client address is validated
```

The attacker never queries from its own address; a tiny spoofed request triggers a large reply aimed at the victim, amplifying traffic 10 to 100x and turning the resolver into the attack's cannon. QUIC closes this loophole for itself by capping server-to-client bytes at 3x what it has received until the client's address is validated.

**What this actually says.** "Amplification factor is just reply size divided by request size — and it is the attacker's force multiplier, because they only have to pay for the small half."

The number that matters is not how much traffic hits the victim; it is how much *uplink the attacker had to own* to produce it. QUIC's `3x` cap and DNS's RRL both attack the same term: they shrink the numerator.

| Symbol | What it is |
|--------|------------|
| request size (~50 B) | What the attacker spends per shot, from their own uplink |
| response size (up to 5 KB) | What the resolver fires at the victim |
| amplification factor | response ÷ request. The whole point of the attack |
| QUIC's `3x` | Hard cap: server may send at most 3 × bytes received pre-validation |

**Walk one example.** An attacker with a single 100 Mbps uplink:

```
  amplification factor = 5000 B reply / 50 B query = 100x

  attacker uplink            = 100 Mbps
  queries they can send      = 100e6 / (50 x 8)  = 250,000 queries/sec
  traffic delivered to victim = 250,000 x 5000 x 8 = 10,000 Mbps = 10 Gbps

  100 Mbps of attacker capacity  ->  10 Gbps at the victim
```

Now apply QUIC's rule to the same shot:

```
  QUIC pre-validation cap = 3 x bytes received
  attacker sends 50 B  ->  server may return at most 150 B

  amplification factor = 150 / 50 = 3x
  same 100 Mbps uplink now delivers 300 Mbps, not 10 Gbps
  ratio of harm removed = 10000 / 300 = 33x weaker
```

**Why the cap is `3` and not `1`.** A `1x` cap would forbid the server from ever sending more than it received, which breaks the legitimate handshake: the server's certificate chain alone is several KB. RFC 9000 also makes the client pad every datagram that carries an Initial packet to at least 1,200 bytes, and servers drop smaller ones, so the 50-byte shot above is not possible against QUIC. The real budget before validation is 3 x 1,200 = 3,600 bytes per client datagram. A certificate chain larger than that costs an extra round trip, which is why QUIC servers keep chains short or use certificate compression (RFC 8879). Without the cap, QUIC servers would be exactly as attractive a reflector as open DNS resolvers.

### 6.5 QUIC CPU Cost and Kernel Offloads (UDP GSO, GRO, Pacing)

TCP gets decades of kernel and NIC help: an application hands the kernel 64 KB in one `send()`, TSO (TCP segmentation offload) cuts it into MTU-sized packets on the NIC, and GRO/LRO merge received packets before the stack sees them. A naive QUIC server gets none of that. Every 1,200-byte packet is one `sendmsg()`, one full trip down the UDP/IP stack, one AEAD encryption plus header protection in user space, and every ACK is parsed in user space too.

Measured cost:

- Cloudflare (quiche in NGINX, Linux 5.3, h2load fetching a 100 MB file 10 times): one `sendmsg()` per packet topped out at 80-90 MB/s and made 904,539 `sendmsg()` calls. With UDP GSO the same transfer needed 18,824 calls, about 48x fewer, and throughput rose sharply; GSO plus `sendmmsg()` was faster still.
- Zhang et al., "QUIC is not Quick Enough over Fast Internet" (WWW 2024): on fast links the UDP + QUIC + HTTP/3 stack delivered up to 45.2% lower data rate than TCP + TLS + HTTP/2, and the gap grew with bandwidth. The cause was receiver-side processing: too many small packets and user-space ACK handling.

**UDP GSO (`UDP_SEGMENT`, Linux 4.18).** The sender passes one large buffer plus a segment size, either as a socket option or per call as a `cmsg`. The kernel walks the stack once and splits the buffer into datagrams at the bottom, in software or on a NIC that supports UDP segmentation offload (`ethtool -k eth0 | grep tx-udp-segmentation`). Every segment except the last must be exactly `gso_size` bytes, and one call carries up to 64 segments (128 from Linux 6.9, `UDP_MAX_SEGMENTS`).

```
  without GSO: 40 packets of 1,200 B
    app ---sendmsg---> UDP -> IP -> qdisc -> driver     x 40 syscalls, 40 stack walks

  with GSO: one 48,000 B buffer, gso_size = 1,200
    app ---sendmsg---> UDP -> IP -> qdisc -> driver     x 1 syscall, 1 stack walk
                                                |
                                       split into 40 datagrams
                                       (kernel or NIC USO)
```

**UDP GRO (`UDP_GRO` socket option, Linux 5.0).** The receive-side mirror: the kernel coalesces consecutive datagrams of one flow into a single large buffer and reports the segment size in a `cmsg`, so `recvmsg()` returns dozens of packets at once. It cuts per-packet stack cost on receive, which is the bottleneck the WWW 2024 paper found; `recvmmsg()` cuts only the syscall count.

**Pacing.** RFC 9002 tells QUIC senders to pace rather than burst a whole congestion window. GSO pulls the other way: a full GSO batch leaves the NIC back to back at line rate. Production stacks reconcile the two by capping the batch size and giving each batch a send time: `SO_TXTIME` (Linux 4.19) with the `fq` qdisc, which honours earliest departure times from Linux 4.20, holds each GSO batch until its timestamp, or `SO_MAX_PACING_RATE` lets `fq` pace the socket as a whole.

| Lever | What it removes | Where |
|---|---|---|
| `sendmmsg()` / `recvmmsg()` | Syscalls only; each datagram still walks the stack | Linux 3.0+ |
| UDP GSO (`UDP_SEGMENT`) | Send-side stack walks; NIC USO moves segmentation to hardware | Linux 4.18+ |
| UDP GRO (`UDP_GRO`) | Receive-side stack walks | Linux 5.0+ |
| `SO_TXTIME` + `fq` | Bursts from large GSO batches | Linux 4.20+ |
| ACK frequency extension (`draft-ietf-quic-ack-frequency`) | ACK packets the peer must send and you must parse | Implementation support varies |
| AES-GCM with AES-NI / VAES | Per-packet crypto cost | CPU and TLS library |

### 6.6 Debugging QUIC: qlog and qvis

The TCP debugging kit does not work on QUIC. `tcpdump` sees encrypted payloads and encrypted packet numbers, and `ss -ti` shows nothing because congestion window, RTT, and loss state live inside the user-space library. Two replacements:

- **qlog** (`draft-ietf-quic-qlog-main-schema-14` plus the QUIC event definitions in `draft-ietf-quic-qlog-quic-events-13`, both Internet-Drafts, not RFCs) is a structured event log written by the endpoint itself: `quic:packet_sent`, `quic:packet_received`, `quic:packet_lost`, and `quic:recovery_metrics_updated` events carrying `congestion_window`, `bytes_in_flight`, and `smoothed_rtt`. quiche and quic-go write one file per connection when `QLOGDIR` is set, and ngtcp2's example client and server take `--qlog-dir`; the files are JSON text sequences (`.sqlog`).
- **qvis** (`qvis.quictools.info`) loads qlog files and draws the packet sequence diagram, the congestion-window and RTT graph over time, and per-stream multiplexing, which shows head-of-line blocking or a flow-control stall directly.

For wire-level checks, set `SSLKEYLOGFILE` on the client and give the key log to Wireshark, which then decrypts the QUIC frames. qlog answers "what did the stack decide"; the decrypted capture answers "what was on the wire".

---

## 7. Real-World Examples

**DNS over UDP**: A DNS query for an A record is typically 30–50 bytes. The response is 50–500 bytes. Round-trip to a recursive resolver is 1–10ms. The simplicity of UDP (no handshake) is ideal — the response latency is the round-trip time to the resolver, nothing more.

**Cloudflare QUIC deployment**: Cloudflare turned on HTTP/3 across its edge in September 2019. Its April 2020 comparison measured an average time to first byte of 176 ms over HTTP/3 against 201 ms over HTTP/2, about 12.4% faster, from the shorter handshake. Full page loads did not improve: HTTP/3 trailed HTTP/2 by 1-4% on average in North America, which Cloudflare attributed to BBR v1 on its HTTP/2 stack against CUBIC on its HTTP/3 stack.

**Google QUIC history**: Google invented QUIC internally, used it for YouTube and Google Search, and then standardized it as RFC 9000. The standardized QUIC (IETF QUIC) differs from Google QUIC in several ways, but the core ideas are the same.

**WebRTC and UDP**: Video calls in browsers use WebRTC, which uses RTP/SRTP over UDP. ICE (Interactive Connectivity Establishment) and STUN/TURN protocols handle NAT traversal. The reason for UDP: a 200ms delayed video frame is worse than a dropped frame. The jitter buffer at the receiver handles minor packet reordering.

---

## 8. Tradeoffs

| Protocol | Overhead | Reliability | Latency | Use Case |
|----------|---------|-------------|---------|----------|
| UDP | 8 bytes | None | Lowest | DNS, NTP, gaming, streaming |
| TCP | 20+ bytes | Full | 1 RTT to connect; a lost segment stalls all later bytes | HTTP, databases, file transfer |
| QUIC | ~20 bytes + overhead | Per-stream | 0-1 RTT | HTTP/3, WebTransport |
| DTLS/UDP | ~13 bytes | Encryption only | Low | VoIP with security |

| QUIC Feature | Benefit | Cost |
|-------------|---------|------|
| 0-RTT | Faster on resumption | Replay attack risk |
| Connection migration | Mobile continuity | Increased server state |
| Encrypted headers | Reduces middlebox ossification | Cannot use transparent proxies |
| User-space | Fast protocol evolution | Higher CPU than kernel TCP: up to 45.2% lower data rate than TCP + TLS + HTTP/2 on fast links (Zhang et al., WWW 2024) until GSO, GRO, and pacing offloads are on (§6.5) |

---

## 9. When to Use / When NOT to Use

**Use UDP when**: Your application can tolerate loss (streaming, gaming), you implement your own reliability selective to what you need, or the message fits in one datagram and you need minimum latency (DNS, NTP).

**Do not use UDP when**: Your application assumes delivery guarantees (financial transactions, database operations, file transfer), or you do not have the engineering bandwidth to implement error handling.

**Use QUIC/HTTP/3 when**: Building APIs for mobile clients (frequent IP changes benefit from connection migration), serving high-throughput endpoints with multiple parallel resources (avoids TCP HoL blocking), or when TLS 1.3 0-RTT session resumption is important for latency.

**Do not use QUIC when**: Your network infrastructure does not allow UDP (some enterprise firewalls block UDP on port 443), or you need transparent load balancing that inspects TCP headers.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["choose a<br/>transport"]) --> lossTol{"tolerates<br/>packet loss?"}

    lossTol -->|"no"| needsMux{"need HoL-free streams,<br/>0-RTT, or IP roaming?"}
    lossTol -->|"yes"| fitsOne{"fits in one<br/>datagram?"}

    needsMux -->|"no"| tcp(["TCP<br/>HTTP, databases"])
    needsMux -->|"yes"| udpOk{"path allows<br/>UDP on 443?"}

    udpOk -->|"yes"| quic(["QUIC<br/>HTTP/3, many streams"])
    udpOk -->|"blocked"| fallback(["TCP<br/>HTTP/2 fallback"])

    fitsOne -->|"yes"| udp(["UDP<br/>DNS, NTP"])
    fitsOne -->|"no"| custom(["UDP + app-level<br/>selective reliability"])

    class start io
    class lossTol,needsMux,fitsOne,udpOk mathOp
    class tcp,fallback frozen
    class quic,custom train
    class udp req
```

The two questions that actually decide the protocol are loss tolerance and whether the network path even permits UDP on port 443 — everything else in the four bullets above is a refinement of one of these two branches.

---

## 10. Common Pitfalls

**UDP buffer overflow**: UDP sockets have a receive buffer (default ~128–212 KB on Linux). If the application does not call recvfrom() fast enough, the kernel drops incoming datagrams. No error is reported to the sender — the datagrams are silently lost. High-rate UDP receivers must use large buffers (sysctl `net.core.rmem_max`) and process datagrams in tight loops or use recvmmsg() to batch receive.

**Multicast routing configuration**: UDP multicast requires IGMP snooping on switches and multicast routing between subnets. Not all cloud environments support multicast. Applications relying on multicast service discovery (Hazelcast auto-discovery, JGroups) fail silently in cloud environments that block multicast.

**QUIC blocked by enterprise firewalls**: Many enterprise firewalls block UDP on port 443 or rate-limit UDP. QUIC clients must fall back to TCP gracefully. Google's GQUIC had a 3-second fallback timer — causing worse performance than TCP-only when QUIC is blocked. Proper QUIC implementations detect QUIC-blocking quickly and fall back without the user noticing.

**Running a QUIC server without UDP GSO and GRO**: A server that sends one 1,200-byte datagram per `sendmsg()` pays one syscall, one stack walk, and one encryption per packet. In Cloudflare's test that meant 904,539 `sendmsg()` calls for 1 GB, against 18,824 with GSO. Check that the QUIC library enables `UDP_SEGMENT` and `UDP_GRO`, that the kernel is 5.0 or later, and that the container or VM network path does not disable them, before concluding HTTP/3 is slower than HTTP/2.

**One UDP socket shared by many threads**: Each `recvfrom()` call is thread-safe and returns one whole datagram, but all threads compete for one receive queue, so adding threads stops helping at high packet rates. Use SO_REUSEPORT to create per-thread sockets all bound to the same port. Kernel distributes packets using a 4-tuple hash.

---

## 11. Technologies & Tools

| Tool/Library | Purpose |
|-------------|---------|
| `quiche` (Cloudflare) | Rust QUIC library |
| `msquic` (Microsoft) | C QUIC implementation |
| `lsquic` (LiteSpeed) | C QUIC library with HTTP/3 |
| `nghttp3` | HTTP/3 library |
| `ngtcp2` | QUIC transport library |
| Nginx (1.25+) | HTTP/3 support via QUIC |
| Envoy Proxy | HTTP/3 / QUIC support |
| Netty | Java NIO with UDP; QUIC codec (`netty-codec-classes-quic`) in core since 4.2.1 and HTTP/3 (`netty-codec-http3`) since 4.2.2 |
| Wireshark | QUIC dissector (decrypts with key log file) |
| qlog | Endpoint-written QUIC event log (`QLOGDIR` in quiche and quic-go, `--qlog-dir` in ngtcp2's examples) |
| qvis | Browser visualizer for qlog: sequence diagram, congestion graph, stream multiplexing |
| `ethtool` | Shows whether the NIC offers UDP segmentation offload (`tx-udp-segmentation`) |
| QUIC Interop Runner | Interoperability test matrix that runs every major QUIC implementation against every other |
| `curl --http3` | HTTP/3 client testing |

---

## 12. Interview Questions with Answers

**Q: Your HTTP/3 endpoint delivers less throughput than HTTP/2 on the same server and uses more CPU. Why, and what fixes it?**
**Short:** A naive QUIC stack pays a syscall, a stack walk, and user-space crypto and ACK work per 1,200-byte packet; UDP GSO, UDP GRO, and paced batches remove most of that.

TCP sends 64 KB per `send()` and the NIC segments it (TSO), while GRO merges received packets, so the kernel stack runs once per large buffer. QUIC in user space without offloads runs the whole UDP/IP path, AEAD encryption, and header protection for every datagram, and parses every ACK in user space. Zhang et al. (WWW 2024) measured up to 45.2% lower data rate than TCP + TLS + HTTP/2 on fast links, caused by receiver-side packet and ACK processing. The fixes: UDP GSO (`UDP_SEGMENT`, Linux 4.18) to send up to 64 segments per call (128 from Linux 6.9), which cut Cloudflare's `sendmsg()` count about 48x; UDP GRO (`UDP_GRO`, Linux 5.0) to coalesce on receive; `SO_TXTIME` with `fq` to pace those batches; and the ACK frequency extension where both peers support it. `recvmmsg()` alone helps less because each datagram still walks the stack.

**Q: How do you debug a slow QUIC connection when tcpdump and ss show nothing useful?**
**Short:** Turn on qlog in the QUIC library (QLOGDIR in quiche and quic-go) and open the file in qvis; decrypt captures in Wireshark with SSLKEYLOGFILE when you need the wire view.

QUIC encrypts its packet numbers and frames, so `tcpdump` cannot see ACKs or retransmissions, and congestion state lives in the user-space library, so `ss -ti` has nothing to report. qlog (`draft-ietf-quic-qlog-main-schema` and `draft-ietf-quic-qlog-quic-events`, both Internet-Drafts) is the endpoint's own structured log of `quic:packet_sent`, `quic:packet_received`, `quic:packet_lost`, and `quic:recovery_metrics_updated` events with `congestion_window`, `bytes_in_flight`, and `smoothed_rtt`; quiche and quic-go write it per connection when `QLOGDIR` is set, and ngtcp2's examples take `--qlog-dir`. qvis turns it into a packet sequence diagram, a congestion and RTT graph, and a stream multiplexing view, which shows whether the stall was loss, a flow-control limit, or the application not reading. For on-wire verification, export `SSLKEYLOGFILE` from the client and load it into Wireshark.

**Q: What does UDP provide that IP does not?**
**Short:** UDP adds only port-based multiplexing and a payload checksum on top of what IP already provides.

UDP adds port numbers (multiplexing — distinguishing applications on the same host) and a checksum (error detection — verifying payload integrity). That is all. IP provides addressing and routing; UDP provides nothing beyond those two additions.

**Q: Why is UDP preferred for DNS?**
**Short:** A DNS query over UDP completes in one round trip, while TCP would add a full handshake RTT first.

DNS queries and responses typically fit in a single datagram. A DNS query takes 1 RTT over UDP — just the network round-trip time. TCP would add at least 1 RTT for the handshake before any data flows. For millions of DNS lookups per second, the latency and state overhead of TCP is unacceptable. Large DNSSEC responses use TCP as a fallback.

**Q: Does QUIC remove all head-of-line blocking?**
**Short:** It removes blocking across streams, but a lost packet still stalls its own stream, a QPACK reference can wait for a header insert, and a single-stream transfer gains nothing.

QUIC removes the transport-level case that HTTP/2 over TCP has, where one lost segment stalls every stream on the connection ([HTTP Protocols](../http_protocols/http_protocols.md) covers that problem). Three kinds of blocking remain. First, data inside one stream is still delivered in order, so a lost packet stalls the stream it carried until the retransmission arrives. Second, QPACK header compression can block a stream: a header block that refers to a dynamic-table entry must wait until the encoder stream delivers that insert. The decoder limits this with `SETTINGS_QPACK_BLOCKED_STREAMS`, and an encoder that wants no blocking can use only acknowledged entries. Third, a workload with one stream, such as a single large download, has no other streams to keep moving, so QUIC gives it no HoL benefit at all. Connection-level flow control can also stall every stream when one slow stream holds the shared window.

**Q: How does QUIC achieve 0-RTT connection establishment?**
**Short:** QUIC reuses a cached session ticket from an earlier handshake to send application data in the very first packet.

On the first connection, QUIC completes a 1-RTT handshake. The server sends a session ticket containing keying material. On subsequent connections from the same client, the client uses the cached ticket to encrypt early data (0-RTT data) and sends application data in the first packet, before the handshake completes. The server can process this data immediately (with replay protection considerations).

**Q: What is connection migration in QUIC and why does it matter?**
**Short:** QUIC identifies connections by a Connection ID rather than IP:port, so a client can switch networks without reconnecting.

QUIC connections are identified by a Connection ID, not by the IP:port 4-tuple. When a mobile client's IP changes (WiFi to LTE), the client sends a packet with the same Connection ID from the new address. The server validates the new path and migrates the connection without re-establishing TLS. For mobile users, this eliminates reconnect overhead on network switches.

**Q: What are the security implications of 0-RTT data?**
**Short:** 0-RTT data can be replayed by an attacker, so only idempotent requests like GET may safely use it.

0-RTT data can be replayed by an attacker who captures the ClientHello and reuses it. The server must treat 0-RTT data as idempotent — only safe operations (HTTP GET, HEAD) should be accepted. Neither QUIC nor HTTP/3 enforces this: browsers send only safe methods in 0-RTT, and a server can answer `425 Too Early` (RFC 8470) to push a replayable request past the handshake. Applications must not process 0-RTT data for state-changing operations without idempotency guarantees.

**Q: What is DTLS and where is it used?**
**Short:** DTLS adapts TLS for UDP, adding replay protection and retransmission for lost handshake messages.

DTLS (Datagram TLS) adapts TLS for UDP. It adds replay protection (sequence numbers), retransmission for lost handshake messages, and record epoch tracking for out-of-order datagrams. DTLS is used in WebRTC for peer-to-peer data channels, SRTP key negotiation, and VPN solutions over UDP.

**Q: How does UDP amplification work and how does QUIC prevent it?**
**Short:** QUIC caps server-to-client bytes at 3x what it has received until the client's address is validated, blocking amplification.

UDP is connectionless, so the source IP in a packet is trivially spoofed. An attacker sends small UDP requests (e.g., DNS queries) with the victim's IP as the source. Servers respond with large replies to the victim, amplifying traffic. QUIC prevents amplification by limiting server-to-client traffic to 3x received bytes until the client's address is validated (via the handshake completing), preventing QUIC servers from being used as amplifiers.

**Q: What is the difference between QUIC streams and HTTP/2 streams?**
**Short:** HTTP/2 streams share one TCP connection and suffer TCP head-of-line blocking; QUIC streams are independently sequenced.

HTTP/2 streams are application-level multiplexing inside a single TCP connection. A single TCP segment loss stalls all HTTP/2 streams (TCP HoL blocking). QUIC streams are transport-level multiplexing — each stream is independently sequenced and acknowledged at the QUIC layer. A single QUIC packet loss only stalls the stream(s) whose data was in that packet. QUIC also provides per-stream and per-connection flow control independently.

**Q: When would you choose HTTP/2 over HTTP/3?**
**Short:** Choose HTTP/2 when infrastructure blocks UDP or QUIC's engineering cost outweighs its latency benefit.

Choose HTTP/2 when: (1) your infrastructure (load balancers, firewalls) does not support UDP 443 or QUIC; (2) clients are in a controlled network (not mobile); (3) the engineering cost of HTTP/3 is not justified by the marginal latency improvement. HTTP/3 wins decisively for mobile users, high-packet-loss environments, and endpoints serving many parallel resources.

**Q: How does recvmmsg() improve UDP server performance?**
**Short:** recvmmsg() receives many datagrams in one system call, cutting syscall overhead for high-rate UDP servers.

recvmmsg() is a Linux system call that receives multiple datagrams in a single system call (batch receive). For high-rate UDP applications (10+ Gbps network), the fixed cost of one system call per datagram is prohibitive. recvmmsg() with batch size 64 reduces system calls by 64x, significantly improving throughput. sendmmsg() provides the same benefit for batch sends.

**Q: What is selective reliability and why do game engines implement it over UDP?**
**Short:** Game engines send stale position updates unreliably but retry critical events like damage until acknowledged.

Game engines need to send high-frequency position updates (60–120 per second) where each update supersedes the previous. Reliable delivery of stale positions is useless and wasteful. But some events (player damage, item pickup, game state changes) must be delivered reliably. UDP allows game engines to implement selective reliability: unreliable delivery for frequent state updates, and a simple stop-and-wait or sliding window for critical events. This is more efficient than TCP, which would reliably deliver every stale position update.

**Q: What is SO_REUSEPORT and why is it needed for high-throughput UDP servers?**
**Short:** SO_REUSEPORT lets multiple threads each bind the same UDP port so the kernel spreads packets across them.

SO_REUSEPORT lets multiple threads each bind their own socket to the same UDP port, with the kernel hashing packets across them by 4-tuple. Without it, all threads call `recvfrom()` on one shared socket. That is safe without a lock in the application, and each call returns one whole datagram, but the threads compete for one receive queue, which is the bottleneck at high packet rates. With SO_REUSEPORT, each thread gets its own receive queue and can process packets independently, scaling UDP receive throughput roughly linearly with thread count on multi-core hosts. Use SO_REUSEPORT for any UDP server expected to handle more than a few hundred thousand packets per second.

**Q: Why does UDP multicast-based service discovery often fail silently in cloud environments?**
**Short:** Cloud networks often silently drop multicast traffic, so multicast-based service discovery fails without any error.

Multicast delivery depends on IGMP snooping and multicast routing that most cloud environments disable or do not support across virtual networks. Tools like Hazelcast's auto-discovery and JGroups rely on multicast to find cluster members without a central registry, and when the underlying cloud network drops multicast traffic, these libraries simply never receive discovery packets rather than raising a clear error. The failure is silent because nothing in the multicast send path reports back that delivery failed — the sender has no way to know no one received the packet. Avoid multicast-based discovery in cloud deployments and use a registry-based mechanism instead, such as Kubernetes DNS, Consul, or a cloud provider's service discovery API.

**Q: What is QUIC's ossification resistance and why does header encryption matter?**
**Short:** QUIC encrypts nearly its whole packet so middleboxes cannot ossify around unencrypted header fields as TCP's did.

Ossification is when middleboxes come to depend on a protocol's unencrypted header fields, making the protocol practically impossible to evolve later. TCP has ossified badly this way — new TCP options are frequently stripped or mishandled by middleboxes only ever tested against fields common decades ago. QUIC encrypts almost its entire packet, exposing only a few header bits, the version (long header only) and the Connection IDs, while header protection masks even the packet number, so middleboxes have almost nothing to ossify around, and the protocol can keep evolving via software updates without waiting on middlebox vendors. This is also why QUIC runs over UDP rather than as a new IP-level protocol — UDP is the one transport virtually every middlebox already passes through untouched.

**Q: How does QUIC's per-stream and per-connection flow control work?**
**Short:** QUIC enforces flow control with MAX_DATA for the connection and MAX_STREAM_DATA for each stream independently.

QUIC enforces flow control at two levels — MAX_DATA for the whole connection and MAX_STREAM_DATA for each individual stream. Both frame types advertise how many more bytes the sender may send before the receiver grants additional room, and a single stream hitting its MAX_STREAM_DATA limit blocks only that stream, not the connection, unless the connection-level MAX_DATA limit is also reached. This mirrors the same per-stream independence that gives QUIC its head-of-line-blocking immunity. The receiver sends updated MAX_DATA and MAX_STREAM_DATA frames as it consumes buffered data, growing the sender's allowed window incrementally, which lets an application bound both total connection memory and the memory used by any single misbehaving or slow stream.

---

## 13. Best Practices

- Use UDP for stateless, latency-sensitive, loss-tolerant workloads; always implement application-level sequence numbers if ordering matters.
- For UDP servers with high packet rate, set SO_RCVBUF to at least 4 MB and sysctl `net.core.rmem_max` accordingly.
- Enable QUIC/HTTP/3 on public-facing APIs with a graceful fallback to HTTP/2 for clients where UDP is blocked.
- Never use 0-RTT QUIC for non-idempotent operations; treat 0-RTT data like an HTTP GET.
- Use recvmmsg() for high-throughput UDP receivers (>1 Gbps).
- For a QUIC server, confirm UDP GSO (`UDP_SEGMENT`) and GRO (`UDP_GRO`) are on and pace GSO batches with `SO_TXTIME` and the `fq` qdisc.
- Turn on qlog (`QLOGDIR`, or `--qlog-dir` for ngtcp2) in staging and for sampled production connections; it is the only view of QUIC congestion state.
- Implement application-level heartbeats over UDP to detect silent connection loss (no FIN/RST in UDP).
- When implementing custom protocols over UDP, handle reordering, duplication, and loss explicitly.

---

## 14. Case Study

**Problem**: A real-time multiplayer game server was dropping ~2% of UDP state update packets at 60 Hz per player. The engineering team debated whether to switch to TCP for reliability.

**Analysis**:
- State updates: 60/s per player, each 200 bytes. Loss of a state update means the client renders a slightly stale position for ~16ms. Acceptable.
- Critical events (damage, respawn, game state): 1–5/s per player. Loss causes game inconsistency. Must be reliable.
- TCP option rejected: TCP's reliability would buffer state updates behind retransmitted old state updates. A 100ms TCP retransmit would stall delivery of 6 state updates, causing visible jitter worse than 2% random loss.

**Solution**: Custom reliability layer over UDP:
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    dg(["UDP datagram<br/>4B seq + 4B ack + 1B flag"]) --> flag{"reliability<br/>flag?"}
    flag -->|"0: state update"| noretx("no retransmit<br/>discard out-of-order")
    flag -->|"1: critical event"| retx("retransmit until ack<br/>50ms timeout, 3 retries")
    retx --> dedupe("dedupe by<br/>event ID")
    noretx --> rate1(["60 updates/s"])
    dedupe --> rate2(["99.997% delivered"])
    noretx -.-> batch("batch ACK<br/>8 seq# per bitfield")
    dedupe -.-> acknow(["ACK at once"])
    batch --> ackrate(["ACK rate<br/>60/s to 7.5/s"])

    class dg io
    class flag,batch mathOp
    class noretx,rate1 req
    class retx,dedupe,acknow frozen
    class rate2 train
    class ackrate base
```

The reliability flag is the routing decision: state updates take the no-retransmit path (cyan) since a stale position is worthless, while critical events take the retry-until-ack path (purple) since losing a damage or respawn event breaks game consistency; batching the acks of the state updates into one 8-slot bitfield then cuts that ack rate 8x (60/s to 7.5/s). A critical event is acked at once, because 8 packets take 133 ms and its retry timer is 50 ms.

<!-- clip lost-position-is-skipped-lost-hit-is-resent -->

After deploying this hybrid approach: critical events delivered 99.997% of the time, state update loss of 2% remained unchanged but was acceptable, and player-perceived jitter was eliminated compared to TCP. This is the approach used by every major game engine (Valve's Source engine, Epic's NetDriver, Unity Netcode).
