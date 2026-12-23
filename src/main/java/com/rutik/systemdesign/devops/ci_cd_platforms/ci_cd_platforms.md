# CI/CD Platforms

> Phase 3 — CI/CD & GitOps · Difficulty: Intermediate

> **Version anchor (2026-12-06).** GitHub Actions majors used on this page: **`actions/checkout@v7`** (v7.0.1, 2026-07-20) and **`docker/build-push-action@v7`** (v7.4.0, 2026-09-15). Actions Runner Controller: **`gha-runner-scale-set` 0.15.1** (2026-10-23). GitHub-hosted runners give each job a fresh VM except the single-CPU runners, which are containers on a shared VM; GitHub Actions `concurrency` supports `queue: max` (up to 100 pending runs). GitLab CI's `resource_group` and `interruptible` keywords are from the current `.gitlab-ci.yml` reference. The examples pin each action to its full commit SHA with the version in a trailing comment, because a tag can be moved (see Pitfall 3).

Knowing CI/CD *principles* (see [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md)) is necessary but not sufficient — you must also know the *platforms* that implement them and how to choose between them. GitHub Actions, GitLab CI, Jenkins, and Kubernetes-native engines (Tekton, Argo Workflows) make very different tradeoffs around hosting, configuration model, ecosystem, and where they run. This module compares them and covers the cross-cutting concerns (runners, secrets, reusability) that apply to all.

---

## 1. Concept Overview

A CI/CD platform provides: a way to **define pipelines** (YAML/Groovy/DSL), **runners/agents** that execute jobs, **triggers** (push, PR, schedule, manual, webhook), **secret management**, an **artifact/cache store**, and an **extension ecosystem** (actions/plugins/tasks).

The major families:
- **SCM-integrated SaaS** — GitHub Actions, GitLab CI. Pipeline lives next to code; tight VCS integration; managed runners (plus self-hosted option).
- **Standalone server** — Jenkins. Self-hosted, infinitely extensible via plugins, language-agnostic; you operate it.
- **Kubernetes-native** — Tekton, Argo Workflows. Pipelines are Kubernetes CRDs; each step is a Pod; ideal when your platform *is* Kubernetes.
- **Other SaaS** — CircleCI, Buildkite, Harness, etc.

The choice hinges on: where your code lives, whether you want to operate the system, how much extensibility/customization you need, and whether you want pipelines running as first-class Kubernetes workloads.

---

## 2. Intuition

> **One-line analogy**: CI/CD platforms are like kitchens. GitHub Actions/GitLab CI are a fully-equipped rental kitchen attached to your apartment (code) — convenient, stocked, you just cook. Jenkins is a warehouse where you build and wire every appliance yourself — ultimate flexibility, but you maintain the plumbing. Tekton/Argo is a kitchen *inside your existing restaurant* (Kubernetes) — same staff, tools, and supply chain as everything else you run.

**Mental model**: Every platform reduces to "events trigger jobs that run on runners and produce artifacts," but they differ in *who operates the runners and control plane*, *how pipelines are expressed*, and *how much you assemble yourself*. SaaS platforms trade flexibility/control for zero-ops convenience; Jenkins trades convenience for unlimited extensibility; Kubernetes-native trades simplicity for unifying CI/CD with your existing cluster ops.

