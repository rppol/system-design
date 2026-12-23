# Kubernetes Architecture

> Phase 2 — Containers & Kubernetes · Difficulty: Advanced

> **Version anchor (2026-12-22).** **Kubernetes v1.38** (1.38.0, 2026-12-16) is current; **v1.37 "Garhwal"** (2026-08-26, latest patch 1.37.4) is the prior minor. `flowcontrol.apiserver.k8s.io/v1beta3` (API Priority and Fairness) **stopped being served in v1.32** — `flowcontrol.apiserver.k8s.io/v1` has been stable since v1.29, so every FlowSchema/PriorityLevelConfiguration example below uses `v1`. **etcd 3.7** is the current release line (latest patch v3.7.5, 2026-12-16); 3.5 and 3.6 remain in support, 3.4 reached end of support 2026-06-01. The upgrade facts in §6 (EKS 15-minute drain limit, extended support at $0.60 per cluster-hour) were checked against AWS documentation on 2026-11-25. The admission plugin list and the aggregation flags in §6 come from the 1.38 documentation. Every version-tagged claim on this page is checked against these anchors.

Kubernetes is the de-facto container orchestrator and the single most-tested DevOps interview topic. Its genius is one idea applied everywhere: **declare desired state; controllers continuously reconcile reality toward it.** Understanding the control plane (API server, etcd, scheduler, controller-manager) and node components (kubelet, kube-proxy) — and how they communicate only through the API server — explains nearly every Kubernetes behavior and failure mode.

---

## 1. Concept Overview

A Kubernetes cluster has two planes:

**Control plane** (the brain):
- **kube-apiserver** — the only component that talks to etcd; the front door for all reads/writes; validates, authenticates, authorizes, and admits every request.
- **etcd** — the distributed key-value store holding *all* cluster state (the single source of truth). Raft-based, strongly consistent.
- **kube-scheduler** — watches for unscheduled pods and binds each to a node based on resources, affinity, taints.
- **kube-controller-manager** — runs the control loops (Deployment, ReplicaSet, Node, Job controllers, etc.) that drive actual → desired.
- **cloud-controller-manager** — integrates with the cloud (provisions LBs, attaches volumes, manages node lifecycle).

**Node/data plane** (the muscle, on every worker):
- **kubelet** — the node agent; ensures the containers described in PodSpecs are running and healthy; talks CRI to the runtime.
- **kube-proxy** — programs node networking (iptables/nftables/eBPF) so Service virtual IPs route to pod IPs.
- **container runtime** — containerd/CRI-O (see [container_runtimes_and_oci](../container_runtimes_and_oci/container_runtimes_and_oci.md)).

Everything communicates through the API server — components **never** talk to each other directly. This hub-and-spoke design is why the API server is both the most critical and most load-bearing component.

---

## 2. Intuition

> **One-line analogy**: Kubernetes is a thermostat for your applications. You set the target ("I want 3 replicas of this app"); independent controllers constantly compare the current temperature (2 running) to the target and act (start 1 more), forever. Nobody issues imperative "start a container" commands — you change the setpoint and the system converges.

**Mental model**: The cluster is a set of independent reconciliation loops, all reading from and writing to one shared database (etcd) via one gatekeeper (the API server). Each controller watches for objects of interest, computes the difference between desired (`spec`) and observed (`status`), and takes one step to close the gap, then repeats. The system is **level-triggered**, not edge-triggered: it cares about the current state, not the event that caused it — which is why it self-heals after missed events, restarts, and partial failures.

**Why it matters**: Almost every Kubernetes question — "what happens when I `kubectl apply`?", "why did my pod reschedule?", "why is the cluster slow?" — is answered by tracing the reconciliation loops and the API-server-as-hub. Operational failures (etcd full, API server overloaded, a controller wedged) all map to this architecture.

**Key insight**: Desired state lives in `spec`; observed state in `status`; controllers exist solely to make `status` match `spec`. Once you internalize "everything is a controller reconciling spec→status through the API server," Kubernetes stops being magic.

---

## 3. Core Principles

1. **Declarative, not imperative.** You declare desired state; controllers reconcile. `kubectl apply`, not `kubectl run` scripts.
2. **Level-triggered reconciliation.** Controllers act on current state, not on events — so they recover from missed events and crashes.
3. **The API server is the sole hub.** All components read/write state through it; only it touches etcd.
4. **etcd is the single source of truth.** Lose etcd (without backup) and you lose the cluster's state.
5. **Controllers are independent loops.** Watch → diff → act → repeat, each owning one resource type.
6. **Everything is an API object.** Pods, Services, even cluster config are REST resources with `spec`/`status`.

---

## 4. Types / Architectures / Strategies

### Control-plane topologies

| Topology | etcd | API servers | Use |
|----------|------|-------------|-----|
| Single control plane | 1 | 1 | Dev/test only (SPOF) |
| Stacked HA | 3 (co-located w/ control plane) | 3 (behind LB) | Standard self-managed HA |
| External etcd HA | 3+ (dedicated nodes) | 3 | Large clusters, etcd isolation |
| Managed (EKS/GKE/AKS) | Cloud-operated | Cloud-operated | Most production — cloud owns the control plane |

etcd uses Raft, so it needs an **odd number** (3 or 5) for quorum: 3 tolerates 1 failure, 5 tolerates 2. An even number adds no fault tolerance: 4 members need 3 for a majority, so they survive one failure, the same as 3 members.

#### The quorum arithmetic behind "always odd"

```
quorum        = floor(N / 2) + 1        (a strict majority of ALL members, not of survivors)
faultsTolerated = N - quorum
```

**Read it like this.** "Any decision needs more than half the members to agree, so the number you can afford to lose is whatever is left over once you have set that majority aside."

The reason a strict majority is required — rather than, say, any two nodes — is that two majorities of the same cluster must always share at least one member. That overlap is what makes it impossible for two halves of a partitioned cluster to both elect a leader and both accept writes.

<!-- clip old-leader-without-majority -->

| Symbol | What it is |
|--------|------------|
| `N` | Total configured etcd members, including ones currently down |
| `floor(N/2) + 1` | Strict majority — the smallest set that cannot coexist with a rival set |
| `faultsTolerated` | Members that may fail while the cluster still accepts writes |
| split-brain | Two leaders accepting conflicting writes. Impossible when every majority overlaps |
| quorum loss | Fewer than `quorum` members alive; etcd accepts **no writes**, and its default (linearizable) reads fail too |

**Walk one example.** Odd and even sizes side by side, which is where the rule earns its keep:

```
   N    quorum = floor(N/2)+1    faultsTolerated = N - quorum
   1            1                        0
   2            2                        0     <- 2x the cost of N=1, same tolerance
   3            2                        1     <- standard HA
   4            3                        1     <- one node more than N=3, SAME tolerance
   5            3                        2     <- large clusters
   6            4                        2     <- again no gain over N=5
   7            4                        3
```

Look at the `N=3` and `N=4` rows. Adding a fourth member raises quorum from 2 to 3, so you still tolerate exactly one failure — you have bought an extra machine, an extra fsync participant on every write, and zero additional resilience. Even sizes are strictly worse, never merely neutral, which is why the guidance is a hard "odd only" rather than a preference.

Note also what `faultsTolerated` does *not* mean. At `N=3` losing two members does not give you a degraded single-node cluster; `quorum = 2` is unreachable, so etcd refuses all writes and all default reads, and the entire control plane freezes. The NOSPACE alarm in Section 6 also stops writes, but it still allows reads.

### Key controllers

| Controller | Reconciles |
|-----------|-----------|
| Deployment | ReplicaSets (rollouts, rollbacks) |
| ReplicaSet | Pod count = desired replicas |
| Node | Node health, marks NotReady, evicts |
| Job/CronJob | Run-to-completion / scheduled pods |
| Endpoint(Slice) | Service → pod IP mappings |
| StatefulSet/DaemonSet | Stable identity / one-per-node pods |

---

## 5. Architecture Diagrams

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    kubectl(["kubectl<br/>(users)"])

    subgraph CP["Control Plane (hub-and-spoke)"]
        direction LR
        apiserver("kube-apiserver<br/>(the ONLY hub)")
        subgraph CTL["Schedulers and controllers"]
            scheduler("kube-scheduler")
            ctrlmgr("controller-manager")
            cloudctrl("cloud-controller-mgr")
        end
        etcd[("etcd<br/>Raft · 3 or 5 nodes")]

        CTL -.->|"watch"| apiserver
        apiserver -->|"only writer"| etcd
    end

    subgraph WN["Worker Node (data plane)"]
        direction LR
        kubelet("kubelet")
        containerd("containerd")
        runc("runc")
        pods(["pods"])
        kubeproxy("kube-proxy")
        netrules{"iptables / nftables / eBPF"}

        kubelet -->|"CRI"| containerd --> runc --> pods
        kubeproxy --> netrules
        netrules -.->|"Service VIP to<br/>pod IPs"| pods
    end

    kubectl --> apiserver
    kubelet -->|"reports status /<br/>watches PodSpecs"| apiserver

    class kubectl io
    class apiserver mathOp
    class scheduler,ctrlmgr,cloudctrl req
    class etcd base
    class kubelet,containerd,runc,pods train
    class kubeproxy mathOp
    class netrules mathOp
