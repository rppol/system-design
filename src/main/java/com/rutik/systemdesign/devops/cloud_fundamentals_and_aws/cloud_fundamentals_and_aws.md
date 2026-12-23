# Cloud Fundamentals & AWS

> Phase 5 — Cloud Platforms · Difficulty: Intermediate

> **Version anchor (2026-10-19).** **Graviton5** runs the **M9g, C9g and R9g** families (EC2 instance-type docs, Nitro v6); Graviton4 runs the 8g generation (c8g, r8g, i8g). **EKS Pod Identity** is the default way to give EKS pods IAM roles: no per-cluster OIDC provider, one trust principal `pods.eks.amazonaws.com`, up to 5,000 associations per cluster. It does not run on Fargate, Windows EC2 nodes, Outposts, EKS Anywhere or self-managed clusters, where IRSA remains the mechanism. The IMDSv2 facts in §6 (token TTL up to 21,600 seconds, default hop limit 1, account-level `HttpTokensEnforced`) were checked against the EC2 User Guide on 2026-12-06. The SCP, permissions boundary and VPC Flow Logs facts in §6 were checked against the AWS Organizations, IAM and VPC user guides on 2026-12-22.

AWS is the dominant public cloud, and its primitives — **IAM** for identity, **VPC** for networking, **EC2** for compute, **S3/EBS** for storage, **ELB** for load balancing, **Route 53** for DNS, **RDS** for managed databases, and **EKS** for Kubernetes — are the building blocks every cloud architect composes. This module covers what each service does, how they fit together, the concrete limits and pricing that drive design decisions, and the **Well-Architected Framework** lens (six pillars) that ties them into defensible architectures.

---

## 1. Concept Overview

Public cloud replaces capital-expense data centers with on-demand, API-driven, pay-per-use infrastructure. AWS exposes ~200 services, but a working architect leans on a small core:

- **IAM (Identity and Access Management)** — who can do what. Users, roles, policies (JSON), and the principle of least privilege. The control plane for every API call.
- **VPC (Virtual Private Cloud)** — your isolated network: subnets (public/private), route tables, internet/NAT gateways, security groups, and NACLs. See [networking_for_devops](../networking_for_devops/networking_for_devops.md) for the underlying TCP/IP, and [cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md) for cross-VPC connectivity.
- **EC2 (Elastic Compute Cloud)** — virtual machines. Instance families (general/compute/memory/GPU), AMIs, instance store vs EBS-backed, Auto Scaling Groups.
- **S3 (Simple Storage Service)** — object storage, 11 nines (99.999999999%) durability, storage classes, lifecycle policies. **EBS (Elastic Block Store)** — network-attached block volumes for EC2.
- **ELB (Elastic Load Balancing)** — ALB (L7/HTTP), NLB (L4/TCP), GWLB (appliances). Distributes traffic across targets.
- **Route 53** — DNS + health checks + routing policies (weighted, latency, geolocation, failover).
- **RDS (Relational Database Service)** — managed PostgreSQL/MySQL/Aurora etc. Internals owned by [../../database/](../../database/README.md); this module covers the cloud-operational side (Multi-AZ, read replicas, backups).
- **EKS (Elastic Kubernetes Service)** — managed Kubernetes control plane. See [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md).

The **Well-Architected Framework** organizes design review into six pillars: Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, and Sustainability.

---

## 2. Intuition

> **One-line analogy**: AWS is a city's utility grid. IAM is the keycard system (who enters which building), VPC is the gated district with its own roads (subnets) and checkpoints (security groups), EC2 is the rentable office space, S3 is the warehouse with guaranteed inventory survival, and Route 53 is the city directory that sends visitors to the nearest open branch.

**Mental model**: Every AWS resource lives inside an account, inside a Region, usually inside one or more Availability Zones (AZs — physically separate data centers). IAM gates every API call; VPC gates every network packet. Compute (EC2/EKS) runs inside subnets; storage (S3) is regional and accessed over the network; the load balancer is the front door; Route 53 is the signpost.

**Why it matters**: Misunderstanding the IAM-VPC-AZ model is the root of most cloud incidents — over-permissive roles cause breaches, single-AZ deployments cause outages, and public subnets with open security groups expose databases. Knowing the concrete limits (a Region has 3+ AZs, gp3 gives 3000 IOPS baseline, ALB scales automatically, S3 is 11 nines) lets you size and price designs correctly the first time.

**Key insight**: **Availability comes from spreading across AZs, not from bigger instances.** A single huge EC2 in one AZ is less reliable than two small ones in two AZs behind an ELB. The cloud's reliability primitive is the *Region/AZ topology*, and almost every managed service (RDS Multi-AZ, S3, ALB) is built to exploit it.

### Decoding "spread, don't enlarge": availability composition

That insight is a claim about arithmetic, and there are exactly two ways components compose:

```
  SERIAL   (every part must work):   A_total  =  A_1 x A_2 x ... x A_n
  PARALLEL (any one part suffices):  A_total  =  1 - (1 - A_1) x (1 - A_2) x ... x (1 - A_n)
```

**What it means.** "Chaining things together multiplies your availability downward; putting things side by side multiplies your *un*availability downward." A bigger instance is still one term in a serial chain, whereas a second instance adds a parallel term — and only the parallel form has an exponent working in your favour.

| Symbol | What it is |
|--------|------------|
| `A` | Availability as a fraction — 0.995 for AWS's single-instance EC2 SLA of 99.5% |
| `1 - A` | Unavailability; the quantity that gets multiplied (and so shrinks fast) in parallel |
| Serial | A dependency chain — ALB, then app, then database; any one down means the request fails |
| Parallel | Redundant peers behind a health-checked balancer; the request survives if any one is up |

**Walk one example.** The single m5.large from §14 versus the ASG across two AZs, at EC2's 99.5% single-instance SLA:

```
  ONE instance (serial, n = 1)
    A = 0.995                        ->  downtime = 0.005 x 8760 h  =  43.8 h/year

  TWO instances behind an ELB (parallel, n = 2)
    A = 1 - (0.005 x 0.005) = 0.999975
                                     ->  downtime = 0.000025 x 8760 h x 60
                                                 =  13.1 min/year

  THREE instances (parallel, n = 3)
    A = 1 - 0.005^3 = 0.999999875    ->  downtime = 0.066 min/year  =  ~4 seconds
```

Two small instances beat one big one by a factor of 200 in downtime, and the second instance is where nearly all of the win lives — the third buys far less. Doubling instance *size* moves nothing in either formula, which is the whole point of the insight.

The serial form is the sobering half. A realistic three-tier request path composes downward, never upward:

```
  ALB              0.99990
  app tier (2 AZs) 0.999975
  RDS Multi-AZ     0.99950
  ---------------------------------------------------------------
  A_total = 0.99990 x 0.999975 x 0.99950  =  0.999375  ->  5.5 h/year
```

The chain is worse than every single link in it — you cannot be more available than your least available dependency, only less. This is also why the two formulas must be applied in the right places: the parallel form applies *within* a tier, and the serial form applies *across* tiers. And both assume independent failures, which an AZ outage violates by definition. That is exactly why the redundancy has to cross AZs: two instances in one AZ are parallel on paper and serial in reality.

For reference, the "nines" those decimals correspond to:

| Availability | Downtime per month | Downtime per year |
|--------------|--------------------|-------------------|
| 99% ("two nines") | 432 min (7.2 h) | 5,256 min (3.65 days) |
| 99.9% ("three nines") | 43.2 min | 525.6 min (8.76 h) |
| 99.95% | 21.6 min | 262.8 min (4.38 h) |
| 99.99% ("four nines") | 4.32 min | 52.6 min |
| 99.999% ("five nines") | 26 sec | 5.26 min |

Each added nine divides downtime by 10, which is why the cost of an SLA rises so steeply: going from 99.9% to 99.99% means removing 473 minutes of failure per year from a system you do not fully control.

---

## 3. Core Principles

1. **Least privilege via IAM.** Grant the minimum permissions; prefer roles (temporary credentials) over long-lived access keys.
2. **Design for failure across AZs.** Assume any single AZ or instance can die; spread workloads and use Multi-AZ managed services.
3. **Private by default.** Databases and app servers live in private subnets; only load balancers and bastions touch the internet.
4. **Managed over self-managed** where it fits — RDS over self-hosted Postgres, EKS over self-managed control plane — to offload undifferentiated heavy lifting.
5. **Everything is an API.** Provision with IaC ([infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md)), not the console.
6. **Tag and budget from day one.** Cost and ownership are attributes ([cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)).
7. **Apply the Well-Architected pillars** as a recurring review, not a one-time checklist.

---

## 4. Types / Architectures / Strategies

### EC2 instance families

