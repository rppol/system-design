# OSI Model & Networking

## 1. Concept Overview

The OSI (Open Systems Interconnection) model is a conceptual framework that standardizes how network communication functions are divided into seven distinct layers. Each layer has a specific purpose and communicates only with the layers directly above and below it. The TCP/IP model collapses these into a 4-layer practical stack. Understanding both models is essential for diagnosing network issues, understanding protocol behavior, and designing systems that interact correctly with infrastructure.

Every byte transmitted across the internet passes through all layers twice — down the stack at the sender, up the stack at the receiver. A single HTTP request encapsulates data through Ethernet frames, IP packets, TCP segments, and finally application-layer bytes.

---

## 2. Intuition

> **One-line analogy**: The OSI model is like an international postal system — each layer handles a specific concern: the application writes a letter (Layer 7), the transport layer puts it in an envelope with delivery guarantees (Layer 4), the network layer addresses it for routing across countries (Layer 3), and the data link layer handles local delivery within a city block (Layer 2).

**Mental model**: Think of encapsulation as nesting dolls. Each layer wraps the payload from the layer above with its own header (and sometimes trailer), adding addressing, error checking, or sequencing information. When the packet arrives at the destination, each layer strips its header and passes the payload up.

**Why it matters**: When a backend service has connection timeouts, you need to know whether the problem is at Layer 3 (routing failure), Layer 4 (TCP handshake timeout), or Layer 7 (application-level timeout). Network engineers and backend engineers speak different languages unless both understand the OSI model.

**Key insight**: The OSI model is a reference model — real protocols often span layers or skip layers. Ethernet operates at Layers 1 and 2. IP operates at Layer 3. TCP/UDP at Layer 4. TLS at Layer 5/6. HTTP at Layer 7.

---

## 3. Core Principles

- **Encapsulation**: Each layer adds its header to the payload from the layer above. Data flows down the stack at sender, up at receiver.
- **Layer independence**: Each layer uses services from the layer below and provides services to the layer above, without knowing the internal implementation of other layers.
- **Protocol Data Unit (PDU)**: Each layer has a name for its PDU — Layer 7: data, Layer 4: segment (TCP)/datagram (UDP), Layer 3: packet, Layer 2: frame, Layer 1: bits.
- **Peer communication**: Logically, Layer N at the sender communicates with Layer N at the receiver via the protocol at that layer, even though physically data traverses all layers.

---

## 4. Types / Architectures / Strategies

### 4.1 OSI 7-Layer Model

| Layer | Name | PDU | Protocols | Role |
|-------|------|-----|-----------|------|
| 7 | Application | Data | HTTP, HTTPS, FTP, SMTP, DNS, DHCP | User-facing services, application logic |
| 6 | Presentation | Data | TLS, JPEG, ASCII, gzip | Data encoding, encryption, compression |
| 5 | Session | Data | RPC, NetBIOS, SMB | Session management, dialog control |
| 4 | Transport | Segment/Datagram | TCP, UDP, SCTP | End-to-end delivery, flow control, error recovery |
| 3 | Network | Packet | IP (v4/v6), ICMP, IGMP | Logical addressing, routing across networks |
| 2 | Data Link | Frame | Ethernet, Wi-Fi (802.11), ARP, VLAN | Node-to-node delivery on the same network segment |
| 1 | Physical | Bits | Ethernet cables, fiber, Wi-Fi signals | Bit transmission over physical medium |

### 4.2 TCP/IP 4-Layer Model (Practical)

| TCP/IP Layer | Maps to OSI Layers | Key Protocols |
|--------------|-------------------|---------------|
| Application | 5, 6, 7 | HTTP, DNS, SMTP, TLS |
| Transport | 4 | TCP, UDP |
| Internet | 3 | IP, ICMP |
| Network Access | 1, 2 | Ethernet, Wi-Fi, ARP |

### 4.3 Important Layer-3 Concepts

- **IP Addressing**: IPv4 (32-bit), IPv6 (128-bit). Classless Inter-Domain Routing (CIDR) for prefix notation (e.g., 192.168.1.0/24).
- **Routing**: Routers forward packets based on routing tables. Static routes vs. dynamic routing (OSPF, BGP).
- **ICMP**: Internet Control Message Protocol — used for diagnostics (ping = ICMP Echo Request/Reply, traceroute = ICMP TTL exceeded).
- **TTL (Time To Live)**: Each router decrements TTL by 1. When TTL reaches 0, packet is dropped and ICMP "TTL exceeded" is sent back.

### 4.4 Important Layer-2 Concepts

- **MAC Address**: 48-bit hardware address, unique per NIC. Used for local delivery.
- **ARP (Address Resolution Protocol)**: Resolves IP to MAC within a subnet. ARP request is broadcast; ARP reply is unicast.
- **Switch**: Operates at Layer 2. Maintains a MAC address table (CAM table) mapping ports to MAC addresses. Avoids flooding after learning.
- **VLAN**: Virtual LAN — logical segmentation of Layer 2 networks. Tagged in Ethernet frame (802.1Q, 4-byte VLAN tag).

