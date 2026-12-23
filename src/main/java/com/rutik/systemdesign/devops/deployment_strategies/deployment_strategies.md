# Deployment Strategies

> Phase 3 — CI/CD & GitOps · Difficulty: Advanced

> **Version anchor (2026-12-22).** Progressive-delivery controllers named on this page: **Argo Rollouts v1.11.0** (2026-12-09), whose Gateway API support ships as the separate `argoproj-labs/rollouts-plugin-trafficrouter-gatewayapi` plugin (**v0.18.0**, 2026-11-18), and **Flagger v1.45.0** (2026-09-01). Gateway API itself is at **v1.7.1** (2026-12-18), with `sessionPersistence` still in its experimental channel, see [kubernetes_networking](../kubernetes_networking/kubernetes_networking.md).

How you *release* a new version determines your blast radius when (not if) a deploy is bad. Rolling, blue-green, canary, and feature-flag strategies trade off speed, cost, rollback time, and risk exposure. Progressive delivery automates the safest of these — shifting a small fraction of traffic to the new version, watching metrics, and promoting or aborting automatically. Choosing and tuning the right strategy is a core production-readiness skill.

---

## 1. Concept Overview

Deployment strategies control *how traffic moves from the old version to the new*:

- **Recreate** — kill all old, start all new. Downtime; simplest. (Only for non-prod or maintenance windows.)
- **Rolling update** — replace instances incrementally (Kubernetes default). Zero downtime with readiness gates and graceful shutdown; both versions serve simultaneously during the roll.
- **Blue-green** — run two full environments (blue=current, green=new); switch all traffic at once; instant rollback by switching back. Doubles resources during cutover.
- **Canary** — route a small % of traffic to the new version, observe, then gradually increase. Limits blast radius; needs metric analysis.
- **Feature flags** — deploy code dark, then enable per-cohort at runtime (decouples deploy from release).

**Progressive delivery** = canary/blue-green *automated by metrics*: a controller (Argo Rollouts, Flagger) shifts traffic in steps, queries success metrics (error rate, latency) against thresholds, and promotes or rolls back without a human.

Releases of model, prompt, and adapter changes are covered in [AI Release Engineering](../../mlops/ai_release_engineering/ai_release_engineering.md).

---

## 2. Intuition

