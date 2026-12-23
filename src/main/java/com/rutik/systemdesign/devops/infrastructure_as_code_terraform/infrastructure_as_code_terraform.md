# Infrastructure as Code (Terraform)

> Phase 4 — Infrastructure as Code & Config · Difficulty: Advanced

> **Version anchor (2026-11-25).** **Terraform 1.17.2** (2026-11-11) is the current stable
> release (1.17.0 shipped 2026-10-21 with variables and locals in provider requirements, a
> `-minimal-refresh` plan option, and Terraform Policy GA); 1.16.x and 1.17.x are the supported lines. The `required_version = ">= 1.11"` below is a deliberate **floor**, not a
> recommendation — it is the release that made S3-native state locking GA, which
> makes it the oldest version with stable support for the backend block on this page, and the first with write-only
> arguments. The `hashicorp/aws ~> 6.57` pin admits the current provider, 6.74.0 (2026-11-23);
> providers move faster than the CLI, so re-check the pin before copying it. **Terraform Stacks** (§4) are GA and **HCP Terraform-only**.
> Sources: [Terraform releases](https://github.com/hashicorp/terraform/releases),
> [Stacks](https://developer.hashicorp.com/terraform/language/stacks).

Terraform makes **infrastructure declarative, versioned, and reproducible**. Instead of clicking through the AWS console or running imperative scripts, you describe the desired end state in HCL (HashiCorp Configuration Language), and Terraform computes the diff between that desired state and a recorded **state file**, then calls cloud provider APIs to converge reality to the declaration. The state file is the keystone: it maps your config to real-world resource IDs, and almost every Terraform sharp edge — drift, locking, secrets leakage, blast radius — traces back to how state is stored and shared.

---

## 1. Concept Overview

Terraform is a provider-agnostic provisioning tool. Its model has four moving parts:

1. **Configuration (HCL)** — the desired state: `resource`, `data`, `variable`, `output`, `module`, `provider` blocks.
2. **State** — a JSON file (`terraform.tfstate`) mapping each config resource to a real resource ID (e.g., `aws_instance.web` → `i-0abc123`). State also caches attributes so Terraform can diff without re-reading everything.
3. **Providers** — plugins (downloaded into `.terraform/`) that translate Terraform's CRUD into cloud API calls (AWS, GCP, Azure, Kubernetes, etc.).
4. **The core loop** — `init` (download providers/modules, configure backend) → `plan` (refresh state, compute diff) → `apply` (execute the diff) → `destroy` (tear down).

The central idea is the **reconciliation diff**: `desired (HCL) − actual (state, refreshed against the cloud) = a plan` of creates, updates, replaces, and deletes. Terraform is declarative (you say *what*, not *how*) and uses a dependency graph to order operations and parallelize independent ones (default 10 concurrent operations).

Terraform's lineage matters for naming: HashiCorp relicensed Terraform from MPL 2.0 to the BUSL in August 2023, which forked the community-driven **OpenTofu** (covered in [terraform_advanced_and_alternatives](../terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md)). The core concepts here apply to both.

---

## 2. Intuition

> **One-line analogy**: Terraform is a GPS for your infrastructure. The destination is your HCL config; your current location is the state file; `terraform plan` is the route preview ("turn left, demolish a subnet, build 3 EC2s"); `terraform apply` drives the route. If someone moves the car while you're parked (a manual console change), the GPS is now lying about where you are — that's *drift*, and you must refresh to relocate.

**Mental model**: HCL is the desired state, the state file is Terraform's belief about the actual state, and the cloud is the real actual state. `plan` refreshes the state file against the cloud, then diffs it against HCL. The state file is a cache plus an identity map — without it, Terraform can't tell "create a new bucket" from "this bucket already exists, leave it alone."

**Why it matters**: Manual cloud changes are unrepeatable, undocumented, and impossible to review. IaC turns infrastructure into reviewed pull requests with full Git history, makes environments reproducible (dev mirrors prod), and enables disaster recovery as a `terraform apply`. The state file's location and locking determine whether a team can collaborate safely or will corrupt each other's deployments.

**Key insight**: **State is the source of truth Terraform trusts, not the cloud.** If state and the cloud disagree (someone deleted a resource in the console), Terraform's next plan will try to recreate it; if state is lost, Terraform thinks nothing exists and will try to build duplicates. Protecting, locking, and reconciling state is 80% of operating Terraform safely.

---

## 3. Core Principles

1. **Declarative desired state** — describe the end state in HCL; Terraform computes the path.
2. **State is the identity map** — it binds config addresses to real resource IDs; guard it like a database.
3. **Plan before apply** — `plan` is a dry run; review the diff (especially `-/+` replacements) before applying.
4. **Remote state + locking for teams** — never share `terraform.tfstate` over a shared drive; use S3 with native lockfile locking (or the equivalent on your cloud).
5. **Modules for reuse** — encapsulate a pattern (a VPC, an EKS cluster) once, instantiate many times with inputs.
6. **Immutability over mutation** — many changes force *replacement* (destroy + recreate), not in-place edits; design for it.
7. **Idempotency** — applying the same config twice yields no changes the second time (a clean `plan` shows "No changes").

---

## 4. Types / Architectures / Strategies

### Backends (where state lives)

| Backend | Locking | Use case |
|---------|---------|----------|
| Local (`terraform.tfstate` on disk) | None | Solo experiments only |
| S3 with native locking (`use_lockfile = true`) | S3 conditional writes | AWS teams (most common) |
| S3 + DynamoDB | DynamoDB lock table | Older configs; DynamoDB locking is deprecated in favour of `use_lockfile` |
| HCP Terraform / Terraform Enterprise | Built-in | Managed runs, policy, RBAC |
| GCS / Azure Blob | Built-in (GCS object lock / Azure lease) | GCP / Azure teams |

### Environment isolation strategies

| Strategy | Mechanism | Tradeoff |
|----------|-----------|----------|
| Workspaces | One config, multiple state files (`terraform workspace`) | Easy, but same backend/config; weak isolation |
| Directory per env | `envs/dev`, `envs/prod` with separate backends | Strong isolation; some duplication |
| Terragrunt | DRY wrapper generating backends per env | Less duplication (see [terraform_advanced_and_alternatives](../terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md)) |
| Separate AWS accounts | Account per env + per-account state | Strongest blast-radius isolation |
| Terraform Stacks | `component` blocks deployed into named `deployment`s, each with its own state | Strongest *coordination* story; HCP Terraform only |

**Terraform Stacks** are the newest of these and the only one that is not just a convention
over directories. A Stack splits a configuration into **components** — Terraform modules
declared in `component` blocks in a `.tfcomponent.hcl` file — and then instantiates the whole
set into one or more **deployments** declared in `.tfdeploy.hcl`. Each deployment gets its own
isolated state, but the Stack is planned, applied and versioned as a single unit, and HCP
Terraform works out the dependency order between components for you.

```hcl
# components.tfcomponent.hcl
component "network" {
  source    = "./modules/network"
  inputs    = { cidr = var.cidr }
  providers = { aws = provider.aws.this }
}

component "cluster" {
  source    = "./modules/eks"
  inputs    = { subnet_ids = component.network.private_subnet_ids }  # ordering is inferred
  providers = { aws = provider.aws.this }
}
```

```hcl
# deployments.tfdeploy.hcl
deployment "dev"  { inputs = { cidr = "10.0.0.0/16",  region = "us-east-1" } }
deployment "prod" { inputs = { cidr = "10.10.0.0/16", region = "us-east-1" } }
```

**How it differs from what you already know.** Workspaces give you N states over one config
but no way to express that the network must apply before the cluster — you run them in order
by hand or in a pipeline. Terragrunt solves the same problem from outside, by generating
backend and input boilerplate per directory and reading a `dependency` graph; it is a wrapper,
so the dependency ordering lives in Terragrunt's config rather than in Terraform's. Stacks put
the graph *inside* Terraform: `component.network.private_subnet_ids` is a first-class
reference, not a `terraform_remote_state` lookup, so a change that ripples across components
shows up in one plan.

**The honest tradeoff is availability.** Stacks are an HCP Terraform feature and do not run in
open-source CLI workflows or in OpenTofu, and they are not offered on legacy HCP Terraform team
plans. If you are self-hosting state in S3, Stacks are not an option and the directory-per-env
or Terragrunt rows above remain the answer.


### Meta-arguments (control resource creation)

| Meta-argument | Purpose |
|---------------|---------|
| `count` | Create N copies indexed by integer |
| `for_each` | Create instances keyed by a map/set (stable addresses) |
| `depends_on` | Force explicit ordering when implicit deps don't exist |
| `lifecycle` | `create_before_destroy`, `prevent_destroy`, `ignore_changes` |
| `provider` | Pin a resource to a specific provider alias (multi-region) |

---

## 5. Architecture Diagrams

**Terraform core loop**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    HCL(["HCL config<br/>main.tf / variables.tf"])
    Init(terraform init<br/>download providers,<br/>configure backend)
    Plan{"terraform plan<br/>refresh state, diff vs HCL"}
    Create("+ create")
    Update("~ update")
    Replace("-/+ replace")
    Destroy("- destroy")
    Apply(terraform apply<br/>walk DAG, parallelism 10)
    State[("terraform.tfstate (S3)<br/>release the S3 lockfile")]

    HCL --> Init --> Plan
    Plan --> Create --> Apply
    Plan --> Update --> Apply
    Plan --> Replace --> Apply
    Plan --> Destroy --> Apply
    Apply --> State

    class HCL io
    class Init mathOp
    class Plan mathOp
    class Create train
    class Update train
    class Replace lossN
    class Destroy lossN
    class Apply train
    class State base
```

*The reconciliation diff at the heart of every `plan`: desired HCL minus refreshed state classifies each resource into create, update, replace, or destroy; `-/+ replace` (destroy then recreate) is the dangerous outcome to scrutinize before `apply` executes the diff with parallelism 10 and writes state back to S3.*

**Remote state with S3-native locking**

```mermaid
sequenceDiagram
    participant A as Engineer A
    participant L as S3 Lockfile
    participant C as AWS + S3 State
    participant B as Engineer B

    A->>L: terraform apply, PutObject If-None-Match
    L-->>A: lock acquired
    B->>L: terraform apply -lock-timeout=5m, request lock
    L-->>B: lock held, try again
    A->>C: mutate AWS, write tfstate
    C-->>A: state written
    A->>L: release lock
    L-->>B: lock acquired
    B->>C: read state, sees A's changes
    Note over A,B: without the lock, concurrent writes<br/>would corrupt the single state file
```

*Engineer B's `apply` tries the `.tflock` object again until Engineer A releases it, because of `-lock-timeout=5m`; with the default of `0s` it stops at once with a lock error. S3 conditional writes make the lock acquisition atomic, so writes to the single S3 state file always serialize, the exact mechanism that prevents Pitfall 1's state corruption.*

<!-- clip dead-run-leaves-the-lock -->

**Dependency graph (Terraform builds a DAG, applies in topological order)**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    VPC(aws_vpc.main)
    Subnet(aws_subnet.app<br/>depends on vpc id)
    IGW(aws_internet_gateway.igw)
    Instance(["aws_instance.web<br/>depends on subnet id"])

    VPC --> Subnet
    VPC --> IGW
    Subnet --> Instance

    class VPC base
    class Subnet mathOp
    class IGW frozen
    class Instance train
```

*`aws_vpc.main` is the shared prerequisite; its two children `aws_subnet.app` and `aws_internet_gateway.igw` have no dependency on each other, so Terraform creates them in parallel, while `aws_instance.web` waits on the subnet.*

---

## 6. How It Works — Detailed Mechanics

### A minimal, real configuration

```hcl
terraform {
  required_version = ">= 1.11"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.57" }   # pin major; allow minor+patch (>= 6.57.0, < 7.0.0)
  }
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "network/terraform.tfstate"      # one key per state slice
    region       = "us-east-1"
    use_lockfile = true                             # S3-native state locking (no DynamoDB table)
    encrypt      = true                             # SSE on state at rest
  }
}

provider "aws" {
  region = "us-east-1"
}

variable "cidr" {
  type    = string
  default = "10.0.0.0/16"
}

resource "aws_vpc" "main" {
  cidr_block           = var.cidr
  enable_dns_hostnames = true
  tags                 = { Name = "prod-vpc", ManagedBy = "terraform" }
}

resource "aws_subnet" "app" {
  vpc_id            = aws_vpc.main.id          # implicit dependency -> ordering
  cidr_block        = cidrsubnet(var.cidr, 8, 1)
  availability_zone = "us-east-1a"
}

output "vpc_id" {
  value = aws_vpc.main.id
}
```

Two lines in that config are quiet arithmetic rather than configuration: the `cidrsubnet` call and the `~>` version constraint.

```
cidrsubnet(prefix, newbits, netnum)
  new prefix length = old prefix length + newbits
  subnet            = the netnum-th block of that size inside prefix (zero-indexed)
  blocks available  = 2 ^ newbits
```

**Stated plainly.** "Chop the parent CIDR into `2^newbits` equal pieces and hand me piece number `netnum`."

| Symbol | What it is |
|--------|------------|
| `prefix` | The parent network being carved up — here `var.cidr` = `10.0.0.0/16` |
| `newbits` | How many bits to borrow from the host portion; each bit halves the block size |
| `netnum` | Which block to return, counting from 0 |
| `2 ^ newbits` | Total blocks the parent splits into — the ceiling on `netnum` |
| `32 - new prefix` | Bits left for hosts, so `2 ^ that` addresses per block |

**Walk one example.** The exact call in the subnet resource above:

```
  cidrsubnet("10.0.0.0/16", 8, 1)

    new prefix length  =  16 + 8            =  /24
    blocks available   =  2^8               =  256 subnets
    addresses each     =  2^(32-24) = 2^8   =  256 addresses
    usable on AWS      =  256 - 5           =  251  (AWS reserves 5 per subnet)

    netnum 0  ->  10.0.0.0/24
    netnum 1  ->  10.0.1.0/24    <- what this config returns
    netnum 2  ->  10.0.2.0/24
```

The payoff is that subnet CIDRs are *derived*, not typed. Change `var.cidr` from `10.0.0.0/16` to `10.5.0.0/16` and every subnet moves with it, with no chance of the overlapping-CIDR mistake pitfall 2 of the cloud networking module warns about. Hard-coded subnet strings break silently the first time someone re-uses the module in a second account.

```
~> A.B     allows  >= A.B.0  and  < (A+1).0.0     (rightmost written component = minor)
~> A.B.C   allows  >= A.B.C  and  < A.(B+1).0     (rightmost written component = patch)
```

**The idea behind it.** "Let the last number you actually typed float upward, and freeze everything to its left."

The subtlety that trips people: the ceiling depends on *how many components you wrote*, not on the values. Two components means the minor may float; three means only the patch may.

| Symbol | What it is |
|--------|------------|
| `~>` | The pessimistic constraint operator — an upper bound you did not have to write |
| rightmost written component | The only part allowed to increase; where you stop typing sets the ceiling |
| `>=` (loose) | No upper bound at all — a new major provider can land in CI unannounced |
| `.terraform.lock.hcl` | Records the exact version *resolved*, so machines agree even within the range |

**Walk one example.** The `~> 6.57` pin used in this config, against the alternatives:

```
   constraint      allowed range                 6.57.3?   6.58.0?   7.0.0?
   ~> 6.57         >= 6.57.0  and  < 7.0.0         yes       yes       no
   ~> 6.57.1       >= 6.57.1  and  < 6.58.0        yes        no       no
   ~> 6.0          >= 6.0.0   and  < 7.0.0         yes       yes       no
   >= 6.0          >= 6.0.0   and  no ceiling      yes       yes      yes
```

Read the first row carefully: `~> 6.57` is a *major* pin, not a patch pin — it still admits `6.58.0`, `6.59.0`, and every later minor. Only the three-component form `~> 6.57.1` restricts you to patches within `6.57.x`. If pitfall 5's "a new provider changes a default and proposes surprise diffs" is the risk you actually care about, the two-component form does not close it on its own — the committed `.terraform.lock.hcl` is what makes every machine resolve the identical version inside whichever range you chose.

### Reading the plan output (the four operation symbols)

```bash
terraform plan
#   + create        -> resource will be added
#   ~ update         -> in-place attribute change (no downtime)
#   -/+ replace      -> destroy then recreate (DOWNTIME / new ID) -- read these carefully
#   - destroy        -> resource removed
#
# Example dangerous line:
#   aws_db_instance.main must be replaced
#   + storage_encrypted = true   # forces replacement -> data loss risk!
```

The `-/+` (replace) is where production incidents are born. A change to an immutable attribute (an EC2 AMI, `storage_encrypted` or `kms_key_id` on an RDS instance, an S3 bucket name) destroys and recreates the resource. Note which RDS changes are *not* immutable: `engine_version` is an in-place modify (a major bump additionally needs `allow_major_version_upgrade = true`), and so is renaming via `identifier` — the provider docs' "Forces new resource" marker is the authority, not intuition.

### Modules — reuse a pattern

```hcl
# modules/vpc/main.tf -- the reusable unit
variable "name"  { type = string }
variable "cidr"  { type = string }
resource "aws_vpc" "this" {
  cidr_block = var.cidr
  tags       = { Name = var.name }
}
output "id" { value = aws_vpc.this.id }

# root usage -- instantiate the module twice
module "vpc_dev" {
  source = "./modules/vpc"
  name   = "dev"
  cidr   = "10.1.0.0/16"
}
module "vpc_prod" {
  source = "./modules/vpc"
  name   = "prod"
  cidr   = "10.2.0.0/16"
}
# reference outputs:  module.vpc_prod.id
```

### `count` vs `for_each` (and why `for_each` is usually better)

```hcl
locals { roles = ["api", "worker", "cron"] }   # each role has its own image in var.ami_by_role

# count: indexed by integer -> removing the middle element re-indexes the rest
resource "aws_instance" "web" {
  count = length(local.roles)
  ami   = var.ami_by_role[local.roles[count.index]]
  # address: aws_instance.web[0..2]; remove "worker" and cron moves from [2] to [1]
  # -> [1] is REPLACED (its AMI is now the cron image), [2] is DESTROYED
}

# for_each: keyed by a stable map key -> add/remove without disturbing others
resource "aws_instance" "web" {
  for_each = toset(local.roles)
  ami      = var.ami_by_role[each.key]
  tags     = { role = each.key }
  # address: aws_instance.web["api"]; removing "worker" leaves "api"/"cron" untouched
}
```

The shift needs a value that comes from the list through `count.index`. With `count = 3` and one AMI for all, the copies are the same, and a lower count destroys only the last one. How much the shift costs depends on the attribute: a new `ami` or `subnet_id` forces a replacement, a new tag is an update in place.

<!-- clip list-index-shifts-the-neighbours -->

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Delete(("Delete the<br/>middle instance"))

    subgraph CNT["count: index addressing"]
        direction LR
        c012("3 instances<br/>index 0, 1, 2")
        cshift{"remove index 1<br/>rest re-indexes"}
        cresult("index 2 becomes 1<br/>DESTROYED + RECREATED")
        c012 --> cshift --> cresult
    end

    subgraph FE["for_each: key addressing"]
        direction LR
        fkeys("3 instances<br/>keys api, worker, cron")
        fshift{"remove key worker"}
        fresult("api and cron<br/>UNTOUCHED")
        fkeys --> fshift --> fresult
    end

    Delete --> c012
    Delete --> fkeys

    class Delete mathOp
    class c012 io
    class cshift lossN
    class cresult lossN
    class fkeys io
    class fshift mathOp
    class fresult train
```

*When the middle entry leaves the list, `count` gives every later entry a slot one lower. Cron moves from `web[2]` to `web[1]`, so its server is destroyed and a new one is built, although nothing about cron changed. Under `for_each`, only the instance of the removed key disappears.*

**What it means.** "Under `count` over a list, removing one element does not cost you one resource. It costs you every resource that stood behind it in the list."

```
count    collateral = N - 1 - k    UNCHANGED resources destroyed+recreated after removing index k
for_each collateral = 0            nothing else moves, regardless of N or position
```

Both forms destroy the element you asked to remove. "Collateral" counts only the resources that you did not touch and that are rebuilt anyway. The formula holds when an attribute that forces replacement comes from the list.

| Symbol | What it is |
|--------|------------|
| `N` | How many instances the `count` currently produces |
| `k` | Zero-based index of the element you are removing |
| `N - 1 - k` | Count of elements after `k`, every one of which shifts down one slot |
| shift | The next element's values arrive at this address, so Terraform replaces the object there, and the last address is destroyed |
| `for_each` key | A stable string address; nothing "shifts" because nothing is positional |

**Walk one example.** Removing an element from fleets of different sizes:

```
    N      remove k      count collateral N-1-k      for_each collateral
    3         0                    2                          0
    3         1                    1                          0     <- the pitfall 3 case
    3         2                    0                          0
   10         2                    7                          0
   10         9                    0                          0
```

Two things fall out of the table. Removing the *last* index is the one case where `count` is harmless (`N - 1 - k = 0`), which is why the bug hides during development — people usually shrink a fleet from the end — and detonates the first time someone deletes from the middle of a production list. And the damage scales with the fleet: pitfall 3's list of 3 rebuilds one server that nobody changed, but the same mistake at index 2 of a 10-node fleet rebuilds 7 of them, all with unintended downtime and all invisible unless you read the plan.

### Workspaces — multiple states, one config

```bash
terraform workspace new staging
terraform workspace select staging       # now applies write to a staging state file
# reference in config:  terraform.workspace == "prod" ? 5 : 1   # bigger fleet in prod
```

### Drift detection and reconciliation

```bash
terraform plan -refresh-only            # show drift WITHOUT proposing config-driven changes
# Someone changed an SG rule in the console:
#   ~ aws_security_group.web ingress = [80] -> [80, 22]   (drift from cloud)
# Either: (a) accept it into config (commit the change), or
#         (b) apply to revert the cloud back to HCL.
```

```mermaid
stateDiagram-v2
    [*] --> InSync: terraform apply
    InSync --> Drifted: manual console change
    Drifted --> Detected: plan -refresh-only
    Detected --> InSync: accept into HCL, commit
    Detected --> InSync: apply reverts cloud
```

*A console edit silently moves the cloud out of sync with HCL — for example, someone widening a security group's ingress from port 80 to ports 80 and 22; `plan -refresh-only` is the only step that surfaces the gap, and remediation is always one of two choices: fold the change into HCL, or `apply` to revert the cloud back to the declared state.*

### Importing existing resources (bring unmanaged infra under Terraform)

```hcl
# Terraform 1.5+ declarative import block (preferred over the old `terraform import` CLI)
import {
  to = aws_s3_bucket.legacy
  id = "acme-legacy-logs"          # existing bucket name
}
resource "aws_s3_bucket" "legacy" {
  bucket = "acme-legacy-logs"
}
```

```bash
terraform plan -generate-config-out=generated.tf   # 1.5+: scaffold HCL for imported resource
terraform apply                                     # state now tracks the existing bucket
```

Up to Terraform 1.15 an `import` block is valid only in the root module, so importing into a module means writing `to = module.logs.aws_s3_bucket.this` in the root. From 1.16.0 (2026-08-26) a module can carry its own `import` blocks, so a module that adopts existing infrastructure ships the import with it.

### Keeping secrets out of state

State stores every attribute in plaintext JSON, and `sensitive = true` only masks CLI output. Three features decide where a secret ends up:

```hcl
# ephemeral resource (1.10+): read at plan/apply time, never written to plan or state
ephemeral "aws_secretsmanager_secret_version" "db" {
  secret_id = aws_secretsmanager_secret.db.id
}

resource "aws_db_instance" "main" {
  # write-only argument (1.11+): sent to the provider, never stored
  password_wo         = jsondecode(ephemeral.aws_secretsmanager_secret_version.db.secret_string)["password"]
  password_wo_version = 1          # stored; bump it to push a rotated value
  # ...
}

# store block (1.16+): the opposite direction. It copies an ephemeral value INTO state
# (sensitive_output) so a later run can read it again. Use it only when that is the goal.
resource "terraform_data" "bootstrap_token" {
  store {
    input     = ephemeral.random_password.bootstrap.result
    sensitive = true
    version   = 1                  # input changes are ignored until version changes
  }
}
```

An ephemeral value can flow only into write-only arguments, provider and provisioner configuration, other ephemeral blocks, and the `store` block's `input`; Terraform rejects it in an ordinary argument, so a plan that compiles has not leaked it by accident. The `store` block is the explicit opt-in to persist one, which makes the leak visible in review instead of silent.

### State surgery (use sparingly, always back up first)

```bash
terraform state list                                  # enumerate managed resources
terraform state mv aws_instance.old aws_instance.new  # rename without destroy/recreate
terraform state rm aws_instance.web                   # stop managing (does NOT delete in cloud)
terraform state pull > backup.tfstate                 # ALWAYS back up before surgery
```

---

## 7. Real-World Examples

- **Multi-account AWS landing zone**: a platform team uses one state slice per account-and-domain (`network`, `iam`, `eks`), with an S3 backend and `use_lockfile` per account. A new team gets an account provisioned by a `terraform apply` of an account-factory module — repeatable, reviewed, audited.
- **EKS cluster + node groups as a module**: the `terraform-aws-modules/eks` community module (165M+ registry downloads) is instantiated per environment; upgrading Kubernetes is a version bump in the module input plus a reviewed `plan`. Cross-link [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md).
- **Drift remediation in CI**: a nightly `terraform plan -detailed-exitcode` runs in CI; exit code 2 (changes present) opens a ticket — catching console hot-fixes before they cause surprise replacements.
- **Disaster recovery**: because the entire VPC/RDS/EKS topology is in HCL with remote state, rebuilding a destroyed region is `terraform apply` against a fresh backend — see [disaster_recovery_and_resilience](../disaster_recovery_and_resilience/disaster_recovery_and_resilience.md).

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| State location | Local file | Remote (S3 + `use_lockfile`) | Team collaboration & locking |
| Env isolation | Workspaces | Directory/account per env | Convenience vs blast-radius isolation |
| Resource fan-out | `count` | `for_each` | Stable addressing (avoid re-index churn) |
| State granularity | One big state | Many small states | Plan speed/blast radius vs cross-ref complexity |
| Provider version | Loose (`>=`) | Pinned (`~>`) | Latest features vs reproducible plans |
| Secrets | Ordinary arguments and data sources | Write-only arguments fed by `ephemeral` resources | Convenience vs leakage (state stores every non-write-only value in plaintext) |
| Apply driver | Local CLI | Atlantis / HCP Terraform / CI | Simplicity vs policy + audit + locking |

---

## 9. When to Use / When NOT to Use

**Use Terraform when:** provisioning cloud infrastructure (networks, compute, managed DBs, IAM, Kubernetes clusters) that should be reproducible, reviewed, and version-controlled; managing multiple environments that must stay consistent; or you need multi-cloud/provider-agnostic provisioning under one tool and workflow.

**Reconsider when:** configuring the *inside* of servers (package installs, files, services) — that's [configuration_management](../configuration_management/configuration_management.md)'s job (Ansible/Packer), though Terraform can trigger it. Avoid Terraform for fast-changing application deploys where a GitOps/Kubernetes controller fits better (see [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md)). For a single resource you'll touch once, the console may be faster — but anything you'll reproduce or audit belongs in IaC. Heavy imperative logic (loops with side effects, complex branching) signals you may want Pulumi instead (see [terraform_advanced_and_alternatives](../terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md)).

---

## 10. Common Pitfalls

**Pitfall 1 — Local state shared over a drive / no locking → state corruption.**

```hcl
# BROKEN: default local backend, state file emailed/dropbox'd between engineers.
terraform {
  # no backend block -> local terraform.tfstate on each laptop
}
# Two engineers apply concurrently -> divergent local states -> resources double-created
# or orphaned; merging two .tfstate files by hand is a nightmare.
```

<!-- clip two-laptops-two-states -->

```hcl
# FIX: remote backend with locking so applies serialize and state is shared.
terraform {
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "app/terraform.tfstate"
    region       = "us-east-1"
    use_lockfile = true    # S3 lockfile -> second apply is refused, no corruption
    encrypt      = true
  }
}
```

**Pitfall 2: Secrets land in state as plaintext.** A sensitive value passed to an ordinary argument (an RDS `password`, a `tls_private_key`), or read through a `data` source, is stored *unencrypted inside the state JSON*, regardless of `sensitive = true` (which only masks console output). Anyone with read access to the S3 bucket can read the password. FIX: on Terraform 1.11+, pass secrets only to write-only arguments (`password_wo` with `password_wo_version` on `aws_db_instance`) from an `ephemeral` resource, which Terraform stores in neither plan nor state, or let RDS own the password with `manage_master_user_password = true`. Still restrict the S3 bucket policy, KMS-encrypt state, never commit state to Git, and keep the secret of record in [secrets_management](../secrets_management/secrets_management.md) (Vault dynamic creds / AWS Secrets Manager).

**Pitfall 3 — `count` re-indexing destroys the wrong resources.**

```hcl
# BROKEN: removing the middle entry re-indexes everything after it.
locals { roles = ["api", "worker", "cron"] }

resource "aws_instance" "node" {
  count = length(local.roles)                    # node[0] api, node[1] worker, node[2] cron
  ami   = var.ami_by_role[local.roles[count.index]]
}
# Remove "worker" from the list -> cron moves from node[2] to node[1]
# -> node[1] is REPLACED with a new cron server, and the cron server that ran is DESTROYED.
```

```hcl
# FIX: use for_each with stable keys so identities don't shift.
resource "aws_instance" "node" {
  for_each = toset(local.roles)                  # node["api"], node["worker"], node["cron"]
  ami      = var.ami_by_role[each.key]
  tags     = { role = each.key }
}
# Removing "worker" leaves "api" and "cron" completely untouched.
```

**Pitfall 4 — Ignoring `-/+ replace` in the plan.** Engineers skim the plan, miss that adding `storage_encrypted = true` to an existing unencrypted RDS instance *forces replacement* (AWS cannot encrypt a live volume in place), and `apply` destroys the production database. FIX: read every `-/+` line, add `lifecycle { prevent_destroy = true }` to critical stateful resources, and require plan review in CI — the real remedy for that particular change is a snapshot-restore into a new encrypted instance, not an in-place edit.

**Pitfall 5 — Provider version drift.** Using `>= 6.0` lets a CI run pick up a new provider that changes a default and proposes surprise diffs. FIX: pin with `~> 6.57` and commit `.terraform.lock.hcl` so every machine resolves identical provider versions.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Terraform CLI | Core `init`/`plan`/`apply`/`destroy` engine |
| OpenTofu | Linux Foundation fork under MPL 2.0; drop-in CLI (see [terraform_advanced_and_alternatives](../terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md)) |
| S3 (`use_lockfile`) | Remote state + native locking on AWS |
| `.terraform.lock.hcl` | Provider version + checksum lockfile (commit it) |
| `terraform fmt` / `validate` | Canonical formatting + syntax/type checks |
| `terraform test` | Native unit/integration tests for modules (`.tftest.hcl` run blocks) |
| `tflint` | Linter catching provider-specific mistakes |
| Trivy (`trivy config`) / Checkov | Static security scanning of HCL |
| `terraform-docs` | Auto-generate module docs from variables/outputs |
| Atlantis | PR-driven plan/apply with locking and audit |
| Terraform Stacks | Components + deployments planned as one unit; HCP Terraform only |
| Terragrunt | DRY backends/inputs across many states |
| Infracost | Cost estimate in the PR |

---

## 12. Interview Questions with Answers

**Q: What is the Terraform state file and why is it critical?**
**Short:** The state file maps each resource to its real-world ID and cached attributes, and Terraform trusts it as the source of truth for computing diffs.
The state file is a JSON document mapping each resource in your config (e.g., `aws_instance.web`) to its real-world ID (`i-0abc123`) and caching its attributes, so Terraform can compute diffs without re-discovering everything. It is the source of truth Terraform trusts: if state is lost, Terraform thinks nothing exists and will try to recreate duplicates; if state disagrees with the cloud, the next plan reconciles toward state. Always store it remotely with locking and never edit it by hand without a backup.

**Q: Explain the `init` → `plan` → `apply` lifecycle.**
**Short:** `init` sets up providers and the backend, `plan` diffs refreshed state against your HCL as a dry run, and `apply` executes that diff and writes state back.
`init` downloads providers and modules and configures the backend; `plan` refreshes state against the cloud, diffs it against your HCL, and prints proposed creates/updates/replaces/destroys; `apply` walks the dependency graph and executes that diff via provider APIs, then writes back state. `plan` is a safe dry run — the place you catch dangerous `-/+` replacements before they happen. In CI you save the plan (`terraform plan -out=tfplan`) and apply exactly that artifact so what's reviewed is what runs.

**Q: Why is remote state with locking necessary for teams?**
**Short:** A remote backend with locking serializes applies so concurrent runs can't corrupt one shared state file into duplicated or orphaned resources.
Local state can't be safely shared, and concurrent applies against one state file corrupt it — two engineers each write a partial state, producing duplicated or orphaned resources. A remote backend (S3 with `use_lockfile = true`) serializes applies via a lock: while the first `apply` holds the `.tflock` object the second one stops with a lock error, or tries again for as long as `-lock-timeout` allows, and everyone reads the same authoritative state. This is the single most important step to move Terraform from solo use to team use.

**Q: What's the difference between `count` and `for_each`, and which is safer?**
**Short:** `count` indexes resources by integer, so removing a middle list entry re-indexes the later ones and can rebuild them; `for_each` uses stable map or set keys and leaves the others untouched.
`count` creates resources indexed by integer (`[0]`, `[1]`). When the values come from a list, removing a middle entry re-indexes the rest, and Terraform replaces resources that only shifted position if an attribute such as `ami` or `subnet_id` changes with the slot. `for_each` keys instances by a stable map/set key (`["api"]`, `["worker"]`), so adding or removing one leaves the others untouched. Prefer `for_each` for anything where identities matter; reserve `count` for simple "N identical copies" or conditional creation (`count = var.enabled ? 1 : 0`).

**Q: What does it mean when a plan shows `-/+` (replace), and why is it dangerous?**
**Short:** `-/+` means Terraform will destroy and recreate a resource because you changed an attribute the provider marks "forces new resource," risking data loss.
`-/+` means Terraform will destroy the existing resource and create a new one because you changed an attribute the provider marks "Forces new resource" (an EC2 AMI, `storage_encrypted` or `kms_key_id` on an RDS instance, an S3 bucket name). For stateless resources it's fine; for stateful ones (databases, EBS volumes) it can mean data loss and downtime. Always scrutinize `-/+` lines, protect critical resources with `lifecycle { prevent_destroy = true }`, and use `create_before_destroy` where a replacement must avoid a gap.

**Q: How do you keep secrets out of Terraform state?**
**Short:** Pass them only to write-only arguments fed by ephemeral resources (Terraform 1.11+), or let the service own the secret; ordinary arguments and data sources still store it in state as plaintext.
Since Terraform 1.11, write-only arguments such as `password_wo` on `aws_db_instance` take a value from an `ephemeral` resource (`ephemeral "random_password"` or `ephemeral "aws_secretsmanager_secret_version"`), and Terraform stores it in neither the plan nor state; only the companion `password_wo_version` is recorded, and bumping it pushes a new value. The other route is to let the service own the secret: `manage_master_user_password = true` makes RDS generate the master password and keep it in Secrets Manager. Everything else still lands unencrypted in the state JSON: an ordinary `password` argument, a `tls_private_key`, any value read through a `data` source. `sensitive = true` only masks CLI output, not the stored value. So also encrypt state at rest (KMS on the S3 bucket), lock down bucket access, never commit state to Git, and keep the secret of record in Vault or AWS Secrets Manager (see [secrets_management](../secrets_management/secrets_management.md)), with dynamic credentials where possible.

**Q: What is drift and how do you detect and remediate it?**
**Short:** Drift is the live cloud resource diverging from state/HCL; detect it with `plan -refresh-only` or a CI `-detailed-exitcode` check, then commit or reapply to fix it.
Drift is when the real cloud resource diverges from what state/HCL describes — usually because someone changed it manually in the console. Detect it with `terraform plan -refresh-only` (shows cloud-vs-state differences without config changes) or a nightly `terraform plan -detailed-exitcode` in CI (exit code 2 means drift). Remediate by either accepting the change into HCL (commit it) or running `apply` to revert the cloud back to the declared state — the discipline of "change infra via PR, not console" prevents it in the first place.

**Q: How do you bring an existing, manually-created resource under Terraform management?**
**Short:** Write matching `import` and `resource` blocks (or use imperative `terraform import`), then run `plan` and reconcile until it shows no changes.
Use the declarative `import` block (Terraform 1.5+): write an `import { to = ..., id = ... }` block and a matching `resource` block, then `terraform plan -generate-config-out=...` can scaffold the HCL and `apply` records it in state. The older imperative `terraform import <addr> <id>` still works but doesn't generate config. From Terraform 1.16, `import` blocks can also live inside child modules instead of only the root. After import, run a `plan` and reconcile until it shows no changes, which proves your HCL matches the live resource exactly.

**Q: What are Terraform modules and when should you write one?**
**Short:** A module is a reusable, parameterized bundle of resources with variable inputs and outputs, worth writing once a pattern repeats or needs enforced standards.
A module is a reusable, parameterized bundle of resources with `variable` inputs and `output` outputs — you write a VPC or EKS pattern once and instantiate it per environment. Write a module when you'll repeat a pattern, want to enforce standards (tagging, encryption defaults), or need to hide complexity behind a clean interface. Keep modules focused and composable; avoid the "one giant module that does everything," which becomes as hard to change as the infrastructure it replaced.

**Q: Workspaces vs directory-per-environment: how do you isolate environments?**
**Short:** Workspaces give one config multiple state files cheaply but share config and backend, while directory-per-environment gives stronger isolation at the cost of duplication.
Workspaces give one config multiple state files (`terraform workspace select prod`) — cheap and DRY, but they share the same backend and config, so a bad change can hit all environments and isolation is weak. Directory-per-environment (`envs/dev`, `envs/prod`, each with its own backend, ideally separate AWS accounts) gives strong blast-radius isolation at the cost of some duplication. For serious prod/dev separation, separate accounts/backends win; workspaces suit ephemeral or similar-shaped environments.

**Q: How does Terraform order operations, and how do you control ordering?**
**Short:** Terraform builds a dependency graph from resource references and orders and parallelizes accordingly, with `depends_on` adding explicit ordering when no reference exists.
Terraform builds a directed acyclic graph from references — `aws_subnet.app` referencing `aws_vpc.main.id` creates an implicit dependency, so the VPC is created first; independent nodes run in parallel (default `-parallelism=10`). When there's no reference but a real ordering need (an IAM policy that must exist before a resource uses it indirectly), add explicit `depends_on`. Avoid overusing `depends_on`; prefer real references so the graph stays accurate.

**Q: What's the purpose of `.terraform.lock.hcl` and should you commit it?**
**Short:** It pins the exact provider versions and checksums selected, and committing it ensures every engineer and CI runner resolves identical providers.
It's the dependency lockfile recording the exact provider versions and their checksums that were selected, analogous to `package-lock.json`. Commit it so every engineer and CI runner resolves identical provider versions and gets byte-identical plans — without it, a `>= 6.0` constraint could silently pull a newer provider that changes defaults and proposes surprise diffs. Update it deliberately with `terraform init -upgrade` and review the resulting plan.

**Q: How do `terraform state mv` and `terraform state rm` differ, and when do you use them?**
**Short:** `state mv` relocates a resource's address in state without touching the real resource, while `state rm` drops it from state without deleting it in the cloud.
`state mv` renames or moves a resource within state (e.g., after refactoring `aws_instance.old` to `aws_instance.new`) so Terraform updates the address instead of destroying and recreating the real resource. `state rm` removes a resource from state without deleting it in the cloud — used to hand a resource off to another config or stop managing it. Both are state surgery: always `terraform state pull > backup.tfstate` first, because a mistake can orphan or duplicate real infrastructure.

**Q: How do you reduce blast radius and plan time as infrastructure grows?**
**Short:** Split one monolithic state into smaller states by lifecycle or ownership, shrinking plan time and blast radius at the cost of coordinating cross-state references.
Split one monolithic state into multiple smaller states by lifecycle/ownership (`network`, `iam`, `data`, `app`), each with its own backend key — this shrinks plan time, limits what any single apply can break, and lets teams own their slice. Share values across states via `terraform_remote_state` data sources or, better, published outputs in a parameter store. The tradeoff is cross-state references add coordination, so split along stable, low-churn boundaries.

**Q: What changed with the Terraform-to-OpenTofu license fork, and does it affect your code?**
**Short:** HashiCorp relicensed Terraform to the source-available BUSL in 2023, prompting the MPL-licensed OpenTofu fork that is a largely drop-in CLI replacement.
In August 2023 HashiCorp relicensed Terraform from MPL 2.0 to the BUSL (a source-available, non-compete license), prompting the Linux Foundation-backed OpenTofu fork that keeps the MPL and is a drop-in CLI replacement. Your HCL, providers, and workflow are largely identical, so migration is mostly swapping the binary and re-running `init`; the divergence to watch is newer features landing differently in each. Choose based on licensing comfort and the specific features (e.g., state encryption, early variable evaluation) each ships — covered in [terraform_advanced_and_alternatives](../terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md).

**Q: Your team has 40 directory-per-env states and every release needs them applied in a specific order. What does Terraform Stacks change?**
**Short:** Stacks move the dependency graph inside Terraform — components reference each other directly and deploy as one planned unit — instead of leaving the ordering to a pipeline or a wrapper.

Stacks move the ordering problem from your pipeline into Terraform. Today that graph lives somewhere outside the configuration: a Jenkins job that applies `network` then `data` then `app`, or a Terragrunt `dependency` block, with cross-state values passed by `terraform_remote_state`. In a Stack you declare each module as a `component` in a `.tfcomponent.hcl` file, reference one component's outputs from another directly (`component.network.private_subnet_ids`), and instantiate the whole set into named `deployment`s in `.tfdeploy.hcl` — each deployment keeps its own isolated state, but HCP Terraform derives the apply order and plans the set as one unit, so a change rippling across four components appears in a single plan instead of four sequential ones. The catch, and you should say it in an interview because it is the first thing a good interviewer asks: **Stacks are an HCP Terraform feature**, unavailable in the open-source CLI workflow, in OpenTofu, and on legacy HCP team plans. If your state lives in your own S3 bucket, this is not on the menu and directory-per-env with a pipeline remains the right answer.

**Q: What does `required_version = ">= 1.11"` actually protect you from, and why not pin it exactly?**
**Short:** It is a floor: an older CLI stops with a clear version message before it reads newer syntax, and pinning it exactly would break every colleague who is one patch ahead.

`required_version` is a compatibility floor, and its job is to stop an older binary with a message that names the version it needs. The `>= 1.11` on this page is not arbitrary: 1.11 is where S3-native state locking went GA, so it is the oldest CLI with stable support for the `use_lockfile = true` in this configuration's backend block; a CLI from before 1.10 rejects that argument as unsupported, which says nothing about the real cause, and 1.10 offers it only as an experiment. Pinning it exactly (`= 1.11.0`) is the common overcorrection and it is worse: every teammate, CI runner and Atlantis bot then has to hold that precise patch, and a security patch release breaks the whole team at once. Use a floor for the CLI and a pessimistic major pin (`~> 6.57`) for providers, and commit `.terraform.lock.hcl` so provider *versions and checksums* are reproducible even though the constraint is a range. The current stable line is 1.17.x, so a `>= 1.11` floor is easy to satisfy.

**Q: You run `terraform plan` and it wants to destroy and recreate a resource you only renamed in the config. Why, and what do you do?**
**Short:** Terraform keys state by resource address, so renaming the block makes the old address vanish and a new one appear — which reads as a destroy plus a create.

Terraform tracks resources by their address in state (`aws_instance.web`), not by any property of the cloud resource, so renaming the block makes the old address disappear and a new one appear — and a disappeared address means destroy, a new address means create. The cloud resource never changed; only your label for it did. The fix is to tell Terraform about the rename rather than let it infer a replacement, and there are two ways. The declarative one is a `moved` block, which you commit alongside the rename so every teammate and CI runner replays the same history: `moved { from = aws_instance.web  to = aws_instance.frontend }`. The imperative one is `terraform state mv aws_instance.web aws_instance.frontend`, which mutates state directly and is invisible to everyone else — use it only for a one-off you are cleaning up locally, and back the state up first. Prefer `moved` blocks: they are code-reviewable, they survive in history, and they cost nothing to keep. Delete one only after every state that uses the config has applied it, because a state that has not would read the rename as a destroy and a create again. The same trap fires when you move a resource into a module or add `for_each` to something that had none, and `moved` handles both.

<!-- clip rename-reads-as-destroy-and-create -->

---

## 13. Best Practices

- Use a **remote backend with locking** (S3 with `use_lockfile = true`) from day one; encrypt state and lock down bucket access.
- **Pin provider versions** with `~>` and **commit `.terraform.lock.hcl`** for reproducible plans.
- **Always review the plan**, especially `-/+ replace` lines; in CI, `plan -out=tfplan` then `apply tfplan` so reviewed == applied.
- Prefer **`for_each` over `count`** for stable addressing; protect stateful resources with `prevent_destroy`.
- **Never store secrets in HCL or state**: pass them to write-only arguments from `ephemeral` resources, keep the secret of record in [secrets_management](../secrets_management/secrets_management.md), and KMS-encrypt state.
- **Split state by lifecycle/ownership** to bound blast radius and speed up plans.
- Run **`fmt`, `validate`, `tflint`, `trivy config`/Checkov, and Infracost** in CI on every PR; gate with policy (see [policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md)).
- **Detect drift on a schedule** (`plan -detailed-exitcode`) and treat console changes as incidents to fold back into HCL.

---

## 14. Case Study

### Scenario: A startup outgrows local state and nearly destroys its production database

A 6-person startup runs Terraform from laptops with local state, sharing `terraform.tfstate` over a shared Dropbox. Two engineers apply on the same afternoon; their local states diverge, and the next apply orphans a NAT gateway and double-creates a load balancer. Worse, a junior engineer closes a compliance ticket by adding `storage_encrypted = true` to the production database, skims past the `-/+` replace line, and `apply` begins destroying it before they `Ctrl-C`.

```hcl
# BROKEN: local state, no locking, no protection on the database, secret in plaintext.
terraform {
  # no backend -> local terraform.tfstate, shared via Dropbox (corruption + race)
}
resource "aws_db_instance" "main" {
  engine            = "postgres"
  engine_version    = "17"
  username          = "admin"
  password          = "Sup3rSecret!"  # plaintext in HCL AND in state file
  storage_encrypted = true            # added later -> forces -/+ replace (data loss)
  # no lifecycle protection
}
```

```hcl
# FIX: remote locked state, KMS encryption, secret from Secrets Manager, destroy protection.
terraform {
  required_version = ">= 1.11"
  required_providers { aws = { source = "hashicorp/aws", version = "~> 6.57" } }
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "data/terraform.tfstate"
    region       = "us-east-1"
    use_lockfile = true               # serialize applies -> no corruption
    encrypt      = true               # SSE-KMS on state at rest
  }
}

