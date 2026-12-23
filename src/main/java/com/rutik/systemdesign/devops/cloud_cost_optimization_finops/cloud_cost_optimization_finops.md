# Cloud Cost Optimization & FinOps

> Phase 5 — Cloud Platforms · Difficulty: Intermediate

> **Pricing anchor (checked 2026-08-25).** Every discount band on this page is AWS's own
> published figure, re-verified today against the vendor pages: **Spot — up to 90% off
> On-Demand**; **Standard Reserved Instances — up to 72%** (AWS's stated averages are ~40%
> for 1-year and ~60% for 3-year, which is where the `~40-72%` band comes from);
> **Convertible RIs — up to 66%**; **Compute Savings Plans — up to 66%**; **EC2 Instance
> Savings Plans — up to 72%**. Bands are ranges, not quotes: the number you actually get
> depends on term, payment option, instance family and Region, so the arithmetic below
> always carries its assumed `d` explicitly. Sources:
> [Spot](https://aws.amazon.com/ec2/spot/),
> [Reserved Instances](https://aws.amazon.com/ec2/pricing/reserved-instances/),
> [Savings Plans](https://aws.amazon.com/savingsplans/compute-pricing/).

Cloud bills grow silently — idle resources, over-provisioned instances, untagged spend nobody owns, and on-demand pricing on steady workloads. **FinOps** is the operating model that brings engineering, finance, and product together to manage cloud cost as a continuous discipline, not an annual surprise. This module covers the levers — **tagging**, **rightsizing**, **Spot/Reserved/Savings Plans**, **commitment strategy** — and the practices — **cost allocation**, **showback/chargeback**, and the FinOps Inform-Optimize-Operate lifecycle — with concrete numbers (Spot up to 90% off, Savings Plans/RIs in 1- or 3-year terms for ~30-72% discounts, rightsizing routinely cutting 20-40%).

---

## 1. Concept Overview

FinOps (a portmanteau of Finance + DevOps) is the practice of maximizing the business value of cloud spend through cross-functional ownership and data-driven decisions. The FinOps Foundation defines an iterative lifecycle:

- **Inform** — visibility and allocation. You can't optimize what you can't see: tagging, cost allocation, showback/chargeback, and budgets/forecasts so every team knows its spend.
- **Optimize** — act on the data: rightsizing, eliminating waste (idle/orphaned resources), and applying commitment discounts (Reserved Instances, Savings Plans, Spot).
- **Operate** — continuous governance: policies, automation, anomaly detection, and embedding cost awareness into engineering culture.

The lifecycle is one of three axes in the Foundation's Framework. **Domains** name the business outcomes a practice is accountable for — Understand Usage and Cost, Quantify Business Value, Optimize Usage and Cost, Manage the FinOps Practice — and each decomposes into **Capabilities** (allocation, forecasting, anomaly management, rate optimization, and so on). **Scopes** segment the spend a practice covers, so the same discipline applies to SaaS, licensing, and data-center spend rather than cloud alone. The Foundation also publishes **FOCUS** (FinOps Open Cost and Usage Specification), an open schema for billing exports that AWS, Azure, Google Cloud, and a growing list of SaaS vendors emit — it is what makes a single multi-cloud cost query possible without writing a per-provider parser.

Core pricing models (AWS, with equivalents on GCP/Azure):

- **On-Demand** — pay-per-use, no commitment, highest unit price. Default; use for spiky/unpredictable workloads.
- **Spot Instances** — spare capacity at up to 90% off, but can be reclaimed with a 2-minute warning. For fault-tolerant, interruptible workloads (batch, CI, stateless web behind a queue).
- **Reserved Instances (RIs)** — commit to a specific instance family/Region for 1 or 3 years for ~40-72% off. (GCP: Committed Use Discounts; Azure: Reserved VM Instances.)
- **Savings Plans** — commit to a $/hour spend for 1 or 3 years for ~30-66% off, more flexible than RIs (apply across instance families/Regions, or compute-wide).

Rightsizing matches resource size to actual utilization; tagging attributes every dollar to a team/product/environment; showback reports cost to teams; chargeback bills it back to their budgets.

---

## 2. Intuition

> **One-line analogy**: Cloud cost is a household with a stack of always-running utilities. FinOps is the family budget meeting: first you read every meter and label which room uses what (tagging/allocation), then you turn off lights in empty rooms and switch to a cheaper plan for predictable usage (rightsizing/commitments), and then you set up alerts so nobody leaves the AC on all month again (operate/anomaly detection).

**Mental model**: Cost is an engineering metric like latency or error rate — owned by the teams that create it, made visible in near-real-time, and continuously optimized. FinOps is not a finance team policing engineers; it's a shared loop where engineers see the cost of their choices and finance gets predictable forecasts.

**Why it matters**: Cloud spend is one of the largest variable costs in a tech company, and waste of 20-40% is common (idle dev environments, over-provisioned instances, on-demand pricing on 24/7 workloads, orphaned volumes/IPs). Small structural changes — committing to steady baseline, Spot for batch, deleting waste — routinely cut bills by a third without touching reliability.

**Key insight**: **The biggest savings come from organizational visibility, not clever discounts.** Until every dollar is tagged and owned, you can't rightsize or commit confidently. Allocation (Inform) precedes optimization — a team that sees its own bill optimizes itself far more effectively than any top-down mandate.

---

## 3. Core Principles

1. **Teams own their spend.** Cost is a first-class engineering metric, attributed via tags.
2. **Visibility before optimization.** Tag everything; allocate every dollar; show teams their bill.
3. **Match pricing to workload shape.** On-Demand for spiky, Spot for interruptible, Commitments for steady baseline.
4. **Eliminate waste first.** Idle, orphaned, and over-provisioned resources are free savings.
5. **Commit to the baseline, burst on-demand/spot.** Cover steady-state with Savings Plans/RIs; flex the rest.
6. **Automate governance.** Budgets, anomaly alerts, policy-as-code, scheduled shutdowns.
7. **Cross-functional collaboration.** Engineering + finance + product, continuously (the FinOps loop).

---

## 4. Types / Architectures / Strategies

### Pricing models compared

| Model | Discount | Commitment | Risk | Best for |
|-------|----------|-----------|------|----------|
| On-Demand | 0% (baseline) | None | None | Spiky/unpredictable, short-lived |
| Spot | Up to 90% | None | 2-min interruption | Batch, CI, stateless/fault-tolerant |
| Reserved Instances | ~40-72% | 1 or 3 yr, specific family | Lock-in to family/Region | Steady, known instance type |
| Savings Plans (Compute) | ~30-66% | 1 or 3 yr, $/hr | Spend commitment | Steady spend, flexible across families |
| Savings Plans (EC2 Instance) | ~up to 72% | 1 or 3 yr, family in Region | Less flexible than Compute SP | Stable EC2 family usage |

```mermaid
quadrantChart
    title Pricing models: discount depth vs commitment lock-in
    x-axis Low Commitment --> High Commitment
    y-axis Low Discount --> High Discount
    quadrant-1 Deep discount / locked in
    quadrant-2 Deep discount / flexible
    quadrant-3 Full flexibility / full price
    quadrant-4 Locked in / modest discount
    On-Demand: [0.05, 0.05] color: #56b6c2, stroke-color: #0097a7
    Spot: [0.15, 0.88] color: #e06c75, stroke-color: #c0392b
    Savings Plans: [0.55, 0.55] color: #98c379, stroke-color: #27ae60
    Reserved Instances: [0.85, 0.7] color: #e5c07b, stroke-color: #f39c12
```

The two axes explain why the cheapest options aren't free: Spot buys its up-to-90% discount with zero commitment but full interruption risk (top-left), while Reserved Instances/Savings Plans buy ~30-72% off by locking in spend for 1-3 years (top-right) — On-Demand pays full price for full flexibility (bottom-left).

**What the formula is telling you.** "A commitment discount is a prepayment, so the real question is not 'how big is the discount' but 'how many months must this thing keep running before the prepayment pays for itself'."

Everything in the table above reduces to one break-even identity: an all-upfront commitment at discount `d` for a term of `T` months costs `(1 - d) x T` months' worth of On-Demand. That product is the break-even point in months.

| Symbol | What it is |
|--------|------------|
| `d` | Discount fraction off On-Demand (0.40 for ~40% off, 0.72 for ~72% off) |
| `T` | Commitment term in months (12 for 1-year, 36 for 3-year) |
| `(1 - d)` | The fraction of On-Demand price you still pay — the "effective rate" |
| `(1 - d) x T` | Break-even: months of On-Demand the prepayment is worth |
| `T - (1 - d) x T` | Free months — the payoff if the workload survives the whole term |

**Walk one example.** Compare the two ends of the commitment ladder, normalizing On-Demand to 1.0 month-unit:

```
  option              d      T      effective   break-even        free months if
                                    rate        (1-d) x T         term completes

  1-yr RI, 40% off   0.40   12 mo    0.60       0.60 x 12 = 7.2   12 - 7.2  =  4.8
  1-yr SP, 30% off   0.30   12 mo    0.70       0.70 x 12 = 8.4   12 - 8.4  =  3.6
  3-yr SP, 66% off   0.66   36 mo    0.34       0.34 x 36 = 12.2  36 - 12.2 = 23.8
  3-yr RI, 72% off   0.72   36 mo    0.28       0.28 x 36 = 10.1  36 - 10.1 = 25.9
```

The 3-year, 72%-off commitment breaks even at month 10.1 of a 36-month term — after that, roughly 26 months run effectively free. But that is also exactly the trap: cancel or refactor at month 8 and you have paid more than you consumed. The 1-year 40% option breaks even at 7.2 months, so it forgives a mid-year architecture change that the 3-year option would not.

**Why Spot has no break-even row.** Spot's discount costs no prepayment at all — it is paid for in interruption risk instead of dollars, which is why it sits at the far left of the quadrant chart above. There is nothing to amortize, so a Spot workload can be abandoned tomorrow at zero sunk cost.

### Cross-cloud commitment mapping

| Concept | AWS | GCP | Azure |
|---------|-----|-----|-------|
| Reserved capacity | Reserved Instances | Committed Use Discounts (CUD) | Reserved VM Instances |
| Spend commitment | Savings Plans | Spend-based CUD | Savings Plans for compute |
| Spare capacity | Spot Instances | Spot VMs / Preemptible | Spot VMs |
| Cost explorer | Cost Explorer | Cost Management / BigQuery billing export | Cost Management + Billing |
| Budgets/alerts | AWS Budgets | Budgets & Alerts | Budgets |

### Waste-elimination targets

| Waste | Detection | Fix |
|-------|-----------|-----|
| Over-provisioned instances | CPU/mem < 40% sustained | Rightsize down / Graviton |
| Idle dev/test environments | No traffic off-hours | Scheduled shutdown (nights/weekends) |
| Orphaned EBS volumes | Unattached | Delete / snapshot then delete |
| Unused public IPv4 / Elastic IPs | Not associated, or attached to something idle | Release them — every public IPv4 address is billed $0.005/hr whether attached or not |
| Old snapshots | Age > retention | Lifecycle delete |
| Idle load balancers / NAT | Low traffic | Consolidate / remove |
| Over-broad NAT egress | S3/DDB via NAT | VPC Endpoints (free) |

### Commitment strategy (layered)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ri(["Reserved Instances<br/>steady 24/7 baseline"]) --> sp(["Savings Plans<br/>flexible mid-layer"])
    sp --> od(["On-Demand / Spot<br/>variable peak, burst"])

    class ri base
    class sp train
    class od req
```

Cover the stable baseline with the cheapest commitment; flex the top.

---

## 5. Architecture Diagrams

**FinOps lifecycle (continuous loop)**

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    state "Inform<br/>visibility · allocation · showback" as Inform
    state "Optimize<br/>rightsize · commit · kill waste" as Optimize
    state "Operate<br/>govern · automate · alert" as Operate

    [*] --> Inform
    Inform --> Optimize
    Optimize --> Operate
    Operate --> Inform: feedback loop

    class Inform req
    class Optimize mathOp
    class Operate train
```

The FinOps Foundation's three phases run as a continuous loop, not a one-time project: Inform's visibility feeds Optimize's actions, which feed Operate's governance, which feeds back into Inform.

**Tag-driven cost allocation**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    res(["Resources"]) -->|"tags: team, env,<br/>product, cost-center"| ce("Cost Explorer")
    ce -->|"grouped by tag"| sb(["Showback report<br/>per team"])
    ce -.->|"untagged spend"| un(["Unallocated bucket<br/>(minimize this)"])

    class res io
    class ce mathOp
    class sb train
    class un lossN
```

Every resource's tags flow into Cost Explorer, which groups tagged spend into a per-team showback report; anything untagged drops into the unallocated bucket that FinOps practice tries to shrink to zero.

**Spot + On-Demand mixed fleet (resilient + cheap)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    asg{"Auto Scaling Group<br/>/ Karpenter"} -->|"70%"| spot("Spot<br/>up to 90% off, interruptible")
    asg -->|"30%"| ondemand("On-Demand<br/>guaranteed baseline")
    spot -.->|"drains on<br/>2-min notice"| lb(["Queue / Load Balancer"])
    ondemand --> lb

    class asg mathOp
    class spot mathOp
    class ondemand train
    class lb base
```

The Auto Scaling Group (or Karpenter) splits capacity 70/30 between Spot and On-Demand; a queue or load balancer in front absorbs the 2-minute Spot reclaim as a graceful retry, not an outage.

**In plain terms.** "The fleet's price is just a weighted average of the two lanes, so a 70/30 split does not give you 70% of Spot's discount — it gives you a blended rate that is dragged upward by the On-Demand third you kept for safety."

| Symbol | What it is |
|--------|------------|
| `f_spot` | Fraction of the fleet on Spot capacity (0.70 in the diagram) |
| `f_od` | Fraction held on On-Demand as guaranteed baseline (`1 - f_spot` = 0.30) |
| Spot discount | How far below On-Demand Spot actually clears, varies by instance and Region |
| Blended rate | `f_spot x (1 - discount) + f_od x 1.0`, expressed as a multiple of On-Demand |
| Fleet savings | `1 - blended_rate` |

**Walk one example.** Price a 100-instance fleet where On-Demand is normalized to $1.00/instance-hour:

```
  best case, Spot clears at 90% off  ->  Spot rate = 0.10
    blended = 0.70 x 0.10 + 0.30 x 1.00 = 0.070 + 0.300 = 0.370
    fleet savings = 1 - 0.370 = 63.0%

  typical, Spot clears at 70% off    ->  Spot rate = 0.30
    blended = 0.70 x 0.30 + 0.30 x 1.00 = 0.210 + 0.300 = 0.510
    fleet savings = 1 - 0.510 = 49.0%

  100 instances x 730 hours/month at $1.00/hr On-Demand = $73,000/mo
    at 0.370 blended  ->  $27,010/mo    at 0.510 blended  ->  $37,230/mo
```

Note the gap between the headline and the outcome: "up to 90% off" becomes 63% at the fleet level, and a more realistic 70%-off Spot market lands at 49%. The 30% On-Demand slice alone sets a hard floor — no matter how cheap Spot goes, this fleet can never beat `1 - 0.30 = 70%` savings, because that third is always paid at full price.

**Why keep the On-Demand 30% at all.** It is insurance against a correlated reclaim: if the whole Spot pool for that instance type is withdrawn at once, the 30% On-Demand slice keeps serving while replacement capacity is found. Setting `f_od = 0` buys another 27 points of savings in the best case (90% instead of 63%) and converts a capacity crunch into an outage.

---

## 6. How It Works — Detailed Mechanics

### Enforced tagging via policy (AWS Organizations Tag Policy / SCP)

```json
{
  "tags": {
    "team":    { "tag_key": {"@@assign": "team"},    "enforced_for": {"@@assign": ["ec2:instance", "s3:bucket"]} },
    "env":     { "tag_key": {"@@assign": "env"} },
    "cost-center": { "tag_key": {"@@assign": "cost-center"} }
  }
}
```

```hcl
# Terraform: default tags applied to every resource in the provider (no resource forgotten)
provider "aws" {
  default_tags {
    tags = {
      team        = "orders"
      env         = "prod"
      cost-center = "CC-1042"
      managed-by  = "terraform"
    }
  }
}
```

With `enforced_for`, the tag policy blocks a request that sets a tag with the wrong case or a value outside its list. It lets a request with no tags through. To block that one, use an SCP that denies the create call when `aws:RequestTag/team` is missing.

### Rightsizing decision (utilization-driven)

```python
# Pull CloudWatch utilization; flag instances < 40% sustained CPU as rightsizing candidates
def rightsize(instance, p95_cpu, p95_mem):
    if p95_cpu < 15 and p95_mem < 20:
        return "STOP_OR_SCHEDULE"  # idle: schedule off-hours shutdown or terminate
    if p95_cpu < 40 and p95_mem < 50:
        return "DOWNSIZE"          # e.g., m6i.2xlarge -> m6i.xlarge (~50% cost)
    return "OK"
# Also consider Graviton (arm64): ~20% cheaper at equal/better perf for many workloads
```

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["Instance metrics<br/>p95 CPU, p95 mem"]) --> chk1{"p95 CPU under 15%<br/>and mem under 20%?"}
    chk1 -->|"yes"| stop(["Stop or schedule<br/>idle: shutdown or terminate"])
    chk1 -->|"no"| chk2{"p95 CPU under 40%<br/>and mem under 50%?"}
    chk2 -->|"yes"| down(["Downsize<br/>e.g. 2xlarge to xlarge,<br/>~50% cost"])
    chk2 -->|"no"| ok(["OK<br/>no change"])

    class start io
    class chk1 mathOp
    class chk2 mathOp
    class down train
    class stop mathOp
    class ok frozen
```

The checks run in order and return on first match: STOP_OR_SCHEDULE's narrow idle band (under 15%/20%) is tested before DOWNSIZE's wider band (under 40%/50%), because every idle instance is also inside the wider band. Only an instance outside both bands gets OK.

**The idea behind it.** "Instance families price roughly linearly in size, so dropping one size halves the bill and doubles the utilization percentage — which is why the 40% threshold exists: below it, one step down still leaves the CPU under 80%."

| Symbol | What it is |
|--------|------------|
| `p95_cpu` | The CPU level the instance stays under 95% of the time over the observation window |
| `p95_mem` | Same percentile for memory — checked too, since memory often binds before CPU |
| 40% / 50% | DOWNSIZE thresholds; one size down roughly doubles utilization, landing under 80% CPU and 100% memory, so check the memory result before you downsize |
| 15% / 20% | Idle thresholds; two sizes down would still leave it under 60% CPU and 80% memory, so ask first if it has to run at all |
| Size step | One family step (2xlarge to xlarge) halves vCPU, RAM, and price |

**Walk one example.** Track what a downsize does to both the bill and the utilization headroom:

```
  m6i.2xlarge, 8 vCPU, normalized price 1.00
    observed p95 CPU = 32%   p95 mem = 44%     -> both under 40 / 50 -> DOWNSIZE

  step down to m6i.xlarge, 4 vCPU, price 0.50
    the same absolute work now runs on half the cores:
      new p95 CPU  = 32% x 2 = 64%   (headroom left: 36 points)
      new p95 mem  = 44% x 2 = 88%   (headroom left: 12 points -> memory binds first)
    cost change = 0.50 / 1.00 -> 50% saved on this instance

  why 40% and not 50%: an instance at p95 CPU 48% would land at 96% after one step
                       down, leaving no burst headroom at all

  fleet effect: 30 instances rightsized at ~30% average saving on a $240k/mo bill
                where those instances are $60k/mo  ->  0.30 x 60,000 = $18,000/mo
```

The memory column is what stops this being a pure CPU decision. In the walk above, CPU had 36 points of slack after the downsize but memory only 12 — so a workload with a slow memory leak or a larger cache would OOM long before CPU became the constraint. That is why the rule requires *both* p95 CPU under 40% *and* p95 memory under 50%, not either one.

### Spot with graceful interruption handling

```yaml
# Kubernetes: handle the 2-min Spot interruption notice (drain pods before reclaim)
apiVersion: apps/v1
kind: Deployment
spec:
  template:
    spec:
      terminationGracePeriodSeconds: 90   # < 120s Spot warning -> graceful shutdown
      nodeSelector: { karpenter.sh/capacity-type: spot }
# Node Termination Handler cordons+drains the node on the interruption signal,
# rescheduling pods onto other Spot/On-Demand capacity -> no dropped requests.
```

### Savings Plan / RI coverage analysis

```text
Look at the steady 24/7 baseline (the floor of your usage graph over 30 days):
  - that floor is "always on" -> cover with a 1- or 3-yr Compute Savings Plan / RI
  - example: $10k/mo steady compute, 3-yr Compute SP at ~50% off -> ~$5k/mo, save $60k/yr
Target coverage 70-90% of baseline (not 100%): leave headroom for variability so you
don't over-commit and pay for unused commitment. Track utilization & coverage monthly.
```

**What it means.** "A Savings Plan is a floor, not a discount card: you pay the committed dollars whether or not you use them, so committing above your true baseline converts savings back into waste."

| Symbol | What it is |
|--------|------------|
| Baseline | The floor of the 30-day usage graph, in On-Demand-equivalent dollars per month |
| Coverage target | Fraction of that baseline you commit to (70-90%, not 100%) |
| Commitment | `baseline x coverage x (1 - discount)` — the dollars billed every month regardless |
| Covered usage | `commitment / (1 - discount)` — how much On-Demand-equivalent it absorbs |
| Utilization | Fraction of the commitment actually consumed; below 100% means paid-for idle |

**Walk one example.** A $10,000/month On-Demand-equivalent baseline with a Savings Plan at 50% off, tested against the scenario the module warns about — usage shrinking 30% after a refactor:

```
  coverage   commitment            covers up to    usage holds at $10k   usage drops to $7k
             10k x cov x 0.5       commit / 0.5    total bill            total bill

   100%      10,000x1.0x0.5=5,000    $10,000        5,000  (save 5,000)   5,000  (floor hit)
    80%      10,000x0.8x0.5=4,000    $ 8,000        4,000 + 2,000 OD      4,000  (floor hit)
                                                    = 6,000               waste 500
    70%      10,000x0.7x0.5=3,500    $ 7,000        3,500 + 3,000 OD      3,500  (exact fit)
                                                    = 6,500               waste 0

  the 100% row after the drop: you owe 5,000 but consumed only 7,000 x 0.5 = 3,500
    of value  ->  5,000 - 3,500 = 1,500/mo paid for nothing = $18,000/yr burned
    utilization = 3,500 / 5,000 = 70%
```

The 100% row looks best while usage holds — it saves $5,000/month against $3,500 for the 70% row. But it burns the most money after the drop, $1,500/month against $500/month for the 80% row, and on a 3-year term that runs for the rest of the commitment. The 70% row saves less in the good case and nothing is wasted in the bad one, which is the whole argument for under-committing.

<!-- clip usage-drops-and-the-commitment-keeps-billing -->

**Why the sample says "save $60k/yr".** The `$10k/mo steady compute at ~50% off` line is the 100%-coverage case with usage assumed flat: `$10,000 - $5,000 = $5,000` saved per month, and `$5,000 x 12 = $60,000` per year. That number is only real if the baseline genuinely holds for the full term — which is exactly the assumption the 70-90% coverage rule refuses to make.

### Scheduled shutdown of non-prod (free savings)

```bash
# Stop dev/staging instances nights + weekends: ~108 of 168 weekly hours off = ~64% savings
# EventBridge cron -> Lambda -> stop tagged env=dev instances at 19:00, start at 07:00 weekdays
aws ec2 stop-instances --instance-ids $(aws ec2 describe-instances \
  --filters "Name=tag:env,Values=dev" "Name=instance-state-name,Values=running" \
  --query "Reservations[].Instances[].InstanceId" --output text)
```

**Put simply.** "A week has 168 hours and you are billed for every one an instance is running, so the savings percentage is nothing more than the share of the week you leave it switched off."

| Symbol | What it is |
|--------|------------|
| 168 | Hours in a week — `7 x 24`, the denominator of every schedule calculation |
| `on_hours` | Hours per week the schedule leaves the instance running |
| `off_hours` | `168 - on_hours`, the hours you are not billed for compute |
| Savings | `(168 - on_hours) / 168` — for hourly-billed compute only |
| `env=dev` filter | Restricts the stop to tagged non-prod, so the same cron never touches prod |

**Walk one example.** Price the common schedules against a 24/7 instance:

```
  schedule                        on_hours              off_hours   savings

  24x7, always on                 7 x 24     = 168        0          0.0%
  weekdays 07:00-19:00 (12x5)     5 x 12     =  60      108         64.3%
  weekdays 09:00-19:00 (10x5)     5 x 10     =  50      118         70.2%
  weekdays 09:00-17:00 ( 8x5)     5 x  8     =  40      128         76.2%

  check on the module's cron: stop 19:00, start 07:00 weekdays, off all weekend
    on  = 5 days x 12h = 60 hours
    off = 168 - 60     = 108 hours   ->  108 / 168 = 0.6429 = ~64%

  on a $20,000/mo dev+staging footprint:
    12x5 -> 20,000 x 0.643 = $12,860/mo saved
     8x5 -> 20,000 x 0.762 = $15,240/mo saved  (a further $2,380/mo)
```

**What this does not save.** The formula covers hourly compute only. EBS volumes attached to a stopped instance keep billing, as do Elastic IPs, snapshots, and NAT gateways — which is why the waste table lists those separately. A team that schedules shutdowns and then wonders why the dev bill fell by 40% rather than 64% is usually paying for storage that never stopped.

### Budgets + anomaly detection

```hcl
resource "aws_budgets_budget" "team_orders" {
  name         = "orders-monthly"
  budget_type  = "COST"
  limit_amount = "12000"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"
  cost_filter {                                    # per-team budget
    name   = "TagKeyValue"
    values = ["user:team$orders"]
  }
  notification {
    comparison_operator = "GREATER_THAN"
    threshold           = 80          # alert at 80% of budget
    threshold_type      = "PERCENTAGE"
    notification_type   = "ACTUAL"
    subscriber_email_addresses = ["orders-oncall@example.com"]
  }
}
```

---

## 7. Real-World Examples

- **Airbnb / Lyft / Pinterest** publicly described large savings from a mix of Spot for batch/data workloads, Graviton migration, and rightsizing — often double-digit-percent reductions on multi-million-dollar bills.
- **Spot for CI and data pipelines**: teams run CI runners and Spark/EMR jobs on Spot at up to 90% off, designed to tolerate interruption (retry the job), turning compute into a near-commodity.
- **Scheduled non-prod shutdown**: many organizations stop all dev/staging environments outside business hours, cutting those environments' compute cost by ~70-76% with zero impact (nobody's working at 3am).
- **FinOps team + showback**: companies stand up a FinOps function that publishes a monthly per-team cost dashboard (showback); teams that suddenly see their own spend voluntarily delete idle resources and rightsize, often the single highest-ROI intervention.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Pricing for baseline | On-Demand (flexible) | RI/Savings Plan (cheaper, locked) | Flexibility vs ~30-72% savings |
| Commitment type | Reserved Instances | Savings Plans | Lowest price (specific) vs flexibility |
| Commitment term | 1-year | 3-year | Less lock-in vs deeper discount |
| Coverage target | 100% baseline | 70-90% baseline | Max discount vs over-commit risk |
| Interruptible compute | Spot (90% off) | On-Demand | Cost vs reliability/complexity |
| Cost reporting | Showback (visibility) | Chargeback (billed back) | Awareness vs accountability/friction |
| Architecture | Cheapest instance | Graviton/serverless | Migration effort vs sustained savings |

---

## 9. When to Use / When NOT to Use

**Adopt FinOps practices when:** your cloud bill is material and growing, multiple teams share accounts, spend is hard to attribute, or finance and engineering are misaligned on cost. **Use Spot when:** workloads are fault-tolerant and interruptible (batch, CI, stateless behind a queue). **Use Reserved/Savings Plans when:** you have a stable 24/7 baseline you're confident will persist for 1-3 years. **Use scheduled shutdown when:** non-prod environments sit idle off-hours.

**Reconsider when:** the workload is too small for the overhead of a FinOps function (a tiny startup just needs basic budgets and tagging, not a team); committing before you understand your baseline risks paying for unused commitments; or putting stateful/latency-critical production on Spot, where a 2-minute reclaim causes outages. Don't over-commit (100% coverage) on volatile usage, and don't let cost optimization compromise reliability — the goal is value, not the smallest bill.

---

## 10. Common Pitfalls

**Pitfall 1 — Untagged resources making cost unallocatable.**

```hcl
# BROKEN: resources with no cost tags -> spend lands in "unallocated", nobody owns it
resource "aws_instance" "worker" {
  ami           = "ami-123"
  instance_type = "m6i.2xlarge"
  # no tags -> can't attribute to a team/product; can't build showback or budgets
}
```

```hcl
# FIX: provider default_tags put the tags on, an SCP denies creation without them
provider "aws" {
  default_tags {
    tags = { team = "data", env = "prod", cost-center = "CC-2001", managed-by = "terraform" }
  }
}
resource "aws_instance" "worker" {
  ami           = "ami-123"
  instance_type = "m6i.2xlarge"   # also: is 2xlarge justified? rightsize from utilization
}
# A tag policy checks the case and the values of tags. It does not block a resource with no tags:
# for that, use an SCP that denies ec2:RunInstances when the request has no team tag.
```

**Pitfall 2 — Over-committing Reserved Instances/Savings Plans.** Buying 3-year RIs for 100% of current usage, then refactoring or shrinking — you pay for unused commitments. FIX: cover only the stable 70-90% baseline, prefer flexible Compute Savings Plans, and stagger 1-year commitments while usage is still evolving.

**Pitfall 3 — Putting stateful production on Spot.** A database or stateful service on Spot gets reclaimed with 2 minutes' notice and goes down. FIX: Spot only for fault-tolerant/interruptible workloads with graceful drain (Node Termination Handler) and a mixed fleet (e.g., 70% Spot / 30% On-Demand) behind a queue or load balancer.

**Pitfall 4 — No anomaly detection, discovering overspend at month-end.** A misconfigured job or runaway autoscaler can 10x a bill silently. FIX: enable AWS Cost Anomaly Detection and per-team Budgets with 80% alerts, so spikes surface in hours, not at the invoice.

---

## 11. Technologies & Tools

| Tool/Service | Purpose |
|--------------|---------|
| AWS Cost Explorer / Cost Anomaly Detection | Visibility, trends, anomaly alerts |
| AWS Budgets / GCP Budgets / Azure Budgets | Per-team budgets and alerts |
| AWS Compute Optimizer / Trusted Advisor | Rightsizing and waste recommendations |
| Cost allocation tags / Organizations Tag Policy | Attribution and enforcement |
| Savings Plans / RIs / CUDs | Commitment discounts |
| Spot / Karpenter / Spot Fleet | Interruptible discounted compute |
| Kubecost / OpenCost | Kubernetes cost allocation ([kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md)) |
| Tanzu CloudHealth / IBM Cloudability / Infracost | Third-party FinOps + IaC cost estimates |
| FOCUS | Open cost-and-usage schema; normalizes AWS/Azure/GCP/SaaS billing exports into one table |
| BigQuery / Athena billing export | Detailed cost analysis |

---

## 12. Interview Questions with Answers

**Q: What is FinOps and what are its three lifecycle phases?**
**Short:** FinOps is a cross-functional model cycling through Inform (visibility/allocation), Optimize (rightsizing, waste, discounts), and Operate (governance, automation) to maximize cloud value.
FinOps is a cross-functional operating model — engineering, finance, and product together — for managing cloud cost as a continuous discipline that maximizes business value, not just minimizes spend. Its lifecycle is Inform (visibility and cost allocation via tagging, showback, budgets), Optimize (rightsizing, eliminating waste, applying commitment discounts), and Operate (governance, automation, anomaly detection, culture). The loop is iterative — you continuously inform, optimize, and operate as usage and the business evolve.

**Q: Compare On-Demand, Spot, Reserved Instances, and Savings Plans.**
**Short:** On-Demand costs the most with no commitment, Spot saves up to 90% but can be reclaimed with 2 minutes' notice, RIs commit to a family for 1-3 years, and Savings Plans commit to $/hour more flexibly.
On-Demand is pay-per-use with no commitment at the highest unit price, for spiky/unpredictable workloads. Spot uses spare capacity at up to 90% off but can be reclaimed with a 2-minute warning, so it's for fault-tolerant, interruptible workloads. Reserved Instances commit to a specific instance family/Region for 1 or 3 years for ~40-72% off, while Savings Plans commit to a $/hour spend for ~30-66% off with more flexibility across families/Regions. The strategy is to cover the steady baseline with commitments, burst on On-Demand, and run interruptible work on Spot.

**Q: Why is tagging the foundation of cost optimization?**
**Short:** Untagged resources pool into an unowned bucket, making cost attribution, rightsizing, and chargeback impossible until every resource carries team, product, and cost-center tags.
Because you can't optimize what you can't attribute — until every resource is tagged with team/product/environment/cost-center, spend pools into an "unallocated" bucket that no one owns, making rightsizing and chargeback impossible. Tags enable cost allocation reports, per-team budgets, and showback that drives teams to self-optimize. Put the tags on with provider default tags, keep keys and values consistent with an Organizations tag policy, and deny creation without the required tags with an SCP.

**Q: What's the difference between showback and chargeback?**
**Short:** Showback reports cost to teams for visibility without moving money, while chargeback actually bills those costs back to a team's budget, creating harder accountability but more friction.
Showback reports each team or product its cloud cost for visibility and accountability without moving money, while chargeback actually bills those costs back to the team's budget or P&L. Showback is lower-friction and often enough to change behavior (teams optimize once they see their bill), whereas chargeback creates harder financial accountability but more organizational friction and disputes. Many organizations start with showback and graduate to chargeback as the FinOps practice matures.

**Q: How do you decide what to put on Spot instances?**
**Short:** Put fault-tolerant, interruptible, stateless workloads like batch jobs and CI runners on Spot, never stateful services or latency-critical databases, since reclamation causes outages for the latter.
Put fault-tolerant, interruptible, stateless workloads on Spot — batch jobs, CI runners, data pipelines, and stateless web behind a queue or load balancer — where a 2-minute reclaim can be absorbed by rescheduling or retrying. Never put stateful services or latency-critical databases on Spot, since reclamation causes outages. Use a mixed fleet (e.g., 70% Spot / 30% On-Demand) with a Node Termination Handler to drain gracefully on the interruption notice.

**Q: How do you avoid over-committing with Reserved Instances or Savings Plans?**
**Short:** Commit only to the stable 70-90% baseline, prefer flexible Compute Savings Plans over family-specific RIs, and stagger shorter terms so a later refactor can't strand the commitment.
Commit only to the stable 24/7 baseline (typically 70-90% of it, not 100%), prefer flexible Compute Savings Plans over family-specific RIs while your architecture is still evolving, and consider staggering 1-year terms instead of locking 3 years on uncertain usage. Track commitment utilization and coverage monthly. The risk is paying for commitments you no longer use after a refactor or downsizing, so leave headroom for change.

**Q: What are the biggest sources of cloud waste and how do you eliminate them?**
**Short:** Over-provisioned instances, idle 24/7 non-prod, orphaned volumes and IPs, old snapshots, and NAT-routed traffic that could use free VPC endpoints are the biggest waste, all fixable with no reliability tradeoff.
Over-provisioned instances (CPU/memory under ~40% — rightsize down or move to Graviton), idle non-prod environments (schedule off-hours shutdown for ~70-76% savings), orphaned EBS volumes and unattached Elastic IPs (delete/release), old snapshots (lifecycle expiry), and S3/DynamoDB traffic routed through NAT instead of free VPC endpoints. Detection comes from utilization metrics and tools like Compute Optimizer/Trusted Advisor. Eliminating waste is the highest-ROI first step because it requires no commitment and no reliability tradeoff.

**Q: How does rightsizing work and how much can it save?**
**Short:** Rightsizing compares sustained p95 utilization against provisioned size and recommends a smaller instance when utilization stays low, commonly cutting 20-40% per resource.
Rightsizing compares an instance's actual sustained utilization (e.g., p95 CPU/memory over 30 days) against its provisioned size and recommends a smaller instance or family when utilization is consistently low, commonly cutting 20-40% per right-sized resource. Tools like AWS Compute Optimizer surface candidates automatically. Combine it with Graviton (arm64) migration, which often gives ~20% lower cost at equal or better performance for compatible workloads.

**Q: How do you catch cost overruns before the monthly invoice?**
**Short:** Cost anomaly detection alerts on unusual spend within hours, and per-team budgets with 80% threshold alerts turn a month-end surprise into a near-real-time signal.
Enable cost anomaly detection (AWS Cost Anomaly Detection or equivalent) to alert on unusual spend patterns within hours, and set per-team AWS Budgets with threshold alerts (e.g., at 80% of the monthly budget). Tie budgets to cost-allocation tags so each team is alerted on its own overspend. This shifts cost from a month-end surprise to a near-real-time signal engineers can act on immediately.

**Q: How do you allocate and optimize cost in a shared Kubernetes cluster?**
**Short:** Tools like Kubecost or OpenCost allocate cost by namespace or label using pod resource requests, enabling per-team showback plus request rightsizing and Spot-backed autoscaling.
A shared cluster mixes many teams' workloads on the same nodes, so node-level billing doesn't map to teams; tools like Kubecost or OpenCost allocate cost by namespace, label, or workload using pod resource requests/usage to produce per-team showback. Optimize by right-sizing pod requests/limits (over-requesting wastes node capacity), using cluster autoscaling/Karpenter with Spot for bin-packed efficiency, and scaling non-prod namespaces down off-hours. This brings the same tag-driven allocation and rightsizing discipline inside the cluster — see [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) and [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md).

**Q: What's the difference between enforcing tags with an SCP versus an AWS Organizations Tag Policy?**
**Short:** An SCP can hard-block untagged resource creation outright via a `Deny` condition, while a Tag Policy checks the case and values of tags and lets a resource with no tags through.
An SCP can block the creation of an untagged resource, while a Tag Policy only checks the tags that a request does carry. A `Deny` statement on `ec2:RunInstances` keyed on the `aws:RequestTag` condition stops an untagged instance from ever being created, whereas a Tag Policy defines the case of tag keys and the allowed values. It reports non-compliant tags, and with `enforced_for` it blocks a request that sets a wrong one, but a request with no tags passes. In practice, teams use Tag Policies to stop tag-value drift (`Team` vs `team` vs `TEAM` inconsistency) and layer an SCP on top where they need a hard gate that nothing untagged gets created at all. Both feed the same goal as the module's `default_tags` block: zero resources landing in the "unallocated" bucket.

**Q: Why do rightsizing decisions use p95 utilization instead of average CPU?**
**Short:** Average CPU hides bursty peaks, so an instance averaging 25% but spiking to 90% would be wrongly downsized on the mean, while p95 still captures near-peak behavior.
Average CPU hides bursty peak load, so sizing off it risks under-provisioning exactly when the instance is busiest. An instance averaging 25% CPU can still spike to 90% during a daily batch job or traffic peak; downsizing based on the average alone would leave it starved at the one moment it matters, while p95 (the value CPU stays under 95% of the time) captures that near-peak behavior and still discounts rare one-off spikes as noise. This is why the module's rightsizing check tests p95 CPU under 40% and p95 memory under 50% before recommending a downsize, rather than testing the mean. Percentile-based thresholds are standard practice precisely because mean-based sizing has caused real under-provisioning incidents after a seemingly safe downsize.

**Q: Mechanically, how does a workload detect and react to a Spot interruption within the 2-minute window?**
**Short:** AWS delivers the interruption warning about two minutes ahead via the Instance Metadata Service, and tooling like the Node Termination Handler cordons and drains the node before reclaim.
AWS delivers the interruption warning about two minutes before reclaiming the instance, via the Instance Metadata Service and an EventBridge event. Workload tooling polls or subscribes to that signal to start draining immediately; on Kubernetes, the Node Termination Handler watches for it and cordons plus drains the node, rescheduling pods onto other capacity. The pod spec's `terminationGracePeriodSeconds` — commonly set to about 90 seconds — must stay comfortably under the roughly 120-second warning so the pod finishes shutting down before reclaim actually happens. Set the grace period too close to 120 seconds and a slow shutdown hook can still get killed mid-drain, turning a graceful handoff into a dropped request.

**Q: What's the difference between Savings Plan "coverage" and "utilization," and what does a low value in each mean?**
**Short:** Coverage measures what percentage of usage a commitment covers, while utilization measures what percentage of the purchased commitment is used; low coverage wastes discount, low utilization wastes paid capacity.
Coverage measures what percentage of your actual usage is covered by a commitment, while utilization measures what percentage of the commitment you purchased is actually being used. Low coverage means you're leaving discount on the table — a lot of steady, predictable usage is still running at full On-Demand price because you haven't committed enough. Low utilization means the opposite problem: you bought more commitment than you're using, so you're paying for capacity that's sitting idle, typically because usage shrank after a refactor or the commitment was sized too aggressively. Track both monthly — the healthy target is high coverage and high utilization together, not just one of the two.

**Q: What is "unit economics" in FinOps, and why do teams track cost per request or per customer?**
**Short:** Unit economics ties spend to a business metric like cost per request or per customer, so a bill that grew because the customer base tripled can still show the platform got more efficient.
Unit economics ties cloud spend to a business metric — cost per request, per transaction, or per active customer — instead of tracking the raw bill in isolation. A raw bill going from $100k to $150k a month looks alarming, but if it happened because the customer base tripled, the cost per customer actually dropped, meaning the platform got more efficient even as total spend rose; without a unit metric that story is invisible and the raw number alone drives the wrong conversation. Computing it requires the same tag-driven cost allocation this module uses for showback, joined against a business metric (requests served, orders processed, active users) from application telemetry. Unit economics is what turns "our bill grew" into "our bill grew slower than our business," which is the practical definition of FinOps efficiency.

**Q: If you run non-prod on a 12-hours-a-day, 5-days-a-week schedule instead of nights-plus-weekends, what's the savings?**
**Short:** A 12-hours-a-day, weekdays-only schedule leaves an instance on 60 of 168 weekly hours for roughly 64% savings, while narrowing to 8 hours a day pushes it to roughly 76%.
A 12x5 schedule (on 12 hours a day, weekdays only) leaves the instance running 60 of the week's 168 hours, which works out to roughly 64% savings versus running it around the clock. That figure comes straight from `(168 - on_hours) / 168`: to push savings past ~70%, shrink the on-window further — an 8x5 schedule (8 hours a day, weekdays only) cuts on-hours to 40 and off-hours to 128, for roughly 76% savings — or keep a 12-hour weekday window but add full weekend-and-holiday stops on top of it. This is why sizing a shutdown schedule is a deliberate tradeoff and not a fixed number: a wider on-window saves less but tolerates people working odd hours, while a narrower one saves more but risks blocking someone's early start or late fix. Either way, the mechanism is the same EventBridge-cron-to-Lambda pattern used for stopping and starting tagged instances — pick the on-window to match your team's actual working hours, then verify the resulting percentage with the formula instead of assuming a round number.

---

## 13. Best Practices

- **Tag everything** and enforce it (default tags + tag policy + SCP); drive "unallocated" spend toward zero.
- **Inform before optimize**: stand up showback dashboards so teams see and own their cost.
- **Cover the stable baseline** with Savings Plans/RIs (70-90% coverage), burst on On-Demand, batch on Spot.
- **Eliminate waste first**: rightsize, delete orphaned volumes/IPs, schedule non-prod shutdowns, use VPC endpoints.
- **Migrate to Graviton/serverless** where workloads fit for sustained savings.
- **Automate governance**: budgets with 80% alerts, anomaly detection, policy-as-code ([policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md)).
- **Estimate cost in CI** (Infracost on Terraform PRs) so cost is visible before merge ([infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md)).
- **Optimize for value, not the smallest bill** — never trade away required reliability.

---

## 14. Case Study

### Scenario: A scale-up's cloud bill tripled in a year with no one accountable

A scale-up's AWS bill grew from $80k to $240k/month in a year. Nobody could say which team or product drove the increase — most resources were untagged. Everything ran On-Demand, including a steady 24/7 baseline; dev environments ran around the clock; data jobs ran on expensive On-Demand instances; and a runaway autoscaler had quietly added $30k/month that surfaced only at the next invoice.

```text
BROKEN:
  - ~60% of resources untagged -> spend "unallocated", no team accountability
  - 100% On-Demand, including a stable 24/7 baseline (~$120k/mo of always-on compute)
  - dev/staging running 24/7 (used ~40 of 168 weekly hours)
  - Spark jobs on On-Demand (could tolerate interruption)
  - no budgets/anomaly detection -> $30k/mo overrun found at month-end
```

```hcl
# FIX (Inform): enforce tags everywhere + per-team budgets with anomaly alerts
provider "aws" {
  default_tags {
    tags = { team = var.team, env = var.env, cost-center = var.cc }
  }
}

resource "aws_budgets_budget" "per_team" {
  for_each     = toset(["orders", "data", "platform"])
  name         = "${each.key}-monthly"
  budget_type  = "COST"
  limit_amount = var.limits[each.key]
  limit_unit   = "USD"
  time_unit    = "MONTHLY"
  cost_filter {
    name   = "TagKeyValue"
    values = ["user:team${"$"}${each.key}"]   # sends user:team$orders
  }
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alerts[each.key]]
  }
}
```

```text
# FIX (Optimize):
  - cover 80% of the ~$120k/mo steady baseline with a 1-yr Compute Savings Plan (~30% off)
    -> 96k x 0.70 + 24k On-Demand = ~$91k/mo, saves ~$29k/mo
  - move Spark/EMR + CI to Spot (up to 90% off) with retry-on-interruption
  - scheduled shutdown of dev/staging nights+weekends -> ~76% off those envs
  - rightsize 30 over-provisioned instances (p95 CPU < 30%) -> ~30% off each
  - migrate suitable services to Graviton -> ~20% off