> **One-line analogy**: Releasing is like changing a tire on a moving car. Recreate stops the car (downtime). Rolling swaps one wheel at a time while driving. Blue-green keeps a second fully-built car alongside and you hop into it (and back instantly if it's wrong). Canary lets a few passengers ride the new car first and watches whether they arrive safely before moving everyone. Feature flags build the new car but keep the doors locked until you choose to open them.

**Mental model**: Every strategy is a point on two axes — **blast radius** (how many users hit a bad version before you notice) and **rollback speed** (how fast you can undo). Canary minimizes blast radius (only X% exposed); blue-green minimizes rollback time (flip back instantly); rolling is a cheap middle ground; feature flags decouple "the code is deployed" from "users see it," giving instant on/off without a redeploy.

```mermaid
quadrantChart
    title Deployment strategies by blast radius vs rollback speed
    x-axis Small blast radius --> Large blast radius
    y-axis Slow rollback --> Instant rollback
    quadrant-1 Wide exposure, fast recovery
    quadrant-2 Safest overall
    quadrant-3 Contained but slow to undo
    quadrant-4 Cheap but riskiest
    "Recreate": [0.97, 0.05]
    "Rolling": [0.55, 0.35]
    "Blue-green": [0.9, 0.95]
    "Canary": [0.12, 0.6]
    "Feature flags": [0.2, 0.95]
```

*Canary and feature flags sit in the safest quadrant (small blast radius, near-instant rollback); blue-green trades a full-exposure switch for the fastest possible recovery; recreate is worst on both axes, which is why it's reserved for non-prod.*

**Why it matters**: Most outages are self-inflicted by deploys. The strategy decides whether a bad release affects 2% of users for 90 seconds (canary with auto-rollback) or 100% until someone notices and manually reverts (rolling with no gates). At scale, that difference is enormous in dollars and trust.

**Key insight**: Deploy and release are different events. Feature flags (and canary) let you **deploy** code to production while controlling **release** (who actually experiences it). Separating them means you can ship continuously, dark-launch risky changes, and turn features off instantly without the latency and risk of a redeploy/rollback.

---

## 3. Core Principles

1. **Minimize blast radius.** Expose new versions to the smallest viable audience first (canary/flags).
2. **Make rollback fast and boring.** Instant traffic-switch (blue-green) or auto-abort (progressive delivery).
3. **Gate on metrics, not vibes.** Promote based on error rate/latency/business KPIs, not a stopwatch.
4. **Decouple deploy from release.** Feature flags let you ship dark and toggle exposure at runtime.
5. **Always have a tested rollback path.** A strategy without a proven rollback is incomplete.
6. **Both versions coexist during transitions.** Ensure backward/forward compatibility (DB schema, APIs).

---

## 4. Types / Architectures / Strategies

| Strategy | Downtime | Rollback speed | Resource cost | Blast radius | Complexity |
|----------|----------|----------------|---------------|--------------|------------|
| Recreate | Yes | Slow (redeploy) | 1x | 100% | Lowest |
| Rolling | No | Medium (roll back) | ~1x | Grows during roll | Low |
| Blue-green | No | Instant (switch) | 2x during cutover | 100% at switch | Medium |
| Canary | No | Fast (shift back) | ~1x + canary | Small (X%) | High (needs metrics) |
| Feature flags | No | Instant (toggle) | 1x | Controlled per cohort | Medium (flag mgmt) |
| Traffic shadowing (mirroring) | No | Nothing to roll back; users never see v2 | ~1x extra for the shadow fleet | 0% of user responses (side effects can still leak) | High (side-effect isolation, response diffing) |
| Cell / wave rollout with bake time | No | Fast per cell; stop the pipeline | ~1x | One cell, AZ, or Region at a time | High (cell routing, long pipeline) |
| Ring rollout | No | Fast; move the ring back | ~1x | One user group at a time, staff first | Medium (ring membership per user or tenant) |

### Progressive delivery (automated canary)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Deploy(["deploy new version<br/>0% traffic"]) --> Shift5["shift 5%"]
    Shift5 --> Analyze1{"analyze metrics<br/>2 min"}
    Analyze1 -->|"pass"| Shift25["shift 25%"]
    Analyze1 -.->|"fail"| Rollback["shift back to 0%<br/>auto-rollback, alert"]
    Shift25 --> Analyze2{"analyze"}
    Analyze2 -->|"pass"| Shift50["shift 50%"]
    Analyze2 -.->|"fail"| Rollback
    Shift50 --> Analyze3{"analyze"}
    Analyze3 -->|"pass"| Promote(["shift 100%<br/>promote"])
    Analyze3 -.->|"fail"| Rollback

    class Deploy,Promote io
    class Shift5,Shift25,Shift50 req
    class Analyze1,Analyze2,Analyze3 mathOp
    class Rollback mathOp
```

*The controller shifts traffic in steps (5% → 25% → 50% → 100%), pausing to analyze metrics at each step; any failed analysis snaps traffic back to 0% and alerts — no human in the loop.*

---

## 5. Architecture Diagrams

**Blue-green (instant switch + instant rollback):**

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    state "BLUE v1 live (100%)<br/>GREEN v2 warmed (0%, smoke-tested)" as BlueLive
    state "GREEN v2 live (100%)<br/>BLUE v1 kept warm for rollback" as GreenLive

    [*] --> BlueLive
    BlueLive --> GreenLive: switch (router/LB cutover)
    GreenLive --> BlueLive: bad? flip router to BLUE<br/>(instant rollback)
    GreenLive --> [*]: healthy, keep serving

    class BlueLive io
    class GreenLive train
```

*The router/LB always points at exactly one fully-live environment; cutover and rollback are the same operation — flipping where it points — so rollback is as fast as the original switch.*

**Canary / progressive delivery (metric-gated):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Svc(["Service"]) -->|"95% weighted"| Stable["stable v1"]
    Svc -->|"5% weighted"| Canary["canary v2"]
    Canary --> Analysis{"error rate under 1%?<br/>p95 latency under 300ms?"}
    Analysis -->|"pass"| Promote(["ramp to 100%<br/>promote"])
    Analysis -.->|"fail"| Abort(["shift to 0%<br/>abort, keep v1"])

    class Svc io
    class Stable train
    class Canary req
    class Analysis mathOp
    class Promote train
    class Abort lossN
```

*The mesh/ingress splits traffic by weight; the canary's slice is analyzed against error-rate and latency thresholds each step — a pass advances the weight toward 100%, any failure snaps back to zero while stable keeps serving everyone.*

---

## 6. How It Works — Detailed Mechanics

### Rolling update (Kubernetes native)

<!-- clip rolling-update -->

```yaml
spec:
  strategy:
    type: RollingUpdate
    rollingUpdate: {maxUnavailable: 0, maxSurge: 1}   # add a ready pod before removing an old one
# Zero-downtime IF readiness probes gate traffic and old pods shut down gracefully
# (see kubernetes_workloads_and_objects).
```

### Argo Rollouts canary with automated analysis

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Rollout
spec:
  strategy:
    canary:
      canaryService: app-canary           # Argo Rollouts points this Service at the canary pods only
      stableService: app-stable
      steps:
        - setWeight: 5
        - pause: {duration: 2m}
        - analysis:                       # query metrics; abort if they fail
            templates: [{templateName: success-rate}]
            args: [{name: service-name, value: app-canary}]
        - setWeight: 25
        - pause: {duration: 2m}
        - setWeight: 50
        - pause: {duration: 2m}
        - setWeight: 100                  # full promotion
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: {name: success-rate}
spec:
  args: [{name: service-name}]
  metrics:
    - name: success-rate
      interval: 30s
      count: 5                                   # 5 checks, then the step ends; no count = it never ends
      successCondition: result[0] >= 0.99       # >=99% success
      failureLimit: 2                            # 2 failed checks are allowed, the 3rd -> auto-rollback
      provider:
        prometheus:
          address: http://prometheus:9090
          query: |
            sum(rate(http_requests_total{service="{{args.service-name}}",code!~"5.."}[2m]))
              / sum(rate(http_requests_total{service="{{args.service-name}}"}[2m]))
```

The query must read the canary alone. A query over both versions hides a bad canary: at a 5% weight, a canary that fails 10% of its requests lowers the total success rate by only 0.5 points, to 99.5%, and passes the 99% limit. Here the `service` label selects the canary. The Prometheus Operator adds this label to each target of a `ServiceMonitor`, so the monitor must cover `app-canary`. With another scrape setup, use the label that tells the two versions apart.

The `analysis` step starts after the pause and holds the rollout at 5% until its checks end. A third check below 99% fails it: Argo Rollouts shifts traffic back to stable and halts, with no human in the loop. The two later pauses have no analysis after them, so nothing measures the canary at 25% and 50%. To check those steps as well, repeat the `analysis` step or run a background analysis with `strategy.canary.analysis`.

The clip shows the same rule with other numbers: a 95% limit, and a first check 30 seconds after the canary starts.

<!-- clip third-bad-reading-aborts-the-canary -->

### Decoding the analysis numbers

Four values in that manifest — `setWeight: 5`, `interval: 30s`, `failureLimit: 2`, and the
`successCondition` ratio — are usually copied without anyone computing what they buy. They
combine into two quantities: how fast you abort, and how many users pay for the bad version.

```
time_to_abort  = pause_duration + (failureLimit x interval)
blast_radius   = traffic_weight x time_to_abort        (%-minutes of exposure)
```

The first check runs as soon as the analysis starts. The check that aborts is number `failureLimit + 1`, so it comes `failureLimit` intervals later.

**What the formula is telling you.** "Exposure is an area, not a percentage — how wide the
slice is, multiplied by how long you leave it open." Two rollouts with the same 5% weight are
not equally safe if one takes 30 seconds to abort and the other takes 20 minutes.

| Symbol | What it is |
|--------|------------|
| `traffic_weight` | The `setWeight` at the current step: as a percentage in `blast_radius` (5), as a fraction in the request count below (0.05) |
| `pause_duration` | `pause: {duration: 2m}`: how long the step waits before the analysis starts |
| `interval` | `interval: 30s` — how often the AnalysisRun re-queries Prometheus |
| `failureLimit` | Failed checks tolerated before abort; 2 here, 1 in the §14 template |
| `successCondition` | The Prometheus ratio that must hold; `>= 0.99` means under 1% 5xx |

**Walk one example.** The first step of this rollout, against the Section 14 incident:

```
                     weight   pause    checks to abort   time to abort   blast radius
  broken (§14)        100%     none      none (timer)         8 min       800 %-min
  this manifest         5%     2 min     2 x 30s = 1 min      3 min        15 %-min
```

53x less exposure, which is exactly the "~5% for a few minutes instead of 30% errors for
everyone for 8 minutes" outcome §14 reports. The template in §14 waits 5 minutes and allows one
failed check, so it aborts at `5m + 1 x 30s` = 5.5 minutes and exposes 27.5 %-min.

**Put simply.** The weight also has to be large enough for the metric to *mean* anything. At
a 5% weight the canary sees `5% x rps` requests, and the query window must contain enough of
them to distinguish a real regression from noise:

```
canary_requests_per_window = rps x traffic_weight x window_seconds
```

**Walk one example.** At 1,000 rps with the `[2m]` rate window in the query:

```
  step        weight    canary rps    requests in the 2m window    errors seen at 1% error rate
  first          5%          50                6,000                          60
  second        25%         250               30,000                         300
  third         50%         500               60,000                         600
```

6,000 requests is plenty to resolve a 1%-vs-0.1% error rate. Drop the traffic to 100 rps and
the same step observes 600 requests with ~6 errors, where one unlucky client retry storm flips
the ratio past 0.99 and aborts a healthy release. That is why low-traffic services need longer
pauses or wider weights: the `failureLimit: 2` exists precisely to absorb one or two noisy
samples, and on a thin canary it is the only thing standing between you and flaky rollbacks.

### Blue-green with Argo Rollouts

```yaml
spec:
  strategy:
    blueGreen:
      activeService: app-active        # serves prod traffic
      previewService: app-preview      # green, for smoke tests before switch
      autoPromotionEnabled: false      # require manual/gated promotion
      scaleDownDelaySeconds: 300       # keep blue warm 5min after switch for instant rollback
```

### Feature flags (deploy ≠ release)

```python
# Code ships dark; the flag decides exposure at runtime — no redeploy to toggle.
if flags.is_enabled("new_checkout", user=user, default=False):
    return new_checkout(user)     # progressively enabled: 1% -> internal -> 10% -> 100%
return old_checkout(user)
# Bad behavior? flip the flag off instantly (sub-second) -- no rollback deploy needed.
```

### Traffic shadowing (dark traffic)

A shadow deploy copies live requests to the new version and throws its responses away, so v2 sees production traffic shape and volume before any user depends on it. Istio does it in the `VirtualService`; Envoy calls it `request_mirror_policies`.

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: {name: pricing}
spec:
  hosts: [pricing]
  http:
    - route:
        - destination: {host: pricing, subset: v1}
          weight: 100
      mirror: {host: pricing, subset: v2}
      mirrorPercentage: {value: 10.0}   # copy 10% of requests to v2
```

The proxy sends the copy fire-and-forget: the caller gets v1's response, v2's response is discarded, and v2's latency never reaches the user. Istio appends `-shadow` to the `Host`/`:authority` header of the copy (`pricing` becomes `pricing-shadow`), which v2 or its dependencies can use to recognise dark traffic. What shadowing checks: v2 does not crash, leak memory, or blow its latency budget under real input. What it cannot check on its own is correctness, so teams compare the two responses offline. Twitter's open-source Diffy runs the request against the candidate and two copies of the current version; differences that also appear between the two current copies (timestamps, random IDs) are noise and get filtered out.

<!-- clip two-stable-copies-filter-the-shadow-diff -->

The hard part is side effects. A mirrored `POST /charge` charges the card twice, a mirrored signup sends a second email, and v2's writes land in the same database as v1's. Shadow only idempotent reads, or run v2 against stubbed or forked dependencies (a sandbox payment gateway, a copy of the database, a Kafka topic nobody consumes). Mirroring also adds load to every downstream service v2 calls, so start at a low `mirrorPercentage`.

<!-- clip mirrored-charge-bills-the-card-twice -->

### Cell- and wave-based rollout with bake time

A canary limits how many *requests* see a bad version; a cell-based rollout limits how many *customers or locations* can be hurt at all. A **cell** is a full copy of the stack (compute, data, queues) serving a fixed partition of customers, with a thin router mapping each customer to one cell. A deploy goes to one cell, waits, then the next, so a bad version never reaches more than one cell's share of customers at a time. Without cells the same idea runs over AZs and Regions as **waves**.

AWS's Builders' Library article "Automating safe, hands-off deployments" gives concrete numbers for its pipelines. A one-box stage serves at most 10% of a Region's or AZ's requests, and the pipeline waits at least 1 hour after each one-box stage. The first production wave goes to one AZ (or cell) in a low-traffic Region, followed by at least 12 hours of bake time before the next wave. Later waves get larger and faster, and a change reaches all Regions in about four to five business days. During bake time the pipeline watches the team's high-severity aggregate alarm and rolls back automatically if it fires, and time windows stop new waves from starting outside business hours (many teams also exclude Fridays).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    pre(["Pre-prod +<br/>integration tests"]) --> ob(["One-box<br/>max 10% of one AZ"])
    ob -->|"bake 1 h+"| w1(["Wave 1<br/>1 AZ / cell,<br/>low-traffic Region"])
    w1 -->|"bake 12 h+"| w2(["Wave 2<br/>rest of Region 1"])
    w2 -->|"bake"| w3(["Wave 3<br/>several Regions"])
    w3 -->|"bake"| w4(["Final waves<br/>all Regions<br/>~4-5 business days total"])
    ob -.->|"alarm"| rb(["Automatic rollback,<br/>pipeline stops"])
    w1 -.->|"alarm"| rb
    w2 -.->|"alarm"| rb

    class pre io
    class ob req
    class w1,w2,w3 base
    class w4 train
    class rb base
```

Bake time exists because some failures need time or traffic to appear: a memory leak, a cache that expires after 6 hours, a nightly batch job, a daily traffic peak in a timezone that has not woken up yet. A canary that runs 10 minutes catches none of these; a 12-hour bake after the first wave covers one peak and one off-peak period.

### Ring rollout: expand by user group

A **ring** is a named group of users or tenants. A release goes to the smallest and most tolerant group first and moves outward. The difference from a canary is who sees the version: a canary takes a random share of requests, and a ring takes people you chose.

| Ring | Example members | What it finds | Exit criterion (example) |
|------|-----------------|---------------|--------------------------|
| 0 | The team that built it | Broken basics | Smoke tests pass, 1 day |
| 1 | All staff | Workflow bugs, reported directly | No open high-severity bug, 2 days |
| 2 | Customers who opted in to early access | Real data shapes and integrations | Error rate within SLO, 3 days |
| 3 | 10% of the remaining tenants | Problems that depend on scale | Error rate and support tickets flat, 2 days |
| 4 | Everyone else | | |

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    r0(["Ring 0<br/>the team"]) -->|"gate"| r1("Ring 1<br/>all staff")
    r1 -->|"gate"| r2("Ring 2<br/>early access")
    r2 -->|"gate"| r3("Ring 3<br/>10% of tenants")
    r3 -->|"gate"| r4(["Ring 4<br/>everyone"])
    r1 -.->|"gate fails"| stop(["Hold the release,<br/>fix, restart at ring 0"])
    r2 -.->|"gate fails"| stop
    r3 -.->|"gate fails"| stop

    class r0 io
    class r1,r2,r3 base
    class r4 train
    class stop lossN
```

Assign the ring to the **tenant**, store it as data, and compute the percentage ring from a hash so that membership does not change between requests:

```python
import hashlib

def ring(tenant):
    if tenant.is_owning_team: return 0
    if tenant.is_staff:       return 1
    if tenant.early_access:   return 2
    # The salt changes per release, so the same tenants are not always first.
    bucket = int(hashlib.sha256(f"2026-12-checkout:{tenant.id}".encode()).hexdigest(), 16) % 100
    return 3 if bucket < 10 else 4

def sees_new_version(tenant, released_ring):
    return ring(tenant) <= released_ring
```

The function can run in two places. In a **feature flag**, one build runs everywhere and the flag decides the code path. At the **router**, the gateway sets a header such as `x-ring` and an `HTTPRoute` header match sends the request to the matching deployment. A flag is enough for one feature. Routing is needed when the whole build differs.

Ring, canary, and wave limit different things, and large systems combine them: rings by user, waves by location (previous section), and a canary by request share inside each step. Rings suit products with identifiable tenants. They give weak signals for a service with anonymous traffic, and staff are poor test users for a feature that they do not use themselves.

### Session affinity during a canary

A weighted route decides for each **request**, so one user can meet both versions in one page load. With a 5% canary and a page that makes 20 requests:

```
  P(all 20 on stable)  =  0.95^20   =  35.8%
  P(all 20 on canary)  =  0.05^20   ~   0%
  P(a mix of both)     =              64.2%
```

A mix breaks real things. The HTML from v2 asks for `app.9f3c.js`, the request lands on v1, and v1 answers 404. A multi-step form saves a field that the other version does not know. Error metrics do not explain it, because each version is healthy alone. The fix is to choose the version once per user and then keep it.

<!-- clip page-load-splits-across-two-versions -->

Two decisions happen in order, and both can be sticky: **which version**, then **which pod**. The common mistake is to set the second one and expect the first.

| Mechanism | What it pins | Note |
|-----------|--------------|------|
| ALB target group stickiness (`AWSALBTG` cookie) | The version | Set on the listener rule. Target stickiness (`AWSALB`) alone pins only the pod |
| Flagger `sessionAffinity` | The version | Istio and Gateway API providers |
| Istio `consistentHash` in a DestinationRule | The pod, inside the chosen subset | The weighted route still picks the subset for each request |
| Gateway API `sessionPersistence` (experimental) | The pod, inside the chosen backend | The specification says it must not override the weights |
| Hash of the user ID, or a header or cookie match | The version | Works with any router, and survives a cleared cookie if the user is logged in |

```yaml
# Argo Rollouts with an ALB: keep each client on the version it first received.
apiVersion: argoproj.io/v1alpha1
kind: Rollout
spec:
  strategy:
    canary:
      canaryService: app-canary
      stableService: app-stable
      trafficRouting:
        alb:
          ingress: app
          servicePort: 443
          stickinessConfig:
            enabled: true
            durationSeconds: 3600
---
# Flagger: the cookie keeps a user on the canary once they have seen it.
apiVersion: flagger.app/v1beta1
kind: Canary
spec:
  analysis:
    interval: 1m
    threshold: 10
    maxWeight: 50
    stepWeight: 5
    sessionAffinity:
      cookieName: app-canary
      maxAge: 21600
      primaryCookieName: app-primary      # also hold users on stable within each step
```

**Stickiness changes the traffic share.** If only canary users are pinned, every new request from the other users is another 5% chance to move to the canary, and nobody moves back. After 20 requests per user, `1 - 0.95^20` = 64% of users are on the canary while the dashboard still shows a weight of 5. Pin both sides, and watch the measured share instead of the configured weight.

<!-- clip one-sided-stickiness-fills-the-canary -->

**Rollback must break the pin.** A user with a one-hour cookie for a bad version must not stay on it for an hour. Set the cookie duration close to the length of the canary, and test that an abort moves pinned users. Compare metrics per user and not per request, because the pinned group is small and one heavy user can change its averages.

Two habits remove most of the need for affinity: keep session state out of the pod (Redis or a signed token), and upload static assets of **both** versions to shared storage before the first canary step.

### The compatibility constraint

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Both(["v1 + v2 run together<br/>share one database"]) --> Expand["1) expand<br/>add nullable column"]
    Expand --> DeployBoth["2) deploy code that<br/>reads/writes it"]
    DeployBoth --> Contract["3) contract<br/>drop old column"]
    Contract --> Safe(["compatible throughout<br/>the whole rollout"])
    Both -.->|"skip expand-contract"| Broken["data corruption or<br/>500s on old pods"]

    class Both io
    class Expand,DeployBoth,Contract mathOp
    class Safe train
    class Broken lossN
```

*Because v1 and v2 read/write the same database mid-rollout, schema changes must go expand → deploy → contract across separate releases, dropping the old column only after all old pods are gone; collapsing the steps into one release is what corrupts data or 500s the old pods (see the Pitfall 1 SQL example below).*

---

## 7. Real-World Examples

- **Netflix (Kayenta on Spinnaker)**: Netflix pioneered automated canary analysis and open-sourced it with Google as Kayenta, which runs as a Spinnaker pipeline stage and scores a canary statistically (Mann-Whitney U over canary-vs-baseline metrics) rather than against a fixed threshold.
- **Argo Rollouts / Flagger**: the Kubernetes-native equivalents — automated canaries gated on real-time error-rate and latency from Prometheus, promoting or rolling back without human intervention. This is the progressive-delivery standard on Kubernetes today.
- **Feature flags at scale** (LaunchDarkly, Flagsmith, Unleash): companies deploy dozens of times a day with risky changes shipped dark and rolled out per cohort, decoupling deploy cadence from release decisions.
- **Blue-green for databases/stateful cutovers**: teams run a parallel green environment, smoke-test it, then switch DNS/router — with the blue kept warm for instant rollback.
- **Kubernetes rolling updates**: the default for stateless services; with readiness probes and `maxUnavailable: 0` the number of ready pods never drops. To also lose no requests, each old pod needs graceful shutdown. A short `preStop` sleep lasts until load balancers stop sending it traffic, then the app finishes its open requests on SIGTERM (see [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md)).

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Strategy | Rolling (cheap, simple) | Canary (safe, complex) | Risk tolerance + metric maturity |
| Rollback | Blue-green (instant switch) | Rolling (roll back) | RTO target vs 2x cost |
| Release control | Feature flags (runtime toggle) | Redeploy to change | Decoupling deploy/release |
| Promotion | Manual gate | Automated (metric-gated) | Confidence in metrics/SLOs |
| Cost | 1x (rolling/canary) | 2x (blue-green cutover) | Budget vs rollback speed |
| Canary analysis | Time-based (simple) | Metric-based (safe) | Observability maturity |
| Pre-release validation | Shadow traffic (no user impact) | Canary (real users, real side effects) | Side-effect isolation cost vs testing true end-to-end behavior |
| Rollout speed | One global rollout in minutes | Cells/waves with hours of bake | Time to ship vs blast radius of a latent bug |
| Who goes first | Random share of requests (canary) | Chosen user groups (rings) | Statistical signal in minutes vs direct feedback from tolerant users |
| Canary routing | Per request | Per user (sticky) | Even traffic share vs one consistent version for each user |

---

## 9. When to Use / When NOT to Use

**Rolling**: default for stateless services with good readiness probes. **Blue-green**: when you need instant rollback and can afford 2x during cutover, or for risky stateful/cutover migrations. **Canary/progressive delivery**: high-traffic, high-stakes services where limiting blast radius justifies the metric-analysis investment. **Feature flags**: when you want to decouple deploy from release, dark-launch, or do per-cohort rollouts.

**Avoid:** canary without trustworthy metrics (you can't gate on noise); blue-green if you can't afford 2x or schema isn't compatible; feature flags without lifecycle management (stale flags become tech debt and incidents). Recreate only for non-prod or accepted maintenance windows.

---

## 10. Common Pitfalls

**Pitfall 1 — Backward-incompatible DB migration during a rolling/canary deploy.**

```sql
-- BROKEN: drop/rename a column in the same release that v2 needs renamed.
ALTER TABLE orders RENAME COLUMN total TO total_amount;
-- During the roll, v1 pods (still running) query `total` -> 500s; or v2 reads a column v1 hasn't written.
```

```sql
-- FIX: expand-contract across releases. Each release works next to the one before it.
-- Release 1 (expand): add the new column. Code writes BOTH columns and reads `total`.
ALTER TABLE orders ADD COLUMN total_amount numeric;   -- nullable, additive
-- When all pods run release 1, fill the old rows. Run it in batches by id.
UPDATE orders SET total_amount = total WHERE total_amount IS NULL AND id BETWEEN 1 AND 10000;
-- Release 2: code reads total_amount and still writes BOTH, because release 1 pods read `total`.
-- Release 3: code writes total_amount only. If `total` is NOT NULL, drop that constraint first.
-- Release 4 (contract): drop `total` ONLY after no pod of release 2 remains.
ALTER TABLE orders DROP COLUMN total;
```

**Pitfall 2 — Time-based "canary" with no metric analysis.** Waiting 5 minutes then promoting regardless of health isn't a canary — it just delays a full rollout of a bad version. FIX: gate promotion on real metrics (error rate, latency, business KPIs) with automated abort (see §6 AnalysisTemplate).

**Pitfall 3 — Stale feature flags.** Flags left on/off forever accumulate as dead code paths and "why is this behaving differently" incidents; a forgotten kill-switch flag defaulting wrong causes an outage. FIX: treat flags as inventory — owner, expiry, and a cleanup task to remove flags once a feature is fully rolled out.

**Pitfall 4: A canary with per-request routing in front of a single-page app.** The new `index.html` names new asset files, and 95% of the asset requests go to the old version, which returns 404. Users see a blank page while both versions report themselves healthy.

```yaml
# BROKEN: every request picks a version again, including the requests for JS and CSS.
rules:
  - backendRefs:
      - {name: web-stable, port: 80, weight: 95}
      - {name: web-canary, port: 80, weight: 5}
```

```yaml
# FIX: hashed assets come from storage that holds the files of both versions.
rules:
  - matches: [{path: {type: PathPrefix, value: /assets/}}]
    backendRefs: [{name: asset-store, port: 80}]
  - matches: [{headers: [{name: x-canary, value: "true"}]}]    # set from a per-user cookie or hash
    backendRefs: [{name: web-canary, port: 80}]
  - backendRefs: [{name: web-stable, port: 80}]
```

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Argo Rollouts | Canary/blue-green for Kubernetes, metric analysis |
| Flagger | Progressive delivery (mesh/ingress-driven) |
| Kubernetes Deployment | Native rolling updates |
| LaunchDarkly / Unleash / Flagsmith | Feature flag management |
| OpenFeature | Vendor-neutral flag-evaluation API (CNCF); swap flag vendors behind one provider interface |
| Gateway API (Envoy Gateway, Istio, Traefik, NGINX Gateway Fabric) / Linkerd | Traffic weighting for canaries — `HTTPRoute` `backendRefs[].weight` is the portable form (see [`../../backend/service_mesh_and_service_discovery`](../../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md)) |
| Prometheus | Metric source for canary analysis (see [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)) |
| Spinnaker | Multi-cloud deployment pipelines |
| Istio `mirror` / Envoy `request_mirror_policies` | Traffic shadowing to a candidate version |
| Diffy (open-sourced by Twitter) | Compare candidate vs current responses on shadow traffic, filtering noise with a second current copy |

---

## 12. Interview Questions with Answers

**Q: Compare rolling, blue-green, and canary.**
**Short:** Rolling replaces instances incrementally at low cost but slow rollback, blue-green switches all traffic instantly at 2x resource cost, and canary shifts traffic gradually with metric gates.
Rolling replaces instances incrementally (zero downtime with readiness gates and graceful shutdown, cheap, but blast radius grows as the roll proceeds and rollback means rolling back). Blue-green runs two full environments and switches all traffic at once — instant rollback by switching back, at ~2x resource cost during cutover and 100% blast radius at the switch. Canary routes a small % of traffic to the new version first, limiting blast radius and enabling metric-gated promotion, at the cost of needing traffic-splitting and metric analysis.

**Q: You mirror production traffic to v2 before release. What can still go wrong for real users?**
**Short:** Mirrored writes run for real, so a shadowed POST can charge a card or send an email twice, and the extra load hits shared downstream services; shadow reads only or stub v2's dependencies.
Mirroring (Istio `mirror` with `mirrorPercentage`, Envoy `request_mirror_policies`) sends a copy of each request to v2 fire-and-forget and discards v2's response, so users never see v2's output or latency. But v2 still executes the request: a mirrored `POST /charge` charges the card a second time, a mirrored signup sends a second welcome email, and v2's writes go into whatever database and queues it is configured with. It also doubles load on every dependency v2 calls, which can degrade v1's own requests through a shared database or rate-limited third-party API. Shadow only idempotent reads, or point v2 at a sandbox payment gateway, a forked database, and topics nobody consumes; key off the `-shadow` suffix Istio adds to the Host header; and start at 1-10% mirroring while watching downstream saturation.

**Q: What is progressive delivery?**
**Short:** Progressive delivery is automated canary or blue-green where a controller shifts traffic in increments, checks metrics against thresholds, and auto-promotes or rolls back without a human.
It's automated canary (or blue-green) where a controller (Argo Rollouts/Flagger) shifts traffic in increments, queries success metrics (error rate, latency, custom KPIs) against thresholds at each step, and automatically promotes if healthy or rolls back if not — removing the human from the loop. It turns "deploy and watch dashboards" into a codified, repeatable, metric-gated process.

**Q: How do deploy and release differ, and why does it matter?**
**Short:** Deploy means the new code is running in production, while release means users experience it, and feature flags separate the two by toggling exposure at runtime independent of deploy.
Deploy = the new code is running in production; release = users actually experience it. Feature flags (and canary weighting) separate them: you can deploy code dark and toggle exposure at runtime per cohort. This lets you ship continuously, decouple risky features from deploy cadence, dark-launch for testing, and turn a misbehaving feature off in sub-seconds without a rollback deploy.

**Q: Why is blue-green's rollback faster than rolling's?**
**Short:** Blue-green keeps the entire previous version running and warm so rollback is just repointing the router, while rolling has already replaced old instances and must redeploy them.
Blue-green keeps the entire previous version (blue) running and warm; rollback is just pointing the router back to it — effectively instant. Rolling has already replaced old instances incrementally, so rolling back means deploying the old version again (re-pulling images, restarting pods, re-warming), which takes minutes. Blue-green trades 2x resource cost during cutover for that instant rollback.

**Q: What's the danger of running two versions simultaneously, and how do you handle schema changes?**
**Short:** Old and new versions sharing a database can break on a backward-incompatible schema change, so expand-contract adds new fields first and removes old ones only after the old version is gone.
During any rolling/canary/blue-green transition, v1 and v2 run at once and may share a database, so a backward-incompatible schema change breaks the version that doesn't expect it (500s, data corruption). Use expand-contract: first expand (additive, nullable changes both versions tolerate), deploy code using the new shape, then contract (remove old columns) only after all old pods are gone — never in the same release.

**Q: How does an automated canary decide to promote or roll back?**
**Short:** A controller shifts a small traffic weight to the canary and queries metrics like success rate and p95 latency at each step, advancing if they hold or reverting traffic if they fail.
A controller shifts a small traffic weight to the canary and, at each step, queries metric providers (e.g., Prometheus) for success conditions — success rate ≥ 99%, p95 latency < threshold, or business KPIs. If the conditions hold across the analysis, it advances the weight; if they fail (beyond a failure limit), it shifts traffic back to stable and halts, alerting. The gates are codified (AnalysisTemplate), not a human eyeballing dashboards.

**Q: When is blue-green the wrong choice?**
**Short:** Blue-green is wrong when you can't afford roughly 2x resources, the workload is too large to double, or the database can't support both versions writing, since the switch exposes 100% of users at once.
When you can't afford ~2x resources during cutover, when the workload is huge (doubling is prohibitively expensive), or when database/state can't support both versions writing — the instant switch still exposes 100% of users at once, so a bad-but-passing-smoke-test version hits everyone. In those cases canary (gradual exposure) limits blast radius better, and rolling is cheaper.

**Q: What are the risks of feature flags and how do you manage them?**
**Short:** Feature flags risk becoming permanent dead code and outage sources from wrong defaults, managed by treating each flag as inventory with an owner, purpose, and expiry.
Stale flags become permanent dead code paths and a source of "why is prod behaving differently" confusion; a forgotten flag with a wrong default can cause an outage; and flag logic sprinkled everywhere increases complexity. Manage them as inventory: each flag has an owner, a purpose, and an expiry; remove flags once a feature is fully rolled out; and centralize evaluation through a flag service with audit/targeting.

**Q: How does a service mesh or ingress enable canaries?**
**Short:** A service mesh or ingress provides weighted traffic routing so a controller can send a small percentage to the canary, typically through the Gateway API's `HTTPRoute` weights or a mesh's own API.
They provide weighted traffic routing: the mesh/ingress can send, say, 5% of requests to the canary Service and 95% to stable, and adjust the weights as the rollout progresses. Argo Rollouts and Flagger drive these weights through whichever router is in front of the workload — the Gateway API's `HTTPRoute` (`backendRefs[].weight`, the portable option that works across Envoy Gateway, Istio, NGINX Gateway Fabric and the rest), or a mesh's own API (Istio `VirtualService`, Linkerd). The Ingress API is feature-frozen and never gained weighted routing, so annotation-based "canary" support was always a per-controller extension — Gateway API is where weighted splitting is actually specified. Without traffic-splitting capability, "canary" degrades to replica-ratio approximations, which are coarser and less precise.

**Q: What's a complete rollback strategy, and why isn't "redeploy the old version" always enough?**
**Short:** Redeploying the old version can be slow and may not even work after an incompatible schema change, so a complete strategy needs a fast, tested path like blue-green switch-back or a flag toggle.
A complete strategy has a *fast, tested* path to the previous good state: blue-green switch-back, canary shift-to-zero, or feature-flag toggle — ideally automated and exercised regularly. "Redeploy the old version" can be slow (image pulls, restarts), and if the bad release made an incompatible schema change, redeploying old code may not even work. Rollback must account for data/schema and be proven, not assumed.

**Q: Why do large providers roll out by cell, AZ, and Region in waves with hours of bake time instead of one fast canary?**
**Short:** Some bugs only show after hours or at a daily peak, and a cell or AZ wave caps the customers a bad version can reach; AWS bakes at least 1 hour after one-box and 12 hours after the first wave.
A canary limits the fraction of requests exposed, but every customer still shares the same fleet, and a 10-minute analysis cannot catch a slow memory leak, a cache that expires after hours, a nightly job, or the next timezone's peak. Waves split production along fault boundaries (one cell, then one AZ, then one Region, then many), so a latent bug reaches one boundary's customers before the pipeline sees it. AWS's Builders' Library describes its pipelines: a one-box stage takes at most 10% of an AZ's or Region's traffic and bakes at least 1 hour, the first wave goes to one AZ in a low-traffic Region and bakes at least 12 hours, an aggregate high-severity alarm triggers automatic rollback during bake, and a change reaches every Region in about four to five business days. The cost is speed, so pair waves with feature flags for urgent fixes, and keep cells independent so a failure in one cannot spread to the next.

**Q: During a 5% canary, users report broken pages, but both versions look healthy. What is happening?**
**Short:** Weighted routing picks a version for every request, so one page load mixes both versions. Pin each user to a version with a cookie or a hash of the user ID.
Weighted routing decides per request, so a page with 20 requests has about a 64% chance of touching both versions at 5%. New HTML then asks the old version for asset files that it does not have. Pin the version per user: target group stickiness on an ALB, `sessionAffinity` in Flagger, or a header set from a hash of the user ID. Do not confuse this with pod affinity, because Istio `consistentHash` and Gateway API `sessionPersistence` act after the weighted choice. Serve static assets of both versions from shared storage as well, which fixes the most common symptom without any affinity.

**Q: How does a ring rollout differ from a canary, and when do you use rings?**
**Short:** A canary sends a random share of requests to the new version, while a ring rollout sends chosen user groups to it in order, starting with the team and staff.
A canary samples requests at random and decides from metrics within minutes or hours. A ring rollout expands through named groups, such as the team, all staff, early-access customers, and then everyone, with days between the steps. Rings suit products with known tenants, where a tolerant user can describe a workflow bug that no error-rate metric shows. A canary suits anonymous, high-volume traffic. They combine well: use rings to decide who may get the version and a canary inside the larger rings to protect against a crash.

**Q: How do you choose a strategy for a high-traffic payment service?**
**Short:** A payment service should favor canary or progressive delivery gated on strict metrics like error rate and payment-success KPIs with automated rollback and expand-contract schema discipline.
Favor canary/progressive delivery to minimize blast radius (a payment bug must not hit 100% of users), gated on strict metrics (error rate, latency, and payment-success KPIs) with automated rollback. Combine with feature flags for risky logic (toggle off instantly) and strict expand-contract schema discipline. Blue-green is an option if instant full rollback is required and 2x cost is acceptable, but gradual exposure is usually safer for money flows.

**Q: How do deployment strategies relate to GitOps?**
**Short:** Under GitOps, the Rollout or canary spec lives in Git and a controller like ArgoCD plus Argo Rollouts reconciles it, so promotion or rollback becomes a Git change or automated step.
Under GitOps, the desired state (including the Rollout/canary spec) lives in Git, and a controller (ArgoCD + Argo Rollouts) reconciles it; a promotion or rollback can be a Git change or an automated metric-gated step. The strategy (canary/blue-green) is declared as a Rollout CR, and rollback is `git revert` or the controller's auto-abort — combining progressive delivery with Git as the audited source of truth (see [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md)).

**Q: In a Kubernetes rolling update, what do `maxUnavailable` and `maxSurge` control?**
**Short:** `maxUnavailable` bounds how many pods can be down at once and `maxSurge` bounds extra pods above the desired count, with `maxUnavailable: 0` guaranteeing capacity never drops.
They bound how many pods can be down at once (`maxUnavailable`) and how many extra pods can run above the desired count (`maxSurge`) during the rollout. Setting `maxUnavailable: 0` guarantees capacity never drops below the desired replica count, since Kubernetes must start a new, ready pod (via `maxSurge: 1`) before terminating an old one — the mechanism behind a zero-downtime rolling update. Neither field alone prevents a broken new pod from receiving traffic, though; that guarantee comes from readiness probes gating when a pod joins the Service's endpoints. Set both explicitly and pair them with readiness probes and graceful shutdown (a `preStop` sleep and a SIGTERM drain, so an old pod finishes its open requests) rather than relying on Kubernetes' rolling-update defaults.

**Q: In Argo Rollouts blue-green, what do `previewService`, `activeService`, and `scaleDownDelaySeconds` do?**
**Short:** `activeService` sends production traffic to the live version while `previewService` lets the new version be smoke-tested first, and `scaleDownDelaySeconds` keeps old pods warm after promotion for instant rollback.
`activeService` sends production traffic to the live version, while `previewService` points only at the new (green) pods so they can be smoke-tested before cutover. Promotion switches `activeService` to green; `scaleDownDelaySeconds` (e.g., 300) then keeps the old blue pods running and warm for that long afterward, so a bad release rolls back instantly by flipping `activeService` back instead of waiting for blue to be recreated from scratch. `autoPromotionEnabled: false` forces a human or external gate to approve that switch rather than promoting automatically once smoke tests pass. Set `scaleDownDelaySeconds` to cover your realistic detection window, not just the duration of an automated smoke test.

**Q: When, if ever, should you use the Recreate strategy in production?**
**Short:** Recreate should be limited to non-production or accepted maintenance windows since it kills all old instances first, causing full downtime and slow rollback with nothing left running.
Recreate should be limited to non-production environments or accepted maintenance windows, since it kills all old instances before starting new ones and causes full downtime. It sits at the worst point on both the blast-radius and rollback-speed axes — 100% of users are affected simultaneously, and rollback means a slow redeploy because no old version is left running to fall back to. The rare production exception is a singleton stateful workload that cannot run two versions at once, where downtime is unavoidable regardless of strategy. Default to rolling or canary for anything that can tolerate two versions coexisting briefly, and reserve Recreate for cases where coexistence is genuinely impossible.

**Q: Why can a canary release that "passes" its checks still take down the entire service once promoted to 100%?**
**Short:** A canary passes when its checks do not measure what breaks: a timer and pod readiness stay green while checkouts fail, so gate each step on real metrics and give rare paths time to reach the slice.
A canary can pass because its checks do not measure what breaks, or because its small traffic slice misses a rare request pattern. The module's case study is the first kind: the canary held 5% of traffic for a 2-minute time-based pause with no metric analysis. 30% of the checkouts in that slice failed, but only container readiness was checked, so the release was promoted straight to 100%, where errors spiked to 30% and needed a manual 8-minute rollback to fix. The fix is real metric-gated analysis at each step (checkout-success ≥ 99.5%, p95 latency < 400ms, `failureLimit: 1`), so a bad signal auto-aborts. The queries read only the canary, because a sum over both versions hides a small failing slice. Against the second kind, extend the canary's duration and traffic share so rare-but-important paths actually get exercised before promotion. After the fix, the next bug was caught at the 5% step and rolled back after about 5.5 minutes (a 5-minute pause plus one 30-second interval) instead of 8 minutes at 100%. Size and duration your canary steps to be representative of production traffic, not just long enough to satisfy a timer.

---

## 13. Best Practices

- Default to **rolling** for stateless services (readiness probes + `maxUnavailable: 0` + graceful shutdown); upgrade to **canary/progressive delivery** for high-stakes services.
- **Gate promotion on metrics** (error rate, latency, KPIs) with automated rollback — not on time alone.
- Keep a **fast, tested rollback** (blue-green switch, canary shift-to-zero, flag toggle).
- **Route a canary per user** when pages or workflows span several requests, and keep the affinity cookie shorter than the rollout.
- Use **feature flags** to decouple deploy from release; manage flags as inventory with owners/expiry.
- Enforce **expand-contract** for schema/API changes so coexisting versions stay compatible.
- Keep the previous version **warm** (blue-green `scaleDownDelay`) for instant rollback.
- Drive it all through **GitOps + Argo Rollouts/Flagger** for auditable, repeatable releases.

---

## 14. Case Study

### Scenario: A canary that "passed" still took down 100% of checkout

A high-traffic shop uses Argo Rollouts canary. A release passes the canary and promotes to 100% — then checkout error rate spikes to 30% across all users. The canary had only checked container readiness and waited 2 minutes; it never analyzed real error metrics. The bug was there from the start: 30% of the checkouts in the 5% slice failed too. That was only 1.5% of all checkouts, and no check compared it with a limit.

**BROKEN canary (time-based, no metric analysis):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    W5["setWeight 5"] --> Pause["pause 2m<br/>just waits, no analysis"]
    Pause --> Miss["30% of checkouts fail,<br/>but nobody measures"]
    Miss --> W100["setWeight 100<br/>marked passed"]
    W100 --> Errors(["30% errors at 100%<br/>manual rollback: 8 min"])

    class W5,Pause mathOp
    class Miss,W100,Errors lossN
```

*The canary only paused on a timer and never queried real metrics, so a 5% slice with 30% failed checkouts was marked "passed" and promoted to 100%, where all users met the same errors until an 8-minute manual rollback.*

```yaml
# FIX: metric-gated analysis at each step + a longer, representative canary + auto-abort.
strategy:
  canary:
    canaryService: checkout-canary
    stableService: checkout-stable
    steps:
      - setWeight: 5
      - pause: {duration: 5m}
      - analysis: &health                                          # real metrics, canary only
          templates: [{templateName: checkout-health}]
          args: [{name: service-name, value: checkout-canary}]
      - setWeight: 25
      - pause: {duration: 5m}
      - analysis: *health
      - setWeight: 50
      - analysis: *health
      - setWeight: 100
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: {name: checkout-health}
spec:
  args: [{name: service-name}]
  metrics:
    - name: checkout-success
      interval: 30s
      count: 5                                       # 5 checks, then the step ends
      successCondition: result[0] >= 0.995          # 99.5% checkout success
      failureLimit: 1                                # one bad check is allowed, the 2nd -> abort
      provider:
        prometheus:
          address: http://prometheus:9090
          query: |
            sum(rate(checkout_total{service="{{args.service-name}}",result="ok"}[2m]))
              / sum(rate(checkout_total{service="{{args.service-name}}"}[2m]))
    - name: p95-latency
      successCondition: result[0] < 0.4              # p95 < 400ms
      provider: {prometheus: {address: ..., query: 'histogram_quantile(0.95, ...)'}}  # same service label
```

With real metric analysis, the failed checkouts pull the success ratio of the canary from 100% down to 70%, far under 99.5%. The second bad check fails the analysis, and Argo Rollouts **automatically shifts traffic back to stable**. That caps exposure at ~5% of users for a few minutes instead of 30% errors for everyone for 8 minutes. The longer pauses cover another case: a rare cart type needs time to reach a 5% slice at all.

**Outcome:** the next latent bug was caught at the 5% step with automatic rollback after about 5.5 minutes and ~5% blast radius, versus the prior 100%/8-minute incident. The lesson: a canary without metric analysis is just a slow full rollout.

```mermaid
xychart-beta
    title "Blast radius: broken vs metric-gated canary"
    x-axis ["Broken (time-based)", "Fixed (metric-gated)"]
    y-axis "Users affected (%)" 0 --> 100
    bar [100, 5]
```

*The time-based canary exposed 100% of users for 8 minutes before a manual rollback; the metric-gated fix caps exposure at about 5% and rolls back by itself after about 5.5 minutes.*

**Discussion questions:**
1. Why did a 5% time-based canary fail to catch a bug that a metric-gated one would?
2. How do you choose canary metrics and thresholds that reflect real user/business impact, not just HTTP 200s?
3. What's the tradeoff in canary duration/steps between catching rare-path bugs and slowing every release?

---

**Cross-references:** [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) (rolling update, readiness), [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md) (Argo Rollouts under GitOps), [observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md) (metrics that gate canaries), [sre_principles_and_slos](../sre_principles_and_slos/sre_principles_and_slos.md) (SLO-based release gates), [`../../database/database_migrations_zero_downtime`](../../database/database_migrations_zero_downtime/database_migrations_zero_downtime.md) (expand-contract).
