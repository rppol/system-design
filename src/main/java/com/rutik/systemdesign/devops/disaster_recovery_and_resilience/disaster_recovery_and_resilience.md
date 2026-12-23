# Disaster Recovery and Resilience

> Phase 7 — DevSecOps & Reliability · Difficulty: Advanced

> **Version anchor (2026-11-25).** AWS facts this page relies on, checked against AWS documentation on this date: **S3 Replication Time Control** replicates most objects in seconds and its SLA commits to **99.9% of objects within 15 minutes** per month, paid in service credits below that; **Aurora Global Database** replicates to secondary Regions with latency **typically under a second**; **Route 53 health checks** run at a 30-second or 10-second request interval. The Salesforce/Hyperforce RTO is deliberately left unquantified (see the section CLAUDE.md).

---

## 1. Concept Overview

Disaster recovery (DR) is the set of policies, tooling, and tested procedures that restore a system to working order after a catastrophic event: a region outage, a corrupted database, a ransomware encryption sweep, or a botched deploy that wipes production data. Resilience is the broader discipline of designing systems that absorb failure gracefully — degrading instead of collapsing — so that most "disasters" never escalate into outages at all.

DR is governed by two numbers. **RTO (Recovery Time Objective)** is the maximum tolerable time to restore service: how long can you be down? **RPO (Recovery Point Objective)** is the maximum tolerable data loss measured in time: how many minutes of writes can you afford to lose? A bank ledger might demand RTO 60 seconds and RPO 0; an internal analytics dashboard might accept RTO 24 hours and RPO 24 hours. Every architectural and budget decision flows from these two targets.

AWS codifies four DR strategies that trade cost against RTO/RPO: **Backup & Restore** (cheapest, RTO hours, RPO hours), **Pilot Light** (RTO 10–30 min, RPO minutes), **Warm Standby** (RTO minutes, RPO seconds), and **Multi-Site Active/Active** (RTO seconds, RPO near zero, highest cost). The engineering job is to map each workload to the cheapest tier that still meets its business-mandated RTO/RPO — not to over-build active/active for a reporting service, nor under-build backup-restore for a payments ledger.

This module cross-references [backup_recovery_and_disaster_recovery](../../database/backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md) for database-level replication and PITR detail, and [cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md) for the DNS and CDN failover plumbing. Chaos engineering — deliberately injecting failure to validate resilience — is covered generically here and ties into the backend chaos-engineering practices.

---

## 2. Intuition

> **One-line analogy**: DR is the fire drill and the sprinkler system for your data — the sprinkler limits how much burns (RPO), the drill determines how fast everyone is back at their desks (RTO).

**Mental model**: Think of two stopwatches. One started the instant the last successful backup or replica write committed — that gap is your RPO, the data you have already lost. The other starts the moment disaster strikes and stops when service is restored — that span is your RTO. DR engineering is shrinking both stopwatches to the point the business will accept, and not one second further (because each second costs money).

**Why it matters**: Without a tested DR plan, "are we covered?" is answered by hope. Backups that have never been restored are not backups — they are untested assumptions. The 2017 GitLab incident lost 6 hours of production data precisely because five separate backup mechanisms had all silently failed; nobody had run a restore drill.

**Key insight**: **A backup you have never restored is a liability, not an asset.** RTO and RPO are not achieved by configuring replication — they are *proven* by game days that restore from cold and measure the wall-clock time. Untested DR has an effective RTO of infinity.

---

## 3. Core Principles

1. **RTO and RPO drive everything**. Pick them per-workload from business impact, then choose the cheapest DR tier that satisfies both. Never let the technology pick the targets.

2. **Test the recovery, not the backup**. A green backup job tells you bytes were written. Only a restore drill tells you the bytes are usable, the runbook is correct, and the RTO is real. Run drills quarterly at minimum.

3. **Isolate the blast radius**. A disaster in one region, account, or failure domain must not propagate to the recovery target. Store backups in a separate account/region with restricted delete permissions (immutable / object-lock) to survive ransomware and fat-finger deletes.

4. **Automate failover, gate failback**. Failover should be one button or fully automatic (Route53 health checks). Failback — returning to the primary — is riskier (data reconciliation) and should be a deliberate, reviewed action.

5. **Replication lag is your RPO floor**. Asynchronous replication means RPO equals the replication lag at the moment of failure. Synchronous replication gives RPO 0 but adds write latency and a cross-AZ/region availability coupling.

6. **Degrade, don't collapse**. Resilience patterns — circuit breakers, bulkheads, load shedding, graceful read-only modes — keep the system partially useful during failure, often avoiding a DR event entirely.

7. **Capacity must exist at failover time**. A warm standby with 10% capacity that must scale to 100% during a regional outage may hit cloud capacity limits exactly when every other tenant is also failing over. Pre-provision or reserve.

---

## 4. Types / Architectures / Strategies

The four AWS DR strategies, ordered by increasing cost and decreasing RTO/RPO:

- **Backup & Restore** — Periodic backups (RDS snapshots, S3, AMIs) replicated to the DR region. No standby infrastructure runs. On disaster, you provision everything from scratch (IaC) and restore data. RTO: hours (often 4–24h). RPO: hours (the backup interval). Cost: lowest — you pay only for stored snapshots (~$0.05/GB-month for EBS/RDS snapshots, ~$0.023/GB-month for S3 Standard, plus cross-region transfer).

- **Pilot Light** — A minimal always-on core in the DR region: the database is continuously replicated (RDS cross-region read replica or Aurora replica) but kept small; application servers are switched off (AMIs ready, ASGs at 0). On disaster, scale the ASGs up and promote the replica. RTO: 10–30 min. RPO: minutes (replication lag). Cost: pay for the replicated DB + storage, not compute.

- **Warm Standby** — A scaled-down but fully functional copy runs continuously in the DR region (e.g., 2 app servers instead of 20). It can serve traffic immediately, then auto-scale to full capacity. RTO: minutes. RPO: seconds (continuous async replication). Cost: moderate — you run real (if small) infrastructure 24/7.

- **Multi-Site Active/Active** — Full production capacity runs in 2+ regions simultaneously, both serving live traffic behind Route53 latency/weighted routing. Data replicates bidirectionally (Aurora Global Database, DynamoDB Global Tables). On region loss, Route53 drains the dead region; surviving regions absorb the load. RTO: seconds. RPO: near zero (Aurora Global DB RPO typically <1s). Cost: highest — 2× full footprint plus replication egress.

