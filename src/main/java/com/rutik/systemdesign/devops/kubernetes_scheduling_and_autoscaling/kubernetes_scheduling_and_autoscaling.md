# Kubernetes Scheduling & Autoscaling

> **Version anchor (2026-10-19).** **Kubernetes 1.37 "Garhwal"** (released 2026-08-26) is the current release; **1.36 "Haru"** (2026-04-22) is the prior minor. **In-place pod vertical scaling** reached GA in 1.35. **Pod-level resources** (`spec.resources`) have been Beta since 1.34, and **in-place vertical scaling for pod-level resources** graduated to Beta in 1.36 (`InPlacePodLevelResourcesVerticalScaling`, on by default) — two related but distinct features. **Dynamic Resource Allocation (DRA)** reached GA in 1.34 and its feature gate locked on (mandatory, non-optional) in 1.35. The core **`Workload`/`PodGroup` API** for native gang scheduling is Beta in 1.37 at `scheduling.k8s.io/v1beta1`, still off by default behind the `GenericWorkload` feature gate, and considerably thinner than Kueue/Volcano. **HPA scale-to-zero** (`HPAScaleToZero`, KEP-2021) is Beta and on by default in 1.37 for HPAs driven by Object or External metrics, and **per-HPA tolerance** (`spec.behavior.scaleUp.tolerance` / `scaleDown.tolerance`, KEP-4951) is Stable in 1.37.

> Phase 2 — Containers & Kubernetes · Difficulty: Advanced

Scheduling decides *where* a Pod runs; autoscaling decides *how many* Pods and *how many* nodes exist. Together they determine whether your cluster is reliable (Pods land where they should, survive disruptions) and cost-efficient (you run the minimum capacity for the load). This module covers requests/limits/QoS, affinity/taints/topology, the three autoscalers (HPA, VPA, Cluster Autoscaler/Karpenter), KEDA event-driven scaling, and PodDisruptionBudgets.

---

## 1. Concept Overview

**Scheduling** (placement):
- **Requests/limits** — requests reserve capacity and set QoS; limits cap usage. The scheduler places Pods based on *requests* vs node allocatable.
- **Node affinity / nodeSelector** — constrain Pods to node types (GPU, spot, AZ).
- **Pod affinity/anti-affinity** — co-locate or spread Pods relative to each other.
- **Taints/tolerations** — nodes repel Pods unless the Pod tolerates the taint (dedicate nodes).
- **Topology spread constraints** — spread Pods evenly across zones/nodes for HA.

**Autoscaling** (capacity):
- **HPA (Horizontal Pod Autoscaler)** — scales Pod *replicas* on CPU/memory/custom metrics.
- **VPA (Vertical Pod Autoscaler)** — adjusts Pod *requests/limits* (right-sizing).
- **Cluster Autoscaler / Karpenter** — adds/removes *nodes* when Pods can't schedule / nodes are underused.
- **KEDA** — event-driven scaling (queue depth, Kafka lag, cron) including scale-to-zero.

Autoscaling and capacity planning for inference servers are covered in [Inference Autoscaling and Capacity Planning](../../mlops/inference_autoscaling_and_capacity_planning/inference_autoscaling_and_capacity_planning.md).

---

## 2. Intuition

> **One-line analogy**: Scheduling is seating guests at a wedding — you honor dietary needs (resource requests), keep feuding families apart (anti-affinity), reserve the head table (taints), and spread the wedding party across tables (topology spread). Autoscaling is calling the venue to add or remove tables as more or fewer guests RSVP.

**Mental model**: The scheduler is a bin-packer constrained by rules. It filters nodes that *can* hold the Pod (enough requested resources, tolerations match taints, affinity satisfied), then scores the survivors and picks the best. Autoscaling closes the loop: HPA changes how many Pods you ask for, and the node autoscaler changes how many bins exist to hold them. Pending Pods (nothing fits) trigger node scale-up; empty/underused nodes trigger scale-down.

**Why it matters**: Misconfigured requests waste money (over-request) or cause OOMKills/throttling and noisy-neighbor problems (under-request). No anti-affinity/topology spread means all replicas can land on one node — which then dies and takes the whole service down. No PodDisruptionBudget means a node drain (upgrade) can evict every replica at once. Autoscaling tuned wrong either can't keep up with spikes or flaps and burns money.

**Key insight**: The scheduler bin-packs on **requests**, not actual usage. If you under-request, the node looks empty to the scheduler, it over-packs, and real usage causes contention. If you over-request, nodes look full while sitting idle, and you pay for capacity you never use. Requests are the single most consequential number you set.

---

## 3. Core Principles

1. **The scheduler packs by requests.** Set requests close to real usage; they drive placement and QoS.
2. **Spread for availability.** Topology spread + anti-affinity prevent single-node/zone wipeouts.
3. **Taints reserve, tolerations grant access.** Dedicate nodes (GPU, spot) deliberately.
4. **Scale Pods, then nodes.** HPA reacts to load; the node autoscaler reacts to unschedulable Pods.
5. **Right-size continuously.** VPA recommendations; avoid the "everyone requests 1 CPU" anti-pattern.
6. **Protect availability during disruption.** PodDisruptionBudgets bound voluntary evictions.

---

## 4. Types / Architectures / Strategies

### QoS classes (from requests/limits)

| QoS | Condition | Eviction order under node pressure |
|-----|-----------|-----------------------------------|
| Guaranteed | requests == limits, all containers | Evicted last |
| Burstable | requests < limits (or partial) | Middle |
| BestEffort | no requests/limits | Evicted first |

### Autoscaler comparison

| Autoscaler | Scales | Signal | Notes |
|-----------|--------|--------|-------|
| HPA | Pod replicas (incl. 0 on Object/External metrics, 1.37) | CPU/mem/custom/external metrics | Default sync ~15s; needs metrics-server |
| VPA | Pod requests/limits | Historical usage | `InPlaceOrRecreate` resizes running Pods in place, falling back to eviction; `Recreate` always evicts. Don't combine with HPA on same metric |
| Cluster Autoscaler | Nodes (node groups) | Unschedulable Pods / underused nodes | Works within predefined node groups/ASGs |
| Karpenter | Nodes (just-in-time) | Unschedulable Pods | Provisions right-sized nodes directly, fast, consolidation |
| KEDA | Pod replicas (incl. 0) | Queue/Kafka/cron/etc. | Event-driven, scale-to-zero |

### Placement controls

| Control | Purpose |
|---------|---------|
| nodeSelector / node affinity | Pin to node types (GPU, arch, AZ) |
| Pod anti-affinity | Spread replicas off the same node |
| topologySpreadConstraints | Even spread across zones/nodes |
| Taints + tolerations | Reserve nodes for specific workloads |
| PodDisruptionBudget | Limit simultaneous voluntary evictions |

### Dynamic Resource Allocation (DRA) — the modern alternative to extended resources

Before DRA, requesting a GPU meant an integer **extended resource** (`nvidia.com/gpu: 1`) — the scheduler could count them but couldn't express "a GPU with >=40GB and NVLink," couldn't let two Pods share a partitioned device, and needed a separate vendor device-plugin API. DRA (`resource.k8s.io/v1`, GA in 1.34, feature gate locked on in 1.35) replaces that with a claims-based model closer to how PersistentVolumes work for storage:

