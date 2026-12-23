# Kubernetes Networking

> Phase 2 — Containers & Kubernetes · Difficulty: Advanced

> **Version anchor (2026-12-23).** **Kubernetes 1.38** (released 2026-12-16) is the current minor; **1.37 "Garhwal"** (2026-08-26) is the prior minor. **Gateway API v1.7** (v1.7.0 on 2026-10-29, latest patch v1.7.1 on 2026-12-18) is current on the Standard (GA) channel: v1.7 promoted **HTTPRoute retries** (`retry.codes`, `retry.attempts`, `retry.backoff`) to Standard, and TCPRoute/UDPRoute graduated to Standard in v1.6. and the **Gateway API Inference Extension** is GA; conformant implementations include Envoy Gateway, Istio, Traefik, kgateway, and NGINX Gateway Fabric. kube-proxy's **nftables** mode is the recommended Linux backend (SIG Network recommends it on 1.36+ with kernel 5.13+); **IPVS was deprecated in 1.35; the plan is to turn it off by default in 1.40 and to remove it in 1.43**. **IPv4/IPv6 dual-stack** Services and Pods have been stable since 1.23; the address-planning side is in [ipv6_and_dual_stack](ipv6_and_dual_stack.md). **ingress-nginx was retired in March 2026**: the community controller is archived and read-only, though the Kubernetes `Ingress` API itself remains supported (feature-frozen).

Kubernetes networking is where many engineers' understanding gets fuzzy — and where interviewers probe hardest. The model rests on a few rules (every Pod gets a routable IP; all Pods can reach each other without NAT) implemented by pluggable layers: the **CNI** (Pod IPs and connectivity), **Services + kube-proxy** (stable virtual IPs), **CoreDNS** (service discovery), **Ingress/Gateway API** (L7 entry), and **NetworkPolicy** (segmentation). This module traces a packet from the internet to a container and back.

> Operational networking primitives (DNS, CIDR, LB types, TLS) are in [networking_for_devops](../networking_for_devops/networking_for_devops.md). Service mesh internals are in [`../../backend/service_mesh_and_service_discovery`](../../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md). This module is the Kubernetes-specific dataplane.

---

## 1. Concept Overview

The Kubernetes network model has four foundational rules:
1. Every **Pod gets its own IP** (no port-mapping gymnastics).
2. **Pods can reach all other Pods** across nodes **without NAT**.
3. **Nodes can reach all Pods** without NAT.
4. A Pod sees its own IP as the same IP others use to reach it.

These rules are *implemented* by a **CNI plugin** (Calico, Cilium, AWS VPC CNI, Flannel) the kubelet calls when a Pod is created, to allocate an IP and wire up routing/overlay.

On top of Pod networking:
- **Service** — a stable virtual IP (ClusterIP) and DNS name front-ending a changing set of Pods; **kube-proxy** programs the dataplane (iptables/nftables) so the VIP load-balances to Pod IPs.
- **CoreDNS** — resolves Service names (`svc.ns.svc.cluster.local`) to ClusterIPs and headless Services to Pod IPs.
- **Ingress / Gateway API** — L7 HTTP routing (host/path) into Services via an ingress controller.
- **NetworkPolicy** — firewall rules between Pods (default is allow-all; policies restrict).

---

## 2. Intuition

> **One-line analogy**: Pods are apartments each with a unique mailing address (Pod IP), but tenants move constantly. A Service is the building's permanent front-desk number (ClusterIP) that always reaches *a* current tenant of the right type; CoreDNS is the phone book mapping names to those desk numbers; Ingress is the street-facing reception that routes visitors by who they're asking for.

**Mental model**: Pod IPs are ephemeral and churn with every deploy, so you never address Pods directly — you address a Service's stable VIP, and kube-proxy (or an eBPF dataplane) rewrites that to a live Pod IP. DNS gives the VIP a stable name. Ingress terminates external HTTP and routes to internal Services. NetworkPolicy is the segmentation layer that, once any policy selects a Pod, flips it from "allow all" to "deny except what's allowed."

**Why it matters**: Half of Kubernetes incidents are network-shaped: a Service with no ready endpoints, CoreDNS overload causing slow resolution, an Ingress misroute, a NetworkPolicy that accidentally cuts off a dependency, or subnet IP exhaustion blocking Pod scheduling. Knowing each layer's job makes "service unreachable" a 5-minute diagnosis instead of an afternoon.

**Key insight**: A ClusterIP is virtual — no machine has it. kube-proxy installs rules so that packets *to* the VIP get DNAT'd to a real Pod IP. There is nothing listening on the ClusterIP itself; understanding this dissolves most "why can't I reach my Service" confusion.

---

## 3. Core Principles

1. **Flat Pod network, no NAT between Pods.** The CNI guarantees this.
2. **Services are stable virtual IPs over ephemeral Pod IPs.** Address Services, not Pods.
3. **kube-proxy programs the dataplane, doesn't proxy (usually).** iptables/nftables rules DNAT VIP→Pod; the kernel forwards.
4. **DNS is service discovery.** CoreDNS resolves Service names; it's a critical, easily-overloaded component.
5. **NetworkPolicy is default-allow until a policy selects the Pod.** Then it's default-deny for that direction.
6. **Ingress/Gateway is the L7 edge.** One controller fronts many Services by host/path.

---

## 4. Types / Architectures / Strategies

### CNI plugins

| CNI | Dataplane | Notes |
|-----|-----------|-------|
| AWS VPC CNI | Pod gets a real VPC IP (ENI) | Native AWS routing; subnet IP exhaustion risk |
| Calico | BGP routing / overlay; iptables/eBPF | Strong NetworkPolicy, scalable |
| Cilium | eBPF | Replaces kube-proxy, rich policy/observability (Hubble) |
| Flannel | VXLAN overlay | Simple, no policy |

### kube-proxy modes

| Mode | Mechanism | Scaling |
|------|-----------|---------|
| iptables (default) | Sequential iptables chains, O(n) in Service count | Fine to ~1000s of Services; rule updates slow at high churn |
| nftables (recommended on Linux) | Single nftables verdict map, O(1) dispatch | Constant lookup time into the tens of thousands of Services |
| eBPF (Cilium, no kube-proxy) | eBPF programs | Best scale + observability |