Plotting the four strategies by relative cost against recovery speed shows why the choice is a straight line, not a free lunch — there is no cheap-and-fast option in the top-left quadrant:

```mermaid
quadrantChart
    title DR Strategy: Cost vs Recovery Speed
    x-axis Low Cost --> High Cost
    y-axis Slow Recovery --> Fast Recovery
    quadrant-1 Fast but Expensive
    quadrant-2 Ideal Rare Zone
    quadrant-3 Cheap and Slow
    quadrant-4 Overpriced and Slow
    Backup and Restore: [0.12, 0.2]
    Pilot Light: [0.38, 0.42]
    Warm Standby: [0.62, 0.72]
    Active-Active: [0.90, 0.95]
```

Failover mechanisms layered on top:

- **DNS failover (Route53 health checks)**: health checks probe an endpoint every 30s (or 10s "fast" mode); after a configurable failure threshold (default 3), Route53 marks the record unhealthy and serves the failover record. End-to-end DNS failover completes in roughly 60–90s plus client TTL.
- **ALB / Target Group health checks**: intra-region, removes unhealthy targets in seconds.
- **Application-level failover**: client SDK retries to a secondary endpoint; fastest, no DNS propagation.

### Decoding RTO and RPO as arithmetic

Both numbers look like policy statements but are computed from mechanism, not chosen:

```
  RPO  =  replication lag             (continuous replication)
  RPO  =  backup interval             (periodic backups -- worst case)

  RTO  =  detection + decision + recovery + capacity restore     (serial sum)
```

**What the formula is telling you.** "RPO is set by whatever is *behind* — the gap between the last durable copy and now; RTO is set by whatever is *ahead* — every step you must walk through before traffic flows again." They are two independent budgets, and no amount of spending on one buys down the other.

| Symbol | What it is |
|--------|------------|
| Replication lag | Seconds the replica trails the writer; the data already lost if the writer dies now |
| Backup interval | Time between snapshots; with nightly backups the worst case is a full 24 h |
| Detection | Time to *notice*: health-check interval multiplied by the failure threshold |
| Capacity restore | Time to scale the standby to full size, which is part of RTO even after DNS moves |

**Walk one example.** The Route53 config and the failover timeline in §5, added up serially:

```
  DETECTION (Route53 health check)
    standard:  request_interval 30 s x failure_threshold 3   =   90 s
    fast:      request_interval 10 s x failure_threshold 3   =   30 s

  RTO chain for the warm-standby timeline in the sequence diagram above
    detect DNS failure                                       =   90 s
    promote Aurora replica to writer                         =   60 s
    scale ASG from 2 to 20 nodes (10x)                       =   30 s
    ------------------------------------------------------------------
    RTO total                                                =  180 s  =  3 min

  RPO for the same setup
    Aurora Global Database async lag                         =   <1 s

  compare: "DR = nightly RDS snapshots"
    RPO worst case = 24 h,  RPO average = 12 h,  RTO = provision + restore = hours
```

The 60 s for the promotion is an example value. A managed failover takes minutes (§6), so put in the time that your own drill measures.

Serial summing is the part teams get wrong. Cutting detection to 30s with fast health checks removes 60s from a 180s chain — a real 33% win — but it cannot get you below the 90s that promotion and scaling already cost. Whichever term dominates is the only one worth optimising, and it is rarely the one with the tunable knob.

One term is missing from that chain and it is the classic trap: **client DNS TTL**. Route53 deciding to serve the failover record does nothing for a client that cached the old answer. With the 3600s TTL from Pitfall 3, worst-case client recovery is `90 + 3600 = 3,690 s = 61.5 minutes` against a stated RTO of 3 minutes — a 20x overrun caused by a single line of config. This is why the fix uses an ALB alias with `evaluate_target_health`: an alias to a load balancer is answered with the load balancer's own TTL of 60 s. The term does not go away, but it shrinks to `90 + 60 = 150 s`, and the client has moved before the 180 s chain ends.

<!-- clip failover-waits-for-check-and-ttl -->

---

## 5. Architecture Diagrams

Warm standby with Route53 DNS failover and cross-region replication:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    R53@{ icon: "logos:aws-route53", form: "square", label: "Route53<br/>Failover DNS", pos: "b", h: 44 }

    subgraph USE1["us-east-1 (PRIMARY)"]
        direction TB
        ALB1@{ icon: "logos:aws-elb", form: "square", label: "ALB", pos: "b", h: 44 } --> ASG1("ASG 20 nodes<br/>full capacity")
        ASG1 --> AUR1@{ icon: "logos:aws-aurora", form: "square", label: "Aurora<br/>Primary Writer", pos: "b", h: 44 }
        S3_1@{ icon: "logos:aws-s3", form: "square", label: "S3 Bucket", pos: "b", h: 44 }
    end

    subgraph USW2["us-west-2 (DR / WARM)"]
        direction TB
        ALB2@{ icon: "logos:aws-elb", form: "square", label: "ALB", pos: "b", h: 44 } --> ASG2("ASG 2 nodes<br/>scaled-down, live")
        ASG2 --> AUR2@{ icon: "logos:aws-aurora", form: "square", label: "Aurora<br/>Replica (RO)", pos: "b", h: 44 }
        S3_2@{ icon: "logos:aws-s3", form: "square", label: "S3 DR Bucket", pos: "b", h: 44 }
    end

    R53 -->|"PRIMARY"| ALB1
    R53 -.->|"SECONDARY<br/>on fail"| ALB2
    AUR1 -.->|"async replica lag"| AUR2
    S3_1 -.->|"S3 CRR + RTC<br/>99.9% in 15 min"| S3_2

    class ASG1 train
    class ASG2 frozen
```

Failover timeline (warm standby):

```mermaid
sequenceDiagram
    participant R53 as Route53
    participant P as us-east-1 (Primary)
    participant RUN as Failover automation
    participant A as Aurora (us-west-2)
    participant ASG as ASG (us-west-2)

    Note over P: t=0s - region fails<br/>writer unreachable
    R53->>P: health check probe (every 30s)
    P--xR53: no response
    Note over R53: t=0-30s - probes fail
    Note over R53: t~90s - 3 consecutive failures
    R53-->>ASG: DNS answers now name the DR region
    P--xRUN: probe from us-west-2 fails
    RUN->>A: fail over the global cluster
    Note over A: promote replica to writer<br/>(~60s)
    RUN->>ASG: scale out
    Note over ASG: t~150s - scale 2 to 20 nodes<br/>(warm pool / pre-baked AMIs)
    Note over R53,ASG: t~180s - full capacity restored<br/>RTO ~3 min, RPO ~ replica lag (seconds)
