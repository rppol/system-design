# GCP & Azure Essentials

> Phase 5 — Cloud Platforms · Difficulty: Intermediate

> **Version anchor (2026-11-25).** The Bicep snippets pin **`Microsoft.ContainerService/managedClusters@2026-08-01`**, the newest non-preview API version on the ARM template reference (page updated 2026-10-20; `2026-08-02-preview` is newer but preview). Product names checked the same day: Google renamed **Vertex AI** to **Gemini Enterprise Agent Platform** (vertex-ai URLs now redirect there); Microsoft's AI platform is **Microsoft Foundry** (formerly Azure AI Foundry); AWS's is **Amazon Bedrock** plus **Amazon SageMaker AI**. GPU VM families: AWS **P6-B200, P6-B300, P6e-GB200 and P6e-GB300**; GCP **A4 (B200), A4X (GB200), A4X Max (GB300)** and **A5X (Vera Rubin)**; Azure **ND GB200 v6, ND H200 v5, ND MI300X v5**. GCP Infrastructure Manager is the Terraform-based successor to the retired Deployment Manager. The Shared VPC, VPC Service Controls and Azure Policy facts, the Cloud Run prices (us-central1) and the NAT and GKE address figures in §6 were checked against provider documentation on 2026-12-22.

Most architects work primarily on AWS, but real organizations run multi-cloud or migrate between clouds, and interviews probe whether you can map concepts across providers. This module covers the **Google Cloud Platform** (GKE, GCS, Cloud Run, Cloud IAM, BigQuery) and **Microsoft Azure** (AKS, Blob Storage, Microsoft Entra ID, Azure Functions) essentials, and — most importantly — a thorough **AWS ↔ GCP ↔ Azure service-mapping table** so you can translate any design instantly. AWS remains the default reference; this module is about transferring that knowledge.

---

## 1. Concept Overview

All three hyperscalers share the same primitives — identity, virtual networks, VMs, object storage, managed Kubernetes, serverless, managed databases — but differ in naming, IAM model, and a few architectural choices.

- **GCP** organizes resources in a hierarchy: Organization -> Folders -> Projects -> resources. IAM grants roles to members on resources, inheriting down the hierarchy. Strengths: data/analytics (BigQuery), networking (global VPC, global load balancer), and Kubernetes (GKE — Google invented Kubernetes).
- **Azure** organizes resources in: Management Groups -> Subscriptions -> Resource Groups -> resources. Identity is **Microsoft Entra ID** (formerly Azure AD), and RBAC assigns roles at any scope. Strengths: enterprise/Microsoft integration (Active Directory, Office 365), hybrid (Azure Arc), and government/regulated markets.

The single most useful skill is fluent **cross-cloud translation**: knowing that an AWS ALB is a GCP HTTP(S) Load Balancer is an Azure Application Gateway, that S3 is GCS is Blob Storage, that EKS is GKE is AKS. Concepts transfer; only the labels and a few semantics change.

See [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) for the AWS baseline this module maps from.

---

## 2. Intuition

> **One-line analogy**: The three clouds are like three car manufacturers. They all have engines, brakes, and steering (compute, network, identity), but Toyota calls a part one thing and BMW another. Once you know "this is the alternator," you can find it in any car — you don't relearn driving for each brand.

**Mental model**: Pick one cloud as your mental "reference frame" (usually AWS) and translate everything else through a mapping table. The hierarchy and IAM model are where clouds genuinely differ (AWS accounts vs GCP projects vs Azure subscriptions/resource groups), so learn those carefully; the rest is renaming.

**Why it matters**: Multi-cloud architectures, vendor negotiations, acquisitions, and migrations all require translating designs. Interviewers ask "you've used AWS — how would you do this on GCP?" to test whether you understand concepts or just memorized service names. A solid mapping table makes you instantly portable.

**Key insight**: **The hard part of multi-cloud is not the compute or storage — it's identity and networking semantics.** GCP's hierarchy-inherited IAM, Azure's Entra ID + RBAC scopes, and AWS's account/role model differ enough that copy-pasting an identity design across clouds is the most common and most dangerous mistake.

---

## 3. Core Principles

1. **Map, don't relearn.** Translate AWS designs through a service-mapping table; concepts are portable.
2. **Identity is per-cloud.** GCP IAM (hierarchy-inherited), Azure RBAC over Entra ID, AWS IAM — design each natively.
3. **Resource hierarchy drives everything**: GCP Project, Azure Resource Group/Subscription, AWS Account are the unit of isolation and billing.
4. **Use managed Kubernetes for portability** (GKE/AKS/EKS) — workloads move more easily than provider-specific services.
5. **Avoid deep lock-in for portable layers** (compute, K8s, object storage); accept lock-in where the managed service is worth it (BigQuery, DynamoDB).
6. **Networking semantics differ** — GCP VPC is global; AWS/Azure VNets are regional. Design accordingly.

---

## 4. Types / Architectures / Strategies

### The master service-mapping table (AWS ↔ GCP ↔ Azure)