### Traffic locality controls on a Service

By default kube-proxy spreads a Service's traffic evenly over every ready endpoint in the cluster, so in a 3-zone cluster about two thirds of calls leave the caller's zone. Four knobs change that, and they differ in whether locality is a preference or a hard rule.

| Control | Where | Behavior | If the local topology has no endpoint |
|---------|-------|----------|---------------------------------------|
| `trafficDistribution: PreferSameZone` | Service spec; GA in 1.35 (`PreferClose` is its deprecated alias, GA since 1.33) | All traffic from a zone goes to that zone's endpoints | Falls back to cluster-wide |
| `trafficDistribution: PreferSameNode` | Service spec; GA in 1.35 | Traffic goes to an endpoint on the caller's node | Falls back to same zone, then cluster-wide |
| `service.kubernetes.io/topology-mode: Auto` | Annotation (topology-aware routing) | EndpointSlice controller hands out zone hints in proportion to each zone's allocatable CPU, with safeguards | Hints are dropped and traffic goes cluster-wide; takes precedence over `trafficDistribution` if both are set |
| `internalTrafficPolicy: Local` / `externalTrafficPolicy: Local` | Service spec | Hard rule: node-local endpoints only | Traffic is dropped |

`externalTrafficPolicy: Local` also keeps the client IP. With the default `Cluster`, a node that forwards the packet to another node replaces the source address with its own.

<!-- clip the-client-address-stays-on-the-local-path -->

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph iptablesG["iptables: linear chain"]
        direction LR
        pkt1(["Packet to<br/>ClusterIP"]) --> r1{"rule 1<br/>match?"}
        r1 -->|"no"| r2{"rule 2<br/>match?"}
        r2 -->|"no"| rN{"rule N<br/>up to ~1000s"}
        rN -->|"match"| dnat1(["DNAT to<br/>Pod IP"])
    end

    subgraph nftG["nftables: O(1) verdict map"]
        direction LR
        pkt2(["Packet to<br/>ClusterIP"]) --> hash{"verdict map<br/>lookup"}
        hash -->|"O(1)"| dnat2(["DNAT to<br/>Pod IP"])
    end

    subgraph ebpfG["eBPF: kernel hook"]
        direction LR
        pkt3(["Packet to<br/>ClusterIP"]) --> hook{"eBPF program<br/>at kernel hook"}
        hook -->|"in-kernel"| dnat3(["DNAT to<br/>Pod IP"])
    end

    class pkt1,pkt2,pkt3 io
    class r1,r2,rN,hash,hook mathOp
    class dnat1,dnat2,dnat3 train
```

*Why scaling differs: iptables walks a growing chain of sequential rules for the first packet of each connection (linear in Service count — "rule updates slow at high churn"), nftables dispatches through a single O(1) verdict map regardless of Service count, and eBPF runs a single in-kernel hook — the mechanical reason nftables/eBPF stay fast past ~1000s of Services where iptables degrades.*

### Service discovery DNS

```
<service>.<namespace>.svc.cluster.local        -> ClusterIP
<pod-ip-dashed>.<ns>.pod.cluster.local         -> specific Pod
<pod>.<headless-svc>.<ns>.svc.cluster.local    -> headless Service member (StatefulSet)
```

---

## 5. Architecture Diagrams

**Internet to container — the full request path:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client"]) -->|"DNS: app.example.com<br/>to cloud LB IP"| lb(["Cloud LB"])
    lb --> ing(["Ingress controller<br/>terminates TLS, routes by host/path"])
    ing -->|"to Service ClusterIP"| vip{"ClusterIP (virtual)"}
    vip -->|"kube-proxy iptables/nftables DNAT"| pod(["Pod<br/>routable IP from CNI"])
    pod --> container(["Container"])

    class client,container io
    class lb frozen
    class ing,vip mathOp
    class pod train
```

