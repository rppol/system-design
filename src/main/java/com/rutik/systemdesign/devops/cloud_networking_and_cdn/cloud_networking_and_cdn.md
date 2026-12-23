# Cloud Networking & CDN

> Phase 5 — Cloud Platforms · Difficulty: Advanced

> **Version anchor (2026-11-25).** Prices and product facts checked against AWS pricing and documentation on this date: **CloudFront invalidations** are free for the first 1,000 paths or tags a month, then **$0.005 per path**; CloudFront also sells flat-rate plans (Free, $15, $200 and $1,000 a month, no overage charges) alongside pay-as-you-go. **AWS Cloud WAN** charges **$0.50 per hour per core network edge** in any Region plus $0.065 per hour per VPC attachment in us-east-1. Every public IPv4 address costs **$0.005 per hour** (since 2024-02-01). The CNAME flattening and Route 53 health check facts in §6 were checked against Cloudflare and AWS documentation on 2026-12-22.

Once you have more than one VPC, account, or Region, the central problem becomes connecting them securely and cheaply, and serving content to users worldwide with low latency. This module covers **VPC peering**, **Transit Gateway** (hub-and-spoke), **PrivateLink** (private service access), **CDNs** (CloudFront, Cloudflare), **global load balancing**, and **DNS strategies** (latency/geo/failover routing). The recurring theme: keep traffic private, avoid the public internet where possible, push static and cacheable content to the edge, and route users to the nearest healthy endpoint — all while controlling the data-transfer costs that quietly dominate cloud bills.

---

## 1. Concept Overview

Cloud networking layers on top of the single-VPC basics from [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) and the TCP/IP fundamentals in [networking_for_devops](../networking_for_devops/networking_for_devops.md).

- **VPC peering** — a direct, private, one-to-one connection between two VPCs (same or cross-account/Region). Non-transitive: A-B and B-C does not give A-C. Simple but doesn't scale past a handful of VPCs (full mesh = N(N-1)/2 connections).
- **Transit Gateway (TGW)** — a regional hub that connects many VPCs, VPNs, and Direct Connect in a hub-and-spoke topology, solving the peering mesh explosion. Supports route tables for segmentation. (GCP: Network Connectivity Center; Azure: Virtual WAN.)
- **PrivateLink** — exposes a service in one VPC to consumers in other VPCs/accounts via private IPs (an interface endpoint backed by an NLB), with no peering, no route exposure, and traffic that never touches the public internet. (GCP: Private Service Connect; Azure: Private Link.)
- **CDN (Content Delivery Network)** — a globally distributed cache (CloudFront, Cloudflare, Fastly) that serves content from edge locations near users, offloading the origin and cutting latency. Also provides TLS termination, WAF, DDoS protection, and edge compute.
- **Global load balancing** — routes users to the nearest/healthiest Regional backend, via anycast (Cloudflare, GCP Global LB) or DNS-based (Route 53, AWS Global Accelerator uses anycast IPs).
- **DNS strategies** — Route 53's eight routing policies (simple, weighted, latency, geolocation, geoproximity, IP-based, failover, multivalue) decide which endpoint a resolver returns.

---

## 2. Intuition

> **One-line analogy**: Cloud networking is a country's highway system. VPC peering is a private bridge between two towns; a Transit Gateway is the central interchange that connects every town without building a bridge between each pair; PrivateLink is a private delivery dock where a supplier hands you goods without opening a public road; and a CDN is a network of local warehouses so customers pick up nearby instead of driving to the distant factory.

**Mental model**: Think in terms of "how does a packet get from A to B privately, and how does a user reach the nearest copy of my content/service." Connectivity choices trade off mesh complexity (peering) vs centralization (TGW) vs service-level exposure (PrivateLink). Edge choices (CDN, global LB, DNS) trade off latency, cache hit ratio, and failover speed.

**Why it matters**: Networking topology determines security blast radius (who can reach what), latency (how far packets travel), and cost (cross-AZ/Region/internet transfer is billed and often dominates). Get peering vs TGW vs PrivateLink wrong and you either expose too much, build an unmanageable mesh, or pay for unnecessary internet egress. Get CDN/DNS wrong and users get slow, stale, or failed responses.

**Key insight**: **Default to keeping traffic private and close to users.** Use PrivateLink/endpoints instead of internet egress, a hub (TGW) instead of a peering mesh, and a CDN + global routing to terminate connections at the edge. Public internet hops are slower, less secure, and more expensive than private backbone — design them out.

---

## 3. Core Principles

1. **Keep traffic off the public internet** — use PrivateLink, VPC endpoints, peering, or backbone before internet egress.
2. **Hub-and-spoke over full mesh** at scale — Transit Gateway instead of N(N-1)/2 peerings.
3. **Least-exposure connectivity** — PrivateLink exposes a single service, not whole networks.
4. **Cache at the edge** — CDN offloads origin, cuts latency, absorbs DDoS.
5. **Route to the nearest healthy endpoint** — latency/geo routing + health checks + automatic failover.
6. **Mind data-transfer cost** — cross-AZ, cross-Region, and internet egress are billed line items.
7. **Segment with route tables / security groups** — control which spokes can reach which.

---

## 4. Types / Architectures / Strategies

### Connectivity options compared

| Option | Topology | Transitive? | Use case | Scale limit |
|--------|----------|-------------|----------|-------------|
| VPC peering | Point-to-point | No | 2-5 VPCs, simple | Mesh explodes past ~5 |
| Transit Gateway | Hub-and-spoke | Yes (via TGW) | Many VPCs/VPN/DX | Thousands of attachments |
| PrivateLink | Service endpoint | N/A | Expose one service privately | Per-service |
| VPN / Direct Connect | On-prem link | Via TGW | Hybrid connectivity | Bandwidth tiers |
| VPC Lattice | Service network (layer 7 proxy) | N/A, service-to-service | Many services across VPCs/accounts, IAM auth per request | Per service network; overlapping CIDRs allowed |
| Cloud WAN | Global core network, one policy | Yes, per segment | Many Regions + branches, segments as global VRFs | Regions listed in the core network policy |

### VPC Lattice and Cloud WAN

Transit Gateway answers "which networks can reach which networks" one Region at a time. Two later services split that job further.

**AWS Cloud WAN** (GA July 2022) is Transit Gateway run from a single declarative JSON **core network policy**. For each Region named in the policy, Cloud WAN creates a **core network edge** (CNE), which AWS describes as a Transit Gateway under the hood, and full-meshes all CNEs over the AWS backbone. **Segments** are global routing domains (a VRF that spans every Region); attachments with the tag `segment=prod` land in the prod segment automatically, and `segment-actions` in the policy share routes between segments or send them through a firewall (a **network function group**). The TGW equivalent is one TGW per Region, a peering mesh between them, and per-Region route tables kept in sync by hand or by Terraform. The cost is a fixed floor: $0.50 per CNE-hour in us-east-1, so three Regions cost about $1,095 a month before any attachment ($0.065 per VPC attachment-hour) or data ($0.02 per GB).

**Amazon VPC Lattice** (GA March 2023) works one layer up. It connects **services**, not networks. A **service network** is a logical boundary; you associate VPCs (clients) and services (targets: EC2, IP, Lambda, ALB, ECS tasks, Kubernetes pods) with it. Clients resolve the service's DNS name, Route 53 Resolver sends the request to a Lattice endpoint in the client's own AZ, and Lattice proxies it to the target. Because nothing is routed between VPCs, **overlapping CIDRs are allowed**. Access has four layers: the VPC association, a security group on that association, an **auth policy** on the service network (coarse, for example "only principals in my AWS Organization"), and an auth policy on the service (fine, for example "only the `payments` role may call `POST /charge`"). Auth policies are IAM policy documents evaluated per request against a SigV4-signed caller identity, so Lattice gives the zero-trust check a service mesh gives, without sidecars. In us-east-1 it costs $0.025 per service-hour, $0.025 per GB, and $0.10 per million requests after the first 300,000 requests per hour, which are free.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    Q(["What do you need<br/>to connect?"]) --> N(["Whole networks<br/>(any port, any host)"])
    Q --> S(["One service or API"])
    N --> R1{"One Region or many?"}
    R1 -->|"One Region"| TGW(["Transit Gateway<br/>route tables per Region"])
    R1 -->|"Many Regions + branches,<br/>global segments"| WAN(["Cloud WAN<br/>one JSON policy"])
    S --> P1{"Many services,<br/>many callers, L7 auth?"}
    P1 -->|"One service,<br/>TCP, provider to consumer"| PL(["PrivateLink<br/>NLB + interface endpoint"])
    P1 -->|"Many HTTP/gRPC services,<br/>IAM auth per request"| LAT(["VPC Lattice<br/>service network"])

    class Q io
    class N,S req
    class R1,P1 mathOp
    class TGW,WAN,PL,LAT train