```

*The API server is the only hub: kubectl and the kubelet send requests into it, the scheduler and both controller-managers watch it and write their changes back through it, and it alone is allowed to write etcd. On the worker node, the kubelet drives the CRI chain to start containers while kube-proxy programs the network rules that route a Service's virtual IP to live pod IPs.*

```mermaid
sequenceDiagram
    participant kubectl
    participant api as API<br/>server
    participant etcd
    participant dc as Deployment<br/>controller
    participant rsc as ReplicaSet<br/>controller
    participant sched as Scheduler
    participant kubelet
    participant eps as EndpointSlice<br/>controller

    kubectl->>api: 1. POST deploy.yaml (replicas=3)
    Note right of api: authn → authz (RBAC)<br/>→ mutate → check schema<br/>→ validating admission
    api->>etcd: 2. write Deployment object
    etcd-->>api: 201 Created
    dc->>api: 3. watch: new Deployment
    dc->>api: create ReplicaSet
    rsc->>api: 4. watch: desired=3, actual=0
    rsc->>api: create 3 Pods (Pending)
    sched->>api: 5. watch: unscheduled Pods
    sched->>api: bind Pod to node (nodeName)
    kubelet->>api: 6. watch: Pod bound to this node
    kubelet->>kubelet: CRI starts<br/>container
    kubelet->>api: 7. update status Running/Ready
    eps->>api: watch: add pod IP to Service
    Note over kubectl,eps: every step is an independent loop<br/>reading/writing etcd via the apiserver
```

*Five independent reconciliation loops, chained only by what each one watches through the apiserver in etcd — no controller ever calls another directly.*

<!-- clip one-apply-passes-through-five-loops -->

---

## 6. How It Works — Detailed Mechanics

### The reconciliation loop (pseudo-code every controller runs)

```go
for {
    desired := apiserver.Get(spec)          // what the user wants
    observed := apiserver.Get(status)        // what actually exists
    for _, diff := range computeDiff(desired, observed) {
        apiserver.Apply(diff)                // take ONE step toward desired
    }
    // level-triggered: re-runs on watch events AND on a periodic resync,
    // so a missed event or controller crash self-corrects on the next pass.
}
```

```mermaid
stateDiagram-v2
    [*] --> Watching
    Watching --> Diffing: watch event or<br/>periodic resync
    Diffing --> Watching: no diff —<br/>already reconciled
    Diffing --> Applying: desired != observed
    Applying --> Watching: one step applied
```

*Every controller runs this same loop independently. Because it is level-triggered — re-entering at Watching on a periodic resync, not only on the event that changed something — a crashed or restarted controller simply re-converges on its next tick instead of losing state.*

<!-- clip lost-event-still-converges -->

### The request path through the API server

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    reqIn(["request"]) --> authn{"Authentication"}
    authn --> authz{"Authorization<br/>(RBAC)"}
    authz --> mutate("Mutating<br/>Admission")
    mutate --> schema{"Schema<br/>Validation"}
    schema --> validate{"Validating<br/>Admission"}
    validate --> etcdw[("etcd write")]
    etcdw --> fanout(["watch<br/>fan-out"])

    class reqIn io
    class authn,authz,mutate,schema,validate mathOp
    class etcdw base
    class fanout req
```

*A request must clear five checks, and each of them can reject it, before it is ever written to etcd; only after the write does the change fan out to every watcher.*

Admission webhooks (mutating, then validating) are where policy engines (OPA Gatekeeper, Kyverno) and sidecar injectors hook in — see [kubernetes_security](../kubernetes_security/kubernetes_security.md) and [policy_as_code_and_compliance](../policy_as_code_and_compliance/policy_as_code_and_compliance.md).

### Built-in admission plugins

Webhooks are only two entries in the admission chain. The rest of the chain is Go code compiled into the `kube-apiserver` binary, so it adds no network call and has no pod that can go down. Each plugin runs in the mutating phase, the validating phase, or both, and a rejection from any plugin rejects the whole request.

| Plugin | On by default in 1.38 | What it does |
|--------|-----------------------|--------------|
| `NamespaceLifecycle` | Yes | Rejects creates in a namespace that is missing or terminating, and protects `default`, `kube-system` and `kube-public` from deletion |
| `ServiceAccount` | Yes | Sets the default ServiceAccount on a pod and mounts its token |
| `LimitRanger` | Yes | Fills in default requests and limits, then rejects pods outside the `LimitRange` |
| `ResourceQuota` | Yes | Rejects a create that would push the namespace over its quota |
| `PodSecurity` | Yes | Enforces the Pod Security Standard named in the namespace labels |
| `Priority`, `RuntimeClass`, `DefaultStorageClass`, `DefaultTolerationSeconds` | Yes | Resolve or default pod and PVC fields, such as the pod's integer priority and the RuntimeClass overhead |
| `MutatingAdmissionPolicy`, `ValidatingAdmissionPolicy` | Yes | Run CEL policies in process, with no webhook server |
| `MutatingAdmissionWebhook`, `ValidatingAdmissionWebhook` | Yes | Call the registered external webhooks |
| `NodeRestriction` | **No** (kubeadm turns it on) | Limits what a kubelet credential can change |
| `AlwaysPullImages` | **No** | Forces `imagePullPolicy: Always` |
| `EventRateLimit` | **No** (alpha) | Rate-limits Event writes, from a config file |

`NodeRestriction` is the one to check on a self-managed cluster. Each kubelet authenticates as `system:node:<name>` in the group `system:nodes`. With the plugin on, that identity can change only its own Node object and the pods bound to it. It cannot remove its own taints, and it cannot set a label under `node-restriction.kubernetes.io/`. That label prefix matters for isolation: if tenants are separated with `nodeSelector`, a compromised node must not be able to relabel itself and attract another tenant's pods.

`AlwaysPullImages` closes a gap on shared nodes. Without it, a pod that names a private image already in the node's cache can start with no registry credentials. The price is a registry check on every container start, so the registry becomes a dependency of pod startup.

```bash
# Which plugins does this build enable by default?
kube-apiserver -h | grep enable-admission-plugins

# kube-apiserver flags. They add to and remove from the default set.
--enable-admission-plugins=NodeRestriction,AlwaysPullImages
--disable-admission-plugins=DefaultStorageClass

# Prove NodeRestriction works, from a node, with the kubelet's own credential.
kubectl --kubeconfig /etc/kubernetes/kubelet.conf \
  label node "$(hostname)" node-restriction.kubernetes.io/tenant=payments
# Expected: Forbidden
```

A managed control plane does not expose these flags. There, put your own rules in a `ValidatingAdmissionPolicy` or a webhook.

### The aggregation layer: other API servers behind one endpoint

`kubectl top pods` calls `/apis/metrics.k8s.io/v1beta1`, but `kube-apiserver` has no code for that group and etcd holds no metrics. The **aggregation layer**, which runs inside `kube-apiserver`, forwards the call to another server. It does nothing until an `APIService` object claims a group and version:

```yaml
apiVersion: apiregistration.k8s.io/v1
kind: APIService
metadata: {name: v1beta1.metrics.k8s.io}   # must be <version>.<group>
spec:
  group: metrics.k8s.io
  version: v1beta1
  groupPriorityMinimum: 100
  versionPriority: 100
  service: {name: metrics-server, namespace: kube-system, port: 443}
  caBundle: <base64 PEM of the CA that signed the extension server's certificate>
```

```mermaid
sequenceDiagram
    participant C as kubectl top
    participant K as kube-apiserver
    participant E as metrics-server
    C->>K: GET pods from<br/>metrics.k8s.io
    K->>K: authenticate and authorize the user
    K->>E: proxy with front-proxy client cert<br/>and X-Remote-User, X-Remote-Group
    E->>E: check cert against the<br/>requestheader CA
    E->>K: may this user<br/>read metrics?
    K-->>E: allowed
    E-->>K: pod metrics
    K-->>C: pod metrics
```

*The user authenticates once, at `kube-apiserver`. metrics-server then sends a `SubjectAccessReview` to ask if that user may read the metrics. The extension server trusts the identity headers only because the front-proxy certificate proves who sent them.*

That trust uses its own certificate authority. `--requestheader-client-ca-file` names the CA for front-proxy certificates, `--requestheader-allowed-names=front-proxy-client` limits the accepted common names, and `--proxy-client-cert-file` with `--proxy-client-key-file` is the certificate that `kube-apiserver` presents. The `caBundle` covers the other direction, so that `kube-apiserver` can verify the extension server. The upstream metrics-server manifest skips that check with `insecureSkipTLSVerify: true`, so replace it with a `caBundle` in production. Do not reuse the CA from `--client-ca-file`. The request-header CA is checked first, so a normal user certificate signed by the same CA matches it, fails the allowed-names check, and is rejected.

