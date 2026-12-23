# Availability Engineering

How to calculate the availability a design can reach, find what limits it, and decide which improvement to pay for.

---

## 1. Concept Overview

Availability engineering is design work that starts from a number. You take a target such as 99.95%, break it into a budget, and check
that the architecture can stay inside the budget. When it cannot, the arithmetic shows which part to change.

Four ideas do most of the work:

1. **Composition.** Parts in series multiply their availability. Redundant parts multiply their unavailability.
2. **Correlation.** The second rule holds only for the failures that parts do not share. Shared causes set the limit.
3. **Static stability.** A system that must change something to survive a failure depends on whatever makes the change.
4. **Marginal cost.** Each nine removes a different kind of failure, so each one needs a different purchase.

Availability over a long period is `MTTF / (MTTF + MTTR)`: the mean time to failure, over that time plus the mean time to
repair. In design work a different form is easier to use:

```
  downtime per year = sum over failure types of
                      (events per year  x  share of users hit  x  minutes to recover)
```

The three factors are the three levers. You can make failures rarer, smaller or shorter.

**Boundary.** This module owns the arithmetic of a design and the decisions that follow from it. It links out for the rest.

| Topic | Owner |
|---|---|
| Choosing SLIs and SLOs, the table of nines, burn-rate alerts, budget policy | [SRE Principles and SLOs](../../devops/sre_principles_and_slos/sre_principles_and_slos.md) |
| Percentile math and latency budgets | [Latency Budgets and SLO Math](../../backend/latency_budgets_and_slo_math/latency_budgets_and_slo_math.md) |
| Circuit breakers, retries, bulkheads, load shedding | [Resilience Patterns](../resilience_patterns/resilience_patterns.md) |
| Splitting a service into isolated copies | [Cell-Based Architecture](../cell_based_architecture/cell_based_architecture.md) |
| Detecting that a node is dead | [Failure Detection and Membership](../failure_detection_and_membership/failure_detection_and_membership.md) |
| Region topologies, RPO, quorum placement | [Multi-Region and Data Residency](../multi_region_and_data_residency/multi_region_and_data_residency.md) |
| Moving users between regions | [Global Traffic Management](../global_traffic_management/global_traffic_management.md) |
| Recovery drills and DR tiers | [Disaster Recovery and Resilience](../../devops/disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) |
| Injecting faults to check the model | [Chaos Engineering](../../backend/chaos_engineering/chaos_engineering.md) |

---

## 2. Intuition

**A twin-engine plane with one fuel tank.** The second engine protects you from an engine fault. It does nothing for an empty tank. A
third engine adds cost and still shares the tank. To improve further, you must find the tank and split it.

**Mental model.** Draw the request path. Mark each box that must work for the request to succeed. Those boxes are in series. For each
box with spares, list what the spares have in common: power, a zone, a config file, a deploy pipeline, a certificate. Each shared item is one more box in series.

**Why it matters.** Teams often buy redundancy that the arithmetic says is useless. A third replica removes minutes per year on
paper, while one bad deploy to all three costs an hour.

**Key insight.** Redundancy moves the limit from "how often does one part fail" to "how often do all copies fail for the same reason".
After the first spare, almost all of the remaining downtime is shared.

---

## 3. Core Principles

1. **Count hard dependencies first.** A service cannot be more available than the set of things it cannot work without.
2. **Independence is a claim to prove.** Two copies are independent for a given cause only if that cause cannot reach both.
3. **Survive on what is already running.** Capacity, configuration and credentials for the failure case must exist before the failure.
4. **The budget is an input.** Divide it before you choose technology, and leave a part for your own mistakes.
5. **Reduce scope when you cannot reduce frequency.** A failure that hits 5% of users costs one twentieth of the budget.
6. **Buy the cheapest minutes first.** Compare options by downtime removed per dollar.
7. **Stop at the target.** Availability above the target costs money, and it teaches callers to depend on more than you promise.

---

## 4. Types / Architectures / Strategies

### 4.1 Composition rules

| Structure | Formula | At 99% per part |
|---|---|---|
| Series, n parts, all needed | `a^n` | 3 parts: 97.03% |
| Parallel, n parts, any one is enough | `1 - (1 - a)^n` | 2 parts: 99.99% |
| k of n needed | Sum of binomial terms | 2 of 3: 99.97% |
| Series of parallel groups | Multiply the groups | Three groups of 2: 99.97% |

The k-of-n row covers quorum systems and capacity. A database that needs 2 of 3 members is less available than a stateless pair where
one is enough. "Needs" includes load: if 4 servers must run to carry the peak and you own 5, you have a 4-of-5 system.

### 4.2 Redundancy models

| Model | Spare capacity | Recovery action | Weak point |
|---|---|---|---|
| Cold standby | None running | Provision, restore, start | Depends on the control plane, takes hours |
| Warm standby | Some | Scale up, promote | Scaling during the event |
| Hot standby (1+1) | 100% | Promote | The switch, and an unused path that can be broken |
| N+1 | One unit | None for stateless parts | Two failures, or one failure during maintenance |
| N+2 | Two units | None | Cost at small N |
| 2N | 100% in a second domain | Move traffic | Shared software and configuration |

N+1 covers one failure or one planned removal. N+2 covers a failure during a planned removal, which is the usual case for a fleet that
deploys every day.