```

### Cross-cloud connectivity mapping

| Concept | AWS | GCP | Azure |
|---------|-----|-----|-------|
| Peering | VPC Peering | VPC Network Peering | VNet Peering |
| Hub | Transit Gateway | Network Connectivity Center | Virtual WAN |
| Private service | PrivateLink | Private Service Connect | Private Link |
| Global LB | Global Accelerator | Global external Application Load Balancer | Front Door |
| CDN | CloudFront | Cloud CDN / Media CDN | Front Door (Standard/Premium) |
| DNS | Route 53 | Cloud DNS | Azure DNS / Traffic Manager |

### DNS routing policies (Route 53)

| Policy | Returns | Use case |
|--------|---------|----------|
| Simple | One record | Single endpoint |
| Weighted | Split by weight | A/B, canary, gradual migration |
| Latency | Lowest-latency Region | Global low-latency |
| Geolocation | By user country/continent | Compliance, localization |
| Geoproximity | By geographic distance + bias | Traffic shaping by region |
| IP-based | By caller CIDR block you supply | Override geo guesses for known ISP/corporate ranges |
| Failover | Primary/secondary + health check | Active-passive DR |
| Multivalue | Up to 8 healthy records | Simple client-side LB |

### Global LB approaches

| Approach | How it routes | Failover speed |
|----------|---------------|----------------|
| DNS-based (Route 53 latency/failover) | Resolver gets nearest IP | Health check detection plus TTL (about 90 s with 10 s checks and a 60 s TTL) |
| Anycast (Global Accelerator, Cloudflare, GCP Global LB) | Single IP, BGP routes to an edge, and the edge proxy picks the Region | No DNS TTL. Region failure: health check detection, then new connections move. Edge site failure: BGP withdrawal and convergence |

**Anycast failover is two separate events.** When a **Region** fails, BGP does nothing. The edge proxy sees failed health checks and sends new connections to another endpoint. For Global Accelerator, detection takes the interval times the threshold: 30 s x 3 = 90 s by default, or 10 s x 3 = 30 s with the shorter interval. AWS documents that traffic for new connections moves at once after detection, while an established TCP connection stays on the failed endpoint until its 340-second idle timeout or until the client reconnects. When an **edge site** fails, its route must be withdrawn and other networks must converge on a new path before packets reach another site. No provider setting bounds that time, because it depends on every network in between.

<!-- clip old-connection-stays-on-the-dead-region -->

---

## 5. Architecture Diagrams

**Peering mesh vs Transit Gateway hub**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Mesh["Peering mesh — 5 VPCs = 10 peerings"]
        direction LR
        MA(["A"]) --- PA("B, C, D, E<br/>4 peerings")
        MB(["B"]) --- PB("C, D, E<br/>3 more")
        MC(["C"]) --- PC("D, E<br/>2 more")
        MD(["D"]) --- PD("E<br/>1 more")
    end

    subgraph Hub["Transit Gateway hub-and-spoke — 5 attachments"]
        direction LR
        HA(["A"]) --- TGW{"TGW"}
        HB(["B"]) --- TGW
        HC(["C"]) --- TGW
        HD(["D"]) --- TGW
        HE(["E"]) --- TGW
    end

    class MA,MB,MC,MD,PA,PB,PC,PD lossN
    class HA,HB,HC,HD,HE train
    class TGW mathOp
```

*A 5-VPC mesh needs 10 peering connections (N(N-1)/2 = 4 + 3 + 2 + 1); the same 5 VPCs need only 5 attachments through a Transit Gateway hub, and route tables still segment which spokes can reach which.*

**In plain terms.** "Peering cost grows like every VPC shaking hands with every other VPC; a hub costs one handshake per VPC."

That is the whole argument for Transit Gateway compressed into a growth rate: the mesh is quadratic in the number of VPCs, the hub is linear. Everything else — segmentation, transitivity, on-prem attachment — is a bonus on top of a curve that has already decided the outcome.

| Symbol | What it is |
|--------|------------|
| `N` | Number of VPCs you need to connect to each other |
| `N(N-1)` | Ordered pairs — every VPC paired with every other one |
| `/2` | Divide by 2 because A-to-B and B-to-A are one connection, not two |
| `N(N-1)/2` | Peering connections for a full mesh (quadratic growth) |
| `N` (hub) | TGW attachments — one per VPC, no matter how many VPCs exist |

**Walk one example.** Push the VPC counts from this module through both formulas:

```
    VPCs N     full mesh N(N-1)/2      TGW attachments N      mesh / hub
        2          2x1/2 =      1                      2          0.5x
        3          3x2/2 =      3                      3          1.0x
        5          5x4/2 =     10                      5          2.0x
       10         10x9/2 =     45                     10          4.5x
       30        30x29/2 =    435                     30         14.5x
       50        50x49/2 =   1225                     50         24.5x
```

At 2 VPCs the mesh needs fewer connections, and at 3 the two are level. A peering connection also has no hourly charge, while each TGW attachment has one, which is why section 9 says to reconsider a TGW with only 2-3 VPCs. Past 3 the ratio is just `(N-1)/2`, so it never stops widening: the 30-VPC company in the section 14 case study faces 435 peerings against 30 attachments, and the 50-VPC enterprise in section 7 faces 1225. The mesh number is also a *maintenance* number, not just a bill — each of those 435 connections needs a route entry on both sides.

**PrivateLink — consume a service privately, no peering**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph Consumer["Consumer VPC"]
        direction LR
        App(["app"]) --> EP("Interface Endpoint<br/>ENI, private IP")
    end

    subgraph Provider["Provider VPC"]
        direction LR
        NLB("NLB") --> Svc(["service"])
    end

    EP -->|"private link: no route exposure, no internet"| NLB

    class App io
    class EP mathOp
    class NLB mathOp
    class Svc base
```

*The consumer never joins the provider's network — its Interface Endpoint reaches the provider's NLB over a private connection, with no peering, no route exposure, and no internet hop.*

**Global edge: CDN + global LB + DNS**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    User(["user<br/>Tokyo"]) -->|"nearest edge,<br/>picked by the CDN"| Edge(["CDN edge<br/>Tokyo"])
    Edge -->|"cache HIT"| Hit("serve from edge<br/>low latency")
    Edge -.->|"cache MISS"| Origin[["origin: ALB → app → RDS<br/>us-east-1"]]

    class User req
    class Edge base
    class Hit train
    class Origin frozen
```

*A cache HIT is served straight from the nearest edge, offloading the origin; a cache MISS falls through to the regional origin over the backbone. Global Accelerator keeps the same anycast IP when a Region fails: its edge sends new connections to a healthy Region after health checks detect the failure, so no DNS TTL applies.*

---

## 6. How It Works — Detailed Mechanics

### VPC peering (Terraform) — note non-transitivity

```hcl
resource "aws_vpc_peering_connection" "a_to_b" {
  vpc_id      = aws_vpc.a.id
  peer_vpc_id = aws_vpc.b.id
  auto_accept = true
}
# You MUST add routes on BOTH sides; peering carries no routes by itself.
resource "aws_route" "a_to_b" {
  route_table_id            = aws_route_table.a.id
  destination_cidr_block    = aws_vpc.b.cidr_block
  vpc_peering_connection_id = aws_vpc_peering_connection.a_to_b.id
}
# A<->B and B<->C does NOT give A<->C. Use TGW for transitive routing.
```

### Transit Gateway hub-and-spoke

```hcl
resource "aws_ec2_transit_gateway" "hub" { description = "central hub" }

resource "aws_ec2_transit_gateway_vpc_attachment" "vpc_a" {
  transit_gateway_id = aws_ec2_transit_gateway.hub.id
  vpc_id             = aws_vpc.a.id
  subnet_ids         = [aws_subnet.a_tgw.id]   # one TGW subnet per AZ
}
# Spokes route to other spokes via the TGW route table:
resource "aws_route" "a_to_all" {
  route_table_id         = aws_route_table.a.id
  destination_cidr_block = "10.0.0.0/8"        # all internal -> TGW
  transit_gateway_id     = aws_ec2_transit_gateway.hub.id
}
```