**What breaks when the extension server is down.** Its API group returns errors while the core API keeps working. Two side effects reach further. The HPA cannot read CPU and stops scaling. Namespace deletion hangs in `Terminating`, because the namespace controller must list every API group to find what to delete, and one group does not answer.

```bash
kubectl get apiservices | grep False          # AVAILABLE=False names the broken backend
kubectl get apiservice v1beta1.metrics.k8s.io \
  -o jsonpath='{.status.conditions[?(@.type=="Available")].message}'
kubectl get ns stuck -o jsonpath='{.status.conditions}'   # NamespaceDeletionDiscoveryFailure
```

A discovery call to an extension server must return within 5 seconds. If `kube-proxy` does not run on the API server's host, set `--enable-aggregator-routing=true` so that requests go to endpoint IPs instead of the ClusterIP.

**CRD or aggregated API?** Start with a CRD: it needs no server, and its objects live in etcd with validation, versions, and watches. Choose an aggregated API only when the data must not live in etcd (metrics change every few seconds) or when the resource needs its own storage or custom verbs. The cost is another highly available server with certificates to rotate.

### API Priority and Fairness — protecting the hub from its own clients

The diagram above starts at authentication, but the very first thing a request meets after that is **API Priority and Fairness (APF)**: every request is classified into a **PriorityLevelConfiguration** by a matching **FlowSchema**, so one badly-behaved client — the label-sync operator in §14, or any hot-looping controller from Pitfall 2 — gets throttled and queued on its own slice of the API server's concurrency instead of starving `kubectl`, the scheduler, and every other controller sharing the same hub.

```yaml
# apiVersion v1 has been stable since v1.29; v1beta3 stopped being served in v1.32 — use v1.
apiVersion: flowcontrol.apiserver.k8s.io/v1
kind: FlowSchema
metadata: {name: label-sync-operator}
spec:
  priorityLevelConfiguration: {name: workload-low}
  matchingPrecedence: 900              # lower number wins when a request matches >1 FlowSchema
  distinguisherMethod: {type: ByUser}
  rules:
    - subjects:
        - kind: ServiceAccount
          serviceAccount: {name: label-sync, namespace: ops}
      resourceRules:
        - apiGroups: [""]
          resources: ["pods"]
          verbs: ["list", "watch", "patch"]
---
apiVersion: flowcontrol.apiserver.k8s.io/v1
kind: PriorityLevelConfiguration
metadata: {name: workload-low}
spec:
  type: Limited
  limited:
    nominalConcurrencyShares: 10       # this level's slice of total apiserver concurrency
    limitResponse:
      type: Queue
      queuing: {queues: 64, handSize: 6, queueLengthLimit: 50}
```

**Read the mechanism, not just the YAML.** The API server's total concurrency budget (`--max-requests-inflight` / `--max-mutating-requests-inflight`) is divided across every `Limited` priority level by `nominalConcurrencyShares`. This share is the starting limit, not a fixed one: the server regularly lends idle seats to busy levels, within each level's `lendablePercent` and `borrowingLimitPercent`, and gives them back when their owner needs them. To hold a noisy client at its own share, set `borrowingLimitPercent: 0`. A request that can't get a seat within its level either waits in a bounded queue (`queueLengthLimit`) or is rejected outright with **HTTP 429**, and 429s are cheap for the server to produce compared to letting the request run unbounded. The built-in `leader-election` level lends no seats, `system` (the nodes) lends at most 33% of its own, and `workload-high` (kube-controller-manager and kube-scheduler) lends at most 50%, so a flood in `workload-low` cannot starve the control loops that keep the cluster alive.

Applied to §14: the label-sync operator's unconditional `List`+`Patch` loop would have hit its own `workload-low` queue limit and started drawing 429s long before `apiserver_request_duration` P99 reached 8 seconds cluster-wide — APF turns a cluster-wide outage into one operator's own back-pressure.

```bash
kubectl get flowschemas
kubectl get prioritylevelconfigurations
# per-level health, not per-request:
#   apiserver_flowcontrol_rejected_requests_total{flow_schema="label-sync-operator"}
#   apiserver_flowcontrol_current_inqueue_requests
```

### etcd defrag/compaction runbook

etcd's MVCC store keeps every historical revision of every key until **compaction** removes the old ones, and even after compaction the on-disk B-tree pages those revisions occupied are not returned to the filesystem until a **defrag** — which is exactly how a cluster can walk toward the `--quota-backend-bytes` NOSPACE alarm (2 GiB default, above) with a keyspace that is mostly dead history rather than live data.

**1. Compaction — drop revisions older than the retention window.**

```bash
# In a Kubernetes cluster the API server does this by default, every 5 minutes:
#   kube-apiserver --etcd-compaction-interval=5m   (0 turns it off)
# etcd itself does not compact unless --auto-compaction-retention is set.
# By hand, for example when compaction was off or writes outran it:
etcdctl compact "$(etcdctl endpoint status --write-out=json | jq -r '.[0].Status.header.revision')"
```

**2. Defrag — reclaim the file space compaction only freed internally.**

```bash
# One member at a time: defrag blocks that member's reads/writes while it rebuilds its file.
etcdctl defrag --endpoints=https://10.0.1.11:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=... --key=...
# Never defrag every member concurrently — a leader defragging alongside its followers
# can lose quorum for the duration of the rebuild.
```

**3. The read-only-on-quota trap.** Once `etcd_mvcc_db_total_size_in_bytes` crosses `--quota-backend-bytes`, etcd raises a cluster-wide **NOSPACE alarm** and drops into a mode that accepts only reads and key deletes — ordinary writes, including the self-healing writes controllers depend on, are refused. Compaction is still permitted (it is the sanctioned way out), but the file will not shrink from compaction alone, so the alarm persists until you also defrag and then explicitly clear it:

```bash
etcdctl alarm list                 # confirm NOSPACE is set, and on which member
etcdctl compact <revision>         # permitted even while NOSPACE is raised
etcdctl defrag --endpoints=...     # per member; reclaims the file space
etcdctl alarm disarm               # required — the alarm does not clear itself
```

<!-- clip dead-history-fills-the-database -->

The pitfall to avoid: raising `--quota-backend-bytes` without compacting or defragging first just buys a larger window before the same unbounded-growth cause fills it again.

### Watch streams and list-watch load

```bash
# Controllers and kubelets use long-lived watch streams (HTTP/2) on the API server,
# receiving deltas as etcd changes. This is why a busy cluster's load concentrates
# on the apiserver + etcd, and why "list-watch" efficiency dominates scalability.
kubectl get pods --watch        # the same primitive controllers use
```

**Watch cache warm-up after an API server restart.** Each API server serves most watches and lists from an in-memory watch cache, not from etcd. Two KEP-4568 gates govern a restarting API server. With `ResilientWatchCacheInitialization` (on by default since 1.31, stable since 1.34), a cache that is still warming answers watches and most lists with HTTP 429 instead of hanging them or sending them all to etcd; GETs and unfiltered lists that carry a `limit` still go to etcd. With `WatchCacheInitializationPostStartHook` (on by default in 1.36, stable and locked on in 1.37), the API server also holds readiness until the caches for built-in resources are filled. A controller that treats 429 as fatal, or retries it in a tight loop without backoff, crash-loops or adds load after every control-plane restart; client-go's default retry and backoff already handles it.

### resourceVersion, watch resume and `410 Gone`

Every object and every list response carries a `resourceVersion` (RV). It is an opaque string that the API server derives from the etcd revision. Clients must not parse it or compare two values for order. A client uses it in one way: "send me every change after this point".

The list-then-watch pattern that every informer runs:

1. LIST the collection and read `metadata.resourceVersion` from the list response, for example `9041`.
2. WATCH with `resourceVersion=9041`. This is "Start at Exact": no synthetic `ADDED` events, only changes after 9041.
3. Store the RV of each event received. When the watch connection ends (timeout, API server restart, load balancer reset), open a new watch from the last stored RV.

Step 3 only works while the server still has the history after that RV. Two windows limit it:

| Window | Default | What happens past it |
|--------|---------|----------------------|
| etcd history | The API server compacts etcd every 5 minutes (`--etcd-compaction-interval=5m`), so clusters keep about the last 5 minutes of changes | A watch or exact read from an older RV fails |
| Watch cache | A per-resource ring of recent events in API server memory, sized dynamically | A watch served from the cache with an RV older than its oldest event fails with "too old resource version" |

Both failures surface as `410 Gone`: an HTTP 410 on the request, or an `ERROR` event inside an open watch stream with a `Status` of code 410. The client cannot recover the missed events. The documented recovery is to clear the local cache, LIST again, and start a new watch from the new list's RV. client-go's reflector does this for you and logs the event:

```
W1206 10:42:07 reflector.go: watch of *v1.Pod ended with: too old resource version: 9041 (9350)
```

One such line is normal after an API server restart. The same line every few minutes from one controller is not, because each one is a full relist.

```mermaid
sequenceDiagram
    participant R as Reflector
    participant A as kube-apiserver
    R->>A: LIST pods
    A-->>R: items, resourceVersion 9041
    R->>A: WATCH from 9041
    A-->>R: events up to 9120
    Note over R,A: connection drops, 6 minutes pass, etcd compacts
    R->>A: WATCH from 9120
    A-->>R: ERROR 410, too old resource version
    R->>A: LIST pods again
    A-->>R: items, resourceVersion 9874
    R->>A: WATCH from 9874
```

The reflector resumes from its last RV on a normal disconnect. Only when that RV has left the server's history does it pay for a full relist.

**Why a quiet watch hits 410 more often than a busy one.** The RV a client stores only advances when it receives an event. A kubelet watches only the pods on its own node, so it can go many minutes with no event while other writes move the etcd revision far ahead. After a disconnect, its stored RV is older than the history window, so it relists although nothing it cares about changed. Watch bookmarks fix this. With `allowWatchBookmarks=true` the server may send a `BOOKMARK` event that holds an object with only `metadata.resourceVersion` set, which means "you have every change up to this RV". The client stores it and resumes from a recent point. The docs give no interval and no promise that any bookmark arrives, so a client must still handle 410. client-go informers request bookmarks by default.

<!-- clip resume-point-ages-out-of-history -->

**Worked example: the cost of 410 storms.** Assume a 20,000-pod cluster, about 8 KiB per pod object as JSON, and 300 informers that list pods cluster-wide (operators, agents, admission controllers):

```
  one full relist           20,000 pods x 8 KiB          = ~156 MiB serialized
  after a control-plane restart, every informer relists
                            300 informers x 156 MiB      = ~46 GiB through the API server
```

With streaming lists (`WatchList`, covered next) the API server sends the initial state as watch events from its cache, so each relist costs about one object of memory at a time instead of the whole collection. Bookmarks cut how often a relist happens, and streaming lists cut what each relist costs. A controller that treats 410 as fatal and exits makes this worse, because each restart adds another full LIST.

### Read-path scaling: consistent reads from cache and streaming lists

APF bounds how many requests run at once, but it bounds CPU better than memory: a LIST makes the API server fetch every object, decode it, and serialize the whole response before sending the first byte. Two features change what a LIST costs.