| Object | Role |
|--------|------|
| `DeviceClass` | Cluster-scoped, admin-authored category of devices (e.g. "gpu") with CEL selection criteria |
| `ResourceClaim` | Namespaced request for specific devices matching a `DeviceClass`; the unit the scheduler allocates against |
| `ResourceClaimTemplate` | Per-Pod claim factory — referenced from `pod.spec.resourceClaims`; Kubernetes creates one `ResourceClaim` per Pod automatically |
| `ResourceSlice` | Published by the device driver on each node, advertising which devices exist and their attributes (vendor, memory, NVLink topology) |

```yaml
apiVersion: resource.k8s.io/v1
kind: DeviceClass
metadata: {name: gpu}
spec:
  selectors: [{cel: {expression: "device.driver == 'gpu.nvidia.com'"}}]
---
apiVersion: resource.k8s.io/v1
kind: ResourceClaimTemplate
metadata: {name: gpu-claim}
spec:
  spec:
    devices:
      requests: [{name: gpu, exactly: {deviceClassName: gpu}}]
---
apiVersion: v1
kind: Pod
metadata: {name: train}
spec:
  resourceClaims: [{name: gpu, resourceClaimTemplateName: gpu-claim}]
  containers:
    - name: train
      image: registry.example.com/train:1.0
      resources: {claims: [{name: gpu}]}   # no integer count -- the claim IS the request
```

**Allocation flow:** the device driver publishes `ResourceSlice` objects per node describing available devices; the scheduler's DRA plugin reads those slices, matches them against the `ResourceClaim`'s `DeviceClass` selector, and writes the chosen devices into `ResourceClaim.status.allocation` as it binds the Pod to a node; the kubelet then calls the driver's `NodePrepareResources` hook, which does the actual device setup (mounts, environment variables, driver-specific config) before the container starts. This is why DRA generalizes past GPUs to FPGAs, SR-IOV NICs, and any device a vendor writes a driver for — the scheduler never needs vendor-specific code, only the CEL-selector contract.

**Where it fits scheduling:** DRA claims are filtered during the same scheduler cycle as node affinity and taints — a Pod with an unsatisfiable claim stays Pending exactly like one with an unsatisfiable affinity rule, and `kubectl describe pod` names the claim as the blocking reason (see the stuck-Pending question in section 12).

### Gang scheduling — Kueue, Volcano, and the native `Workload` API

The default scheduler places every Pod independently, which is wrong for a distributed training job or an MPI workload: if only 3 of 8 required workers can schedule, they sit consuming GPU nodes while waiting for the other 5, wasting the exact expensive capacity gang scheduling exists to protect. Two mature projects solve this today:

| Scheduler | Model | Adds |
|-----------|-------|------|
| **Kueue** | Job-queueing controller layered on the default scheduler | Quotas, borrowing between teams, fair-share, priority, gang admission |
| **Volcano** | Standalone batch scheduler (replaces the default scheduler for its Pods) | Queues, gang scheduling, HPC-style bin-packing, framework plugins (MPI, TensorFlow) |

<!-- clip half-placed-jobs-wait-for-each-other -->

Kubernetes 1.35 added a thinner, native alternative: the core `Workload`/`PodGroup` API, Beta at `scheduling.k8s.io/v1beta1` in 1.37. It is off by default behind the `GenericWorkload` feature gate, which you enable on kube-apiserver, kube-controller-manager and kube-scheduler. The alpha version is `v1alpha3`, where the hierarchical `CompositePodGroup` API lives. A PodGroup's gang `minCount` is mutable, so a controller can shrink or grow an elastic gang without touching scheduled Pods. A `Workload` declares a `podGroupTemplate` with a gang `minCount`; a Pod joins the group via `spec.schedulingGroup`:

```yaml
apiVersion: scheduling.k8s.io/v1beta1
kind: Workload
metadata: {name: training-job}
spec:
  podGroupTemplates:
    - name: workers
      schedulingPolicy: {gang: {minCount: 4}}   # schedulable only if 4 pods can run at once
```

This is deliberately thinner than Kueue or Volcano — it gives you the all-or-nothing placement primitive and nothing else: no quotas, no cross-team borrowing, no fair-share, no preemption policy beyond workload-aware preemption, which `GenericWorkload` includes and which honours a PodGroup's `disruptionMode` (`all` evicts the whole gang together, `single` lets Pods go one at a time). Reach for the native `Workload` API only when all you need is "don't partially schedule this job"; reach for a queueing layer or batch scheduler when you're running a shared cluster across teams and need quota enforcement and fair-share on top of gang semantics. Which one (Kueue, Volcano or KAI Scheduler) and how to design its quotas, cohorts and preemption is scheduler policy, taught in [mlops/gpu_cluster_scheduling_and_quotas](../../mlops/gpu_cluster_scheduling_and_quotas/gpu_cluster_scheduling_and_quotas.md); this module owns only the placement primitive.

---

## 5. Architecture Diagrams