### PrivateLink endpoint service + consumer endpoint

```hcl
# Provider exposes an NLB-backed service
resource "aws_vpc_endpoint_service" "svc" {
  acceptance_required        = false
  network_load_balancer_arns = [aws_lb.svc_nlb.arn]
}
# Consumer creates a private interface endpoint to it
resource "aws_vpc_endpoint" "consume" {
  vpc_id              = aws_vpc.consumer.id
  service_name        = aws_vpc_endpoint_service.svc.service_name
  vpc_endpoint_type   = "Interface"
  subnet_ids          = [aws_subnet.consumer_a.id]
  security_group_ids  = [aws_security_group.endpoint.id]
  private_dns_enabled = true   # service DNS name resolves to the private ENI IP
}
```

### VPC Lattice service with an auth policy

```hcl
resource "aws_vpclattice_service_network" "core" {
  name      = "core"
  auth_type = "AWS_IAM"
}
resource "aws_vpclattice_service" "payments" {
  name      = "payments"
  auth_type = "AWS_IAM"
}
resource "aws_vpclattice_service_network_service_association" "payments" {
  service_identifier         = aws_vpclattice_service.payments.id
  service_network_identifier = aws_vpclattice_service_network.core.id
}
resource "aws_vpclattice_service_network_vpc_association" "checkout" {
  vpc_identifier             = aws_vpc.checkout.id
  service_network_identifier = aws_vpclattice_service_network.core.id
  security_group_ids         = [aws_security_group.lattice_clients.id]
}
resource "aws_vpclattice_auth_policy" "payments" {
  resource_identifier = aws_vpclattice_service.payments.arn
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { AWS = "arn:aws:iam::111122223333:role/checkout" }
      Action    = "vpc-lattice-svcs:Invoke"
      Resource  = "*"
      Condition = { StringEquals = { "vpc-lattice-svcs:RequestMethod" = "POST" } }
    }]
  })
}
```

With `auth_type = "AWS_IAM"`, an unsigned request gets a 403 even from inside an associated VPC, so every client must sign with SigV4 (the AWS SDKs do this; a plain `curl` does not).

### CloudFront distribution with cache behavior

```hcl
resource "aws_cloudfront_distribution" "cdn" {
  enabled = true
  origin {
    domain_name = aws_lb.origin.dns_name
    origin_id   = "alb"
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }
  default_cache_behavior {
    target_origin_id       = "alb"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    min_ttl                = 0
    default_ttl            = 86400        # 1 day
    max_ttl                = 31536000     # 1 year
    compress               = true
  }
  # cache key = which headers/query/cookies matter; over-broad keys destroy hit ratio
  restrictions {
    geo_restriction { restriction_type = "none" }
  }
  viewer_certificate {
    acm_certificate_arn      = var.cert_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}
```

### Reading the cache-hit numbers

Two pieces of arithmetic sit underneath every `default_ttl` and cache-key decision above: what fraction of requests the origin still sees, and what the TTL does to that fraction.

```
origin requests = (1 - h) x total requests          where h = cache hit ratio
origin offload  = 1 / (1 - h)                       how many times smaller the origin load is
hit ratio       h = 1 - 1 / (lambda x TTL)          lambda = requests/sec for one object at one edge
```

**What this actually says.** "The origin only sees the misses, and an object only misses once per TTL window per edge — so the more requests that arrive inside one TTL, the closer the hit ratio gets to 1."

The second line is the one people misjudge. Hit ratio feels linear but offload is a reciprocal, so the last few percentage points do almost all the work: going from 90% to 99% does not buy you 10% more, it buys you 10x more.

| Symbol | What it is |
|--------|------------|
| `h` | Cache hit ratio — fraction of requests the edge answers without touching origin |
| `1 - h` | Miss ratio — the fraction that becomes an origin request |
| `1 / (1 - h)` | Origin offload factor: how many edge requests each origin request now covers |
| `lambda` | Request rate for one object at one edge location, per second |
| `TTL` | How long the edge is allowed to reuse the cached copy (`default_ttl`, seconds) |
| `lambda x TTL` | Requests arriving per TTL window — of which exactly one is a miss |

**Walk one example.** A site serving 100M requests/day, at the hit ratios this module names:

```
      h        misses = (1-h) x 100M      origin req/day      offload 1/(1-h)
    0.00        1.00 x 100M                 100,000,000            1x
    0.50        0.50 x 100M                  50,000,000            2x
    0.90        0.10 x 100M                  10,000,000           10x
    0.95        0.05 x 100M                   5,000,000           20x
    0.99        0.01 x 100M                   1,000,000          100x
```

The section 14 team pushed static hit ratio "above 90%", which is the row that takes a saturated origin ALB from 100M to 10M requests/day. Note the top row: pitfall 3's per-user cache key drives `h` toward 0, and at `h = 0` the CDN forwards *every* request — you pay for the edge and still get 1x offload.

**Walk one more.** Now the TTL relation, using this config's `default_ttl = 86400` (1 day) versus the 60s TTL from pitfall 4, for one object at one edge:

```
   lambda (req/s)     TTL (s)     lambda x TTL     h = 1 - 1/(lambda x TTL)
        2.00           86400          172800              99.9994%
        2.00            3600            7200              99.9861%
        2.00              60             120              99.1667%
        0.05              60               3              66.6667%
```

A hot object is insensitive to TTL — at 2 req/s even a 60s TTL still hits 99.17%. A cold object is where TTL decides everything: at 0.05 req/s (one request every 20s), a 60s TTL yields only 3 requests per window, so 1 in 3 is a miss and the hit ratio collapses to 66.67%. This is why long TTLs plus versioned URLs (the section 8 "cache forever" row) matter most for the long tail, not for your homepage.

### Origin Shield: one cache tier in front of the origin

The hit-ratio math above is per cache. A CDN has more than one cache layer, and each layer that misses sends its own request upstream. In CloudFront a viewer request goes to an edge location, then on a miss to a regional edge cache, then to the origin. Viewers in many geographies use different regional edge caches, so each of them can miss on the same object and fetch it from the origin.

Origin Shield adds one more layer: a regional edge cache in the AWS Region you choose, which every other layer must go through to reach the origin. It also collapses concurrent misses for the same object into as few as one origin request.

<!-- clip origin-shield-one-fetch -->

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    E1(["Edge<br/>Tokyo"]) --> R1(["Regional cache<br/>Tokyo"])
    E2(["Edge<br/>Frankfurt"]) --> R2(["Regional cache<br/>Frankfurt"])
    E3(["Edge<br/>Virginia"]) --> R3(["Regional cache<br/>us-east-1"])
    R1 --> S(["Origin Shield<br/>us-east-1"])
    R2 --> S
    R3 -.->|"same Region:<br/>shield skipped"| O(["Origin<br/>us-east-1"])
    S --> O

    class E1,E2,E3 io
    class R1,R2,R3 base
    class S mathOp
    class O train
```

With the shield in the origin's Region, Tokyo and Frankfurt misses meet at one cache before the origin. The regional cache that sits in the shield's own Region skips the shield, and CloudFront does not charge Origin Shield for those requests.

```hcl
origin {
  domain_name = aws_lb.app.dns_name
  origin_id   = "app-alb"
  origin_shield {
    enabled              = true
    origin_shield_region = "us-east-1"   # the Region with the lowest latency to the origin
  }
}
```

Origin Shield is a property of each origin. Pick the Region of the origin if CloudFront offers Origin Shield there. For other Regions and for on-premises origins, pick the Origin Shield Region with the lowest latency to the origin.

**What it means.** "Without a shield, the origin sees one miss per regional cache per TTL. With a shield, it sees one miss per TTL."

```
origin fetches per TTL, no shield   <=  R x objects        R = regional caches that receive traffic for the object
origin fetches per TTL, with shield ~=  1 x objects
shield requests billed              =   cacheable requests x (1 - h_edge) x f_other x rate / 10,000
                                         + dynamic requests x rate / 10,000