---

## 5. Architecture Diagrams

### Packet Encapsulation Lifecycle

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SA(["Sender Application<br/>HTTP request bytes"]) --> S7("L7 Application<br/>add HTTP headers")
    S7 --> S4("L4 Transport<br/>+TCP hdr: port, seq, ack")
    S4 --> S3("L3 Network<br/>+IP hdr: src/dst IP, TTL")
    S3 --> S2("L2 Data Link<br/>+Eth hdr/trailer: MAC, FCS")
    S2 --> S1(["L1 Physical<br/>bits on wire"])
    S1 -->|"traverses routers<br/>and switches"| R1(["Receiver L1 Physical<br/>bits to frame"])
    R1 --> R2("L2 Data Link<br/>strip Eth, verify FCS")
    R2 --> R3("L3 Network<br/>strip IP, route, check TTL")
    R3 --> R4("L4 Transport<br/>strip TCP, reassemble, verify seq")
    R4 --> R7("L7 Application<br/>deliver to app")
    R7 --> RA(["Receiver Application<br/>HTTP response delivered"])

    class SA,RA io
    class S7,R7 req
    class S4,R4 train
    class S3,R3 mathOp
    class S2,R2 frozen
    class S1,R1 base
```

Each layer adds a header on the way down the sender's stack (encapsulation) and strips the headers in reverse order, Ethernet first, climbing back up the receiver's stack (decapsulation) — the nesting-dolls model from Section 2 made concrete.

### ARP Resolution

```mermaid
sequenceDiagram
    participant A as Host A<br/>10.0.0.1
    participant B as Host B<br/>10.0.0.2

    Note over A: ARP cache miss<br/>no entry for 10.0.0.2
    A->>B: ARP Request (broadcast FF:FF:FF:FF:FF:FF)<br/>Who has 10.0.0.2? Tell 10.0.0.1
    Note over B: sees its own IP matches
    B-->>A: ARP Reply (unicast)<br/>10.0.0.2 is at AA:BB:CC:DD:EE:FF
    Note over A: caches the MAC,<br/>sends IP packet using B's MAC
    Note over A,B: ARP cache entry: 10.0.0.2 to AA:BB:CC:DD:EE:FF<br/>Linux: REACHABLE 15-45 s, then STALE (BSD/macOS: 20 min)
```

Host A broadcasts the ARP request to the whole subnet, but only Host B, the owner of 10.0.0.2, replies with a unicast ARP reply. Host A then caches the mapping. On Linux the entry stays REACHABLE for a random 15-45 s around `base_reachable_time_ms=30000`, then goes STALE: the next packet to B triggers a unicast re-check instead of a new broadcast, and an unused STALE entry becomes eligible for garbage collection after `gc_stale_time=60` s. BSD and macOS keep an ARP entry for 20 minutes.

### NAT Traversal

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    H1(["Internal<br/>10.0.0.5:49152"]) -->|"outbound"| NAT("NAT Gateway<br/>translate")
    H2(["Internal<br/>10.0.0.6:49153"]) -->|"outbound"| NAT
    NAT --> E1(["Public address<br/>203.0.113.1:8000"])
    NAT --> E2(["Public address<br/>203.0.113.1:8001"])
    NAT -->|"records mapping"| NT("NAT Table<br/>8000 to 10.0.0.5:49152<br/>8001 to 10.0.0.6:49153")
    E1 -.->|"return traffic,<br/>dst 8000"| NT
    NT -.->|"lookup, forward"| H1

    class H1,H2 io
    class NAT mathOp
    class NT base
    class E1,E2 frozen
```

The NAT gateway rewrites each internal source IP:port to a shared public IP with a unique external port and remembers the mapping in its translation table, so return traffic addressed to port 8000 is looked up and forwarded back to 10.0.0.5:49152.

<!-- clip router-swaps-the-sender -->

---

## 6. How It Works — Detailed Mechanics

### 6.1 MTU and Fragmentation

Maximum Transmission Unit (MTU) is the largest frame the data link layer can carry. Ethernet MTU is 1500 bytes (excluding Ethernet header). IP header is 20 bytes minimum, TCP header is 20 bytes minimum. This leaves 1460 bytes for TCP payload — the MSS (Maximum Segment Size).

**In plain terms.** "The MTU is the size of the envelope; the headers are the address block printed on it. Whatever space the address block does not eat is how much letter you get to send."

MSS is not a tunable you pick — it is a subtraction the link forces on you. Every byte of header is a byte of payload you did not get, on every single segment, forever.

| Symbol | What it is |
|--------|------------|
| MTU (1500) | Largest frame the link layer will carry, in bytes |
| IP header (20) | Minimum IPv4 header — source, destination, TTL, flags |
| TCP header (20) | Minimum TCP header — ports, sequence, ACK, window |
| MSS (1460) | What is left over for your actual application bytes |