| Category | AWS | GCP | Azure |
|----------|-----|-----|-------|
| Account/project unit | Account | Project | Subscription / Resource Group |
| Org structure | Organizations / OUs | Org -> Folders -> Projects | Management Groups |
| Identity | IAM | Cloud IAM | Microsoft Entra ID + RBAC |
| Federated SSO | IAM Identity Center | Cloud Identity / Workforce Identity | Entra ID |
| VMs | EC2 | Compute Engine (GCE) | Virtual Machines |
| Autoscaling | Auto Scaling Group | Managed Instance Group (MIG) | VM Scale Sets |
| Managed Kubernetes | EKS | GKE | AKS |
| Serverless container | Fargate / ECS Express Mode | Cloud Run | Container Apps |
| FaaS | Lambda | Cloud Run functions | Azure Functions |
| Object storage | S3 | Cloud Storage (GCS) | Blob Storage |
| Block storage | EBS | Persistent Disk | Managed Disks |
| File storage | EFS | Filestore | Azure Files |
| Virtual network | VPC (regional) | VPC (global) | Virtual Network (VNet) |
| Network shared by many accounts | VPC subnet sharing (AWS RAM) | Shared VPC | Hub-and-spoke VNet peering |
| Organization guardrails | SCPs, AWS Config rules | Organization Policy | Azure Policy |
| Data perimeter for managed services | RCPs + VPC endpoint policies | VPC Service Controls | Network Security Perimeter, Private Link |
| L7 load balancer | ALB | Application Load Balancer (global external) | Application Gateway |
| L4 load balancer | NLB | Network Load Balancer | Azure Load Balancer |
| DNS | Route 53 | Cloud DNS | Azure DNS |
| CDN | CloudFront | Cloud CDN / Media CDN | Azure Front Door (Standard/Premium) |
| Private connectivity | PrivateLink | Private Service Connect | Private Link |
| NAT | NAT Gateway | Cloud NAT | NAT Gateway |
| Managed relational DB | RDS / Aurora | Cloud SQL / AlloyDB / Spanner | Azure SQL / Database for PostgreSQL |
| NoSQL (key-value) | DynamoDB | Firestore / Bigtable | Cosmos DB |
| Data warehouse | Redshift | BigQuery | Synapse Analytics / Microsoft Fabric |
| In-memory cache | ElastiCache | Memorystore | Azure Managed Redis |
| Object message queue | SQS | Pub/Sub | Service Bus / Storage Queues |
| Pub/sub streaming | Kinesis / MSK | Pub/Sub / Managed Kafka | Event Hubs |
| Secrets | Secrets Manager | Secret Manager | Key Vault |
| KMS | KMS | Cloud KMS | Key Vault / Managed HSM |
| IaC native | CloudFormation/CDK | Infrastructure Manager (Terraform-based) / Config Connector | ARM / Bicep |
| Monitoring | CloudWatch | Cloud Monitoring (Google Cloud Observability) | Azure Monitor |
| Audit log | CloudTrail | Cloud Audit Logs | Activity Log |
| Container registry | ECR | Artifact Registry | Azure Container Registry (ACR) |
| Workflow orchestration | Step Functions | Workflows | Logic Apps / Durable Functions |
| Managed AI platform | Amazon Bedrock / SageMaker AI | Gemini Enterprise Agent Platform (formerly Vertex AI) | Microsoft Foundry (formerly Azure AI Foundry) |
| Current GPU VMs | P6-B200 / P6-B300, P6e-GB200 / P6e-GB300 UltraServers | A4 (B200), A4X (GB200), A4X Max (GB300), A5X (Vera Rubin) | ND GB200 v6, ND H200 v5 |
| Non-NVIDIA accelerators | Trainium (`trn2`), Inferentia (`inf2`) | Cloud TPU | AMD Instinct MI300X (ND MI300X v5) |

### Where the semantics genuinely differ

| Difference | AWS | GCP | Azure |
|------------|-----|-----|-------|
| VPC scope | Regional | **Global** (subnets are regional) | Regional |
| Workload identity | EKS Pod Identity / IRSA (OIDC) | Workload Identity Federation for GKE | Workload Identity / Managed Identity |
| Serverless containers | Fargate (needs ECS/EKS) | **Cloud Run** (fully managed, scales to zero) | Container Apps |
| Billing/isolation unit | Account | Project | Resource Group within Subscription |

**Why the VPC row matters most.** AWS/Azure VPCs are pinned to a region, so reaching a second region needs an explicit bridge; a GCP VPC is one global object with only its subnets pinned to regions, so cross-region traffic needs no bridge at all — the root cause behind Pitfall 1 below.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph REG["Regional model (AWS / Azure)"]
        direction LR
        us1([VPC/VNet<br/>us-region]) -.->|"explicit peering<br/>or Transit Gateway"| eu1([VPC/VNet<br/>eu-region])
    end

    subgraph GLB["Global model (GCP)"]
        direction LR
        us2([Subnet<br/>us-central1]) -->|"same VPC,<br/>Google backbone"| eu2([Subnet<br/>europe-west1])
    end

    class us1,eu1 frozen
    class us2,eu2 train
```

---

## 5. Architecture Diagrams

**Same 3-tier app, three clouds (conceptually identical).** The stack is DNS to load balancer to managed Kubernetes to managed database, with object storage reachable over a private path — only the provider names change.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph AWS["AWS"]
        direction LR
        a1 --> a2(ALB) --> a3 --> a4
        a3 -.->|"Gateway Endpoint"| a5
    end

    subgraph GCP["GCP"]
        direction LR
        g1([Cloud DNS]) --> g2(Global App LB) --> g3(GKE) --> g4([Cloud SQL<br/>HA])
        g3 -.->|"Private Google Access"| g5([GCS])
    end

    subgraph Azure["Azure"]
        direction LR
        z1([Azure DNS]) --> z2(App Gateway) --> z3(AKS) --> z4([Azure SQL<br/>zone-redundant])
        z3 -.->|"Private Endpoint"| z5([Blob])
    end

    a1@{ icon: "logos:aws-route53", form: "square", label: "Route 53", pos: "b", h: 44 }
    a3@{ icon: "logos:aws-eks", form: "square", label: "EKS", pos: "b", h: 44 }
    a4@{ icon: "logos:aws-aurora", form: "square", label: "Aurora", pos: "b", h: 44 }
    a5@{ icon: "logos:aws-s3", form: "square", label: "S3", pos: "b", h: 44 }

    class g1,z1 io
    class a2,g2,z2 req
    class g3,z3 mathOp
    class g4,z4 base
    class g5,z5 frozen
```

**Resource hierarchy: GCP vs Azure.** IAM (GCP) and RBAC (Azure) both inherit downward — a role granted on `prod` (or on the Management Group) cascades to every Project/Resource Group beneath it, which is exactly the over-permissioning trap in Pitfall 2 below.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph GCPH["GCP (IAM inherits down)"]
        direction TB
        org(["Organization<br/>example.com"]) --> prod(Folder: prod)
        org --> nonprod(Folder: nonprod)
        prod --> op(Project:<br/>orders-prod)
        prod --> pp(Project:<br/>payments-prod)
        nonprod --> os(Project:<br/>orders-staging)
    end

    subgraph AZH["Azure (RBAC any scope)"]
        direction TB
        mg(["Management Group<br/>root"]) --> sub1(Subscription:<br/>Production)
        mg --> sub2(Subscription:<br/>NonProd)
        sub1 --> rg(Resource Group:<br/>orders-rg)
    end

    class org,mg base
    class prod,nonprod,sub1,sub2 mathOp
    class op,pp,os,rg train