| Family | Prefix | Use case | Example |
|--------|--------|----------|---------|
| General purpose | m, t | Balanced web/app servers | m8i.large (Intel Xeon 6), m9g.large (Graviton5), t3.micro (burstable) |
| Compute optimized | c | CPU-bound (batch, gaming) | c9g.xlarge (Graviton5), c8g.xlarge (Graviton4) |
| Memory optimized | r, x | In-memory DB, caches | r9g.2xlarge (Graviton5), r8g.2xlarge (Graviton4) |
| Storage optimized | i, d | High local IOPS | i8g.large (NVMe, Graviton4) |
| Accelerated | p, g, inf | GPU/ML inference | p6-b200.48xlarge (NVIDIA B200), inf2 |

### S3 storage classes

| Class | Retrieval | Use case | Relative cost |
|-------|-----------|----------|---------------|
| Standard | Instant | Hot data | Baseline (~$0.023/GB-mo) |
| Standard-IA | Instant (fee) | Infrequent access | ~$0.0125/GB-mo |
| Intelligent-Tiering | Instant | Unknown/changing access | Auto-moves + monitoring fee |
| Glacier Instant | Instant | Archive, occasional read | ~$0.004/GB-mo |
| Glacier Flexible | Minutes-hours | Backups | ~$0.0036/GB-mo |
| Glacier Deep Archive | 12 hours | Compliance/cold | ~$0.00099/GB-mo |
| Express One Zone | Single-digit ms, one AZ | Hot small-object reads/writes next to compute (ML training, analytics scratch) | ~$0.11/GB-mo, requests ~13x cheaper than Standard for GET |

**S3 Express One Zone** is the exception to "S3 is regional". Objects live in a **directory bucket** pinned to one Availability Zone (name ends in `--<az-id>--x-s3`, for example `--use1-az4--x-s3`), designed for 99.95% availability inside that AZ and not replicated to a second one. Requests go to a Zonal endpoint and authenticate with `CreateSession`, which returns bucket-scoped credentials that expire after 5 minutes (the SDKs refresh them), so a request skips the per-call IAM evaluation. AWS quotes up to 10x faster access than Standard. Since the April 10, 2025 price cut (us-east-1): storage $0.11/GB-month (Standard: $0.023), GET $0.00003 per 1,000 (Standard: $0.0004), PUT $0.00113 per 1,000, plus $0.0032/GB uploaded and $0.0006/GB retrieved. The break-even is request density: Express storage costs $0.087/GB-month more, and each 1,000 GETs saves $0.00037, so each GB stored there needs roughly 235,000 GETs a month (requests under 512 KB, which carry no per-GB retrieval fee) before Express is cheaper on cost alone. Treat it as a cache or scratch tier with the durable copy in a regional bucket.

### EKS compute modes

| Mode | Who runs the nodes | Pricing on top of EC2 | Fits |
|------|--------------------|-----------------------|------|
| Managed node groups | You pick AMI and instance types; AWS runs the ASG and drains on upgrade | None | Steady fleets, custom AMIs, DaemonSet-heavy clusters |
| Karpenter (self-installed) | You run the Karpenter controller and NodePools | None | Bin-packing and Spot with full control |
| Fargate | AWS, one micro-VM per pod | Per vCPU and GB of the pod | Small or bursty workloads, no DaemonSets, no GPUs |
| Auto Mode (GA December 2024) | AWS, Karpenter-based, Bottlerocket nodes, no SSH or SSM, 21-day max node lifetime | ~12% of the EC2 On-Demand price per managed instance, billed per second | Teams that want nodes, VPC CNI, EBS CSI, load balancer controller, and Pod Identity Agent run as managed components |

EKS Auto Mode moves node operations to AWS: it chooses the AMI, patches by replacing nodes (it respects PodDisruptionBudgets, but a node is replaced at 21 days regardless), and runs the compute, networking, storage, and load-balancing controllers as part of the control plane instead of as add-ons you upgrade. The fee is per instance, not per cluster: the EKS pricing page lists a c6a.4xlarge at $0.612/hour EC2 plus $0.07344/hour Auto Mode, so 50 of them cost about $2,680 a month in fees alone. You still own the VPC, the cluster configuration, and your application containers.

### EBS volume types

| Type | Baseline | Max | Use case |
|------|----------|-----|----------|
| gp3 (SSD) | 3000 IOPS, 125 MiB/s | 80,000 IOPS, 2,000 MiB/s | Default general purpose |
| io2 Block Express (SSD) | Provisioned | 256,000 IOPS, 4,000 MiB/s | Critical DBs (sub-500us latency, 99.999% durability) |
| st1 (HDD) | Throughput | 500 MiB/s | Big sequential (logs, data lakes) |
| sc1 (HDD) | Cold | 250 MiB/s, lowest cost | Infrequent |

### Load balancers

| LB | Layer | Protocol | Use case |
|----|-------|----------|----------|
| ALB | L7 | HTTP/HTTPS/gRPC | Path/host routing, microservices |
| NLB | L4 | TCP/UDP/TLS | Ultra-low latency, static IP, millions of req/s |
| GWLB | L3/4 | GENEVE | Inserting firewalls/appliances |

---

## 5. Architecture Diagrams

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    R53@{ icon: "logos:aws-route53", form: "square", label: "Route 53", pos: "b", h: 44 }
    Internet([Internet]) -.->|"DNS lookup"| R53

    subgraph VPC["VPC 10.0.0.0/16"]
        subgraph AZa["AZ-a"]
            ALBa(["ALB node<br/>public subnet"])
            Appa("EC2 / EKS pods<br/>private subnet")
            DBa@{ icon: "logos:aws-rds", form: "square", label: "RDS primary", pos: "b", h: 44 }
            ALBa -->|"app port from ALB SG"| Appa
            Appa -->|"5432 from app SG"| DBa
        end
        subgraph AZb["AZ-b"]
            ALBb(["ALB node<br/>public subnet"])
            Appb("EC2 / EKS pods<br/>private subnet")
            DBb@{ icon: "logos:aws-rds", form: "square", label: "RDS standby", pos: "b", h: 44 }
            ALBb -->|"app port from ALB SG"| Appb
        end
        Appb -->|"5432 from app SG"| DBa
        NAT("NAT Gateway<br/>per AZ")
        IGW(["Internet Gateway"])
        DBa -.->|"sync replication"| DBb
        Appa -.-> NAT
        Appb -.-> NAT
        NAT --> IGW
    end

    subgraph WA["Well-Architected six pillars — review lens"]
        P1("Operational<br/>Excellence")
        P2("Security")
        P3("Reliability")
        P4("Performance<br/>Efficiency")
        P5("Cost<br/>Optimization")
        P6("Sustainability")
    end

    S3d@{ icon: "logos:aws-s3", form: "square", label: "S3", pos: "b", h: 44 }

    Internet -->|"443"| IGW
    IGW -->|"443 from internet"| ALBa
    IGW -->|"443 from internet"| ALBb
    VPC -.->|"Gateway VPC Endpoint<br/>no NAT cost"| S3d
    VPC -.-> WA

    class Internet,IGW io
    class ALBa,ALBb req
    class Appa,Appb train
    class P1,P2,P3,P4,P5,P6 frozen
    class NAT mathOp
```

The ALB is the only internet-facing tier in each AZ; app and database tiers stay private behind security groups scoped to the tier above them, and RDS replicates synchronously to the standby for an automatic failover in roughly 60-120 seconds. S3 traffic reaches the bucket through a Gateway VPC Endpoint, bypassing the NAT Gateway — and its ~$0.045/GB processing charge — entirely, while the six Well-Architected pillars remain the recurring review lens applied over the whole topology.

The serverless equivalent replaces the always-on VPC tiers with managed services billed per request — the same request path, no servers to patch:

```mermaid
flowchart LR
    classDef io fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    user([Mobile client]):::io
    cf@{ icon: "logos:aws-cloudfront", form: "square", label: "CloudFront", pos: "b", h: 44 }
    gw@{ icon: "logos:aws-api-gateway", form: "square", label: "API Gateway", pos: "b", h: 44 }
    fn@{ icon: "logos:aws-lambda", form: "square", label: "Lambda", pos: "b", h: 44 }
    db@{ icon: "logos:aws-dynamodb", form: "square", label: "DynamoDB", pos: "b", h: 44 }
    s3@{ icon: "logos:aws-s3", form: "square", label: "S3 media", pos: "b", h: 44 }
    user --> cf --> gw --> fn
    fn -->|item read / write| db
    fn -->|presigned PUT| s3