### 4.3 Correlated failure sources

| Shared cause | Copies it takes down | What separates them |
|---|---|---|
| Host, rack, power feed | All on that hardware | Spread rules across hosts and racks |
| Zone | All in the zone | Three zones |
| Region | All in the region | A second region |
| Code deploy | All that run the version | Staged rollout, one domain at a time |
| Configuration or feature data | All that read it | The same staged rollout for data |
| A bad request that crashes the server | Every copy it is retried on | Cells, shuffle sharding, retry limits |
| Expired certificate or quota | All that share it | Different expiry dates, early alerts |
| Load peak | The whole tier | Admission limits, headroom |
| Shared dependency | All callers | Fallback, or separate instances |

Hardware rows are the ones that most designs cover. Google's SRE book says that roughly
[70% of outages are due to changes in a live system](https://sre.google/sre-book/introduction/), and those are the middle rows.

### 4.4 Dependency tiers

| Tier | If it fails | Requirement | Example |
|---|---|---|---|
| Hard, on every request | The request fails | One more nine than your target | Primary database |
| Hard, cached | Works until the cache expires | Cache lifetime longer than its worst outage | Signing keys, config |
| Soft | The response is reduced | A tested fallback and a short timeout | Recommendations |
| Asynchronous | Work waits in a queue | A queue that can hold the longest outage | Email, analytics |
| Startup only | Running copies continue, new ones do not start | A local copy of what startup needs | Secrets, image registry |

The last tier is easy to miss. A startup dependency stays invisible until the moment you need to replace servers.

### 4.5 Where static stability applies

| Resource | Reacts during the failure | Statically stable |
|---|---|---|
| Compute | Auto scaling replaces a lost zone | The other zones already carry its share |
| Configuration | Fetch on request or at startup | Last good copy on local disk |
| Credentials | Issue a token when needed | Refresh well before expiry, long overlap |
| Routing | Edit a record | A health check that already exists |
| Schema or topology | Create a replica | The replica exists and has been tested |

---

## 5. Architecture Diagrams

### 5.1 Series and parallel in one request path

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    user([Request]) --> lb(Load balancer<br/>99.99%)
    lb --> a1(App copy 1<br/>99.5%)
    lb --> a2(App copy 2<br/>99.5%)
    a1 --> db[(Database<br/>99.95%)]
    a2 --> db
    db --> ok([Response])
    cfg(Shared config<br/>99.95%) -.-> a1
    cfg -.-> a2
    recs(Recommendations<br/>99%) -.->|"optional"| ok

    class user,ok io
    class lb frozen
    class a1,a2 train
    class db base
    class cfg lossN
    class recs base
```

The two app copies reach 99.9975% together. The load balancer, the database and the shared configuration are in series, so the path
reaches `0.9999 x 0.999975 x 0.9995 x 0.9995 = 99.89%`. The recommendations box does not count, because the response works without it. The
percentages are illustrative.

### 5.2 Replicas stop helping when a cause is shared

```mermaid
xychart-beta
    title "Minutes of downtime per year, 99% replicas, 5% of downtime shared"
    x-axis "Replicas" ["1", "2", "3", "4", "5"]
    y-axis "Minutes per year" 0 --> 5500
    bar [5253, 310, 263, 263, 263]
```

The independent model promises half a minute per year at three replicas. With a 5% shared cause, the floor is 263 minutes, and no number of
replicas goes below it.

### 5.3 Capacity that survives the loss of a zone

```
                     zone A        zone B        zone C       total bought
  demand = 90

  no headroom        30 / 30       30 / 30       30 / 30          90
  zone A lost           x          45 / 30       45 / 30       overload

  three zones        30 / 45       30 / 45       30 / 45         135   (1.5x)
  zone A lost           x          45 / 45       45 / 45       carries all of it

  two zones          45 / 90       45 / 90          -            180   (2.0x)
  zone A lost           x          90 / 90          -          carries all of it
```

Each cell is load over capacity. Three zones give the same protection as two for 25% less capacity.

<!-- clip zone-loss-spare-capacity -->

### 5.4 Reactive recovery against static stability

```mermaid
sequenceDiagram
    participant Z as Zone A
    participant S as Surviving zones
    participant C as Cloud control plane

    Note over Z,C: Reactive design
    Z->>S: zone fails, load rises 50%
    S->>C: launch replacements
    C-->>S: throttled, everyone is asking
    Note over S: overloaded until capacity arrives

    Note over Z,C: Statically stable design
    Z->>S: zone fails, load rises 50%
    Note over S: load fits, no call to anyone
    S->>C: replace lost capacity later
```

The second design still uses the control plane. It uses it to restore the spare, and users do not wait for that.

### 5.5 What each step removes

```mermaid
xychart-beta
    title "Downtime per year by design, illustrative model from 6.6"
    x-axis ["One zone", "Three zones", "Zones + canary", "Two regions", "Regions + staged"]
    y-axis "Minutes per year" 0 --> 750
    bar [725, 275, 52.5, 230, 7.5]
```

The fourth bar is taller than the third. A second region without a staged rollout costs twice as much as three zones with a canary, and it
is down for longer.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Composition calculator

```python
from math import comb, prod

YEAR_MIN = 365 * 24 * 60


def k_of_n(a, k, n):
    """At least k of n identical, independent parts must work."""
    return sum(comb(n, i) * a**i * (1 - a)**(n - i) for i in range(k, n + 1))


def show(name, a):
    print(f"{name:42s}{a:11.5%}{(1 - a) * YEAR_MIN:10.1f} min/year")


if __name__ == "__main__":
    show("one 99.9% service", 0.999)
    show("10 of them in series", prod([0.999] * 10))
    show("1 of 2 at 99%", k_of_n(0.99, 1, 2))
    show("2 of 3 at 99%", k_of_n(0.99, 2, 3))
    show("3 of 5 at 99%", k_of_n(0.99, 3, 5))
    show("4 of 5 at 99%", k_of_n(0.99, 4, 5))
    assert k_of_n(0.99, 2, 3) < k_of_n(0.99, 1, 2)      # a majority needs more parts alive
```

The run prints:

```
one 99.9% service                           99.90000%     525.6 min/year
10 of them in series                        99.00449%    5232.4 min/year
1 of 2 at 99%                               99.99000%      52.6 min/year
2 of 3 at 99%                               99.97020%     156.6 min/year
3 of 5 at 99%                               99.99901%       5.2 min/year
4 of 5 at 99%                               99.90199%     515.2 min/year
```

The last two rows are the same five servers. If three carry the peak, the group is down 5 minutes per year. If load grows until four are
needed, it is down 515. **Traffic growth lowers availability with no change to the system.**

For quick work, use the approximation: in series, unavailabilities add. Ten services at 0.1% give about 1%.

### 6.2 BROKEN -> FIX: replicas counted as independent

The independent formula is the most common error in availability estimates. The fix is the *beta-factor* model from reliability
engineering. A share beta of each copy's downtime comes from a cause that takes all copies down together.

```python
import random


# BROKEN: treats every replica as independent.
def availability_independent(unavail, replicas):
    return 1 - unavail**replicas


# FIX: a share `beta` of each replica's downtime comes from a cause that all replicas have in common.
def availability_common_cause(unavail, replicas, beta):
    shared = beta * unavail
    private = (1 - beta) * unavail
    return (1 - shared) * (1 - private**replicas)


def simulate(unavail, replicas, beta, trials=2_000_000, seed=7):
    rng = random.Random(seed)
    down = 0
    for _ in range(trials):
        if rng.random() < beta * unavail:
            down += 1                                   # shared cause: all replicas at once
        elif all(rng.random() < (1 - beta) * unavail for _ in range(replicas)):
            down += 1
    return 1 - down / trials


if __name__ == "__main__":
    print("replicas  independent    5% shared")
    for n in (1, 2, 3, 5):
        print(f"{n:8d}  {availability_independent(0.01, n):11.6%}  "
              f"{availability_common_cause(0.01, n, 0.05):11.6%}")
    measured = simulate(0.01, 3, 0.05)
    print(f"simulated, 3 replicas, 5% shared: {measured:.4%}")
    assert abs(measured - availability_common_cause(0.01, 3, 0.05)) < 1e-4
```

The run prints:

```
replicas  independent    5% shared
       1   99.000000%   99.000475%
       2   99.990000%   99.940980%
       3   99.999900%   99.949914%
       5  100.000000%   99.950000%
simulated, 3 replicas, 5% shared: 99.9502%
```

At three replicas the two models differ by a factor of about 500 in downtime. The floor is `beta x unavailability`, or 0.05%. Two actions
lower it: remove shared causes, or make each shared event shorter. A sixth replica does neither.

Is 5% realistic? Measure it. In your incident history, divide the minutes in which all copies were down by the minutes in which any copy was
down. Google measured this for storage nodes and found that
[37% of node failures were part of a burst of at least two](https://www.cs.princeton.edu/courses/archive/spring13/cos598C/Ford.pdf). In its
model, ignoring correlation overestimated data availability by at least two orders of magnitude.

### 6.3 Static stability for capacity

To survive the loss of one of N equal domains without scaling, each domain must hold `1 / (N - 1)` of peak demand:

```
  domains     capacity bought     use in normal operation
     2             2.00x                  50%
     3             1.50x                  67%
     4             1.33x                  75%
     6             1.20x                  83%
```

AWS describes the same rule for its own services: across three zones they
[overprovision by 50%](https://builder.aws.com/content/3K9SiqiJ369TGkkGzqPM95BuYWI/static-stability-using-availability-zones), so each zone
runs at about two thirds of its tested level.

Check two assumptions. Load must spread evenly over the survivors. Auto scaling must not remove the headroom at quiet hours: a scale-in
policy that targets 80% use in normal operation turns a stable design into a reactive one. For N of 3, the target has to be below 67%.

The cost can fall if you shed work. If 30% of traffic is low priority and you drop it during a zone loss, two zones need to carry only 70%. The
purchase falls from 1.5x to `0.7 x 1.5 = 1.05x`.

### 6.4 BROKEN -> FIX: a control plane in the request path

A configuration service holds limits and flags. The broken client fetches on demand and caches for 60 seconds.

```python
class ConfigDown(Exception):
    pass


class ConfigService:
    def __init__(self):
        self.up, self.limits = True, {"max_items": 50}

    def fetch(self):
        if not self.up:
            raise ConfigDown
        return dict(self.limits)


# BROKEN: the request path calls the control plane. A cache with a TTL only delays the outage.
class RequestTimeConfig:
    def __init__(self, source, ttl=60):
        self.source, self.ttl, self.value, self.expires = source, ttl, None, -1

    def handle(self, now):
        if now >= self.expires:
            self.value, self.expires = self.source.fetch(), now + self.ttl
        return self.value["max_items"]


# FIX: requests read local state. A background loop refreshes it and keeps the last good copy.
class LastKnownGood:
    def __init__(self, source, seed):
        self.source, self.value, self.fresh_at = source, seed, None

    def refresh(self, now):
        try:
            candidate = self.source.fetch()
        except ConfigDown:
            return
        if candidate.get("max_items", 0) > 0:           # never install a config that fails checks
            self.value, self.fresh_at = candidate, now

    def handle(self, now):
        return self.value["max_items"]

    def age(self, now):
        return float("inf") if self.fresh_at is None else now - self.fresh_at


def served(handler, source, refresh=lambda now: None):
    """600 seconds of traffic. The control plane is down from second 100 to second 500."""
    ok = 0
    for now in range(600):
        source.up = not 100 <= now < 500
        if now % 10 == 0:
            refresh(now)
        try:
            handler.handle(now)
            ok += 1
        except ConfigDown:
            pass
    return ok / 600


if __name__ == "__main__":
    source = ConfigService()
    broken = served(RequestTimeConfig(source), source)

    source = ConfigService()
    stable = LastKnownGood(source, seed={"max_items": 20})      # seed ships with the build
    fixed = served(stable, source, stable.refresh)
    print(f"broken {broken:.1%}, fixed {fixed:.1%}")
    assert fixed == 1.0 and broken < 0.5

    source.limits = {}                                          # an empty config is published
    source.up = True
    stable.refresh(600)
    assert stable.handle(600) == 50 and stable.age(600) == 10   # refused, and the age shows it
```

It prints `broken 36.7%, fixed 100.0%`.

<!-- clip config-cache-outage -->

The fix makes three separate changes:

1. A failed refresh keeps the old value. The dependency moves from "hard" to "startup only".
2. A seed that ships with the build removes the startup dependency too.
3. A validation step refuses a bad value. Without it, last-known-good protects you from a missing config and installs a harmful one.

Alert on `age`. A system that hides the outage of its control plane can run on old data for weeks.

Do not use this pattern for data where an old value is dangerous, such as a revoked credential or an account balance. For those, choose the
longest age you can accept, and then fail.

### 6.5 The error budget as a design input

Google engineers published a worked budget for a 99.99% service in
[The Calculus of Service Availability](https://queue.acm.org/detail.cfm?id=3096459). It has five critical dependencies at 99.999%, one full
outage a year, and three outages of one shard in five. The code repeats that calculation, and adds the dependency count.

```python
YEAR_MIN = 365 * 24 * 60


def recovery_minutes(slo, dependencies, dependency_slo, outage_scopes):
    """Minutes allowed per outage, from detection to recovery."""
    budget = (1 - slo) * YEAR_MIN
    for_dependencies = dependencies * (1 - dependency_slo) * YEAR_MIN
    own = budget - for_dependencies
    if own <= 0:
        raise ValueError(f"dependencies alone spend {for_dependencies:.0f} of {budget:.0f} min")
    return own / sum(outage_scopes)


def hard_dependencies(graph, service):
    """Unique services that can take `service` down, at any depth."""
    seen, todo = set(), [service]
    while todo:
        for dep, critical in graph.get(todo.pop(), {}).items():
            if critical and dep not in seen:
                seen.add(dep)
                todo.append(dep)
    return seen


CHECKOUT = {
    "checkout": {"auth": True, "cart": True, "payments": True, "recs": False},
    "cart": {"db": True, "auth": True},
    "payments": {"db": True, "ledger": True},
    "recs": {"features": True},
}

if __name__ == "__main__":
    # One full outage and three outages of a one-in-five shard per year.
    print(f"{recovery_minutes(0.9999, 5, 0.99999, [1, .2, .2, .2]):.0f} min per outage")
    print(sorted(hard_dependencies(CHECKOUT, "checkout")))
    try:
        recovery_minutes(0.9999, 5, 0.9999, [1])
    except ValueError as impossible:
        print(impossible)
    assert "features" not in hard_dependencies(CHECKOUT, "checkout")
```

The run prints:

```
16 min per outage
['auth', 'cart', 'db', 'ledger', 'payments']
dependencies alone spend 263 of 53 min
```

The article rounds the intermediate values and gets 17 minutes. It then spends them: 2 to detect, 5 for a person to respond, and 10 to
fix. So the target has already decided three design points. Alerting must fire in 2 minutes. The fix must be a rollback or a switch, because
nobody can diagnose and patch in 10 minutes. Changes must go out one shard at a time.

Two rules from the article help in reviews:

- **The rule of the extra nine.** A critical dependency should offer one more nine than you do. With 5 to 10 of them, each can use only a tenth
  or a twentieth of your budget.
- **Count each unique dependency once.** `db` and `auth` appear at two places in the graph. They fail once, so they count once.

The third output line is the useful one in a design review. Five dependencies at your own target spend five times your budget. No work inside
your service can repair that. Your choices are a better dependency, a fallback, or a lower target.

### 6.6 The cost of each added nine

This model is illustrative. It assumes 500 changes per year, of which 1% cause an outage, and round numbers for infrastructure faults.

```python
YEAR_MIN = 365 * 24 * 60


def yearly(topology_min, changes, bad_rate, scope, minutes):
    """Downtime from infrastructure, plus downtime the team causes with its own changes."""
    return topology_min + changes * bad_rate * scope * minutes


# (name, compute relative to one zone, infrastructure minutes per year, rollout scope, minutes to recover)
STEPS = [
    ("one zone", 1.0, 500, 1.00, 45),
    ("three zones", 1.5, 50, 1.00, 45),
    ("+ canary and auto-rollback", 1.5, 50, 0.05, 10),
    ("two regions, no canary", 3.0, 5, 1.00, 45),
    ("two regions + staged rollout", 3.0, 5, 0.05, 10),
]

if __name__ == "__main__":
    for name, compute, infra, scope, minutes in STEPS:
        down = yearly(infra, changes=500, bad_rate=0.01, scope=scope, minutes=minutes)
        print(f"{name:30s}{compute:4.1f}x{down:8.1f} min {1 - down / YEAR_MIN:9.3%}")
```

The run prints:

```
one zone                       1.0x   725.0 min   99.862%
three zones                    1.5x   275.0 min   99.948%
+ canary and auto-rollback     1.5x    52.5 min   99.990%
two regions, no canary         3.0x   230.0 min   99.956%
two regions + staged rollout   3.0x     7.5 min   99.999%
```

The order of purchases matters. After three zones, the team's own changes cause 225 of the 275 minutes. A canary removes almost all of those
for no extra compute. A second region removes 45 and doubles the bill. The two-region compute figure assumes that each region can lose a
zone and carry all traffic: `1.5 x 2 = 3.0`.

What each nine usually requires:

| From -> to | Failure class to remove | Typical purchase |
|---|---|---|
| 99% -> 99.9% | Single machine, manual restart | Redundant copies, health checks, on-call |
| 99.9% -> 99.95% | Single zone, slow detection | Three zones, SLO alerts, replicated database |
| 99.95% -> 99.99% | Own changes, hard dependencies | Canary, automatic rollback, fallbacks, cells |
| 99.99% -> 99.999% | Region, shared configuration, human response time | Second region, staged config, automated recovery |

At 99.999% the whole year allows 5.3 minutes. A person cannot open a laptop in that time, so every likely failure needs an automatic
response. The people who build and test that automation are often the largest cost, and it does not appear on the cloud bill.

To decide whether the next step pays, compare it with the value of the minutes:

```
  outage cost, example             $2,000 per minute
  canary removes 222.5 minutes     worth up to $445,000 per year
  second region removes 45 more    worth up to  $90,000 per year
```

[Cost-Aware Architecture](../cost_aware_architecture/cost_aware_architecture.md) prices the infrastructure side.

---

## 7. Real-World Examples

**Google: design for the budget, and spend it.** The [SRE book](https://sre.google/sre-book/service-level-objectives/) tells the story of
global Chubby, a lock service. It failed so rarely that teams depended on it as if it never would. Its SREs now cause a controlled
outage in a quarter where no real failure used the budget. The planned outage finds services with an unstated hard dependency.

**Google Cloud, June 12, 2025: replicated data as a shared cause.** Service Control checks API requests in each region. A policy record with blank
fields was [replicated to all regions within seconds](https://status.cloud.google.com/incidents/ow5i3PPK96RduMcb1SsW), and a code path without error handling
crashed on it. The code had shipped region by region without a problem, because nothing had triggered the new path. The disable switch
was in place within about 40 minutes. In us-central1, restarting tasks overloaded a database because they had no randomized backoff, and recovery
took up to 2 hours 40 minutes. The actions include a modular design that fails open, and staged propagation of global data.

**Cloudflare, November 18, 2025: the same class of fault.** A database permission change made a query return duplicate rows. A feature file
[doubled in size and passed a limit in the software that reads it](https://blog.cloudflare.com/18-november-2025-outage/). The file goes to every
machine in the network. Core traffic began to fail at 11:20 UTC, and all systems were normal at 17:06. Thousands of machines gave no protection, since all of them read
one file. The first follow-up item is to treat its own configuration files like user input.

**AWS, October 2025: an outage that outlasted its cause.** A race in DNS automation
[left the DynamoDB endpoint in us-east-1 with an empty record](https://aws.amazon.com/message/101925/). DynamoDB recovered by 2:40 AM PDT. EC2 launches kept
failing until 10:36 AM, because the launch system had lost its leases and could not catch up. Running instances were not the problem. A
service that needed new instances waited about eight more hours than one with capacity already running.

**AWS: published targets show the composition rule.** The [EC2 SLA](https://aws.amazon.com/compute/sla/) commits to 99.5% for one instance, and to 99.99% for
a Region when instances run in two or more zones. Two independent instances at 99.5% would give 99.9975%. The published number is lower,
as it should be: zones in one Region share some causes.

---

## 8. Tradeoffs

| Decision | You gain | You pay |
|---|---|---|
| Three zones instead of one | Zone loss is invisible | 50% more compute, cross-zone traffic |
| Three zones instead of two | 25% less capacity for the same protection | One more failure domain to operate |
| Static capacity instead of auto scaling for failures | No control-plane dependency | Idle headroom all year |
| Last-known-good config | Survives a config outage | Old values, and an age alert to maintain |
| Fallback for a dependency | One fewer box in series | A second code path that needs tests |
| Quorum writes | No data loss on one failure | Lower availability than any-one-of-n |
| Second region | Region loss is survivable | About double the compute, data conflicts |
| Different software per copy | Removes shared bugs | Two systems to build. Rare outside safety-critical work |
| Higher target | Fewer bad minutes | Slower change, more automation |

**Fail open or fail closed.** For a dependency such as a rate limiter, fail-open keeps users served and removes a protection. For
authorization, fail-closed is correct even though it costs availability. Decide per dependency, and write it in the design.

**Speed against scope.** A slow rollout lowers the share of users hit by a bad change. It also delays urgent fixes. Keep a fast path for
rollback, and send everything else through the slow one.

---

## 9. When to Use / When NOT to Use

**Do the arithmetic when:**

- A contract or an SLO sets a target, and you must show that the design can meet it.
- Someone proposes a second region, a third replica or a new hard dependency.
- An incident review asks what to fix first.

**Do less when:**

- The product is young and changes daily. Use managed services in several zones, a fast rollback and a 99.9% target.
- The work is batch. A job that can run two hours late needs retries and enough time.
- The users' own network is the limit. A mobile user may not see the difference between 99.99% and 99.999%.

**Do not trust the result beyond its inputs.** The model ranks options well and predicts next year badly. Large outages are rare and
have causes nobody listed. Use the output to compare two designs, and use incident data to correct it.

---

## 10. Common Pitfalls

**1. Multiplying replicas and stopping there.** The review document says "three replicas at 99.9% give nine nines". All three run one image,
read one config key and use one certificate. Fix: add a line for each shared cause, with its own rate.

**2. The fallback that nobody ran.** The cache is down, and the code calls a fallback that was written two years ago. It needs a table that no
longer exists. Fix: serve a small share of real traffic from the fallback all the time.

**3. A soft dependency with a long timeout.** Recommendations are optional, but the call waits 30 seconds. Threads fill up, and the
page fails. Fix: a dependency is soft only if its timeout fits in the latency budget and its concurrency is limited.

**4. The hidden startup dependency.** The service runs well through a secrets-store outage. Then a routine deploy restarts it, and no copy
can start. Fix: freeze deploys during a dependency outage, and let the service start from a local encrypted copy.

**5. Headroom removed to save money.** A cost review finds servers at 55% use and removes a third. Six months later a zone fails at peak. Fix: label
the headroom with the failure it covers, and alert when use passes `(N-1)/N`.

**6. Retries counted as availability.** The team models each call as `1 - (1 - a)^3` because the client retries. Retries help with independent,
short faults. In a real outage all three attempts fail and triple the load. Fix: count retries only for faults shorter than the retry window.

**7. Averages that hide a full outage for some users.** The service reports 99.97%. One tenant had no service for a day. Fix: also report the
worst tenant, region and shard.

**8. An SLA read as a measurement.** The design copies a provider's SLA into the formula. An SLA says when you receive a credit. It is a
planning input at best. Fix: use your own measured history where you have it.

**9. A target on the wrong thing.** The API is at 99.99%, and login through a third party is at 99.5%. Users see 99.49%. Fix: set the
target on the user journey, and derive the API target from it.

---

## 11. Technologies & Tools

| Tool | Use |
|---|---|
| Reliability block diagram, fault tree | Find series boxes and shared causes on paper |
| A 50-line script or a spreadsheet | Composition, budget split, what-if on each option |
| Distributed tracing, service map | List the real dependencies. The documented list is usually shorter |
| Kubernetes topology spread constraints | Place copies across zones and hosts |
| Amazon Application Recovery Controller zonal shift | Move load balancer traffic out of a bad zone |
| Argo Rollouts, Flagger, Spinnaker | Staged rollout with automatic rollback |
| AWS Fault Injection Service, Chaos Mesh, LitmusChaos | Check that a dependency is as soft as you think |
| Incident database with minutes, scope and cause | The source for every rate in the model |

---

## 12. Interview Questions with Answers

**Q: Your service calls 10 dependencies on each request, each at 99.9%. What is the best availability you can offer?**
**Short:** About 99.0%, because availabilities in series multiply: 0.999 to the tenth power is 0.9900, or roughly 87 hours of downtime a year.
Unavailabilities add for small numbers, so ten times 0.1% is about 1%. Your own faults come on top. To improve, change the structure: make
some dependencies optional with a fallback, cache what changes slowly, and move side effects to a queue. If seven of the ten become
soft, the limit rises to 99.7%. Asking each team for one more nine is slower and costs more.

**Q: Three replicas at 99% each: is the group really at 99.9999%?**
**Short:** Only if their failures are fully independent, which is rare; with just 5% of downtime shared, the group reaches about 99.95%.
The parallel formula multiplies failure probabilities, and that needs independence. Replicas usually share code, configuration, a
certificate and a region. A shared share of 5% sets a floor of 0.05% unavailability that no replica count can pass. Find the shared causes
in past incidents and separate those first. After the second replica, that work is worth more than a third one.

**Q: What is static stability, and how is it different from auto scaling?**
**Short:** A statically stable system survives a failure with what is already running, while auto scaling needs a working control plane at the worst moment.
Three zones that each hold half of peak demand can lose one zone with no action. A system that scales after the loss needs the launch API,
free capacity and startup time. Other customers in the zone ask for the same things in the same minute. Auto scaling is still right for
daily traffic changes. Use fixed headroom for failures, and let scaling refill it later.

**Q: How much extra capacity do you need to survive the loss of one zone?**
**Short:** Each of N zones must hold 1/(N-1) of peak, so two zones need 100% extra, three need 50% and four need 33%.
Three zones is the common choice, since the saving from two to three is large and later steps save little. The normal use in each zone
must stay below (N-1)/N, which is 67% for three. Check that load spreads evenly after the loss. If you can drop low-priority traffic
in the event, you can buy less.

**Q: You have budget for one improvement: a second region or automatic canary rollback. How do you choose?**
**Short:** Compare the downtime each one removes per dollar; for most teams, rollback wins because their own changes cause more minutes than region failures do.
Split last year's bad minutes by cause. Google's SRE book attributes roughly 70% of outages to changes. A canary with a rollback reduces
both scope and duration for those and needs little hardware. A second region at least doubles compute and adds data problems. It also does
not help if a deploy goes to both regions at once. Choose the region first only when a contract requires it or one region outage
could end the business.

**Q: What does the rule of the extra nine say, and when can you break it?**
**Short:** A critical dependency should offer one more nine than your target, and you can break the rule when you reduce how much you depend on it.
A service at 99.99% can use about 53 minutes a year. Several dependencies share that with your own faults, so each can take only a small
part. If a dependency offers less, add a cache that outlasts its outages, a fallback or a queue. Then it is no longer critical in the sense
of the rule. If none of these work, lower your published target, because the number is not reachable.

**Q: How do correlated failures reach redundant systems that sit in different zones?**
**Short:** Through what zones do not separate: a deploy, a configuration push, replicated data, an expired certificate, a crash-causing request or a load peak.
Zones isolate power, cooling and network. They run the same software. In June 2025, a policy record with blank fields reached every Google Cloud
region in seconds and crashed the service that read it. The defense is to treat zones and regions as rollout units for
data as well as code. Validate at the reader, keep the last good version, and hold each step long enough to see an effect.

**Q: Is a 3-node quorum database more available than a primary with one standby?**
**Short:** By pure arithmetic a 2-of-3 quorum is less available than 1-of-2, but in practice it often wins because failover is automatic and has no split-brain risk.
At 99% per node, 2 of 3 gives 99.97% and 1 of 2 gives 99.99%. The 1-of-2 figure assumes that the switch is instant and always correct. With
two nodes, neither can tell a dead peer from a network cut, so teams use a slow manual step or risk two writers. A quorum decides by
itself in seconds. Compare the full recovery time, and not only the formula.

**Q: How do you turn a 99.99% target into engineering requirements?**
**Short:** Convert it to about 53 minutes a year, subtract the dependencies' share, divide the rest by expected outages, and design detection and recovery to fit.
Google's published example has five dependencies at 99.999%, which take 26 minutes. One full outage and three one-shard outages share the
other 27, or 17 minutes each. Two go to detection and five to human response, so ten remain for the fix. That rules out debugging in
production during the outage. It requires fast alerts, one-step rollback and changes that reach one shard at a time.

**Q: What makes a dependency soft, and how do you prove it?**
**Short:** The main response still succeeds when it is down or slow, and you prove that by blocking and delaying it on purpose in production or a close copy.
Three things must hold. The code has a fallback, the timeout fits the latency budget, and a limit stops slow calls from using all threads. Slow is
harder than down, because errors return quickly and slow calls hold resources. Test both. Repeat the test on a schedule, since one new
line of code can make a soft dependency hard.

**Q: When does adding redundancy lower availability?**
**Short:** When the failover mechanism, the coordination or the extra parts fail more often than the fault they protect against.
A failover controller can act on a false signal and stop a healthy primary. A cluster manager is a new part in series. An unused standby can hold
an old configuration and break when it is needed. In October 2025, AWS had to turn off automatic load balancer failover during an incident because it
was removing healthy capacity. Prefer designs where all copies serve traffic all the time, and limit how much automation can remove.

**Q: Your dependency is down, and a cache with a 60-second TTL sits in front of it. What happens at second 61?**
**Short:** Requests fail unless you serve expired entries, so keep the last good value and refresh in the background instead of deleting it at expiry.
A plain TTL turns an outage of the source into your outage, one minute later. Use two limits: a soft one that triggers a refresh, and a hard
one that sets the oldest value you accept. Set the hard limit from the data. Product names can be a day old, and a permission perhaps
five minutes. Report the age as a metric, so that a silent source failure is visible.

**Q: How do you count a dependency that appears in several places in the call graph?**
**Short:** Count it once, since one failure of it takes your service down once, no matter how many paths lead to it.
Walk the graph and collect the unique hard dependencies at any depth. Multiplying the availability of each branch would count a shared
database several times. The walk also finds deep dependencies that you did not know about. A common result is one identity
service or one configuration store under almost everything, and that is the first candidate for a local copy.

**Q: Why is a target of 100% wrong, and why can beating your target also cause harm?**
**Short:** The last fraction costs the most and users cannot see it, and a service that never fails teaches its callers to skip their fallbacks.
A user's own network and device fail more often than a 99.99% service. Money spent past that point has no visible effect and slows
change. The second problem showed up with Google's Chubby lock service. It was so reliable that teams assumed that it could not fail, so its rare
failures spread. Its SREs now cause a planned outage when a quarter had none.

**Q: What does it take to go from 99.99% to 99.999%?**
**Short:** The yearly allowance falls from 53 minutes to 5.3, so recovery must be automatic, region loss must be survivable and no single change may reach everyone.
A person needs several minutes to respond to an alert, and that alone can spend the year. Each likely failure therefore needs detection and
action without a human. Configuration, certificates and data need the same staged rollout as code. Every hard dependency must be near
99.9999% or have a fallback. Ask first which operation needs it. Often a small core such as payment authorization does, and the rest does not.

**Q: Do you reduce how often failures happen (MTTF) or how long they last (MTTR) first?**
**Short:** Usually reduce how long they last, because faster detection and rollback help with every failure type, including the ones you did not predict.
Half the failures or half the repair time saves the same downtime. Work on frequency is specific: each fix removes one cause. A one-step rollback, good alerts and practiced
switches shorten all incidents. There is a floor set by human response, near 5 minutes. Past that point, reduce scope with cells or shards, or
automate the response. Reduce frequency first when each event is expensive whatever its length, such as data loss.

**Q: A vendor's SLA says 99.95%. Can you put that number in your model?**
**Short:** Only as a rough planning value, because an SLA states when you get a credit and says little about what the service actually delivers.
Real availability can be better or worse. The definition can also exclude cases you care about, such as slow responses or one failed zone.
Measure success rate from your side for a few months. Use the lower of the two numbers until you have data. Read the credit terms as
well: a refund of part of a monthly bill rarely covers your loss.

**Q: How do you find hidden shared causes before an incident does?**
**Short:** List what every copy reads, trusts or waits for, compare it with tracing data, and then remove each item in a controlled test.
Ask four questions for each pair of copies: what do they both run, both read, both call, and both expire with? Check incident reviews for
minutes in which all copies failed. Then test: block the config store, expire a test certificate, cut the link between regions. A game day that
isolates one region for an hour finds more than a document review.

---

## 13. Best Practices

1. Put an availability estimate in each design document: the series boxes, the shared causes and the resulting minutes.
2. Give each dependency a tier and an owner. Review new hard dependencies the way you review a new database.
3. Hold `1/(N-1)` of peak in each zone, and name the headroom so that cost reviews keep it.
4. Roll out configuration and data in stages, with the same checks as code.
5. Keep a last-known-good copy for everything that the request path reads from a control plane.
6. Divide the error budget in writing: dependencies, own changes, infrastructure and a reserve.
7. Record minutes, scope and cause for each incident. Update the rates in the model twice a year.
8. Exercise every fallback with real traffic.
9. Check alternatives by cost per minute removed before you approve a second region.
10. Measure availability per tenant and per region as well as in total.

---

## 14. Case Study

### An order API that has to reach 99.95%

This scenario is illustrative. All rates are invented for the exercise.

**The start.** An order API reports 99.7% over the last year. A new contract requires 99.95%, which is 263 minutes a year. A director proposes a
second region for $600,000 a year. The team first splits last year's 1,577 bad minutes by cause:

| Cause | Events | Scope | Minutes each | Total |
|---|---|---|---|---|
| Bad deploys and config changes | 14 | 100% | 50 | 700 |
| Tax service (hard dependency) down | 6 | 100% | 80 | 480 |
| Zone problems, slow scale-up | 2 | 100% | 90 | 180 |
| Database failover | 4 | 100% | 30 | 120 |
| Region-wide events | 1 | 100% | 97 | 97 |

A second region removes at most the last row and part of the third. The result would be about 1,300 minutes, still five times over the limit.

**The plan, by minutes removed:**

1. **Canary at 5% with automatic rollback in 10 minutes.** Suppose 11 of the 14 bad changes are caught in the canary, and 3 pass it.
   Those 3 still hit everyone, and a one-step rollback cuts them to 20 minutes. New total: `11 x 0.05 x 10 + 3 x 20 = 65.5`.
2. **Tax rates as local data.** Rates change daily at most. A background refresh keeps the last good table for up to 48 hours. The six
   outages were shorter than that, so the total falls to 0. Finance approves the age limit.
3. **Capacity for zone loss.** Three zones at 1.5x, with the scale-in target at 60% use. New total: about 10 minutes for the shift of traffic.
4. **Faster database failover.** A managed quorum setup recovers in about 2 minutes. New total: `4 x 2 = 8`.

**The result.**

```
  changes 65.5  +  tax 0  +  zones 10  +  database 8  +  region 97   =  180.5 min   ->  99.966%
```

The estimate meets the contract with 82 minutes left, and no second region. The extra compute and engineering time cost about $200,000 in the
first year.

**What remains.** More than half of the remaining minutes come from one region-wide event. If the next contract asks for 99.99%, or 53 minutes, the
second region becomes the right purchase. By then the staged rollout is in place, so a bad change will not reach both regions.

**What could make this wrong.** Two assumptions carry the plan: the canary catches 11 of 14, and the region event does not repeat for longer.
If the canary catches only 7, changes cost `7 x 0.05 x 10 + 7 x 20 = 143.5`, and the total is 258.5. That is within 5 minutes of the limit. The team
therefore tracks the canary catch rate as a metric of its own.