```

---

## 6. How It Works — Detailed Mechanics

### GCP: GKE + Workload Identity (Terraform)

```hcl
resource "google_container_cluster" "primary" {
  name     = "orders"
  location = "us-central1"            # regional cluster spans 3 zones
  workload_identity_config { workload_pool = "my-project.svc.id.goog" }
}

# Grant a role straight to one Kubernetes service account (orders/app-ksa); no GCP service account
resource "google_project_iam_member" "app_reads_bucket" {
  project = "my-project"
  role    = "roles/storage.objectViewer"
  member  = "principal://iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/my-project.svc.id.goog/subject/ns/orders/sa/app-ksa"
}
# Fallback for an API that federation does not support: grant roles/iam.workloadIdentityUser
# on a GCP service account to "serviceAccount:my-project.svc.id.goog[orders/app-ksa]"
# and annotate the KSA with iam.gke.io/gcp-service-account.
```

### GCP: Cloud Run (serverless container, scales to zero)

```bash
# min-instances 0 scales to zero (cold start). concurrency is requests per container instance.
gcloud run deploy orders \
  --image us-docker.pkg.dev/proj/repo/orders:v1 \
  --region us-central1 \
  --min-instances 0 \
  --max-instances 100 \
  --concurrency 80 \
  --memory 512Mi --cpu 1
```

### GCP: Cloud Storage bucket with lifecycle

```hcl
resource "google_storage_bucket" "uploads" {
  name          = "orders-uploads"
  location      = "US"                 # multi-region for high availability
  storage_class = "STANDARD"
  lifecycle_rule {
    condition { age = 30 }
    action {                             # like S3 Standard-IA
      type          = "SetStorageClass"
      storage_class = "NEARLINE"
    }
  }
  uniform_bucket_level_access = true   # disables per-object ACLs; IAM-only (best practice)
}
```

### Azure: AKS + Managed Identity (Bicep)

```bicep
resource aks 'Microsoft.ContainerService/managedClusters@2026-08-01' = {
  name: 'orders'
  location: 'eastus'
  identity: { type: 'SystemAssigned' }       // cluster gets a managed identity
  properties: {
    dnsPrefix: 'orders'
    agentPoolProfiles: [{ name: 'np', count: 3, vmSize: 'Standard_D4s_v5', mode: 'System' }]
    oidcIssuerProfile: { enabled: true }      // enables workload identity federation
  }
}
```

### Azure: Blob Storage + Azure Functions

```bash
# Blob container (like an S3 bucket)
az storage container create --name uploads --account-name ordersstorage

# Azure Function (FaaS) - Flex Consumption plan (Linux; per-function scaling, optional always-ready instances)
az functionapp create --name orders-fn --resource-group orders-rg \
  --flexconsumption-location eastus --runtime python --runtime-version 3.13 \
  --storage-account ordersstorage
```

### Azure: Entra ID + RBAC role assignment

```bash
# Assign a built-in role at resource-group scope (RBAC inherits to all resources within)
az role assignment create \
  --assignee <entra-principal-object-id> \
  --role "Storage Blob Data Reader" \
  --scope /subscriptions/<sub>/resourceGroups/orders-rg
```

### GCP: Shared VPC

A project is the unit of billing and IAM on GCP, so a company has hundreds of them. **Shared VPC** lets them use one network. A **host project** owns the VPC, and **service projects** attach to it and put their VMs and clusters in its subnets.

```bash
# The network team, with roles/compute.xpnAdmin on the organization or a folder:
gcloud compute shared-vpc enable net-host-prod
gcloud compute shared-vpc associated-projects add orders-prod --host-project net-host-prod

# Let the orders team use ONE subnet, and not the whole host project:
gcloud compute networks subnets add-iam-policy-binding orders-us \
  --project net-host-prod --region us-central1 \
  --member "group:orders-team@example.com" --role "roles/compute.networkUser"

# GKE in a service project: its two service agents (container-engine-robot and cloudservices)
# need networkUser on the subnet too, and the GKE agent needs this role on the host project:
gcloud projects add-iam-policy-binding net-host-prod \
  --member "serviceAccount:service-<ORDERS_PROJECT_NUMBER>@container-engine-robot.iam.gserviceaccount.com" \
  --role "roles/container.hostServiceAgentUser"
```

The split of duties is the reason to use it. The network team controls subnets, routes, firewall rules, and NAT, and an application team can create a VM and cannot open a port to the internet. Three rules limit the layout: a project cannot be host and service at once, a service project attaches to one host project only, and both must be in the same organization. Use one host project for production and another for everything else.

### GCP: VPC Service Controls

IAM answers "may this identity read this bucket?". It does not ask where the request comes from or where the data goes. A stolen service account key works from any laptop, and an employee with read access can copy a bucket to a private project. **VPC Service Controls** draws a **service perimeter** around projects and checks each call to a Google API against it, independently of IAM.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    laptop(["Stolen key,<br/>unknown network"])
    ci(["CI runner,<br/>known IP range"])
    subgraph P["Service perimeter"]
        vm("VM in<br/>orders-prod") --> bq("BigQuery<br/>dataset")
        vm --> gcs("Storage<br/>bucket")
    end
    laptop -.->|"valid IAM"| stopin(["Blocked,<br/>no ingress rule"])
    gcs -.->|"copy to outside<br/>project"| stopout(["Blocked,<br/>no egress rule"])
    ci -->|"ingress rule"| gcs

    class laptop,stopin,stopout lossN
    class ci io
    class vm train
    class bq,gcs base
```

*Calls inside the perimeter are free to run. A call that crosses it in either direction needs an ingress or egress rule, whatever IAM allows.*

```yaml
# ingress.yaml: the CI deployer may write to one project's buckets from a known IP range.
- ingressFrom:
    identities:
      - serviceAccount:ci-deployer@build-prod.iam.gserviceaccount.com
    sources:
      - accessLevel: accessPolicies/330193482019/accessLevels/ci_ip_range
  ingressTo:
    operations:
      - serviceName: storage.googleapis.com
        methodSelectors:
          - method: "*"
    resources:
      - projects/12345
```

```bash
# Start in dry run: violations are logged and nothing is blocked.
gcloud access-context-manager perimeters dry-run create ProdPerimeter \
  --perimeter-title="Production" --perimeter-type="regular" \
  --perimeter-resources=projects/12345,projects/67890 \
  --perimeter-restricted-services=storage.googleapis.com,bigquery.googleapis.com \
  --perimeter-ingress-policies=ingress.yaml \
  --policy=330193482019

# Read the audit log for calls that would fail, add rules for the valid ones, then enforce.
gcloud access-context-manager perimeters dry-run enforce ProdPerimeter --policy=330193482019
```