```

| Symbol | What it is |
|--------|------------|
| `R` | Number of regional edge caches that see requests for the object |
| `h_edge` | Hit ratio of the edge and regional layers before the shield |
| `f_other` | Fraction of misses that come from regional caches in a Region other than the shield's |
| `rate` | Origin Shield charge per 10,000 requests, from the CloudFront pricing page for the shield Region |
| dynamic | `PUT`, `POST`, `PATCH`, `DELETE`, and `GET`/`HEAD` with caching off or TTL under 3,600 s. Always billed |

**Walk one example.** A media origin publishes 20,000 objects per 10-minute window (new video segments and thumbnails). Viewers come through 8 regional caches. The origin does just-in-time packaging, so each fetch costs CPU.

```
   no shield    8 caches x 20,000 objects    = up to 160,000 origin fetches per window
   with shield  1 x 20,000 objects           =        20,000 origin fetches per window
   reduction    160,000 / 20,000             =  8x fewer origin fetches
```

The 8x is the upper bound. A cache that gets no request for an object in the window does not fetch it, so the real ratio depends on how evenly viewers spread across Regions. The gain is largest for live video, image transformation, and origins with a hard capacity limit. It is small for low-cacheability or dynamic content: every dynamic request pays the shield charge and gains no cache hit.

Other CDNs have the same layer under other names: Cloudflare Tiered Cache, Fastly shielding, and Akamai Tiered Distribution. In a multi-CDN setup, AWS documents putting CloudFront with Origin Shield in front of the origin as the origin of the other CDNs, so every CDN shares one cache key and one origin-facing tier.

To check it works, enable CloudFront standard logs. A hit at the shield shows as `OriginShieldHit` in `x-edge-detailed-result-type`.

### Route 53 latency routing + failover

```hcl
resource "aws_route53_record" "us" {
  zone_id        = var.zone
  name           = "app.example.com"
  type           = "A"
  set_identifier = "us-east-1"
  latency_routing_policy { region = "us-east-1" }
  health_check_id = aws_route53_health_check.us.id   # unhealthy -> not returned
  alias {
    name                   = aws_lb.us.dns_name
    zone_id                = aws_lb.us.zone_id
    evaluate_target_health = true
  }
}
# A matching record for eu-west-1; resolvers get the lowest-latency healthy Region.
```

### CNAME flattening at the zone apex

A CDN gives you a hostname, such as `d111111abcdef8.cloudfront.net`, because the addresses behind it change. A CNAME can point `www.example.com` at that name. It cannot do so for `example.com`, because the apex must also hold NS and SOA records and a CNAME cannot share a name with other records (the rule is explained in [networking_for_devops](../networking_for_devops/networking_for_devops.md)). **Flattening** moves the CNAME lookup from the client to the authoritative DNS server:

```mermaid
sequenceDiagram
    participant U as User's resolver
    participant D as Authoritative DNS<br/>(flattening)
    participant C as CDN's DNS
    U->>D: A example.com?
    D->>C: A example.cdn.net?
    C-->>D: 203.0.113.10, TTL 60
    D-->>U: A 203.0.113.10
    Note over U,D: The resolver sees an A record,<br/>never a CNAME
```

*The zone stores a CNAME, but the answer on the wire is an A or AAAA record, so the apex stays valid.*

| | Cloudflare flattening | Route 53 alias record |
|---|---|---|
| Target | Any hostname | Selected AWS resources, or a record in the same hosted zone |
| Setup | Automatic at the apex. Optional for other names on paid plans | `alias` block on an A or AAAA record |
| Follows IP changes | Yes, by looking up the target | Yes, from AWS's own data |
| TTL | Set by the DNS provider | Fixed by the AWS target. You cannot set it |

```bash
dig +short CNAME example.com      # empty: the CNAME is hidden
dig +short A example.com          # the CDN's addresses
```

Three failure modes follow from the lookup moving to the server:

- **Wrong edge location.** Some CDNs choose an edge from the address of the resolver that asks. With flattening, the DNS provider asks, so a user in Mumbai can receive the edge nearest to the provider's server. Anycast CDNs are not affected, because every user gets the same addresses.
- **Hidden verification records.** A service that checks domain ownership by looking for a CNAME finds only an A record. Turn flattening off for that name.
- **A dangling target.** If the target has no A or AAAA record, the answer is empty (`NODATA`), which looks like a DNS change that has not spread yet.

The standards-based alternative is an `HTTPS` record in alias mode (RFC 9460): `example.com. HTTPS 0 example.cdn.net.` It is legal at the apex. Clients that do not query `HTTPS` records ignore it, so publish A and AAAA records too.

### Multi-CDN failover

A single CDN is a dependency that no multi-Region origin can fix. A second CDN covers a provider outage, and the steering is done in DNS:

```hcl
resource "aws_route53_health_check" "cdn_a" {
  fqdn              = "d111111abcdef8.cloudfront.net"   # the CDN's own name, not www
  type              = "HTTPS"
  port              = 443
  resource_path     = "/healthz-edge"
  request_interval  = 10
  failure_threshold = 3
}

resource "aws_route53_record" "www_primary" {
  zone_id         = var.zone
  name            = "www.example.com"
  type            = "CNAME"
  ttl             = 60
  set_identifier  = "cdn-a"
  records         = ["d111111abcdef8.cloudfront.net"]
  health_check_id = aws_route53_health_check.cdn_a.id
  failover_routing_policy { type = "PRIMARY" }
}

resource "aws_route53_record" "www_secondary" {
  zone_id        = var.zone
  name           = "www.example.com"
  type           = "CNAME"
  ttl            = 60
  set_identifier = "cdn-b"
  records        = ["www.example.com.cdn-b.example.net"]
  failover_routing_policy { type = "SECONDARY" }
}
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    user(["User"]) --> dns{"DNS steering<br/>+ health checks"}
    dns -->|"healthy"| a("CDN A")
    dns -.->|"A is down"| b("CDN B")
    a --> shield("Shared shield<br/>cache")
    b --> shield
    shield --> origin(["Origin"])

    class user io
    class dns mathOp
    class a train
    class b req
    class shield frozen
    class origin base
```

*Without the shared cache tier, CDN B starts cold when a failover happens and sends every miss to the origin.*

**How long a failover takes.** Detection time is the check interval times the failure threshold. Add the DNS TTL, because a resolver can hold the old answer for that long:

```
  worst case  =  interval x threshold  +  TTL

  10 s checks, threshold 3, TTL 60     ->  30 +  60  =   90 s
  30 s checks, threshold 3, TTL 60     ->  90 +  60  =  150 s
  10 s checks, threshold 3, TTL 3600   ->  30 + 3600 = 3630 s   (about an hour)