```

Route53 changes only the DNS answer. Something else must promote the database and scale the servers: a runbook or an ARC Region switch plan (§11), started by a CloudWatch alarm in us-west-2 on a canary that tests the primary from there. An alarm always starts a plan in graceful mode, so set its Aurora step to failover: a switchover needs a healthy primary. Do not rely on the alarm of the Route53 health check here: its metrics exist only in us-east-1, the Region that failed, and its notification can come minutes late.

---

## 6. How It Works — Detailed Mechanics

**Aurora Global Database** is the backbone of low-RPO multi-region DR. A primary region holds the writer; up to 5 secondary regions hold read-only replicas. Replication uses a dedicated, purpose-built storage-layer replication (not binlog), achieving typical RPO <1s and cross-region replica lag under 1s. Recovery comes in three forms. A **switchover** (`switchover-global-cluster`) is the planned path: Aurora fully synchronizes the target secondary before promoting it, so RPO is 0 — this is also how you fail *back* after a real outage. A **managed failover** (`failover-global-cluster --allow-data-loss`) is the unplanned path: it promotes immediately without waiting for replication to catch up, so RPO is the lag at the instant of failure and RTO is typically a few minutes; Aurora attempts write-fencing on the old primary and re-attaches it as a secondary once the region recovers. A **manual failover** (detach the chosen secondary, then rebuild the topology) is the fallback when the clusters are on incompatible engine versions.

```hcl
# Aurora Global Database: primary in us-east-1, secondary in us-west-2
resource "aws_rds_global_cluster" "global" {
  global_cluster_identifier = "app-global"
  engine                    = "aurora-postgresql"
  engine_version            = "17.9"
}

resource "aws_rds_cluster" "primary" {
  provider                  = aws.use1
  cluster_identifier        = "app-primary"
  engine                    = "aurora-postgresql"
  global_cluster_identifier = aws_rds_global_cluster.global.id
  master_username           = "app"
  master_password           = var.db_password
  db_subnet_group_name      = aws_db_subnet_group.use1.name
}

resource "aws_rds_cluster" "secondary" {
  provider                  = aws.usw2
  cluster_identifier        = "app-secondary"
  engine                    = "aurora-postgresql"
  global_cluster_identifier = aws_rds_global_cluster.global.id
  db_subnet_group_name      = aws_db_subnet_group.usw2.name
  depends_on                = [aws_rds_cluster.primary]
}
```

**Route53 health-checked failover** swings DNS when the primary is down:

```hcl
resource "aws_route53_health_check" "primary" {
  fqdn              = "primary.app.example.com"
  port              = 443
  type              = "HTTPS"
  resource_path     = "/healthz"
  request_interval  = 30   # "30" standard, "10" for fast health checks
  failure_threshold = 3    # 3 x 30s ~ 90s to mark unhealthy
}

resource "aws_route53_record" "primary" {
  zone_id         = var.zone_id
  name            = "app.example.com"
  type            = "A"
  set_identifier  = "primary"
  health_check_id = aws_route53_health_check.primary.id
  failover_routing_policy { type = "PRIMARY" }
  alias {
    name                   = aws_lb.primary.dns_name
    zone_id                = aws_lb.primary.zone_id
    evaluate_target_health = true
  }
}

resource "aws_route53_record" "secondary" {
  zone_id        = var.zone_id
  name           = "app.example.com"
  type           = "A"
  set_identifier = "secondary"
  failover_routing_policy { type = "SECONDARY" }
  alias {
    name                   = aws_lb.dr.dns_name
    zone_id                = aws_lb.dr.zone_id
    evaluate_target_health = true
  }
}
```

**S3 Cross-Region Replication (CRR)** replicates objects asynchronously; with S3 Replication Time Control (RTC) AWS replicates most objects in seconds and commits, in the RTC SLA, to 99.9% of objects within 15 minutes per month (service credits below that). Enabling object lock on the destination protects against ransomware deletes.

**AWS Backup logically air-gapped vaults** (GA August 2024) are the managed answer to "the attacker has admin in the backup account too". A standard backup vault lives in your account, uses your KMS key, and is only as safe as that account's root and KMS key policies. A logically air-gapped vault differs in four ways: it is always locked with Vault Lock in **compliance mode** (no one, including root and AWS, can delete a recovery point before its retention ends), its minimum and maximum retention are set at creation (the minimum cannot be under 7 days), backups are stored in an AWS Backup service-owned account and encrypted by default with an **AWS-owned key** (a customer-managed key is optional), and the vault can be shared through **AWS RAM** with another account, even in another AWS Organization, which can restore directly from it. With **multi-party approval** (MPA) integration, a team of approvers can grant access to the vault even when the owning account is locked out or closed, for as long as the account's post-closure period lasts. The usual layout: the backup plan writes to a standard vault in each workload account and copies to a logically air-gapped vault in a central account in another Region, and a separate recovery account holds the RAM share and is where restore tests run.

```bash
aws backup create-logically-air-gapped-backup-vault \
  --backup-vault-name tier0-lag --min-retention-days 7 --max-retention-days 35
aws ram create-resource-share --name tier0-lag-restore \
  --resource-arns arn:aws:backup:us-west-2:111122223333:backup-vault:tier0-lag \
  --principals 444455556666          # the clean recovery account