A perimeter breaks more than people expect: CI in another project, a BI tool on the public internet, and developers in the Cloud console are all outside it. Keep the dry run long enough to cover month-end jobs. A change can take up to 30 minutes to take effect, so plan the rollback with that delay in mind. A perimeter controls the movement of data and does not fully control metadata such as bucket names, and it protects only the services that you list and that the product supports.

### Azure Policy and how it differs from RBAC

RBAC decides **who may act**. Azure Policy decides **what a resource may look like**, no matter who creates it. An Owner of a subscription passes every RBAC check and is still blocked by a `deny` policy.

| | Azure RBAC | Azure Policy |
|---|---|---|
| Question | May this principal do this action here? | Is this resource configuration allowed here? |
| Looks at | The principal, the action, the scope | The properties of the resource |
| Default | Deny until a role allows it | Allow until a policy denies it |
| Existing resources | Not relevant | Reported as non-compliant, not deleted |
| Can change a resource | No | Yes, with `modify` and `deployIfNotExists` |
| AWS counterpart | IAM policy | SCP and AWS Config rule |

The **effect** sets what happens on a match. `audit` records it. `deny` returns 403 on create or update. `modify` changes the request, for example to add a tag. `deployIfNotExists` deploys a missing companion resource, such as a diagnostic setting.

```bash
# Built-in definition "Allowed locations", assigned to a management group.
az policy assignment create --name allowed-locations \
  --policy e56962a6-4747-49cd-b67b-bf8b01975c4c \
  --scope /providers/Microsoft.Management/managementGroups/prod \
  --params '{"listOfAllowedLocations": {"value": ["eastus", "westeurope"]}}'

# Existing resources are only reported. Look at them before you rely on the policy.
az policy state summarize --management-group prod
```

Three facts help in operations. Assign a new policy with `audit` first and switch to `deny` when the report is clean. A `modify` or `deployIfNotExists` assignment runs as a **managed identity** that needs its own RBAC roles, and it fixes existing resources only when you start a **remediation task**. Several policies combine to the most restrictive result, so two `deny` policies that allow different Regions block everything.

### Sizing arithmetic that differs per cloud

**Usable addresses in a subnet.** GCP reserves 4 addresses in a primary range (the first two and the last two). AWS and Azure reserve 5.

```
  /24  ->  256 - 4 = 252 (GCP)      256 - 5 = 251 (AWS, Azure)
  /28  ->   16 - 4 =  12 (GCP)       16 - 5 =  11 (AWS, Azure)
```

**GKE nodes per pod range.** GKE gives each node its own block from the subnet's secondary range. The block is at least twice the pod limit, and the default of 110 pods per node takes a `/24`:

```
  nodes  =  2 ^ (node_block_prefix - pod_range_prefix)

  pod range /16, 110 pods per node (/24)   ->  2^(24-16)  =    256 nodes
  pod range /16,  32 pods per node (/26)   ->  2^(26-16)  =  1,024 nodes
  pod range /14, 110 pods per node (/24)   ->  2^(24-14)  =  1,024 nodes
```

On EKS with the VPC CNI, a pod takes one address from the subnet, so there is no per-node block to waste. On GKE, lower `--max-pods-per-node` before you ask for a larger range.

**Cloud NAT ports.** One NAT address has 64,512 usable source ports per protocol, and Cloud NAT reserves a minimum for each VM:

```
  VMs per NAT address  =  floor(64,512 / min_ports_per_vm)

  static default, 64 ports     ->  64,512 / 64     =  1,008 VMs
  raised to 1,024 ports        ->  64,512 / 1,024  =     63 VMs
  300 VMs at 1,024 ports       ->  ceil(300 / 63)  =      5 NAT addresses
```

64 ports allow only 64 simultaneous connections from one VM to the same destination IP and port, and a busy GKE node passes that quickly. Turn on dynamic port allocation or raise the minimum. Azure NAT Gateway also has 64,512 ports per address and shares them across the subnet on demand, with no reservation per VM.

**Cloud Run cost and concurrency.** Take 10 million requests a month, each 200 ms long, on 1 vCPU and 512 MiB, with request-based billing and the free tier ignored:

```
  price: $0.000024 per vCPU-s, $0.0000025 per GiB-s, $0.40 per million requests

  concurrency 1:   10M x 0.2 s              = 2,000,000 instance-seconds
     CPU     2,000,000 x 1   x 0.000024     = $48.00
     memory  2,000,000 x 0.5 x 0.0000025    = $ 2.50
     requests                               = $ 4.00
                                      total   $54.50

  20 requests in flight per instance:         100,000 instance-seconds
     CPU + memory  $2.40 + $0.125           = $ 2.53
     requests                               = $ 4.00
                                      total   $ 6.53
```

<!-- clip overlapping-requests-share-one-bill -->

An instance is billed once while it serves any number of requests, so concurrency is the largest cost control for a service that waits on I/O. For CPU-bound work the requests compete for the one vCPU, and high concurrency only makes each of them slower.

---

## 7. Real-World Examples

- **Spotify** runs on GCP, using GKE for services, Pub/Sub for event streaming, BigQuery for analytics, and Dataflow for pipelines — leaning on GCP's data/analytics strengths.
- **Snap (Snapchat)** historically split workloads between GCP and AWS, using GCP for serving and AWS for other components — a real multi-cloud arrangement requiring service mapping.
- **Walmart, Maersk, and many enterprises** use Azure heavily because of existing Microsoft/Active Directory investments — Entra ID for identity, AKS for containers, Azure SQL for data, and Azure Arc for hybrid on-prem.
- **Cross-cloud DR**: some teams run primary on AWS (EKS + Aurora) and a warm standby on GCP (GKE + Cloud SQL), using portable Kubernetes manifests and replicating object storage across S3 and GCS.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Provider | AWS (breadth/maturity) | GCP (data/network/K8s) / Azure (enterprise/MS) | Existing skills, ecosystem fit |
| Portability | Managed K8s (EKS/GKE/AKS) | Provider serverless (Lambda/Cloud Run/Functions) | Portability vs operational simplicity |
| VPC model | GCP global VPC | AWS/Azure regional VNet | Simpler global networking vs explicit regional control |
| Identity | Native IAM per cloud | Federated identity broker | Native fit vs unified SSO |
| Serverless container | Cloud Run (true scale-to-zero) | Fargate (needs ECS/EKS) | Simplicity vs AWS-ecosystem integration |
| Data warehouse | BigQuery (serverless) | Redshift / Synapse | Serverless scaling vs ecosystem |
| Network for many GCP projects | Shared VPC | A VPC per project with peering | Central control and one address plan vs team autonomy |
| Protecting managed data services | IAM only | IAM + service perimeter | Less setup vs protection from stolen keys and copies to outside projects |
| Multi-cloud | Single cloud | Multi-cloud | Resilience/negotiation vs complexity/cost |