# FIX (Operate): Cost Anomaly Detection caught the runaway autoscaler in 3 hours, not 30 days
```

Within two quarters, the company turned cost into an owned engineering metric: tagging enabled a per-team showback dashboard, and once teams saw their own bills they voluntarily deleted idle resources. A Compute Savings Plan covered 80% of the steady baseline, Spot absorbed batch/CI, non-prod shut down off-hours, and rightsizing plus Graviton trimmed the rest. Anomaly detection turned month-end surprises into same-day alerts.

**Outcome:** the bill dropped from $240k to ~$150k/month (~37%) with no reliability impact, every dollar became attributable to a team, and the runaway-autoscaler class of incident now surfaces in hours. The decisive move was **Inform first** — visibility and ownership unlocked all the downstream optimization; the discounts and Spot were the easy part once teams could see and own their spend.

**Discussion questions:**
1. Why did the team start with tagging/showback (Inform) rather than immediately buying Savings Plans?
2. How do you size a Savings Plan commitment from a usage graph without over-committing?
3. Which workloads were safe to move to Spot, and what made them safe?

---

**Cross-references:** [capacity_and_quota_management](../capacity_and_quota_management/capacity_and_quota_management.md) (quota exhaustion, headroom and the cost of idle capacity), [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) (pricing models, instance families, Graviton, VPC endpoints), [cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md) (data-transfer/egress cost), [serverless_and_faas](../serverless_and_faas/serverless_and_faas.md) (per-invocation vs always-on cost), [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) (Kubecost, cluster autoscaling), [infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) (Infracost, tagging via IaC), [policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md) (tag/cost governance policies), [gcp_and_azure_essentials](../gcp_and_azure_essentials/gcp_and_azure_essentials.md) (CUDs, Spot VMs equivalents).
