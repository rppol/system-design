# Platform Engineering and Internal Developer Platforms

> Phase 7 — DevSecOps & Reliability · Difficulty: Advanced

> **Version anchor (2026-12-06).** Current releases: **Backstage v1.57.4** (2026-11-27), **Crossplane v2.5.0** (2026-11-24) and **function-patch-and-transform v0.11.3** (2026-11-24). The Crossplane examples use the v2 model (`apiextensions.crossplane.io/v2`, namespaced composite resources); v2 removed native patch-and-transform composition (`mode: Resources`) and composite-resource connection details, and v1 XRDs default to `scope: LegacyCluster`. DORA defines five software delivery metrics ([DORA metrics guide](https://dora.dev/guides/dora-metrics/)).

To measure whether the platform makes developers faster (DORA, SPACE, DevEx, DX Core 4), see [Developer Experience Metrics](../developer_experience_metrics/developer_experience_metrics.md).

---

## 1. Concept Overview

Platform engineering is the discipline of building and operating an **Internal Developer Platform (IDP)** — a curated, self-service layer of tooling, automation, and golden paths that lets product engineers ship software without becoming experts in Kubernetes, Terraform, networking, or security. The platform is treated as a *product*, with its developers as the customers, a roadmap, adoption metrics, and a feedback loop — not a ticket queue.

The IDP sits between developers and the underlying infrastructure. Instead of every team writing bespoke Terraform, Helm charts, CI pipelines, and IAM policies, the platform team encodes the organization's best practices into **golden paths** (also called paved roads): opinionated, supported, low-friction routes to production. A developer creates a new service through a portal in minutes — getting a repo, CI/CD, observability, an environment, and security baked in — rather than spending two weeks wiring it by hand and getting half of it wrong.

The reference open-source backbone is **Backstage** (created at Spotify, donated to the CNCF): a software catalog that inventories every service/API/resource, a **scaffolder** that generates new components from templates, **TechDocs** for docs-as-code, and a plugin ecosystem for CI/CD, Kubernetes, cost, and security views. On the provisioning side, **Crossplane** offers a Kubernetes-native control-plane alternative to Terraform: developers create a namespaced **composite resource (XR)** for a database or bucket, and the platform's `Composition` reconciles the real cloud resources continuously.

Platform success is measured with **DORA metrics** (deployment frequency, change lead time, failed deployment recovery time, change fail rate, deployment rework rate) and organized via **Team Topologies** (stream-aligned, platform, enabling, and complicated-subsystem teams). This module cross-references [`gitops_argocd_flux`](../gitops_argocd_flux/gitops_argocd_flux.md) (the delivery mechanism behind golden paths) and [`infrastructure_as_code_terraform`](../infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) (the alternative provisioning model to Crossplane).

The architecture of an ML platform and the build-or-buy choice are covered in [ML Platform Architecture and Build vs Buy](../../mlops/ml_platform_architecture_and_build_vs_buy/ml_platform_architecture_and_build_vs_buy.md).

---

## 2. Intuition

> **One-line analogy**: An IDP is a paved highway with on-ramps and guardrails — developers drive fast and safely without paving their own road, while still being free to go off-road when the highway does not reach their destination.

**Mental model**: Picture cognitive load as a budget. Every team has a fixed amount of attention; if they spend it on YAML, IAM, and pipeline plumbing, there is none left for the product. The platform team absorbs the undifferentiated heavy lifting into self-service abstractions, refunding that budget back to product engineers so they spend it on customer value.

**Why it matters**: Without a platform, every team reinvents deployment, secrets, monitoring, and security — inconsistently and insecurely — and the "DevOps team" becomes a ticket-driven bottleneck. Spotify built Backstage precisely because onboarding a new engineer to its sprawl of internal tools took weeks; the catalog cut it to hours.

**Key insight**: **A platform is a product, not a project.** If developers can route around it because the golden path is slower or more painful than rolling their own, the platform has failed regardless of how elegant its internals are. Adoption — not architecture — is the success metric.

---

## 3. Core Principles

1. **Platform-as-product**. The platform has named customers (product engineers), a roadmap, and adoption/satisfaction metrics. You discover requirements by talking to users, not by guessing in an architecture review.

2. **Self-service over tickets**. A developer should provision an environment, a database, or a new service themselves in minutes through a portal or API — no human in the loop for the common case.

3. **Golden paths, not golden cages**. Provide an opinionated, fully-supported path that is the *easiest* option, but keep the underlying primitives accessible for teams whose needs the path does not cover. Make the right thing the easy thing.

4. **Reduce cognitive load** (Team Topologies). The platform exists to shrink what a stream-aligned team must know to ship safely. If using the platform adds cognitive load, it is anti-platform.

5. **Thinnest viable platform (TVP)**. Start with the smallest abstraction that helps — sometimes a wiki page and a Terraform module — and grow only where demand proves it out. Do not build a giant portal nobody asked for.

6. **Measure with DORA**. Deployment frequency, change lead time, failed deployment recovery time, change fail rate, and deployment rework rate are the outcome metrics that tell you whether the platform is actually accelerating delivery.

7. **Encode policy, do not gatekeep**. Security and compliance are baked into the golden path (signed images, scanned dependencies, least-privilege IAM) so doing the right thing requires no extra developer effort.

---

## 4. Types / Architectures / Strategies

**Developer portal (Backstage)** — A single pane of glass. Core building blocks:
- **Software Catalog**: a graph of `Component`, `API`, `System`, `Resource`, and `Group` entities described by `catalog-info.yaml` files living next to the code, giving ownership, dependencies, and discoverability.
- **Scaffolder (Software Templates)**: parameterized generators that create a new repo with CI/CD, Dockerfile, Helm chart, and `catalog-info.yaml` pre-wired — the golden path made executable.
- **TechDocs**: docs-as-code rendered from Markdown in each repo, so documentation lives with the service.
- **Plugins**: Kubernetes, CI/CD, cost, PagerDuty, security scorecards surfaced per-service.

**Control-plane provisioning (Crossplane)** — Instead of imperative `terraform apply` in a pipeline, Crossplane runs *inside* Kubernetes and continuously reconciles cloud resources:
- **Providers**: install CRDs for AWS/GCP/Azure resources (e.g., `Instance`, `Bucket`).
- **Compositions**: platform-authored bundles mapping a high-level abstraction to many concrete resources.
- **Composite Resource Definitions (XRDs)** define the developer-facing API and its `scope`; with the default `scope: Namespaced` a developer creates a **composite resource (XR)** such as `PostgreSQLInstance` in their own namespace, and Crossplane provisions the RDS instance, subnet group, parameter group, and secret. Namespacing the XR is what puts ordinary Kubernetes RBAC in charge of who may ask for what, and it is why there is no longer a separate cluster-scoped-XR-plus-namespaced-Claim pair to keep in sync. The other values are `Cluster` (a cluster-scoped XR that can compose resources in any namespace, for platform-level resources) and `LegacyCluster`. v1-style XRDs (`apiextensions.crossplane.io/v1`) still work in v2 because their `scope` defaults to `LegacyCluster`, which does support claims; that is the migration escape hatch on the first upgrade, while the new `Namespaced` and `Cluster` XRs support no claims at all.

**Golden paths vs paved roads** — Same idea, slightly different emphasis: a *golden path* is the recommended end-to-end journey ("create a Java microservice"); a *paved road* is the supported, hardened toolchain that path runs on. Off-road is allowed but unsupported.

**Team Topologies** — Four team types: **stream-aligned** (own a product slice end-to-end), **platform** (provide the IDP as a service), **enabling** (coach teams to adopt new skills), and **complicated-subsystem** (own a deep specialized component). Interaction modes: collaboration, X-as-a-service, facilitating.

---

## 5. Architecture Diagrams

IDP layered architecture with developer self-service flow:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Dev(["Developer"])
    Dev -->|"create payments-service<br/>/ need a Postgres DB"| Portal

    subgraph Portal["Developer Portal (Backstage)"]
        direction LR
        Catalog["Catalog<br/>(graph)"]
        Scaffolder["Scaffolder<br/>(templates)"]
        TechDocs["TechDocs<br/>(docs)"]
        Plugins["Plugins<br/>(k8s / CI)"]
    end

    Portal -->|"generates repo<br/>+ manifests"| GoldenPath

    subgraph GoldenPath["Golden Path Automation<br/>(GitOps + Control Plane)"]
        direction LR
        K8s@{ icon: "logos:kubernetes", form: "square", label: "Kubernetes", pos: "b", h: 44 }
        GitRepo(["Git repo"]) --> ArgoCD["Argo CD / Flux"] --> K8s
        Claim(["Namespaced XR"]) --> Crossplane["Crossplane<br/>Composition"] --> CloudRes["Cloud resources"]
    end

    GoldenPath --> Infra

    subgraph Infra["Infrastructure"]
        direction LR
        EKS@{ icon: "logos:aws-eks", form: "square", label: "EKS", pos: "b", h: 44 }
        RDS@{ icon: "logos:aws-rds", form: "square", label: "RDS", pos: "b", h: 44 }
        S3@{ icon: "logos:aws-s3", form: "square", label: "S3", pos: "b", h: 44 }
        IAM["IAM"]
        VPC["VPC"]
    end

    class Dev io
    class Catalog base
    class TechDocs io
    class Scaffolder mathOp
    class Plugins frozen
    class GitRepo train
    class Claim req
    class ArgoCD,Crossplane mathOp
    class CloudRes,IAM,VPC base
```

Team Topologies interaction:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SA(["Stream-aligned team<br/>(product)"])
    PT(["Platform team<br/>(the IDP)"])
    EN(["Enabling team<br/>(coaching)"])

    SA <-->|"X-as-a-Service<br/>(self-service)"| PT
    SA <-.->|"facilitating"| EN
    PT <-.->|"facilitating"| EN

    class SA req
    class PT base
    class EN train
```

---

## 6. How It Works — Detailed Mechanics

**Backstage catalog** registers a service via a `catalog-info.yaml` committed in the repo:

```yaml
apiVersion: backstage.io/v1alpha1
kind: Component
metadata:
  name: payments-service
  description: Handles card authorization and capture
  annotations:
    backstage.io/techdocs-ref: dir:.
    github.com/project-slug: acme/payments-service
    argocd/app-name: payments-service
spec:
  type: service
  lifecycle: production
  owner: team-payments
  system: checkout
  providesApis:
    - payments-api
  dependsOn:
    - resource:payments-db
```

**Scaffolder template** turns the golden path into a one-click action. The `parameters` render a form in the portal; the `steps` fetch a skeleton, push a repo, and register it in the catalog:

```yaml
apiVersion: scaffolder.backstage.io/v1beta3
kind: Template
metadata:
  name: java-microservice
  title: Java Microservice (Golden Path)
spec:
  parameters:
    - title: Service details
      required: [name, owner]
      properties:
        name: { type: string, pattern: '^[a-z0-9-]+$' }
        owner: { type: string, ui:field: OwnerPicker }
  steps:
    - id: fetch
      name: Fetch skeleton
      action: fetch:template
      input:
        url: ./skeleton          # Dockerfile, Helm chart, CI, catalog-info.yaml
        values: { name: '${{ parameters.name }}', owner: '${{ parameters.owner }}' }
    - id: publish
      name: Publish to GitHub
      action: publish:github
      input:
        repoUrl: github.com?owner=acme&repo=${{ parameters.name }}
    - id: register
      name: Register in catalog
      action: catalog:register
      input:
        repoContentsUrl: ${{ steps.publish.output.repoContentsUrl }}
        catalogInfoPath: /catalog-info.yaml
```

**Crossplane self-service database** — the platform defines an `XRD` plus a `Composition`; the developer creates only a tiny namespaced XR:

```yaml
# Platform-authored API: the XRD that defines the developer-facing kind
apiVersion: apiextensions.crossplane.io/v2
kind: CompositeResourceDefinition
metadata:
  name: postgresqlinstances.platform.acme.io
spec:
  scope: Namespaced          # XR lives in the team's namespace; RBAC governs it
  group: platform.acme.io
  names:
    kind: PostgreSQLInstance
    plural: postgresqlinstances
  versions:
    - name: v1alpha1
      served: true
      referenceable: true
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              properties:
                parameters:
                  type: object
                  required: [storageGB, size]
                  properties:
                    storageGB: { type: integer }
                    size: { type: string, enum: [small, medium] }
```

```yaml
# Developer-facing XR (everything else is hidden by the Composition)
apiVersion: platform.acme.io/v1alpha1
kind: PostgreSQLInstance
metadata:
  name: payments-db
  namespace: team-payments
spec:
  parameters:
    storageGB: 100
    size: medium          # platform maps medium -> db.r6g.large
  crossplane:             # all Crossplane machinery sits under spec.crossplane
    compositionSelector:
      matchLabels: { provider: aws, tier: prod }
```

With a Composition that renders all three, Crossplane's controller continuously reconciles this XR into an RDS instance, subnet group, and a Kubernetes `Secret` with the connection string in the same namespace — and *re-reconciles* if anyone drifts the resource manually, unlike a one-shot `terraform apply`. Keeping the platform's own fields under `spec.crossplane` is deliberate: everything above it is the API you designed for developers, everything inside it is machinery they can ignore.

The mechanic that makes this "self-healing" instead of one-shot is a continuous control loop, not a single pass:

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> Claimed: developer creates<br/>PostgreSQLInstance XR
    Claimed --> Reconciling: controller wakes
    Reconciling --> Converged: RDS + subnet group<br/>+ Secret created
    Converged --> Drifted: resource edited<br/>outside Crossplane
    Drifted --> Reconciling: auto re-reconcile<br/>(self-healing)
    Converged --> Converged: periodic re-check,<br/>no drift found

    class Claimed req
    class Reconciling mathOp
    class Converged train
    class Drifted lossN
```

Terraform has no `Drifted --> Reconciling` edge of its own: drift sits uncorrected until the next pipeline run manually re-applies it, whereas Crossplane's controller loop keeps closing that loop on its own.

<!-- clip console-edit-is-put-back -->

**The Composition is a function pipeline.** Crossplane v2 removed native patch-and-transform composition (`spec.mode: Resources`, deprecated since v1.17). Every Composition now runs `mode: Pipeline`: an ordered list of steps, each calling a composition function that receives the XR and the current composed resources and returns the desired ones. Functions are packages installed like providers:

```yaml
apiVersion: pkg.crossplane.io/v1
kind: Function
metadata: {name: function-patch-and-transform}
spec:
  package: xpkg.crossplane.io/crossplane-contrib/function-patch-and-transform:v0.11.3
---
apiVersion: apiextensions.crossplane.io/v1
kind: Composition
metadata:
  name: postgresql-aws
  labels: {provider: aws, tier: prod}         # matched by the XR's compositionSelector
spec:
  compositeTypeRef: {apiVersion: platform.acme.io/v1alpha1, kind: PostgreSQLInstance}
  mode: Pipeline
  pipeline:
    - step: render-rds
      functionRef: {name: function-patch-and-transform}
      input:
        apiVersion: pt.fn.crossplane.io/v1beta1
        kind: Resources
        resources:
          - name: rds
            base:
              apiVersion: rds.aws.m.upbound.io/v1beta1      # namespaced managed resource
              kind: Instance
              spec: {forProvider: {region: us-east-1, engine: postgres}}
            patches:
              - type: FromCompositeFieldPath
                fromFieldPath: spec.parameters.storageGB
                toFieldPath: spec.forProvider.allocatedStorage
              - type: FromCompositeFieldPath
                fromFieldPath: spec.parameters.size
                toFieldPath: spec.forProvider.instanceClass
                transforms:
                  - type: map
                    map: {small: db.t4g.medium, medium: db.r6g.large}
```

This Composition shows the RDS instance only. The subnet group is one more entry in `resources`. For the connection `Secret`, set `writeConnectionSecretToRef` on the RDS instance and in the function's `input`, and list the keys under `connectionDetails` of the `rds` entry. This function then composes the `Secret` itself. With most other functions, a step must compose it.

Two v2 changes catch platform teams. Composite resources no longer have native connection details, so a function in the pipeline must compose the connection `Secret` that a developer expects (managed resources still support `writeConnectionSecretToRef`). And functions do not run on delete; Crossplane deletes the composed resources itself. Before an upgrade, `crossplane beta upgrade check` from the v1.20 CLI lists every removed feature still in use.

**Catalog entity references.** Every relation in `catalog-info.yaml` (`owner`, `system`, `dependsOn`, `providesApis`) is an entity reference of the form `[<kind>:][<namespace>/]<name>`, so `resource:payments-db` means `resource:default/payments-db`. The core kinds are `Component`, `API`, `Resource`, `System`, `Domain`, `Group`, `User`, `Location` and `Template`. A reference to an entity that does not exist does not fail ingestion; the relation simply points at nothing, which is how `owner: team-paymnets` survives until an incident. Scorecards should check that every `owner` resolves to a real `Group`.

**TechDocs build placement.** `techdocs.builder: local` makes the Backstage backend generate a site the first time someone opens it (the "basic" setup). `techdocs.builder: external` makes the backend only fetch pre-built sites, which CI produces with `techdocs-cli generate` and uploads with `techdocs-cli publish --publisher-type awsS3 --storage-name <bucket> --entity default/Component/payments-service` (the "recommended" setup). The external model keeps MkDocs and its plugins out of the portal's runtime and fails a broken docs build in the service's own pipeline.

**Worked arithmetic: does the platform team pay for itself?** Every input below is an assumption to replace with your own survey and HR numbers; the formula is the point.

```
Recurring toil removed
  engineers on product teams           N = 120
  toil per engineer (pipelines, Helm,  h = 3 h/week     (from a developer survey)
    Terraform, IAM tickets)
  share the platform removes           f = 0.5
  working weeks per year               w = 46
  hours saved = N * h * f * w = 120 * 3 * 0.5 * 46 = 8,280 h/year
  at 1,760 h per FTE-year              = 4.7 FTE

One-off setup removed
  new services per year                s = 40
  manual setup                         7.5 engineer-days each (midpoint of 6 to 9)
  golden path                          25 min = about 0.05 days each
  saved = 40 * (7.5 - 0.05) = 298 engineer-days
  at 220 days per FTE-year             = 1.4 FTE

Total recovered  = 4.7 + 1.4          = 6.1 FTE
Platform team    = 4 FTE (plus hosting and licences)
Net              = about +2 FTE, before incident and security effects

Sensitivity: halve the toil estimate (h = 1.5) and the recurring line drops to 2.35 FTE,
so the total is 3.75 FTE and the platform team no longer pays for itself on toil alone.
```

The lesson is the sensitivity line. The case usually depends on the toil estimate, so measure it before and after, and count the effects that are harder to price (time to find an owner during incidents, findings that never ship because the path blocks them) separately rather than inflating `h`.

**Worked arithmetic: why ticket-ops slows down suddenly.** Model an ops team that fulfils requests (a new database, a DNS record, an IAM role) as a single queue with random arrivals and service times (M/M/1). The time a request spends in the system is `W = 1 / (mu - lambda)`.

```
service rate mu = 32 requests/week
lambda = 24/week   utilization 75%    W = 1 / (32 - 24) = 0.125 weeks  = 0.6 working days
lambda = 30/week   utilization 94%    W = 1 / (32 - 30) = 0.5 weeks    = 2.5 working days
lambda = 31/week   utilization 97%    W = 1 / (32 - 31) = 1 week       = 5 working days

Little's law, requests waiting or in progress at lambda = 30:  L = lambda * W = 30 * 0.5 = 15
```

A 3% rise in demand (30 to 31 per week) doubles the wait, which is why a ticket queue feels fine until it suddenly does not. Hiring one more person moves `mu` and buys time; a self-service API removes the queue for the common requests, because each developer is served the moment they ask.

<!-- clip one-more-ticket-a-week-doubles-the-wait -->

A typical golden path end-to-end: developer fills the scaffolder form → repo created with CI/CD + Helm + observability wired → Argo CD syncs it to the cluster ([`gitops_argocd_flux`](../gitops_argocd_flux/gitops_argocd_flux.md)) → service appears in the catalog with docs, ownership, and dashboards. Elapsed time: minutes, versus days of manual setup.

---

## 7. Real-World Examples

- **Spotify** built Backstage to tame ~2,000 microservices and hundreds of teams. New-engineer onboarding to internal tooling fell from weeks to hours, and the catalog became the single source of truth for ownership during incidents. They open-sourced it in 2020; it is now a CNCF incubating project.

- **Netflix** runs a mature internal platform (Spinnaker for delivery, a paved-road JVM stack) so product teams deploy thousands of times per day without touching the underlying AWS plumbing — the canonical "platform-as-product" at scale.

- **Adobe** adopted Backstage to unify dozens of teams; their public talks report cutting service-creation time and standardizing observability/security defaults across the org by moving them into golden-path templates.

- **Mercedes-Benz** built an internal platform on Backstage and GitOps to give ~thousands of engineers self-service environments, citing reduced cognitive load and faster onboarding as the primary wins — a direct application of Team Topologies thinking.

---

## 8. Tradeoffs

| Dimension | Buy (Humanitec, Port, Cortex) | Build on Backstage (OSS) | DIY scripts/wiki |
|---|---|---|---|
| Time to value | weeks | 2–6 months | days, but low ceiling |
| Customization | moderate | very high (plugins) | unbounded but unmaintained |
| Maintenance cost | vendor-managed | dedicated platform team needed | accrues as tech debt |
| Lock-in | high | low (CNCF, open) | none |
| Best for | small platform team, fast start | mid-large orgs, custom needs | early-stage / TVP |

| Provisioning model | Terraform (pipeline) | Crossplane (control plane) |
|---|---|---|
| Reconciliation | one-shot `apply` per run | continuous, self-healing |
| Drift correction | only on next run | automatic |
| Interface | HCL + CI | Kubernetes CRDs / namespaced XRs |
| Learning curve | familiar to most | requires K8s fluency |
| Best for | broad existing adoption | K8s-native self-service |

| Crossplane XRD `scope` | `Namespaced` (v2 default) | `Cluster` | `LegacyCluster` (v1 default) |
|---|---|---|---|
| Where the XR lives | Team namespace | Cluster | Cluster |
| Composes resources in | Its own namespace only | Any namespace, or cluster scope | Any namespace, or cluster scope |
| Claims | No | No | Yes |
| Access control | Ordinary namespaced RBAC | Cluster RBAC, platform team only | Namespaced claim RBAC in front of a cluster XR |
| Use for | Developer self-service APIs | Platform-level resources (RBAC, cluster config) | Existing v1 APIs until consumers migrate |

---

## 9. When to Use / When NOT to Use

**Build an IDP when**: you have enough teams and services (roughly 5+ teams or dozens of services) that inconsistency and the DevOps-as-ticket-queue bottleneck are measurably slowing delivery, and you can fund a dedicated platform team. The signal is product engineers spending days on undifferentiated setup or duplicating each other's pipelines.

**Use Backstage when** you want a customizable, open, catalog-centric portal and have the engineering capacity to run and extend it. **Use a commercial IDP (Humanitec, Port, Cortex)** when you want faster time-to-value and have a small platform team. **Use Crossplane** when your org is Kubernetes-native and you want self-healing, CRD-based provisioning rather than pipeline-driven Terraform.

**Do NOT** build a heavyweight portal for a 2-team startup — a Terraform module library and a README *is* your thinnest viable platform; building Backstage there is gold-plating. **Do NOT** build a platform no one asked for: if you cannot name the developer pain it removes, you are building a project, not a product. **Do NOT** make the golden path a golden cage — if teams cannot escape it for legitimate edge cases, they will route around the whole platform and adoption collapses.

The build/buy/tool decision above is a gate followed by a choice, not a flat checklist:

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Start{"5+ teams or dozens<br/>of services in pain?"}
    Start -- "no" --> TVP(["Thinnest viable platform<br/>(wiki + TF module lib)"])
    Start -- "yes" --> Named{"Can you name the<br/>developer pain removed?"}
    Named -- "no" --> NoBuild(["Do NOT build:<br/>project, not product"])
    Named -- "yes" --> Tool{"Which tool fits?"}
    Tool -- "open, customizable,<br/>eng capacity to run it" --> Backstage(["Backstage"])
    Tool -- "fast time-to-value,<br/>small platform team" --> Commercial(["Commercial IDP<br/>(Humanitec / Port / Cortex)"])
    Tool -- "K8s-native,<br/>self-healing XRs" --> Crossplane(["Crossplane"])

    class Start,Named,Tool mathOp
    class TVP train
    class NoBuild lossN
    class Backstage,Commercial,Crossplane base
```

The gate is adoption pain, not preference: skip straight to the thinnest viable platform until the 5+ teams / dozens-of-services signal fires, and never pick a tool before you can name the pain it removes.

---

## 10. Common Pitfalls

1. **Building the platform in a vacuum**. No user research, no pilot team, no adoption metric — resulting in an elegant portal nobody uses. Treat it as a product with customers.

2. **Golden cage instead of golden path**. Over-rigid templates with no escape hatch push teams to fork or bypass the platform entirely.

3. **No ownership in the catalog**. A catalog where half the services have `owner: unknown` is useless during an incident.

4. **Vanity metrics**. Counting "templates created" instead of measuring DORA outcomes (deployment frequency, change lead time, failed deployment recovery time, change fail rate, deployment rework rate).

Broken scaffolder template — no input validation, so a developer can inject an invalid repo name and an unowned service, polluting the catalog and breaking downstream automation:

```yaml
# BROKEN: free-text name, no owner requirement, no validation.
# A developer types "My Service!" -> invalid K8s/repo name downstream,
# and owner is optional -> orphaned, unownable service in the catalog.
spec:
  parameters:
    - title: Service details
      properties:
        name:  { type: string }          # no pattern -> spaces, caps, symbols allowed
        owner: { type: string }          # not required -> can be empty
```

```yaml
# FIX: enforce a DNS-safe name pattern and make owner a required,
# picked-from-catalog field so every generated service is valid and owned.
spec:
  parameters:
    - title: Service details
      required: [name, owner]
      properties:
        name:
          type: string
          pattern: '^[a-z][-a-z0-9]{0,38}[a-z0-9]$'   # DNS-1123 safe, 2-40 chars
          ui:autofocus: true
        owner:
          type: string
          ui:field: OwnerPicker            # only real catalog groups selectable
          ui:options: { catalogFilter: [{ kind: Group }] }
```

5. **Treating the platform as done**. Platforms rot without continuous investment; abandon the roadmap and adoption decays as the toolchain ages.

6. **Rewriting every XRD on the Crossplane v2 upgrade.** A platform team upgrades to v2 and, to "modernize", re-creates its database XRD under `apiextensions.crossplane.io/v2`. The default scope is now `Namespaced`, which has no claims, so the `PostgreSQLInstanceClaim` manifests in 30 team repos stop working and Argo CD reports every one of them out of sync.

```yaml
# BROKEN: v2 XRD with the default Namespaced scope; claims are not supported here,
# so every existing claim in the team repos breaks at once (spec.versions left out)
apiVersion: apiextensions.crossplane.io/v2
kind: CompositeResourceDefinition
metadata: {name: xpostgresqlinstances.platform.acme.io}
spec:
  group: platform.acme.io
  names: {kind: XPostgreSQLInstance, plural: xpostgresqlinstances}
  claimNames: {kind: PostgreSQLInstanceClaim, plural: postgresqlinstanceclaims}
```

```yaml
# FIX: leave the existing XRD on v1, where scope defaults to LegacyCluster and claims
# keep working; publish the namespaced API as a NEW XRD and move teams over one at a time
# (spec.versions left out)
apiVersion: apiextensions.crossplane.io/v1
kind: CompositeResourceDefinition
metadata: {name: xpostgresqlinstances.platform.acme.io}
spec:
  scope: LegacyCluster        # the v1 default, written out so nobody "fixes" it
  group: platform.acme.io
  names: {kind: XPostgreSQLInstance, plural: xpostgresqlinstances}
  claimNames: {kind: PostgreSQLInstanceClaim, plural: postgresqlinstanceclaims}
```

Treat the platform API like any public API: the old version keeps working while consumers migrate, with a published deprecation date.

---

## 11. Technologies & Tools

| Tool | Category | Model | Strength | Note |
|---|---|---|---|---|
| Backstage | Developer portal | OSS, plugin-based | Catalog + scaffolder + TechDocs | CNCF incubating; needs a team to run |
| Port | Developer portal | Commercial SaaS | Fast setup, low-code | No-code catalog/blueprints |
| Humanitec | Platform orchestrator | Commercial | Dynamic env config, score | Pairs with Score spec |
| Crossplane | Control-plane IaC | OSS, K8s-native | Continuous reconcile, namespaced XRs | Alternative to Terraform |
| Argo CD | GitOps delivery | OSS | Declarative sync, drift detect | Golden-path deploy engine |
| Backstage + Kubernetes plugin | Observability surface | OSS | Per-service pod/deploy view | Ties catalog to runtime |
| Composition functions (function-patch-and-transform, function-go-templating) | Crossplane composition logic | OSS packages | Every v2 Composition is a pipeline of these | Installed as `pkg.crossplane.io/v1` `Function` objects |
| `techdocs-cli` | Docs build and publish | OSS | `generate` and `publish` in CI for the external builder | Publishes to S3, GCS, Azure Blob or Swift |
| Crossplane | Upgrade audit | OSS | Lists removed v1 features still in use | Run before moving a control plane to v2 |

GCP/Azure context: the portal layer is cloud-agnostic (Backstage runs anywhere); Crossplane has first-class providers for AWS, GCP, and Azure, so the same XR abstraction can target any cloud by swapping the Composition.

---

## 12. Interview Questions with Answers

**Q: What is an Internal Developer Platform and what problem does it solve?**
**Short:** An IDP is a self-service tooling layer with golden paths that lets product engineers ship software without mastering the underlying infrastructure themselves.

An IDP is a self-service layer of tooling and golden paths that lets product engineers ship software without mastering the underlying infrastructure (Kubernetes, Terraform, IAM, networking). It solves the twin problems of inconsistency (every team reinventing deployment differently and insecurely) and the DevOps-as-ticket-queue bottleneck. The goal is to reduce cognitive load on stream-aligned teams so their attention goes to product value, not plumbing.

**Q: Explain "platform-as-product" and why it matters.**
**Short:** Platform-as-product means treating the platform as a product with real customers, a roadmap, and adoption metrics, since developers route around a worse golden path.

It means treating the platform as a product with real customers (your developers), a roadmap, adoption metrics, and a feedback loop — not as a one-off internal project. It matters because if the golden path is slower or more painful than rolling their own, developers route around it and the platform fails regardless of its technical elegance. Success is measured by adoption and DORA outcomes, not by how clever the internals are.

**Q: What is the difference between a golden path and a golden cage?**
**Short:** A golden path is the frictionless, supported route to production with primitives still accessible; a golden cage is the same path with no escape hatch.

A golden path is the opinionated, fully-supported, easiest route to production that you make so frictionless developers want to use it, while still leaving the underlying primitives accessible for edge cases. A golden cage is an over-rigid path with no escape hatch, forcing teams with legitimate non-standard needs to either suffer or bypass the platform entirely. Always provide an off-ramp; make the right thing easy, not mandatory.

**Q: Describe Backstage's core components.**
**Short:** Backstage's core pieces are the Software Catalog for ownership, the Scaffolder for golden-path templates, TechDocs for docs-as-code, and Plugins for per-service views.

The Software Catalog is a graph of components, APIs, systems, and resources described by `catalog-info.yaml` files for ownership and discoverability; the Scaffolder generates new services from parameterized templates (the golden path made executable); TechDocs renders docs-as-code from each repo; and Plugins surface CI/CD, Kubernetes, cost, and security views per service. Together they form a single pane of glass for the developer. Spotify built it to cut onboarding from weeks to hours.

**Q: How does Crossplane differ from Terraform for provisioning?**
**Short:** Crossplane runs as a Kubernetes control plane that continuously reconciles cloud resources and self-heals drift, while Terraform only corrects drift on the next apply.

Crossplane runs as a control plane inside Kubernetes and continuously reconciles cloud resources from declarative CRDs, self-healing drift automatically, whereas Terraform is a one-shot `apply` per pipeline run that only corrects drift on the next execution. Crossplane exposes a Kubernetes-native API so developers create a small namespaced composite resource in their own namespace — governed by ordinary Kubernetes RBAC — while the platform's Composition hides the complexity. Choose Crossplane when you are K8s-native and want continuous reconciliation; choose Terraform for broad existing adoption and a familiar workflow.

**Q: What are the five DORA metrics and what do they measure?**
**Short:** Deployment frequency, change lead time and failed deployment recovery time measure throughput; change fail rate and deployment rework rate measure instability.

Deployment frequency (how often you ship), change lead time (commit to production) and failed deployment recovery time (how long it takes to recover from a deploy that needs immediate intervention) measure throughput. Change fail rate (share of deploys that need immediate intervention, such as a rollback or hotfix) and deployment rework rate (share of deploys that are unplanned and happen because of a production incident) measure instability. The point of tracking all five is that the strongest teams move fast and stay stable at the same time rather than trading one for the other. DORA has also stopped ranking teams into Elite/High/Medium/Low tiers in favour of describing team archetypes that combine delivery performance with human factors like burnout and friction. Quote the metrics as outcomes and compare a team against its own trend, not against a published threshold.

**Q: Crossplane v2 dropped claims. How do existing claims keep working after an upgrade?**
**Short:** A v1 XRD keeps working in v2 because its `scope` defaults to `LegacyCluster`, which supports claims; only the new `Namespaced` and `Cluster` scopes have none.
Crossplane v2 is backward compatible with v1-style composite resources. An XRD written against `apiextensions.crossplane.io/v1` gets `scope: LegacyCluster`, a cluster-scoped XR that still supports `claimNames` and does not use `spec.crossplane`. An XRD written against the v2 API defaults to `Namespaced`, and neither `Namespaced` nor `Cluster` XRs support claims, so re-creating an XRD under v2 breaks every claim that uses it. Leave existing XRDs on v1 during the upgrade, publish namespaced APIs as new XRDs, and migrate teams one at a time with a deprecation date.

**Q: Explain Team Topologies and how it relates to platform engineering.**
**Short:** Team Topologies casts the platform team as offering the IDP as-a-service to stream-aligned teams specifically to reduce their cognitive load, not to gatekeep.

Team Topologies defines four team types — stream-aligned (own a product slice end-to-end), platform (provide the IDP as a service), enabling (coach teams on new skills), and complicated-subsystem (own a deep specialty) — plus three interaction modes (collaboration, X-as-a-service, facilitating). The platform team's job is to offer the IDP "as a service" to reduce stream-aligned teams' cognitive load. This framing keeps the platform focused on reducing load rather than becoming a gatekeeper.

**Q: How do you make the business case for a platform team in numbers?**
**Short:** Multiply engineers by measured weekly toil, the share the platform removes and working weeks, add one-off setup saved, convert to FTE and compare with the team's cost.
For 120 engineers with 3 hours of weekly toil, half of it removed, over 46 weeks, the platform recovers 8,280 hours, about 4.7 FTE; 40 new services a year at 7.5 days of manual setup each add about 1.4 FTE, against a 4-person team. The answer turns on the toil estimate: at 1.5 hours a week the recurring savings halve and the case no longer closes on toil alone. So measure toil with a survey or time tracking before you build, measure it again after, and report incident and security effects as separate lines instead of folding them into the hours figure.

**Q: How do you measure whether your platform is succeeding?**
**Short:** Platform success is measured mainly by golden-path adoption and improved DORA outcomes for on-platform teams, not vanity counts like templates created.

Primarily adoption (what fraction of teams/services use the golden path) and DORA outcomes (rising deployment frequency and shrinking change lead time, failed deployment recovery time, change fail rate, and deployment rework rate) for teams on the platform versus off it, plus developer satisfaction surveys. Vanity metrics like "templates created" are misleading because they do not prove the platform reduced anyone's pain. If adoption is low, treat it as a product failure and go talk to your users.

**Q: A team complains the golden path does not fit their use case. How do you respond?**
**Short:** Treat the complaint as product feedback: extend the golden path if the need is common, or provide a documented escape hatch if it's a genuine edge case.

First treat it as product feedback: understand the gap and decide whether to extend the golden path (if the need is common) or provide a documented, supported escape hatch to the underlying primitives (if it is genuinely an edge case). Forcing them into an ill-fitting path creates a golden cage and erodes trust; blocking them outright pushes them to bypass the platform. The right answer is almost always to keep the primitives accessible while improving the path for the next team with the same need.

**Q: What is a "thinnest viable platform" and when is building Backstage premature?**
**Short:** The thinnest viable platform is the smallest abstraction that measurably helps, like golden-path docs and a shared module library, not a full portal from day one.

The thinnest viable platform is the smallest abstraction that measurably helps — sometimes a wiki page of golden-path docs plus a shared Terraform module library, not a full portal. Building Backstage is premature for a 2–3 team startup where the cognitive-load problem does not yet exist and you lack a team to run the portal; that is gold-plating. Start thin, measure demand, and invest in heavier abstractions only where adoption and pain justify them.

**Q: What is a platform scorecard, and how does it reinforce a golden path?**
**Short:** A platform scorecard automatically scores each catalog service against production-readiness criteria, giving teams a visible grade tied to what the golden path guarantees.

A scorecard is an automated checklist that scores each catalog service against production-readiness criteria like on-call coverage and test coverage. Backstage's Tech Insights (or Spotify's Soundcheck) computes checks — has a catalog-info.yaml, has TechDocs, dependencies aren't stale — and rolls them into a visible grade per service, so a team sees its gaps at a glance and leadership tracks org-wide compliance trends. A scorecard nobody reviews becomes exactly the vanity metric warned against elsewhere in this module. Tie scorecard criteria directly to what the golden path already guarantees, so a green score is a real proxy for "followed the paved road," not a separate checkbox exercise.

**Q: How does Backstage's TechDocs integrate documentation into the catalog?**
**Short:** TechDocs renders Markdown docs stored alongside a service's code into a static site on its catalog page, so docs are reviewed and versioned with the code.

TechDocs renders Markdown documentation stored next to a service's code into a static site shown directly on that service's catalog page. It works by reading a mkdocs.yml plus a docs/ folder in the repo, and the techdocs-ref annotation in catalog-info.yaml tells Backstage where to find that source, after which a generator builds the static site and publishes it to storage that Backstage serves inline. Because the docs live in the same repo and the same pull request as the code change, they get reviewed and versioned alongside it, unlike an out-of-band wiki page that silently rots. Bake a working TechDocs setup into the golden-path scaffolder template so every generated service starts with real, current documentation instead of an empty README.

**Q: Besides DORA metrics, what adoption metrics would you track on a platform team's own dashboard?**
**Short:** Beyond DORA, track golden-path adoption rate, time-to-first-deploy for new engineers, catalog ownership completeness, and developer satisfaction survey scores.

Track golden-path adoption rate, the percent of new services created via the scaffolder instead of hand-rolled, as the core product-health signal. Also worth tracking: time-to-first-deploy for a new engineer, the original metric Spotify used to justify Backstage since onboarding fell from weeks to hours, catalog completeness measured as the percent of components with a real non-unknown owner, and a periodic developer satisfaction survey score. A rising adoption rate alongside flat DORA numbers is a warning sign, because it means the path is easy to start on but isn't actually accelerating delivery, so both should be tracked together. Publish these metrics on the same cadence as the platform's roadmap changelog so adoption stays visible to the people funding the platform team.

**Q: Why does a ticket queue in front of an ops team get slow suddenly, not gradually, as demand grows?**
**Short:** Wait time in a queue grows as 1 / (service rate minus arrival rate), so near full utilization a small rise in requests multiplies the delay.
In an M/M/1 model the time in system is `W = 1 / (mu - lambda)`. A team that completes 32 requests a week has a 0.6-day wait at 24 requests, 2.5 days at 30 and 5 days at 31, so a 3% rise in demand doubles the wait, and Little's law puts 15 requests in flight at 30 a week. Adding headcount raises `mu` and buys some time, but demand grows with the number of services. Move the common requests to a self-service API or golden path so they skip the queue, and keep human review for the rare cases that need judgment.

**Q: What's the difference between a guardrail and ticket-ops, and why do platform teams prefer guardrails?**
**Short:** A guardrail bakes policy like image signing directly into the golden path with zero developer effort, while ticket-ops needs a human to file and approve a request.

A guardrail encodes policy into the golden path automatically, while ticket-ops requires a human to file a request and wait for manual approval. A guardrail bakes image signing and least-privilege IAM straight into the scaffolder template, so every generated service is compliant with zero developer effort, whereas ticket-ops requires filing a security-review ticket and waiting days for a human to grant an IAM role, and that reviewing team's headcount becomes the bottleneck as the number of services grows. Guardrails still need a documented escape hatch for genuine edge cases, or they harden into the golden cage this module warns against. Default to guardrails for anything expressible as policy-as-code, and reserve human review for judgment calls that can't be reduced to a checkable rule.

**Q: Even after the "5+ teams" signal fires, why might building on Backstage still be the wrong call?**
**Short:** Clearing the team-size signal isn't sufficient because Backstage still needs a dedicated platform team to run it, and underestimating that staffing sinks the rollout.

Clearing the team-size signal is necessary but not sufficient, because Backstage also needs a dedicated platform team to run and extend it. Per the buy-vs-build tradeoffs, Backstage typically takes two to six months to reach time-to-value and demands ongoing engineering investment, versus weeks for a commercial IDP run by a smaller team, at the cost of higher lock-in and less customization. Many organizations clear the team-size threshold but underestimate the maintenance headcount, ending up with a half-built portal that decays faster than the wiki-and-scripts setup it replaced. Size the platform investment to the platform team's actual staffing, and default to a commercial IDP or the thinnest viable platform when you cannot properly staff a Backstage rollout.

**Q: What changed in how a Crossplane Composition is written in v2?**
**Short:** Native patch-and-transform (`mode: Resources`) is gone; every Composition is a `mode: Pipeline` list of function steps, and a function composes the connection Secret of an XR.
Each pipeline step calls a composition function, installed as a `pkg.crossplane.io/v1` `Function` package, that receives the XR and the observed composed resources and returns the desired state. `function-patch-and-transform` keeps the old base-plus-patches style as one step, and other functions (Go templating, KCL, Python) can follow it. v2 also removed composite-resource connection details, so a connection `Secret` for developers has to be produced by a step, while managed resources keep `writeConnectionSecretToRef`. Functions do not run on delete. Run `crossplane beta upgrade check` from the v1.20 CLI before upgrading, since it lists every removed feature still in use.

**Q: Should TechDocs be built on the Backstage server or in CI?**
**Short:** In CI for production: set `techdocs.builder: external`, generate and publish with `techdocs-cli` to object storage, and let Backstage only fetch the pre-built site.
With `builder: local`, the Backstage backend generates a site the first time a page is opened and publishes it to storage, which is the basic setup and puts MkDocs and its plugins inside the portal's runtime. With `builder: external`, the backend only reads sites that a pipeline built with `techdocs-cli generate` and uploaded with `techdocs-cli publish` to S3, GCS, Azure Blob or Swift, which is the recommended setup. A broken docs build then fails in the service's own pipeline, next to the change that broke it. Put the generate and publish steps into the golden-path CI template so every new service gets them by default.

**Q: How does a platform team's relationship with stream-aligned teams differ from an enabling team's?**
**Short:** A platform team offers durable, asynchronous self-service via the portal, while an enabling team coaches a stream-aligned team temporarily until a skill transfers.

A platform team offers the IDP as an ongoing, self-service relationship, while an enabling team's engagement is temporary coaching that ends once a skill transfers. The platform team's interaction mode is meant to be mostly asynchronous X-as-a-Service, where a developer uses the portal without talking to a human, whereas an enabling team pairs directly with a stream-aligned team for a bounded period, say a few weeks, to help it adopt a new capability like OpenTelemetry instrumentation, then disengages. Asking the platform team to do hands-on coaching for every adopter defeats the self-service model and doesn't scale past a handful of teams, which is the usual sign these two roles have been conflated. Staff the platform team for durable self-service and time-box every enabling engagement with an explicit exit criterion from day one.

---

## 13. Best Practices

1. **Talk to your developers first** — run interviews and a pilot team before building anything; the platform's requirements come from its users.
2. **Start with the thinnest viable platform** and grow only where demand is proven; resist building a giant portal up front.
3. **Make the golden path the easiest path** so adoption is pull, not push, and always keep an escape hatch to the primitives.
4. **Require ownership in the catalog** — enforce a non-empty `owner` on every component so incident response and discoverability work.
5. **Validate scaffolder inputs** (DNS-safe names, required owner from the catalog) to keep generated services valid and downstream automation unbroken.
6. **Bake security and compliance into the path** (signed images, scanned deps, least-privilege IAM) so the right thing requires no extra effort.
7. **Measure DORA outcomes**, not vanity counts, and compare on-platform versus off-platform teams.
8. **Run the platform as a product** with a roadmap, versioned APIs, deprecation policy, and a public changelog.
9. **Pair golden paths with GitOps and continuous reconciliation** so deployment and provisioning are declarative and self-healing.
10. **Keep investing** — a platform without ongoing investment rots and loses adoption as its toolchain ages.
11. **Version the platform API.** Keep existing Crossplane XRDs on v1 (`LegacyCluster`) until every claim has moved, and add namespaced XRDs as new APIs rather than rewriting the old ones.
12. **Measure toil before you build**, and recompute the platform's FTE case with the measured figure rather than an estimate.
13. **Build TechDocs in CI** with the external builder, so docs failures surface in the service pipeline.

---

## 14. Case Study

**Scenario**: A 12-team SaaS company has every team writing its own CI pipeline, Helm chart, and Terraform. New-service setup takes 6–9 days, observability is inconsistent, and 4 of 30 services have no clear owner — during a recent incident, responders spent 40 minutes just finding who owned a failing service. The platform team's mandate: cut service creation to under an hour and guarantee every service is owned, observable, and deployed via GitOps.

The team builds a Backstage portal with one golden-path scaffolder template ("standard microservice") that generates a repo pre-wired with CI/CD, a Helm chart, OpenTelemetry, and a `catalog-info.yaml`, then registers it and lets Argo CD ([`gitops_argocd_flux`](../gitops_argocd_flux/gitops_argocd_flux.md)) sync it. Provisioning of databases is exposed as a namespaced Crossplane composite resource.

The first rollout shipped a template that let developers skip the owner field, and within two weeks the catalog had 7 new but unowned services — recreating the exact problem they set out to solve.

```yaml
# BROKEN: owner optional in the golden-path template ->
# orphaned services in the catalog, defeating the incident-ownership goal.
spec:
  parameters:
    - title: New service
      required: [name]                 # owner NOT required
      properties:
        name:  { type: string, pattern: '^[a-z][a-z0-9-]{1,38}[a-z0-9]$' }
        owner: { type: string }        # free-text, optional -> often left blank
```

```yaml
# FIX: owner is required and must be a real catalog Group, and the generated
# catalog-info.yaml fails CI if owner resolves to "unknown".
spec:
  parameters:
    - title: New service
      required: [name, owner]
      properties:
        name:  { type: string, pattern: '^[a-z][a-z0-9-]{1,38}[a-z0-9]$' }
        owner:
          type: string
          ui:field: OwnerPicker
          ui:options: { catalogFilter: [{ kind: Group }] }   # must pick a real team
  steps:
    - id: validate-owner
      name: Enforce ownership
      action: roadiehq:utils:jsonata
      input:
        expression: '$exists(parameters.owner) ? true : $error("owner required")'
```

**Outcome**: After making `owner` a required, catalog-validated field and gating the generated `catalog-info.yaml` in CI, every new service was owned by construction. Within one quarter, service creation dropped from 6–9 days to about 25 minutes, 11 of 12 teams adopted the golden path (the twelfth had a legitimate edge case served by the documented escape hatch to raw Terraform), deployment frequency for on-platform teams rose from weekly to daily, and incident responder time-to-find-owner fell to under 1 minute via the catalog. The platform team now publishes a monthly changelog and tracks adoption and DORA metrics as its primary success indicators.