---

## 9. When to Use / When NOT to Use

**Use GCP when:** you're data/analytics-heavy (BigQuery is best-in-class), want a global VPC and global load balancer, or want the most mature managed Kubernetes (GKE Autopilot). **Use Azure when:** you have heavy Microsoft/Active Directory investment, need tight Office 365/Entra ID integration, operate in regulated/government markets, or want strong hybrid via Azure Arc. **Use AWS when:** you want the broadest service catalog and deepest ecosystem (the default).

**Reconsider multi-cloud when:** the operational complexity (duplicate IAM, networking, tooling, egress costs) outweighs the resilience/negotiation benefits — most organizations are better served being excellent on one cloud than mediocre on three. Avoid copy-pasting an identity or networking design across clouds; their semantics differ enough to cause subtle security gaps.

**Turning the two paragraphs above into a decision procedure:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start([New workload]) --> q1{"Data/analytics-heavy,<br/>or need global VPC /<br/>mature K8s?"}
    q1 -->|yes| gcp([Choose GCP])
    q1 -->|no| q2{"Heavy Microsoft/AD,<br/>hybrid, or regulated<br/>market?"}
    q2 -->|yes| azure([Choose Azure])
    q2 -->|no| aws(["Choose AWS<br/>(default)"])

    gcp --> q3{"Also need a<br/>second cloud?"}
    azure --> q3
    aws --> q3
    q3 -->|no| single([Stay single-cloud])
    q3 -->|yes| q4{"Resilience/negotiation<br/>benefit outweighs the<br/>dup. IAM + networking cost?"}
    q4 -->|no| single
    q4 -->|yes| multi([Multi-cloud:<br/>portable layers only])

    class start io
    class q1,q2,q3,q4 mathOp
    class gcp,azure,aws train
    class single base
    class multi frozen