**Walk one example.** Two links, same arithmetic, very different results:

```
  standard Ethernet         jumbo frames (datacenter)
    MTU        1500           MTU        9000
  - IP hdr       20         - IP hdr       20
  - TCP hdr      20         - TCP hdr      20
  ----------------          ----------------
    MSS        1460           MSS         8960

  header overhead = 40 / 1500 = 2.7%      40 / 9000 = 0.44%
  segments to move 1 MB = 1048576/1460    1048576/8960
                        = 719 segments    = 118 segments
```

Six times fewer segments means six times fewer interrupts, ACKs, and per-packet CPU cycles. That is the entire argument for jumbo frames inside a datacenter — and why they are useless across the public internet, where the first 1500-byte hop clamps you back down.

If an IP packet exceeds the MTU of a link, IP fragments it:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    P(["Original payload<br/>3000 bytes"]) --> SPLIT{"MTU 1500:<br/>fragment"}
    SPLIT --> F1("Fragment 1<br/>bytes 0-1479<br/>offset 0, MF=1")
    SPLIT --> F2("Fragment 2<br/>bytes 1480-2959<br/>offset 185, MF=1")
    SPLIT --> F3("Fragment 3<br/>bytes 2960-2999<br/>offset 370, MF=0")
    F1 --> R(("Reassembled<br/>at destination"))
    F2 --> R
    F3 --> R

    class P io
    class SPLIT mathOp
    class F1,F2,F3 req
    class R train
```

Reassembly happens only at the destination host, never at intermediate routers — each fragment carries the offset shown above so the receiver can reorder the 1480/1480/40-byte pieces back into the original 3000-byte payload.

**What this actually says.** "Cut the payload into MTU-sized slices, and label each slice with where it started — but count that label in units of 8 bytes, not 1."

The odd numbers 185 and 370 confuse everyone the first time. They are not byte positions; the fragment-offset field is only 13 bits wide, so it stores the byte offset divided by 8. That single design choice is why every fragment except the last must be a multiple of 8 bytes long.

| Symbol | What it is |
|--------|------------|
| 3000 | Original IP payload in bytes. With its 20-byte header the packet has 3020 |
| 1500 | Link MTU — the hard ceiling per fragment |
| 1480 | Payload each full fragment can carry (1500 minus a fresh 20-byte IP header) |
| offset | Where this fragment's payload starts, **in 8-byte units** |
| MF | "More Fragments" flag — 1 on every piece but the last |

**Walk one example.** Push the 3000-byte payload through, byte by byte:

```
  payload to carry     = 3000 bytes
  per-fragment payload = 1500 - 20 (each fragment gets a fresh IP header) = 1480

  frag   payload bytes   byte range      offset field     MF
  -----  --------------  --------------  ---------------  --
    1    1480               0 - 1479      0/8    =   0     1
    2    1480            1480 - 2959   1480/8    = 185     1
    3      40            2960 - 2999   2960/8    = 370     0
         ------
  total  3000  bytes recovered by the receiver -- nothing lost, nothing duplicated

  bytes actually on the wire = 3000 + 3 x 20 = 3060
  unfragmented equivalent    = 3000 + 1 x 20 = 3020
  fragmentation tax          = 40 extra bytes of duplicated IP headers
```

The third fragment carries only 40 payload bytes yet still pays a full 20-byte IP header — a 33% overhead runt. Worse, lose any one of the three and the receiver must discard all 3000 bytes, since IP has no per-fragment retransmission: a 1-in-100 packet loss rate becomes roughly a 3-in-100 loss rate for the datagram. That amplification is why fragmentation is treated as a bug to be avoided (via PMTUD) rather than a feature to rely on.

Path MTU Discovery (PMTUD): TCP uses the DF (Don't Fragment) bit. If a router cannot forward and must fragment, it sends ICMP "Fragmentation Needed" back. The sender reduces its packet size. Blocked ICMP causes "black hole" connections.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    S(["Sender<br/>1500B packet, DF=1"]) --> RTR{"Fits outbound<br/>link MTU?"}
    RTR -->|"yes"| DST(["Delivered"])
    RTR -->|"no, e.g. 1400B link"| IC("ICMP Type 3 Code 4<br/>Fragmentation Needed")
    IC --> FW{"Firewall allows<br/>ICMP through?"}
    FW -.->|"yes, reaches sender"| SHRINK("Sender lowers MSS,<br/>retransmits")
    SHRINK --> DST
    FW -.->|"no, blocked"| HOLE("Black hole:<br/>silent hang")

    class S io
    class RTR,FW mathOp
    class IC req
    class DST,SHRINK train
    class HOLE lossN
```

<!-- clip small-ones-pass-big-ones-vanish -->

PMTUD depends on the ICMP Fragmentation-Needed message reaching the sender; block it at the firewall and the sender never learns to shrink its segments, producing the exact silent-hang failure diagnosed in the Case Study (Section 14) below.