ephemeral "aws_secretsmanager_secret_version" "db" {
  secret_id = "prod/rds/admin"        # secret of record lives OUTSIDE Terraform
}

resource "aws_db_instance" "main" {
  engine            = "postgres"
  engine_version    = "17"
  storage_encrypted = true
  username          = "admin"
  password_wo         = jsondecode(ephemeral.aws_secretsmanager_secret_version.db.secret_string)["password"]
  password_wo_version = 1               # write-only: never in plan or state; bump to push a rotated value

  lifecycle {
    prevent_destroy = true              # apply errors out instead of destroying the DB
    ignore_changes  = [engine_version]  # auto minor upgrades move the live version; upgrades go through a controlled process
  }
}
```

With remote locking, concurrent applies serialize and state stays consistent. `prevent_destroy` turns the accidental RDS replacement into a hard error rather than a deleted database, so encryption gets enabled the only way AWS allows (snapshot, restore into a new encrypted instance, cut over), and version upgrades become a deliberate, reviewed process. The password is read from AWS Secrets Manager through an `ephemeral` resource into the write-only `password_wo` argument, so it sits in neither HCL, the plan nor state; bumping `password_wo_version` pushes a rotated value, with rotation handled per [secrets_management](../secrets_management/secrets_management.md). KMS encryption and locked-down bucket access still matter, because state holds every other attribute of the database.

**Outcome:** state corruption incidents went to zero (locking), the near-miss database deletion became impossible (`prevent_destroy`), and the secret stopped living in version control. The team added a CI pipeline (`fmt` → `validate` → `tflint` → `plan -out`) with required review on the plan, so a dangerous `-/+` line can never reach `apply` unseen again.

**Discussion questions:**
1. Why does sharing local state over a file drive inevitably corrupt it, and exactly how does the S3 lockfile prevent that?
2. Why does the fix read the password through an `ephemeral` resource into `password_wo` instead of a `data` source into `password`, and what in state still needs KMS encryption?
3. How would you safely perform the `engine_version` upgrade that `ignore_changes` now suppresses?

---

**Cross-references:** [terraform_advanced_and_alternatives](../terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md) (Terragrunt, Pulumi, OpenTofu, policy), [configuration_management](../configuration_management/configuration_management.md) (server config after provisioning), [secrets_management](../secrets_management/secrets_management.md) (keeping secrets out of state), [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md) (declarative reconciliation for Kubernetes), [policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md) (Sentinel/OPA gating plans), [disaster_recovery_and_resilience](../disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) (rebuild a region via apply), [cloud_fundamentals_and_aws](../cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) (the resources Terraform provisions).