```

---

## 10. Common Pitfalls

**Pitfall 1 — Assuming a regional VPC mental model on GCP (or vice versa).**

```hcl
# BROKEN: treating GCP VPC as regional like AWS, creating one VPC per region
# and peering them manually -> wasted effort, GCP VPCs are already global.
resource "google_compute_network" "us" {
  name                    = "vpc-us"
  auto_create_subnetworks = false
}
resource "google_compute_network" "eu" {
  name                    = "vpc-eu"
  auto_create_subnetworks = false
}
# then manually peering vpc-us <-> vpc-eu ...
```

```hcl
# FIX: one global VPC with regional subnets; no peering needed for cross-region
resource "google_compute_network" "main" {
  name                    = "vpc"
  auto_create_subnetworks = false
}
resource "google_compute_subnetwork" "us" {
  name          = "us"
  region        = "us-central1"
  network       = google_compute_network.main.id
  ip_cidr_range = "10.0.0.0/20"
}
resource "google_compute_subnetwork" "eu" {
  name          = "eu"
  region        = "europe-west1"
  network       = google_compute_network.main.id
  ip_cidr_range = "10.1.0.0/20"
}
# instances in us and eu subnets reach each other over the global VPC backbone
```

**Pitfall 2 — Granting GCP IAM at the wrong hierarchy level.** Granting an `Editor` role at the Organization or Folder level instead of a single Project means it inherits to every project — massive over-permission. FIX: grant the narrowest predefined or custom role at the lowest scope (a single Project or resource).

**Pitfall 3 — Confusing Azure Subscriptions and Resource Groups for isolation.** Putting prod and dev in the same Subscription with mixed Resource Groups muddies billing, quotas, and RBAC blast radius. FIX: separate Subscriptions for prod vs non-prod, Resource Groups per app/lifecycle, and RBAC scoped to the Resource Group.

**Pitfall 4 — Forgetting Cloud Run/Functions cold starts when scaling to zero.** `min-instances 0` saves cost but adds latency on the first request. FIX: set `min-instances` > 0 for latency-sensitive endpoints — see [serverless_and_faas](../serverless_and_faas/serverless_and_faas.md).

**Pitfall 5: A VPC Service Controls perimeter enforced with no dry run.** The team protects Cloud Storage in the production project, and the deploy pipeline in the build project starts to fail with 403 errors that mention an organization policy. IAM looks correct, because it is. FIX: run the perimeter in dry run mode, turn each valid cross-perimeter call in the audit log into an ingress or egress rule, and only then enforce.

---

## 11. Technologies & Tools

| Tool/Service | Purpose |
|--------------|---------|
| GKE / AKS | Managed Kubernetes (GCP / Azure) |
| Cloud Run / Azure Container Apps | Serverless containers |
| Cloud Run functions / Azure Functions | FaaS |
| GCS / Blob Storage | Object storage |
| Cloud IAM / Microsoft Entra ID + RBAC | Identity |
| GCP Organization Policy / Azure Policy | Limits on resource configuration, for every identity |
| VPC Service Controls / Access Context Manager | Data perimeter around Google APIs, and its access levels |
| Shared VPC | One GCP network for many projects |
| Cloud SQL / Azure SQL | Managed relational DB ([../../database/](../../database/README.md)) |
| BigQuery / Synapse | Data warehouse |
| Cloud DNS / Azure DNS | DNS ([cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md)) |
| Terraform | Cloud-agnostic IaC ([infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md)) |
| gcloud / az CLIs | Provider CLIs |
| Secret Manager / Key Vault | Secrets ([secrets_management](../secrets_management/secrets_management.md)) |

---

## 12. Interview Questions with Answers

**Q: Map the core AWS services to their GCP and Azure equivalents.**
**Short:** EC2, S3, EKS, Lambda, RDS, and IAM map cleanly to GCP and Azure equivalents like Compute Engine/VMs and GCS/Blob Storage, since the underlying concepts are identical.
EC2 maps to GCP Compute Engine and Azure VMs; S3 to GCS and Blob Storage; EKS to GKE and AKS; Lambda to Cloud Run functions and Azure Functions; RDS to Cloud SQL and Azure SQL; DynamoDB to Firestore/Bigtable and Cosmos DB; Route 53 to Cloud DNS and Azure DNS; IAM to Cloud IAM and Entra ID + RBAC. The concepts are identical — identity, network, compute, storage, managed DB — only the names and a few semantics change. The key skill is translating a design through this table rather than relearning each cloud.

**Q: How do the resource hierarchies differ across the three clouds?**
**Short:** AWS nests Accounts in Organizations, GCP nests Projects under Organization and Folders, and Azure nests Resource Groups under Subscriptions, with IAM/RBAC inheriting downward in each.
AWS uses Accounts grouped into Organizations/OUs; GCP uses Organization -> Folders -> Projects with IAM inheriting downward; Azure uses Management Groups -> Subscriptions -> Resource Groups with RBAC assignable at any scope. The Project (GCP), Account (AWS), and Subscription/Resource Group (Azure) are the units of billing and isolation. Understanding the hierarchy is critical because IAM/RBAC inherits down it, so granting at the wrong level over-permissions everything below.

**Q: Why is GCP's VPC model different, and what's the practical consequence?**
**Short:** A GCP VPC is a global resource with regional subnets, unlike AWS/Azure's regional VPCs, so instances across GCP regions communicate over Google's backbone without peering.
A GCP VPC is a global resource with regional subnets, whereas AWS VPCs and Azure VNets are regional. The practical consequence is that instances in different regions of the same GCP VPC can communicate over Google's private backbone without VPC peering, simplifying global architectures. On AWS/Azure you'd create regional VPCs/VNets and connect them with peering or Transit Gateway — see [cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md).

**Q: What is Cloud Run and how does it compare to AWS Fargate and Lambda?**
**Short:** Cloud Run is a fully managed serverless container platform scaling to zero with per-instance concurrency, accepting any container unlike Lambda and needing no cluster unlike Fargate.
Cloud Run is a fully managed serverless platform that runs containers, scales to zero, and bills per request/CPU-time, handling concurrency (multiple requests per instance). Compared to Lambda it accepts any container and supports higher concurrency per instance; compared to Fargate it requires no ECS/EKS cluster — it's truly managed. Use Cloud Run for stateless HTTP services where you want serverless economics without the Lambda packaging model.

**Q: How does identity differ between AWS IAM, GCP IAM, and Azure RBAC?**
**Short:** AWS IAM attaches policies per request with explicit deny precedence, GCP IAM binds roles that inherit down the resource hierarchy, and Azure RBAC scopes role assignments at any management level.
AWS IAM attaches policies to users/roles and evaluates them per request with explicit deny precedence; GCP IAM binds roles (predefined/custom) to members on resources and inherits down the Org/Folder/Project hierarchy; Azure uses Microsoft Entra ID for identity plus RBAC role assignments scoped at management group, subscription, resource group, or resource level. The biggest design difference is GCP's hierarchy inheritance — a role at a Folder applies to all Projects beneath it. Always grant at the narrowest scope.

**Q: What is the GCP/Azure equivalent of AWS IRSA for giving pods cloud permissions?**
**Short:** GKE uses Workload Identity Federation, which grants IAM roles directly to a Kubernetes service account; Azure uses Microsoft Entra Workload ID, which federates a Kubernetes service account to an Entra identity.
GKE uses Workload Identity Federation for GKE: IAM grants roles directly to a Kubernetes service account through a `principal://iam.googleapis.com/projects/NUM/locations/global/workloadIdentityPools/PROJECT.svc.id.goog/subject/ns/NS/sa/KSA` identifier, with no GCP service account in between, so pods get short-lived GCP credentials with no static keys. Linking the KSA to a GCP service account through `roles/iam.workloadIdentityUser` remains the fallback for APIs that federation does not support. Same-named KSAs in the same namespace share one identity across every cluster in the project. Azure uses Workload Identity (federated) or Managed Identities, mapping a Kubernetes service account to an Entra ID identity via the cluster's OIDC issuer. All three (IRSA, Workload Identity Federation for GKE, Microsoft Entra Workload ID) achieve the same goal: per-pod least-privilege cloud access without embedding keys.

**Q: What is the difference between Azure Policy and Azure RBAC?**
**Short:** RBAC controls who may perform an action at a scope, while Azure Policy controls what a resource may look like, so even a subscription Owner is blocked by a deny policy.
RBAC checks the principal and denies by default until a role allows the action. Azure Policy checks the resource's properties and allows by default until a policy denies them. A create request must pass both. Policy can also act on resources: `modify` changes the request and `deployIfNotExists` adds a missing companion resource, each through a managed identity with its own roles. A `deny` policy leaves existing resources in place and marks them as non-compliant. Start with `audit`, clean up, and then switch to `deny`.

**Q: What does VPC Service Controls protect against that IAM and firewall rules do not?**
**Short:** It blocks calls to Google APIs that cross a perimeter, so a stolen key used from outside or a copy to an outside project fails even when IAM allows it.
IAM checks the identity, and VPC firewall rules filter packets between VMs. Neither stops a valid identity from calling the Cloud Storage API from an unknown network, or from copying a bucket to a personal project. A service perimeter checks every call to the listed Google services and rejects those that cross it without an ingress or egress rule. It works in addition to IAM, so you need both. Introduce it in dry run mode, because CI pipelines and BI tools in other projects are usually the first callers to break.

**Q: How does GCP Shared VPC work, and what is the closest AWS equivalent?**
**Short:** A host project owns the VPC and service projects place resources in its subnets with the networkUser role. The closest AWS feature is VPC subnet sharing through AWS RAM.
One host project owns the network, and attached service projects create VMs and clusters in its subnets. Grant `roles/compute.networkUser` on single subnets, so that each team sees only its own. The network team keeps control of firewall rules, routes and NAT, while each application team keeps its own project for billing and IAM. AWS offers subnet sharing through Resource Access Manager. Azure has no direct match, and a hub-and-spoke design with VNet peering fills the same role. A common failure is a GKE cluster that cannot start in a service project because its service agent lacks `roles/container.hostServiceAgentUser` on the host project.