### 6.2 ICMP

ICMP messages have a type and code:
- Type 0: Echo Reply (ping response)
- Type 3: Destination Unreachable (code 0=network, 1=host, 3=port, 4=fragmentation needed)
- Type 8: Echo Request (ping)
- Type 11: Time Exceeded (traceroute mechanism)

Traceroute exploits TTL: sends packets with TTL=1, then TTL=2, etc. Each router decrements TTL; when it reaches 0, sends ICMP TTL Exceeded back, revealing that router's IP.

### 6.3 DNS Resolution Chain

```mermaid
sequenceDiagram
    participant C as Browser / OS
    participant R as Recursive Resolver<br/>8.8.8.8
    participant Root as Root NS
    participant TLD as TLD NS (.com)
    participant Auth as Authoritative NS<br/>example.com

    Note over C: 1. check local DNS cache<br/>2. check /etc/hosts
    C->>R: 3. query example.com
    Note over R: 4. check resolver cache — miss
    R->>Root: 5. query root nameservers
    Root-->>R: 6. refer to .com TLD
    R->>TLD: query .com TLD nameserver
    TLD-->>R: 7. refer to authoritative NS
    R->>Auth: query example.com NS
    Auth-->>R: 8. return A/AAAA record
    R-->>C: 9. cache with TTL, return answer

    Note over C,Auth: uncached about 50 to 100ms, cached under 1ms<br/>TTL commonly 300s (5 min) to 86400s (24h)
```

Only a cache miss at the client or resolver escalates all the way to root and TLD nameservers; the recursive resolver caches the final answer for the record's TTL, which is why lowering TTL to 60-300s ahead of a migration is standard practice (see Best Practices below).

### 6.4 Subnetting

```
IP: 192.168.10.0/24
Network bits: 24
Host bits: 8
Usable hosts: 2^8 - 2 = 254 (subtract network and broadcast addresses)
Network address: 192.168.10.0
Broadcast: 192.168.10.255
First host: 192.168.10.1
Last host: 192.168.10.254

/16: 65534 hosts
/24: 254 hosts
/28: 14 hosts (common for cloud subnets)
/30: 2 hosts (point-to-point links)
/32: single host
```

**Read it like this.** "The prefix length says how many leading bits are frozen as the network's identity. Everything left over is address space you can hand out — minus two, because the all-zeros and all-ones addresses are reserved."

The `-2` is the part people forget in interviews and in Terraform. The all-zeros host address names the network itself and the all-ones address is the broadcast; neither can be assigned to a machine.

| Symbol | What it is |
|--------|------------|
| `/24` | Prefix length — count of frozen network bits out of 32 |
| host bits | `32 - prefix`. Every one of them doubles the address space |
| `2^host bits` | Total addresses in the block, reserved ones included |
| `- 2` | Network address (all zeros) and broadcast address (all ones) |

**Walk one example.** The same subtraction across the four prefixes above:

```
  prefix   host bits = 32-p   2^bits      usable = 2^bits - 2
  ------   ---------------   ---------   -------------------
   /16          16              65536          65534
   /24           8                256            254
   /28           4                 16             14
   /30           2                  4              2

  each step of -4 in the prefix multiplies usable hosts by roughly 16:
    254 x 16  = 4064   vs  /20 actual = 4094   (the -2 shrinks as blocks grow)
```

Notice how brutal the `-2` is at the small end: a `/30` yields 4 addresses but only 2 usable, so half the block is overhead — which is exactly why `/30` is reserved for two-router point-to-point links and nothing else. At `/16` the same two reserved addresses cost 0.003% of the block and nobody notices.

**Cloud subnets reserve more than two.** AWS and Azure hold back five addresses in every subnet (the network address, the gateway, two DNS or reserved slots, and the last address), and Google Cloud holds back four. So the usable count in a VPC is lower than the textbook formula:

```
  prefix   textbook (2^bits - 2)   AWS / Azure (2^bits - 5)   Google Cloud (2^bits - 4)
  ------   ---------------------   ------------------------   -------------------------
   /28              14                        11                          12
   /24             254                       251                         252
   /20            4094                      4091                        4092
```

A `/28` is the smallest subnet AWS allows, and 11 addresses run out fast once each Kubernetes pod takes a VPC IP (the AWS VPC CNI does this by default).

---

## 7. Real-World Examples

**CDN Edge Nodes**: CloudFront, Fastly, and Akamai deploy edge nodes close to users. DNS returns the nearest edge IP (geo-based routing). The edge node terminates the TCP connection locally, reducing RTT for TLS handshake and initial bytes. The edge then fetches from origin over a persistent connection with TCP window tuning.

**Load Balancer Types by OSI Layer**:
- Layer 4 LB (TCP/UDP): Routes based on IP and port. Faster, cannot inspect HTTP headers. AWS NLB is Layer 4.
- Layer 7 LB (HTTP): Reads HTTP headers, cookies, URL path. Can do content-based routing, SSL termination. AWS ALB is Layer 7.