**Why it matters**: The platform shapes your entire delivery workflow — config model, secret handling, runner scaling, and cost. Picking the wrong one (e.g., heavyweight Jenkins for a small GitHub-hosted team, or self-managed runners you can't keep patched) creates ongoing toil. The platform is also a security boundary: it holds deploy credentials and runs arbitrary code.

**Key insight**: For most teams the dominant factor is **where your code already lives and whether you want to run infrastructure**. GitHub repo + don't-want-ops → GitHub Actions. GitLab → GitLab CI. Heavy customization/legacy/on-prem → Jenkins. Platform *is* Kubernetes and you want pipelines as cluster workloads → Tekton/Argo. Don't over-think it past those axes.

---

## 3. Core Principles

1. **Pipeline as code, in the repo.** Versioned, reviewed config — true of all modern platforms.
2. **Match the platform to your SCM and ops appetite.** SaaS for low-ops; Jenkins for control; K8s-native for cluster-centric.
3. **Ephemeral runners by default.** Clean isolation per job (see [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md)).
4. **Reuse, don't repeat.** Reusable workflows / shared libraries / templates avoid copy-paste pipelines.
5. **Secrets via the platform store + OIDC.** No long-lived cloud keys; least-privilege deploy creds.
6. **The platform is a high-value attack target.** It holds deploy credentials and runs your code — secure it.

---

## 4. Types / Architectures / Strategies

### Platform comparison

| Platform | Hosting | Config | Runners | Best for |
|----------|---------|--------|---------|----------|
| GitHub Actions | SaaS (+ self-hosted runners) | YAML in `.github/workflows` | GitHub-hosted or self | GitHub repos, marketplace ecosystem |
| GitLab CI | SaaS or self-hosted | `.gitlab-ci.yml` | Shared or self-managed | GitLab repos, all-in-one DevOps |
| Jenkins | Self-hosted | Groovy `Jenkinsfile` | Static/dynamic agents | Max extensibility, legacy/on-prem, any language |
| Tekton | In Kubernetes | CRDs (Task/Pipeline) | Pods | K8s-native, reusable Tasks |
| Argo Workflows | In Kubernetes | CRD (Workflow DAG) | Pods | Complex DAGs, ML/data pipelines on K8s |
| CircleCI | SaaS | `config.yml` | Cloud/self | Fast SaaS, orbs ecosystem |

### Reusability mechanisms

| Platform | Reuse unit |
|----------|-----------|
| GitHub Actions | Reusable workflows, composite actions, marketplace actions |
| GitLab CI | `include:`, `extends:`, templates |
| Jenkins | Shared libraries, plugins |
| Tekton | Reusable `Task`s (Artifact Hub) |

---

## 5. Architecture Diagrams

**SaaS-integrated pipeline (GitHub Actions / GitLab CI):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PR(["push / PR"])
    Hook("SCM webhook")
    Control("platform<br/>control plane")
    Runner(["ephemeral runner<br/>(cloud or self-hosted)"])
    Registry[("artifact<br/>registry")]

    PR --> Hook
    Hook --> Control
    Control -->|"dispatch job"| Runner
    Runner -->|"runs steps,<br/>cached deps, OIDC"| Registry
    Registry -.->|"status"| PR

    class PR io
    class Hook req
    class Control mathOp
    class Runner train
    class Registry base
```

The push/PR triggers a webhook, the control plane dispatches an ephemeral runner, and status flows back to the PR (dotted) while artifacts land in the registry.

**Kubernetes-native pipeline (Tekton / Argo Workflows):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Trigger(["trigger<br/>(webhook / EventListener)"])
    Run[("PipelineRun CR")]
    Ctrl("Tekton controller")
    Pod(["Pod<br/>(runs one Task)"])
    Art[("artifact")]

    Trigger -->|"create"| Run
    Run --> Ctrl
    Ctrl -->|"schedule Task as Pod<br/>(cluster RBAC/secrets)"| Pod
    Pod -->|"push"| Art
    Art -.->|"update status"| Run

    class Trigger io
    class Run base
    class Ctrl mathOp
    class Pod train
    class Art base
```

Each Task runs as a Pod scheduled by the controller, sharing the cluster's RBAC, secrets, and scaling — status writes back onto the same PipelineRun CR.

---

## 6. How It Works — Detailed Mechanics

### GitHub Actions: reusable workflow (DRY across repos)

```yaml
# .github/workflows/reusable-build.yml  (called by many repos)
on: {workflow_call: {inputs: {image: {required: true, type: string}}}}
jobs:
  build:
    runs-on: ubuntu-latest
    permissions: {id-token: write, contents: read}   # OIDC for keyless cloud auth
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1           # v7.0.1
      - uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc   # v7.4.0
        with: {push: true, tags: "${{ inputs.image }}:${{ github.sha }}", cache-from: type=gha, cache-to: "type=gha,mode=max"}
---
# caller repo workflow:
jobs:
  ci: {uses: org/.github/.github/workflows/reusable-build.yml@v1, with: {image: registry/app}}
```

### GitLab CI: templates + DAG

```yaml
# .gitlab-ci.yml
include: {project: org/ci-templates, file: build.yml}    # shared template
stages: [test, build, deploy]
test:  {stage: test, script: ["npm ci", "npm test"], cache: {paths: [node_modules/]}}
build: {stage: build, needs: [test], script: ["docker build -t $IMG:$CI_COMMIT_SHA ."]}   # needs = DAG, not just stage order
deploy:{stage: deploy, needs: [build], environment: production, when: manual, script: ["deploy.sh $IMG:$CI_COMMIT_SHA"]}
```

### Jenkins: declarative pipeline + shared library

```groovy
// Jenkinsfile
@Library('org-shared') _      // reusable steps from a shared library
pipeline {
  agent { kubernetes { yaml podTemplate() } }   // dynamic K8s agent per build
  stages {
    stage('Test')  { steps { sh 'npm ci && npm test' } }
    stage('Build') { steps { buildAndPush(image: 'registry/app', tag: env.GIT_COMMIT) } } // shared-lib step
    stage('Deploy'){ when { branch 'main' }; steps { input 'Deploy to prod?'; sh 'deploy.sh' } }
  }
  post { failure { notifySlack() } }
}
```

### Tekton: pipelines as Kubernetes CRDs

```yaml
apiVersion: tekton.dev/v1
kind: Pipeline
metadata: {name: build-deploy}
spec:
  tasks:
    - {name: test,   taskRef: {name: npm-test}}                                # reusable Task
    - {name: build,  runAfter: [test],  taskRef: {name: buildkit-build}}       # in-cluster image build
    - {name: deploy, runAfter: [build], taskRef: {name: kubectl-apply}}
# A PipelineRun executes this; each Task runs as a Pod with cluster RBAC/secrets.
```

### Self-hosted runner autoscaling (the ops concern)

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Demand(["demand spikes"])
    Need{"need more<br/>runners"}
    ARC("GitHub ARC on K8s:<br/>listener gets job messages,<br/>one Pod per assigned job")
    GLK("GitLab K8s executor:<br/>fresh Pod per job")
    JenK("Jenkins K8s plugin:<br/>dynamic agent Pods")
    Principle(("ephemeral +<br/>autoscaled"))

    Demand --> Need
    Need --> ARC
    Need --> GLK
    Need --> JenK
    ARC --> Principle
    GLK --> Principle
    JenK --> Principle

    class Demand io
    class Need mathOp
    class ARC,GLK,JenK train
    class Principle base
```

Demand spikes fan out to each platform's own autoscaling mechanism, but all three converge on the same principle: ephemeral, job-driven runners so idle cost and cross-job state never accumulate.

#### ARC runner scale sets: how the autoscaler works

Actions Runner Controller (ARC) runs GitHub Actions runners as Kubernetes Pods. You install one controller chart (`gha-runner-scale-set-controller`) per cluster and one `gha-runner-scale-set` Helm release per pool. Each release registers a runner scale set with GitHub, and a workflow targets it with `runs-on: <runnerScaleSetName>`, which defaults to the Helm release name.

```yaml
# values for one scale set: helm install arc-linux oci://ghcr.io/actions/actions-runner-controller-charts/gha-runner-scale-set -f values.yaml
githubConfigUrl: https://github.com/my-org
githubConfigSecret: arc-github-app      # pre-created Secret with GitHub App id, installation id, private key
runnerScaleSetName: arc-linux           # workflows use: runs-on: arc-linux
minRunners: 2                           # idle runners kept warm
maxRunners: 70                          # hard cap on runner Pods for this set
template:
  spec:
    containers:
      - name: runner
        image: ghcr.io/actions/actions-runner@sha256:...
        command: ["/home/runner/run.sh"]
        resources:
          requests: {cpu: "2", memory: 4Gi}
```

```mermaid
sequenceDiagram
    participant GH as Actions service
    participant L as Listener Pod
    participant K as Kubernetes API
    participant C as EphemeralRunner controller
    participant R as Runner Pod
    L->>GH: long-poll HTTPS, wait for Job Available
    GH-->>L: Job Available
    L->>K: patch EphemeralRunnerSet replicas
    K-->>C: desired count changed
    C->>GH: request JIT config token
    C->>K: create runner Pod
    R->>GH: register with JIT token, take one job
    R-->>GH: job done
    C->>K: delete runner Pod
```

The listener does not poll a queue length. It holds a long-poll connection to the Actions service, acquires jobs within its capacity, and patches the desired replica count. Each runner registers with a single-use just-in-time token, runs one job and is deleted, so every scale set is ephemeral by construction.

The chart documents the target as **`minRunners` plus the number of jobs assigned to the scale set**, capped at `maxRunners`. `minRunners` is therefore idle headroom on top of demand, not a floor under it. With `minRunners: 2` and 10 assigned jobs, ARC asks for 12 runners. If no runner accepts a job, the Actions service unassigns it after 24 hours.

ARC scales Pods, not nodes. A cluster autoscaler or Karpenter must add nodes when the new runner Pods do not fit, and that node boot sits inside the job's queue time.

#### Worked example: sizing a runner pool with Little's law

Little's law says the mean number of jobs in a system equals the arrival rate times the mean time each job spends in it: `L = lambda x W`. For a runner pool, `L` is busy runners, `lambda` is jobs started per minute, and `W` is runner-minutes per job including Pod start.

```
  Assumptions (replace with your own numbers)
    peak arrival      lambda_peak = 6 jobs/min   for 10 h/day (working hours)
    off-peak arrival  lambda_off  = 0.5 jobs/min for 14 h/day
    job run time      8 min, plus 1 min Pod start and image pull  -> W = 9 min
    runner request    2 vCPU / 4 GiB; 3 runner Pods fit on one 8 vCPU node
    node price        $0.40 per node-hour (assumed on-demand rate)

  Busy runners (Little's law)
    peak      L = 6   x 9 = 54 runners  -> ceil(54 / 3) = 18 nodes
    off-peak  L = 0.5 x 9 = 4.5 runners -> ceil(4.5 / 3) = 2 nodes

  maxRunners: arrivals are bursty, so add headroom above the mean
    54 x 1.3 = 70.2  -> maxRunners: 70

  Runner-hours per day
    peak      6   x 60 x 10 = 3,600 jobs x 9 min = 540 runner-hours
    off-peak  0.5 x 60 x 14 =   420 jobs x 9 min =  63 runner-hours
    total                                         = 603 runner-hours

  Cost per day
    autoscaled pool   603 / 3 = 201 node-hours x $0.40 = $80.40
    fixed pool        18 nodes x 24 h = 432 node-hours x $0.40 = $172.80
    warm floor        minRunners: 2 -> 1 extra node x 24 h x $0.40 = $9.60
```

The autoscaled pool costs about 47% of a pool fixed at peak size, and the `minRunners` floor adds about 12% on top of the autoscaled cost. That floor buys a ready runner for the first two jobs of a burst, which matters most when the cluster autoscaler would otherwise boot a node first.

The arithmetic has limits that are worth stating in a design review. Little's law gives the mean, not the peak inside the busy hour, so check the real concurrency from your job history before you trust 1.3x. Bin packing is never perfect: DaemonSets and node overhead reduce the 3 Pods per node. And `W` includes the Pod start, so a large runner image raises both the cost and the queue time. A smaller image or a pre-pulled image on the node pool reduces both.

### Runner sandboxing: what "ephemeral" does and does not isolate

An ephemeral runner gives each job a clean filesystem, which stops state and secrets leaking from one job to the next. It does not, by itself, stop a malicious job from attacking the machine it runs on, and on Kubernetes that machine is a node shared with other jobs. The isolation boundary is a separate choice:

| Runner shape | Boundary between a job and its neighbours | Typical use |
|---|---|---|
| GitHub-hosted runner | A fresh VM per job (single-CPU runners are containers on a shared VM) | Default for public and fork-PR builds |
| Ephemeral container Pod (ARC, GitLab Kubernetes executor, Jenkins Kubernetes plugin) | Linux namespaces and cgroups on a shared kernel | Trusted internal repos |
| Container Pod with a sandboxed `RuntimeClass` (gVisor `runsc`, Kata Containers) | gVisor intercepts syscalls in a user-space kernel; Kata runs each Pod in a lightweight VM | Untrusted or dependency-heavy builds on a shared Kubernetes fleet |
| MicroVM per job (Firecracker-based runners) | A hardware-virtualised VM with its own kernel, booted per job | Multi-tenant CI services; builds that need Docker inside the job |

```yaml
# ARC runner scale set whose runner Pods run under gVisor on a dedicated node pool
apiVersion: v1
kind: Pod                                     # the template ARC stamps out per job
spec:
  runtimeClassName: gvisor                    # a RuntimeClass whose handler is runsc
  nodeSelector: {pool: ci-sandboxed}
  automountServiceAccountToken: false         # the job never needs the Kubernetes API
  securityContext: {runAsNonRoot: true, seccompProfile: {type: RuntimeDefault}}
  containers:
    - name: runner
      image: ghcr.io/actions/actions-runner@sha256:...
```

The decision rule: if a job can run code from a fork, a third-party dependency's install script, or another team's repo, a shared kernel is not a security boundary, so use a VM per job or a sandboxed runtime. Docker-in-Docker with `--privileged` defeats every row of this table; build images with rootless BuildKit or Buildah instead (see [containers_and_docker](../containers_and_docker/containers_and_docker.md)). Runtime mechanics are in [container_runtimes_and_oci](../container_runtimes_and_oci/container_runtimes_and_oci.md).

### Concurrency controls per platform

| Need | GitHub Actions | GitLab CI |
|---|---|---|
| Cancel a superseded run on the same branch | `concurrency: {group: ..., cancel-in-progress: true}` | `interruptible: true` on jobs, with auto-cancel redundant pipelines |
| Only one deploy to an environment at a time | Job-level `concurrency` group with `cancel-in-progress: false` (and `queue: max` to keep waiting runs) | `resource_group: production` (only one job in the group starts; others wait) |

The arithmetic and the deploy-cancellation pitfall are in [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md) §6 and §10.

---

## 7. Real-World Examples

- **GitHub Actions + ARC (Actions Runner Controller)**: orgs run autoscaling ephemeral self-hosted runners as Kubernetes Pods — combining Actions' ecosystem with their own compute and network access to private resources.
- **GitLab all-in-one**: teams use GitLab for SCM + CI + registry + security scanning in one platform, with the Kubernetes executor spawning a fresh Pod per job.
- **Jenkins in the enterprise**: long-standing on-prem/regulated environments rely on Jenkins' plugin ecosystem and language-agnostic agents — at the cost of operating (and securing/patching) the server.
- **Tekton/Argo for platform teams**: organizations building internal delivery platforms express pipelines as CRDs so CI/CD shares the cluster's RBAC, secrets, autoscaling, and observability with everything else they run (see [platform_engineering_and_idp](../platform_engineering_and_idp/platform_engineering_and_idp.md)).

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Hosting | SaaS (no ops) | Self-hosted (control, private access) | Ops appetite, network/compliance |
| Config model | YAML (simple, declarative) | Groovy/code (Jenkins, flexible) | Simplicity vs programmability |
| Where it runs | External runners | Kubernetes-native (Tekton/Argo) | Cluster integration |
| Extensibility | Marketplace/orbs (curated) | Jenkins plugins (vast, variable quality) | Need vs maintenance/security |
| Lock-in | Tied to SCM (Actions/GitLab) | Portable (Jenkins/Tekton) | Flexibility vs convenience |
| Runner scaling | Managed autoscale | Self-managed (ARC/K8s) | Cost vs control |

**Where each platform sits on the ops-vs-control tradeoff:**

```mermaid
quadrantChart
    title Ops burden vs extensibility/control
    x-axis Low Ops Burden --> High Ops Burden
    y-axis Low Extensibility --> High Extensibility
    quadrant-1 Full control, you operate it
    quadrant-2 Rare sweet spot
    quadrant-3 Managed convenience
    quadrant-4 Avoid, cost with no payoff
    "GitHub Actions": [0.15, 0.30]
    "GitLab CI": [0.20, 0.38]
    "CircleCI": [0.12, 0.28]
    "Jenkins": [0.90, 0.92]
    "Tekton / Argo": [0.55, 0.80]
```

SaaS platforms cluster in the low-ops/low-extensibility corner (managed convenience); Jenkins sits at maximum ops burden and maximum extensibility; Tekton/Argo reaches high control without a separate control plane to operate, provided a Kubernetes platform already exists.

---

## 9. When to Use / When NOT to Use

**GitHub Actions / GitLab CI**: your code is on GitHub/GitLab and you want low-ops, fast setup, strong VCS integration. **Jenkins**: you need maximum extensibility, run on-prem/regulated, support many languages/legacy, or already have deep Jenkins investment. **Tekton/Argo Workflows**: your platform is Kubernetes and you want pipelines as cluster-native workloads with shared RBAC/observability.

**Choosing a platform:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Code{"Where does<br/>your code live?"}
    Ops{"Need max extensibility,<br/>legacy, or on-prem?"}
    K8s{"Is your platform<br/>already Kubernetes?"}
    GHA(["GitHub Actions"])
    GLCI(["GitLab CI"])
    Jenkins(["Jenkins"])
    Tekton(["Tekton / Argo<br/>Workflows"])
    AnySaaS(["low-ops SaaS<br/>(Actions, GitLab CI,<br/>CircleCI)"])

    Code -->|"GitHub"| GHA
    Code -->|"GitLab"| GLCI
    Code -->|"elsewhere"| Ops
    Ops -->|"yes"| Jenkins
    Ops -->|"no"| K8s
    K8s -->|"yes"| Tekton
    K8s -->|"no"| AnySaaS

    class Code,Ops,K8s mathOp
    class GHA,GLCI,AnySaaS train
    class Jenkins base
    class Tekton frozen
```

This collapses §1's "the choice hinges on" heuristic and the answer to "How do you choose a CI/CD platform?" in §12 into one path: SCM first, then ops appetite, then whether the platform is already Kubernetes.

**Avoid:** running Jenkins for a small GitHub team that just needs build+test+deploy (operational overhead with no payoff); adopting Kubernetes-native CI before you have a Kubernetes platform; or piling on unvetted Jenkins plugins (security and maintenance debt).

---

## 10. Common Pitfalls

**Pitfall 1 — Self-hosted runners that persist state (and bleed secrets).**

```yaml
# BROKEN: a long-lived self-hosted runner reused across jobs accumulates files, caches,
# and credentials; one repo's job can read artifacts/secrets left by another -> breach + flaky builds.
runs-on: self-hosted        # static, persistent VM shared across many repos/jobs
```

```yaml
# FIX: ephemeral runners (one job per runner, then destroyed), e.g., ARC on Kubernetes.
runs-on: arc-runner-set              # the ARC scale set's installation name, not a label
# ARC registers each runner just-in-time, runs one job in it, then deletes the Pod:
# every job gets a clean filesystem, so there is no cross-job secret/state leakage.
```

<!-- clip secret-stays-on-the-reused-runner -->

**Pitfall 2 — Copy-pasted pipelines across dozens of repos.** A change to the build process means editing N repos, and they drift. FIX: reusable workflows (Actions), `include`/`extends` (GitLab), or shared libraries (Jenkins) — define once, reference everywhere (see the DRY mechanisms in §4).

**Pitfall 3: Over-broad CI credentials / unpatched Jenkins.** CI holds deploy credentials and runs arbitrary code; a compromised pipeline or vulnerable Jenkins plugin is a direct path to production. FIX: OIDC + least-privilege deploy roles (no static admin keys), pin third-party actions to full commit SHAs and review them, patch the control plane, and isolate runners (see [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md)). Pinning to a tag such as `@v46` is not pinning: in March 2025 an attacker repointed the version tags of `tj-actions/changed-files` (CVE-2025-30066) to a commit that printed runner secrets into workflow logs, and every workflow on a tag ran it. Since August 2025 the GitHub Actions allowed-actions policy (enterprise, organization, or repository) can require full-SHA pinning, which fails any workflow that uses an unpinned action, and can block an action or version with a `!` entry that is evaluated last. Let Renovate (`helpers:pinGitHubActionDigests`) or `pinact` keep the SHAs and their version comments current.


**Pitfall 4: `minRunners: 0` on a cluster that must boot a node for every burst.** A team moves CI to ARC with `minRunners: 0` to save money, on a node pool that the cluster autoscaler scales from zero. Each morning burst now waits for the listener, then a node boot, then a multi-GB runner image pull before the first job starts, and developers report "CI is slow" although each job runs as fast as before. The time is in the queue, not in the job. FIX: keep a small `minRunners` warm during working hours, shrink or pre-pull the runner image, and track queue time (job created to job started) as its own metric next to job duration.

```yaml
# BROKEN: every burst pays node boot + image pull before any job starts
minRunners: 0
maxRunners: 70
```

```yaml
# FIX: a warm floor sized to the first minutes of a burst; capacity above it still scales
minRunners: 4
maxRunners: 70
# plus: a slim runner image, pinned by digest and pre-pulled on the runner node pool
```

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| GitHub Actions + ARC (`gha-runner-scale-set`) | SaaS CI/CD; ephemeral self-hosted runner Pods scaled by a listener per scale set |
| Cluster autoscaler / Karpenter | Add nodes for pending runner Pods; ARC scales Pods only |
| GitLab CI | All-in-one SCM + CI/CD + registry |
| Jenkins + Kubernetes plugin | Extensible self-hosted CI; dynamic agents |
| Tekton | Kubernetes-native pipelines (CRDs, reusable Tasks) |
| Argo Workflows | K8s-native DAG workflows (CI, ML, data) |
| CircleCI / Buildkite | SaaS alternatives |
| act | Run GitHub Actions locally |
| Renovate / Dependabot | Keep pipeline action/plugin versions current |

---

## 12. Interview Questions with Answers

**Q: How do you choose a CI/CD platform?**
**Short:** Choose primarily by where code lives and ops appetite: GitHub Actions or GitLab CI for low-ops SaaS, Jenkins for maximum extensibility, and Tekton/Argo when already on Kubernetes.
Primarily by where your code lives and your ops appetite: GitHub → GitHub Actions, GitLab → GitLab CI (low-ops, tight integration); need maximum extensibility / on-prem / many languages → Jenkins (you operate it); platform is Kubernetes and you want pipelines as cluster workloads → Tekton/Argo. Secondary factors: ecosystem, secret handling, runner scaling, cost, and lock-in tolerance.

**Q: SaaS (GitHub Actions/GitLab CI) vs Jenkins: core tradeoff?**
**Short:** SaaS platforms are low-ops and tightly integrated but less flexible, while Jenkins is self-hosted and infinitely extensible via plugins at the cost of operating it yourself.
SaaS platforms are low-ops (no control plane to run/patch), tightly integrated with the SCM, and YAML-configured, at the cost of flexibility and some lock-in. Jenkins is self-hosted and infinitely extensible via plugins and Groovy pipelines (any language, on-prem, custom workflows), at the cost of operating, securing, and patching the server and its plugin sprawl. Choose SaaS for convenience, Jenkins for control.

**Q: What's distinctive about Kubernetes-native CI (Tekton/Argo)?**
**Short:** Pipelines are Kubernetes CRDs with each step running as a Pod, sharing the cluster's RBAC, secrets, and autoscaling with applications instead of a separate runner fleet.
Pipelines are Kubernetes CRDs and each step runs as a Pod, so CI/CD shares the cluster's RBAC, secrets, autoscaling, networking, and observability with your applications — no separate runner fleet to manage. It's ideal when your platform is already Kubernetes. The tradeoff is added conceptual complexity and that you need a cluster to run pipelines at all.

**Q: Why insist on ephemeral runners regardless of platform?**
**Short:** A fresh container or VM per job leaves no state or credentials behind, guaranteeing reproducibility and preventing one job's leftovers from leaking into another's.
Ephemeral runners (fresh container/VM per job, destroyed after) guarantee reproducibility and isolation: no leftover state causes "passes only because of a previous build," and no cross-job leakage of files, caches, or credentials. Persistent self-hosted runners shared across repos are a security and flakiness liability. Autoscaling ephemeral runners (e.g., ARC on Kubernetes) also avoids paying for idle capacity.

**Q: How do you avoid copy-pasted pipelines across many repos?**
**Short:** Use each platform's reuse mechanism — reusable workflows, GitLab includes/templates, or Jenkins shared libraries — to define pipeline logic once and reference it everywhere.
Use the platform's reuse mechanism: reusable workflows and composite actions (GitHub Actions), `include`/`extends`/templates (GitLab), or shared libraries (Jenkins), and reusable Tasks (Tekton). Define the build/test/deploy logic once in a central, versioned location and reference it from each repo, so a single change updates everyone and pipelines can't drift.

**Q: Why is the CI/CD platform a high-value security target?**
**Short:** It holds production deploy credentials and executes arbitrary build code, so a compromised pipeline or malicious dependency is a direct route to prod.
It holds the credentials to deploy to production and executes arbitrary code (your build scripts, third-party actions/plugins). A compromised pipeline, a malicious dependency in a build, or a vulnerable Jenkins plugin is a direct route to prod. Defenses: OIDC + least-privilege deploy roles (no static admin keys), pinned/reviewed third-party actions, patched control plane, isolated ephemeral runners, and secret masking.

**Q: Why is pinning a GitHub Action to a version tag not enough, and how do you enforce SHA pinning?**
**Short:** Tags are mutable, so a compromised maintainer can repoint `@v4` to malicious code; pin full commit SHAs and turn on the allowed-actions policy that fails unpinned workflows.
A tag like `@v46` is a movable Git ref. In March 2025 an attacker who got write access to `tj-actions/changed-files` repointed its version tags to a commit that dumped runner memory, secrets included, into workflow logs (CVE-2025-30066); every workflow that referenced a tag ran the payload on its next run, while workflows pinned to a commit SHA did not. A full 40-character commit SHA cannot be moved. Write it with the version as a trailing comment (`uses: actions/checkout@3d3c42e...  # v7.0.1`) so humans can read it and Renovate (`helpers:pinGitHubActionDigests`) or Dependabot can bump both. To enforce it, enable the SHA-pinning option of the allowed-actions policy at enterprise, organization, or repository level: any workflow that uses an action not pinned to a full SHA fails. The same policy accepts `!owner/action@ref` entries to block a known-bad action or version, and the blocklist is evaluated last so it overrides any allow rule. SHA pinning does not protect against an action that itself downloads unpinned code at runtime, so still review what you pin.

**Q: How does OIDC improve CI security over stored cloud keys?**
**Short:** OIDC lets the runner exchange a short-lived signed identity token for temporary scoped cloud credentials, eliminating stored long-lived access keys and limiting blast radius.
With OIDC federation, the runner presents a short-lived, signed identity token to the cloud, which exchanges it for temporary scoped credentials for a specific IAM role — so no long-lived cloud access keys are stored in the CI platform at all. This eliminates the most commonly leaked secret class and limits blast radius (the role is scoped and the credentials expire).

**Q: What does "pipeline as code" buy you, and do all platforms support it?**
**Short:** Pipeline as code keeps the pipeline definition versioned and code-reviewed in the repo, giving auditability and reproducibility that UI-clicked freestyle jobs lack.
It means the pipeline definition lives in the repo (YAML/Groovy/CRD), versioned and code-reviewed alongside the application. Benefits: history/auditability, review of pipeline changes, reproducibility, and the ability to branch pipeline changes. All modern platforms support it — GitHub `.github/workflows`, GitLab `.gitlab-ci.yml`, Jenkins `Jenkinsfile`, Tekton CRDs — though older Jenkins setups with UI-clicked freestyle jobs are an anti-pattern to migrate away from.

**Q: How do you scale self-hosted runners with demand?**
**Short:** Run ephemeral runner Pods on Kubernetes: GitHub's Actions Runner Controller creates one Pod per job assigned to the scale set and deletes it after the job.
Autoscale ephemeral runners on a Kubernetes cluster. In GitHub's Actions Runner Controller (ARC), a listener Pod per runner scale set long-polls the Actions service for job messages and sets the runner count to `minRunners` plus the assigned jobs, capped at `maxRunners`. It does not read a queue length. Each runner takes one job and is then deleted. GitLab's Kubernetes executor and Jenkins' Kubernetes plugin also create a fresh Pod per job. This gives clean isolation, elastic capacity for spikes, and no payment for idle runners, unlike a fixed pool that is either too large or too small.

**Q: How does ARC decide how many runner Pods to create?**
**Short:** A listener Pod long-polls GitHub for job messages and patches the desired count to minRunners plus the jobs assigned to the scale set, capped at maxRunners.
Each runner scale set has one listener Pod that keeps a long-poll HTTPS connection to the Actions service. When jobs for that scale set arrive, the listener acquires them within its capacity and patches the `EphemeralRunnerSet` replica count through the Kubernetes API. The target is `minRunners` plus the number of assigned jobs, never above `maxRunners`, so `minRunners` is idle headroom on top of demand. The EphemeralRunner controller then gets a just-in-time registration token per runner and creates the Pods. Each runner takes one job and is deleted afterwards.

**Q: How would you size `maxRunners` and estimate the cost of a self-hosted runner pool?**
**Short:** Use Little's law: busy runners equal job arrival rate times runner-minutes per job; size maxRunners above the peak mean for bursts, and price runner-hours divided by Pods per node.
Little's law gives mean concurrency as `L = lambda x W`. At 6 jobs per minute and 9 minutes per job (8 to run, 1 to start the Pod), the peak needs about 54 busy runners, and with 30% burst headroom `maxRunners` is 70. Daily runner-hours are jobs times minutes per job: 4,020 jobs at 9 minutes is 603 runner-hours, which at 3 runners per node and an assumed $0.40 per node-hour is about $80 a day, against about $173 for 18 nodes held at peak size all day. Check the real busy-hour concurrency from job history, because Little's law gives a mean and CI arrivals are bursty.

**Q: Why might jobs on an autoscaled ARC pool wait minutes before they start even though the jobs themselves are fast?**
**Short:** With minRunners at 0 and nodes scaled from zero, each burst waits for a node to boot and the runner image to pull before the first job runs.
ARC scales Pods, not nodes. When the new runner Pods do not fit, a cluster autoscaler or Karpenter must add a node, and the kubelet must pull the runner image, which can be several gigabytes. That time is queue time, so job duration looks normal while developers wait. Measure queue time separately, keep a small `minRunners` floor during working hours, and use a slim runner image pinned by digest and pre-pulled on the node pool. The floor costs a node or two of idle time a day, which is usually far cheaper than the waiting it removes.

**Q: Should one ARC scale set serve every repository and job type?**
**Short:** No: split scale sets by trust level and resource shape, because one set shares one Pod template, one node pool and one maxRunners cap.
A scale set has one Pod template, so every job gets the same CPU and memory request, image, and isolation. Mixing a 16 GB integration job with 1 CPU lint jobs either wastes capacity or starves the big job, and mixing trusted deploy jobs with fork pull requests puts both on the same nodes and the same credentials path. Create separate sets, for example `arc-small`, `arc-large` and `arc-untrusted`, each with its own `maxRunners`, node pool and, for untrusted code, a stronger sandbox such as gVisor or a microVM runtime. Restrict which repositories can use each set with runner groups.

**Q: GitLab CI `needs:` vs stages: what's the difference?**
**Short:** Stages enforce sequential ordering across a whole phase, while `needs:` builds a DAG so a job starts as soon as its specific dependencies finish, enabling more parallelism.
Stages enforce sequential ordering (all `test` jobs finish before any `build` job starts). `needs:` creates a directed acyclic graph: a job starts as soon as its specific dependencies complete, regardless of stage, enabling more parallelism and faster pipelines. For example, a `deploy-docs` job needing only `build-docs` can run while unrelated test jobs are still going, rather than waiting for the whole `test` stage.

**Q: In GitHub Actions, what's the actual difference between a reusable workflow and a composite action?**
**Short:** A reusable workflow runs as its own separate job on its own runner, while a composite action runs as a single step inside an existing job, sharing its filesystem.
A reusable workflow is called with `uses:` at the job level and runs as its own separate job on its own runner. A composite action is called with `uses:` as a single step inside an existing job, so it runs in that job's runner and shares its filesystem and environment with the surrounding steps. Reusable workflows can contain multiple jobs of their own and support `secrets: inherit` to pass the caller's secrets through, which makes them the right tool for packaging an entire job like "build, scan, and push"; composite actions are the right tool for bundling a handful of steps into an existing job without spinning up a separate runner. The two nest — a reusable workflow's job can call composite actions as steps within it.

**Q: Beyond scheduling order, what else does GitLab CI's `needs:` control?**
**Short:** `needs:` also restricts artifact downloads to only the listed upstream jobs instead of every job in earlier stages, keeping the deploy filesystem free of unrelated artifacts.
It also controls artifact propagation, not just execution order. By default a GitLab job downloads artifacts from every job in all earlier stages; once a job defines `needs:`, it downloads artifacts only from the specific jobs listed in that array, ignoring everything else from earlier stages. This matters at scale — a `deploy` job that only needs `build` won't accidentally pull artifacts from unrelated `lint` or `docs` jobs it never depended on, which keeps the deploy environment's filesystem smaller and avoids stale or irrelevant files leaking into it. You can also fine-tune this further by pairing a `needs:` entry with `artifacts: true/false` to control exactly which upstream outputs are actually pulled.

**Q: How do you keep a Jenkins shared library from silently breaking every pipeline that uses it?**
**Short:** Pin every consumer to an explicit library version like `@Library('org-shared@v2.3')` instead of tracking the default branch, since a floating reference lets one bad merge break every pipeline at once.
Pin every consumer to an explicit library version instead of tracking the default branch. `@Library('org-shared') _` floats — it resolves to whatever is currently on the library repo's default branch, so a change merged there changes behavior for every Jenkinsfile using it at once, with no review step in the consuming repos; `@Library('org-shared@v2.3') _` pins to a tag or commit, so upgrades are deliberate and per-repo. Treat the shared library itself like a released dependency: code review its changes, tag releases, and test it with its own pipeline before consumers adopt a new version. Without pinning, one bad merge to the library's main branch can break dozens of pipelines simultaneously with no single obvious cause.

**Q: Why is `pull_request_target` risky for fork-PR workflows, and how does plain `pull_request` avoid the risk?**
**Short:** `pull_request_target` runs with the base repo's secrets even for untrusted fork PRs, while plain `pull_request` runs with a read-only token and no secret access.
`pull_request_target` runs in the context of the base repository with full access to its secrets and a write-scoped token, even though it's triggered by an untrusted fork. If that workflow checks out and executes the fork's code (a common pattern for "build the PR"), the fork's author can smuggle in a script that reads and exfiltrates those secrets — a well-known supply-chain hole. Plain `pull_request` from a fork instead runs with a read-only `GITHUB_TOKEN` and no access to repository secrets at all, so even a malicious fork's build script has nothing sensitive to steal. If a workflow genuinely needs secrets on fork PRs, keep the checkout of untrusted code and the secret-bearing steps in separate jobs, gated by required approval.

**Q: Your CI runs every job in a fresh, ephemeral Kubernetes Pod. Is that enough isolation for fork pull requests?**
**Short:** No; an ephemeral Pod gives a clean filesystem but shares the node's kernel, so untrusted code needs a VM per job or a sandboxed runtime such as gVisor or Kata.
Ephemerality stops one job's files, caches and credentials from leaking into the next job, which fixes the long-lived-runner problem. It does not change the isolation boundary: container Pods on a node share one Linux kernel, so a kernel exploit, a privileged container, or a mounted Docker socket in one job can reach every other job on that node and the node's own credentials. For code you do not trust, such as fork PRs or dependency install scripts, use a VM per job (GitHub-hosted runners, Firecracker microVM runners) or run the runner Pods under a sandboxed `RuntimeClass`: gVisor intercepts syscalls in a user-space kernel, and Kata runs each Pod in a lightweight VM. Put those runners on a dedicated node pool, disable the ServiceAccount token, and never run Docker-in-Docker with `--privileged` there.

**Q: How do GitHub Actions and GitLab CI each guarantee that only one production deploy runs at a time?**
**Short:** GitHub Actions uses a job-level concurrency group with `cancel-in-progress: false`; GitLab CI uses `resource_group`, which lets only one job in the group start while the rest wait.
In GitHub Actions, a `concurrency` group keyed on the environment (for example `deploy-prod`) allows one running job; with `cancel-in-progress: false` a newer deploy waits instead of killing the running one, and `queue: max` keeps up to 100 waiting deploys in order rather than only the newest. In GitLab CI, `resource_group: production` makes jobs in that group mutually exclusive across pipelines: one starts and the others wait, and the process mode (`unordered` by default) decides which waiting job goes next. Both are distinct from the cancel-superseded feature (`cancel-in-progress: true` in Actions, `interruptible: true` in GitLab), which is right for test jobs and wrong for deploys, where a cancelled half-applied rollout is worse than a short queue.

**Q: What do ephemeral runners give up in exchange for their isolation guarantees?**
**Short:** They pay a cold-start cost on every job since a fresh Pod must pull the toolchain and re-fetch dependencies from scratch, which a remote cache can offset without giving up isolation.
Ephemeral runners pay a cold-start cost on every single job that a persistent, warm runner doesn't. A fresh Pod or VM has to pull the toolchain image and re-fetch dependencies from scratch each time — no warm `node_modules`, no locally cached layers — which can add anywhere from several seconds to a minute or more before the job even starts, versus a persistent runner that's already primed. The fix isn't to give up ephemerality; it's to pair it with a remote cache (registry layer cache, GitHub Actions cache, S3-backed dependency cache) so a fresh runner rehydrates quickly instead of rebuilding from nothing. That combination — ephemeral isolation plus remote caching — gets you both the security property and most of the speed.

**Q: What are the four core Tekton CRDs and how do they relate to each other?**
**Short:** `Task` and `Pipeline` are reusable CRD definitions checked into Git, while `TaskRun` and `PipelineRun` are the ephemeral execution objects the controller creates for each run.
`Task` defines a reusable unit of work (like a function), and a `TaskRun` is one execution of a Task with concrete inputs. `Pipeline` defines a DAG that references Tasks by name (with `runAfter` for ordering), and a `PipelineRun` is one execution of that Pipeline, which the controller expands into a `TaskRun` — and ultimately a Pod — for every Task in the graph. This mirrors a class/instance split: `Task`/`Pipeline` are the reusable definitions checked into Git, while `TaskRun`/`PipelineRun` are the ephemeral objects the cluster creates and garbage-collects for each execution. Because it's all CRDs, `kubectl get pipelinerun` shows pipeline execution state exactly the way `kubectl get deployment` shows an app's.

---

## 13. Best Practices

- Run untrusted or fork-PR jobs on a **VM per job** or under a **sandboxed `RuntimeClass`** (gVisor, Kata) on a dedicated node pool; an ephemeral container alone shares the node kernel.
- Serialize production deploys with a **non-cancelling concurrency group** (Actions) or a **`resource_group`** (GitLab); cancel only superseded test runs.
- Choose by **SCM + ops appetite**; don't run Jenkins for a small SaaS-hosted team.
- Keep pipelines **as code** in the repo; **reuse** via reusable workflows/templates/shared libraries.
- Use **ephemeral, autoscaled runners** (ARC/K8s executors); never share persistent runners across repos.
- Secrets via the platform store + **OIDC**; least-privilege deploy roles; mask all secret output.
- **Pin third-party actions to full commit SHAs** with a version comment and enforce it with the allowed-actions SHA-pinning policy; review plugins; **patch** self-hosted control planes.
- Prefer **Kubernetes-native CI** only when you already operate Kubernetes as your platform.
- Keep the **artifact build once** and consistent across platforms (see [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md)).

---

## 14. Case Study

### Scenario: A shared self-hosted Jenkins runner leaks one team's secrets to another

A company runs a few persistent self-hosted Jenkins agents shared across 40 repos to save cost. A build for team A's repo writes a cloud credential to the agent's workspace and a temp file. Later, team B's job (a forked PR build) runs on the same agent, reads the leftover credential, and exfiltrates it. Builds are also intermittently flaky from stale `node_modules` left by prior jobs.

**Broken: persistent shared agent leaks state across jobs**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    JobA(["Job A<br/>team A's build"])
    Agent[("agent-1<br/>long-lived VM,<br/>shared by 40 repos")]
    JobB(["Job B<br/>fork PR, untrusted"])
    Leak(["cross-team secret leak<br/>+ flaky builds"])

    JobA -->|"writes creds,<br/>cache, node_modules"| Agent
    Agent -->|"same filesystem"| JobB
    JobB -->|"reads leftover<br/>creds + stale deps"| Leak

    class JobA train
    class Agent base
    class JobB lossN
    class Leak lossN
```

Team A's job leaves credentials and caches on the shared agent; team B's untrusted fork-PR job later runs on the same filesystem and scavenges what A left behind — the exact failure the fix below eliminates.

```yaml
# FIX: ephemeral, isolated agents per job via the Jenkins Kubernetes plugin,
# OIDC/short-lived creds instead of files, and no fork-PR builds on trusted runners.
pipeline {
  agent {
    kubernetes {                 // a FRESH Pod per build, destroyed after
      yaml '''
        apiVersion: v1
        kind: Pod
        spec:
          serviceAccountName: ci-build      # IRSA -> short-lived scoped cloud creds, no files
          containers:
            - name: build
              image: registry/ci-toolbox@sha256:...   # pinned toolchain
      '''
    }
  }
  stages { stage('Build') { steps { sh 'npm ci && npm test && build.sh' } } }
}
// Org policy: fork/untrusted PRs run only on disposable runners with NO deploy credentials.
```

After the change, each build runs in a fresh Pod with a clean filesystem and obtains cloud access via IRSA (short-lived, scoped) rather than a credentials file that can be left behind — so there's nothing for a later job to scavenge, and stale-state flakiness disappears. Untrusted fork PRs are isolated to credential-free runners.

**Outcome:** the cross-team credential-leak class was eliminated (no persistent filesystem, no static credential files), build flakiness from leftover state dropped to near zero, and the move to per-job Pods also gave elastic capacity. The lesson: shared persistent runners are a false economy — ephemeral isolation is both safer and more reliable.

**Discussion questions:**
1. Why do persistent shared runners create *both* a security and a reliability problem?
2. How does IRSA/OIDC remove the specific thing that was leaked (a credentials file)?
3. Why should untrusted fork PRs run on credential-free, isolated runners, and how do platforms gate this?

---

**Cross-references:** [ci_cd_fundamentals](../ci_cd_fundamentals/ci_cd_fundamentals.md) (principles these platforms implement), [deployment_strategies](../deployment_strategies/deployment_strategies.md) (what the deploy stage does), [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md) (pull-based CD as an alternative deploy model), [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) (runners as Pods), [devsecops_and_supply_chain_security](../devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) (securing the pipeline + third-party actions).