```

CloudFront terminates TLS at the edge and serves cached responses; API Gateway authorizes and routes to Lambda, which reads and writes items in DynamoDB (single-digit-ms, on-demand capacity) and hands the client a presigned S3 URL to upload media directly — so the payload never transits the compute tier. Every box is a real service icon rendered offline (see the reader's icon-node support).

---

## 6. How It Works — Detailed Mechanics

### IAM policy (least privilege)

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "ReadOnlyOneBucket",
    "Effect": "Allow",
    "Action": ["s3:GetObject", "s3:ListBucket"],
    "Resource": [
      "arn:aws:s3:::orders-prod",
      "arn:aws:s3:::orders-prod/*"
    ],
    "Condition": {"StringEquals": {"aws:PrincipalTag/team": "orders"}}
  }]
}
```

IAM evaluation: an explicit `Deny` always wins; otherwise an `Allow` must exist or the request is denied by default. Prefer **roles** assumed via STS (temporary credentials, default 1-hour): for EC2 use an **instance profile**, for EKS use **EKS Pod Identity**, or **IRSA** (IAM Roles for Service Accounts) on Fargate, Windows nodes and self-managed clusters.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Req(["API request"]) --> D1{"explicit Deny<br/>statement?"}
    D1 -->|yes| Deny(["DENY"])
    D1 -->|no| D2{"explicit Allow<br/>statement exists?"}
    D2 -->|yes| Allow(["ALLOW"])
    D2 -->|no| DefDeny(["DENY<br/>default"])

    class Req io
    class D1,D2 mathOp
    class Allow train
    class Deny,DefDeny lossN
```

An explicit Deny anywhere in the evaluated policies wins immediately; otherwise the request needs at least one explicit Allow or IAM denies it by default — the precedence that makes a stray wildcard Deny airtight but a missing Allow silently block access.

### SCPs and permissions boundaries: caps on top of the Allow

The diagram above is complete for one standalone account and one identity policy. In an organization, two more policy types can cap the result. Neither grants anything.

| | Service control policy (SCP) | Permissions boundary |
|---|---|---|
| Attached to | The organization root, an OU, or an account | One IAM user or role |
| Caps | Every user and role in the member accounts, including the root user | The identity policies of that one user or role |
| Written by | The organization's central team | The account's administrator |
| Typical job | "Nobody in this OU leaves these Regions" | "Developers may create roles, but not powerful ones" |
| Does not cover | The management account and service-linked roles | Some same-account resource policies (see below) |

A request must pass every layer that applies:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    req(["API request"]) --> deny{"Deny in<br/>any policy?"}
    deny -->|"no"| scp{"SCP allows at<br/>every level?"}
    scp -->|"yes"| pb{"Boundary<br/>allows?"}
    pb -->|"yes"| idp{"Identity policy<br/>allows?"}
    idp -->|"yes"| ok(["ALLOW"])
    deny -->|"yes"| no(["DENY"])
    scp -->|"no"| no
    pb -->|"no"| no
    idp -->|"no"| no

    class req io
    class deny,scp,pb,idp mathOp
    class ok train
    class no lossN
```

*For an identity policy, the effective permission is the intersection of the three policy types. `AdministratorAccess` on a role gives nothing that the SCP or the boundary leaves out.*

**SCP example: a Region guardrail.** The `NotAction` list exempts global services, whose API calls go to `us-east-1`. Without the exemption, a policy whose Region list leaves out `us-east-1` blocks IAM and Route 53 for the whole OU.

```hcl
resource "aws_organizations_policy" "region_guard" {
  name = "region-guard"
  type = "SERVICE_CONTROL_POLICY"
  content = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "DenyOutsideApprovedRegions"
      Effect    = "Deny"
      NotAction = ["iam:*", "organizations:*", "route53:*", "cloudfront:*", "sts:*", "support:*"]
      Resource  = "*"
      Condition = {
        StringNotEquals = { "aws:RequestedRegion" = ["us-east-1", "eu-west-1"] }
        ArnNotLike      = { "aws:PrincipalARN" = "arn:aws:iam::*:role/break-glass" }
      }
    }]
  })
}

resource "aws_organizations_policy_attachment" "workloads" {
  policy_id = aws_organizations_policy.region_guard.id
  target_id = var.workloads_ou_id
}
```

Three SCP rules cause most incidents:

1. **Allow must exist at every level, and Deny needs only one.** AWS attaches `FullAWSAccess` to the root, each OU, and each account. If you detach it from one OU and attach nothing that allows, every account below that OU loses every action.
2. **An SCP cannot protect the management account.** Run no workloads there.
3. **The size is limited.** A policy holds 10,240 characters, and one root, OU, or account takes at most 10 SCPs. Merge statements before you reach the limit.

Test a new SCP on an OU that holds one account, and read CloudTrail for denied calls before you attach it higher. SCPs that force cost tags are in [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md). A **resource control policy (RCP)** is the counterpart for resources: it caps access to supported resources in your accounts even when the caller is outside the organization, which an SCP cannot do.