**Kubernetes Networking**: Each pod gets its own IP address (from a virtual Layer 3 network). Pods on the same node communicate via a virtual bridge (Layer 2). Cross-node: overlay networks (VXLAN, Geneve) encapsulate packets in UDP, adding virtual Layer 2 over Layer 3.

---

## 8. Tradeoffs

| Approach | Latency | Reliability | Complexity |
|----------|---------|-------------|------------|
| Layer 4 LB | Lower (no parsing) | High | Low |
| Layer 7 LB | Slightly higher | High + smart routing | Medium |
| Overlay network (VXLAN) | 5-10% overhead | High | High |
| Direct routing | Lowest | Medium | Medium |

```mermaid
quadrantChart
    title Complexity vs Latency Across Approaches
    x-axis Low Complexity --> High Complexity
    y-axis Low Latency --> High Latency
    quadrant-1 Costly overhead
    quadrant-2 Rarely worth it
    quadrant-3 Sweet spot
    quadrant-4 Smart but heavy
    Layer 4 LB: [0.15, 0.25]
    Layer 7 LB: [0.5, 0.4]
    VXLAN overlay: [0.88, 0.6]
    Direct routing: [0.55, 0.05]
```

Direct routing wins on latency but needs direct reachability between endpoints; Layer 4 load balancing is the low-complexity, low-latency default; VXLAN's 5-10% encapsulation overhead pushes it into the high-complexity, high-latency corner.

| Protocol | Stateful | Reliable | Ordered | Use Case |
|----------|----------|----------|---------|----------|
| TCP | Yes | Yes | Yes | HTTP, databases, file transfer |
| UDP | No | No | No | DNS, video, gaming |
| QUIC | Yes (per stream) | Yes | Per stream | HTTP/3 |

---

## 9. When to Use / When NOT to Use

**Layer 4 load balancing**: Use when you need maximum throughput and the protocol is not HTTP (databases, Redis, MQTT, raw TCP services). Do not use when you need HTTP-level routing, header manipulation, or WebSocket stickiness based on cookies.

**Layer 7 load balancing**: Use for HTTP services requiring path-based routing, sticky sessions, SSL termination, or authentication offloading. The additional CPU cost of parsing HTTP is negligible at modern hardware speeds.

**VLANs**: Use to segment traffic on the same physical switch infrastructure. Do not use VLANs as a security boundary alone — they can be bypassed by VLAN hopping attacks; use firewalls at segment boundaries.

---

## 10. Common Pitfalls

**ARP cache poisoning**: An attacker sends gratuitous ARP replies mapping a legitimate IP to their MAC. All traffic destined for that IP goes to the attacker. Defense: Dynamic ARP Inspection (DAI) on managed switches.

<!-- clip small-ones-pass-big-ones-vanish -->

**ICMP filtering breaks PMTUD**: Many firewall policies block ICMP. This breaks Path MTU Discovery. TCP connections succeed but hang when transferring large payloads because the sender keeps trying to send 1500-byte packets that get silently dropped at a link with smaller MTU. Symptom: small HTTP requests work, large file uploads or downloads hang forever. Fix: allow ICMP Type 3 Code 4 (Fragmentation Needed) through firewalls, or configure TCP MSS clamping (iptables `--clamp-mss-to-pmtu`).

**DNS TTL too high during migration**: A service migrating from IP A to IP B with TTL=86400 will have clients stuck on the old IP for up to 24 hours. Standard practice: lower TTL to 60–300s several hours before a migration, migrate, then restore TTL after confirming success.

**Broadcast storms**: A misconfigured switch loop causes frames to circulate indefinitely, consuming all bandwidth. Spanning Tree Protocol (STP) prevents loops by blocking redundant links. Without STP, a single broadcast storm can take down an entire network segment.

**NAT connection table exhaustion**: A NAT gateway has a maximum number of concurrent connections in its translation table. Under heavy load, new connections are dropped silently. Common in cloud environments when using a single NAT gateway for thousands of pods. Symptom: intermittent connection failures, no obvious server-side error.

**War story: NAT port exhaustion against one partner API.** A nightly reconciliation job ran 1,500 worker pods behind one AWS NAT gateway, and every worker opened its own connections to the same payments-partner endpoint (one IP, port 443) with HTTP keep-alive off. An AWS NAT gateway can hold about 55,000 concurrent connections to each unique destination (IP, port, and protocol). At 40 open connections per worker the job asked for 60,000, so about 8% of new connections failed with timeouts that looked like a slow partner. The partner's logs showed nothing, because the failed connections never left the VPC. The signal was the NAT gateway's `ErrorPortAllocation` CloudWatch metric, which jumped from 0 to several thousand per minute at 01:00 every night. The fix was a shared HTTP client with keep-alive and a pool of 8 connections per worker (12,000 total), plus a secondary IP address on the NAT gateway for headroom, since each extra address adds another 55,000 per destination.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `tcpdump` | Packet capture at the command line |
| `Wireshark` | GUI packet capture and protocol analysis |
| `netstat` / `ss` | View active connections, listening ports, socket state |
| `ip` / `ifconfig` | Network interface configuration |
| `traceroute` / `tracepath` | Trace packet path, discover MTU |
| `nmap` | Port scanning, OS detection, service fingerprinting |
| `dig` / `nslookup` | DNS query tools |
| `ping` | ICMP reachability test |
| `iperf3` | Network throughput testing |
| `mtr` | Combined traceroute + ping for continuous monitoring |
| `ethtool` | NIC driver statistics, hardware offload settings |