**Scheduling: filter then score.** The scheduler filters nodes down to the feasible set (enough allocatable resources for the Pod's requests, taints tolerated, affinity/topology satisfied), scores the survivors, and binds the Pod to the winner; if no node is feasible, the Pod stays Pending and triggers the node autoscaler.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    P(["Pending Pod<br/>cpu 500m, mem 1Gi<br/>tolerates spot"]) --> F["FILTER nodes<br/>allocatable? taints?<br/>affinity? topology?"]
    F --> D{"Any node<br/>feasible?"}
    D -->|"yes: node2, node5"| S["SCORE nodes<br/>balance, spread, affinity"]
    S --> B(["Bind to node5"])
    D -->|"no"| PEND["Pod stays<br/>Pending"]
    PEND -.-> AUTO["Triggers node<br/>autoscaler"]

    class P io
    class F,S,D mathOp
    class B train
    class PEND lossN
    class AUTO mathOp
```

**Autoscaling control loops.** HPA and the node autoscaler close the loop in both directions — rising load adds replicas until some can't schedule, which triggers node scale-up; falling load shrinks replicas until nodes sit underused, which triggers consolidation.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph UP["Scale-up"]
        direction LR
        LU(["Load up"]) --> H1["HPA: replicas<br/>3 to 8"]
        H1 --> PP["Pods Pending<br/>no room"]
        PP --> CA1["Karpenter / Cluster<br/>Autoscaler launches node(s)"]
        CA1 --> SC(["Pods schedule"])
    end
    subgraph DOWN["Scale-down"]
        direction LR
        LD(["Load down"]) --> H2["HPA: replicas<br/>8 to 3"]
        H2 --> UND["Nodes<br/>underused"]
        UND --> CA2["Autoscaler consolidates<br/>/ removes nodes"]
    end

    class LU,LD io
    class H1,H2 mathOp
    class PP,UND lossN
    class CA1,CA2 frozen
    class SC train
```

<!-- clip pods-in-seconds-nodes-in-forty -->

**Diagnosing a Pending Pod.** `kubectl describe pod` names the exact blocking reason in its Events, so reading it points straight at the fix instead of guessing (see the stuck-Pending question in section 12).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    PEND2(["Pod stuck<br/>Pending"]) --> DESC["kubectl describe pod<br/>read the Events reason"]
    DESC --> R1["Insufficient<br/>cpu / memory"]
    DESC --> R2["Taint not<br/>tolerated"]
    DESC --> R3["Affinity / selector<br/>mismatch"]
    DESC --> R4["Volume zone<br/>conflict"]
    DESC --> R5["Topology spread<br/>unmet"]
    R1 --> F1(["Add capacity or<br/>lower requests"])
    R2 --> F2(["Add matching<br/>toleration"])
    R3 --> F3(["Fix affinity /<br/>selector labels"])
    R4 --> F4(["Fix zonal<br/>volume / AZ"])
    R5 --> F5(["Relax skew or<br/>add nodes"])

    class PEND2,R1,R2,R3,R4,R5 lossN
    class DESC mathOp
    class F1,F2,F3,F4,F5 train
```

**Taint effects on scheduling.** The three taint effects escalate from a soft preference to a hard block that also evicts Pods already running there (see the taints and tolerations question in section 12).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    T(["Node tainted<br/>e.g. dedicated=gpu"]) --> TOL{"Pod tolerates<br/>the taint?"}
    TOL -->|"yes"| SCHED(["Pod schedules<br/>normally"])
    TOL -->|"no"| EFF{"Taint<br/>effect"}
    EFF -->|"NoSchedule"| E1["Filtered out,<br/>never placed here"]
    EFF -->|"PreferNoSchedule"| E2["Avoided if an<br/>alternative exists"]
    EFF -->|"NoExecute"| E3["Filtered out AND<br/>running Pods evicted"]

    class T frozen
    class TOL,EFF mathOp
    class SCHED train
    class E1,E3 lossN
    class E2 req
```

---

## 6. How It Works — Detailed Mechanics

### Requests/limits and HPA

```yaml
# Deployment: requests drive scheduling + QoS; HPA scales replicas on CPU utilization.
resources:
  requests: {cpu: 250m, memory: 256Mi}
  limits:   {memory: 512Mi}            # memory cap; CPU limit omitted to avoid throttling
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: {name: web}
spec:
  scaleTargetRef: {apiVersion: apps/v1, kind: Deployment, name: web}
  minReplicas: 3
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: {type: Utilization, averageUtilization: 70}   # % of REQUESTED cpu
  behavior:                              # tame flapping
    scaleDown:
      stabilizationWindowSeconds: 300    # wait 5min before scaling down
```

<!-- clip window-keeps-the-highest-count -->

HPA's CPU utilization is a percentage of the **request**, so if you don't set CPU requests, HPA can't compute utilization and won't scale.

#### The HPA replica formula, decoded

```
desiredReplicas = ceil( currentReplicas * (currentMetricValue / targetMetricValue) )

  skip the change entirely when  | currentMetricValue / targetMetricValue - 1 | <= 0.1
  (the default 10% tolerance band, --horizontal-pod-autoscaler-tolerance;
   one HPA overrides it with spec.behavior.scaleUp.tolerance / scaleDown.tolerance)
```

**Read it like this.** "You are running N pods at X% load and you want them at Y% — so scale the pod count by exactly the factor X/Y, and round up."

The key framing is that HPA is not a controller that nudges replicas up or down by one. It computes the *whole* target in a single shot from a ratio, so a metric that doubles produces a replica count that doubles immediately. Everything that stops it from overreacting — the tolerance band, the stabilization window — is bolted on around this one line.

| Symbol | What it is |
|--------|------------|
| `currentReplicas` | Ready pods right now (`3` at start here, capped by `minReplicas: 3` / `maxReplicas: 20`) |
| `currentMetricValue` | Observed metric **averaged across pods** — for CPU, a percentage of the *request*, not of the node |
| `targetMetricValue` | Your `averageUtilization: 70` |
| ratio `current/target` | How far off you are. `>1` means underprovisioned, `<1` overprovisioned |
| `ceil(...)` | Always round up — HPA would rather overshoot by one pod than run hot |
| tolerance `0.1` | Dead band; a ratio inside `0.9 .. 1.1` produces *no* API call at all |

**Walk one example.** The `250m` request means the 70% target is `0.70 x 250m = 175m` of actual CPU per pod. Watch each observed load turn into a replica count:

```
  replicas   observed   target   ratio    |ratio-1|   in band?   ceil(rep x ratio)   action
    10         91%        70%   1.3000     0.3000       no            13           scale to 13
    10         73%        70%   1.0429     0.0429       YES           (11)         do nothing
    10         35%        70%   0.5000     0.5000       no             5           scale to 5
    10        140%        70%   2.0000     1.0000       no            20           scale to 20 (max)
     3         95%        70%   1.3571     0.3571       no             5           scale to 5
   200         76%        70%   1.0857     0.0857       YES           (218)        do nothing

  91% of a 250m request = 227.5m actual CPU per pod, against a 175m target.
```

Row two is the row people get wrong in interviews: 73% is *above* the 70% target and the formula says 11 replicas, but `|1.0429 - 1| = 0.0429` sits inside the 10% band, so HPA writes nothing. Without that band a metric jittering around 70% would issue a scale event every 15s sync forever, and each one would restart the 5-minute scale-down stabilization clock. The band is what makes the controller quiet at steady state.

The last row is a separate 200-replica Deployment, outside this HPA's `maxReplicas: 20`, and shows the cost of a fixed band at scale. At 200 replicas a 10% band is a 20-pod dead band on each side: at 76% the formula wants 218 Pods, 18 more than are running, and HPA still writes nothing. The cluster-wide flag cannot fix that without changing every other HPA, so set it per HPA (Stable since 1.37):

```yaml
behavior:
  scaleUp:
    tolerance: 0.02     # scale up once the ratio passes 1.02; 200 replicas at 76% -> 218
  scaleDown:
    tolerance: 0.1      # keep the default band for scale-down to avoid flapping
```

A tight scale-up band with a wide scale-down band reacts to load in one direction and stays quiet in the other.

Row four shows the two clamps landing on the same number by coincidence: the formula wants `ceil(10 x 2.0) = 20` and `maxReplicas` is also 20. If load kept climbing to 210%, the formula would ask for 30 and HPA would still stop at 20 — at which point pods run hot and `maxReplicas` is your real capacity limit, not the HPA.

#### What a CPU limit actually is: cgroup quota over period

The Deployment above deliberately omits a CPU limit. The reason is arithmetic in the kernel, not Kubernetes policy:

```
cgroup v2:  cpu.max = "<quota> <period>"

  quota_us = cpu_limit_in_cores x period_us       period_us = 100000  (100ms, the default)
```

**What this actually says.** "Every 100 milliseconds the container gets a fresh budget of CPU-microseconds; when it burns through the budget it is frozen until the next 100ms window starts."

| Symbol | What it is |
|--------|------------|
| `period_us` | The refill window, `100000` us = 100ms. Fixed by default |
| `quota_us` | CPU-microseconds allowed per window, summed over **all** threads |
| `cpu_limit` | Your `limits.cpu`, in cores (`500m` = 0.5 cores) |
| throttling | The freeze that happens when quota runs out mid-window |

**Walk one example.** Three limits, same 100ms period:

```
  limits.cpu     quota_us / period_us     meaning
    250m           25000 / 100000         25ms of CPU per 100ms window
    500m           50000 / 100000         50ms of CPU per 100ms window
    2 (2000m)     200000 / 100000         200ms of CPU per 100ms window -> 2 cores in parallel
```

The trap: a pod limited to `500m` running 4 worker threads burns its 50000us of quota in the first **12.5ms** of the window (4 threads x 12.5ms = 50ms of CPU time), then sits frozen for the remaining 87.5ms. Average utilization reports a comfortable 50%, while p99 latency picks up an ~87ms stall. That is why the config omits `limits.cpu` on the latency path and keeps only the memory cap — memory has no such time-slicing, it is a hard OOM-kill ceiling.

<!-- clip quota-used-up-then-wait -->

### Topology spread (HA across zones)

```yaml
topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: DoNotSchedule      # hard: no new Pod in a zone that is already 1 ahead
    labelSelector: {matchLabels: {app: web}}
  - maxSkew: 1
    topologyKey: kubernetes.io/hostname
    whenUnsatisfiable: ScheduleAnyway     # soft: prefer node spread
    labelSelector: {matchLabels: {app: web}}
```

### Taints/tolerations to dedicate nodes

```bash
kubectl taint nodes gpu-node-1 dedicated=gpu:NoSchedule   # repel everything by default
```

```yaml
# Only Pods that tolerate it (and request a GPU) land on the GPU node:
tolerations: [{key: dedicated, operator: Equal, value: gpu, effect: NoSchedule}]
nodeSelector: {nvidia.com/gpu.present: "true"}
```

### Karpenter (just-in-time, right-sized nodes)

```yaml
# Karpenter provisions nodes that fit pending Pods directly (no fixed node groups),
# blends spot+on-demand, and consolidates underused nodes.
apiVersion: karpenter.sh/v1
kind: NodePool
metadata: {name: general}
spec:
  template:
    spec:
      nodeClassRef: {group: karpenter.k8s.aws, kind: EC2NodeClass, name: default}
      requirements:
        - {key: karpenter.sh/capacity-type, operator: In, values: ["spot","on-demand"]}
        - {key: kubernetes.io/arch, operator: In, values: ["amd64","arm64"]}
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized   # pack workloads, remove waste
    consolidateAfter: 30s
```

### KEDA event-driven scale-to-zero

```yaml
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: {name: worker}
spec:
  scaleTargetRef: {name: worker}
  minReplicaCount: 0                # scale to ZERO when the queue is empty (cost!)
  maxReplicaCount: 50
  triggers:
    - type: aws-sqs-queue
      metadata: {queueURL: ..., queueLength: "20"}   # 1 replica per 20 messages
```

#### What `queueLength: 20` computes

```
desiredReplicas = clamp( ceil(backlog / queueLength), minReplicaCount, maxReplicaCount )
```

**Put simply.** "Give me one worker for every 20 messages waiting, never fewer than zero and never more than 50."

This is the same ratio shape as HPA — KEDA is in fact an HPA driving an external metric — with one difference that matters enormously for cost: `minReplicaCount: 0`. Since 1.37, plain HPA also accepts `minReplicas: 0` (`HPAScaleToZero`, Beta, on by default), but only with at least one Object or External metric, because a CPU or memory metric has no Pod to read at zero; the API server rejects a resource-only HPA at zero. KEDA still adds the scaler catalogue (SQS, Kafka, cron) and activation thresholds that decide when to wake from zero.

| Symbol | What it is |
|--------|------------|
| `backlog` | `ApproximateNumberOfMessages` polled from SQS |
| `queueLength: 20` | Target backlog **per replica**, not a total. Lower = more aggressive scaling |
| `ceil(...)` | Round up, so a single leftover message still gets a worker |
| `minReplicaCount: 0` | The scale-to-zero floor; KEDA's activation threshold decides when the first replica returns |
| `maxReplicaCount: 50` | Hard ceiling; caps effective throughput and downstream DB load |

**Walk one example.** Follow a queue through a burst and back to idle:

```
  backlog     ceil(backlog / 20)   after clamp[0,50]   note
      0               0                   0            scale to zero, cost = $0
     15               1                   1            a partial batch still gets a worker
     20               1                   1            exactly at target for one replica
     21               2                   2            crossing 20 adds a whole replica
    850              43                  43            burst; well under the ceiling
   1200              60                  50            CLAMPED - backlog keeps growing
```

The last row is the one to design around. At `maxReplicaCount: 50` and 20 messages per replica, the deepest backlog the pool holds at target is `50 x 20 = 1000` messages. Past that, the formula's answer is discarded and queue age starts climbing without any autoscaler event to alert on — so alert on **message age**, not replica count. Raising `maxReplicaCount` is only safe if whatever the workers write to can absorb 50 concurrent writers.

### In-place Pod resize (stable since 1.35)

Container CPU and memory `requests` and `limits` can be changed on a running Pod without recreating it. `spec.containers[*].resources` is the desired state and `status.containerStatuses[*].resources` is what the kubelet has actually configured. The change goes through the Pod's `resize` subresource, which needs `kubectl` 1.32 or later:

```bash
# raise CPU from 700m to 800m on a running Pod, no restart (CPU resizePolicy is NotRequired)
kubectl patch pod resize-demo --subresource resize --patch \
  '{"spec":{"containers":[{"name":"pause","resources":{"requests":{"cpu":"800m"},"limits":{"cpu":"800m"}}}]}}'
```

```yaml
resizePolicy:
- resourceName: cpu
  restartPolicy: NotRequired        # default: apply to the running container
- resourceName: memory
  restartPolicy: RestartContainer   # many runtimes cannot grow or shrink heap live
```

- **Restart behaviour is per resource.** Changing only CPU resizes in place; changing memory restarts that container (not the Pod) under `RestartContainer`; changing both restarts it. A Pod with `restartPolicy: Never` can set only `NotRequired`.
- **The kubelet reports progress in Pod conditions.** `PodResizePending` with reason `Infeasible` (cannot fit on this node, ever) or `Deferred` (cannot fit now, the kubelet retries when capacity frees up), and `PodResizeInProgress` while it is being applied. Deferred resizes are retried by Pod priority first, then Guaranteed before Burstable, then longest waiting. Scheduler-driven preemption to make room for a deferred resize is alpha in 1.37 behind `InPlacePodVerticalScalingSchedulerPreemption`.
- **The scheduler plans for the worst case.** While a resize is pending or incomplete, it uses the maximum of the desired, allocated and actual requests, so a Pod mid-resize can make a node look fuller than it is.
- **Limits.** Only CPU and memory. The QoS class set at creation cannot change (a Guaranteed Pod keeps `requests == limits` for both resources; a Burstable Pod cannot become Guaranteed). Requests and limits cannot be removed once set. Ephemeral containers cannot be resized; sidecars and running non-restartable init containers can. Windows Pods, Pods under the static CPU or Memory manager policies, and swap-backed memory resizes (unless the memory policy is `RestartContainer`) are excluded.
- **Memory decreases are best effort.** With a `NotRequired` memory policy the kubelet skips the decrease when current usage is above the new limit and leaves the resize in progress, but a usage spike right after the check can still OOM-kill the container.

This is what makes VPA's `InPlaceOrRecreate` mode useful, and it is also a manual tool: raise a database Pod's CPU during a backfill and lower it afterwards, with no failover.

### PodDisruptionBudget (survive drains)

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: {name: web}
spec:
  minAvailable: 2                   # during node drains/upgrades, keep >=2 web Pods up
  selector: {matchLabels: {app: web}}
# Without this, draining a node can evict ALL replicas at once -> outage during a routine upgrade.
```

#### The one subtraction a PDB performs

```
disruptionsAllowed = currentHealthy - minAvailable          (floored at 0)

  eviction API admits the request only while  disruptionsAllowed > 0
  percentage form:  minAvailable: "50%"  ->  ceil(0.50 x replicas)   (K8s rounds UP)
```

**The idea behind it.** "Count how many healthy pods I have above my stated floor; that number, and only that number, may be voluntarily evicted right now."

The subtlety worth internalizing is that a PDB never *stops* a drain — it makes the eviction API return 429 and forces `kubectl drain` to block and retry until pods rescheduled elsewhere restore `currentHealthy`. It converts a fast simultaneous eviction into a slow serialized one.

| Symbol | What it is |
|--------|------------|
| `currentHealthy` | Pods matching the selector that are Ready right now |
| `minAvailable: 2` | The floor you promise never to go below |
| `disruptionsAllowed` | The live budget, republished in `status` after every pod state change |
| voluntary disruption | Drains, evictions, Karpenter consolidation — the only things a PDB gates |
| involuntary disruption | Node crash, kernel OOM, spot reclaim — a PDB does **nothing** here |

**Walk one example.** A 3-replica Deployment with `minAvailable: 2` being drained node by node:

```
  step   currentHealthy   minAvailable   disruptionsAllowed   drain request
   1           3               2                 1            ADMITTED, pod evicted
   2           2               2                 0            BLOCKED, drain waits
   3           2 -> 3          2                 1            replacement Ready, ADMITTED again

  Same budget at other replica counts:   6 healthy -> 4 allowed    10 healthy -> 8 allowed
```

Step 2 is the whole point: in the case study below, the upgrade evicted 2 of 3 replicas at once and then the third, because with no PDB `disruptionsAllowed` is effectively unbounded. With the budget in place the drain simply takes longer and checkout never drops below 2 Ready pods.

Note the arithmetic trap at small replica counts. With `replicas: 3`, writing `minAvailable: "50%"` gives `ceil(0.50 x 3) = 2` — the same as `minAvailable: 2`, so `disruptionsAllowed` is 1 and the drain proceeds one pod at a time. `maxUnavailable: "50%"` is not the same rule: Kubernetes rounds it up too, so on 3 replicas it allows `ceil(0.50 x 3) = 2` evictions and leaves 1 Pod. At 2 replicas, `minAvailable: "50%"` needs 1 Pod and still allows 1 eviction, while the fixed `minAvailable: 2` puts `disruptionsAllowed` at 0 and **blocks drains forever**. A PDB with a floor at or above your replica count deadlocks every node upgrade in the cluster.

<!-- clip budget-at-zero-stalls-the-drain -->

---

## 7. Real-World Examples

- **Karpenter at scale (AWS)**: teams replace Cluster Autoscaler + fixed ASGs with Karpenter to get right-sized, spot-heavy nodes provisioned in seconds and aggressive consolidation — often cutting compute cost 30–50%.
- **KEDA for queue workers**: scale-to-zero workers wake on SQS/Kafka backlog, so idle queues cost nothing and spikes scale to dozens of consumers (see [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md)).
- **Topology spread for HA**: spreading replicas one-per-AZ means a single AZ outage degrades capacity by ~1/3 rather than taking the service down.
- **GPU node pools** tainted `nvidia.com/gpu` so only ML workloads (which tolerate the taint and request GPUs) schedule on expensive accelerators.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| CPU limit | Set (predictable cap) | Omit (no throttling) | Latency-sensitive services often omit |
| Node autoscaler | Cluster Autoscaler (node groups) | Karpenter (just-in-time) | Cost/flexibility vs breadth of cloud support |
| Scaling signal | CPU (simple) | Custom/external (accurate) | Does CPU reflect real load? |
| Spot usage | Heavy spot (cheap) | On-demand (reliable) | Cost vs interruption tolerance |
| VPA + HPA | Separate metrics | Conflict on same metric | Don't scale replicas and requests on the same signal |
| Spread | Hard (DoNotSchedule) | Soft (ScheduleAnyway) | Strict HA vs schedulability |

---

## 9. When to Use / When NOT to Use

**Tune scheduling/autoscaling when:** running cost-sensitive or bursty workloads, multi-AZ HA requirements, mixed node types (GPU/spot/ARM), or large clusters where bin-packing efficiency matters.

**Keep defaults when:** small steady workloads — set sane requests/limits, an HPA with CPU, and topology spread, and don't over-engineer. Avoid combining VPA and HPA on the same metric; avoid CPU limits on latency-critical paths; don't run everything on spot without interruption handling.

---

## 10. Common Pitfalls

**Pitfall 1 — No requests, or copy-pasted requests, breaking the scheduler and HPA.**

```yaml
# BROKEN: no resource requests. Scheduler treats the Pod as ~free -> over-packs nodes ->
# real usage causes contention/OOM; and HPA can't compute CPU% -> never scales.
containers:
  - name: web
    image: web:1.0
    # (no resources)
```

```yaml
# FIX: set requests near real usage (measure with VPA recommendations / metrics).
    resources:
      requests: {cpu: 250m, memory: 256Mi}     # enables correct packing + HPA utilization
      limits:   {memory: 512Mi}
```

**Pitfall 2 — All replicas on one node; node dies; full outage.** Without anti-affinity/topology spread, the scheduler may pack all 3 replicas onto one roomy node. FIX: `topologySpreadConstraints` across zones and hostnames so a single node/AZ loss can't take the whole service down.

**Pitfall 3 — No PodDisruptionBudget during cluster upgrades.** A routine node drain evicts every replica simultaneously, causing an outage mid-upgrade.

```yaml
# FIX: a PDB bounds voluntary disruptions.
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: {name: web}
spec: {minAvailable: 2, selector: {matchLabels: {app: web}}}
# Now `kubectl drain` evicts only down to the budget, never below 2 ready Pods.
```

<!-- clip drain-takes-the-last-replica -->

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| metrics-server | CPU/memory metrics for HPA/`kubectl top` |
| HPA (autoscaling/v2) | Replica autoscaling on metrics |
| VPA | Request/limit right-sizing recommendations |
| Cluster Autoscaler | Node scaling within node groups |
| Karpenter | Just-in-time, right-sized node provisioning |
| KEDA | Event-driven + scale-to-zero |
| Prometheus Adapter | Custom/external metrics for HPA |
| Goldilocks | Surfaces VPA recommendations as dashboards |
| `kubectl describe node` | allocatable vs requested, taints |
| Kubernetes DRA (`resource.k8s.io`) | Dynamic Resource Allocation: claims-based device allocation (GPU, FPGA, SR-IOV NICs) through vendor kubelet plugins |
| Kueue / Volcano | Job queueing, quotas, fair-share, gang scheduling |
| Kubernetes `Workload` API / `PodGroup` | Native, Beta (off by default), quota-free gang scheduling primitive |

---

## 12. Interview Questions with Answers

**Q: How does the scheduler decide where a Pod goes?**
**Short:** It filters nodes for feasibility on requests, taints, and affinity, then scores the feasible ones and binds the Pod to the highest-scoring node.
Two phases: filtering (which nodes are feasible — enough allocatable resources for the Pod's *requests*, taints tolerated, node affinity/selectors and topology constraints satisfied) and scoring (rank feasible nodes by resource balance, spread, and affinity preferences). It binds the Pod to the highest-scoring node by setting `nodeName`; the kubelet then starts it. If no node is feasible, the Pod stays Pending and may trigger node autoscaling.

**Q: Why are requests the most important resource setting?**
**Short:** The scheduler bin-packs on requests, not actual usage, so under-requesting causes contention while over-requesting wastes money, and requests also drive QoS and HPA.
The scheduler bin-packs based on requests, not actual usage. Under-request and nodes look empty, so it over-packs and real usage causes contention/OOM/throttling; over-request and nodes look full while idle, wasting money. Requests also determine QoS class and HPA's CPU-utilization denominator. Setting them close to measured real usage is the single highest-leverage tuning decision.

**Q: Explain QoS classes and their effect.**
**Short:** Guaranteed Pods (requests equal limits) are evicted last under memory pressure, Burstable are in the middle, and BestEffort are evicted first.
Guaranteed (requests==limits for all containers) Pods are evicted last under node memory pressure; Burstable (requests<limits) are in the middle; BestEffort (no requests/limits) are evicted first. QoS controls the kubelet's eviction order and `oom_score_adj`, so latency-critical Pods should be Guaranteed to be the least likely to be killed when a node is squeezed.

**Q: HPA vs VPA vs Cluster Autoscaler — what does each scale?**
**Short:** HPA scales replica count, VPA right-sizes a Pod's own requests and limits, and Cluster Autoscaler or Karpenter add or remove nodes to fit the Pods.
HPA scales the number of Pod replicas based on CPU/memory/custom metrics. VPA adjusts a Pod's requests/limits (right-sizing), applying them to running Pods via in-place resize where the change allows and evicting only when it doesn't. Cluster Autoscaler (and Karpenter) add/remove nodes when Pods can't schedule or nodes are underused. They compose: HPA adds Pods, the node autoscaler adds nodes to hold them. Don't run HPA and VPA on the same metric — they fight.

**Q: How does HPA actually compute the desired replica count?**
**Short:** It computes `ceil(currentReplicas * (currentMetricValue / targetMetricValue))`, where CPU utilization is a percentage of requested CPU, so requests must be set.
`desiredReplicas = ceil(currentReplicas * (currentMetricValue / targetMetricValue))`. For CPU utilization, the metric is a percentage of the *requested* CPU averaged across Pods — which is why CPU requests must be set or HPA can't compute it. The controller syncs ~every 15s and applies a stabilization window (default 5min on scale-down) to avoid flapping.

**Q: Why can't a CPU-only HPA scale to zero, even on Kubernetes 1.37?**
**Short:** CPU and memory metrics come from running Pods, so at zero replicas there is no reading to trigger a scale-up; the API server rejects `minReplicas: 0` on a resource-only HPA.
The HPA formula multiplies `currentReplicas` by the ratio of observed to target metric, and a CPU or memory reading is an average over the target's running Pods. At zero Pods there is nothing to average, so no reading could ever say "scale up", and the workload would stay at zero forever. That is why `HPAScaleToZero` (Beta and on by default in 1.37) accepts `minReplicas: 0` only when the HPA has at least one Object or External metric, such as queue length, that exists while no worker runs; the API server rejects an HPA with `minReplicas: 0` and only resource metrics. The controller then records `ScaledToZero=True` so it can tell its own zero from a manual pause, which it leaves alone.

**Q: What are taints and tolerations, and a use case?**
**Short:** A taint repels Pods lacking a matching toleration, letting you dedicate nodes — like tainting GPU nodes so only GPU workloads with the toleration land there.
A taint on a node repels Pods that don't explicitly tolerate it; a matching toleration on a Pod lets it schedule there. Use them to dedicate nodes: taint GPU nodes `nvidia.com/gpu:NoSchedule` so only GPU workloads (which add the toleration) land there, keeping expensive accelerators free of general Pods. Effects: `NoSchedule`, `PreferNoSchedule`, `NoExecute` (also evicts existing Pods).

**Q: How do you ensure replicas survive a node or AZ failure?**
**Short:** Spread replicas across zones and hostnames with topology spread constraints or Pod anti-affinity, so an AZ loss degrades capacity by roughly its share only.
Use `topologySpreadConstraints` (and/or Pod anti-affinity) to spread replicas across `topology.kubernetes.io/zone` and `kubernetes.io/hostname`, so no single node or AZ holds too many. With `maxSkew: 1` across zones, an AZ loss degrades capacity by roughly its share rather than taking the service down. Pair with a PodDisruptionBudget to protect against voluntary disruptions.

**Q: What is a PodDisruptionBudget and when is it essential?**
**Short:** A PDB limits how many Pods can be voluntarily disrupted at once, preventing a node drain from evicting all replicas simultaneously during upgrades.
A PDB limits how many Pods of a set can be *voluntarily* disrupted at once (`minAvailable`/`maxUnavailable`). It's essential during node drains (cluster upgrades, autoscaler scale-down): without it, draining a node can evict all replicas simultaneously and cause an outage during a routine operation. With `minAvailable: 2`, drains block until they can proceed without dropping below 2 ready Pods.

**Q: Cluster Autoscaler vs Karpenter?**
**Short:** Cluster Autoscaler scales predefined node groups based on unschedulable Pods, while Karpenter provisions nodes just-in-time per pending Pod without node groups.
Cluster Autoscaler scales predefined node groups (ASGs) up/down based on unschedulable Pods and underutilization — simple but constrained to the instance types you pre-defined. Karpenter provisions nodes just-in-time, choosing instance types/sizes that best fit pending Pods directly (no node groups), blends spot/on-demand, and aggressively consolidates — typically faster scale-up and lower cost. Karpenter's core lives in `kubernetes-sigs/karpenter` with per-cloud providers layered on top, and its `karpenter.sh/v1` API is stable; Cluster Autoscaler's advantage is breadth, since it ships providers for far more clouds and on-prem platforms.

**Q: What does KEDA add over HPA?**
**Short:** KEDA adds ready-made scalers for queue depth, Kafka lag and cron plus activation thresholds, and drives an HPA underneath; HPA alone can reach zero only on Object or External metrics.
KEDA enables event-driven scaling on sources HPA can't read without a metrics adapter: queue depth (SQS/RabbitMQ), Kafka consumer lag, cron schedules, Prometheus queries. Under the hood KEDA drives an HPA, translating external triggers into scaling decisions. Since Kubernetes 1.37, HPA itself can scale to zero (`HPAScaleToZero`, Beta, on by default) when it has at least one Object or External metric; a resource-only HPA at `minReplicas: 0` is rejected, and a `ScaledToZero` condition separates an HPA-set zero from a manual pause. Either way, Services do not buffer requests at zero replicas, so HTTP workloads need a buffering layer such as the KEDA HTTP add-on or Knative's activator.

**Q: Why might you omit CPU limits but keep memory limits?**
**Short:** A CPU limit causes CFS throttling that spikes tail latency even with spare node CPU, while a memory limit is kept because exceeding it triggers an OOM kill.
A CPU limit causes CFS throttling: once a Pod uses its quota within a 100ms period, it's paused, spiking tail latency even when the node has spare CPU. For latency-sensitive services, omitting the CPU limit (keeping the request for scheduling) lets the Pod burst into idle CPU. Memory limits are kept because exceeding memory triggers an OOM kill, and unbounded memory growth can take down a node.

**Q: A Pod is stuck Pending. How do you diagnose it?**
**Short:** `kubectl describe pod` shows the scheduler's exact reason — insufficient resources, an untolerated taint, a failed affinity rule, or a topology spread violation.
`kubectl describe pod` shows the scheduler's reason: "Insufficient cpu/memory" (no node has enough requested capacity → node autoscaler should add one, or requests are too high), "node(s) had taint … that the pod didn't tolerate", "didn't match node affinity/selector", "had volume node affinity conflict" (zonal volume mismatch), or "didn't match pod topology spread constraints". The event message points directly at which constraint can't be satisfied.

**Q: How does VPA differ mechanically from HPA, and why shouldn't they scale the same metric on the same workload?**
**Short:** VPA rewrites a Pod's own requests and limits from observed usage rather than changing replica count, and pairing it with HPA on the same metric makes both scalers fight.
VPA right-sizes a Pod's requests/limits from observed historical usage and rewrites those numbers on the Pod itself, unlike HPA which just changes replica count. With `updateMode: InPlaceOrRecreate` the updater resizes a running Pod in place — per-container in-place Pod vertical scaling reached GA in 1.35 and is on by default — and only evicts when the change cannot be applied in place (a memory limit decrease below current usage is skipped rather than applied, and a resize never changes a Pod's QoS class); `updateMode: Recreate` always evicts. Note that a container whose `resizePolicy` for memory is `RestartContainer` restarts in place — the Pod itself is not rescheduled. Don't conflate this with pod-level resources (`spec.resources`, Beta since 1.34), a separate feature that lets a Pod's containers share one aggregate CPU/memory budget instead of each declaring its own; in-place vertical scaling of that aggregate budget is its own feature, `InPlacePodLevelResourcesVerticalScaling`, which only reached Beta in 1.36. If both HPA and VPA watch CPU on the same Deployment, they fight: VPA shrinks or grows the request while HPA is simultaneously computing utilization against that same moving target, producing scaling decisions that thrash instead of converging. The fix is to split responsibility — let VPA right-size CPU/memory requests while HPA scales on a different signal such as requests-per-second or queue depth, or run VPA in `Off` (recommendation-only) mode and apply its suggestions manually. Even with in-place resize, a VPA update can still fall back to eviction, so avoid tight VPA update loops on latency-sensitive or stateful workloads.

**Q: What's the difference between a hard (`DoNotSchedule`) and soft (`ScheduleAnyway`) topology spread constraint?**
**Short:** `DoNotSchedule` blocks placement outright once the configured skew would be exceeded, while `ScheduleAnyway` places the Pod anyway and only prefers better balance.
`DoNotSchedule` blocks placement outright once the configured skew would be exceeded, while `ScheduleAnyway` places the Pod anyway and only prefers a more balanced node. In the module's example, the zone-level constraint uses `DoNotSchedule` with `maxSkew: 1` so the scheduler never places a Pod in a zone where it would make that zone lead the least-loaded zone by more than one Pod; the risk is a Pod stuck Pending if no zone has room. The check runs only at placement: a scale-down or a node loss can leave the zones uneven, and no Pod moves to repair it. The hostname-level constraint uses `ScheduleAnyway` so node-level balance is a preference, not a hard requirement, keeping Pods schedulable even when perfect balance isn't achievable. Use `DoNotSchedule` where the availability guarantee (cross-zone HA) matters more than schedulability, and `ScheduleAnyway` where running slightly unbalanced beats leaving a Pod Pending.

**Q: How do node affinity and Pod anti-affinity differ as placement controls?**
**Short:** Node affinity matches a Pod against node labels, while Pod anti-affinity constrains placement relative to other Pods, such as never co-locating replicas.
Node affinity constrains which nodes a Pod can land on based on node labels, while Pod anti-affinity constrains placement relative to other Pods, not nodes. Node affinity (and the simpler `nodeSelector`) is a Pod-to-node match — pin to GPU nodes or a specific AZ using node labels — while Pod anti-affinity is a Pod-to-Pod rule that keeps replicas of the same app off the same node or zone, achieving something similar to topology spread constraints but expressed as required/preferred rules against label selectors instead of a numeric skew. Both are evaluated during the scheduler's filter phase alongside taints and resource requests, so a Pod can sit Pending from a failed affinity rule even when plenty of raw CPU and memory is available. Reach for topology spread constraints for even distribution across many replicas, and reserve Pod anti-affinity for specific pairwise rules like never co-locating a primary and its replica.

**Q: In the case study, why did over-requested resources double the node count even though real CPU utilization was only about 30%?**
**Short:** The scheduler bin-packed nodes on requests three to four times larger than real usage, so Cluster Autoscaler kept adding nodes the Pods didn't actually need.
The Deployment requested a full CPU and 2Gi of memory per Pod while actually using roughly 250m CPU and 600Mi, so the scheduler packed nodes as if they were nearly full when they were mostly idle. Because the scheduler bin-packs on requests rather than actual usage, each 1-CPU/2Gi request looked three to four times bigger than what the Pod really consumed, so Cluster Autoscaler kept launching new nodes to fit Pods that appeared to need far more than they did, roughly doubling the fleet to about 80 nodes for flat traffic. Right-sizing requests to measured usage (300m CPU / 768Mi) and switching to Karpenter's consolidation cut the fleet to about 40 nodes and raised average utilization from ~30% to ~60%, taking monthly compute cost from 2x baseline down to roughly 1.05x. Always validate requests against VPA-recommended or profiled real usage before trusting the autoscaler's node count to reflect actual demand.

**Q: How does Dynamic Resource Allocation (DRA) change how you request a GPU, compared to the old `nvidia.com/gpu: 1` extended-resource count?**
**Short:** DRA replaces an opaque integer count with a `ResourceClaim` matched against real device attributes via a `DeviceClass`, so requests can express memory, topology, and sharing.
An extended resource is just an integer the scheduler subtracts from node allocatable — it can say "this node has 2 GPUs left" but not which GPUs, how much memory they have, or whether two Pods can share one safely. DRA replaces that with a claims model: a `DeviceClass` defines a device category with CEL selection criteria, a Pod requests one via a `ResourceClaim` (usually generated per-Pod from a `ResourceClaimTemplate`), and the scheduler matches the claim against `ResourceSlice` objects that the device driver publishes per node, writing the winning devices into the claim's status as it binds the Pod. That lets a claim say "an NVIDIA GPU with at least 40GB," filter on NVLink topology, or request a fractional partition of a device — none of which an extended-resource count can express. Reach for DRA instead of extended resources whenever device selection depends on more than a bare count, which for GPU-serving workloads is nearly always.

**Q: How do you give a running Pod more CPU without restarting it, and what can still force a restart or block the change?**
**Short:** Patch the Pod's `resize` subresource; CPU resizes in place by default, a memory change restarts the container when its `resizePolicy` is `RestartContainer`, and a node without room leaves the resize Deferred.
In-place Pod resize (stable since 1.35) changes `requests` and `limits` on a live Pod through `kubectl patch pod NAME --subresource resize`, which needs `kubectl` 1.32 or later. Each resource has a `resizePolicy`: `NotRequired` (the default) applies the change to the running container, and `RestartContainer` restarts that container (not the Pod), which is the right setting for memory because many runtimes cannot resize their heap live. Changing CPU alone is in place, memory alone restarts, and both together restart. The kubelet reports `PodResizePending` (`Infeasible` if the node can never fit it, `Deferred` if it cannot fit yet and will be retried) or `PodResizeInProgress`. The QoS class fixed at creation cannot change, requests and limits cannot be removed, Windows Pods and Pods under static CPU or Memory manager policies cannot resize, and a memory decrease below current usage is skipped. Use it for CPU bursts on stateful Pods, and plan a restart window for memory changes.

---

## 13. Best Practices

- Set **requests near measured usage** (use VPA recommendations/Goldilocks); they drive packing, QoS, and HPA.
- Keep **memory limits**; be cautious with **CPU limits** on latency-sensitive Pods.
- **Spread replicas** across zones and nodes with topology spread constraints; add **PodDisruptionBudgets**.
- Use **HPA** with a stabilization window to avoid flapping; pick a metric that reflects real load.
- Adopt **Karpenter** for cost-efficient, right-sized nodes; blend spot with interruption handling.
- Use **KEDA scale-to-zero** for bursty/queue workloads to eliminate idle cost.
- **Dedicate special nodes** (GPU/spot) with taints; don't let general Pods squat on them.
- Never run **VPA and HPA on the same metric**.

---

## 14. Case Study

### Scenario: Cloud bill doubled and a routine upgrade caused an outage

A platform team's EKS bill jumps 2x over a quarter while traffic is flat, and a routine Kubernetes version upgrade (which drains nodes) caused a 4-minute outage of the checkout service.

**Two problems, one root cause: bad resource hygiene + no disruption protection.**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph COST["Cost: bad resource hygiene"]
        direction LR
        C1["Copy-pasted requests<br/>cpu 1, mem 2Gi<br/>regardless of real use"] --> C2["Nodes look full<br/>at ~30% real utilization"]
        C2 --> C3["Cluster Autoscaler<br/>keeps adding nodes"]
        C3 --> C4(["2x the nodes<br/>needed"])
    end
    subgraph OUTAGE["Outage: no disruption protection"]
        direction LR
        O1["checkout: 3 replicas<br/>no PDB, no topology spread"] --> O2["Upgrade drains node<br/>holding 2 of 3 replicas"]
        O2 --> O3["Then drains the<br/>3rd replica's node"]
        O3 --> O4(["0 ready replicas<br/>checkout down 4 min"])
    end

    class C1 req
    class O1 base
    class C2,C3,O2,O3 mathOp
    class C4,O4 lossN
```

```yaml
# BROKEN: over-requested, no spread, no PDB.
spec:
  replicas: 3
  template:
    spec:
      containers:
        - name: checkout
          resources: {requests: {cpu: "1", memory: 2Gi}, limits: {cpu: "1", memory: 2Gi}}  # uses ~250m/600Mi
      # no topologySpreadConstraints, no PDB
```

```yaml
# FIX: right-size requests (VPA-informed), spread across AZs, protect with a PDB,
# and switch node scaling to Karpenter for right-sized, consolidating nodes.
spec:
  replicas: 3
  template:
    spec:
      containers:
        - name: checkout
          resources:
            requests: {cpu: 300m, memory: 768Mi}   # measured headroom over real usage
            limits:   {memory: 1Gi}                 # memory cap; no CPU limit (latency)
      topologySpreadConstraints:
        - {maxSkew: 1, topologyKey: topology.kubernetes.io/zone, whenUnsatisfiable: DoNotSchedule, labelSelector: {matchLabels: {app: checkout}}}
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: {name: checkout}
spec: {minAvailable: 2, selector: {matchLabels: {app: checkout}}}
```

**Outcome metrics:**

| Metric | Before | After |
|--------|--------|-------|
| Node count (flat traffic) | ~80 | ~40 |
| Avg node CPU utilization | ~30% | ~60% |
| Monthly compute cost | 2x baseline | ~1.05x baseline |
| Upgrade-time outage | 4 min | 0 (PDB held 2 replicas; drains waited) |

Karpenter consolidation plus honest requests halved the fleet; the PDB + topology spread made node drains non-disruptive.

### Where the 80-to-40 node count comes from

```
podsPerNode  = min over each resource of  floor( nodeAllocatable / podRequest )
nodeCount    = ceil( totalPods / podsPerNode )
realNodeUtil = podsPerNode x actualUsage / nodeAllocatable
```

**Stated plainly.** "A node holds as many pods as its *tightest* resource allows, and the scheduler measures that against what you asked for, never against what you use."

The `min over each resource` is the part everyone drops. Nodes do not fill up gradually — one dimension binds first and the rest of the node is stranded, invisible, paid for.

| Symbol | What it is |
|--------|------------|
| `nodeAllocatable` | Capacity left after kubelet/system reserves. `8000m` CPU / `32Gi` on an 8-vCPU node |
| `podRequest` | `requests`, the *only* number the scheduler reads |
| `actualUsage` | What the container really burns — `~250m` / `~600Mi` here |
| `min over resources` | CPU or memory, whichever runs out first, is the binding dimension |
| `podsPerNode` | Bin-packing density. Halve the requests and you roughly double this |

**Walk one example.** Same 8-vCPU / 32Gi node, before and after right-sizing:

```
                     BROKEN (cpu 1, mem 2Gi)      FIXED (cpu 300m, mem 768Mi)
  by CPU     floor(8000 / 1000)  =  8 pods    floor(8000 / 300)   = 26 pods
  by memory  floor(32768 / 2048) = 16 pods    floor(32768 / 768)  = 42 pods
  binding    CPU  ->  8 pods/node             CPU  ->  26 pods/node

  real CPU on a full node:
     8 pods x 250m =  2000m of 8000m  =  25%   <- 6000m stranded, billed, idle
    26 pods x 250m =  6500m of 8000m  =  81%
```

<!-- clip requests-fill-the-node-while-cpu-sits-idle -->

CPU binds in both columns, so CPU requests alone set the density: dropping `1000m` to `300m` is a `3.33x` request cut. The fleet only shrank `80 / 40 = 2.0x`, and average utilization rose exactly in step, `60 / 30 = 2.0x` — the same real work packed twice as densely needs half the nodes, which is the consistency check that tells you the numbers are real. The realized `2.0x` lands below the `3.33x` CPU ratio and the `2048 / 768 = 2.67x` memory ratio because DaemonSets and kubelet reserves take a fixed bite out of every node, pods do not divide evenly into node shapes, and topology spread forces some nodes to stay partly empty to keep one replica per AZ. Treat the request ratio as the ceiling on savings, never the forecast.

**Discussion questions:**
1. Why did over-requesting double the node count even though real utilization was 30%? (Scheduler packs on requests, not usage.)
2. How does a PDB interact with `kubectl drain` to prevent the outage?
3. What's the risk of setting requests *too* tight after right-sizing, and how does VPA help calibrate? (Throttling/OOM under spikes; VPA recommends from observed peaks.)

---

**Cross-references:** [capacity_and_quota_management](../capacity_and_quota_management/capacity_and_quota_management.md) (ResourceQuota, PriorityClass, headroom, cloud quotas), [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) (requests/limits/QoS, PDB), [linux_and_os_fundamentals](../linux_and_os_fundamentals/linux_and_os_fundamentals.md) (cgroup throttling/OOM behind limits), [cloud_cost_optimization_finops](../cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) (spot, rightsizing, consolidation), [kubernetes_storage_and_state](../kubernetes_storage_and_state/kubernetes_storage_and_state.md) (volume topology constraints), [`case_studies/cross_cutting/kubernetes_production_hardening.md`](../case_studies/cross_cutting/kubernetes_production_hardening.md).