**Q: When would you choose Azure over AWS or GCP?**
**Short:** Choose Azure when the organization is heavily invested in Microsoft identity and licensing, since Entra ID integrates natively and Azure Hybrid Benefit lowers cost for existing Windows/AD estates.
Choose Azure when the organization is heavily invested in Microsoft — Active Directory, Office 365, Windows Server, .NET — because Entra ID integrates natively and licensing (Azure Hybrid Benefit) is cheaper. Azure is also strong for hybrid cloud via Azure Arc and in regulated/government sectors. The deciding factor is usually existing enterprise identity and Microsoft ecosystem rather than raw technical capability.

**Q: What's GCP's standout service, and why do data teams favor it?**
**Short:** BigQuery is GCP's standout service, a serverless data warehouse separating storage and compute that scales query capacity automatically with no cluster to manage.
BigQuery, a serverless data warehouse that separates storage and compute and scales query compute automatically with no cluster to manage. Data teams favor it because you load data and query petabytes with standard SQL while paying per query/storage, avoiding the cluster provisioning and tuning that Redshift historically required. It exemplifies GCP's data/analytics strength.

**Q: How do you approach a multi-cloud architecture without doubling operational pain?**
**Short:** Standardize on portable layers like Kubernetes and Terraform so workloads move with minimal change, and keep one cloud primary with the other as DR or best-of-breed services.
Standardize on portable layers — Kubernetes (EKS/GKE/AKS), containers, object storage, Terraform IaC — so workloads move with minimal change, and isolate provider-specific services behind interfaces. Keep one cloud as primary and the other as DR or for specific best-of-breed services (e.g., BigQuery), rather than running everything everywhere. Be deliberate: multi-cloud doubles IAM, networking, monitoring, and egress costs, so adopt it only when resilience or negotiation leverage justifies the complexity.

**Q: What are the cross-cloud equivalents for private connectivity and CDN?**
**Short:** AWS PrivateLink maps to GCP Private Service Connect and Azure Private Link, while CloudFront maps to Cloud CDN and Azure Front Door.
For private connectivity to services without traversing the public internet: AWS PrivateLink maps to GCP Private Service Connect and Azure Private Link. For CDN: AWS CloudFront maps to GCP Cloud CDN (or Media CDN for large-scale streaming) and Azure Front Door Standard/Premium. These map one-to-one conceptually, though features (e.g., edge compute, WAF integration) differ in detail — see [cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md) for how they're used in a global architecture.

**Q: What's the most common misconfiguration when setting up workload identity (GKE Workload Identity, AWS IRSA, or Azure's equivalent)?**
**Short:** The most common mistake is scoping the trust binding to an entire namespace or cluster instead of one exact service account, letting an unrelated pod assume the wrong permissions.
The most common mistake is scoping the trust binding too broadly, to an entire namespace or cluster instead of one exact service account. On GKE, the `principal://` identifier (or, for the GCP-service-account fallback, the `roles/iam.workloadIdentityUser` member string) should name one specific `namespace/service-account` pair, not a `principalSet://` that matches a whole namespace; on AWS IRSA, the OIDC trust policy's `sub` condition should match exactly one service account, not a namespace-wide pattern. Getting this wrong is dangerous precisely because it's invisible in normal operation: everything works fine until an unrelated or compromised pod in the same namespace discovers it can silently assume cloud permissions meant for a different workload. Always scope the trust condition to the exact namespace-and-service-account pair, and treat any namespace-wide or cluster-wide binding as a review-blocking finding.

**Q: What's the concrete cost/latency tradeoff between `--min-instances 0` and `--min-instances 1` on Cloud Run?**
**Short:** `min-instances 0` scales fully to zero for free idle time but pays a cold start on the next request, while `min-instances 1` keeps a container warm at an always-on cost.
`min-instances 0` means Cloud Run can scale fully down to zero containers, so idle periods cost nothing. The next request after an idle gap then pays a cold start — pulling the container and initializing the runtime — before it gets served, which is the latency this module's Pitfall 4 warns about. Setting `min-instances` to 1 or higher keeps that many containers warm continuously, eliminating cold-start latency for every request but billing for that reserved capacity around the clock, the same always-on cost profile as a small VM regardless of traffic. Background jobs and low-traffic internal tools tolerate scale-to-zero fine; user-facing, latency-sensitive endpoints need `min-instances` set above zero to avoid a slow first request after any idle period.

**Q: If a broad role is granted at a GCP Folder and a narrower one is granted directly on a Project beneath it, which wins?**
**Short:** Neither overrides the other — GCP IAM is additive, so a broad role granted at a Folder still applies to every Project beneath it regardless of narrower grants below.
Neither one overrides the other — GCP IAM is additive, so the effective permissions are the union of every binding at every ancestor level. A broad `Editor` role granted at the Folder still applies to the Project underneath even if that Project also carries a narrower custom role, because a lower-level grant can only add permissions, never revoke or shadow what's inherited from above. This differs from a mental model borrowed from network ACLs or from Azure's deny assignments, where a more specific rule can override a broader one — plain GCP IAM has no such override without a separate deny policy or Principal Access Boundary policy. An IAM Condition limits only the binding that carries it, so a condition on the Project binding does not touch the Folder grant. The practical implication: you cannot fix an over-broad Folder-level grant with narrower roles at the Project below it. Fix the grant at the level where it was made, or block the permissions with a deny policy.

**Q: Bicep vs Terraform for Azure infrastructure: how do you choose?**
**Short:** Bicep is Azure-native with no separate state file and day-one support for new resource types, while Terraform is cloud-agnostic across providers at the cost of managing explicit state.
Bicep is Azure-native, compiling directly to ARM JSON with no separate state file to manage since Azure Resource Manager tracks deployment state itself. It also gets day-one support for brand-new Azure resource types, since it's maintained by the same team that ships the Azure APIs. Terraform is cloud-agnostic instead — the same tool and workflow provision AWS, GCP, and Azure resources through separate providers, which is what a real multi-cloud organization needs, at the cost of an explicit state file to manage and occasionally lagging support until the `azurerm` provider catches up to the newest Azure features. Choose Bicep when you're Azure-only and want the fastest access to new capabilities; choose Terraform when you're multi-cloud or already standardized on it elsewhere, as this module's best practices recommend.