---

## 12. Interview Questions with Answers

**Q: What are the 7 layers of the OSI model and what does each do?**
**Short:** The OSI model has seven layers, from physical bit transmission up through application-level protocols like HTTP.

Physical (bits on wire), Data Link (frame delivery within segment, MAC), Network (IP routing between networks), Transport (end-to-end delivery with TCP/UDP), Session (session management), Presentation (encoding, encryption), Application (HTTP, DNS, user-facing protocols). In practice, TCP/IP collapses Session and Presentation into Application.

**Q: Small requests to a service work, but large uploads across a VPN hang forever. What is the likely cause?**
**Short:** A Path MTU Discovery black hole: a firewall drops the ICMP Fragmentation Needed message, so the sender never shrinks packets that the tunnel cannot carry.

A: The tunnel adds encapsulation headers, so its MTU is lower than 1500, often around 1400. The sender still uses an MSS of 1460 and sets the DF bit, so every full-size segment is too big for the tunnel. The router at the tunnel entry drops the segment and sends back ICMP Type 3 Code 4 (Fragmentation Needed), and a firewall rule that lets ping pass but drops this ICMP type loses that message too. The sender never learns the smaller size, so it retransmits the same 1500-byte segment until the connection times out. Small requests fit in one packet below the tunnel MTU, which is why they keep working and why the bug looks like an application problem. Confirm it with `ping -M do -s 1472 <host>` (fails) against `ping -M do -s 1372 <host>` (works). Fix it by allowing ICMP Type 3 Code 4 through the firewall and by clamping the MSS on the tunnel interface, so the problem goes away even when some hop on the path still drops ICMP.

**Q: An AWS NAT gateway shows ErrorPortAllocation and some outbound calls time out. What is happening?**
**Short:** The gateway ran out of source ports for one destination, since it holds about 55,000 concurrent connections per unique destination IP, port, and protocol.

A: A NAT gateway rewrites each outbound connection to its own public IP and a free source port. Ports are allocated per destination, so the limit applies to each unique destination (IP, port, and protocol) and not to the gateway as a whole: about 55,000 concurrent connections to one partner endpoint, no matter how many other destinations stay idle. A fleet that opens a new connection per request to the same API reaches that limit quickly, and the extra connections fail at the gateway, so the destination's logs show nothing. Watch the `ErrorPortAllocation` CloudWatch metric, which counts failed allocations directly. The fixes in order: reuse connections with keep-alive and a bounded pool per client, spread the calls over more than one destination IP if the partner offers several, and add secondary IP addresses to the NAT gateway, each of which adds another 55,000 per destination.

**Q: How many usable IP addresses does a /28 subnet give you in a cloud VPC?**
**Short:** Eleven on AWS and Azure, which reserve five addresses per subnet, and twelve on Google Cloud, which reserves four, not the textbook fourteen.

A: The textbook answer is `2^4 - 2 = 14`, because the network and broadcast addresses are reserved. Cloud providers reserve more. AWS keeps the network address, the VPC router (`.1`), the DNS server (`.2`), one address for future use (`.3`), and the last address, so a `/28` has 11 usable addresses. Azure also reserves five, and Google Cloud reserves four (network, gateway, second-to-last, and broadcast), so a `/28` there has 12. The gap matters most in Kubernetes on AWS, where the VPC CNI gives each pod a VPC IP by default: a `/28` per zone holds a handful of pods and then scheduling fails with IP exhaustion. Size subnets from the peak pod count plus the reserved addresses, and use a `/20` or larger per zone for a cluster that can grow.

**Q: How does IPv6 handle a packet that is larger than the path MTU?**
**Short:** IPv6 routers never fragment; they drop the packet and send ICMPv6 Packet Too Big, so only the sending host can fragment or shrink.

A: IPv4 lets routers fragment a packet when DF is clear. IPv6 removes that: a router that cannot forward a packet drops it and returns ICMPv6 Type 2 (Packet Too Big) with the next-hop MTU, and the source either lowers its packet size or adds a Fragment extension header itself. Every IPv6 link must carry at least 1280 bytes, so 1280 is the size that always works. The operational rule is stricter than in IPv4: a firewall that drops ICMPv6 breaks Path MTU Discovery for every IPv6 flow, and it also breaks Neighbor Discovery, which replaces ARP in IPv6. RFC 4890 lists the ICMPv6 types a firewall must allow. Where ICMP is unreliable, Packetization Layer PMTUD (RFC 4821, enabled on Linux with `net.ipv4.tcp_mtu_probing=1`, which also applies to IPv6) probes the path size with TCP segments instead.