```

**Zonal shift and zonal autoshift (Amazon Application Recovery Controller)** handle the failure one level below a Region: one impaired AZ, or a bad deploy that only hit one AZ. A **zonal shift** moves traffic for an opted-in resource away from one AZ to the other AZs in the same Region. Supported resources are Application and Network Load Balancers (cross-zone on or off), EKS clusters, and EC2 Auto Scaling groups. A shift is temporary: you set an expiry from 1 minute to 3 days (72 hours) and can extend it, and cancelling it sends traffic back. With **zonal autoshift**, you authorize AWS to start the shift itself when its internal telemetry sees an AZ impairment that could affect customers; it does not inspect your resources' health, so it can shift a resource that was not affected. Autoshift requires **practice runs**: ARC shifts each resource out of one AZ for about 30 minutes every week and reports `SUCCEEDED` or `FAILED` from an outcome alarm you supply, so you find out on a Tuesday afternoon, not during an outage, that two AZs cannot carry the load.

| Failure | Mechanism | Who triggers | Typical time to move traffic |
|---|---|---|---|
| One AZ impaired or one AZ's deploy bad | ARC zonal shift | You (console, CLI, runbook automation) | Minutes, bounded by DNS TTL and client connection reuse |
| One AZ impaired, AWS-detected | ARC zonal autoshift | AWS | Same, without a human |
| Whole Region impaired | Route 53 failover / ARC Region switch | Health checks or you | Minutes plus data-layer promotion |

Two rules make AZ evacuation work. Pre-scale: with 3 AZs, each must be sized for 150% of its normal share (about 67% utilization) so the remaining two can carry 100% of load, because zonal shift and autoshift do not wait for Auto Scaling, and capacity launched during an AZ event competes with every other customer doing the same.

<!-- clip zone-loss-spare-capacity -->

And watch connection reuse: a shift changes where new connections go, so long-lived keep-alive or gRPC connections to the shifted AZ keep flowing until they close; cap connection lifetime on clients and servers. A zonal shift also has no effect on a load balancer that is failing open because every target is unhealthy.

The same happens when a whole Region fails:

<!-- clip old-connection-stays-on-the-dead-region -->

**Failback** is the reverse: once the primary region recovers, you re-establish replication *back* into it (now as a secondary), let it catch up, then perform a planned, low-traffic-window failover to promote it again. Skipping the catch-up step risks split-brain and data loss.

The region lifecycle below makes the "gate failback" rule concrete: the happy path (green) resyncs and promotes deliberately, while skipping fencing on the primary's return falls into the split-brain danger path (red) instead:

```mermaid
stateDiagram-v2
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    [*] --> Healthy
    state "Primary Down" as PrimaryDown
    state "DR Active" as DRActive
    state "Split-Brain" as SplitBrain
    state "Resyncing Primary" as Resyncing
    state "Planned Failback" as PlannedFailback

    Healthy --> PrimaryDown: region outage<br/>writer unreachable
    PrimaryDown --> DRActive: Route53 fails over<br/>Aurora replica promoted
    DRActive --> SplitBrain: primary returns<br/>with no fencing (broken)
    DRActive --> Resyncing: primary recovers,<br/>replication re-armed
    Resyncing --> PlannedFailback: catch-up complete,<br/>low-traffic window
    PlannedFailback --> Healthy: promote primary,<br/>demote DR replica
    SplitBrain --> [*]: divergent writes,<br/>manual reconciliation

    class Healthy,PlannedFailback train
    class DRActive frozen
    class Resyncing mathOp
    class PrimaryDown,SplitBrain lossN
```

---

## 7. Real-World Examples

- **Netflix** runs active/active across 3 AWS regions. Their Chaos Kong exercise deliberately fails an entire region; Route53 and Zuul reroute traffic so members never notice. Project Nimble cut region evacuation from roughly 50 minutes to about 7, by keeping a hot-standby instance pool per microservice that is injected into the clusters at failover time. They rehearse the evacuation monthly rather than annually.

- **GitLab (2017 postmortem)** accidentally `rm -rf`'d the primary PostgreSQL data directory and discovered all 5 backup/replication methods were broken or stale. They restored from a 6-hour-old staging snapshot, losing 6 hours of issues, merge requests, and comments. The lesson became industry canon: untested backups are not backups.

- **AWS US-EAST-1 outages (2020, 2021, 2025)** repeatedly demonstrated why even single-cloud shops with global ambitions multi-region: Kinesis in 2020, the network control plane in 2021, and in October 2025 a race condition in DynamoDB's automated DNS management that left the regional endpoint record empty. Each cascaded into dozens of dependent services — the 2025 event ran roughly 15 hours and took down consumer apps, payment platforms, and enterprise SaaS worldwide. Workloads pinned to a single region went dark; those with warm standby elsewhere stayed up.

- **Salesforce / Hyperforce** uses active/active across availability zones with synchronous database replication for RPO 0 on transactional data, plus async cross-region for regional DR, sized to a sub-4-hour RTO contractual commitment.

---

## 8. Tradeoffs

| Strategy | RTO | RPO | Relative cost | Standby compute | Best for |
|---|---|---|---|---|---|
| Backup & Restore | 4–24 h | hours | lowest: production + stored backups | none | Dev/test, low-tier internal apps |
| Pilot Light | 10–30 min | minutes | production + a replicated database | DB only, app off | Cost-sensitive prod, tolerant of short outage |
| Warm Standby | minutes | seconds | production + a small live copy, below 2x | scaled-down, live | Customer-facing apps, moderate budget |
| Active/Active | seconds | ~0 (<1s) | 2x or more, plus replication egress | full in both regions | Payments, trading, tier-0 critical |

| Dimension | Sync replication | Async replication |
|---|---|---|
| RPO | 0 | replication lag (seconds–minutes) |
| Write latency | +cross-region RTT (10–80 ms) | unaffected |
| Failure coupling | high (remote outage stalls writes) | low (independent) |
| Typical use | same-region multi-AZ, finance | cross-region DR |

---

## 9. When to Use / When NOT to Use

**Use multi-site active/active when**: the workload is tier-0 (payments, auth, trading), every minute of downtime is quantifiably expensive (>$10k/min), and RPO near 0 / RTO seconds is contractually required. Also when you already need geo-distributed read latency.

**Use warm standby when**: you are a customer-facing SaaS that can tolerate a few minutes of failover but not hours, and cannot justify doubling the full production footprint. This is the pragmatic default for most production systems.

**Use pilot light / backup-restore when**: the workload is internal, batch, or analytical; RTO of tens of minutes to hours is acceptable; and budget pressure is real. Backup-restore is also the correct floor for *every* system regardless of tier — even active/active needs immutable backups to survive logical corruption.

**Do NOT** build active/active for a system that has no real-time write requirement — you pay double for capacity and fight bidirectional-replication conflict resolution for no business gain. **Do NOT** rely on a DR plan you have not drilled in the last quarter. **Do NOT** put backups in the same account/region as production — a compromised credential or regional outage takes both.

---

## 10. Common Pitfalls

1. **Backups never restored**. The single most common and most catastrophic failure. Schedule automated restore drills.

2. **Standby capacity that cannot scale at failover**. Reserving 2 nodes that must become 20 during a *regional* outage — exactly when capacity is scarce — can fail. Use capacity reservations or warm pools.

3. **DNS TTL too high**. A 3600s TTL means clients keep hitting the dead region for up to an hour after Route53 fails over.

4. **Forgetting the failback plan**, causing split-brain when the primary returns and both regions accept writes.

Broken Route53 failover record — no health check attached and a 1-hour TTL, so failover never triggers and clients cache the dead region for an hour:

```hcl
# BROKEN: failover record with no health check + huge TTL
resource "aws_route53_record" "primary" {
  zone_id        = var.zone_id
  name           = "app.example.com"
  type           = "A"
  ttl            = 3600          # clients cache dead region for 1 hour
  records        = ["203.0.113.10"]
  set_identifier = "primary"
  failover_routing_policy { type = "PRIMARY" }
  # no health_check_id -> Route53 cannot detect failure -> never fails over
}
```

```hcl
# FIX: attach a health check, use an alias with evaluate_target_health,
# and a low TTL (an alias to an ALB uses the ALB's 60 s TTL).
resource "aws_route53_health_check" "primary" {
  fqdn              = "primary-alb.example.com"
  type              = "HTTPS"
  resource_path     = "/healthz"
  request_interval  = 10   # fast health check, ~30s to detect
  failure_threshold = 3
}