**Q: Structurally, how does an Azure RBAC role assignment differ from a GCP IAM binding, and what can Azure do that plain GCP IAM can't?**
**Short:** A GCP IAM binding attaches a role to members on a resource's policy, while an Azure RBAC role assignment is its own auditable object, and Azure also has explicit deny assignments, which plain GCP role bindings lack.
A GCP IAM binding attaches one role to a list of members directly on a resource's policy object, so the policy is organized role-first, with members nested underneath each role. An Azure RBAC role assignment is its own separate object per grant (one principal, one role definition, one scope), which makes each individual grant independently visible, auditable, and removable without touching any other assignment at that scope. Azure also supports explicit deny assignments, a separate mechanism (created by Azure itself, for example from a Deployment Stack's deny settings, not by direct user assignment) that blocks a specific action at a scope even for principals who'd otherwise be allowed by their role, something classic, purely-additive GCP IAM has no equivalent for without a separate IAM deny policy. In practice this means Azure can lock a resource down against even its own Owners in a way plain GCP IAM bindings cannot.

**Q: What's the cross-cloud egress-pricing gotcha teams miss when designing a multi-cloud or cross-cloud DR architecture?**
**Short:** All three clouds charge egress for data leaving their network at roughly similar per-GB rates, so continuous cross-cloud replication compounds that cost far more than staying inside one cloud.
All three clouds charge for data leaving their network, while inbound transfer is typically free. That means any architecture moving data between providers pays egress on every transfer, not just once, and standard egress pricing across AWS, GCP, and Azure sits in a broadly similar range — commonly around $0.08-$0.09 per GB in the first tier, dropping at higher monthly volume. That sounds small per request but compounds fast under continuous replication, like the cross-cloud DR pattern in this module's §7 that mirrors S3 objects into GCS. Same-region, same-cloud traffic is often free or far cheaper, and private interconnects (Direct Connect, Cloud Interconnect, ExpressRoute) reduce sustained high-volume egress cost, but neither eliminates the fact that leaving a cloud always costs more than staying inside it — architects who price compute and storage carefully often forget that the data-transfer line item can dominate the bill once replication volume grows.

---

## 13. Best Practices

- **Maintain a service-mapping table** and design through it; don't relearn each cloud from scratch.
- **Grant identity at the narrowest scope** (GCP lowest Project/resource; Azure Resource Group) and use workload identity, not static keys.
- **Separate environments** by Project (GCP) or Subscription (Azure), mirroring AWS account separation.
- **Set guardrails above the project or subscription**: Organization Policy or Azure Policy, `audit` or dry run first, then enforce.
- **Compute address and NAT port needs before you create a GKE cluster**, because the pod range and the pods-per-node limit set the maximum node count.
- **Use Terraform** for cloud-agnostic IaC ([infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md)); keep provider-specific modules isolated.
- **Exploit each cloud's strength**: BigQuery on GCP, Entra ID/hybrid on Azure, breadth on AWS.
- **Prefer portable layers** (managed K8s, object storage) for multi-cloud; accept lock-in only where the managed service is clearly worth it.
- **Set `min-instances` > 0** for latency-sensitive Cloud Run/Functions endpoints ([serverless_and_faas](../serverless_and_faas/serverless_and_faas.md)).

---

## 14. Case Study

### Scenario: An AWS-native team must add an Azure region for an enterprise customer

A SaaS company runs entirely on AWS (EKS + Aurora PostgreSQL + S3) but lands a large enterprise customer with a contractual requirement to host their data in Azure (their existing cloud, with Entra ID SSO). The team must replicate the architecture on Azure without rewriting the app.

```text
BROKEN: lift-and-shift the AWS IAM/networking design verbatim
  - tried to recreate AWS "IAM roles" and the S3 Gateway Endpoint on Azure literally
  - bolted on a custom SSO instead of using the customer's Entra ID
  - result: over-permissioned identities, Blob on its public endpoint, failed security review
```

```bicep
// FIX: design natively on Azure using the service mapping, integrate Entra ID
resource aks 'Microsoft.ContainerService/managedClusters@2026-08-01' = {
  name: 'orders'
  location: 'westeurope'
  identity: { type: 'SystemAssigned' }
  properties: {
    oidcIssuerProfile: { enabled: true }   // workload identity == AWS IRSA equivalent
    aadProfile: { managed: true, enableAzureRBAC: true }  // cluster auth via Entra ID
  }
}
// Azure Database for PostgreSQL (== Aurora PostgreSQL), Blob + Private Endpoint (== S3 + Gateway Endpoint)
// App Gateway (== ALB), Azure DNS (== Route 53)
// RBAC scoped at the Resource Group (== narrowest AWS account/role scope)
// Customer's Entra ID provides SSO directly -> no custom auth, passes security review
```

The team kept the application portable by running it on AKS with the same Kubernetes manifests used on EKS, mapped each AWS dependency to its Azure equivalent (Aurora PostgreSQL -> Azure Database for PostgreSQL, S3 -> Blob, ALB -> Application Gateway, Route 53 -> Azure DNS), and used the customer's Entra ID for SSO instead of a bespoke broker. Identity was designed natively with RBAC scoped at the Resource Group, and workload identity replaced IRSA for pod permissions. Terraform/Bicep modules isolated the provider differences.

**Outcome:** the Azure region passed the customer's security review, the app deployed with unchanged container images, and identity was least-privilege and integrated with the customer's existing SSO. The lesson: **map concepts natively per cloud — especially identity and networking — rather than transliterating the AWS design.** The portable layer (Kubernetes) carried the workload; the provider-specific layers (IAM, networking, managed DB) were redesigned, not copied.

**Discussion questions:**
1. Which layers of the AWS design were portable to Azure, and which required native redesign?
2. Why is copy-pasting an IAM/networking design across clouds dangerous, and what specifically breaks?
3. How would you decide whether to keep AWS as primary with Azure as a satellite region vs going fully multi-cloud active-active?

---

**Cross-references:** [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) (the AWS baseline this maps from), [serverless_and_faas](../serverless_and_faas/serverless_and_faas.md) (Cloud Run/Functions cold starts), [cloud_networking_and_cdn](../cloud_networking_and_cdn/cloud_networking_and_cdn.md) (global VPC, Private Service Connect, CDN), [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) (GKE/AKS control planes), [infrastructure_as_code_terraform](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) (cloud-agnostic IaC), [secrets_management](../secrets_management/secrets_management.md) (Secret Manager/Key Vault), [../../database/](../../database/README.md) (Cloud SQL/Azure SQL internals).