*A cloud LB (from `type=LoadBalancer` or the Ingress controller's own LB) hands off to the ingress controller Pod, which terminates TLS and routes by host/path to a Service ClusterIP; kube-proxy's DNAT then rewrites the destination to a ready Pod IP.*

**Service VIP resolution:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    app(["App calls 'orders'"]) -->|"lookup"| dns("CoreDNS")
    dns -->|"orders.default.svc.cluster.local"| vip2{"ClusterIP 10.96.12.7"}
    vip2 -->|"iptables DNAT"| dnat{"pick READY endpoint<br/>round-robin / random"}
    dnat --> pod1(["Pod IP<br/>10.244.1.5"])
    dnat --> pod2(["Pod IP<br/>10.244.2.9"])

    class app req
    class dns,dnat mathOp
    class vip2 base
    class pod1,pod2 train
```

*CoreDNS resolves the Service name to its ClusterIP; the packet to that virtual IP is DNAT'd by an iptables rule to one of the ready endpoints only, round-robin or random.*

**NetworkPolicy — default-deny once a policy selects a Pod:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph before["No NetworkPolicy: Allow All"]
        direction LR
        A1(["Pod A"]) <-->|"any traffic, both ways"| B1(["Pod B"])
    end

    subgraph after["Policy Selects Pod B: Default-Deny"]
        direction LR
        A2(["Pod A"]) -.->|"to Pod B"| X2(["Denied,<br/>no policy allows it"])
        C2(["Allowed source<br/>(matches selector)"]) -->|"allowed"| B2(["Pod B"])
    end

    class A1,A2,C2 req
    class B1 train
    class B2 frozen
    class X2 lossN
```

*No policy means Pod A and Pod B can reach each other freely; the instant a policy selects Pod B for a direction, that direction flips to default-deny and only explicitly-allowed sources still get through — the same Pod B shown healthy-open on the left, locked-down on the right.*

---

## 6. How It Works — Detailed Mechanics

### Service + selector → endpoints

```yaml
apiVersion: v1
kind: Service
metadata: {name: orders}
spec:
  selector: {app: orders}        # finds Pods with app=orders
  ports: [{port: 80, targetPort: 8080}]   # Service:80 -> container:8080
  # type: ClusterIP (default)
```

```bash
kubectl get svc orders                      # shows the ClusterIP (virtual)
kubectl get endpointslices -l kubernetes.io/service-name=orders
#  lists the READY Pod IPs:8080. EMPTY here = the #1 cause of "connection refused".
```

### Keeping Service traffic in-zone with `trafficDistribution`

```yaml
apiVersion: v1
kind: Service
metadata: {name: orders}
spec:
  selector: {app: orders}
  ports: [{port: 80, targetPort: 8080}]
  trafficDistribution: PreferSameZone
```

The EndpointSlice controller writes a hint on each endpoint, and kube-proxy (or Cilium) on a node in `us-east-1a` programs only the endpoints hinted for `us-east-1a`:

```yaml
endpoints:
  - addresses: ["10.1.2.3"]
    zone: us-east-1a
    hints:
      forZones: [{name: us-east-1a}]
```

The cost case is plain arithmetic. AWS bills inter-AZ traffic at $0.01/GB in each direction, so every GB that crosses a zone costs $0.02. A service mesh moving 100,000 GB a month between pods in a 3-zone cluster sends about 66,667 GB across zones under even spreading, about $1,333 a month; with `PreferSameZone` and endpoints in every zone that drops to near zero. The price is load balance: the field ignores how many endpoints each zone has. If zone `a` has 6 replicas and gets 50% of client traffic while zone `c` has 1 replica, that one pod receives every request from zone `c` clients. Spread replicas with `topologySpreadConstraints` on `topology.kubernetes.io/zone` and scale each zone with its traffic before turning locality on. `topology-mode: Auto` handles skew for you by assigning hints by CPU share and dropping them when a zone would be overloaded, but it is less predictable and turns itself off with fewer endpoints than zones.

### Diagnosing in-cluster DNS

```bash
kubectl run -it --rm dnsutils --image=registry.k8s.io/e2e-test-images/agnhost:2.39 -- bash
> nslookup orders.default.svc.cluster.local      # should return the ClusterIP
> cat /etc/resolv.conf
#  nameserver 10.96.0.10   (CoreDNS ClusterIP)
#  search default.svc.cluster.local svc.cluster.local cluster.local
#  options ndots:5         <- the latency trap (see below)
```

### The `ndots:5` performance trap

With `ndots:5`, any name with fewer than 5 dots is first tried against every `search` domain. So an external lookup `api.vendor.com` (2 dots) becomes:

```mermaid
sequenceDiagram
    participant App as App (ndots:5)
    participant DNS as CoreDNS

    App->>DNS: api.vendor.com.default.svc.cluster.local
    DNS-->>App: NXDOMAIN
    App->>DNS: api.vendor.com.svc.cluster.local
    DNS-->>App: NXDOMAIN
    App->>DNS: api.vendor.com.cluster.local
    DNS-->>App: NXDOMAIN
    App->>DNS: api.vendor.com
    DNS-->>App: Answer (the real query)
```

*Every search-domain suffix is tried before the bare name — three wasted round trips before the one that succeeds.*

Four queries instead of one — multiplied across every request, this overloads CoreDNS. Fix: use a trailing dot (`api.vendor.com.`), set `dnsConfig` to lower `ndots`, or cache with NodeLocal DNSCache.

### Ingress (L7 routing)

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: web
spec:
  ingressClassName: external           # names the IngressClass whose controller owns this Ingress
  tls: [{hosts: [app.example.com], secretName: app-tls}]   # TLS terminated at the controller
  rules:
    - host: app.example.com
      http:
        paths:
          - {path: /api, pathType: Prefix, backend: {service: {name: api, port: {number: 80}}}}
          - {path: /,    pathType: Prefix, backend: {service: {name: web, port: {number: 80}}}}
```

Ingress is feature-frozen; **Gateway API** is its GA successor and where new L7 capability lands. It replaces the single annotation-driven Ingress object with a richer, role-oriented model (`GatewayClass`/`Gateway`/`HTTPRoute`) supporting traffic splitting, header matching, and cross-namespace routing natively. Implementations include Envoy Gateway, Istio, Traefik, kgateway, and NGINX Gateway Fabric. All of those except Traefik and NGINX Gateway Fabric are control planes over the same Envoy data plane — see [`technologies/envoy_proxy`](../../technologies/envoy_proxy/envoy_proxy.md).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph perSvc["1 LoadBalancer per Service (costly)"]
        direction LR
        c1(["Client"]) --> lb1(["LB #1"]) --> s1("Service A")
        c1 --> lb2(["LB #2"]) --> s2("Service B")
        c1 --> lb3(["LB #3"]) --> s3("Service C")
    end

    subgraph shared["Ingress: One Shared LB (cheap)"]
        direction LR
        c2(["Client"]) --> lbS(["Cloud LB"]) --> ic{"Ingress controller<br/>routes by host/path"}
        ic --> sA("Service A")
        ic --> sB("Service B")
        ic --> sC("Service C")
    end

    class c1,c2 io
    class lb1,lb2,lb3,lbS frozen
    class ic mathOp
    class s1,s2,s3,sA,sB,sC train
```

*One `LoadBalancer` Service per app (left) multiplies cloud LB cost with no L7 features; an Ingress controller behind a single shared LB (right) fronts every Service by host/path — the pattern that lets an Ingress or Gateway API controller "front dozens of microservices behind one cloud LB" (see Real-World Examples).*

### Gateway API with retries (Standard since v1.7)

The same routing as the Ingress above, as Gateway API objects, plus the retry stanza that v1.7.0 promoted to the Standard channel. Retries used to need a controller-specific annotation or policy CRD; now they are part of the portable `HTTPRoute` rule.

```yaml
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: {name: external, namespace: infra}
spec:
  gatewayClassName: envoy-gateway          # whichever implementation runs the data plane
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
      hostname: app.example.com
      tls: {certificateRefs: [{name: app-tls}]}
      allowedRoutes: {namespaces: {from: All}}
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: {name: api, namespace: shop}
spec:
  parentRefs: [{name: external, namespace: infra}]
  hostnames: [app.example.com]
  rules:
    - matches: [{path: {type: PathPrefix, value: /api}}]
      backendRefs: [{name: api, port: 80}]
      timeouts: {request: 10s}              # retries must fit inside this budget
      retry:
        codes: [502, 503, 504]              # 500, 502, 503, 504 are the conformance-tested codes
        attempts: 2                         # retries in addition to the first try
        backoff: 100ms                      # base interval; the curve and jitter are implementation-specific
```

Two rules make this safe. First, `timeouts.request` caps the whole exchange: the initial attempt plus every retry must finish inside it, or the Gateway returns a timeout. Second, only retry idempotent routes. A `POST /api/orders` retried on a 503 that the backend had already committed creates a second order, so put non-idempotent paths in their own rule with no `retry` block. `attempts: 2` also multiplies worst-case backend load by 3 during an outage, which is how retries turn a brownout into a retry storm; keep it at 1 or 2 and pair it with a circuit breaker or rate limit at the mesh layer.

### Dual-stack Services

On a cluster configured with both an IPv4 and an IPv6 Service CIDR (stable since 1.23), each Service chooses its families:

```yaml
apiVersion: v1
kind: Service
metadata: {name: web}
spec:
  ipFamilyPolicy: PreferDualStack     # SingleStack (default) | PreferDualStack | RequireDualStack
  ipFamilies: [IPv6, IPv4]            # order decides which address lands in .spec.clusterIP
  selector: {app: web}
  ports: [{port: 80}]
```

A Service with no `ipFamilyPolicy` gets `SingleStack` in the family of the *first* `--service-cluster-ip-range`, so turning on dual-stack changes nothing for existing Services until you set the policy. `RequireDualStack` fails creation on a single-stack cluster; `PreferDualStack` falls back silently. The primary family is immutable on an existing Service; you can add or drop only the secondary one. EKS is the notable exception: an EKS cluster is either IPv4 or IPv6 for its whole life and does not support dual-stack Pods or Services. Address planning, NAT64/DNS64 and the EKS IPv6 model are in [ipv6_and_dual_stack](ipv6_and_dual_stack.md).

### NetworkPolicy (default-deny + explicit allow)

```yaml
# Default-deny all ingress in a namespace (zero-trust baseline):
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: default-deny-ingress, namespace: payments}
spec:
  podSelector: {}            # all pods in the namespace
  policyTypes: [Ingress]
  # no ingress rules = deny all inbound
---
# Then explicitly allow only the api tier to reach the db:
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: allow-api-to-db, namespace: payments}
spec:
  podSelector: {matchLabels: {app: db}}
  policyTypes: [Ingress]
  ingress:
    - from: [{podSelector: {matchLabels: {app: api}}}]
      ports: [{protocol: TCP, port: 5432}]
```

NetworkPolicy is only enforced if the CNI supports it (Calico/Cilium yes; Flannel no, AWS VPC CNI needs the policy add-on).

---

## 7. Real-World Examples

- **AWS VPC CNI** assigns each Pod a real VPC IP via ENIs, giving native security-group integration but creating **subnet IP exhaustion** at scale (a `/24` ≈ 250 Pods) — a top EKS sizing pitfall.
- **Cilium + eBPF** replaces kube-proxy entirely, scaling Service routing past iptables limits and providing flow observability (Hubble) — increasingly the default for large clusters.
- **NodeLocal DNSCache** is widely deployed to fix CoreDNS overload: a per-node DNS cache absorbs the `ndots` amplification and cuts CoreDNS QPS dramatically.
- **Gateway API controllers** (Envoy Gateway, Istio, Traefik, kgateway, NGINX Gateway Fabric) front dozens of microservices behind one cloud LB with host/path routing and TLS termination, instead of one expensive `LoadBalancer` Service per app.

### Sizing the subnet: where "a `/24` ≈ 250 Pods" comes from

```
usable Pod IPs = 2^(32 - mask) - 5
```

**Read it like this.** "Under the AWS VPC CNI a Pod is not a cheap overlay address — it consumes one real subnet IP, so the subnet mask, not the node count, sets your Pod ceiling."

That framing is what makes VPC-CNI sizing a *day-zero* decision: nodes can be added elastically, but a subnet's mask is fixed at creation, so a cluster can be nowhere near its CPU limit and still refuse to schedule Pods.

| Symbol | What it is |
|--------|------------|
| `mask` | The subnet's prefix length — the number of leading bits fixed by the network |
| `32 - mask` | Host bits left over; every combination of them is one address |
| `2^(32 - mask)` | Total addresses in the subnet, before anything is reserved |
| `- 5` | AWS reserves 5 per subnet (network, VPC router, DNS, future use, broadcast) |
| result | The hard ceiling on simultaneously-running Pods in that subnet |

**Walk one example.** Push each mask through the formula and read off the ceiling:

```
  mask    host bits   2^(32-mask)   minus 5 reserved   Pod ceiling
  /24         8            256            -5              251
  /23         9            512            -5              507
  /22        10           1024            -5             1019
  /21        11           2048            -5             2043
  /20        12           4096            -5             4091

  Each step of -1 on the mask doubles the ceiling. Going /24 -> /20 is
  4 steps, so 251 -> 4091: about 16x the Pods for zero extra nodes.
```

So a cluster that needs 1000 Pods cannot fit in a `/24` (251) or a `/23` (507) no matter how large the instances are — a `/22` is the first mask that clears it.

**Why prefix delegation helps a different problem.** Prefix delegation hands each ENI a `/28` — `2^(32-28) = 16` addresses — instead of secondary IPs one at a time. That raises *Pods per node* and cuts the ENI-attachment latency on Pod start, but it does not add subnet capacity: a `/24` with 251 usable addresses has 16 blocks of `/28`, and the first and the last hold AWS-reserved addresses, so `16 - 2 = 14` whole prefixes fit. They cover 224 addresses, and a partly-used prefix still reserves all 16. Prefix delegation buys node density; only a larger or secondary CIDR raises the ceiling itself.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| CNI | AWS VPC CNI (native IPs) | Calico/Cilium (overlay/eBPF) | VPC integration vs IP conservation + policy |
| kube-proxy | iptables (default) | nftables / eBPF | Service count + churn |
| Edge | Ingress (one LB, shared) | LoadBalancer per Service | Cost + L7 features |
| L7 routing API | Ingress (simple, feature-frozen) | Gateway API (richer, the successor) | Feature needs vs migration effort |
| DNS | Cluster CoreDNS | + NodeLocal DNSCache | QPS scale |
| Segmentation | No policy (flat, simple) | NetworkPolicy (zero-trust) | Security posture |
| Traffic locality | Even spread (default) | `trafficDistribution: PreferSameZone` | Cross-AZ cost and latency vs per-zone overload risk |

---

## 9. When to Use / When NOT to Use

**Invest in network design when:** running multi-tenant clusters (NetworkPolicy segmentation), large clusters (CNI/IP planning, nftables/eBPF), or internet-facing apps (Ingress/Gateway + TLS).

**Keep it simple when:** a small single-tenant cluster — defaults (managed CNI, iptables kube-proxy, one Ingress) are fine. Don't hand-roll a service mesh for three services; don't add NetworkPolicy complexity without a segmentation requirement.

---

## 10. Common Pitfalls

**Pitfall 1 — Service has zero endpoints (selector/readiness mismatch).**

```bash
# BROKEN symptom: "connection refused" / timeouts to a Service that "exists".
kubectl get svc orders            # has a ClusterIP, looks fine
kubectl get endpointslices -l kubernetes.io/service-name=orders   # EMPTY
#  Cause: Service selector doesn't match Pod labels, OR no Pod is passing readiness.
```

```bash
# FIX: align selector with pod labels; ensure pods are Ready.
kubectl get pods --show-labels | grep orders     # confirm labels match the selector
kubectl describe pod <orders-pod> | grep -A3 Readiness   # confirm readiness passes
```

**Pitfall 2 — NetworkPolicy locks out a needed dependency (and DNS).** Applying a default-deny *egress* policy without explicitly allowing DNS (UDP/TCP 53 to kube-system CoreDNS) breaks *all* name resolution in the namespace. The query packets are dropped, so each lookup runs into a timeout.

```yaml
# FIX: when default-denying egress, always allow DNS egress.
egress:
  - to: [{namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: kube-system}}}]
    ports: [{protocol: UDP, port: 53}, {protocol: TCP, port: 53}]
```

**Pitfall 3: `PreferSameZone` on a Service with uneven replicas per zone.** A Deployment with 5 replicas over 3 zones can land 3, 1, and 1. With `trafficDistribution: PreferSameZone` and clients spread evenly, each lone pod takes all traffic from its zone's clients, about three times the load of each pod in the busy zone. FIX: add a `topologySpreadConstraints` entry with `topologyKey: topology.kubernetes.io/zone` and `maxSkew: 1`, keep at least 2 replicas per zone, and watch per-pod request rate after enabling.

<!-- clip zone-preference-overloads-the-lone-pod -->

**Pitfall 4: `ndots:5` DNS amplification.** External hostnames in app config trigger 3 failed lookups each, one for each search domain, and the A and AAAA queries double that, overloading CoreDNS and adding latency. FIX: use FQDNs with trailing dots, deploy NodeLocal DNSCache, or set a lower `ndots` in the Pod's `dnsConfig`.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Calico / Cilium / AWS VPC CNI / Flannel | CNI (Pod networking, policy) |
| CoreDNS + NodeLocal DNSCache | Service discovery + per-node cache |
| Gateway API (Envoy Gateway, Istio, Traefik, kgateway, NGINX Gateway Fabric) | L7 routing, TLS termination, HTTPRoute retries (Standard since v1.7.0) |
| kube-proxy (iptables/nftables) / Cilium eBPF | Service dataplane |
| Hubble (Cilium) | Flow-level network observability |
| `kubectl get endpointslices` | Endpoint debugging |
| `dnsutils` pod / `nslookup` | DNS debugging |
| MetalLB | LoadBalancer for on-prem clusters |

---

## 12. Interview Questions with Answers

**Q: What are the rules of the Kubernetes network model?**
**Short:** Every Pod gets its own IP and can reach every other Pod across nodes without NAT, and a Pod sees its own IP the same way others reach it.
Every Pod gets its own IP; all Pods can communicate with all other Pods across nodes without NAT; nodes can reach all Pods without NAT; and a Pod sees its own IP as the same one others use to reach it. This flat model is implemented by the CNI plugin and is what lets Services and DNS work uniformly regardless of which node a Pod lands on.

**Q: What is a ClusterIP, and what's actually listening on it?**
**Short:** A ClusterIP is a virtual IP with nothing listening on it; kube-proxy DNATs packets destined for it to one of the Service's ready Pod IPs.
A ClusterIP is a *virtual* IP for a Service — no machine or NIC holds it. kube-proxy installs iptables/nftables rules so packets destined for the ClusterIP are DNAT'd to one of the Service's ready Pod IPs. Nothing listens on the ClusterIP itself; the kernel rewrites the destination. Understanding this resolves most "I can't reach my Service" confusion.

**Q: You set `trafficDistribution: PreferSameZone` to cut cross-AZ cost, and one pod's CPU pinned at 100%. Why?**
**Short:** PreferSameZone sends all of a zone's traffic to that zone's endpoints regardless of how many there are, so a zone with one replica and many clients overloads that replica.
`PreferSameZone` is a fixed rule: if a zone has any ready endpoint, every request from clients in that zone goes to endpoints in that zone, and only a zone with none falls back to cluster-wide. It does not weigh endpoint counts or client volume, so 5 replicas spread 3/1/1 with clients spread evenly give each lone replica about three times the load of the others. The older `service.kubernetes.io/topology-mode: Auto` annotation guards against this by assigning zone hints in proportion to allocatable CPU and dropping them when a zone would be overloaded, at the cost of less predictable routing. With `trafficDistribution`, balance the topology yourself: a zone `topologySpreadConstraint` with `maxSkew: 1`, per-zone replica counts that follow per-zone traffic, and an alert on per-pod request rate.

**Q: What does the CNI do?**
**Short:** It's invoked by the kubelet at Pod creation to allocate the Pod's IP and wire up routing so the flat Kubernetes network model holds.
The Container Network Interface plugin is invoked by the kubelet when a Pod is created to allocate the Pod's IP and wire up connectivity (routes, overlay/VXLAN, or BGP) so the network-model rules hold. Different CNIs implement it differently — AWS VPC CNI hands out real VPC IPs, Calico uses BGP/overlay, Cilium uses eBPF — and some (Calico/Cilium) also enforce NetworkPolicy.

**Q: How does kube-proxy work, and what are its modes?**
**Short:** kube-proxy programs the node dataplane from Services and EndpointSlices — sequential iptables chains, the O(1) nftables verdict map, or eBPF replacing it entirely.
kube-proxy watches Services and EndpointSlices and programs the node's dataplane so Service VIPs route to ready Pod IPs. In iptables mode (the default) it installs chains that the kernel walks for the first packet of each connection, so the cost to open a connection grows with Service count; in nftables mode, the recommended mode on Linux, it installs a single verdict map, giving O(1) dispatch that stays flat into the tens of thousands of Services; with Cilium/eBPF, kube-proxy is replaced by eBPF programs entirely. In iptables/nftables modes it doesn't proxy bytes itself; the kernel forwards. The third historical mode, IPVS, was marked deprecated in 1.35 (see the IPVS question in §12).

**Q: Why was kube-proxy's IPVS mode deprecated, and what should a cluster running it migrate to?**
**Short:** IPVS never matched every Service edge case and still leaned on iptables; it is deprecated since 1.35, off by default from 1.40, removed in 1.43, and nftables is the target.
Kubernetes deprecated the IPVS kube-proxy mode in 1.35. The plan in KEP-5495 is to turn it off by default in 1.40, where only the `KubeProxyIPVS` feature gate brings it back, and to remove the code in 1.43. The kernel IPVS API turned out to be a poor match for the Service API: the backend never implemented every Service edge case, it has no batch-update call, and it falls back to iptables for everything beyond plain load balancing, so it inherits iptables' scaling limits and its long-term support problem (Red Hat plans to remove the iptables API from RHEL). The nftables backend, GA since 1.33, is feature-complete and benchmarks no slower than IPVS. SIG Network recommends nftables on 1.36 or later with kernel 5.13 or later, because post-1.33 scaling fixes were not backported; on older clusters or kernels, iptables mode is the fallback. Migrate by switching a node pool at a time to `--proxy-mode=nftables` (or the equivalent `KubeProxyConfiguration` field) and validating Service connectivity before rolling the rest, since the two modes use different kernel primitives and a mid-migration node runs one or the other, never both.

**Q: Walk a packet from the internet to a container.**
**Short:** The cloud LB hands the packet to the ingress controller, kube-proxy DNATs it from the Service ClusterIP to a ready Pod IP, then the CNI routes it to the container.
Client DNS resolves to a cloud LB; the LB forwards to the ingress controller Pod, which terminates TLS and routes by host/path to a Service ClusterIP; kube-proxy's rules DNAT the ClusterIP to a ready Pod IP; the CNI's routing delivers the packet to that Pod on its node; the container receives it on `targetPort`. The response retraces the path (with SNAT where needed).

**Q: How does service discovery / DNS work in Kubernetes?**
**Short:** CoreDNS resolves names like `orders.default.svc.cluster.local` to a stable ClusterIP, decoupling clients from churning Pod IPs.
CoreDNS runs as a Service and resolves names like `orders.default.svc.cluster.local` to the Service's ClusterIP (and headless Services to individual Pod IPs). Pods get `/etc/resolv.conf` pointing at CoreDNS with a `search` list and `ndots:5`. Apps call Services by name; CoreDNS returns the stable VIP, decoupling clients from churning Pod IPs.

**Q: Explain the `ndots:5` problem.**
**Short:** `ndots:5` retries any name with fewer than 5 dots against each search domain first, so an external name triggers several wasted lookups before the real one.
`ndots:5` means any name with fewer than 5 dots is tried against each `search` domain before being queried as-is. So `api.vendor.com` (2 dots) triggers 4 lookups (3 failed search-domain attempts + the real one). Across many requests this multiplies CoreDNS load and adds latency. Fixes: trailing-dot FQDNs, NodeLocal DNSCache, or lowering `ndots` via Pod `dnsConfig`.

**Q: A Service exists but clients get "connection refused." How do you debug?**
**Short:** Check whether the Service's EndpointSlices are empty — meaning the selector doesn't match Pod labels or no Pod is passing readiness — before suspecting anything else.
Check the EndpointSlices: `kubectl get endpointslices -l kubernetes.io/service-name=<svc>`. If empty, either the Service selector doesn't match any Pod labels, or no Pod is passing its readiness probe (only ready Pods become endpoints). Verify Pod labels match the selector and that readiness succeeds. If endpoints exist but it still fails, check NetworkPolicy and the `targetPort`.

**Q: How does NetworkPolicy work and what's the default?**
**Short:** All Pod traffic is allowed by default, but selecting a Pod in any direction makes that direction default-deny, and enforcement requires CNI support.
By default all Pod-to-Pod traffic is allowed. The moment a NetworkPolicy selects a Pod for a direction (Ingress/Egress), that direction becomes default-deny for that Pod, and only the policy's explicit `from`/`to` rules are permitted. Policies are additive (union of allows). Crucially, NetworkPolicy is only enforced if the CNI supports it — Flannel doesn't, AWS VPC CNI needs an add-on.

**Q: Ingress vs LoadBalancer Service vs Gateway API?**
**Short:** A LoadBalancer Service provisions one costly L4 LB per Service, Ingress routes many Services through one L7 controller but is feature-frozen, and Gateway API is its GA successor.
A `LoadBalancer` Service provisions one cloud LB per Service (costly, L4). Ingress lets one ingress controller (behind a single LB) route HTTP by host/path to many Services with TLS termination — far cheaper and L7-aware, though the Ingress API itself is feature-frozen. Gateway API is its GA successor and the target for new work: role-separated `GatewayClass`/`Gateway`/`HTTPRoute`, with native traffic splitting and header matching instead of Ingress's per-controller annotations.

**Q: You add `retry: {attempts: 2}` to an HTTPRoute and a payment endpoint starts creating duplicate orders. Why?**
**Short:** HTTPRoute retries replay the request on a retryable status, and a non-idempotent POST that the backend already committed is executed again on the retry.
Gateway API v1.7.0 made `retry` (`codes`, `attempts`, `backoff`) a Standard field on an `HTTPRoute` rule, so it now applies portably across implementations. The Gateway retries when the backend returns one of the listed codes or the connection fails, and it cannot know whether the backend had already done the work: an order service that commits and then returns a 503 from a slow dependency gets the same POST again. Split routes so that only idempotent paths (GETs, PUTs with a client-supplied key) carry a `retry` block, or make the backend idempotent with an idempotency key. Also bound the blast radius: `attempts: 2` means up to 3 requests per call during an outage, so set a `timeouts.request` that caps the total and keep attempts low.

**Q: What do `ipFamilyPolicy` and `ipFamilies` control on a dual-stack Service?**
**Short:** `ipFamilyPolicy` picks single-stack, prefer-dual or require-dual allocation, and the order of `ipFamilies` decides which family becomes the primary `clusterIP`.
On a cluster with both IPv4 and IPv6 Service ranges, `ipFamilyPolicy: SingleStack` (the default) allocates one ClusterIP from the first configured range, `PreferDualStack` allocates both and silently falls back to one on a single-stack cluster, and `RequireDualStack` allocates both or fails creation. `ipFamilies` sets the order, for example `[IPv6, IPv4]`, and the first entry is what lands in the legacy `.spec.clusterIP` field. The primary family is immutable afterwards; only the secondary can be added or removed. The trap is assuming that enabling dual-stack on the cluster makes existing Services reachable over IPv6: they stay `SingleStack` until each Service opts in.

**Q: ingress-nginx was retired in March 2026: what does that actually mean for a cluster running it today?**
**Short:** The community ingress-nginx project stopped shipping releases and security patches in March 2026, but a running cluster keeps working until the next unpatched CVE.
The Kubernetes Steering and Security Response Committees retired the community `ingress-nginx` controller in March 2026: its repository is archived read-only, and no further releases, bug fixes, or security patches will ship from the project. This does not touch the Kubernetes `Ingress` API itself (still supported, though feature-frozen) or the NGINX web server — only that one community controller binary. A cluster running it doesn't break on the retirement date, but every day after is a day closer to an unpatched CVE with no fix coming, so the practical move is to migrate off it now: to Gateway API (the strategic target) or to a still-maintained Ingress controller such as F5/NGINX Inc.'s separate `kubernetes-ingress` project, HAProxy, or Traefik.

**Q: Why does AWS VPC CNI risk IP exhaustion?**
**Short:** It assigns each Pod a real VPC subnet IP via ENIs, so a small subnet caps Pod count regardless of node count and dense clusters exhaust it.
It assigns each Pod a real IP from the VPC subnet (via ENIs), so Pod IPs consume subnet address space directly. A `/24` subnet (~250 usable IPs) supports only ~250 Pods regardless of node count, so dense clusters exhaust subnets and Pods get stuck Pending with IP-allocation errors. Mitigations: larger/secondary CIDRs, prefix delegation (assign /28 prefixes per ENI), or an overlay CNI.

**Q: How does AWS VPC CNI prefix delegation change the pod-density math, and what does it not fix?**
**Short:** Prefix delegation hands each ENI a /28 of 16 addresses at once, raising pods-per-node density, but it does not add subnet capacity.
Without prefix delegation, the VPC CNI assigns Pods one secondary IP per ENI slot at a time, capping Pods-per-node at roughly `ENIs x IPs-per-ENI` and making Pod startup wait on an EC2 API call per IP. Prefix delegation instead hands each ENI a whole `/28` (16 addresses) in a single allocation, so a node hosts far more Pods before running out of ENI slots and startup latency drops because IPs are pre-warmed in bulk. What it does not change is the subnet's total address ceiling: a `/24` still holds only 251 usable IPs, and now they're consumed in blocks of 16 rather than singly, so a lightly-populated prefix can strand up to 15 unused addresses. Use prefix delegation to fix node density and Pod-start latency; use a larger or secondary CIDR to fix subnet exhaustion — they solve different problems.

**Q: What happens to a Service's traffic during a rolling update?**
**Short:** New Pods' IPs join the Service's endpoints as they pass readiness and old Pods' IPs leave as they terminate, so with `maxUnavailable: 0` only ready Pods ever get traffic.
As new Pods pass readiness, the EndpointSlice controller adds their IPs to the Service's endpoints; as old Pods are terminated and fail readiness/are deleted, their IPs are removed. kube-proxy updates the dataplane accordingly. With readiness probes and `maxUnavailable: 0`, only ready Pods ever receive traffic, so the Service load-balances seamlessly across the transition.

**Q: Why might in-cluster DNS suddenly get slow under load?**
**Short:** High QPS, often amplified by `ndots:5` search-domain expansion and no client-side caching, saturates CoreDNS's CPU and shows up as app latency.
CoreDNS is a finite, shared Service; high QPS — often amplified by `ndots:5` search-domain expansion and per-request lookups (no client caching/keep-alive) — saturates its CPU and causes slow or timed-out resolution, which then looks like app latency. NodeLocal DNSCache, autoscaling CoreDNS, FQDNs, and connection reuse address it.

**Q: How do `trafficDistribution`, topology-aware routing, and `internalTrafficPolicy: Local` differ?**
**Short:** `trafficDistribution` prefers same-zone or same-node endpoints and falls back, topology-mode splits by zone CPU with safeguards, and `internalTrafficPolicy: Local` is a hard node-local rule that drops traffic.
`trafficDistribution: PreferSameZone` (GA in 1.35, with `PreferClose` as its deprecated alias) and `PreferSameNode` express a preference: route to the nearest topology that has an endpoint, then widen to the zone and the cluster. The `service.kubernetes.io/topology-mode: Auto` annotation is the older topology-aware routing; it sets zone hints in proportion to each zone's allocatable CPU and removes them when there are fewer endpoints than zones or a zone would be overloaded, and it wins if both are set. `internalTrafficPolicy: Local` and `externalTrafficPolicy: Local` are requirements, not preferences: only endpoints on the receiving node are used, and with none the packet is dropped, which is why they suit node-local agents (a log collector DaemonSet) rather than application Services. A traffic policy set to `Local` overrides `trafficDistribution` for that traffic type.

**Q: What is a headless Service and when do you need it?**
**Short:** A headless Service has no virtual IP and returns individual Pod IPs via DNS, letting StatefulSet members be addressed directly by stable per-Pod names.
A headless Service (`clusterIP: None`) has no virtual IP; DNS returns the individual Pod IPs instead. It's used by StatefulSets so each Pod has a stable, directly-addressable DNS name (`db-0.db.ns.svc`), which clustered systems need to reach specific members (e.g., a database primary) rather than load-balancing blindly across all replicas.

**Q: How does eBPF (Cilium) change the dataplane?**
**Short:** Cilium's eBPF programs implement Service load balancing, NetworkPolicy, and observability directly in the kernel, bypassing iptables and scaling far better.
Cilium uses eBPF programs attached to kernel hooks to implement Service load balancing, NetworkPolicy, and observability directly in the kernel datapath — bypassing iptables entirely (it can replace kube-proxy). This scales far better at high Service/endpoint counts (no linear iptables chains), enables identity-based policy and L7 visibility (Hubble), and reduces latency from rule traversal.

**Q: What is the Gateway API Inference Extension, and what problem does it solve that plain Gateway API doesn't?**
**Short:** It adds LLM-aware routing — load-per-request and prefix-cache affinity across model replicas — that host/path routing can't express.
The Gateway API Inference Extension is a GA Gateway API sub-project that adds an inference-specific routing resource — `InferencePool`, a pool of model-serving Pods (the alpha `InferenceObjective` was removed in v1.6.0 and migrated to `llm-d`) — layered on top of the base `Gateway`/`HTTPRoute` resources. Plain Gateway API routes on host/path/headers and treats every backend Pod as interchangeable, but LLM-serving Pods are not: request cost varies wildly by token count and queue depth, and a request whose prompt prefix is already cached in a replica's GPU memory is far cheaper to route there than to a cold one. An endpoint-picker extension consults live Pod metrics (queue length, KV-cache state) to choose the best replica per request instead of plain round-robin, which is what lets a Gateway API implementation front a fleet of vLLM/Triton Pods efficiently. Reach for it specifically for LLM/inference workloads behind Gateway API; ordinary HTTP services get nothing from it and should stay on standard `HTTPRoute` load balancing.

---

## 13. Best Practices

- Address **Services, not Pods**; verify EndpointSlices are non-empty when debugging.
- Use **Ingress/Gateway API** behind one LB instead of per-Service `LoadBalancer`.
- Plan **CIDR/IP capacity** for peak Pod count (especially AWS VPC CNI); consider prefix delegation.
- Deploy **NodeLocal DNSCache** and use FQDNs to dodge `ndots` amplification.
- Adopt **default-deny NetworkPolicy** in sensitive namespaces — but always allow DNS egress.
- Choose **nftables/eBPF** for large Service counts; pick a CNI that enforces policy if you need segmentation.
- Terminate **TLS at the edge** (Ingress) with automated certs (cert-manager — see [networking_for_devops](../networking_for_devops/networking_for_devops.md)).

---

## 14. Case Study

### Scenario: After enabling zero-trust NetworkPolicies, half the services start failing intermittently

A security initiative rolls out default-deny NetworkPolicies namespace by namespace, with an egress rule for each known dependency. The `payments` namespace immediately starts throwing connection errors — but only on *some* calls, and DNS lookups in that namespace begin failing with resolution errors.

Tracing the failure from stated intent to observed symptom:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    intent(["Intent: default-deny<br/>ingress + egress in payments"]) --> reality{"Reality: egress-deny<br/>also blocks DNS (UDP/TCP 53)"}
    reality --> fail{"All name resolution<br/>in payments fails"}
    fail --> ext(["External API calls fail"])
    fail --> internal(["In-cluster Service calls fail<br/>(resolved by name)"])
    ext --> symptom(("Looks 'intermittent':<br/>DNS cache masked it"))
    internal --> symptom

    class intent io
    class reality,fail,ext,internal lossN
    class symptom mathOp
```

*Denying egress without a DNS carve-out silently kills every name lookup in the namespace; the outage looked intermittent only because cached DNS answers kept some calls alive briefly: the calls themselves were still allowed.*

<!-- clip deny-all-breaks-name-lookup -->

```yaml
# BROKEN: egress is allowed to the db and to HTTPS, and DNS is forgotten.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: default-deny, namespace: payments}
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]      # all other egress denied -> DNS to CoreDNS blocked too
  ingress:
    - from: [{podSelector: {matchLabels: {app: api}}}]
  egress:
    - to: [{podSelector: {matchLabels: {app: db}}}]
      ports: [{protocol: TCP, port: 5432}]
    - to: [{ipBlock: {cidr: 0.0.0.0/0}}]
      ports: [{protocol: TCP, port: 443}]
  # no rule for port 53
