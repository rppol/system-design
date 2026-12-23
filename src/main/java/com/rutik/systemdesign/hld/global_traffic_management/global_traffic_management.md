# Global Traffic Management

How a request reaches the right region, and how you move it to another region when that one fails.

---

## 1. Concept Overview

Global traffic management (GTM) is the layer that picks a region for each request. It sits in front of the regional load
balancers. It answers three questions, in this order:

1. **Which regions are allowed?** Residency rules and data placement decide this. The answer can be a single region.
2. **Which allowed regions are healthy and have room?** Health checks and capacity limits decide this.
3. **Which of those is best for this user?** Latency, geography, weight or cost decide this.

Most designs start with question 3 and treat the first two as exceptions. That order causes the failures in section 10.

Three mechanisms can carry the decision:

- **DNS steering** gives different users different addresses for one name.
- **Anycast** announces one address from many places, and internet routing picks the place.
- **A global proxy** accepts the connection at a nearby edge and chooses the region for each connection or request.

**Boundary.** This module owns the steering tier: policies, failover time, evacuation and residency routing. It links out for the rest.

| Topic | Owner |
|---|---|
| Replication, promotion, RPO, write conflicts, residency law | [Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md) |
| Balancing inside one region, L4 and L7, probe design | [Load Balancing](../load_balancing/load_balancing.md) |
| Edge caching and how a CDN picks a point of presence | [CDN](../cdn/cdn.md) |
| Provider configuration, multi-CDN | [Cloud Networking and CDN](../../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md) |
| DR tiers, zonal shift, drills | [Disaster Recovery and Resilience](../../devops/disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) |
| Composition, dependency tiers, static stability in general | [Availability Engineering](../availability_engineering/availability_engineering.md) |
| Steering between cells in a region | [Cell-Based Architecture](../cell_based_architecture/cell_based_architecture.md) |

Provider limits and defaults in this page come from the vendor documents linked beside them, read in December 2026.

---

## 2. Intuition

**GTM is air traffic control for requests.** Every plane has a preferred airport. The controller also knows which airports are
closed, how many planes each can take per hour, and which ones a given plane may legally use. Sending all diverted planes to the
nearest open airport closes that airport too.

**Mental model.** Picture two loops that run at different speeds. A slow loop measures health, latency and capacity, and
publishes a routing table. A fast path reads that table for each query or connection. A failover is one pass through the slow
loop, plus the time clients take to notice.

**Why it matters.** The routing layer is in the path of every request to every region. A fault inside one region affects that
region. A fault in the routing layer affects all of them.

**Key insight.** The time to fail over is a sum of delays, and you choose most of them months before the incident. The probe
interval, the failure threshold, the TTL and the keep-alive limit are all configuration values.

---

## 3. Core Principles

1. **Filter first, then rank.** Remove regions that are forbidden, then unhealthy, then full. Rank what remains by latency.
2. **Health is a judgment about the user path.** A probe that returns 200 from a load balancer says nothing about checkout.
3. **Capacity is part of the decision.** A policy that ignores load converts one failed region into several.
4. **Fail over with the data plane.** Use a switch that already exists. Do not create records or resources during the incident.
5. **Expect a tail of clients that do not move.** Cached answers and open connections outlive your change.
6. **Fail open on missing health data.** When every region looks dead, the likeliest fault is the checker.
7. **Return slowly.** Failback is a planned traffic ramp into a region with cold caches.

---

## 4. Types / Architectures / Strategies

### 4.1 The three mechanisms

| | DNS steering | Anycast | Global proxy |
|---|---|---|---|
| Decision made by | Authoritative DNS server | Internet routing (BGP) | Edge proxy |
| Decision made per | Resolver, for one TTL | Packet, by network path | Connection or request |
| Sees | Resolver address, sometimes a client prefix | Nothing about the application | Full connection, often the HTTP request |
| Region control | Good | Poor | Good |
| Moves a client after | Detection plus TTL | Route withdrawal and convergence | Detection only, for new connections |
| Protocols | Any | Any, most used for UDP and short TCP | TCP, UDP or HTTP, by product |
| Main risk | Clients that keep old answers | One bad route change reaches every site | The proxy provider is a shared dependency |

[Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md) §6.4 gives measured convergence times for
an anycast withdrawal.