**Q: What is the difference between a hub, switch, and router?**
**Short:** A hub broadcasts blindly, a switch forwards by learned MAC address, and a router forwards packets between IP networks.

A hub is a Layer 1 device — it broadcasts all traffic to all ports. A switch is a Layer 2 device — it forwards frames only to the MAC address destination, learning the MAC-to-port mapping. A router is a Layer 3 device — it forwards packets between different networks using IP routing tables.

**Q: How does ARP work and what is a gratuitous ARP?**
**Short:** ARP resolves an IP address to a MAC address, and a gratuitous ARP is an unsolicited reply announcing that mapping.

ARP resolves an IP address to a MAC address within a subnet. A host broadcasts "who has IP X?" and the owner replies with its MAC. A gratuitous ARP is an unsolicited ARP reply announcing an IP-to-MAC mapping — used by hosts to update ARP caches during IP changes (e.g., failover) or by attackers for ARP poisoning.

**Q: What is MTU and why does it matter for backend services?**
**Short:** MTU is the maximum frame size a link carries, and Ethernet's 1500-byte MTU caps TCP MSS at 1460 bytes.

MTU is the maximum frame size a link can carry. Ethernet MTU is 1500 bytes. TCP MSS is 1460 bytes (1500 - 20 IP - 20 TCP). If PMTUD is broken (ICMP filtered), large TCP transfers silently hang. Backend services doing bulk data transfers should verify MTU discovery works end-to-end.

**Q: What is the difference between a Layer 4 and Layer 7 load balancer?**
**Short:** A Layer 4 load balancer routes by IP and port without inspecting payload; a Layer 7 balancer parses HTTP for smarter routing.

A Layer 4 LB routes TCP/UDP flows based on IP:port without inspecting payload — faster and protocol-agnostic. A Layer 7 LB parses the application protocol (HTTP headers, URLs, cookies) — enables intelligent routing but has higher CPU overhead. Use Layer 7 for HTTP services needing content-based routing or SSL termination.

**Q: How does DNS resolution work, and what is a DNS TTL?**
**Short:** DNS resolution walks from root to TLD to authoritative nameserver, and the TTL controls how long resolvers cache the answer.

A client queries a recursive resolver, which follows the chain: root → TLD → authoritative nameserver. The authoritative server returns the record with a TTL. The resolver caches the result for TTL seconds. Clients should not cache TTLs longer than the record specifies. Before migration, lower TTL to 60–300s to enable fast cutover.

**Q: What is IP fragmentation and when does it occur?**
**Short:** IP fragmentation splits a packet exceeding the link's MTU into smaller pieces, reassembled only at the destination.

When an IP packet exceeds the MTU of the outgoing link, IP fragments it into multiple smaller packets (if the DF bit is not set). Reassembly happens at the destination. Fragmentation is expensive, and DNS over UDP is where backends meet it. Classic DNS capped UDP responses at 512 bytes. EDNS0 lets a client advertise a bigger buffer, and since DNS Flag Day 2020 resolvers default to 1232 bytes, so a response fits in one unfragmented packet on any path with an MTU of 1280 or more. A bigger answer comes back with the TC (truncated) bit set, and the client retries over TCP.

**Q: What is NAT and what are its limitations?**
**Short:** NAT shares one public IP across many hosts via port mapping, but it breaks protocols embedding IPs and exhausts connection tables.

NAT (Network Address Translation) allows multiple internal hosts to share a single public IP by maintaining a port-mapping table. Limitations: breaks protocols that embed IP addresses in payload (FTP active mode, SIP), connection table exhaustion under high load, complicates peer-to-peer connectivity, prevents unsolicited inbound connections (which is also a benefit).

**Q: What is ICMP and why should backends care about it?**
**Short:** ICMP carries control messages like ping and Fragmentation Needed, so blocking it entirely breaks path MTU discovery.

ICMP carries control messages: ping (Echo Request/Reply), traceroute (TTL Exceeded), and — critically for backends — Fragmentation Needed (Type 3 Code 4) for PMTUD. Blocking all ICMP at firewalls breaks PMTUD, causing mysterious connection hangs for large payloads. Only block ICMP flood attacks, not diagnostic ICMP.

**Q: What is a VLAN and how does it differ from a subnet?**
**Short:** A VLAN is a Layer 2 broadcast-domain segmentation, while a subnet is a Layer 3 IP address range.

A VLAN is a Layer 2 logical segmentation — it separates broadcast domains on the same physical switch infrastructure using 802.1Q tags in Ethernet frames. A subnet is a Layer 3 construct — an IP address range. VLANs typically correspond to subnets but they are distinct concepts. Traffic between VLANs must pass through a Layer 3 router or firewall.