**Consistent reads from the watch cache** (`ConsistentListFromCache`, beta and on by default in 1.31, GA in 1.34). A LIST with `resourceVersion` unset asks for a consistent read, which used to mean a quorum read from etcd, and any label or field selector (the kubelet listing only its own node's pods) still made etcd return every pod for the API server to filter. Now the API server asks etcd for a **progress notification**, learns etcd's current revision, waits until its watch cache has applied at least that revision, and answers from memory. It needs etcd 3.4.31+ or 3.5.13+; with an older etcd it detects the gap and falls back to etcd. The upstream 5,000-node scalability test measured 30% less kube-apiserver CPU, 25% less etcd CPU, and pod LIST P99 latency falling from 5 s to 1.5 s.

```mermaid
sequenceDiagram
    participant C as kubelet
    participant A as kube-apiserver
    participant W as watch cache
    participant E as etcd
    C->>A: LIST pods where<br/>spec.nodeName=n1<br/>(resourceVersion unset)
    A->>E: watch progress request
    E-->>A: progress notification, revision 9041
    A->>W: wait until cache revision >= 9041
    W-->>A: ready
    A-->>C: filtered list from memory, resourceVersion 9041
```

**Streaming lists** (`WatchList`, alpha 1.27, beta 1.32, on by default again from 1.34 after being turned off in 1.33). An informer sends a watch with `sendInitialEvents=true&resourceVersionMatch=NotOlderThan` instead of a LIST. The API server streams each existing object as a synthetic `ADDED` event from the watch cache, then a `BOOKMARK` annotated `k8s.io/initial-events-end: "true"`, then normal watch events. Memory per request becomes roughly one object, not the whole collection. In the upstream test with many informers listing large Secrets, API server memory held at about 2 GB with the feature on and climbed to about 20 GB with it off; in the first manual run the server crashed at 16 informers. Clients opt in through client-go's `WatchListClient` gate (on by default since 1.35), and fall back to LIST against a server that does not support it.

### Coordinated leader election

Classic leader election is first-come: whichever kube-controller-manager replica grabs the `Lease` first leads. During a rolling control-plane upgrade that can be a new-version controller running against an API server that is still one version back, which the version-skew policy does not allow. **Coordinated leader election** (`CoordinatedLeaderElection`, alpha 1.31, beta 1.33, still off by default and requiring `coordination.k8s.io/v1beta1`) adds a `LeaseCandidate` object per replica carrying its binary and emulation version. An election coordinator in the API server picks the leader with the strategy `OldestEmulationVersion`: lowest emulation version, then lowest binary version, then oldest candidate. In 1.37 kube-controller-manager and kube-scheduler use it automatically once the gate and API group are on.

### Static pods: how the control plane starts

`kube-apiserver` runs as a pod on a kubeadm cluster, but creating a pod needs an API server. A **static pod** breaks that loop: the kubelet reads the manifest from a directory on its own disk and runs it with no API server, scheduler, or controller involved.

```yaml
# /var/lib/kubelet/config.yaml (KubeletConfiguration)
apiVersion: kubelet.config.k8s.io/v1beta1
kind: KubeletConfiguration
staticPodPath: /etc/kubernetes/manifests
```

```bash
ls /etc/kubernetes/manifests
# etcd.yaml  kube-apiserver.yaml  kube-controller-manager.yaml  kube-scheduler.yaml

kubectl -n kube-system get pods          # kube-apiserver-<node-name> is a read-only mirror
kubectl -n kube-system delete pod kube-apiserver-cp1   # removes the mirror only; the container keeps running

# Restart a static pod: move its manifest out, wait for the kubelet's scan, and move it back.
mv /etc/kubernetes/manifests/kube-scheduler.yaml /root/ && sleep 30
mv /root/kube-scheduler.yaml /etc/kubernetes/manifests/

# The API server is down, so kubectl is no help. Ask the container runtime on the node.
crictl ps -a --name kube-apiserver
crictl logs "$(crictl ps -a --name kube-apiserver -q | head -1)"
```

| | Static pod | DaemonSet pod |
|---|---|---|
| Created by | The kubelet, from a file on the node | The DaemonSet controller, through the API server |
| Works while the API server is down | Yes, including a first start | Running pods continue, but no new ones appear |
| Changed by | Editing the file on each node | One API update, with a rolling update |
| Secrets and ConfigMaps | Not allowed, so mount `hostPath` files | Allowed |
| Use for | Control-plane components | Node agents: CNI, log shipping, metrics |

`kubectl` shows a **mirror pod**, which the kubelet creates in the API server so that the static pod is visible. Edits to the mirror do nothing, and after a delete the kubelet creates it again. Certificate renewal also depends on the move-out-and-back step, because a running component keeps the old certificate in memory (see [certificate_and_pki_lifecycle](../certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md)).

<!-- clip the-kubelet-starts-the-missing-api-server -->

### Upgrading a cluster: the short version

The skew rules above fix the order: latest patch of the current minor first; then `kube-apiserver`, one minor at a time with no skipping; then the controller manager, scheduler and cloud controller manager; then the nodes. Because kubelets may trail the API server by three minors, a cluster can take its control plane from 1.35 to 1.36 to 1.37 and replace its node pools **once**, straight to 1.37, instead of draining every node twice. Four things break upgrades far more often than Kubernetes itself, and all four can be checked beforehand: an API version that the target stops serving (read `apiserver_requested_deprecated_apis` and scan manifests in Git), an add-on that does not support the target minor, a PodDisruptionBudget that allows zero disruptions (EKS fails the node update after a 15-minute drain), and an admission webhook that cannot handle the new API server's requests. Node pool strategies (surge, minimal, blue-green), the cost of falling behind (EKS extended support is $0.60 instead of $0.10 per cluster-hour), and fleet rollouts in waves with Cluster API are in [cluster_lifecycle_and_fleet_upgrades](cluster_lifecycle_and_fleet_upgrades.md).

### etcd: the source of truth

```bash
# All state is here. Back it up; losing it (without a snapshot) means rebuilding the cluster.
ETCDCTL_API=3 etcdctl snapshot save /backup/etcd-$(date +%F).db \
  --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=...  --key=...
# Defaults that bite: etcd's DB size quota (--quota-backend-bytes) defaults to 2 GiB;
# 8 GiB is the suggested ceiling, and etcd warns at startup if you configure more.
# Exceeding the quota puts etcd into a read-only "alarm" state -> the whole cluster stops accepting writes.
```

```mermaid
stateDiagram-v2
    [*] --> Writable
    state "NOSPACE alarm" as NS
    Writable --> NS: DB size crosses<br/>quota-backend-bytes (2 GiB default)
    NS --> Writable: etcdctl compact, defrag,<br/>then alarm disarm
```

*The 2 GiB default quota is a hard boundary, not a soft warning: crossing it flips etcd into the NOSPACE alarm, and the whole cluster — including the self-healing writes that would normally fix things — stops accepting writes until you compact, defrag, and disarm the alarm, in that order.*

**Secrets in that database are not encrypted by default.** The API server's default provider is `identity`, which writes objects to etcd as they are, so an etcd snapshot like the one above contains readable Secrets. Encryption at rest is an API server feature (`--encryption-provider-config`), and etcd itself stays unaware of it. The KMS v2 configuration, the key hierarchy, and the rewrite of existing objects are in [kubernetes_security](../kubernetes_security/kubernetes_security.md).

### Why the scheduler is separate

The scheduler's only job: for each Pod with no `nodeName`, score feasible nodes (resources, affinity/anti-affinity, taints/tolerations, topology spread) and write the binding. It does *not* start containers — the kubelet does, after observing the binding. This separation is covered in [kubernetes_scheduling_and_autoscaling](../kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md).

---

## 7. Real-World Examples

- **Managed control planes (EKS/GKE/AKS)**: the cloud runs and scales the API server + etcd; you manage only worker nodes. GKE Autopilot abstracts nodes too. This is how most production clusters run.
- **etcd outages = cluster-wide impact**: multiple public postmortems trace total cluster unavailability to etcd disk saturation or the backend-quota NOSPACE alarm — because no writes (including self-healing) can proceed.
- **API server overload**: a misbehaving controller or operator doing unbounded list-watches (no field selectors, hot loops) can saturate the API server, slowing every other component — a frequent large-cluster incident.
- **Operators extend the same model**: tools like Prometheus Operator and cert-manager add CRDs and custom controllers that reconcile just like built-in ones (see [kubernetes_operators_and_crds](../kubernetes_operators_and_crds/kubernetes_operators_and_crds.md)).

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Control plane | Managed (EKS/GKE) | Self-managed (kubeadm) | Ops burden vs control/cost |
| etcd layout | Stacked | External | Simplicity vs isolation at scale |
| etcd nodes | 3 (tolerates 1) | 5 (tolerates 2) | Fault tolerance vs write latency |
| Cluster size | Many small clusters | Few large clusters | Blast radius vs overhead/fleet mgmt |
| API access | Direct kubectl | GitOps only | Auditability/drift vs flexibility |
| kube-proxy mode | iptables (default) | nftables/eBPF (scale) | Service count + performance |
| Extending the API | CRD | Aggregated API server | Objects in etcd with no server to run vs own storage and one more HA server |
| Admission policy | Built-in plugin or CEL policy | Webhook | In process, no outage risk vs arbitrary logic and external data |

---

## 9. When to Use / When NOT to Use

**Kubernetes fits when:** you run many containerized services needing self-healing, horizontal scaling, rolling deploys, and declarative ops at scale; you have or can build the operational maturity.

**Kubernetes is overkill when:** you run a single app or a handful of services (a managed container service like Cloud Run or Amazon ECS Express Mode on Fargate is simpler), the team lacks ops capacity, or the workload is a managed-service fit (databases, queues). The control-plane and operational complexity is a real cost; don't adopt it for a monolith.

---

## 10. Common Pitfalls

**Pitfall 1 — No etcd backups; control-plane node dies; cluster state is gone.**

```bash
# BROKEN: relying on "the cloud will handle it" on a self-managed cluster with no snapshots.
#   single etcd node, no backup -> disk failure -> all Deployments/Services/Secrets lost.
```

```bash
# FIX: scheduled etcd snapshots + tested restore; HA etcd (3 nodes); monitor DB size.
ETCDCTL_API=3 etcdctl snapshot save /backup/etcd.db ...   # cron/systemd timer
# Alert on etcd_mvcc_db_total_size_in_bytes approaching --quota-backend-bytes (default 2 GiB).
# Practice restore: etcdutl snapshot restore -> re-point apiserver -> verify objects.
```

**Pitfall 2 — A custom controller/operator hammering the API server.**

```go
// BROKEN: tight loop calling List() with no field selector, no informer cache, no backoff
for {
    pods, _ := clientset.CoreV1().Pods("").List(ctx, metav1.ListOptions{}) // full list, every iteration
    process(pods)
}
```

```go
// FIX: use a shared informer (watch-backed local cache) + workqueue with rate limiting.
informer := factory.Core().V1().Pods().Informer()   // one watch, cached locally
informer.AddEventHandler(handlers)                    // react to deltas, not polling
// + a rate-limited workqueue so retries back off instead of spinning.
```

**Pitfall 3 — Treating the API server as free.** Listing all pods/secrets cluster-wide on a hot path, or per-request `kubectl` in scripts, adds load that compounds at scale and degrades every component. FIX: use label/field selectors, informer caches, and pagination.

**Pitfall 4: A backup file in the static pod directory.** The kubelet reads every file in `staticPodPath` that does not start with a dot. It does not filter by extension, so a backup is a second manifest for the same pod.

```bash
# BROKEN: two files now define the kube-apiserver pod, and which one runs is undefined.
cp /etc/kubernetes/manifests/kube-apiserver.yaml /etc/kubernetes/manifests/kube-apiserver.yaml.backup
```

```bash
# FIX: keep backups outside the watched directory, then edit.
mkdir -p /etc/kubernetes/backup
cp /etc/kubernetes/manifests/kube-apiserver.yaml /etc/kubernetes/backup/
```

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `kubectl` | CLI to the API server |
| `kubeadm` | Bootstrap self-managed clusters |
| EKS / GKE / AKS | Managed control planes |
| `etcdctl` | etcd snapshot/restore/inspection |
| k9s / Lens | Cluster TUIs/UIs |
| `kube-bench` | CIS benchmark checks |
| metrics-server | Resource metrics for `kubectl top`/HPA, served through the aggregation layer |
| `crictl` | Inspect containers through the CRI when the API server is down |
| client-go / controller-runtime | Build controllers/operators |
| kube-state-metrics | Object-state metrics for Prometheus |
| KYAML (`kubectl get -o kyaml`) | Stable in 1.37: a strict subset of YAML (quoted strings, flow-style maps and lists) that avoids YAML's type-guessing traps such as `no` parsing as false; every KYAML file is still valid YAML |

---

## 12. Interview Questions with Answers

**Q: Describe the Kubernetes control plane components and their roles.**
**Short:** The API server is the sole hub to etcd, which stores all cluster state via Raft; the scheduler binds pods to nodes; the controller-manager runs reconciliation loops.
The **API server** is the front door and sole hub — it authenticates, authorizes, admits, validates, and persists every change, and is the only component that talks to etcd. **etcd** is the Raft-based key-value store holding all cluster state (the source of truth). The **scheduler** binds unscheduled pods to nodes. The **controller-manager** runs the reconciliation loops (Deployment, ReplicaSet, Node, etc.). The **cloud-controller-manager** integrates with the cloud (LBs, volumes, node lifecycle).

**Q: Walk through exactly what happens when you `kubectl apply` a Deployment with 3 replicas.**
**Short:** The API server admits and persists the Deployment, the Deployment/ReplicaSet controllers create Pods, the scheduler binds them, and each node's kubelet starts the containers.
kubectl POSTs to the API server, which runs authn → authz (RBAC) → mutating admission → schema validation → validating admission, then writes the Deployment to etcd. The Deployment controller observes it and creates a ReplicaSet; the ReplicaSet controller sees desired=3, actual=0 and creates 3 Pod objects (Pending). The scheduler picks nodes and writes each Pod's `nodeName`. Each node's kubelet sees its bound Pod, calls the CRI runtime to pull the image and start the container, then reports status; the EndpointSlice controller adds ready pod IPs to the Service.

**Q: What does "declarative" and "level-triggered" mean, and why does it matter?**
**Short:** Declarative means specifying desired end state rather than steps, and level-triggered means reconciling current-vs-desired rather than reacting to events — together making the system self-healing.
Declarative means you specify the desired end state (`spec`), not the steps to get there; controllers compute and apply the diff. Level-triggered means controllers act on the *current* state rather than reacting to a specific event. Together they make the system self-healing: a controller that crashes, misses an event, or restarts simply re-reconciles current vs desired on its next pass and converges anyway — no lost-event fragility.

**Q: Why do components communicate only through the API server?**
**Short:** Routing every call through it centralizes authn, authz, admission, and audit, and gives every component a consistent, watchable view of state via etcd.
It centralizes authentication, authorization, admission, validation, and auditing in one place, and gives every component a consistent, watchable view of state via etcd. Direct component-to-component calls would fragment security and consistency. The cost is that the API server (and etcd) is the scalability and reliability bottleneck — which is why protecting it (rate limits, efficient watches) is critical.

**Q: What is etcd, and what happens if it fails or fills up?**
**Short:** etcd is the Raft-based key-value store holding all cluster state, and once it exceeds its default 2 GiB quota it goes read-only, halting all writes including self-healing.
etcd is the strongly-consistent, Raft-based key-value store holding all cluster state. Lose it without a backup and you lose the cluster's desired state (Deployments, Secrets, everything). It has a default DB size quota of 2 GiB (`--quota-backend-bytes`, with 8 GiB the suggested ceiling); exceeding it raises a NOSPACE alarm and puts etcd read-only, so the cluster stops accepting writes — including self-healing — until you compact/defragment and clear the alarm. Hence: HA (3/5 nodes), scheduled snapshots, tested restores, and size monitoring.

**Q: Why 3 or 5 etcd nodes and not 2 or 4?**
**Short:** Quorum is ⌊N/2⌋+1, so an even node count like 4 tolerates the same one failure as 3 while adding write latency and split-vote risk — hence always odd counts.
etcd needs a majority quorum to commit writes (Raft). With N nodes, quorum is ⌊N/2⌋+1: 3 → quorum 2 (tolerates 1 failure), 5 → quorum 3 (tolerates 2). An even count adds no extra fault tolerance (4 still only tolerates 1, same as 3) while adding write latency and split-vote risk — so you always use odd numbers.

**Q: What's the difference between `spec` and `status` on an object?**
**Short:** `spec` is the user's declared desired state, `status` is the system's observed actual state, and a controller's entire job is closing the gap between them.
`spec` is the user's declared desired state (e.g., `replicas: 3`); `status` is the system's observed actual state (e.g., `readyReplicas: 2`), written by controllers. The entire job of a controller is to drive `status` toward `spec`. When you debug "why isn't this happening," you compare the two and find which controller isn't closing the gap.

**Q: How does the kubelet fit in: does it talk to etcd?**
**Short:** No — the kubelet only watches the API server for Pods bound to its node and reports status back to it; it never touches etcd directly.
No. The kubelet watches the API server for Pods bound to its node, then uses the CRI to pull images and start/stop containers via the runtime, runs probes, and reports Pod status back to the API server. It never touches etcd directly — only the API server does. It's the node-level reconciler ensuring its node's actual containers match the PodSpecs assigned to it.

**Q: What does kube-proxy do?**
**Short:** kube-proxy programs node-level networking, via iptables, the recommended nftables mode, or an eBPF dataplane, so a Service's virtual IP load-balances to current pod IPs.
kube-proxy programs node-level networking so that a Service's stable virtual IP load-balances to the current set of backing pod IPs. It watches Services/EndpointSlices and installs rules via iptables (the default mode) or nftables (the recommended mode on Linux — it scales far better with large Service counts), or is replaced entirely by eBPF dataplanes (Cilium). It implements Service routing; it does not proxy most traffic itself in iptables/nftables modes (the kernel does).

**Q: How does the scheduler decide where a pod goes?**
**Short:** It filters nodes for feasibility, such as resources, taints and affinity, then scores the feasible ones and binds the Pod to the top-ranked node.
For each unscheduled Pod it runs a two-phase process: **filtering** (which nodes are feasible — enough CPU/memory, tolerations match taints, node selectors/affinity satisfied) and **scoring** (rank feasible nodes by spread, resource balance, affinity preferences), then binds the Pod to the top node by writing `nodeName`. It only schedules; the kubelet then starts the containers.

**Q: What does `410 Gone` mean on a Kubernetes watch, and how should a client handle it?**
**Short:** The resourceVersion the client asked to resume from is older than the history the API server still holds, so the client must relist and start a new watch from the list's resourceVersion.
A watch resumes from the last `resourceVersion` the client saw. The API server can only replay changes it still has: etcd is compacted every 5 minutes by default, and the watch cache holds a limited ring of recent events. If the requested RV is older than both, the server answers HTTP 410, or sends an `ERROR` event with code 410 ("too old resource version") on an open stream. The missed events are gone, so the only correct recovery is to clear the local cache, LIST again, and watch from the new list's RV. client-go's reflector does this on its own, so a hand-written watch loop is the usual place this goes wrong: exiting or retrying the same RV in a loop instead of relisting.

**Q: What are watch bookmarks, and why do they reduce relists?**
**Short:** A bookmark is a watch event that carries only a newer resourceVersion, so a client watching a quiet resource can resume from a recent point instead of an RV that has aged out of history.
A client's stored RV only advances when it receives an event. A watch with a narrow filter, such as a kubelet watching its own node's pods, can go minutes with no events while the cluster's revision moves on, so after a disconnect its RV is already compacted and the resume fails with 410, forcing a full relist. With `allowWatchBookmarks=true`, the API server may send a `BOOKMARK` event whose object holds only `metadata.resourceVersion`, which tells the client it has every change up to that point. The client saves that RV and resumes cleanly. The API gives no interval and does not promise to send any bookmark, so clients still need the 410 path; client-go informers request bookmarks by default.

**Q: A controller you wrote is slowing the whole cluster. What's likely wrong?**
**Short:** It's almost certainly overloading the API server with full `List()` polling instead of watch-backed informers, missing selectors, or unbounded hot-looping.
It's almost certainly overloading the API server: polling with full `List()` calls instead of using a watch-backed informer cache, lacking field/label selectors, hot-looping without rate-limited backoff, or doing unbounded reconciles. Fix with shared informers (single watch + local cache), label/field selectors, a rate-limited workqueue, and exponential backoff on errors.

**Q: Managed vs self-managed control plane: tradeoffs?**
**Short:** Managed control planes offload API server and etcd operations and backups to the cloud for a fee, while self-managed gives full control but full ownership of etcd HA and upgrades.
Managed (EKS/GKE/AKS) offloads API server + etcd operation, scaling, patching, and backups to the cloud, removing the riskiest ops burden, at a per-cluster fee and with less control over control-plane internals/versions. Self-managed (kubeadm) gives full control and avoids the fee but makes you responsible for etcd HA/backups, upgrades, and availability — the failure modes most teams shouldn't own.

**Q: What are admission controllers and where do they run in the request path?**
**Short:** They intercept authorized requests before persistence to etcd, running mutating webhooks first, then schema validation, then validating webhooks.
Admission controllers intercept authorized requests *before* they're persisted to etcd, after authn/authz: first **mutating** webhooks (e.g., sidecar injection, defaulting), then schema validation, then **validating** webhooks (e.g., policy checks). They're how OPA Gatekeeper/Kyverno enforce policy and how service meshes inject sidecars — a powerful, cluster-wide enforcement point (and a latency/availability risk if a webhook is slow or down).

**Q: How is a built-in admission plugin different from an admission webhook?**
**Short:** A built-in plugin is compiled into kube-apiserver and turned on by a flag, while a webhook is an external HTTPS server that the API server must call on each matching request.
A built-in plugin is compiled into `kube-apiserver` and enabled with `--enable-admission-plugins`. A webhook is an external HTTPS server registered with a configuration object. The plugin adds no network hop and cannot be down while the API server is up, but you cannot change its logic. A webhook runs any logic, and in exchange it adds latency to every matching request and can block writes when it fails. `ValidatingAdmissionPolicy` sits between the two: you write the rule in CEL and the API server evaluates it in process. Use built-in plugins for quota, defaults and Pod Security, CEL policies for your own field checks, and webhooks only when the decision needs external data or complex mutation.

**Q: What does the NodeRestriction admission plugin protect against?**
**Short:** It stops a stolen kubelet credential from changing other nodes or their pods, and from setting protected labels that would attract another tenant's workloads.
It limits a kubelet credential to its own Node object and the pods bound to that node, so one compromised node cannot edit the others. It also blocks the kubelet from removing its own taints and from setting labels under `node-restriction.kubernetes.io/`. Without that second rule, an attacker on one node could add the label that a sensitive workload selects on and wait for the scheduler to deliver the pods and their Secrets. The plugin is not in the API server's default set. kubeadm enables it, so on any other self-managed install check the flag yourself, and select isolated node pools by a label with the protected prefix.

**Q: What is the API aggregation layer, and when do you need it instead of a CRD?**
**Short:** It proxies a registered API group to a separate extension API server. Use it when the data must not live in etcd, and use a CRD for everything else.
It is a proxy inside `kube-apiserver` that forwards an API group to a separate extension server, once an `APIService` object claims that group. metrics-server is the common example: pod CPU readings change every few seconds and have no place in etcd. A CRD stores objects in etcd and needs no server, so it is the right default. An aggregated API gives you your own storage and verbs, and you must then run a highly available server and rotate its certificates.

**Q: A namespace is stuck in Terminating and none of its objects have finalizers. What do you check?**
**Short:** Check for an unavailable APIService, because namespace deletion must list every API group and one dead extension server blocks it.
Run `kubectl get apiservices` and look for `AVAILABLE=False`. The namespace controller has to discover and list every API group to delete the namespace's contents, so one extension server that does not answer stops the deletion. The namespace status shows the condition `NamespaceDeletionDiscoveryFailure`. Repair the backend, or delete the `APIService` if the add-on was uninstalled and left it behind. Do not strip the namespace's own finalizer by hand, because that can leave orphaned objects in etcd.

**Q: What is a static pod, and why does kubectl delete not stop it?**
**Short:** The kubelet runs a static pod from a manifest on the node's disk, and kubectl sees only a mirror object, so deleting that mirror leaves the container running.
A static pod is started by the kubelet from a file in `staticPodPath`, with no API server or scheduler involved. The object that `kubectl` shows is a mirror that the kubelet publishes for visibility, so deleting it changes nothing on the node and the kubelet creates the mirror again. To stop the pod, move the manifest out of the directory. kubeadm runs etcd, the API server, the scheduler and the controller manager this way, because they must start before any API exists. When one of them fails, debug with `crictl` on the node.

**Q: How does Kubernetes self-heal when a node dies?**
**Short:** The node lifecycle controller taints the dead node NoExecute, and once the pod's toleration expires its owning controller creates replacements on healthy nodes.
The node lifecycle controller stops receiving heartbeats, marks the node `NotReady` after a grace period, and applies a `node.kubernetes.io/not-ready` or `node.kubernetes.io/unreachable` `NoExecute` taint; pods carry a default 300-second `tolerationSeconds` for those taints, so once it elapses they are marked for deletion. Their owning controllers (ReplicaSet/StatefulSet) observe replicas below desired and create replacement pods, which the scheduler places on healthy nodes. The level-triggered loops make recovery automatic — no human action needed.

**Q: Why might a cluster be "slow" even though apps have spare CPU/memory?**
**Short:** The bottleneck is usually the control plane itself — an overloaded API server, etcd near its size quota, or saturated CoreDNS — not the workloads.
The bottleneck is usually the control plane, not the workloads: an overloaded API server (heavy list-watch traffic, slow/failing admission webhooks), etcd under disk pressure or near its size quota (slow writes, defrag pauses), or DNS (CoreDNS) saturation. Symptoms are slow `kubectl`, laggy rollouts, and delayed self-healing. You diagnose via API server/etcd latency metrics and request rates, not app dashboards.

**Q: API Priority and Fairness is on, yet a burst of informer relists still OOM-kills the API server. Why, and what fixes it?**
**Short:** APF limits concurrent requests, not their memory; a classic LIST builds the full response in memory, so a few big LISTs exhaust RAM, and streaming lists (`WatchList`) cap memory per request.
APF gives each priority level a share of concurrency, which caps CPU well because the CPU a single request can use at any moment is bounded. Memory is different: for a LIST the API server reads every object, decodes it, and serializes the whole response before sending any byte, so a handful of concurrent LISTs of large Secrets or ConfigMaps can allocate gigabytes, and after a network blip every informer relists at once. The fix is to stop sending LISTs. With streaming lists (`WatchList`, on by default in 1.34+) an informer opens a watch with `sendInitialEvents=true`, and the server streams objects one at a time from the watch cache, followed by a bookmark marking the end of initial state; the upstream test held memory near 2 GB where classic LISTs reached about 20 GB. client-go uses it when `WatchListClient` is on (default since 1.35), so the action item for a custom controller is often just upgrading client-go.

**Q: A single client is flooding the API server. How does Kubernetes contain that without an admin intervening?**
**Short:** API Priority and Fairness classifies every request into a FlowSchema-selected priority level with its own concurrency share, so a flooding client queues or gets 429s instead of starving everyone else.
**API Priority and Fairness (APF)** assigns every request to a `PriorityLevelConfiguration` via a matching `FlowSchema`, and each `Limited` level gets a share (`nominalConcurrencyShares`) of the API server's total concurrency budget. A level can borrow seats that other levels leave idle, and the owner gets them back when its own demand returns. A client that exceeds its level's current limit either waits in a bounded queue or is rejected with HTTP 429. `leader-election` lends nothing, `system` (the nodes) lends at most 33% of its seats, and `workload-high` (kube-controller-manager and kube-scheduler) at most 50%, which keeps a hot-looping operator (§14) from starving the control loops. Diagnose it with `apiserver_flowcontrol_rejected_requests_total` and `apiserver_flowcontrol_current_inqueue_requests` per FlowSchema, not with generic API server latency alone.

**Q: etcd hit its NOSPACE alarm. Why doesn't raising `--quota-backend-bytes` fix it?**
**Short:** Raising the quota just delays the same alarm, because the fix is compacting old revisions and defragmenting the file, not giving the same unbounded growth more room.
Raising the quota buys a bigger window but does not address why the DB filled up — if the cause was unconditional writes or a disabled compaction retention, the larger quota fills again on the same trajectory. The actual fix is `etcdctl compact <revision>` (permitted even while NOSPACE is set, since it's the sanctioned recovery path), then `etcdctl defrag` per member to reclaim the file space compaction only freed internally, then `etcdctl alarm disarm` — compaction alone does not shrink the file, and the alarm does not clear itself. Prevent recurrence by keeping the API server's own compaction on (`--etcd-compaction-interval=5m` is the default, `0` turns it off), by stopping needless writes, and with alerts on `etcd_mvcc_db_total_size_in_bytes` well before the quota.

**Q: How do leader election and quorum interact for the controller-manager and scheduler in an HA control plane?**
**Short:** Every replica runs, but only the Lease-holding leader is active; losing quorum blocks the Lease renewal itself, so the whole control loop stalls, not just fails over.
kube-controller-manager and kube-scheduler run active-passive in HA: every replica starts, but only the one holding a `Lease` object (via `--leader-elect`) does work, defaulting to a 15-second lease duration and a 10-second renew deadline before a standby takes over. Because the Lease itself is an etcd-backed object, losing etcd quorum doesn't just stall reconciliation — it also blocks lease renewal, so a stuck leader can't be replaced until quorum returns; there is no failover path that bypasses etcd. This is why HA control-plane resilience is really etcd resilience wearing a different hat.

**Q: How can the API server answer a consistent LIST from its watch cache without returning stale data?**
**Short:** It asks etcd for a progress notification carrying the current revision, waits until the watch cache has applied that revision, then serves the list from memory.
A LIST with `resourceVersion` unset must reflect every write committed before the request, which historically meant a quorum read from etcd, and for a selector such as `spec.nodeName=n1` etcd still returned every pod for the API server to filter. With `ConsistentListFromCache` (beta 1.31, GA 1.34) the API server sends a watch progress request to etcd, gets back the current revision, blocks until its watch cache has caught up to at least that revision, and serves the filtered result from memory. The guarantee is the same as a quorum read; only the data path changes. It requires etcd 3.4.31+ or 3.5.13+, because earlier versions had bugs in progress notifications, and the API server falls back to etcd reads when it detects an older etcd.

**Q: What problem does coordinated leader election solve during a control-plane upgrade?**
**Short:** Plain Lease election lets any replica lead, including a newer controller-manager talking to an older API server; coordinated election picks the candidate with the oldest emulation version so skew rules hold.
With plain `--leader-elect`, the first replica to take the `Lease` leads, so during a rolling upgrade from 1.36 to 1.37 a 1.37 kube-controller-manager can become leader while some API servers still run 1.36, breaking the rule that controllers never run ahead of the API server. Coordinated leader election (beta since 1.33, off by default, needs the `coordination.k8s.io/v1beta1` API) has each replica publish a `LeaseCandidate` with its binary and emulation version, and a coordinator in the API server assigns the Lease using `OldestEmulationVersion`: lowest emulation version first, then lowest binary version, then oldest candidate. Leadership moves to the new version only once every candidate has been upgraded. It changes who leads, not how fast failover happens; lease duration and renew deadline still govern that.

**Q: What's the Kubernetes version-skew policy, and what does it constrain during an upgrade?**
**Short:** kube-apiserver leads the upgrade; kubelet may trail it by up to three minor versions, and every HA apiserver instance must stay within one minor version of the others.
kube-apiserver is upgraded first and is the ceiling every other component tracks: kube-controller-manager, kube-scheduler, and cloud-controller-manager may be up to one minor version older; kubelet may be up to three minor versions older (two, for kubelet versions before 1.25); and kubectl may be one minor version older or newer. In an HA cluster the newest and oldest kube-apiserver replicas must themselves stay within one minor version during a rolling upgrade, which is what makes "upgrade the whole control plane, then the nodes, oldest kubelets last" the only supported order; skipping straight from N to N+2 anywhere in the chain is unsupported and can desync RBAC/API behavior mid-rollout. Skew is not the only upgrade gate; read each release's removals first. For 1.37: static Pods may no longer reference Secrets or ConfigMaps (for example via `configMapRef` or `secretRef`), and the `PreventStaticPodAPIReferences` gate that allowed opting out is gone, so such a static Pod no longer runs after the kubelet upgrade; `kube-dns` is deprecated in favor of CoreDNS, with no kube-dns packages expected after 1.40; and since 1.35 the kubelet refuses to start on cgroup v1 nodes by default (see [Linux and OS fundamentals](../linux_and_os_fundamentals/linux_and_os_fundamentals.md)).

**Q: Your control plane is three minors behind. How do you plan the upgrade so you drain every node only once?**
**Short:** Step the control plane one minor at a time while nodes stay within the three-minor kubelet skew, then replace node pools once, straight to the target version.
The API server may not skip a minor, so 1.34 to 1.37 is three control-plane upgrades. Kubelets may be up to three minors older than the API server and never newer, so 1.34 nodes remain supported at every step (skew 1, 2, then 3), and the node pools can be replaced once, directly to 1.37, after the last control-plane step. That turns three drains of every node into one, which removes most of the risk, since drains are where PodDisruptionBudgets and capacity limits bite. Two conditions: fix API versions the targets stop serving and confirm add-on support before the first step, and finish the node replacement before the next control-plane upgrade, because nodes already three minors behind block it. The full runbook is in [cluster_lifecycle_and_fleet_upgrades](cluster_lifecycle_and_fleet_upgrades.md).

---

## 13. Best Practices

- Run an **HA control plane** (3/5 etcd) or use a **managed** one; take **scheduled, tested etcd backups**.
- **Monitor API server and etcd** (request latency, etcd DB size vs quota, defrag, leader changes).
- Protect the API server: efficient informer-based controllers, label/field selectors, rate limits, pagination.
- Keep **admission webhooks fast and fail-safe** (timeouts, `failurePolicy` chosen deliberately).
- On a self-managed cluster, confirm that **`NodeRestriction`** is enabled, and alert on any `APIService` that is not `Available`.
- Use **GitOps** for desired state so changes are auditable and drift is detected (see [gitops_argocd_flux](../gitops_argocd_flux/gitops_argocd_flux.md)).
- Prefer **many smaller clusters** to limit blast radius unless fleet overhead dominates.
- Upgrade **every minor** (about every four months): latest patch first, control plane one minor at a time, node pools replaced once; runbook in [cluster_lifecycle_and_fleet_upgrades](cluster_lifecycle_and_fleet_upgrades.md).
- Right-size: don't adopt Kubernetes for a single app a PaaS could run.

---

## 14. Case Study

### Scenario: A 4,000-pod cluster grinds to a halt; apps are fine but everything is slow

A growing platform team notices `kubectl` taking 10+ seconds, rollouts stalling, and HPA reacting minutes late — yet application CPU/memory dashboards are green. The cluster has one custom "label-sync" operator deployed last week.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    s1(["kubectl slow"])
    s2(["rollouts lag"])
    s3(["HPA delayed"])
    bottleneck{"control-plane bottleneck<br/>(NOT workloads)"}
    m1("apiserver_request_duration<br/>P99 = 8s (was 50ms)")
    m2("apiserver inflight<br/>requests saturated")
    m3[("etcd_disk_wal_fsync slow<br/>DB 1.9GiB / 2GiB quota")]
    culprit(("label-sync operator:<br/>LISTs all pods every 2s,<br/>hot-loop PATCH"))

    s1 --> bottleneck
    s2 --> bottleneck
    s3 --> bottleneck
    bottleneck --> m1
    bottleneck --> m2
    bottleneck --> m3
    m1 --> culprit
    m2 --> culprit
    m3 --> culprit

    class s1,s2,s3 io
    class bottleneck lossN
    class m1,m2 req
    class m3 base
    class culprit lossN
```

*Symptom map: three user-visible symptoms and the control-plane metrics behind them all trace back to one operator treating the API server and etcd as free — the root cause confirmed below.*

```go
// BROKEN: the operator's core loop. Its rest.Config sets QPS = -1, which turns off
// client-go's own limiter (5 requests per second by default).
func (o *Operator) run() {
  for {
    pods, _ := o.client.CoreV1().Pods("").List(ctx, metav1.ListOptions{}) // 4000 objects, every 2s
    for _, p := range pods.Items {
      // sets the label and a "last-synced" time, so every patch changes the pod -> new etcd revision
      go o.client.CoreV1().Pods(p.Namespace).Patch(...)
    }
    time.Sleep(2 * time.Second)
  }
}
```

```go
// FIX: informer cache (one watch), reconcile only changed pods, rate-limited workqueue,
// and idempotent patch (skip when label already correct -> no needless etcd writes).
informer := factory.Core().V1().Pods().Informer()
informer.AddEventHandler(cache.ResourceEventHandlerFuncs{
  UpdateFunc: func(_, obj any) { queue.Add(key(obj)) },   // react to deltas only
})
// worker:
for key := range queue {                    // rate-limited workqueue
  pod := lister.Get(key)                     // from local cache, not the apiserver
  if desiredLabel(pod) == pod.Labels["team"] { continue }  // idempotent: no write if unchanged
  patchLabel(pod)                            // one bounded write
}
```

### Sizing the damage: what that loop actually costs

The broken loop's numbers are all in the code above; multiplying them out is what turns "this operator is inefficient" into "this operator is the outage":

```
readLoad   = objectCount / interval
writeLoad  = objectCount / interval          (because the patch is unconditional)
etcdGrowth = writeLoad x revisionsPerWrite   (every patch writes a new time, so a new revision)
```

**The idea behind it.** "One `List` of everything on a 2-second timer is not one request — it is a sustained request rate equal to the whole cluster's object count divided by your sleep."

The dangerous term is `objectCount`, because it grows with the cluster while `interval` stays whatever the author hardcoded. The loop was harmless in a 40-pod dev cluster and lethal at 4,000 pods; nothing about the code changed.

| Symbol | What it is |
|--------|------------|
| `objectCount` | `4000` pods — every one deserialized on every pass, no field selector |
| `interval` | The hardcoded `time.Sleep(2 * time.Second)` |
| `revisionsPerWrite` | 1 per patch, because each one writes a new `last-synced` time. The API server skips the etcd write only when a patch changes nothing at all |
| inflight limit | The apiserver's concurrency cap; saturating it queues *every other* component |
| `etcdGrowth` | Why the DB reached `1.9 GiB` against the default `2 GiB` quota |

**Walk one example.** Broken versus fixed, at steady state with no pods actually changing:

```
                              BROKEN (list+patch every 2s)     FIXED (informer + idempotent)
  object reads / sec          4000 / 2      = 2,000            0 (served from local cache)
  etcd writes / sec           4000 / 2      = 2,000            0 (no diff -> no patch)
  etcd writes / hour          2,000 x 3600  = 7,200,000        0
  apiserver P99                              8 s                45 ms

  P99 improvement: 8000 ms / 45 ms = ~178x
```

Seven million writes an hour, none of which change anything except a time stamp, is the whole story: it saturates the inflight limit (starving the scheduler, HPA, and `kubectl` alike), and each revision is retained until compaction, which is what walked the DB to 95% of its 2 GiB quota with only 0.1 GiB of headroom left. The idempotent guard — `if desiredLabel(pod) == pod.Labels["team"] { continue }` — takes the steady-state write rate to literally zero, which is a far bigger win than merely making the writes cheaper.

Operationally the team also defragmented etcd (`etcdctl defrag`) to reclaim space below the quota and added alerts on `apiserver_current_inflight_requests` and `etcd_mvcc_db_total_size_in_bytes`.

**Outcome:** API server P99 returned from 8 s to ~45 ms, etcd DB shrank after defrag and stopped growing (idempotent writes), and rollouts/HPA returned to normal latency. The root cause was never the workloads — it was an operator that treated the API server and etcd as free.

**Discussion questions:**
1. Why did application dashboards stay green while the whole cluster was "slow"? (The bottleneck was the control plane, not workload resources.)
2. How does an informer cache reduce API server load versus repeated `List()` calls?
3. What two metrics would have alerted you *before* this became an outage, and what thresholds would you set?

---

**Cross-references:** [kubernetes_workloads_and_objects](../kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) (the objects controllers manage), [kubernetes_networking](../kubernetes_networking/kubernetes_networking.md) (kube-proxy, Services), [kubernetes_scheduling_and_autoscaling](../kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) (the scheduler in depth), [kubernetes_operators_and_crds](../kubernetes_operators_and_crds/kubernetes_operators_and_crds.md) (extend the controller model), [container_runtimes_and_oci](../container_runtimes_and_oci/container_runtimes_and_oci.md) (kubelet → CRI), [`case_studies/cross_cutting/kubernetes_production_hardening.md`](../case_studies/cross_cutting/kubernetes_production_hardening.md).