```

Some resolvers and long-lived client processes hold an answer longer than its TTL, so expect a tail after that time.

**Failover or active-active.** An idle CDN fails in ways that nobody sees: an expired certificate, a missing WAF rule, an origin that does not allow its addresses. Use weighted records and send CDN B a constant share, such as 5 to 10%. That share keeps its cache warm and tests its configuration every day.

**What must match on both CDNs** before a switch is safe:

- TLS certificates for the same names. Use DNS validation, because HTTP validation fails for a CDN that receives no traffic.
- Cache key, TTL rules, and compression. A different key means a different hit ratio or, worse, a wrong response.
- WAF rules, rate limits, and redirects. An attacker will use the weaker CDN.
- Origin access. If the origin accepts only CDN A's addresses or signed header, CDN B gets 403.
- Purge. The deploy pipeline must purge both, or a failover serves old content.
- Edge code. CloudFront Functions, Workers, and Fastly VCL are not portable, so keep edge logic small.

**The apex limits your choice.** A Route 53 alias can point `example.com` at CloudFront and not at another vendor's hostname. For a multi-CDN site, serve from `www` and redirect the apex to it, or use a DNS provider that flattens any target.

**The health check must test the CDN alone.** If `/healthz-edge` is fetched from the origin, an origin outage marks both CDNs as down and the switch achieves nothing. Serve it from the edge, and monitor the origin separately.

### Cache invalidation

```bash
# Invalidate cached objects after a deploy (first 1000 paths/month free, then ~$0.005/path)
aws cloudfront create-invalidation --distribution-id E123 --paths "/static/*"
# BETTER: version asset URLs (app.a1b2c3.js) so you never invalidate; cache forever
```

**Read it like this.** "The first 1000 invalidation paths each month are free; after that you are billed half a cent per path, every month, forever."

The bill is small per path and large per habit — a team that invalidates on every deploy is buying a recurring cost to undo a caching decision it made on purpose.

| Symbol | What it is |
|--------|------------|
| `paths` | Invalidation paths submitted in a calendar month (`/static/*` counts as one path) |
| `1000` | Free-tier paths per month, reset monthly |
| `$0.005` | Price per path beyond the free tier |
| `max(0, paths - 1000) x 0.005` | The monthly invalidation bill |

**Walk one example.** Four deploy cadences, same formula:

```
   paths/month     billable = max(0, paths - 1000)     cost at $0.005
          500                        0                     $0.00
         1000                        0                     $0.00
         5000                     4000                    $20.00
        20000                    19000                    $95.00
```

Versioned URLs move you permanently into the first two rows: a new content hash is a new object, so there is nothing to invalidate and the cached old copy simply ages out. That is the whole reason section 8's tradeoff table lists "versioned URLs (cache forever)" against "invalidation" — one has a $0 steady state and a higher hit ratio, the other has a monthly line item.

---

## 7. Real-World Examples

- **Netflix Open Connect** places CDN appliances inside ISPs so streams come from within the user's ISP network — extreme edge caching to minimize backbone traffic.
- **Cloudflare** fronts millions of sites with an anycast network: one IP, BGP routes each user to the nearest of 330+ cities across 100+ countries, terminating TLS, caching, running edge Workers, and absorbing DDoS before traffic reaches origins.
- **A multi-account enterprise** connects 50+ VPCs across teams via a central Transit Gateway with segmented route tables (prod can't reach dev), plus PrivateLink for shared services (a central logging/auth service consumed privately), avoiding a 1225-connection peering mesh.
- **SaaS providers** expose their API to customers' VPCs via PrivateLink so the customer reaches the service over private IPs without internet egress or peering — common for security-conscious B2B (e.g., Snowflake, Datadog).

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Multi-VPC connectivity | Peering (simple) | Transit Gateway (hub) | Few VPCs vs many (mesh explosion) |
| Service exposure | Peering (whole network) | PrivateLink (one service) | Least exposure vs simplicity |
| Service-to-service across accounts | PrivateLink per service | VPC Lattice service network | One endpoint per service vs one association per VPC plus IAM auth per request |
| Multi-Region backbone | TGW per Region + TGW peering | Cloud WAN core network | Hand-synced route tables vs one policy and a $0.50/hour floor per Region |
| Global routing | DNS-based (Route 53) | Anycast (Global Accelerator) | Failover after detection plus TTL vs after detection only, for new connections |
| CDN provider | CloudFront (AWS-native) | Cloudflare/Fastly (multi-origin) | Integration vs flexibility/features |
| CDN count | One CDN | Two CDNs with DNS steering | One configuration vs survival of a provider outage, at double the configuration |
| Two CDNs | Primary and standby | Weighted, both serving | Volume discount on one vs a warm cache and a configuration tested daily |
| Cache strategy | Versioned URLs (cache forever) | Invalidation | Simplicity/hit ratio vs control |
| Egress | NAT/internet | VPC Endpoints/PrivateLink | Cost + security |
| Cache key | Narrow (high hit ratio) | Broad (per-user) | Hit ratio vs correctness |

---

## 9. When to Use / When NOT to Use

**Use Transit Gateway when:** you have more than ~5 VPCs, need transitive routing, connect on-prem (VPN/Direct Connect), or want centralized route segmentation. **Use PrivateLink when:** exposing a single service privately across accounts/VPCs (especially SaaS to customers) without exposing whole networks. **Use a CDN when:** serving static assets, media, or cacheable API responses globally, or you want edge TLS/WAF/DDoS protection. **Use global LB/latency DNS when:** you run multiple Regions and want users routed to the nearest healthy one.

**Reconsider when:** you have only 2-3 VPCs (peering is simpler and cheaper than TGW's per-attachment + per-GB charges); content is fully dynamic and per-user (CDN cache hit ratio will be near zero — though edge TLS/DDoS may still help); a single Region serves your users well (global LB adds complexity for no latency win). Don't add a TGW or CDN reflexively — each has per-hour/per-GB costs.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Sit(["your situation"])
    Q1{"more than<br/>~5 VPCs?"}
    Q2{"exposing just<br/>one service?"}
    Q3{"cacheable<br/>content?"}
    Q4{"multiple<br/>Regions?"}
    TGW(["Transit Gateway"])
    Peer(["VPC Peering"])
    PL(["PrivateLink"])
    CDN(["CDN"])
    SkipCDN(["skip CDN<br/>near-zero hit ratio"])
    GLB(["Global LB /<br/>latency DNS"])
    One(["single Region<br/>skip global LB"])

    Sit --> Q1
    Sit --> Q2
    Sit --> Q3
    Sit --> Q4
    Q1 -->|"yes"| TGW
    Q1 -.->|"no, 2-3 VPCs"| Peer
    Q2 -->|"yes"| PL
    Q3 -->|"yes"| CDN
    Q3 -.->|"no"| SkipCDN
    Q4 -->|"yes"| GLB
    Q4 -.->|"no"| One

    class Sit io
    class Q1,Q2,Q3,Q4 mathOp
    class TGW,PL,CDN,GLB train
    class Peer,SkipCDN,One base
```

*These four checks are independent, not mutually exclusive — most platforms end up running Transit Gateway, PrivateLink, a CDN, and global LB together; the dotted branches are the "reconsider" guardrails from the paragraph above.*

---

## 10. Common Pitfalls

**Pitfall 1 — Expecting VPC peering to be transitive.**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["VPC A"]) -->|"peered"| B(["VPC B"])
    B -->|"peered"| C(["VPC C"])
    A -.->|"blocked: not transitive"| C

    class A req
    class B base
    class C frozen
```

*A is peered with B, and B is peered with C, but A still cannot reach C — peering never forwards traffic through an intermediate VPC. Only a Transit Gateway (the hub-and-spoke diagram in section 5) gives every VPC transitive reachability.*

```hcl
# BROKEN: peer A<->B and B<->C, then expect A to reach C through B
resource "aws_vpc_peering_connection" "a_b" {
  vpc_id      = aws_vpc.a.id
  peer_vpc_id = aws_vpc.b.id
}
resource "aws_vpc_peering_connection" "b_c" {
  vpc_id      = aws_vpc.b.id
  peer_vpc_id = aws_vpc.c.id
}
# A's packets to C are dropped: peering is NON-transitive, B does not route A->C.
```

```hcl
# FIX: use a Transit Gateway (transitive hub) for many-VPC routing
resource "aws_ec2_transit_gateway" "hub" {}
resource "aws_ec2_transit_gateway_vpc_attachment" "a" {
  transit_gateway_id = aws_ec2_transit_gateway.hub.id
  vpc_id             = aws_vpc.a.id
  subnet_ids         = [aws_subnet.a.id]
}
resource "aws_ec2_transit_gateway_vpc_attachment" "b" {
  transit_gateway_id = aws_ec2_transit_gateway.hub.id
  vpc_id             = aws_vpc.b.id
  subnet_ids         = [aws_subnet.b.id]
}
resource "aws_ec2_transit_gateway_vpc_attachment" "c" {
  transit_gateway_id = aws_ec2_transit_gateway.hub.id
  vpc_id             = aws_vpc.c.id
  subnet_ids         = [aws_subnet.c.id]
}
# Now A, B, C all route to each other via the TGW route table.
```

**Pitfall 2 — Overlapping CIDR ranges.** Two VPCs using `10.0.0.0/16` can't be peered or attached to the same TGW — routing is ambiguous. FIX: plan a non-overlapping IP address scheme (IPAM) up front; you can't renumber a live VPC easily.

**Pitfall 3 — CDN cache key too broad (caching per-user).** Including `Authorization` or all cookies/query strings in the cache key makes every request unique, dropping hit ratio to ~0% and hammering the origin. FIX: cache only on the headers/query params that actually vary the response; strip the rest. Conversely, caching authenticated/personalized responses with a narrow key serves one user's data to another — exclude truly per-user content from caching.

<!-- clip two-companies-one-cache-key -->

**Pitfall 4 — Long DNS TTL defeats failover.** A 3600s TTL on a failover record means clients keep hitting the dead Region for up to an hour. FIX: use short TTLs (30-60s) on records used for failover, or use an anycast proxy (Global Accelerator), whose failover waits for health check detection and not for DNS caches.

**What it means.** "Your failover time has two parts: the health check has to see the failure, and then the TTL that you published has to run out in every resolver."

```
worst-case client blackhole = detection + TTL       (resolver cached the dead IP right before the record changed)
average client blackhole    = detection + TTL / 2   (record changes land uniformly inside the cached window)
```

| Symbol | What it is |
|--------|------------|
| `TTL` | Seconds a resolver is allowed to reuse the cached answer before re-querying |
| `detection` | Check interval times failure threshold, 30 s for 10 s x 3. Until then Route 53 still hands out the dead IP |
| `+ TTL` | A resolver that cached one second before the record changed waits a full TTL |
| `+ TTL / 2` | Mean wait across clients, since the changes land uniformly in the window |
| anycast proxy | No cached answer to expire, so the TTL term is 0. Health check detection time remains |

**Walk one example.** The TTL part alone, for the two TTLs this module uses, counted from the moment the record changes:

```
   TTL (s)      worst-case stale      average stale      vs 3600s baseline
      3600          3600s = 60m          1800s = 30m               1x
        60            60s =  1m            30s = 0.5m              60x faster
```

Dropping the TTL from 3600s to 60s is a 60x improvement in the failover bound, which is the DNS part of the section 14 result. But note the floor: 60s of stale answers come on top of the detection time, and a faster health check does not make that part smaller. An anycast proxy removes the TTL term completely, because the IP address does not change. Detection time still applies to both designs, and section 4 gives the numbers.


**Pitfall 5: Origin Shield turned on for an API.** A team enables Origin Shield on every origin, including a JSON API that sends `Cache-Control: no-store`. The API's hit ratio stays at 0%, but every request now pays the shield charge and takes one more hop. FIX: enable the shield only on origins with cacheable content and a real duplicate-fetch problem, set its Region to the origin's Region, and confirm the gain with `OriginShieldHit` counts in the standard logs before you keep it.

---

## 11. Technologies & Tools

| Tool/Service | Purpose |
|--------------|---------|
| VPC Peering | Point-to-point private VPC link |
| Transit Gateway / NCC / Virtual WAN | Hub-and-spoke multi-VPC connectivity |
| PrivateLink / PSC / Private Link | Private single-service exposure |
| CloudFront / Cloudflare / Fastly | CDN, edge TLS/WAF/DDoS, edge compute |
| CloudFront Origin Shield / Cloudflare Tiered Cache / Fastly shielding | Single mid-tier cache in front of the origin that collapses duplicate misses |
| Global Accelerator | Anycast entry to an edge proxy, Region failover with no DNS TTL |
| Route 53 / Cloud DNS / Traffic Manager | DNS + routing policies + health checks |
| Direct Connect / VPN | Hybrid on-prem connectivity |
| VPC Lattice | Service-to-service networking with IAM auth policies across VPCs and accounts |
| Cloud WAN | Policy-driven global WAN with segments across Regions and on-prem |
| CNAME flattening / Route 53 alias / `HTTPS` record | Point the zone apex at a hostname |
| ACM / Let's Encrypt | TLS certificates |
| AWS IPAM | Non-overlapping CIDR planning |

---

## 12. Interview Questions with Answers

**Q: Why isn't VPC peering transitive, and what do you use instead at scale?**
**Short:** Peering is a direct one-to-one link that doesn't forward traffic through a third VPC, so a full mesh needs N(N-1)/2 connections; a Transit Gateway hub gives transitive routing instead.
VPC peering is a direct one-to-one connection that doesn't forward traffic through an intermediate VPC, so peering A-B and B-C does not give A-C — by design, to keep routing explicit and secure. At scale, a full mesh requires N(N-1)/2 peerings (50 VPCs = 1225 connections), which is unmanageable. Use a Transit Gateway, a regional hub that provides transitive routing and centralized route segmentation across many VPCs, VPNs, and Direct Connect links.

**Q: Transit Gateway, Cloud WAN, PrivateLink, or VPC Lattice: how do you pick for a new multi-account platform?**
**Short:** TGW routes networks in one Region, Cloud WAN routes networks across Regions from one policy, PrivateLink exposes one service, and VPC Lattice connects many services with IAM auth per request.
Pick by what you connect. Transit Gateway connects whole networks inside one Region with route tables you maintain. Cloud WAN connects whole networks across Regions and on-prem sites from one JSON core network policy, with segments acting as global VRFs, at a floor of $0.50 per core-network-edge-hour (about $365 a month per Region in us-east-1). PrivateLink exposes a single TCP service behind an NLB to consumers, one interface endpoint per consumer VPC. VPC Lattice connects many HTTP, HTTPS, gRPC, or TCP services across VPCs and accounts through a service network, tolerates overlapping CIDRs because it proxies instead of routing, and checks an IAM auth policy on every request. A common layout uses Cloud WAN or TGW for the network baseline (shared services, egress, on-prem) and Lattice for east-west service calls, so application teams never edit a route table.

**Q: What is PrivateLink and how does it differ from VPC peering?**
**Short:** PrivateLink exposes a single service behind an NLB via interface endpoints without sharing networks, while peering connects entire networks and requires non-overlapping CIDRs.
PrivateLink exposes a single service (behind an NLB) to consumer VPCs via interface endpoints with private IPs, without peering networks or sharing route tables — the consumer reaches only that service, never the whole provider VPC. Peering, by contrast, connects entire networks and requires non-overlapping CIDRs and route entries. Use PrivateLink for least-exposure service access (especially SaaS-to-customer), and peering/TGW when you genuinely need network-to-network routing.

**Q: How does a CDN reduce latency and origin load?**
**Short:** A CDN caches content at edge locations near users, serving requests from the nearest edge instead of a distant origin, cutting latency and offloading origin traffic by its cache hit ratio.
A CDN caches content at edge locations geographically close to users, so requests are served from the nearest edge instead of traveling to a distant origin, cutting round-trip latency and offloading the origin (a high cache hit ratio means most requests never reach it). It also terminates TLS at the edge, can run edge compute, and absorbs DDoS. The key metric is cache hit ratio — the higher it is, the more latency and origin cost you save.

**Q: What is a cache key and why does getting it wrong destroy a CDN's value?**
**Short:** The cache key is the request attributes the CDN matches against cached objects; too broad collapses the hit ratio toward zero, while too narrow on personalized content leaks one user's response to another.
The cache key is the set of attributes (path, plus chosen headers/query strings/cookies) the CDN uses to decide whether a request matches a cached object. If the key is too broad — e.g., including `Authorization` or a unique session cookie — every request looks unique, the hit ratio collapses toward 0%, and traffic floods the origin. If too narrow on personalized content, one user could receive another's cached response, so you must cache only on attributes that genuinely vary the response and exclude per-user data.

**Q: Compare DNS-based global routing with anycast-based (Global Accelerator).**
**Short:** DNS-based routing returns the nearest healthy Region's IP but failover is bounded by DNS TTL, while an anycast proxy keeps one static IP and moves new connections once health checks detect the failure.
DNS-based routing (Route 53 latency/failover policies) returns the nearest/healthy Region's IP to the resolver, but failover is bounded by DNS TTL and resolver caching — clients can keep hitting a dead Region for the TTL duration. Anycast (Global Accelerator, Cloudflare, GCP Global LB) advertises a single static IP and uses BGP to bring each user to an edge, where a proxy picks a healthy Region. A Region failure therefore costs only health check detection, 30 to 90 seconds on Global Accelerator with a threshold of 3, and then new connections move with no DNS-cache delay. The loss of an edge site is different, because BGP must withdraw the route and converge first. Use anycast when failover independent of DNS caches and stable IPs matter; DNS routing is simpler and often sufficient.

**Q: How do you choose between the Route 53 routing policies?**
**Short:** Route 53 policies map to a goal — simple for one endpoint, weighted for gradual rollout, latency for performance, geolocation for compliance, failover for active-passive DR — paired with health checks.
Use simple for one endpoint; weighted for canary/A-B/gradual migration; latency for routing global users to the lowest-latency Region; geolocation for compliance/localization by country; geoproximity when you want distance-based routing you can bias toward a Region; IP-based when you have the caller's CIDR ranges and want to override Route 53's geo inference for known ISP or corporate networks; failover for active-passive DR with health checks; and multivalue for simple health-checked client-side load balancing across up to eight records. The choice follows the goal — performance (latency), compliance (geolocation), resilience (failover), or rollout control (weighted). Pair them with health checks so unhealthy endpoints are removed from responses.

**Q: Why are overlapping CIDR ranges a problem, and how do you avoid them?**
**Short:** Overlapping CIDRs prevent peering or a shared Transit Gateway since the router can't tell where an IP lives, so a non-overlapping scheme should be planned up front with an IPAM tool.
Two VPCs with overlapping CIDRs (e.g., both `10.0.0.0/16`) can't be peered or share a Transit Gateway because the router can't unambiguously decide where a given IP lives. You avoid it by planning a non-overlapping address scheme up front — typically with an IPAM tool that allocates distinct ranges per VPC/account/Region — because renumbering a live, in-use VPC is disruptive. Treat IP planning as a foundational design step, not an afterthought.

**Q: Two VPCs both use `10.0.0.0/16` and must call each other's APIs. Why does VPC Lattice work when peering and Transit Gateway do not?**
**Short:** Lattice proxies each request to a service DNS name instead of routing packets between VPCs, so neither side ever needs a route to the other side's CIDR.
Peering and Transit Gateway forward packets by destination IP, so two VPCs with the same CIDR give the router two places for one address and the attachment is refused or the route is ambiguous. VPC Lattice never routes between the VPCs. The client resolves the service's Lattice DNS name, Route 53 Resolver points it at a Lattice endpoint in the client's own AZ, and Lattice opens a new connection to the target on the other side. Lattice traffic uses link-local and non-routable addresses from the managed prefix list `com.amazonaws.<region>.vpc-lattice`, so no route table changes; target security groups must allow that prefix list as the source, because the client's own security group never appears on the target side. The catch is scope: this works for named services (HTTP, HTTPS, gRPC, TLS, TCP), not for arbitrary host-to-host traffic such as SSH to any instance, and every call pays $0.025 per GB plus request charges.

**Q: How do you keep data-transfer costs under control in a multi-VPC/multi-Region setup?**
**Short:** Keep traffic in-AZ and in-Region, use free VPC Gateway Endpoints for S3/DynamoDB, and front traffic with a CDN, since Transit Gateway bills per attachment-hour plus per-GB unlike simple peering.
Keep traffic in-AZ and in-Region where possible (cross-AZ and especially cross-Region/internet transfer are billed), use VPC Gateway Endpoints for S3/DynamoDB (free) and PrivateLink instead of internet egress, and front user traffic with a CDN to offload origin egress. Be aware that Transit Gateway charges per attachment-hour plus per-GB processed, so for just two VPCs, peering (no per-GB TGW fee within a Region) can be cheaper. Use Cost Explorer to find the largest transfer line items — see [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md).

**Q: What is an origin shield, and when does it pay for itself?**
**Short:** An origin shield is one cache tier that every other CDN cache must pass through to reach the origin, so the origin sees about one miss per object per TTL instead of one per regional cache.
Without a shield, each regional edge cache that misses on an object fetches it from the origin, so a popular object can cost one origin fetch per regional cache per TTL. CloudFront Origin Shield adds a regional edge cache in a Region you pick (the one with the lowest latency to the origin) and routes all origin-bound traffic through it, and it collapses concurrent misses for the same object into as few as one origin request. It pays for itself when viewers are spread across many geographies and the origin is expensive per fetch: live video with just-in-time packaging, on-the-fly image transformation, an on-premises origin with limited bandwidth, or several CDNs that share one origin. It does not help dynamic or uncacheable traffic, which pays the per-request shield charge on every call. Cloudflare Tiered Cache and Fastly shielding are the same idea.

**Q: Your origin sits in us-east-1. Which Origin Shield Region do you pick, and what happens to requests that already arrive in that Region?**
**Short:** Pick us-east-1, the Region with the lowest latency to the origin; requests that reach the regional edge cache in that same Region skip the shield and are not billed for it.
AWS tells you to enable Origin Shield in the same Region as the origin when CloudFront offers it there, or in the lowest-latency Origin Shield Region for other origins, including on-premises ones. A shield far from the origin adds a long hop on every miss and removes most of the gain. Requests that would naturally go to the regional edge cache in the shield's own Region bypass the shield, so they carry no Origin Shield charge and appear as a regular `Hit` rather than `OriginShieldHit` in the logs. Origin Shield is set per origin, so a distribution with an S3 origin in one Region and an ALB in another can shield each in its own Region.

**Q: How do you design failover between two CDNs, and how fast is it?**
**Short:** Steer with DNS records and health checks on each CDN's own hostname. The switch takes the check interval times the failure threshold plus the DNS TTL, about 90 seconds with 10-second checks.
Put both CDNs behind one name with failover or weighted DNS records, and attach a health check that probes each CDN's own hostname. With 10-second checks, a threshold of 3 and a 60-second TTL, the worst case is 90 seconds, plus a tail of clients that ignore the TTL. The harder part is parity: certificates, cache keys, WAF rules, origin allowlists and purges must match on both. Send the second CDN a constant 5 to 10% of traffic so that its cache is warm and its faults show before you need it. Share one shield cache in front of the origin, or the failover itself can overload the origin.

**Q: What does CNAME flattening do, and what can it break?**
**Short:** The authoritative DNS server resolves the CNAME target itself and returns plain A or AAAA records, which makes a hostname target legal at the zone apex.
Flattening makes the authoritative server look up the CNAME target and answer with its A or AAAA records, so the client never sees a CNAME. That is what lets `example.com` point at a CDN hostname. It can break three things. A CDN that picks an edge from the resolver's address sees the DNS provider's address instead of the user's. A service that verifies ownership through a CNAME does not find one. A target with no address records produces an empty answer. Route 53 alias records solve the same problem, but only for AWS targets and records in the same zone.

**Q: How do you handle cache invalidation after a deploy?**
**Short:** Versioning asset URLs with a content hash lets a deploy produce new URLs so old cached objects simply age out, avoiding invalidation, which is slower and costs per path.
The cleanest approach is to avoid invalidation entirely by versioning asset URLs (e.g., `app.a1b2c3.js`) so a deploy produces new URLs and old cached objects simply age out — you can then cache assets for a year. When you must invalidate (e.g., a fixed path like `/index.html`), issue a CDN invalidation, but it's slower and, beyond the free tier, costs per path (~$0.005 on CloudFront). Prefer content-hashed filenames for static assets and short TTLs only for genuinely dynamic content.

**Q: When should you NOT put a CDN in front of your service?**
**Short:** Skip a CDN when content is fully dynamic and per-user, since the hit ratio approaches zero and it adds a hop without latency savings, though edge TLS and DDoS protection may still justify it.
When the content is fully dynamic and per-user (e.g., a personalized authenticated dashboard), the cache hit ratio approaches zero, so the CDN adds a hop and cost without latency savings on the cacheable dimension — though it may still be worth it for edge TLS termination, DDoS protection, and a single global entry point. For purely internal services not exposed to end users, a CDN is irrelevant. Evaluate based on cacheability and whether you need the edge security/DDoS benefits, not as a reflex.

**Q: What is a Transit Gateway route table used for?**
**Short:** A TGW route table controls which attachments can route to which others, enabling segmentation like letting prod spokes reach shared services without reaching each other.
A TGW route table controls which attachments (VPCs/VPNs) can route to which others, enabling network segmentation — for example, allowing prod spokes to reach a shared-services spoke but not each other, or isolating dev from prod. You associate attachments with route tables and propagate routes selectively, so the hub doesn't become a flat any-to-any network. This is how you enforce blast-radius boundaries in a hub-and-spoke topology.

**Q: How does global load balancing interact with health checks for failover?**
**Short:** Both DNS-based and anycast global load balancers stop routing to a failed backend, with Route 53 bounded by detection plus TTL and an anycast proxy by detection alone for new connections.
Both DNS-based and anycast global LBs continuously health-check each Regional backend and stop directing traffic to one that fails — Route 53 removes the unhealthy record from responses (subject to TTL), while an anycast proxy keeps the same IP and sends new connections to another Region as soon as its health checks fail. BGP is involved only when an edge site itself goes away, and then the route must converge. This automatic, health-driven steering is what turns multi-Region deployments into active-passive or active-active DR. Tune TTLs short for DNS-based failover, or use anycast when you need failover faster than DNS caching allows — see [disaster_recovery_and_resilience](../disaster_recovery_and_resilience/disaster_recovery_and_resilience.md).

**Q: What is the difference between a Gateway VPC endpoint and an Interface VPC endpoint (PrivateLink)?**
**Short:** A Gateway endpoint is a free route-table entry limited to S3 and DynamoDB, while an Interface endpoint is a billed, ENI-backed PrivateLink connection to nearly every other service.
A Gateway endpoint is a free VPC route-table entry limited to S3 and DynamoDB; an Interface endpoint is a billed, ENI-backed PrivateLink connection to nearly everything else. Gateway endpoints add a prefix-list route to your subnet's route table — no ENI, no security group, no per-GB charge — making them the default fix for NAT-gateway cost on S3/DynamoDB traffic. Interface endpoints consume an ENI per subnet/AZ, can be locked down with security groups, and are what backs the custom-service PrivateLink pattern in section 4. Default to the gateway endpoint whenever only S3/DynamoDB access is the goal, since it is strictly cheaper.

**Q: In the case study, why did multi-hop traffic across the peering mesh fail 'silently' instead of raising a clear error?**
**Short:** Non-transitive peering doesn't reject cross-hop traffic explicitly — packets are simply dropped because no route exists, producing a timeout that looks like a firewall block or packet loss.
Non-transitive peering doesn't route or reject cross-hop traffic explicitly — packets from A destined for C are simply dropped because no route exists via B, producing a timeout rather than an error message. This looks identical to a firewall block, a dead target, or ordinary packet loss, so engineers often chase the wrong hypothesis before realizing the topology itself cannot forward the packet. The case study's fix was structural, not diagnostic: replacing the 30-VPC mesh with a Transit Gateway hub so every VPC could reach every other VPC by design. Treat an unexplained cross-VPC timeout as a topology question first — trace the actual peering/TGW attachments before chasing application-level causes.

**Q: Besides caching, what other capabilities does a CDN edge provide, and when do they matter even if cache hit ratio is low?**
**Short:** A CDN edge also terminates TLS, absorbs DDoS, runs a WAF, and executes edge compute, all protecting the origin regardless of cache hit ratio on fully dynamic traffic.
A CDN edge also terminates TLS, absorbs DDoS traffic, runs a WAF, and can execute edge compute such as Cloudflare Workers close to the user. These matter even for fully dynamic, near-zero-hit-ratio traffic, since offloading TLS handshakes and filtering malicious requests across 330+ edge cities protects the origin regardless of whether content is cacheable. Netflix Open Connect goes further, placing CDN appliances inside ISP networks so streams barely cross the public backbone at all. Evaluate a CDN on its security and edge-compute value, not cache hit ratio alone, before ruling it out for personalized traffic.

**Q: How do AWS's Transit Gateway and PrivateLink map onto GCP and Azure?**
**Short:** AWS Transit Gateway maps to GCP Network Connectivity Center and Azure Virtual WAN, while AWS PrivateLink maps to GCP Private Service Connect and Azure Private Link.
AWS Transit Gateway maps to GCP Network Connectivity Center and Azure Virtual WAN; AWS PrivateLink maps to GCP Private Service Connect and Azure Private Link. Both hub concepts solve the same peering-mesh-explosion problem, and both private-service concepts expose a single service without network-level peering. All three clouds also mirror CloudFront and Route 53 with their own CDN and DNS-routing offerings — GCP Cloud CDN/Cloud DNS and Azure Front Door/Traffic Manager. Recognize the pattern behind the product name so you can translate an AWS-centric design onto another cloud without re-deriving the concepts from scratch.

---

## 13. Best Practices

- **Plan non-overlapping CIDRs** with IPAM before creating VPCs.
- **Use Transit Gateway** (not a peering mesh) past ~5 VPCs; segment with TGW route tables.
- **Expose services with PrivateLink** for least exposure across accounts/customers.
- **Keep traffic private**: VPC endpoints/PrivateLink over internet egress to cut cost and risk.
- **Front user traffic with a CDN**; version asset URLs to cache forever and avoid invalidations.
- **Tune cache keys narrowly** for high hit ratio; never cache per-user data on a shared key.
- **Use short TTLs (30-60s) for failover DNS**, or an anycast proxy when failover must not depend on DNS caches. Set short health check intervals for both.
- **Pair global routing with health checks** for automatic multi-Region failover.
- **If you run two CDNs, serve real traffic from both**, and keep certificates, cache keys, WAF rules, and purges in one shared configuration source.

---

## 14. Case Study

### Scenario: A growing platform drowns in a peering mesh and pays for stale, uncached global traffic

A company grew from 3 to 30 VPCs across teams, connecting them with VPC peering. New connections required updating routes on both sides of dozens of peerings, and a request that needed to traverse two hops just failed silently (peering is non-transitive). Meanwhile, global users complained of slow page loads, and the origin ALB was saturated because every static asset request traveled to us-east-1 — with no CDN. DNS used a 3600s TTL, so a Regional outage kept users hitting the dead Region for an hour.

```text
BROKEN:
  - 30 VPCs in a peering mesh (would need 435 peerings for full connectivity)
  - non-transitive routing -> multi-hop traffic silently dropped
  - no CDN -> all global static traffic hits us-east-1 ALB; origin saturated
  - DNS TTL 3600s -> failover takes up to an hour
```

```hcl
# FIX 1: replace the mesh with a Transit Gateway hub + segmented route tables
resource "aws_ec2_transit_gateway" "hub" {}
# each VPC attaches once; prod/dev/shared segmented via TGW route tables

# FIX 2: put CloudFront in front; version assets so they cache for a year
resource "aws_cloudfront_distribution" "cdn" {
  origin {
    domain_name = aws_lb.origin.dns_name
    origin_id   = "alb"
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }
  default_cache_behavior {
    target_origin_id       = "alb"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    default_ttl            = 86400
    max_ttl                = 31536000     # versioned URLs -> cache 1yr
    compress               = true
  }
}

# FIX 3: short TTL + health-checked failover (or Global Accelerator, with no TTL to wait for)
resource "aws_route53_record" "app" {
  zone_id        = var.zone
  name           = "app.example.com"
  type           = "CNAME"
  ttl            = 60
  records        = [aws_lb.primary.dns_name]
  set_identifier = "primary"
  failover_routing_policy { type = "PRIMARY" }
  health_check_id = aws_route53_health_check.primary.id
}
```

The team replaced the unmanageable mesh with a single Transit Gateway: each VPC attaches once, and TGW route tables segment prod from dev while allowing access to shared services — onboarding a new VPC became one attachment, and transitive routing "just worked." CloudFront fronted the app with content-hashed asset URLs, pushing the static cache hit ratio above 90% and slashing origin load and global latency. DNS TTL dropped to 60s with health-checked failover (later upgraded to Global Accelerator, which removes the TTL wait).

**Outcome:** connectivity went from 435 hypothetical peerings to 30 TGW attachments with clean segmentation, global page-load latency dropped sharply as the CDN served most requests from the edge, the origin ALB was no longer saturated, and the DNS wait in a Regional failover went from up to an hour to at most 60 s, plus health check detection time. The lessons: **hub-and-spoke beats a mesh at scale, the edge beats the origin for cacheable content, and failover speed is bounded by detection time plus your DNS TTL, or by detection time alone behind an anycast proxy.**

**Discussion questions:**
1. Why does a peering mesh become unmanageable, and how does a Transit Gateway change the math?
2. How did versioned asset URLs let the team cache aggressively without stale-content risk?
3. When would you choose Global Accelerator (anycast) over short-TTL DNS failover, and what does each cost?

---

**Cross-references:** [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) (VPC, subnets, ELB, Route 53 basics), [networking_for_devops](../networking_for_devops/networking_for_devops.md) (TCP/IP, DNS, BGP fundamentals), [gcp_and_azure_essentials](../gcp_and_azure_essentials/gcp_and_azure_essentials.md) (PSC, Virtual WAN, Front Door equivalents), [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) (data-transfer/egress cost), [disaster_recovery_and_resilience](../disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) (multi-Region failover), [serverless_and_faas](../serverless_and_faas/serverless_and_faas.md) (API Gateway/edge), [../../hld/](../../hld/README.md) (CDN and global load-balancing concepts).