**Q: What is the difference between unicast, multicast, and broadcast?**
**Short:** Unicast targets one receiver, broadcast reaches every host on a segment, and multicast reaches only subscribed receivers.

Unicast: one sender, one receiver (specific MAC/IP). Broadcast: one sender, all receivers in a segment (MAC: FF:FF:FF:FF:FF:FF, IP: 255.255.255.255 or subnet broadcast). Multicast: one sender, a group of receivers that have subscribed (MAC range 01:00:5E:xx:xx:xx, IP range 224.0.0.0–239.255.255.255). Switches flood broadcasts; multicast requires IGMP snooping to avoid flooding.

**Q: How does traceroute work?**
**Short:** Traceroute sends packets with incrementing TTL values and maps the path from each router's TTL-exceeded reply.

Traceroute sends UDP or ICMP packets with incrementing TTL values (1, 2, 3, ...). Each router that decrements TTL to 0 sends back an ICMP "TTL Exceeded" message revealing its IP. This maps the path. Each hop typically shows 3 probes for RTT measurement. Firewalls that block ICMP cause "* * *" in the output.

**Q: What is the CAM table on a network switch?**
**Short:** A switch's CAM table maps MAC addresses to ports, and flooding it forces the switch to broadcast like a hub.

The Content Addressable Memory (CAM) table maps MAC addresses to switch ports. When a frame arrives, the switch records source MAC → incoming port. When forwarding, it looks up destination MAC. If not found, it floods the frame out all ports except the incoming one. CAM table overflow (via MAC flooding attack) causes the switch to flood all traffic like a hub.

**Q: What is BGP and why does it matter for backend engineers?**
**Short:** BGP is the routing protocol that exchanges reachability between autonomous systems and underlies CDN anycast routing.

BGP (Border Gateway Protocol) is the routing protocol that runs the internet — it exchanges reachability information between autonomous systems (large networks like ISPs, cloud providers). Backend engineers care because anycast routing (used by CDNs, DNS providers, Cloudflare) uses BGP to route requests to the geographically nearest node sharing the same IP prefix.

**Q: What happens at the network level when you type a URL in a browser?**
**Short:** Loading a URL chains DNS resolution, a TCP handshake, a TLS handshake, and then the HTTP request-response exchange.

DNS resolution (recursive lookup to get IP), TCP three-way handshake to the server IP on port 443, TLS handshake (certificate verification, key exchange), HTTP request sent within TLS session, server processes request and sends HTTP response, TCP connection kept alive for reuse. Total: involves Layers 1–7 sequentially with ARP for the next-hop MAC, IP routing at each gateway, and TCP/TLS at the edge.

---

## 13. Best Practices

- Configure TCP MSS clamping on network equipment to handle PMTUD failures from ICMP-blocking firewalls.
- Size cloud subnets from the peak pod count when pods take VPC IPs, and subtract the 4-5 addresses the provider reserves per subnet; give each availability zone its own subnet.
- Keep DNS TTLs at 300s during normal operations; lower to 60s before planned migrations; restore after.
- Enable Dynamic ARP Inspection on managed switches in production environments.
- Use Layer 7 load balancers for HTTP services to enable health checks at the application level.
- Monitor NAT gateway connection table utilization in cloud environments with high pod counts.
- Use `ss -s` to get socket statistics in production — it shows connection counts by state without listing all connections like `netstat`.

---

## 14. Case Study

**Problem**: A Java microservice was reliably transferring small JSON payloads (<1 KB) but consistently timed out when transferring bulk export files (>1 MB) between two data centers connected via a VPN gateway.

**Investigation**:
1. `ping` worked fine — ICMP Echo Request/Reply returned in ~15ms.
2. Small HTTP requests worked fine.
3. `traceroute` showed 5 hops, all responding.
4. `tcpdump` on the sender showed the first full-size segments sent again and again, with no ACK from the receiver.

**Root Cause**: The VPN gateway had an MTU of 1400 bytes (VPN encapsulation overhead reduced the effective MTU). The sender's TCP was using MSS of 1460 (assuming standard 1500-byte Ethernet MTU). ICMP Type 3 Code 4 (Fragmentation Needed) messages from the VPN gateway were being dropped by the data center firewall. Its rule let echo and time exceeded pass, so ping and traceroute worked, and dropped all other ICMP types. PMTUD was completely broken.

**Fix**:
1. Allowed ICMP Type 3 Code 4 through the firewall.
2. Added TCP MSS clamping on the VPN interface: `iptables -t mangle -A FORWARD -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --clamp-mss-to-pmtu`
3. Long-term: updated security group rules to explicitly allow ICMP Fragmentation Needed from all trusted infrastructure ranges.

**Lesson**: Never block all ICMP. ICMP Type 3 Code 4 is not a security risk — it is critical infrastructure for TCP. A working `ping` does not prove that this type passes.

<!-- clip small-ones-pass-big-ones-vanish -->