resource "aws_route53_record" "primary" {
  zone_id         = var.zone_id
  name            = "app.example.com"
  type            = "A"
  set_identifier  = "primary"
  health_check_id = aws_route53_health_check.primary.id
  failover_routing_policy { type = "PRIMARY" }
  alias {
    name                   = aws_lb.primary.dns_name
    zone_id                = aws_lb.primary.zone_id
    evaluate_target_health = true   # health drives failover, clients cache for 60 s
  }
}
```

5. **Replication lag ignored**. An async replica 5 minutes behind means RPO is 5 minutes, not "seconds" — monitor `AuroraReplicaLag` / `ReplicaLag` and alert above your RPO budget.

---

## 11. Technologies & Tools

| Tool | Layer | RPO capability | RTO capability | Notes |
|---|---|---|---|---|
| Aurora Global Database | Database | <1s unplanned, 0 on planned switchover | minutes (managed failover) | Storage-layer replication, up to 5 secondaries |
| RDS cross-region read replica | Database | seconds–minutes | 10–30 min (promote) | Engine-log shipping (binlog on MySQL, WAL on PostgreSQL), manual promote |
| DynamoDB Global Tables | Database | MREC: replication delay, typically under 1 s; MRSC: 0 | seconds | Mode fixed at creation: MREC (default, last-writer-wins) or MRSC (synchronous, exactly 3 Regions) |
| AWS Route53 health checks | DNS failover | n/a | 60–90s detection + TTL | 30s/10s intervals, failover routing |
| S3 CRR + RTC | Object storage | 99.9% of objects within 15 min | n/a (always available) | Object lock for ransomware protection |
| AWS Elastic Disaster Recovery (DRS) | Block/host | seconds (CDP) | minutes | Continuous block replication, pilot-light style |
| ARC Region switch | Failover orchestration | inherits the data layer's | sum of its steps | Since 2025-08-01: a plan of ordered steps (Aurora Global Database switchover or failover, EC2 Auto Scaling / EKS / ECS scaling, Route 53 health checks, ARC routing controls, Lambda, manual approval) that runs the §4 RTO chain as one audited workflow. Plans replicate to every Region the app uses and run from that Region's data plane, so failover does not depend on the impaired Region; readiness is evaluated every 30 minutes |
| AWS Backup logically air-gapped vault | Backup | backup frequency | restore time | Compliance-mode Vault Lock always on, AWS-owned key by default, RAM-shareable for restore from a clean account, MPA recovery if the owning account is lost |
| ARC zonal shift / zonal autoshift | AZ traffic steering | n/a | minutes | Shift ALB, NLB, EKS, or ASG traffic out of one AZ for 1 min to 72 h (extendable); autoshift lets AWS start it, with weekly 30-minute practice runs |
| Gremlin / Chaos Mesh / LitmusChaos / Chaos Monkey | Fault injection | n/a | validates the RTO you claim | Prove the failover path works before an outage does — see [chaos_engineering](../../backend/chaos_engineering/chaos_engineering.md) and [AWS Fault Injection Service](../sre_principles_and_slos/sre_principles_and_slos.md) for managed game days |

GCP equivalents: Cloud SQL cross-region replicas, Spanner multi-region (RPO 0), Cloud DNS routing policies. Azure: Azure Site Recovery, SQL auto-failover groups, Cosmos DB multi-region writes, Traffic Manager / Front Door for DNS failover.

---

## 12. Interview Questions with Answers

**Q: Define RTO and RPO and explain how each drives architecture.**
**Short:** RTO is the maximum acceptable downtime and RPO the maximum acceptable data loss in time; RTO drives standby/failover investment while RPO drives replication frequency.
RTO is the maximum acceptable downtime (time to restore service); RPO is the maximum acceptable data loss measured in time. RTO pushes you toward standby infrastructure and automated failover (warm/active-active shrink RTO to minutes/seconds), while RPO pushes you toward replication frequency and synchronicity (sync replication or sub-second async gives RPO near zero). Set both from business impact first, then pick the cheapest DR tier that satisfies both.

**Q: Walk through the four AWS DR strategies and their tradeoffs.**
**Short:** Backup & Restore, Pilot Light, Warm Standby, and Active/Active trade rising cost for falling RTO/RPO, so each workload should map to the cheapest tier meeting its targets.
Backup & Restore (RTO hours, RPO hours, cheapest, no standby), Pilot Light (RTO 10–30 min, RPO minutes, DB replicated but app off), Warm Standby (RTO minutes, RPO seconds, scaled-down live copy), Active/Active (RTO seconds, RPO ~0, full footprint in both regions, most expensive). Cost and complexity rise as RTO/RPO fall. Map each workload to the lowest tier meeting its targets — active/active for payments, backup-restore for internal reporting.

**Q: How does Route53 DNS failover work and what is its realistic detection time?**
**Short:** Route53 health-checks the primary at 30s or 10s intervals and switches to the secondary record after a failure threshold, giving roughly 90s detection plus DNS TTL caching.
Route53 attaches a health check (probing an endpoint every 30s standard or 10s fast) to a PRIMARY failover record; after a failure threshold (default 3 consecutive failures) it stops returning the primary and serves the SECONDARY record. Detection takes roughly 90s at standard interval (~30s fast), plus client-side DNS TTL caching. Keep TTLs low (or use ALB aliases with evaluate_target_health) so clients pick up the change quickly.

**Q: Why is "the backup succeeded" insufficient, and what do you do instead?**
**Short:** A successful backup job only proves bytes were written, not that they're restorable, so scheduled restore drills into a clean environment are needed to measure the real RTO and RPO.
A successful backup job only proves bytes were written, not that they are restorable, complete, or that your runbook works. GitLab in 2017 had five backup methods all silently broken and lost 6 hours of data. Run scheduled restore drills (game days) that restore from cold into a clean environment and measure the actual wall-clock RTO and the data gap (RPO).

**Q: What RPO does Aurora Global Database provide and how?**
**Short:** Aurora Global Database typically achieves under 1 second RPO via storage-layer replication, with a planned switchover reaching RPO 0 and an unplanned failover leaving seconds of lag.
Typically under 1 second, via dedicated storage-layer replication (not binlog) that ships changes from the primary region's storage volume to secondary regions with sub-second lag. A planned switchover synchronizes the target secondary before promoting it, so its RPO is 0; an unplanned managed failover promotes immediately and leaves you with whatever lag existed at the instant of failure — seconds — for an RTO of a few minutes. Monitor `AuroraGlobalDBRPOLag` (the lag metric for Aurora PostgreSQL-based global databases) and alert if it exceeds your RPO budget. Aurora PostgreSQL can also enforce the target with the `rds.global_db_rpo` parameter, which blocks commits on the primary when every secondary is lagging past the RPO.

**Q: What is the difference between synchronous and asynchronous replication for DR?**
**Short:** Synchronous replication acknowledges only after the replica has the write for RPO 0 at the cost of added latency, while asynchronous replication keeps latency low but ties RPO to replication lag.
Synchronous replication acknowledges a write only after the replica has it, giving RPO 0 but adding the cross-region round-trip (10–80 ms) to every write and coupling availability to the remote site. Asynchronous replication acknowledges locally and ships changes in the background, keeping write latency low but making RPO equal to the replication lag at failure. Use sync within a region (multi-AZ) and async across regions.

**Q: What is split-brain in failover and how do you prevent it?**
**Short:** Split-brain is when both the old primary and the promoted secondary accept writes simultaneously, prevented by fencing the old primary and using one authoritative source for who is writer.
Split-brain is when both the primary and the promoted secondary accept writes simultaneously (e.g., the primary recovers but the secondary was already promoted), producing divergent, conflicting data. Prevent it with fencing — ensure the old primary is demoted/isolated before promoting the secondary — and use a single source of truth for "who is writer" (a managed failover API rather than ad-hoc promotion). Gate failback through a deliberate, reviewed process with replication catch-up.

**Q: Your warm standby runs 2 nodes and must scale to 20 during a regional failover. What can go wrong?**
**Short:** During a regional outage every tenant fails over at once, so the DR region's spare capacity can be throttled exactly when scaling from 2 to 20 nodes is needed most.
At a regional outage every tenant fails over at once, so the DR region's spare capacity is in contention and your scale-from-2-to-20 request may be throttled or denied exactly when you need it. Mitigate with On-Demand Capacity Reservations, EC2 warm pools (pre-initialized stopped instances), or running closer to full capacity. Pre-baked AMIs also cut the per-node boot time materially.

**Q: How do you protect backups against ransomware and accidental deletion?**
**Short:** Keep copies in a separate account under compliance-mode locks (S3 Object Lock, or an AWS Backup logically air-gapped vault) so no credential, including root, can delete them before retention ends.
Store backups in a separate AWS account with cross-account copy, and lock them in compliance mode so even root cannot delete before retention expires: S3 Object Lock (WORM) for object data, and for AWS Backup recovery points a logically air-gapped vault, which is always compliance-locked, stores backups in an AWS-owned account with an AWS-owned key by default, and can be shared through AWS RAM to a clean recovery account. This breaks the blast radius: a compromised production credential cannot reach the immutable copy. Combine with versioning, cross-Region copies, and regular restore tests from the recovery account, since a backup you have never restored is not yet a backup.

**Q: What does an AWS Backup logically air-gapped vault give you that a Vault Lock vault in a separate account does not?**
**Short:** It is always compliance-locked, stores backups in an AWS-owned account under an AWS-owned key, and is reachable through RAM or multi-party approval, so losing your account or KMS key does not lose them.
A standard vault with Vault Lock in compliance mode already stops deletion, but its recovery points depend on things an attacker or an accident can still take away: your KMS key (schedule it for deletion and the backups become unreadable) and the owning account (close it or lock out its admins and you cannot restore). A logically air-gapped vault stores recovery points in an AWS Backup service-owned account, encrypts them with an AWS-owned key by default, and is always compliance-locked with minimum and maximum retention set at creation (the minimum cannot be under 7 days). It can be shared through AWS RAM to another account, even in another Organization, which restores directly from it, and with multi-party approval a quorum of approvers can regain access if the owning account is compromised or closed, until the post-closure period ends. Use it for tier-0 copies, and keep restore testing in the recovery account so the path is exercised before you need it.

**Q: One Availability Zone is degraded but the Region is fine. How do you get traffic out of it, and what must already be true?**
**Short:** Start an ARC zonal shift (or let zonal autoshift do it) for the load balancers, EKS cluster, or ASG; it works only if the other AZs are pre-scaled to carry full load, since it does not wait for Auto Scaling.
Region failover is the wrong tool for an AZ problem: it is slower, moves data-layer leadership, and abandons two healthy AZs. An ARC zonal shift moves traffic for an opted-in ALB, NLB, EKS cluster, or EC2 Auto Scaling group out of one AZ for 1 minute to 72 hours (extendable), and cancelling it moves traffic back. With zonal autoshift, AWS starts the shift when its own telemetry detects an AZ impairment, and weekly 30-minute practice runs, judged by an outcome alarm you provide, prove the app survives without each AZ. Neither waits for scaling, so with 3 AZs each must be sized for 150% of its normal share (about 67% utilization) to absorb the lost third. Long-lived connections to the shifted AZ keep flowing until they close, so cap keep-alive and gRPC connection age, and note that a load balancer failing open because all targets are unhealthy ignores the shift.

**Q: What is chaos engineering and how does it relate to DR?**
**Short:** Chaos engineering deliberately injects failures into production-like systems to validate that resilience mechanisms actually work, turning DR into a continuously verified property.
Chaos engineering deliberately injects failures (kill instances, blackhole a region, add latency) into production-like systems to validate that resilience mechanisms actually work before a real disaster tests them. It turns DR from an untested assumption into a continuously verified property — Netflix's Chaos Kong fails entire regions on a schedule. Start small (one instance) with a defined blast radius and abort conditions, then escalate to region evacuation game days.

**Q: How do you calculate the RPO you are actually achieving in production?**
**Short:** RPO equals the replication lag at the moment of failure for async systems or the backup interval for backup-restore, and the number to alert on is the maximum observed lag, not the average.
RPO equals the replication lag at the moment of failure for async systems, or the backup interval for backup-restore. Continuously measure the lag metric (`ReplicaLag`, `AuroraGlobalDBReplicationLag`, or replication queue depth) and the age of the most recent successful backup, then alert when either exceeds the target. Your worst-case RPO is the maximum observed lag, not the average — design and alert against the tail.

**Q: Design a DR strategy for a multi-tenant SaaS with a 5-minute RTO and 30-second RPO requirement.**
**Short:** A warm standby with sub-second async replication, a scaled-down live app tier behind fast health-checked failover, and pre-baked warm pools can meet a 5-minute RTO and 30-second RPO.
Warm standby in a second region: continuous async replication (Aurora cross-region replica or Global DB for sub-second lag, comfortably under 30s RPO) plus a scaled-down but live app tier behind Route53 failover with a fast (10s) health check. Pre-bake AMIs and use warm pools so scaling from minimal to full completes within the 5-minute RTO, and reserve capacity in the DR region. Validate the full failover quarterly with a game day that measures actual RTO/RPO, and store immutable cross-account backups as the logical-corruption safety net.

**Q: How does DynamoDB Global Tables achieve multi-region writes, and what's the tradeoff?**
**Short:** Every Region accepts writes; the default MREC mode replicates asynchronously with last-writer-wins, while MRSC replicates synchronously across exactly three Regions for RPO 0 at higher write latency.
DynamoDB Global Tables replicate a table across Regions, and the consistency mode is fixed when the table is created. The default, multi-Region eventual consistency (MREC), lets every Region accept writes locally and replicates asynchronously, typically within a second; two Regions writing the same item concurrently are resolved by last-writer-wins on an internal timestamp, which silently discards the losing write, and RPO equals the replication delay. Multi-Region strong consistency (MRSC), GA since 2025-06-30, replicates every write synchronously to at least one other Region before it returns, so a strongly consistent read on any replica sees the latest item and RPO is 0; a write to an item already being modified in another Region fails with `ReplicatedWriteConflictException` instead of being dropped. The price is cross-Region write latency, exactly three Regions (three replicas, or two replicas and a witness), and no transactions, TTL or LSIs. Use MREC where per-item last-write-wins is acceptable (session state, user preferences); for a ledger, MRSC removes the lost-write problem, but its lack of `TransactWriteItems` usually still sends double-entry accounting to a single-writer relational store.

**Q: What does AWS Elastic Disaster Recovery (DRS) do differently from Aurora Global Database?**
**Short:** AWS DRS continuously replicates an entire server's disk blocks for whole-machine recovery, while Aurora Global Database only replicates the managed database layer.
AWS DRS operates at the block/host level, continuously replicating an entire server's disk blocks so the whole machine — OS, application, and data — can be recovered in a target region within minutes. Aurora Global Database only replicates the managed database layer, so it says nothing about application servers, custom AMIs, or non-database state that DRS covers. Use DRS for pilot-light-style recovery of whole servers or lift-and-shift workloads without database-level replication built in, and Aurora Global Database specifically for the data tier of a cloud-native application.

**Q: Is S3 Cross-Region Replication's RPO actually "near zero"?**
**Short:** No — S3 CRR is asynchronous, and even with Replication Time Control the SLA only commits to 99.9% of objects replicating within 15 minutes.
No — S3 CRR is asynchronous, and even with Replication Time Control (RTC) enabled, AWS's SLA only commits to 99.9% of objects replicating within 15 minutes in a month, with service credits (not data) when it misses, not to instant replication. An object written to the primary bucket seconds before a regional outage may not have replicated yet, so the real RPO for S3-backed data is "up to 15 minutes for the vast majority of objects," not zero. Treat S3 CRR as a strong but bounded-lag safety net and enable Object Lock on the destination bucket so the replicated copies also survive a ransomware or fat-finger delete.

**Q: What lesson did the AWS us-east-1 outages of 2020, 2021, and 2025 teach about single-region architectures?**
**Short:** The us-east-1 outages showed that even fully managed-service workloads can go dark from a shared control-plane dependency, and only genuine multi-region architecture with every dependency audited survives it.
They showed that even workloads entirely built on managed AWS services are not automatically resilient to a regional outage. A control-plane or dependency failure — Kinesis in 2020, the network control plane in 2021, a DNS-automation race condition that emptied the DynamoDB regional endpoint record in October 2025 — cascaded into dozens of services that other teams' applications depended on transitively, and teams pinned to us-east-1 alone went fully dark regardless of how well-architected their own application was, while teams with a warm standby in another region stayed up by failing over. The 2025 event also showed the second-order trap: an application can be multi-region and still be pinned to us-east-1 through a global control-plane dependency it never audited. The takeaway is that multi-region DR is insurance against your cloud provider's regional blast radius, which no amount of single-region multi-AZ redundancy can substitute for — and it only pays out if every dependency in the request path is genuinely regional.

---

## 13. Best Practices

1. **Set RTO/RPO per workload tier** and document them; review against business impact yearly.
2. **Run restore game days quarterly** — restore from cold, measure real RTO/RPO, fix the runbook gaps you find.
3. **Use Infrastructure as Code for the DR region** so it is reproducible and drift-free; the recovery procedure is `terraform apply` plus data restore.
4. **Keep backups immutable and cross-account** (S3 Object Lock, separate account) to survive ransomware and fat-fingers.
5. **Monitor and alert on replication lag** against the RPO budget, not just on backup success.
6. **Keep DNS TTLs low** (or use ALB aliases with health evaluation) so failover is not defeated by client caching.
7. **Pre-provision or reserve failover capacity**; never assume on-demand will be available during a regional event.
8. **Automate failover, gate failback** through a reviewed process with replication catch-up to avoid split-brain.
9. **Practice chaos engineering** with bounded blast radius to continuously prove resilience, not just assume it.
10. **Run a post-incident review** after every real DR event or drill and feed corrections back into the runbook.

---

## 14. Case Study

**Scenario**: A fintech payments API processes 4,000 transactions/sec, generating roughly $2.4M/hour. The business mandates RTO 5 minutes and, for the ledger, RPO 0 when an Availability Zone is lost and RPO 1 second when the Region is lost. The team initially deployed a single-region multi-AZ stack and "DR" consisted of nightly RDS snapshots — an effective RTO of 6+ hours and RPO of 24 hours, wildly out of spec.

The redesign uses **active/active across us-east-1 and us-west-2**: Aurora Global Database (the ledger writer stays in one Region, where Aurora stores each commit in several Availability Zones before it confirms, so the loss of a zone costs no committed transaction; the copy in the other Region is asynchronous, with a lag that is typically under 1 s), Route53 latency routing with health-checked failover, and full app capacity in both regions. The traffic fails over automatically, and the promotion of the database waits for one approval; a region loss drains via Route53 in ~90s and the surviving region absorbs traffic it was already partly serving. RPO 0 on a Region loss would need a store that writes to a second Region before it confirms, such as DynamoDB MRSC or Spanner, and each write would then wait for that round trip.

The first failover game day exposed a latent bug: the application's database connection string was hardcoded to the primary region's writer endpoint, so even after Aurora promoted the secondary, the app kept dialing the dead region.

```bash
# BROKEN: hardcoded primary-region writer endpoint in the deployed config.
# After failover, Aurora promotes us-west-2, but the app still dials us-east-1
# and every write fails -> RTO blown despite a healthy DR database.
export DATABASE_URL="postgres://app@app-primary.cluster-abc123.us-east-1.rds.amazonaws.com:5432/ledger"
```

```bash
# FIX: dial the Aurora Global Database writer endpoint. Aurora repoints it to the
# new primary on switchover or failover, so the connection string never changes.
export DATABASE_URL="postgres://app@app-global.global-abc123xyz.global.rds.amazonaws.com:5432/ledger?target_session_attrs=read-write"
# The endpoint moves by DNS: keep client DNS caching short, and let
# target_session_attrs=read-write reject a cached address that is no longer the writer.
```

**Outcome**: After switching to the global writer endpoint and adding `target_session_attrs=read-write` so the driver refuses to write to a read-only node, the next game day measured RTO of 2 minutes 50 seconds and RPO 0 (verified by reconciling the last committed ledger ID across regions). The RPO of 0 belongs to the drill: a planned switchover waits until the other Region has every commit. A real Region loss costs the commits that are still in the lag, up to 4,000 transactions at 1 s. The team now runs the region-evacuation game day monthly, and replication lag is alerted at 500 ms, half the 1 s RPO budget, giving headroom before any breach. The game day itself is an ARC Region switch plan (a manual-approval step, Aurora Global Database switchover, ECS scaling in us-west-2, then the Route 53 shift), so the drill and a real failover run the same steps in the same order (a real one uses failover in place of switchover), and the plan's 30-minute readiness check flags a broken step, such as a deleted IAM role, between drills.

### Decoding the numbers behind the mandate

**Put simply.** "Convert the outage into money per second, and the RTO/RPO targets stop being opinions." Every DR budget argument reduces to comparing the standby's monthly cost against the revenue the standby protects per second of outage:

```
  revenue per second  =  hourly revenue / 3600
  outage cost         =  revenue per second x RTO seconds
  data at risk        =  transactions per second x RPO seconds