A global proxy normally uses anycast to reach its own edge. The two are separate decisions: anycast picks the **edge**, and the
proxy picks the **region**. AWS Global Accelerator works this way. It gives you two static anycast IPv4 addresses, ends the
client TCP connection at the edge, and
[opens a second connection to the chosen endpoint](https://docs.aws.amazon.com/global-accelerator/latest/dg/introduction-how-it-works.html).

### 4.2 Steering policies

| Policy | Picks | Use it for | What it does not do |
|---|---|---|---|
| Failover | Primary, else secondary | Active-passive | Share load |
| Weighted | A region by ratio | Canary, migration, planned drain | Keep one user in one place |
| Latency | Lowest measured network latency | Read-heavy global traffic | Measure your application |
| Geolocation | A region by country or continent | Language, licensing, a first cut at residency | Prove where the user is |
| Geoproximity | Nearest, with a bias you can turn | Moving a boundary between two regions | Follow real network paths |
| Capacity-aware | Nearest with room | Active-active under failure | Work without load data |

Two details in this table surprise people:

- **Latency policies use the provider's own data.** Route 53 uses
  [latency between users and AWS data centers](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-latency.html).
  It does not see your slow database. The same document says that a user sent to Oregon this week can go to Singapore next week.
- **Geoproximity bias multiplies distance.** Route 53 computes
  [`distance x (1 - bias/100)`](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geoproximity.html). A
  bias of 50 makes a server 150 km away compete as if it were 75 km away. Change it in small steps, because a large city near the
  boundary moves all at once.

### 4.3 Region roles

| Role | Steering | Failover means |
|---|---|---|
| Active-passive | Failover policy | Promote data, then move everyone |
| Active-active, any region | Latency or capacity-aware | Remove one region from the table |
| Active-active, home region per user | Lookup by user or tenant | Move one group of homes at a time |

The third role is common when writes need one owner. DNS cannot do it alone, because DNS does not know who the user is. A gateway
in each region reads the identity and forwards or redirects (section 6.5).

### 4.4 Who makes the failover decision

- **Automatic, per endpoint.** Safe for stateless reads. The cost of a wrong decision is a slower response.
- **Automatic, whole region.** Safe only when every other region has room and no data promotion is needed.
- **Human decision, automated execution.** The usual choice when a database must be promoted. A person confirms, and a script acts.

---

## 5. Architecture Diagrams

### 5.1 Where each decision happens

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    user([User]) -->|"1. name?"| res(Resolver<br/>caches for TTL)
    res -->|"2. on a miss"| auth{"DNS policy"}
    user -->|"3. connect"| edge(Edge<br/>anycast address)
    edge --> proxy{"Region<br/>policy"}
    proxy --> lb1(Region A<br/>load balancer)
    proxy --> lb2(Region B<br/>load balancer)
    lb1 --> gate{"Home region<br/>check"}
    gate -->|"home is A"| app[(App and data)]
    gate -.->|"home is B"| lb2
    probes(Health and<br/>load data) -.-> auth
    probes -.-> proxy

    class user io
    class res,edge req
    class auth,proxy,gate mathOp
    class lb1,lb2 frozen
    class app train
    class probes base
```

Each orange diamond can choose a region. A small system uses one of them. A regulated global system often uses all three, and
only the last one knows who the user is.

### 5.2 Share of clients still sent to the dead region

```mermaid
xychart-beta
    title "Clients still failing after a region dies at t=0, percent"
    x-axis "Seconds since the failure" ["0", "30", "60", "90", "120", "155", "200", "300", "395"]
    y-axis "Percent of clients" 0 --> 100
    line "300 s TTL, 30 s probes" [100, 100, 100, 100, 92, 80, 65, 32, 0]
    line "60 s TTL, 30 s probes" [100, 100, 100, 100, 58, 0, 0, 0, 0]
    line "60 s TTL, 10 s probes" [100, 100, 58, 8, 0, 0, 0, 0, 0]
```

From right to left, the lines are a 300-second TTL with 30-second probes, a 60-second TTL with 30-second probes, and a 60-second
TTL with 10-second probes. The flat part is detection, and the slope is the
TTL. The time axis is not to scale.

### 5.3 Evacuation and return

```mermaid
stateDiagram-v2
    [*] --> Serving
    Serving --> Checking: user-path errors rise
    Checking --> Serving: other regions fail too
    Checking --> Draining: one region only, and others have room
    Draining --> Evacuated: load near zero
    Evacuated --> Verifying: fault fixed
    Verifying --> Ramping: synthetic tests pass, data caught up
    Ramping --> Evacuated: errors rise
    Ramping --> Serving: 100 percent, held for one peak
```

The arrow from Checking back to Serving is the one to rehearse. If all regions show the fault, moving traffic changes nothing and
costs you capacity.

### 5.4 The cascade that "nearest healthy" causes

```
  capacity        us 100      eu 80       ap 60       demand  us 70   eu 55   ap 35

  nearest healthy region
    us fails        x         125 / 80    35 / 60     eu is over its limit
    eu fails        x           x        160 / 60     ap is over its limit
    ap fails        x           x           x         0% served

  capacity-aware
    us fails        x          80 / 80    60 / 60     20 shed, 88% served, stable
```

The numbers are illustrative and come from the code in section 6.3. Both policies start from the same single failure.

<!-- clip next-region-falls-too -->

---

## 6. How It Works - Detailed Mechanics

### 6.1 Failover time is a sum

For new connections:

```
  time to move = detect            + publish        + client expiry
               = interval x fails  + a few seconds  + 0 .. TTL
```

With evenly spread caches, the average client waits half the TTL and the last one waits all of it. Open connections add a second
clock, which can be the longest of all. The code compares common settings. The 5-second publish step is an assumption.

<!-- clip users-leave-one-by-one -->

```python
from dataclasses import dataclass


@dataclass
class Path:
    """Seconds spent in each step between a region failing and a client leaving it."""
    name: str
    interval: float              # health-check period
    failures: int                # consecutive failures before "unhealthy"
    publish: float               # new answer reaches the routing data plane
    ttl: float = 0               # 0 for a proxy: the address never changes
    keepalive: float = 0         # how long an open connection can stay pinned

    def detect(self):
        return self.interval * self.failures

    def worst(self):
        return self.detect() + self.publish + max(self.ttl, self.keepalive)

    def share_still_failing(self, t):
        """Share of clients still sent to the dead region t seconds after it fails.

        Assumes caches were filled at evenly spread times, so expiry is linear.
        """
        since_change = t - self.detect() - self.publish
        if since_change < 0:
            return 1.0
        return max(0.0, 1 - since_change / self.ttl) if self.ttl else 0.0

    def mean_outage(self):
        """Mean seconds a client is sent to the dead region (new connections only)."""
        return self.detect() + self.publish + self.ttl / 2


PATHS = [
    Path("DNS, 30s checks, TTL 300", 30, 3, 5, ttl=300),
    Path("DNS, 30s checks, TTL 60", 30, 3, 5, ttl=60),
    Path("DNS, 10s checks, TTL 60", 10, 3, 5, ttl=60),
    Path("DNS, 10s checks, TTL 5", 10, 3, 5, ttl=5),
    Path("Global proxy, 10s checks", 10, 3, 5),
]

if __name__ == "__main__":
    print(f"{'path':27s}{'detect':>7s}{'mean':>7s}{'worst':>7s}{'still failing at 120s':>23s}")
    for p in PATHS:
        print(f"{p.name:27s}{p.detect():6.0f}s{p.mean_outage():6.0f}s{p.worst():6.0f}s"
              f"{p.share_still_failing(120):22.0%}")
    pinned = Path("DNS + 1 h keep-alive", 10, 3, 5, ttl=60, keepalive=3600)
    assert pinned.worst() == 3635        # the open connection decides, not the TTL
```

The run prints:

```
path                        detect   mean  worst  still failing at 120s
DNS, 30s checks, TTL 300       90s   245s   395s                   92%
DNS, 30s checks, TTL 60        90s   125s   155s                   58%
DNS, 10s checks, TTL 60        30s    65s    95s                    0%
DNS, 10s checks, TTL 5         30s    38s    40s                    0%
Global proxy, 10s checks       30s    35s    35s                    0%
```

Three readings:

- At TTL 60, faster probes save 60 seconds for every client. A move to a proxy after that saves 30 more on average.
- A cut from TTL 60 to TTL 5 saves 28 seconds on average. It also multiplies the DNS queries and adds lookup latency to more requests.
- Check how your provider counts. Azure Traffic Manager defaults to 3 *tolerated* failures, so it marks an endpoint down
  [after the fourth](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring). With 30-second probes and
  a 10-second timeout, that is 100 to 130 seconds. The same "30 and 3" on Route 53 gives about 90.

This page covers steering only. For active-passive data, add the promotion time from
[Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md), section 6.7.

### 6.2 What a TTL can and cannot do

A TTL is a limit that a resolver should respect. Four things weaken it:

- **Some resolvers extend it.** A [2017 RIPE Atlas measurement](https://labs.ripe.net/Members/giovane_moura/dns-ttl-violations-in-the-wild-with-ripe-atlas-2)
  with a 333-second TTL found that about 4% of resolvers returned a higher value.
- **Some applications ignore it.** A process that resolves a name once at startup never moves.
- **Resolvers can serve expired answers.** [RFC 8767](https://www.rfc-editor.org/rfc/rfc8767) lets a resolver use stale data when the
  authoritative servers do not respond, and suggests a limit of 1 to 3 days. This helps when your DNS is down.
- **Open connections do not look at DNS.** An AWS Application Load Balancer keeps a client connection for up to
  [3,600 seconds by default](https://docs.aws.amazon.com/r53recovery/latest/dg/route53-arc-best-practices.regional.html). The same
  AWS guide suggests a lower value, for example 300 seconds, and a TTL of 60 or 120 seconds for failover records.

Alias records to an AWS load balancer use a TTL that you cannot set. It is
[60 seconds](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html#request-routing).

DNS steering also sees the wrong address. The authoritative server receives a query from the resolver. With EDNS Client Subnet
(ECS), a resolver adds a shortened client prefix.
[RFC 7871](https://www.rfc-editor.org/rfc/rfc7871) recommends 24 bits for IPv4 and 56 bits for IPv6. Google Public DNS
[sends ECS to servers it detects as supporting it](https://developers.google.com/speed/public-dns/docs/ecs). Cloudflare 1.1.1.1
[does not send it](https://developers.cloudflare.com/1.1.1.1/faq/). For users of a resolver without ECS, you steer the resolver's location.

### 6.3 BROKEN -> FIX: failover that ignores capacity

The broken policy is the default behavior of plain "nearest healthy" steering. The model has three regions. A region that receives
more than its capacity fails.

```python
CAPACITY = {"us": 100, "eu": 80, "ap": 60}
DEMAND = {"us": 70, "eu": 55, "ap": 35}
NEAREST = {                              # preference order per user population
    "us": ["us", "eu", "ap"],
    "eu": ["eu", "us", "ap"],
    "ap": ["ap", "us", "eu"],
}


# BROKEN: every population goes to its nearest healthy region, whatever the load.
def nearest_healthy(healthy):
    load = dict.fromkeys(healthy, 0)
    for users, demand in DEMAND.items():
        target = next(r for r in NEAREST[users] if r in healthy)
        load[target] += demand
    return load, 0


# FIX: fill each region only to its limit, spill the rest onward, shed what is left.
def capacity_aware(healthy):
    load, spill = dict.fromkeys(healthy, 0), []
    for users, demand in DEMAND.items():             # local users first
        placed = min(demand, CAPACITY[users]) if users in healthy else 0
        if placed:
            load[users] += placed
        spill.append((users, demand - placed))
    shed = 0
    for users, left in spill:                        # then displaced users, nearest first
        for region in NEAREST[users]:
            if region in healthy:
                take = min(left, CAPACITY[region] - load[region])
                load[region] += take
                left -= take
        shed += left
    return load, shed


def cascade(policy, first_failure):
    """Fail one region, then fail every region the policy pushes over its capacity."""
    healthy = [r for r in CAPACITY if r != first_failure]
    while healthy:
        load, shed = policy(healthy)
        print(f"  {policy.__name__}: load={load} shed={shed}")
        over = [r for r in healthy if load[r] > CAPACITY[r]]
        if not over:
            return sum(load.values()) / sum(DEMAND.values())
        healthy = [r for r in healthy if r not in over]
    return 0.0


if __name__ == "__main__":
    broken = cascade(nearest_healthy, "us")
    fixed = cascade(capacity_aware, "us")
    print(f"  served: broken {broken:.0%}, fixed {fixed:.0%}")
    assert broken == 0.0 and fixed == 140 / 160
```

The run prints:

```
  nearest_healthy: load={'eu': 125, 'ap': 35} shed=0
  nearest_healthy: load={'ap': 160} shed=0
  capacity_aware: load={'eu': 80, 'ap': 60} shed=20
  served: broken 0%, fixed 88%
```

The fix has two parts. The steering layer spills by capacity, and it sheds what no region can take. Shedding 20 units is the price of
under-provisioning. Without it, the system sheds all 160. To serve everyone after losing `us`, `eu` and `ap` together need 160 units
of capacity, and they have 140.

A global proxy can do this because it sees load. Google Cloud's `WATERFALL_BY_REGION` algorithm fills the closest region to its
configured target capacity and then
[overflows to the next closest](https://docs.cloud.google.com/load-balancing/docs/service-lb-policy). DNS policies do not see load. With
DNS, you get the same result from precomputed failover weights per region, plus a regional limit that rejects the excess early.
[Resilience Patterns](../resilience_patterns/resilience_patterns.md) covers load shedding.

### 6.4 Health checks for a region

A regional check decides about millions of users, so it needs more care than a check on one server.

**Probe the user path.** Expose one endpoint that does a cheap version of the main operation: read a known record, check that the
write path accepts a test key, and return the age of the data. Leave optional features out. A broken recommendation service must not evacuate a
region.

**Ask several observers.** Route 53 calls an endpoint healthy when
[more than 18% of its checkers](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html)
report success. The low bar stops a network fault near a few checkers from taking the endpoint out.

**Know the last resort.** Common products fail open:

| Product | When every target is unhealthy |
|---|---|
| Route 53 | [Treats all records as healthy](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html) |
| Azure Traffic Manager | [Responds as if all degraded endpoints were online](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring) |
| AWS Global Accelerator | [Tries the three closest groups, then a random endpoint in the closest one](https://docs.aws.amazon.com/global-accelerator/latest/dg/about-endpoints-endpoint-weights.unhealthy-endpoints.html) |

**Zero does not mean never.** A Route 53 record with weight 0 is
[considered when all nonzero records are unhealthy](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html).
Global Accelerator [ignores the traffic dial during failover](https://docs.aws.amazon.com/global-accelerator/latest/dg/about-endpoints-endpoint-weights.unhealthy-endpoints.html),
so a region dialed to 0 can receive traffic. If a region must not serve, remove it from the pool.

**Add damping.** Use a longer path back than out: for example, 3 failures to leave and 10 minutes of success to return. Limit how
much capacity automation can remove in one window.

### 6.5 Residency routing

Steering by location is a guess. An IP database maps an address to a country, and a VPN, a roaming phone or a distant resolver breaks
the map. Route 53 states that [some addresses map to no location](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy-geo.html),
and that without a default record those users get no answer. So location can choose the **first** region, and identity must choose the
**final** one.

```python
REGIONS = {"eu-west-1": "EU", "eu-central-1": "EU", "us-east-1": "US", "us-west-2": "US"}


class Unroutable(Exception):
    """No permitted region is healthy. Failing here is the correct outcome."""


def route(home, arrived_at, healthy):
    """Return (action, region) for a request whose data must stay in `home`."""
    allowed = [r for r, zone in REGIONS.items() if zone == home and r in healthy]
    if not allowed:
        raise Unroutable(f"503: no healthy region in {home}")
    if arrived_at in allowed:
        return "serve", arrived_at
    return "redirect", allowed[0]            # 307 makes the client repeat the same method


if __name__ == "__main__":
    up = set(REGIONS)
    assert route("EU", "eu-west-1", up) == ("serve", "eu-west-1")
    # An EU customer on a trip: DNS sent them to the nearest region, which is wrong for the data.
    assert route("EU", "us-east-1", up) == ("redirect", "eu-west-1")
    # Failover stays inside the jurisdiction.
    assert route("EU", "eu-west-1", up - {"eu-west-1"}) == ("redirect", "eu-central-1")
    try:
        route("EU", "us-east-1", {"us-east-1", "us-west-2"})
    except Unroutable as refused:
        print(refused)
```

It prints `503: no healthy region in EU`. Four design points follow:

1. **Redirect, or forward?** Forwarding through the wrong region sends the request body through it. A redirect does not store it
   there, but the client can already have sent the body. For sensitive writes, give the client its regional hostname at login, such as
   `eu.api.example.com`.
2. **Where does TLS end?** A global edge that ends TLS handles plaintext at the edge site, which can be outside the jurisdiction. Ask
   whether your rule covers processing or only storage.
3. **What does the gate know?** It needs a map from tenant to jurisdiction. Replicate only that map everywhere, with an opaque tenant
   ID and no personal data.
4. **What do logs contain?** Access logs in the wrong region can hold the data that you redirected.

The legal rules and storage patterns are in
[Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md).

### 6.6 Regional evacuation runbook

1. Confirm that one region is bad and that the others are good, on a user-path metric.
2. Confirm that the remaining regions have room at this hour. Freeze deploys everywhere.
3. If the region owns writes, fence it before you promote another. [Multi-Region](../multi_region_and_data_residency/multi_region_and_data_residency.md) covers this step.
4. Move a small share, for example 10%, and watch errors in the receiving region. Skip this step when the region is fully down.
5. Move the rest with the prepared switch.
6. Close or limit long-lived connections in the old region.
7. Watch the tail. Requests that still arrive after `TTL + keep-alive` name the clients that ignore DNS.

To return, treat the region as a new launch:

1. Check that data has caught up and that caches are warm enough.
2. Move 1%, 5%, 25%, 50% and then 100% of its traffic, and hold each step for several minutes.
3. Keep the other regions at evacuation size until the restored one has survived a daily peak.

### 6.7 The switch must not depend on the failed region

Steering products have a control plane that changes configuration and a data plane that answers queries. AWS documents
[where each control plane runs](https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/global-services.html): Route 53 in
us-east-1, Global Accelerator in us-west-2. Their data planes are distributed. A runbook that edits a Route 53 record depends on us-east-1.

Three switches avoid that dependency:

- **A health check that already exists** and that the failed region stops passing.
- **A health check that you control.** Amazon Application Recovery Controller (ARC) gives you an on/off control backed by
  [five Regional endpoints](https://docs.aws.amazon.com/r53recovery/latest/dg/introduction-regions-routing.html), and changes need a quorum of three.
- **A standby control plane.** [Route 53 accelerated recovery](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/accelerated-recovery.html)
  restores public record changes from us-west-2, with a target of about 60 minutes. You must turn it on before the event. Sixty minutes is a
  backstop, so do not plan the failover around it.

[Availability Engineering](../availability_engineering/availability_engineering.md) covers the general rule, static stability.

---

## 7. Real-World Examples

**Netflix: failover time was a capacity problem.** Netflix published the breakdown of its older
[50-minute regional failover](https://netflixtechblog.com/project-nimble-region-evacuation-reimagined-d0d0568254d4). About 5 minutes went to the
decision, 3 to 5 to provisioning, 25 to service startup, 10 or more to proxying traffic across, and 5 to the DNS cutover. The team kept
"dark" instances ready in shadow groups and attached them during a failover. That brought the total under 10 minutes, with no increase
in cost. A faster DNS change could have saved at most 5 of the 50 minutes.

**Meta: health logic that removed everything.** On October 4, 2021, a maintenance command disconnected Facebook's backbone. The DNS
sites are designed to [withdraw their BGP routes when they cannot reach a data center](https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/).
All of them lost contact at the same time, so all of them withdrew. The DNS servers were running, and nobody could reach them. The rule
was right for one bad site and wrong for all sites at once.

**Google Cloud: one route change, all regions.** On April 11, 2016, Compute Engine lost external connectivity
[in all regions for 18 minutes](https://status.cloud.google.com/incident/compute/16007). A configuration bug removed the instance IP blocks from
the route announcements. The rollout was progressive, and a canary step detected the fault. A second bug stopped that result from
reaching the push system. Google announces the same blocks from many sites, so the service worked until the last site withdrew.

**Microsoft: anycast sends some users to the wrong place.** A
[2015 study of the Bing CDN](https://conferences.sigcomm.org/imc/2015/papers/p531.pdf) found that anycast sent about 20% of clients to a
suboptimal front end. For 20% of requests, anycast was at least 25 ms slower than the best nearby unicast choice.

**AWS: health checks that caused an outage.** During the October 2025 us-east-1 event, Network Load Balancer checks
[ran against new instances whose network state was not ready](https://aws.amazon.com/message/101925/). Results flapped, and automatic failover
removed healthy capacity. Engineers turned off automatic health-check failover at 9:36 AM PDT to recover, and turned it on again at 2:09 PM.

---

## 8. Tradeoffs

| Choice | You gain | You pay |
|---|---|---|
| TTL 60 instead of 300 | About 2 minutes less mean failover | Up to 5 times the DNS queries, more lookups in the request path |
| 10-second probes instead of 30 | One minute less detection | Probe cost, more false alarms |
| Global proxy instead of DNS | No TTL tail, load-aware choice | Per-GB cost, one more shared dependency |
| Own anycast instead of a provider's | Full control | Address space, BGP skills, many sites |
| Automatic region failover | Seconds to act | Automation can evacuate a healthy region |
| Human-approved failover | A check on false alarms | Minutes, and more at night |
| Latency policy | Lower round-trip time | Users move between regions without notice |
| Home region per user | Simple writes, residency | Extra hop for travelers, a lookup in the path |
| Strict residency | A rule you can prove | No failover outside the jurisdiction |

**Where the DNS query cost comes from.** One resolver that serves a busy name asks once per TTL. Queries scale with
`resolvers / TTL`, and user traffic hardly matters. At TTL 5, each resolver asks up to 12 times as often as at TTL 60.

---

## 9. When to Use / When NOT to Use

**Use DNS steering when** the protocol is not HTTP, the failover target is minutes, or you need a simple active-passive pair. It is
also the only option that adds no hop.

**Use a global proxy when** the failover target is under a minute, clients keep addresses for a long time, firewalls need fixed
addresses, or regions must share load by capacity.

**Use your own anycast when** you run DNS, a CDN or DDoS protection as a product. For an application, buy it as part of a proxy.

**Use a home-region gate when** writes have one owner or the law limits where data goes.

**Do not build global steering when:**

- One region with several zones meets the target. [Availability Engineering](../availability_engineering/availability_engineering.md) has the arithmetic.
- The second region cannot serve on its own. Steering to a region that calls the first one for its database adds latency and no safety.
- All your users are near one region, and the only reason is a slow page. Try a [CDN](../cdn/cdn.md) first.

---

## 10. Common Pitfalls

**1. The standby shares a dependency with the primary.** Both regions read one secret store or one identity service in the first
region. DNS moves, and the second region fails at login. Fix: block all traffic between regions in a test, and watch what breaks.

**2. A low TTL and an immortal connection.** The team lowers the TTL to 60 and measures good results with `curl`. In the real event,
mobile apps and service clients stay on open HTTP/2 connections. Fix: limit connection age, and send `GOAWAY` or `Connection: close` during a
drain.

**3. The health check that tests too much.** The probe calls a third-party API. The vendor has an incident, all regions report unhealthy, and the
router falls back to its last-resort mode. Real failover is off for as long as the vendor is down. Fix: probe only what a region change can
repair.

**4. Failing over a fault that travels.** A bad request, a poison configuration or an attack follows the users. The second region fails
minutes later. Netflix avoids failover [when the problem would follow the traffic](https://opensource.com/article/18/4/how-netflix-does-failovers-7-minutes-flat).
Fix: ask whether the cause is local before you move.

**5. Geolocation used as proof of residency.** A traveler or a VPN user reaches the wrong region, and the application writes the record
there. Fix: check identity in every region and refuse the write.

**6. Failback at full speed.** Traffic returns in one step to a region with empty caches. The database takes every miss, and the
region fails again. Fix: ramp the return.

**7. The runbook that edits DNS during the outage.** The provider's control plane or your own login system is part of the incident.
Fix: prepare both records and flip a health state.

**8. The drained region that still serves.** A region is at weight 0 for maintenance. The other region fails its checks, and the
router sends users to the half-upgraded stack. Fix: remove a region under maintenance from the pool.

---

## 11. Technologies & Tools

| Tool | Mechanism | Notes |
|---|---|---|
| Amazon Route 53 | DNS | Routing policies plus health checks. The [policy table](../../devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md) is in the DevOps page |
| AWS Global Accelerator | Anycast and TCP or UDP proxy | Traffic dials per region apply [only to new connections](https://docs.aws.amazon.com/global-accelerator/latest/dg/about-endpoint-groups-traffic-dial.html) |
| Amazon Application Recovery Controller | Failover switch | Routing controls and safety rules on a five-Region data plane |
| Azure Traffic Manager | DNS | Priority, weighted, performance, geographic, multivalue and subnet methods |
| Azure Front Door | HTTP proxy | Edge routing with CDN and WAF features |
| Google Cloud global external Application Load Balancer | Anycast and HTTP proxy | Fills regions by configured capacity |
| Cloudflare Load Balancing | HTTP proxy or DNS | Pools, monitors and steering policies |
| RIPE Atlas, synthetic monitoring vendors | Measurement | Show what real networks resolve and reach |

---

## 12. Interview Questions with Answers

**Q: A region fails and your DNS record has a 60-second TTL. How long until users recover?**
**Short:** Detection plus publish plus up to one TTL: about 95 seconds worst case with 10-second probes, and longer for clients that hold open connections.
Add the delays. Three failed probes at 10 seconds take 30 seconds, and publishing takes a few more. The last cached answer expires 60
seconds later, and the average one expires after 30. That gives about 65 seconds on average and 95 at worst. With 30-second probes, add
a minute to both. Clients with a long keep-alive or a cached address inside the process are outside this sum, so limit connection age
and measure the tail in a drill. If a database must be promoted, add that time too.

**Q: Why does failing over to the nearest healthy region sometimes take down every region?**
**Short:** The nearest region receives its own load plus all of the failed region's load, exceeds its capacity and fails, and then the next region gets everything.
Plain health-based steering does not know capacity. In the section 6.3 model, `us` fails and `eu` receives 125 units with room for 80.
`eu` fails, and `ap` then receives 160 with room for 60. The fix is to fill each region to a limit, spill the rest to the next region and
reject what does not fit. You also need enough spare capacity across the survivors. Compute that number for the peak hour of each region,
because peaks occur at different times.

**Q: When do you choose a global proxy over DNS-based steering?**
**Short:** Choose a proxy when failover must take well under a minute, clients cache addresses, or regions must share load by capacity; choose DNS when minutes are fine.
A proxy keeps one address and picks the region for each new connection, so no TTL applies. It also sees load, which allows spillover.
You pay per GB, you add a hop, and the provider becomes a dependency for every region. DNS is cheap, works for any protocol, and adds no
hop. Many teams put DNS in front of a proxy so that they can leave the proxy provider in an emergency.

**Q: Does anycast send each user to the nearest region?**
**Short:** No. Anycast follows BGP routing policy, which ignores distance and latency, so some users reach a distant site.
BGP prefers paths by business policy and path length. A 2015 study of Microsoft's Bing CDN found that about 20% of clients went to a
suboptimal front end. Anycast also gives you little control: you cannot send 10% of a country elsewhere. That is why large systems use
anycast to reach an edge and then let a proxy pick the region with real latency and load data.

**Q: All your regions fail their health checks at the same moment. What should the router do?**
**Short:** Keep sending traffic as if all regions were healthy, because a simultaneous failure usually means the checks are wrong or no better target exists.
This is fail-open behavior, and Route 53, Azure Traffic Manager and Global Accelerator all have a form of it. Removing every region
turns a possible outage into a certain one. The 2021 Meta outage shows the opposite: every DNS site withdrew its routes at once when
the backbone went down. Alert loudly in this mode, because real failover is off while it lasts.

**Q: How do you route EU users so that their data never leaves the EU?**
**Short:** Use location only for the first guess, then check the tenant's home jurisdiction in every region, redirect mismatches and allow failover only between EU regions.
IP location fails for travelers, VPNs and some resolvers, so it cannot be the control. A gate in each region reads the tenant from the
token, looks up the jurisdiction and serves, redirects or refuses. For writes, prefer a regional hostname so that the body goes to the
right place first. Keep two regions inside the jurisdiction, because failing to a US region breaks the rule. Check TLS termination,
logs and support tools as well.

**Q: What do you check before you evacuate a region?**
**Short:** That only one region is affected, that the others have room at this hour, that the fault will not follow the traffic, and that write ownership can move safely.
If all regions show the error, the cause is shared and moving users wastes capacity. If the cause is a bad request or an attack, it
moves with the users. Capacity depends on the time of day, so read it from a forecast instead of a fixed number. For active-passive data,
fence the old writer first. Turn these checks into a script, because the person who runs it will be tired.

**Q: Why is a longer failover TTL sometimes still correct?**
**Short:** A longer TTL reduces lookup latency and query volume, and it keeps users connected through a DNS outage, so it suits names that do not move in a failover.
Each cache miss adds a DNS round trip to a request. A short TTL also raises your dependence on the authoritative servers: with TTL 5, resolvers
that do not serve stale data have no answer seconds after those servers fail. Use 60 seconds or so for the few names that take part in failover. Use hours
for name server records, mail records and the address of an anycast proxy.

**Q: Your failover drill moved 97% of traffic in two minutes and 3% never moved. Who are they?**
**Short:** Usually long-lived connections, processes that resolved the name once at startup, and resolvers that keep answers beyond the TTL.
Group the remaining requests by client type, user agent and network. Service clients with connection pools are common, and so are IoT
devices with a fixed address. Fix your own clients with a maximum connection age and a DNS cache limit. For clients outside your control, run
a small proxy in the old region that forwards to the new one, if that region still has a network.

**Q: What is the difference between latency-based and geolocation routing?**
**Short:** Latency-based routing picks the region with the lowest measured network latency, while geolocation picks the region that you assigned to the user's country.
Latency routing optimizes speed, and its answer can change from week to week as networks change. Geolocation is predictable, so it
suits language, licensing and a first step toward residency. Neither one sees your application's health or load. Both depend on the
resolver's address unless it sends the client subnet. If users must not switch regions in a session, neither is enough, and you need a home-region lookup.

**Q: How should a region's health endpoint differ from a server's?**
**Short:** It should run a cheap version of the main user operation and exclude anything that moving to another region cannot fix.
A server check asks whether one process can serve. A region check asks whether users are better off elsewhere. Include the
database, the write path and replication age. Exclude third-party APIs and optional features, since a vendor fault would mark all
regions bad. Combine the probe with real error rates, because a probe is one request and users send many kinds.

**Q: Why can your DNS failover runbook fail during a us-east-1 outage even if your application is not there?**
**Short:** The Route 53 control plane runs in us-east-1, so record edits can fail there while the data plane keeps answering queries with the old records.
The data plane is distributed and continues. The runbook needs the control plane. Use a health check or an ARC routing control that already
exists, because both change answers through the data plane. Accelerated recovery adds a standby control plane in us-west-2 with a target
of about 60 minutes, and it works only if you enabled it earlier. Check the same question for your login system and your deployment tool.

**Q: How do you bring a region back after an evacuation?**
**Short:** Treat it as a new launch: confirm data has caught up, warm the caches, then ramp from about 1% to 100% with a hold and a rollback at each step.
The region returns with cold caches, empty pools and possibly old configuration, because deploys continued elsewhere. Redeploy the
current version first. During the ramp, watch the database load per request, since misses raise it. Keep the extra capacity in the other
regions until the restored region has passed a daily peak. No users are waiting, so there is no reason to hurry.

**Q: A user in active-active setup writes in one region and reads in another. How does steering cause this, and what fixes it?**
**Short:** Steering can change region between two requests, so the read reaches a replica that lags; pin the user to a home region or carry a version token.
A resolver change, a new network or a latency shift is enough to move a user. Pinning by identity removes the problem for that user's own
data, at the cost of a longer path when they travel. The other fix is a token with the last written version, which makes the replica wait or
forward the read. A cookie at a global proxy also works, until the pinned region fails.

**Q: How much spare capacity does an active-active system with N regions need?**
**Short:** To survive one region loss at peak, the remaining N-1 regions must carry all traffic, so size each at 1/(N-1) of total peak: 100% extra for two, 50% for three.
Three regions need each region to run at two thirds of its limit. Four need 33% extra. The formula assumes equal regions and even spill. Real
users spill by distance, so one neighbor can receive most of the load. Compute each failure separately, and use the hour when that
region's load is highest. Different time zones lower the total, because peaks do not align.

**Q: What is EDNS Client Subnet, and when does DNS steering fail without it?**
**Short:** It is a DNS extension that sends a shortened client prefix to the authoritative server; without it, steering uses the resolver's location, which can be far away.
Most ISP resolvers sit near their users, so the error is small. Public and corporate resolvers are the problem: a company can send all
offices through one resolver on another continent. Google Public DNS sends the subnet to servers it detects as supporting it, and
Cloudflare 1.1.1.1 does not, for privacy. A global proxy avoids the question, because it sees the client's own address.

**Q: Should region failover be fully automatic?**
**Short:** Automate it for stateless traffic with spare capacity; keep a human approval when a database must be promoted, because a wrong failover can lose data.
The automatic case risks only latency, so false alarms are cheap. Promotion can drop unreplicated writes and create two writers. For that
case, automate every step except the decision, and page someone with the evidence ready. Set a limit on automation too: it may remove one
region, and never a second one. In October 2025, AWS engineers had to turn off automatic load balancer failover because it removed healthy capacity.

**Q: How do you test global failover without hurting users?**
**Short:** Drain a healthy region during a quiet hour, starting with a small share, and measure time to move, tail clients and load in the other regions.
A healthy region makes the drill safe, since you can stop and return at any step. Record the time of each phase and compare it with the
calculated sum. Then repeat near peak, because capacity faults appear only there. Add a second test that blocks all traffic to the drained
region, which finds hidden calls between regions. Run it on a schedule, for example each quarter.

---

## 13. Best Practices

1. Write the failover sum for each public name: probe interval, threshold, publish, TTL, keep-alive, promotion. Compare it with the RTO.
2. Set 60 seconds as the TTL for failover names, and leave other names long.
3. Limit connection age at the load balancer to a value near the failover target.
4. Keep a table of "region X fails" results with the load on each survivor at peak. Update it with each capacity plan.
5. Give every region a hard admission limit, so that overflow is rejected early.
6. Put the jurisdiction in the tenant record, and check it in every region.
7. Prepare the failover switch in advance, and store its credentials outside the region it moves.
8. Alert when the router is in its last-resort mode.
9. Deploy to one region at a time. A region that still runs the old version can take the traffic if the deploy fails.
10. Drill evacuation each quarter, and drill the return in the same session.

---

## 14. Case Study

### A regional failover that missed a 5-minute target

This scenario is illustrative. The numbers are chosen for the arithmetic.

**The system.** A booking API runs active-active in `us-east`, `eu-west` and `ap-south`. DNS uses a latency policy, a 300-second TTL and
30-second probes with a threshold of 3. The target is recovery in 5 minutes. At the European peak, load and capacity in thousands of requests
per second are:

| Region | Load | Capacity |
|---|---|---|
| us-east | 24 | 45 |
| eu-west | 40 | 50 |
| ap-south | 12 | 20 |

**The drill.** The team makes `eu-west` fail its probes at its peak hour. Three things go wrong:

1. After 5 minutes, 32% of clients still use `eu-west`. The last cached answer expires at 395 seconds.
2. `us-east` receives most of the European load and reaches 58 against a capacity of 45. It returns errors to its own users.
3. Partner integrations never move. They hold connections for hours.

**The analysis.** The remaining regions have `45 + 20 = 65` units of capacity for a total load of 76. No routing policy can place the
last 11 units. The TTL is a separate problem, and a fix for it alone brings the overload sooner.

**The changes, in order:**

1. Raise capacity: `us-east` to 60 and `ap-south` to 25. The two now hold 85 for a load of 76, which is 89% use during an evacuation.
2. Replace DNS steering with a global proxy that fills each region to 90% and spills. `us-east` takes 30 extra units and runs at 54.
   `ap-south` takes 10 and runs at 22.
3. Add an admission limit in each region at 95% of tested capacity.
4. Use 10-second probes on a synthetic booking read.
5. Close partner connections after 5 minutes, and announce the change to partners a month earlier.

**The second drill.**

| Measure | First | Second |
|---|---|---|
| Detection | 90 s | 30 s |
| New connections moved | 395 s | 35 s |
| Last pinned connection moved | Hours | 335 s |
| Peak use in us-east | 129%, 58 of 45 | 90%, 54 of 60 |
| Errors for users outside Europe | Yes | No |

The last pinned connection misses the 300-second target by 35 seconds, so the team lowers the connection age to 4 minutes. The two regions
can take 76.5 units at the 90% fill level, and the load is 76. That leaves no room for growth, so the capacity plan gets a new line:
review these numbers each quarter.

**Discussion points.** Would a 60-second TTL have met the target without the proxy? For new connections, yes: 155 seconds at worst.
It would not have solved the overload. What if `eu-west` held data that had to stay in Europe? Then neither drill is allowed, and the design
needs a second European region.