**Boundary example: let developers create roles without letting them become admin.** The permission `iam:CreateRole` with `iam:AttachRolePolicy` normally equals administrator access, because the holder can create an admin role and assume it. The boundary closes that path:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CreateRolesOnlyWithTheBoundary",
      "Effect": "Allow",
      "Action": ["iam:CreateRole", "iam:AttachRolePolicy", "iam:PutRolePolicy"],
      "Resource": "arn:aws:iam::111122223333:role/app/*",
      "Condition": {
        "StringEquals": {
          "iam:PermissionsBoundary": "arn:aws:iam::111122223333:policy/app-boundary"
        }
      }
    },
    {
      "Sid": "NeverRemoveOrEditTheBoundary",
      "Effect": "Deny",
      "Action": [
        "iam:DeleteRolePermissionsBoundary",
        "iam:CreatePolicyVersion",
        "iam:SetDefaultPolicyVersion",
        "iam:DeletePolicy"
      ],
      "Resource": [
        "arn:aws:iam::111122223333:role/app/*",
        "arn:aws:iam::111122223333:policy/app-boundary"
      ]
    }
  ]
}
```

The developer can attach `AdministratorAccess` to a role under `app/`, and the role still does only what `app-boundary` allows. The second statement matters as much as the first, because a developer who can edit `app-boundary` can remove the cap. Scope `iam:PassRole` to `role/app/*` as well, or the developer can hand an older privileged role to a Lambda function.

**The resource policy exception.** In the same account, a bucket policy that names an IAM **user** or a role **session** ARN grants access directly, and an implicit deny in the boundary does not stop it. A bucket policy that names the **role** ARN stays limited by the boundary. An explicit `Deny` in the boundary stops all of them, so write hard limits as `Deny` statements.

### IMDSv2: how an instance gets its role credentials

An instance profile does not put keys on disk. The Instance Metadata Service (IMDS) serves them over HTTP at the link-local address `169.254.169.254` (IPv6 `[fd00:ec2::254]` on Nitro instances, off by default). The SDK credential chain reads `iam/security-credentials/<role>` from it and refreshes the STS credentials before they expire. Any process that can send an HTTP request from the instance can do the same, so IMDS is the most common target of a server-side request forgery (SSRF) attack on AWS.

IMDSv1 is a plain `GET`. IMDSv2 adds a session token:

```bash
# Step 1: PUT opens a session. TTL is 1 to 21600 seconds (6 hours).
TOKEN=$(curl -sf -X PUT "http://169.254.169.254/latest/api/token" \
  -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")

# Step 2: every GET carries the token. With HttpTokens=required a GET without it gets 401.
ROLE=$(curl -sf -H "X-aws-ec2-metadata-token: $TOKEN" \
  http://169.254.169.254/latest/meta-data/iam/security-credentials/)
curl -sf -H "X-aws-ec2-metadata-token: $TOKEN" \
  "http://169.254.169.254/latest/meta-data/iam/security-credentials/$ROLE"
```

Use `-f` in scripts. Without it, curl stores an IMDS error body in `TOKEN` and exits 0, and every later call fails with a confusing 401.

Three properties of the token step block the common SSRF shapes:

| Property | What it blocks |
|----------|----------------|
| The token needs a `PUT` with a custom header | A typical SSRF bug lets the attacker choose a URL for a `GET`. It rarely lets the attacker choose the method and add headers |
| IMDS rejects a `PUT` that carries `X-Forwarded-For` | A misconfigured reverse proxy or open WAF forwards the request and adds that header, so the proxy cannot open a session |
| The `PUT` response has an IP TTL (hop limit) of 1 by default | The token packet dies after one hop, so it cannot reach a host behind a router. A container on a bridge network is one extra hop |

The token is valid only on the instance that created it.

```mermaid
sequenceDiagram
    participant App as App or SDK
    participant IMDS as IMDS 169.254.169.254
    participant Atk as SSRF via proxy
    App->>IMDS: PUT /latest/api/token, TTL header
    IMDS-->>App: token, IP TTL 1
    App->>IMDS: GET role name, token header
    IMDS-->>App: role name
    App->>IMDS: GET credentials, token header
    IMDS-->>App: role credentials
    Atk->>IMDS: GET credentials, no token
    IMDS-->>Atk: 401 when HttpTokens=required
    Atk->>IMDS: PUT token with X-Forwarded-For
    IMDS-->>Atk: rejected
```

The legitimate caller makes three calls: a `PUT` for the token, then a `GET` for the role name and one for the credentials, both with the token. An SSRF that can only make a header-less `GET`, or only pass through a proxy that adds `X-Forwarded-For`, never gets a token.

**The hop limit and containers.** With `HttpPutResponseHopLimit=1`, a pod or Docker container on a bridged network cannot receive the token. SDKs that try IMDSv2 first may wait for a timeout and then fall back to IMDSv1, which adds seconds to the first AWS call. AWS recommends a hop limit of `2` when the instance hosts containers. On EKS the better fix is to keep the limit at 1 and give pods their own identity with EKS Pod Identity or IRSA, so a pod has no reason to reach the node role at all.

<!-- clip token-reply-dies-at-the-container-bridge -->

**Enforce it in layers.** Each control covers a different gap:

```hcl
resource "aws_launch_template" "app" {
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"   # IMDSv1 off
    http_put_response_hop_limit = 1            # 2 only if containers need the node role
  }
}
```

1. Set the account default per Region: `aws ec2 modify-instance-metadata-defaults --http-tokens required --http-put-response-hop-limit 2`. It applies to new launches only and does not change running instances.
2. Turn on enforcement with `--http-tokens-enforced enabled`. A launch that would allow IMDSv1 then fails, whatever the AMI or launch template says. Across an organization, an AWS Organizations declarative policy sets the same thing for every account and Region.
3. Register AMIs with `--imds-support v2.0`. Instances from that AMI start with `HttpTokens=required` and hop limit 2. The setting cannot be undone on that AMI.
4. Before step 2, find the callers that still use IMDSv1. The CloudWatch metric `MetadataNoToken` counts IMDSv1 calls per instance. Update those agents and SDKs first.

Throttling is per instance, and link-local services (IMDS, Route 53 Resolver, NTP) share a 1,024 packets-per-second limit. Cache credentials until they near expiry instead of calling IMDS on every request.

### VPC + security group (Terraform)

```hcl
resource "aws_vpc" "main" { cidr_block = "10.0.0.0/16" }

resource "aws_subnet" "private_a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.1.0/24"   # 256 addresses (251 usable; AWS reserves 5)
  availability_zone = "us-east-1a"
}

resource "aws_security_group" "app" {
  vpc_id = aws_vpc.main.id
  ingress {                            # stateful: only allow from the ALB's SG
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
```

Security groups are **stateful** (return traffic auto-allowed) and allow-only; NACLs are **stateless** subnet-level and support explicit deny.

**In plain terms.** "The number after the slash is how many bits are locked as the network's identity; whatever bits are left are yours to hand out as addresses." So the prefix length and the host count move in opposite directions — a *bigger* number after the slash means a *smaller* subnet, which is the part that trips people up:

```
  total addresses  =  2 ^ (32 - prefix_length)
  usable addresses =  total - 5          (AWS reserves 5 in every subnet)
  subnets of size /m that fit in a /n  =  2 ^ (m - n)
```

| Symbol | What it is |
|--------|------------|
| `prefix_length` | The `/24` — count of leading bits fixed as the network portion |
| `32 - prefix_length` | Host bits left over; each one doubles the address count |
| The 5 reserved | Network address, VPC router, AWS DNS, one held for future use, and broadcast |
| VPC CIDR | The outer block (`10.0.0.0/16`) that every subnet must be carved from |

**Walk one example.** The `10.0.0.0/16` VPC and `10.0.1.0/24` subnet above:

```
  VPC   10.0.0.0/16   ->  2^(32-16) = 2^16  =  65,536 addresses total
  subnet 10.0.1.0/24  ->  2^(32-24) = 2^8   =     256 addresses
                                      minus 5 reserved  =  251 usable

  how many /24 subnets fit in the /16?   2^(24-16)  =  2^8  =  256

  smaller carve-outs, where the reservation really bites:
     /26  ->  2^6  =  64 addresses  -  5  =   59 usable   ( 7.8% lost)
     /28  ->  2^4  =  16 addresses  -  5  =   11 usable   (31.3% lost)
```

The fixed 5-address reservation is the term to remember, because it is a *constant* subtracted from an *exponential*: negligible in a /24 but a third of a /28. Sizing EKS subnets is where this bites hardest — with the VPC CNI every pod consumes a subnet IP, so a /24 per AZ caps you near 251 pods regardless of how much CPU the nodes have, and the failure mode is pods stuck in `ContainerCreating` with no obvious cause.

### VPC Flow Logs: which rule dropped the packet

A flow log records the metadata of IP traffic at a network interface: addresses, ports, protocol, bytes, and `ACCEPT` or `REJECT`. It does not record payloads. AWS collects it outside the traffic path, so it adds no latency.

```hcl
resource "aws_flow_log" "vpc" {
  vpc_id                   = aws_vpc.main.id
  traffic_type             = "ALL"
  log_destination_type     = "s3"
  log_destination          = aws_s3_bucket.flow_logs.arn
  max_aggregation_interval = 60       # seconds: 60 or 600 (default 600)

  # $$ stops Terraform from interpolating. The default format lacks the last four fields.
  log_format = "$${interface-id} $${srcaddr} $${dstaddr} $${srcport} $${dstport} $${protocol} $${packets} $${bytes} $${start} $${end} $${action} $${log-status} $${pkt-srcaddr} $${pkt-dstaddr} $${flow-direction} $${traffic-path}"

  destination_options {
    file_format                = "parquet"
    hive_compatible_partitions = true
    per_hour_partition         = true
  }
}
```

You cannot change the format after creation, so choose the fields first. `pkt-srcaddr` and `pkt-dstaddr` are the ones people miss. Behind a NAT gateway, `srcaddr` and `dstaddr` can show the gateway's address, and only the `pkt-` fields show the real endpoint. For traffic between EKS pods, the format also has fields such as `eks-pod-name` and `eks-pod-namespace`.

**Read the pattern, because the record does not name the rule.** Security groups are stateful and NACLs are stateless, and that difference shows in the records:

| Records for one connection attempt | Likely cause |
|---|---|
| One inbound `REJECT` | A security group or an inbound NACL rule blocks it |
| Inbound `ACCEPT`, then outbound `REJECT` for the reply | The NACL has no outbound rule for ephemeral ports. A security group would have allowed the reply |
| Inbound `ACCEPT` only, with no reply | The packet reached the interface. Check the application and the host firewall |
| No record at all | Routing, DNS, or a path that never reached this interface |

<!-- clip reply-dies-at-the-stateless-rule -->

```sql
-- Athena: top rejected sources for one database subnet
SELECT pkt_srcaddr, dstport, count(*) AS attempts
FROM flow_logs
WHERE action = 'REJECT' AND dstport = 5432
GROUP BY pkt_srcaddr, dstport
ORDER BY attempts DESC
LIMIT 20;
```

**What a flow log does not show.** It skips queries to the Amazon DNS server, instance metadata at `169.254.169.254`, Amazon Time Sync, and DHCP. DNS exfiltration through the VPC resolver is therefore invisible here, so turn on Route 53 Resolver query logging for that. Delivery is best effort: about 5 minutes to CloudWatch Logs and about 10 minutes to S3. A record with the status `SKIPDATA` means that some flows were lost.

**Cost control.** Flow logs are billed as vended logs by ingested volume. A 60-second interval produces more records than a 600-second one. On Nitro instances the interval is always 60 seconds or less, whatever you set. Send full logs to S3 for Athena, and if you need alarms, send only `REJECT` traffic to CloudWatch Logs.

### EC2 launch + Auto Scaling

```hcl
resource "aws_autoscaling_group" "web" {
  min_size            = 2          # one per AZ minimum for HA
  max_size            = 10
  desired_capacity    = 2
  vpc_zone_identifier = [aws_subnet.private_a.id, aws_subnet.private_b.id]
  target_group_arns   = [aws_lb_target_group.web.arn]
  health_check_type   = "ELB"      # replace if the LB health check fails, not just EC2 status
}
```

### RDS Multi-AZ instance, Multi-AZ cluster, and read replicas

| Deployment | Copies | Replication | Standby readable? | Failover |
|------------|--------|-------------|-------------------|----------|
| Multi-AZ DB instance | Primary + 1 standby, 2 AZs | Synchronous block-level | No | ~60-120 s, DNS flip |
| Multi-AZ DB cluster (MySQL, PostgreSQL) | Writer + 2 readers, 3 AZs | Semisynchronous: commit waits for 1 of 2 readers | Yes, through the reader endpoint | Typically under 35 s |
| Read replica | Primary + up to 15 replicas | Asynchronous | Yes | Manual promotion |


```hcl
resource "aws_db_instance" "orders" {
  engine               = "postgres"
  instance_class       = "db.r8g.large"
  allocated_storage    = 100
  multi_az             = true     # synchronous standby in another AZ -> ~60-120s failover
  backup_retention_period = 7     # automated daily snapshots + 5-min PITR
  storage_encrypted    = true
}
```

Multi-AZ DB instance = **HA** (synchronous standby, automatic failover, not readable). Multi-AZ DB cluster = **HA and read capacity** (two readable standbys, semisynchronous, lower commit latency than the DB instance mode because the writer waits for the faster of two readers, not for a block-level mirror). Read replicas = **scale reads** (asynchronous, readable, can promote). The cluster mode runs only on instance classes with local NVMe (`db.m6gd`, `db.r6gd`, `db.r8gd` and similar), and its failover time grows with replica lag, because a reader must apply outstanding transactions before it is promoted. The acknowledgment of a reader means that it has received the change, not that it has applied it, so a queue can build up behind it. On PostgreSQL the reader with the lowest lag must empty its queue, on MySQL both readers must. For DB internals see [../../database/](../../database/README.md).

<!-- clip reader-acks-before-it-can-take-over -->

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph MAZ["Multi-AZ DB instance: high availability"]
        App1(["app writes"])
        Pri1[("primary")]
        Stb1[("standby")]
        App1 --> Pri1
        Pri1 -.->|"sync · not readable<br/>failover ~60-120s"| Stb1
    end

    subgraph RR["Read replicas — scale reads"]
        App2(["app writes"])
        App3(["app reads"])
        Pri2[("primary")]
        Rep2[("replica")]
        App2 --> Pri2
        App3 --> Rep2
        Pri2 -->|"async · readable<br/>promotable"| Rep2
    end

    class App1,App2,App3 io
    class Pri1,Pri2 base
    class Stb1,Rep2 frozen
```

A Multi-AZ DB instance keeps a synchronous standby that is never readable, purely for a ~60-120s automatic failover (the Multi-AZ DB cluster mode in the table above replaces it with two readable standbys); read replicas are asynchronous, readable copies that offload read traffic and can be promoted to a standalone primary. These are different problems, which is why production systems often run both at once (see the RDS Multi-AZ vs read replicas question in §12).

### Route 53 failover

```hcl
resource "aws_route53_record" "api" {
  zone_id = var.zone_id
  name    = "api.example.com"
  type    = "A"
  set_identifier = "primary"
  failover_routing_policy { type = "PRIMARY" }
  health_check_id = aws_route53_health_check.primary.id
  alias {
    name                   = aws_lb.primary.dns_name
    zone_id                = aws_lb.primary.zone_id
    evaluate_target_health = true
  }
}
```

---

## 7. Real-World Examples

- **Netflix** runs almost entirely on AWS across thousands of EC2/ASG instances, multi-Region active-active, with Route 53 + their own Zuul gateway; chaos engineering (Chaos Monkey) validates AZ-failure resilience.
- **Airbnb** moved from a Rails monolith on EC2 to services on EKS, using RDS/Aurora for transactional data and S3 + Glacier for the photo archive with lifecycle policies.
- **A typical SaaS** uses the 3-tier pattern above: ALB -> EKS in private subnets -> Aurora Multi-AZ, with S3 for uploads behind CloudFront, EKS Pod Identity for per-service S3 access, and Route 53 latency routing across two Regions.
- **Data lakes**: S3 Standard for hot partitions, Intelligent-Tiering or lifecycle rules transitioning to Glacier Deep Archive after 90 days, cutting storage cost ~95% on cold data.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| HA model | Single large EC2 | ASG across AZs + ELB | Resilience vs simplicity |
| DB resilience | Multi-AZ (HA) | Read replicas (scale) | Failover vs read throughput (often both) |
| Storage | EBS (block, per-instance) | S3 (object, shared, durable) | Latency/POSIX vs durability/scale |
| Load balancer | ALB (L7 routing) | NLB (L4, static IP, speed) | Smart routing vs raw performance |
| Egress | NAT Gateway | VPC Gateway/Interface Endpoint | Cost (NAT ~$0.045/GB) vs reach |
| Compute pricing | On-Demand | Spot / Savings Plans | Flexibility vs up-to-90% savings ([finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)) |
| Identity | Access keys | IAM roles (STS) | Convenience vs security |

---

## 9. When to Use / When NOT to Use

**Use AWS managed services when:** you want to offload operational toil (RDS, EKS, ELB), need proven Multi-AZ durability, are building net-new and want to move fast, or your scale/burst patterns favor elastic pay-per-use. The default for most cloud-native architectures.

**Reconsider when:** strict data-residency or regulatory constraints rule out a Region; predictable steady-state workloads where on-prem/colo is cheaper at scale; you're locked into a heavily multi-cloud strategy (then prefer portable primitives — see [gcp_and_azure_essentials](../gcp_and_azure_essentials/gcp_and_azure_essentials.md)); or ultra-low-latency hardware needs that VMs can't meet. Also avoid self-managing what AWS manages well (don't run your own Postgres on EC2 without a strong reason).

---

## 10. Common Pitfalls

**Pitfall 1 — Database in a public subnet with an open security group.**

```hcl
# BROKEN: RDS reachable from the entire internet on 5432
resource "aws_db_instance" "orders" {
  publicly_accessible = true
}
resource "aws_security_group_rule" "db_open" {
  type        = "ingress"
  from_port   = 5432
  to_port     = 5432
  protocol    = "tcp"
  cidr_blocks = ["0.0.0.0/0"]   # the entire internet can attempt to connect
}
```

```hcl
# FIX: private subnet, allow only the app's security group
resource "aws_db_instance" "orders" {
  publicly_accessible    = false
  db_subnet_group_name   = aws_db_subnet_group.private.name
  vpc_security_group_ids = [aws_security_group.db.id]
}
resource "aws_security_group_rule" "db_from_app" {
  type                     = "ingress"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.app.id   # only app tier
  security_group_id        = aws_security_group.db.id
}
```

**Pitfall 2 — Single-AZ deployment.** Putting all instances and a non-Multi-AZ RDS in one AZ means an AZ outage (which happens) takes you fully down. FIX: spread ASG across 2+ AZs and enable RDS `multi_az = true`.

**Pitfall 3 — Wildcard IAM policies.** `"Action": "*", "Resource": "*"` grants full account access; a leaked key is then catastrophic. FIX: scope actions and resources, add conditions, use roles with short-lived STS credentials, and run IAM Access Analyzer.

**Pitfall 4 — NAT Gateway data charges for S3.** Routing S3 traffic through NAT costs ~$0.045/GB processed. FIX: add an **S3 Gateway VPC Endpoint** (free) so S3 traffic bypasses NAT entirely.

**Pitfall 5: IMDSv1 left on behind a reverse proxy.** An app has an SSRF bug or a proxy that forwards any URL. The attacker sends a `GET` to `http://169.254.169.254/latest/meta-data/iam/security-credentials/<role>` and receives the instance role's keys. The 2019 Capital One breach followed this path: a misconfigured WAF forwarded requests to the metadata service, and the role it exposed could list and read S3 buckets.

<!-- clip one-plain-get-takes-the-role-keys -->

```hcl
# BROKEN: IMDSv1 allowed, so a header-less GET returns credentials
metadata_options {
  http_endpoint = "enabled"
  http_tokens   = "optional"
}
```

```hcl
# FIX: token required, hop limit 1, and the role scoped to what the app needs
metadata_options {
  http_endpoint               = "enabled"
  http_tokens                 = "required"
  http_put_response_hop_limit = 1
}
```

IMDSv2 does not fix an over-broad role. Scope the role too, so a stolen credential reaches only what the app itself needs.

**The idea behind it.** "Every per-GB price in AWS is a monthly bill waiting for you to multiply it by your actual traffic." The rates look trivial in isolation; the arithmetic is what turns a routing decision into a line item:

```
  monthly cost  =  rate_per_GB  x  GB_moved_per_month
  monthly cost  =  rate_per_GB_month  x  GB_stored          (for storage)
```

| Symbol | What it is |
|--------|------------|
| `$0.045/GB` | NAT Gateway *processing*, charged on top of the hourly NAT charge and any egress |
| Gateway Endpoint | A route-table entry sending S3/DynamoDB traffic off the NAT path — no data charge |
| `$/GB-month` | Storage rate; multiplied by bytes at rest, not bytes moved |
| Lifecycle rule | Automatic transition between storage classes after N days |

**Walk one example.** Both cost claims in this module, worked backwards and forwards:

```
  NAT -> Gateway Endpoint (the ~$600/month saving in §14)
    600 / 0.045  =  13,333 GB/month  =  ~13 TB of S3 traffic that was crossing NAT
    after the endpoint: same 13 TB, $0/GB processing        -> saving is the full $600

  S3 lifecycle to Deep Archive (the "~95%" claim in §7), 10 TB of cold data
    Standard      10240 GB x $0.023    =  $235.52 / month
    Deep Archive  10240 GB x $0.00099  =  $10.14  / month
    reduction  =  (0.023 - 0.00099) / 0.023  =  95.7%
```

Both are one-line configuration changes — a route-table entry and a lifecycle rule — with no application impact, which is why they are the first two things to check on any surprising AWS bill. The Deep Archive figure carries a real tradeoff the percentage hides, though: retrieval takes up to 12 hours, so the 95.7% only applies to data you genuinely will not read.

While on the subject of nines, S3's headline durability is a different quantity from the availability table in §2 — it describes bytes lost, not requests failed:

```
  11 nines durability  =  99.999999999%  ->  annual loss probability per object = 1e-11

  10,000,000 objects x 1e-11  =  0.0001 objects lost per year
                              ->  expect to lose ONE object every 10,000 years
```

Durability that high means media failure stops being the risk worth designing against; the realistic ways to lose S3 data are an accidental delete, a bad lifecycle rule, or a compromised credential. None of those are covered by the eleven nines, which is exactly why versioning, MFA-delete, and Object Lock exist.

---

## 11. Technologies & Tools

| Tool/Service | Purpose |
|--------------|---------|
| IAM / IAM Identity Center | Identity, roles, SSO |
| AWS Organizations (SCPs, RCPs) | Permission caps for every account in an OU |
| VPC Flow Logs + Athena | Record accepted and rejected flows, and query them |
| EC2 Instance Metadata Service (IMDSv2) | Instance role credentials and metadata, session-token access |
| VPC, Security Groups, NACLs | Networking and isolation |
| EC2 / Auto Scaling / EKS | Compute (VMs, scaling, Kubernetes) |
| S3 / EBS / EFS | Object / block / shared-file storage |
| ELB (ALB/NLB/GWLB) | Load balancing ([cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md)) |
| Route 53 | DNS, health checks, routing policies |
| RDS / Aurora | Managed relational DB ([../../database/](../../database/README.md)) |
| CloudWatch / CloudTrail | Metrics/logs / API audit ([observability_metrics_prometheus](../observability_metrics_prometheus/observability_metrics_prometheus.md)) |
| Terraform / CloudFormation / CDK | IaC ([infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md)) |
| AWS Well-Architected Tool | Pillar-based architecture review |

---

## 12. Interview Questions with Answers

**Q: What is the difference between a Region and an Availability Zone, and why does it matter for design?**
**Short:** A Region is a geographic area with at least 3 independent Availability Zones, and spreading resources across AZs protects against a data-center-level outage.
A Region is a geographic area (e.g., us-east-1); an Availability Zone is one or more discrete data centers within a Region with independent power/cooling/networking, and each Region has at least 3 AZs. It matters because AZs fail independently, so spreading instances and using Multi-AZ managed services gives you fault tolerance against a data-center-level outage. Always deploy across at least two AZs for any production workload.

**Q: Explain IAM roles vs IAM users and when to use each.**
**Short:** IAM users hold long-lived credentials for humans or legacy apps, while IAM roles have no permanent credentials and are assumed via STS for short-lived tokens, cutting leak blast radius.
An IAM user has long-lived credentials (password/access keys) tied to a human or legacy app; an IAM role has no permanent credentials and is *assumed* via STS to get temporary tokens (default 1-hour). Use roles for workloads (EC2 instance profiles, EKS Pod Identity or IRSA, cross-account access) and for humans via SSO, because temporary credentials drastically reduce the blast radius of a leak. Reserve users for break-glass or systems that genuinely can't assume roles, and rotate their keys.

**Q: Security groups vs network ACLs: what's the difference?**
**Short:** Security groups are stateful, instance-level, allow-only rules with automatic return traffic, while NACLs are stateless, subnet-level, and support explicit allow and deny rules.
Security groups are stateful, instance/ENI-level, allow-only rules — return traffic is automatically permitted. NACLs are stateless, subnet-level, and support both allow and explicit deny, so you must define inbound and outbound rules separately. Use security groups as the primary control (they're easier and stateful) and NACLs for coarse subnet-wide deny rules like blocking a bad CIDR.

**Q: RDS Multi-AZ vs read replicas: what problem does each solve?**
**Short:** Multi-AZ gives automatic HA failover (one unreadable standby in instance mode, two readable standbys in cluster mode), while read replicas are asynchronous readable copies that scale reads.
A Multi-AZ DB instance keeps one synchronous standby in another AZ for automatic failover (~60-120s), and that standby is not readable. A Multi-AZ DB cluster (RDS for MySQL and PostgreSQL) runs a writer plus two readers in three AZs with semisynchronous replication, so the standbys serve reads through the reader endpoint and failover is typically under 35 seconds. Read replicas are asynchronous copies you can read from to scale read traffic, and they can be promoted to standalone primaries. They solve different problems, HA vs read scaling, and are often used together: Multi-AZ for resilience plus replicas for read-heavy workloads.

**Q: How do you choose between ALB and NLB?**
**Short:** Choose ALB for Layer-7 HTTP features like path-based routing and WAF integration, and NLB for Layer-4 TCP/UDP needing ultra-low latency, massive throughput, or a static IP.
Choose ALB for HTTP/HTTPS/gRPC when you need Layer-7 features: path/host-based routing, WAF integration, TLS termination, and sticky sessions. Choose NLB for Layer-4 TCP/UDP when you need ultra-low latency, millions of requests per second, a static IP, or to preserve the client source IP. A common pattern is NLB in front of ALB only when you specifically need NLB's static IP plus ALB's routing.

**Q: What gives S3 its durability, and what are the storage classes for?**
**Short:** S3 stores objects across at least three AZs for eleven nines of durability, and storage classes trade latency and cost, from single-AZ Express One Zone through Standard to Glacier Deep Archive.
S3 stores objects redundantly across multiple devices in at least three AZs, yielding 99.999999999% (11 nines) durability; statistically you'd lose one object in 10 million every 10,000 years. Storage classes trade retrieval latency/cost for storage cost: Standard for hot data, Standard-IA and Glacier Instant for infrequent access, and Glacier Flexible/Deep Archive for archives (minutes to 12 hours retrieval). S3 Express One Zone is the exception to the multi-AZ rule: a directory bucket in a single AZ with single-digit-millisecond access, for hot data next to compute. Use lifecycle policies to transition data automatically and cut cost by up to ~95% on cold data.

**Q: How does EC2 Auto Scaling decide when and how to scale?**
**Short:** An Auto Scaling Group scales via target tracking, step scaling on CloudWatch alarms, or scheduled policies, replacing unhealthy instances found by EC2 status or ELB health checks.
An Auto Scaling Group has min/desired/max sizes and scaling policies — target tracking (e.g., keep CPU at 50%), step scaling on CloudWatch alarms, or scheduled scaling. It uses health checks (EC2 status or ELB) to replace unhealthy instances and launches new ones from a launch template across the configured AZs. Set the health check type to `ELB` so an instance failing the application health check (not just the hypervisor check) gets replaced.

**Q: What's the role of a NAT Gateway, and how can it bite you on cost?**
**Short:** A NAT Gateway lets private-subnet instances reach the internet outbound, but it bills per hour plus per GB processed, so high-volume egress gets expensive without VPC endpoints.
A NAT Gateway lets instances in private subnets make outbound internet connections (e.g., to download packages) without being inbound-reachable. It charges per hour (~$0.045) plus ~$0.045 per GB processed, so high-volume egress — especially to S3 or other AWS services routed through it — gets expensive fast. Use VPC Gateway Endpoints for S3/DynamoDB (free) and Interface Endpoints (PrivateLink) for other services to bypass NAT.

**Q: Walk through the six pillars of the Well-Architected Framework.**
**Short:** The six pillars are Operational Excellence, Security, Reliability, Performance Efficiency, Cost Optimization, and Sustainability, reviewed recurringly rather than checked once.
Operational Excellence (run and monitor systems, automate, learn from failures), Security (least privilege, defense in depth, encryption), Reliability (recover from failure, scale horizontally, test recovery), Performance Efficiency (use the right resource types, scale, experiment), Cost Optimization (right-size, use the right pricing model, measure), and Sustainability (minimize resource use and carbon footprint). It's a recurring review lens, not a one-time checklist — you run a Well-Architected Review to surface risks against each pillar.

**Q: How does EKS differ from running Kubernetes on EC2 yourself?**
**Short:** EKS provides a managed, Multi-AZ control plane that AWS patches and scales, while self-managed Kubernetes on EC2 leaves you operating etcd, upgrades, and control-plane HA yourself.
EKS provides a managed, Multi-AZ Kubernetes control plane (API server, etcd) that AWS patches and scales, while you manage the worker nodes (managed node groups, Karpenter, Fargate), or hand the nodes to AWS too with EKS Auto Mode. Self-managed Kubernetes on EC2 gives full control but you operate the control plane, including etcd backups, upgrades, and HA. Choose EKS to offload the hardest operational part (the control plane) and integrate with IAM via EKS Pod Identity; see [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md).

**Q: When does EKS Auto Mode cost more than it saves, and what do you give up?**
**Short:** Auto Mode adds about 12% of the EC2 price per managed instance and takes away SSH, custom AMIs, and node lifetimes over 21 days, so it pays off only when node toil costs more than the fee.
Auto Mode charges a management fee per instance it launches, about 12% of the On-Demand EC2 price (a c6a.4xlarge is $0.612/hour plus $0.07344/hour), on top of the $0.10/hour cluster fee, and AWS states the fee is independent of the purchase option, so a Spot node or one covered by a Savings Plan still pays the full fee while only its EC2 part is discounted. In return AWS runs Karpenter, the VPC CNI, EBS CSI, the load balancer controller, and node patching. You lose SSH and SSM access to nodes, custom AMIs (nodes are locked-down Bottlerocket), and long-lived nodes, because every node is replaced within 21 days. For a 500-node fleet the fee is roughly $26,800 a month at that instance size (500 x $0.07344 x 730 hours), which buys a platform engineer; for a 20-node cluster run by a product team it is far less than the time spent upgrading add-ons.

**Q: When would you put data in S3 Express One Zone instead of S3 Standard?**
**Short:** When the workload makes many small reads or writes from compute in the same AZ, such as ML training shards or analytics scratch, and a durable copy lives elsewhere, since Express stores data in one AZ.
Express One Zone stores objects in a directory bucket in one AZ, gives single-digit-millisecond access with session-based auth (`CreateSession`), and since April 2025 charges $0.00003 per 1,000 GETs against Standard's $0.0004, but $0.11/GB-month storage against $0.023. That trade only pays when a byte is read many times in small requests: the storage premium of $0.087/GB-month is covered only after about 235,000 GETs per GB per month. The bigger constraint is placement: an AZ outage makes the bucket unavailable, and the class is designed for 99.95% availability, not multi-AZ resilience, so put compute in the same AZ, keep the source of truth in a regional bucket, and treat Express as a cache or scratch tier.

**Q: How would you give an application running on EKS access to a specific S3 bucket securely?**
**Short:** Bind a least-privilege IAM role to the pod's service account with EKS Pod Identity (IRSA on Fargate or Windows), so the pod gets temporary credentials instead of node-wide instance-profile access.
Use EKS Pod Identity: create an IAM role with a least-privilege policy scoped to that bucket, trust the single principal `pods.eks.amazonaws.com`, create an EKS Pod Identity association from the role to the namespace and service account, and run the pod under that service account. The Pod Identity Agent DaemonSet hands the pod temporary credentials, with no static keys in the container and no per-cluster OIDC provider, so the same role serves every cluster through identical associations. Pod Identity does not run on Fargate, Windows EC2 nodes or self-managed clusters; there use IRSA (IAM Roles for Service Accounts), which trusts the cluster's OIDC provider with a `sub` condition naming the exact service account. Either way this is far safer than node-wide instance-profile permissions, which would grant access to every pod on the node; restrict IMDS so pods cannot fall back to the node role. See [workload_identity_and_federation](../kubernetes_security/workload_identity_and_federation.md) for the two side by side.

**Q: What does IMDSv2 protect against, and how does it work?**
**Short:** IMDSv2 requires a session token from a PUT with a custom header, so an SSRF or open proxy that can only send a plain GET cannot read the instance role credentials.
IMDSv1 answers any `GET` to `169.254.169.254`, so an SSRF bug or a reverse proxy that forwards arbitrary URLs can read `iam/security-credentials/<role>` and steal the instance role's keys. IMDSv2 makes the caller first send `PUT /latest/api/token` with `X-aws-ec2-metadata-token-ttl-seconds` (1 to 21,600 seconds), then send the token in `X-aws-ec2-metadata-token` on every `GET`. IMDS also rejects a token `PUT` that carries `X-Forwarded-For`, and the `PUT` response has an IP hop limit of 1 by default, so a proxy or a host one router away cannot get a token. Set `HttpTokens=required` in the launch template, set the account default and enforcement per Region, and watch the `MetadataNoToken` metric to find callers that still use IMDSv1 before you switch it off.

**Q: Why do containers on an EC2 node sometimes hang on their first AWS call after you require IMDSv2?**
**Short:** The token response has an IP hop limit of 1, and the container bridge counts as an extra hop, so the SDK waits for a token that never arrives before it gives up or falls back.
The IMDSv2 `PUT` response leaves with an IP TTL equal to `HttpPutResponseHopLimit`, which defaults to 1. A container on a bridged network is one more hop from IMDS than the host, so the token packet is dropped. SDKs that try IMDSv2 first then wait for a timeout and some fall back to IMDSv1; with IMDSv1 disabled the call fails. AWS recommends a hop limit of 2 for instances that host containers. On EKS a better answer is to keep the hop limit at 1 and give each pod its own role through EKS Pod Identity or IRSA, so pods never need the node role.

**Q: What are the main ways to reduce VPC data transfer and egress costs?**
**Short:** Keep traffic in-Region and in-AZ, use VPC Gateway Endpoints for S3/DynamoDB to skip NAT charges, and use PrivateLink or peering instead of the internet for cross-VPC traffic.
Keep traffic in-Region and in-AZ where possible (cross-AZ transfer is billed, internet egress more so), use VPC Gateway Endpoints for S3/DynamoDB to avoid NAT data charges, and place chatty services in the same AZ when latency and cost matter more than AZ isolation. For cross-VPC or cross-account traffic, use PrivateLink or peering instead of routing through the internet, and use CloudFront to offload origin egress. Tag and monitor with Cost Explorer to find the biggest transfer line items — see [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md).

**Q: How does IAM resolve a conflict when one policy allows an action and another explicitly denies it?**
**Short:** An explicit Deny in any evaluated IAM policy always wins over an Allow, and if neither an explicit Deny nor Allow exists, IAM denies the request by default.
An explicit Deny in any evaluated policy always wins, overriding any Allow; if no explicit Deny exists, the request needs at least one explicit Allow or IAM denies it by default. This is the evaluation order shown in the module's IAM decision flowchart in section 6: check for an explicit Deny first, then check for an explicit Allow, defaulting to Deny if neither is found. The practical trap is asymmetric — a single stray wildcard Deny statement is airtight and blocks access everywhere it applies, while a missing Allow silently blocks access too, since IAM never grants access by default. This is also why Pitfall 3's wildcard `"Action": "*", "Resource": "*"` policy is so dangerous: an overly broad Allow with no offsetting Deny grants everything a leaked key's holder could want. When debugging an unexplained "access denied," look for an explicit Deny before assuming an Allow is simply missing.

**Q: A role has AdministratorAccess but gets AccessDenied. What do you check?**
**Short:** Check what caps the role: an SCP on the account or a parent OU, a permissions boundary, a session policy, or an explicit Deny in the resource policy or an endpoint policy.
Check the policies that cap a role, because an identity policy alone does not decide the result. An SCP must allow the action at the root, at every OU on the path, and at the account. If the role has a permissions boundary, the boundary must allow it too, and so must any session policy passed at `AssumeRole`. Then look for an explicit Deny in the bucket, key, or VPC endpoint policy. The error text often names the type of policy that denied the call, so read it before you change anything. An account administrator cannot fix an SCP denial, because only the organization's administrators can edit SCPs.

**Q: What is the difference between an SCP and a permissions boundary?**
**Short:** An SCP caps every user and role in an account or OU and is set by the organization, while a permissions boundary caps one IAM user or role and is set inside the account.
Both set a maximum and grant nothing. The difference is the scope and the owner. An SCP is attached in AWS Organizations and covers every principal in the member accounts, including the root user. A permissions boundary is a managed policy attached to a single user or role. Use an SCP for rules with no exceptions, such as allowed Regions or "nobody disables CloudTrail". Use a boundary to delegate role creation to developers. Remember the gaps: an SCP does not affect the management account or service-linked roles.

**Q: How do you let developers create IAM roles without giving them a path to admin?**
**Short:** Allow iam:CreateRole only with a condition that the new role carries a fixed permissions boundary, and deny any call that removes or edits that boundary.
Allow `iam:CreateRole`, `iam:AttachRolePolicy` and `iam:PutRolePolicy` only when the condition key `iam:PermissionsBoundary` equals your boundary policy's ARN. Any role they create is then capped by that boundary, even if they attach `AdministratorAccess`. Deny `iam:DeleteRolePermissionsBoundary` and every action that creates a new version of the boundary policy, or they can lift the cap. Restrict `iam:PassRole` to the same role path, because passing an existing privileged role to a compute service is the other way to escalate.

**Q: How do you use VPC Flow Logs to tell a security group block from a NACL block?**
**Short:** An inbound ACCEPT followed by an outbound REJECT for the reply points to a NACL, because security groups are stateful and would let the reply through.
Look at both directions of the connection. Security groups allow return traffic automatically, so a security group block appears as a single inbound REJECT. A NACL checks each direction, so a missing outbound rule for ephemeral ports appears as an inbound ACCEPT and an outbound REJECT. A single inbound REJECT alone does not separate the two, so check the inbound NACL rules as well. If there is no record at all, the packet never reached the interface, and you should check routes and DNS.

**Q: How do you choose an EC2 instance family for a given workload?**
**Short:** Match the family to the bottleneck — compute-optimized for CPU-bound jobs, memory-optimized for in-memory databases, storage-optimized for local IOPS — but start on general purpose until profiling says otherwise.
Match the family to the resource the workload is bound by: compute-optimized (c) for CPU-bound jobs, memory-optimized (r/x) for in-memory databases, and accelerated (p/g/inf) for GPU workloads. General purpose (m, t) covers balanced web/app servers: t3.micro is burstable for spiky-but-light traffic, while m8i.large (Intel Xeon 6) suits steady balanced load. Storage-optimized (i, d) instances like i8g.large add local NVMe for high local IOPS workloads such as caches or scratch space. Graviton (ARM) variants of most families give better price-performance for workloads that don't need x86-specific binaries: c8g/r8g/i8g on Graviton4, and m9g/c9g/r9g on Graviton5. Default to general purpose until profiling shows you're actually CPU-, memory-, or IOPS-bound, then move to the matching specialized family.

**Q: When would you choose io2 Block Express over the default gp3 EBS volume?**
**Short:** Choose io2 Block Express only when you need beyond gp3's 80,000 IOPS ceiling, sub-500-microsecond latency, 99.999% durability, or Multi-Attach — not merely for high IOPS.
Choose io2 Block Express when you need more than gp3's 80,000 IOPS ceiling, consistently sub-500-microsecond latency, 99.999% volume durability, or Multi-Attach — not merely "high IOPS," because gp3 now covers most of that range. gp3 is the default general-purpose SSD, baselined at 3000 IOPS and 125 MiB/s, and you provision beyond that up to 80,000 IOPS (500 IOPS per GiB, so 160 GiB or larger) and 2,000 MiB/s independently of capacity. io2 Block Express scales to 256,000 IOPS and 4,000 MiB/s per volume, and its durability is two orders of magnitude better than gp3's 99.8-99.9% — that durability difference, not raw IOPS, is often the real reason a critical database sits on io2. For big sequential workloads like log ingestion or a data lake, st1 (HDD, up to 500 MiB/s throughput) is cheaper than either SSD type since sequential throughput, not IOPS, is the bottleneck. Start every volume on gp3 and only move to io2 Block Express once a measured requirement — IOPS above 80,000, tail latency, or durability — actually exceeds what gp3 provides.

**Q: What's the tradeoff between On-Demand, Spot, and Savings Plans pricing on EC2?**
**Short:** On-Demand costs the most with full flexibility, Savings Plans trade a 1- or 3-year commitment for a lower rate on steady capacity, and Spot saves up to 90% but can be reclaimed with little notice.
On-Demand offers full flexibility at the highest price, Savings Plans cut cost via a 1- or 3-year commitment, and Spot can save up to 90% but may be reclaimed with little notice. On-Demand has no commitment and no discount — the baseline for unpredictable or short-lived workloads. Savings Plans (and Reserved Instances) trade a 1- or 3-year commitment for a lower effective hourly rate on steady-state, predictable capacity. Spot instances bid on AWS's unused capacity for up to 90% off On-Demand, but AWS can reclaim them with a two-minute interruption warning, so they suit fault-tolerant, stateless, or checkpointable workloads like batch jobs and CI runners, not a primary database. Mix all three in one fleet — Savings Plans for the steady baseline, Spot for elastic burst capacity, and On-Demand as the fallback when Spot is unavailable.

---

## 13. Best Practices

- **Least privilege everywhere**: scoped IAM policies, roles over keys, IAM Access Analyzer, MFA on root.
- **Cap permissions above the account**: SCPs for rules with no exceptions, permissions boundaries wherever developers create roles.
- **Turn on VPC Flow Logs** before you need them, with the `pkt-srcaddr` and `pkt-dstaddr` fields.
- **Multi-AZ by default**: ASG across 2+ AZs, RDS `multi_az = true`, AZ-aware NAT.
- **Private by default**: DBs/app tiers in private subnets; only LBs/bastions are public.
- **Provision with IaC** ([infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md)); never click-ops production.
- **Encrypt at rest and in transit**: KMS for EBS/S3/RDS, TLS on ELB.
- **Use VPC Endpoints** for S3/DynamoDB to cut NAT cost and keep traffic private.
- **Tag for cost and ownership** from day one ([cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)).
- **Run Well-Architected Reviews** periodically against all six pillars.

---

## 14. Case Study

### Scenario: A startup's "it works" architecture survives a load test but fails an AZ outage

A startup launched on a single m5.large EC2 running both the app and a self-managed Postgres, with an Elastic IP and a wide-open security group. It worked in demos. Then us-east-1a had a partial outage, the instance went unreachable, and there was no standby — full outage for 4 hours plus a manual database restore.

```hcl
# BROKEN: single instance, single AZ, DB on the same box, open SG
resource "aws_instance" "app" {
  ami           = "ami-123"
  instance_type = "m5.large"
  subnet_id     = aws_subnet.public_a.id   # one AZ
  # Postgres installed on the same instance, Elastic IP, SG allows 0.0.0.0/0
}
```

```hcl
# FIX: 3-tier, Multi-AZ, managed DB, private subnets
resource "aws_autoscaling_group" "app" {
  min_size            = 2
  max_size            = 8
  vpc_zone_identifier = [aws_subnet.private_a.id, aws_subnet.private_b.id]  # 2 AZs
  target_group_arns   = [aws_lb_target_group.app.arn]
  health_check_type   = "ELB"
}

resource "aws_lb" "app" {                  # ALB in public subnets, app stays private
  load_balancer_type = "application"
  subnets            = [aws_subnet.public_a.id, aws_subnet.public_b.id]
  security_groups    = [aws_security_group.alb.id]   # 443 from internet only
}

resource "aws_db_instance" "orders" {      # managed, Multi-AZ, encrypted, private
  engine                  = "postgres"
  instance_class          = "db.r8g.large"
  multi_az                = true
  publicly_accessible     = false
  storage_encrypted       = true
  backup_retention_period = 7
}
```

After the redesign, an AZ failure now drains traffic to the healthy AZ via the ALB health checks, the ASG launches replacement instances, and RDS fails over to its standby automatically in ~90 seconds. Route 53 health checks add a second Region as a failover target for Region-level events. The team also added an S3 Gateway Endpoint, cutting their NAT bill by ~$600/month.

**Outcome:** availability went from a single point of failure to surviving any single-AZ event with sub-2-minute database failover, the database was no longer internet-exposed, and recovery became automatic rather than a manual restore. The architectural shift — "reliability comes from AZ spread and managed services, not bigger instances" — was the key lesson.

**Discussion questions:**
1. Why is a single large instance less reliable than two small instances across two AZs?
2. What concrete Well-Architected pillars did the original design violate, and how does the fix address each?
3. When would you add a second Region with Route 53 failover, and what new failure modes does that introduce?

---

**Cross-references:** [networking_for_devops](../networking_for_devops/networking_for_devops.md) (TCP/IP under VPC), [cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md) (cross-VPC connectivity, CDN), [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) (EKS control plane), [infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) (provision all of this), [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) (pricing models, tagging), [gcp_and_azure_essentials](../gcp_and_azure_essentials/gcp_and_azure_essentials.md) (multi-cloud equivalents), [../../database/](../../database/README.md) (RDS/Aurora internals), [secrets_management](../secrets_management/secrets_management.md) (KMS, secrets).