```

| Symbol | What it is |
|--------|------------|
| Hourly revenue | The $2.4M/hour this API generates when healthy |
| RTO seconds | Wall-clock outage duration — the *measured* one from a game day, not the target |
| Transactions/sec | 4,000 tps here; multiplied by RPO to get transactions actually lost |
| Cost of DR tier | The standby's monthly spend, the number the outage cost has to justify |

**Walk one example.** Every figure in this scenario, derived from the two the business gave:

```
  throughput and unit value
    transactions/hour   =  4,000 x 3600           =  14,400,000
    revenue per tx      =  2,400,000 / 14,400,000 =  $0.1667
    revenue per minute  =  2,400,000 / 60         =  $40,000
    revenue per second  =  2,400,000 / 3600       =  $666.67

  what each RTO is worth
    mandated  RTO 5 min       =  300 s x 666.67   =    $200,000
    achieved  RTO 2 min 50 s  =  170 s x 666.67   =    $113,333   (43% under budget)
    old "DR"  RTO 6 h         =  360 min x 40000  = $14,400,000

  what the old RPO was worth
    RPO 24 h  =  4,000 tps x 86,400 s  =  345,600,000 transactions lost
              =  24 h x $2.4M          =  $57,600,000 of ledger

  sanity check against the tier-0 bar in §9 (">$10k/min")
    40,000 / 10,000  =  4x over the threshold  ->  active/active is justified
```

That last line is the actual decision. §9 sets active/active's bar at $10k/min of downtime cost; this workload is 4x past it, so doubling the footprint is cheap relative to what it prevents — whereas a workload at $500/min running the same architecture is simply paying twice for nothing.

The `$14.4M` figure is also why "nightly snapshots" was never a DR plan. It was not slightly out of spec: at 6h RTO it was 72x the mandated 5-minute target, and the $57.6M of exposed ledger exceeded a year of the standby region's cost by orders of magnitude. Finally, note the 500 ms lag alert — the RPO budget for a Region loss is 1 s, so alerting at half of that fires while there is still budget left, rather than confirming a breach after the fact. Alert at a fraction of the budget, never at the budget itself.