```

```yaml
# FIX: explicitly allow DNS egress alongside the deny. Policies add up, so this one is enough.
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: {name: allow-dns-egress, namespace: payments}
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
    - to:
        - namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: kube-system}}
      ports: [{protocol: UDP, port: 53}, {protocol: TCP, port: 53}]
```

The team learned to **always pair default-deny egress with a DNS-allow policy**, and to validate policies in audit/log mode (Cilium/Calico support policy logging) before enforcing, so blocked flows surface as logs instead of outages.

**Outcome:** resolution and inter-service calls recovered immediately once DNS egress was allowed; the rollout continued namespace by namespace with a standard "default-deny + allow-DNS" base policy plus per-app explicit allows. The "intermittent" symptom was a red herring — DNS caching masked the systematic break.

**Discussion questions:**
1. Why did DNS caching make a systematic failure look intermittent?
2. How would you safely validate a NetworkPolicy before enforcing it cluster-wide? (Audit/log mode, staging soak.)
3. Why is forgetting DNS the single most common NetworkPolicy mistake, and how do you make the DNS-allow a non-optional baseline? (Bake it into every namespace's base policy via a chart/policy template.)

---

**Cross-references:** [networking_for_devops](../networking_for_devops/networking_for_devops.md) (DNS, CIDR, LB, TLS fundamentals), [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) (Services, Ingress, readiness→endpoints), [kubernetes_security](../kubernetes_security/kubernetes_security.md) (NetworkPolicy as zero-trust), [`../../backend/service_mesh_and_service_discovery`](../../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) (mesh internals), [`case_studies/cross_cutting/multi_cluster_networking.md`](../case_studies/cross_cutting/multi_cluster_networking.md), [certificate_and_pki_lifecycle](../certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md) (NetworkPolicy for ACME solvers and webhooks), [multi_cluster_and_fleet_management](../multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md).
