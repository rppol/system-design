# Container Runtimes & OCI

> Phase 2 — Containers & Kubernetes · Difficulty: Advanced

> **Version anchor (2026-12-22).** **containerd v2.3** (2026-04-30) is the current LTS line (latest patch v2.3.8, 2026-12-03). **containerd v2.4.0** (2026-09-16, latest v2.4.3) is a non-LTS release that removes deprecated config (`enable_cdi`, the CNI `bin_dir`, the OTLP `endpoint`/`protocol`/`insecure` settings, and `restore` in CreateContainer) and defaults `UserNamespacesHostNetwork` to true. **Kubernetes 1.35 is the last release that supports containerd 1.x**, and containerd 2.0+ is required before upgrading a node's kubelet to 1.36 (kubernetes.io, 2025-12-17); **containerd 1.7's extended support ended in September 2026**, so 1.x is unsupported; **runc v1.6.1** (2026-12-18); **CDI spec v1.1.2** (2026-11-12); **OCI Image Spec v1.1.1** (2025-03-03) and **Runtime Spec v1.3.0** (2025-11-04); **CRI-O's release train tracks each Kubernetes minor 1:1** (its 1.35.x line ships alongside Kubernetes 1.35).

When Kubernetes "runs a container," Docker is not involved in production — a CRI runtime (containerd or CRI-O) pulls the image, sets up namespaces/cgroups, and hands off to a low-level OCI runtime (runc) that actually `execve`s the process. Understanding this stack explains the "dockershim removal", why a node can run pods without Docker installed, and how sandboxed runtimes (gVisor, Kata) provide stronger isolation.

---

## 1. Concept Overview

The runtime stack has three layers, standardized by the **OCI (Open Container Initiative)**:

1. **High-level runtime (CRI)** — `containerd`, `CRI-O`. Manages images, snapshots, the container lifecycle, and implements Kubernetes' **Container Runtime Interface (CRI)** gRPC API the kubelet calls.
2. **Low-level/OCI runtime** — `runc` (default), `crun`, `gVisor (runsc)`, `Kata`. Given an OCI bundle (rootfs + `config.json`), it creates the namespaces/cgroups and starts the process.
3. **Shim** — a small process that keeps containers running independently of the runtime daemon (so restarting containerd doesn't kill pods). containerd's `runc.v2` shim groups on the CRI sandbox id, so under Kubernetes one shim serves every container in a pod.

The **OCI specs** define three things: the **image spec** (v1.1.1, layered image format), the **runtime spec** (v1.3.0, the `config.json` bundle a runtime consumes), and the **distribution spec** (registry pull/push API). Because these are open standards, an image built by Docker runs on containerd, and runc can be swapped for gVisor transparently.

**Where containerd itself stands:** the project is on the **2.x line** (2.3 is the current LTS, cut 2026-04-30; 2.4, released 2026-09-16, is a non-LTS line). **Kubernetes 1.35 is the last release the project supports running against containerd 1.x**: a node must be upgraded to containerd 2.0 or later before its kubelet moves to 1.36, and containerd 1.7, the final 1.x LTS, reached the end of its extended support in September 2026. CRI-O sidesteps this migration: its release train tracks the Kubernetes minor version 1:1, so there is no separate CRI-O 1.x/2.x runtime line to move off.

See also: [Agent Runtime and Sandbox Fleet Operations](../../mlops/agent_runtime_and_sandbox_fleet_operations/agent_runtime_and_sandbox_fleet_operations.md) for how gVisor, Kata and Firecracker sandboxes are pooled and operated as a fleet.

---

## 2. Intuition

> **One-line analogy**: It's a kitchen brigade — the kubelet is the head chef placing orders (CRI), containerd is the sous-chef managing inventory and prep (images, snapshots, lifecycle), and runc is the line cook who actually fires the dish (creates namespaces and starts the process). Each has a narrow, well-defined job and a standard ticket format (OCI).

**Mental model**: The kubelet never talks to runc directly. It speaks CRI gRPC to containerd, which prepares an OCI bundle and invokes runc to spawn the process, then steps back — a shim holds the container open. Swapping the line cook (runc → gVisor) changes *how* isolation is done without changing any ticket above it.

**Why it matters**: Knowing this stack lets you debug nodes with `crictl` when `docker` isn't installed, understand why "Docker was removed from Kubernetes" didn't break your images (they're OCI, and containerd already ran them), and choose stronger isolation (gVisor/Kata) for untrusted multi-tenant workloads.

**Key insight**: "Docker" was always a bundle — CLI + builder + daemon + containerd + runc. Kubernetes only ever needed the bottom of that stack. Removing the Docker-specific shim (dockershim, removed in 1.24) just cut out a translation layer; containerd/CRI-O run your OCI images natively.

---

## 3. Core Principles

1. **Separation of concerns via OCI.** Image format, runtime bundle, and registry API are independent standards.
2. **CRI decouples kubelet from runtime.** Any CRI-compliant runtime plugs in (containerd, CRI-O).
3. **Shims provide daemon independence.** Restarting containerd must not kill running pods.
4. **runc is the reference, not the only, OCI runtime.** Swap it for stronger isolation (gVisor, Kata) or speed (crun).
5. **Isolation is a spectrum.** Shared-kernel namespaces (runc) → user-space kernel (gVisor) → lightweight VM (Kata/Firecracker).
6. **Snapshotters manage layers.** overlayfs by default; pluggable (e.g., stargz for lazy pulling).

---

## 4. Types / Architectures / Strategies

### The runtime stack

| Layer | Examples | Role |
|-------|----------|------|
| Orchestrator | kubelet | Schedules pods, calls CRI |
| CRI runtime | containerd, CRI-O | Image mgmt, snapshots, lifecycle, CRI server |
| Shim | `containerd-shim-runc-v2` | Keeps a pod's containers alive independent of daemon |
| OCI runtime | runc, crun, runsc (gVisor), kata | Creates namespaces/cgroups, starts process |

### Isolation models

| Runtime | Isolation mechanism | Overhead | Use |
|---------|---------------------|----------|-----|
| runc | Shared host kernel + namespaces/cgroups | Minimal | Default, trusted workloads |
| crun | Same as runc, C-based (faster, lower mem) | Minimal | High pod-density nodes |
| gVisor (runsc) | User-space kernel intercepts syscalls | Moderate (syscall cost) | Untrusted/multi-tenant code |
| Kata Containers | Each pod in a lightweight VM, shared by its containers (Firecracker/QEMU) | Higher (VM boot, memory) | Strong isolation, hostile multi-tenancy |

```mermaid
quadrantChart
    title Isolation Strength vs Performance Overhead
    x-axis Low Overhead --> High Overhead
    y-axis Weak Isolation --> Strong Isolation
    quadrant-1 Strong isolation, high cost
    quadrant-2 Strong isolation, low cost
    quadrant-3 Weak isolation, low cost
    quadrant-4 Weak isolation, high cost
    runc: [0.1, 0.15]
    crun: [0.05, 0.15]
    gVisor: [0.55, 0.6]
    Kata Containers: [0.85, 0.92]
```

*runc and crun sit in the cheap/weak-isolation corner — minimal overhead because both share the host kernel. gVisor's user-space kernel buys real isolation at a moderate syscall-interception cost, while Kata's per-pod VM lands in the strong-isolation/high-overhead corner, trading VM boot time and memory for hardware-level separation.*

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

    kubelet(["kubelet"]) -->|"CRI gRPC over<br/>containerd.sock"| containerd("containerd")
    containerd -->|"image pull<br/>OCI distribution"| snap{"snapshotter<br/>overlayfs"}
    snap -->|"unpack layers to<br/>OCI bundle"| shim("containerd-shim-runc-v2")
    shim -->|"clone() CLONE_NEW*<br/>+ cgroup writes"| runc{"runc"}
    runc --> app(["app process<br/>PID 1 in ns"])
    runc -.->|"swap for<br/>stronger isolation"| runsc(["runsc (gVisor)"])

    class kubelet io
    class containerd req
    class snap,runc mathOp
    class shim base
    class app train
    class runsc frozen
```

*The kubelet never talks to runc directly — it speaks CRI gRPC to containerd, which pulls and unpacks the image via a snapshotter, then hands off to the pod's shim, which invokes runc. Swapping runc for runsc (gVisor) changes two boxes: the shim binary (`containerd-shim-runsc-v1`) and the OCI runtime. The kubelet, containerd and the image are unchanged.*

```
OCI bundle that runc consumes

  /bundle/
    config.json     <- runtime spec: process, env, mounts, namespaces, cgroups, caps
    rootfs/         <- the unioned image filesystem
```

---

## 6. How It Works — Detailed Mechanics

### Debugging with crictl (the docker CLI replacement on nodes)

```bash
# On a node where Docker isn't installed, talk to the CRI runtime directly:
crictl ps                         # running containers (CRI view)
crictl pods                       # pod sandboxes
crictl images                     # images known to containerd
crictl logs <container-id>        # container logs
crictl inspect <container-id>     # OCI config, mounts, state
ctr -n k8s.io containers ls       # containerd-native (namespace k8s.io)
```

### The OCI runtime spec (config.json excerpt)

```json
{
  "process": {
    "args": ["nginx", "-g", "daemon off;"],
    "user": {"uid": 101, "gid": 101},
    "capabilities": {"bounding": ["CAP_NET_BIND_SERVICE"]}
  },
  "linux": {
    "namespaces": [{"type": "pid"}, {"type": "network"}, {"type": "mount"}],
    "resources": {"memory": {"limit": 536870912}, "cpu": {"quota": 50000, "period": 100000}}
  }
}
```

containerd generates this from the pod spec; runc reads it and makes the `clone()`/cgroup syscalls.

### Selecting a runtime per workload with RuntimeClass

```yaml
# Define a non-default runtime once:
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: gvisor
handler: runsc          # maps to a containerd runtime handler
---
# Opt a Pod into it (e.g., for untrusted tenant code):
apiVersion: v1
kind: Pod
spec:
  runtimeClassName: gvisor    # this pod runs under gVisor; others stay on runc
  containers:
    - name: untrusted
      image: tenant/job:latest
```

### Registering the handler in containerd

A RuntimeClass is only a name in the Kubernetes API. The `handler` string must match a runtime table in each node's containerd config, and Kubernetes does not create that table.

```toml
# /etc/containerd/config.toml on every node in the sandbox pool
version = 3

[plugins."io.containerd.cri.v1.runtime".containerd]
  default_runtime_name = "runc"          # used by pods with no runtimeClassName

[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runc]
  runtime_type = "io.containerd.runc.v2"
  [plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runc.options]
    SystemdCgroup = true

# The last segment, "runsc", is the handler name.
[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc]
  runtime_type = "io.containerd.runsc.v1"

# crun uses the runc shim with another binary, so only BinaryName differs.
[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.crun]
  runtime_type = "io.containerd.runc.v2"
  [plugins."io.containerd.cri.v1.runtime".containerd.runtimes.crun.options]
    BinaryName = "/usr/local/bin/crun"
    SystemdCgroup = true
```

`runtime_type` selects the **shim binary**. containerd turns `io.containerd.runsc.v1` into the file name `containerd-shim-runsc-v1` and looks for it in its `PATH`. A sandbox runtime therefore needs three things on the node: the shim binary, the runtime binary (`runsc`), and the config table.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pod(["Pod<br/>runtimeClassName:<br/>gvisor"]) --> rc("RuntimeClass gvisor<br/>handler: runsc")
    rc --> table("containerd table<br/>runtimes.runsc")
    table --> shim("containerd-shim-<br/>runsc-v1")
    shim --> bin(["runsc"])

    class pod io
    class rc mathOp
    class table base
    class shim frozen
    class bin train
```

*Four names are resolved in order. The first two live in the Kubernetes API and the last two on the node, so a mismatch shows up only when a pod lands there.*

```bash
systemctl restart containerd             # running pods survive, because the shims hold them
containerd config dump | grep -A3 'runtimes.runsc'
crictl info | grep -A5 runsc             # the handler as the kubelet sees it
```

Roll the config out to a labelled node pool, and put that label in the RuntimeClass. The scheduler then sends sandboxed pods only to nodes that have the handler, and `overhead` reserves the memory that the sandbox itself uses:

```yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: {name: gvisor}
handler: runsc
scheduling:
  nodeSelector: {sandbox: gvisor}
overhead:
  podFixed: {memory: 64Mi, cpu: 50m}     # example values: measure your own sandbox
```

**Config versions.** The plugin ID `io.containerd.cri.v1.runtime` belongs to config `version = 3`, which needs containerd 2.0. A `version = 2` file uses `io.containerd.grpc.v1.cri`, and mixing the two IDs in one file is a common reason for a handler that does not appear. containerd 2.3 added `version = 4`. An older file is converted in memory at each start, and the file on disk does not change. `containerd config migrate` prints the converted file. Keep the old version until you no longer need to roll back, because an older containerd cannot read a newer file.

### Device injection with CDI

A GPU container needs more than `/dev/nvidia0`. It also needs driver libraries that match the host kernel module, environment variables, and sometimes a hook. Before CDI, each vendor patched this in with its own runtime wrapper. The **Container Device Interface (CDI)** replaces the wrapper with a file that any runtime can read.

```yaml
# /var/run/cdi/example.yaml, written by the vendor's tool or device driver
cdiVersion: "0.6.0"
kind: vendor.example/gpu               # vendor/class
devices:
  - name: "0"                          # full name: vendor.example/gpu=0
    containerEdits:
      deviceNodes:
        - path: /dev/gpu0
containerEdits:                        # applied once for any device in this file
  env:
    - VENDOR_VISIBLE=1
  mounts:
    - hostPath: /usr/lib/libvendor.so.1
      containerPath: /usr/lib/libvendor.so.1
      options: [ro, nosuid, nodev, bind]
```

The runtime scans two directories: `/etc/cdi` for static files and `/var/run/cdi` for generated ones. When a request names `vendor.example/gpu=0`, containerd merges the matching edits into the OCI `config.json` before it calls runc. runc sees an ordinary spec, so runc, crun, and any other OCI runtime need no vendor code.

On Kubernetes, a device plugin or a DRA driver returns the CDI names and the kubelet passes them over the CRI (see [device_scheduling_and_dra](../kubernetes_scheduling_and_autoscaling/device_scheduling_and_dra.md)). Outside Kubernetes you name the device yourself:

```bash
nvidia-ctk cdi generate --output=/var/run/cdi/nvidia.yaml
nvidia-ctk cdi list                              # nvidia.com/gpu=0, nvidia.com/gpu=all, ...
podman run --rm --device nvidia.com/gpu=0 ubuntu nvidia-smi -L
docker run --rm --device nvidia.com/gpu=0 ubuntu nvidia-smi -L   # on by default since 28.2.0
```

containerd 2.4 removed the `enable_cdi` option because CDI is always on. CRI-O enables it by default. **The file goes stale.** It names driver libraries by path and version, so a host driver upgrade that does not regenerate it leaves mounts that point at missing files, and the container fails at creation.

### User namespaces: the runtime's part

`hostUsers: false` in a pod spec is a request to the runtime. The policy, the UID arithmetic, and the security argument are in [kubernetes_security](../kubernetes_security/kubernetes_security.md). This is what has to be true on the node for the request to work:

| Layer | Requirement | Reason |
|-------|-------------|--------|
| Kernel | Linux 6.3 or later | tmpfs supports idmapped mounts from 6.3, and Kubernetes mounts Secrets and service account tokens on tmpfs |
| CRI runtime | containerd 2.0 or CRI-O 1.25 | Creates the user namespace and passes the mapping to the OCI runtime |
| OCI runtime | runc 1.2 or crun 1.9 | Sets up the ID-mapped mounts |
| Volumes | A filesystem with idmap support | An NFS client mount does not have it |

An **idmapped mount** is what makes this affordable. Files in an image layer belong to host UID 0. In a pod whose UID 0 is host UID 131072, those files would look like they belong to nobody. Without idmapped mounts, the runtime must copy the image and `chown` each file for each pod. With them, the kernel translates the owner at the mount, the disk is not touched, and pods share the same layers.

<!-- clip files-look-ownerless-until-the-mount-translates -->

```bash
# In the container: UID 0 maps to a high host UID, in a range of 65536.
kubectl exec build-job -- cat /proc/self/uid_map
#          0     131072      65536

# A volume on a filesystem without idmap support fails at container creation:
#   failed to set MOUNT_ATTR_IDMAP on /var/lib/kubelet/pods/.../nfs: invalid argument
```

### The containerd 1.x → 2.x runtime boundary (Kubernetes 1.35 / 1.36)

Kubernetes 1.35 is the **last** release the project supports running against containerd 1.x;
from **1.36** onward, containerd 2.0+ is the expected runtime. The 1.35 kubelet exposes a
`kubelet_cri_losing_support` metric specifically so operators can find nodes still on
containerd 1.x before they upgrade the kubelet past it — moving the kubelet first leaves the
node on an unsupported combination. containerd 1.7, the last 1.x LTS, reached the end of
its extended support in **September 2026**, so no 1.x release receives fixes; move nodes to
the 2.3 LTS line.

```bash
crictl version | grep RuntimeVersion   # containerd 2.x.y  <- required before kubelet -> 1.36
containerd --version                   # same check, run directly on the host
```

CRI-O has no equivalent cliff: its release train tracks the Kubernetes minor version 1:1
(CRI-O 1.35.x ships alongside Kubernetes 1.35), so upgrading Kubernetes and upgrading CRI-O
are the same event rather than two runtimes drifting apart.

### Why the shim exists

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    running("containerd<br/>running") --> upgrade{"upgrade /<br/>restart triggered"}
    upgrade -.->|"daemon down<br/>briefly"| down(["containerd<br/>briefly unavailable"])
    upgrade --> shim("pod's shim<br/>parented independently")
    shim --> proc(["app process<br/>keeps running"])
    down -->|"daemon<br/>returns"| back("containerd<br/>back up")
    shim -.->|"reports exit<br/>status"| back

    class running,back train
    class upgrade mathOp
    class down lossN
    class shim base
    class proc train
```

*Restarting containerd never kills a running container because each one is parented to its pod's shim, not to containerd — the shim keeps the process alive through the brief outage and reports its exit status back once containerd returns. Without shims, upgrading the runtime daemon would kill every pod on the node.*

<!-- clip daemon-restarts-and-the-shim-keeps-the-app -->

---

## 7. Real-World Examples

- **dockershim removal (Kubernetes 1.24, 2022)**: the kubelet stopped supporting Docker via a special shim; clusters moved to containerd/CRI-O. Images kept working because they're OCI — only the node's runtime plumbing changed.
- **AWS Fargate microVM isolation**: each Fargate task runs inside its own Firecracker microVM, so untrusted tenant workloads share no kernel and can't escape to the host or each other.
- **AWS Lambda / Firecracker**: Firecracker microVMs (which Kata can use) boot in ~125 ms, giving VM-grade isolation with near-container density — the model behind Lambda and Fargate.
- **GKE Sandbox (gVisor)**: Google offers `runsc` as a RuntimeClass so a single cluster can run trusted workloads on runc and untrusted ones on gVisor.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| CRI runtime | containerd (lean, ubiquitous) | CRI-O (K8s-only, Red Hat) | Ecosystem/distro alignment |
| OCI runtime | runc (default, Go) | crun (C, faster, lower mem) | Pod density, startup speed |
| Isolation | runc (fast, shared kernel) | gVisor/Kata (strong, overhead) | Trust level of workload |
| Isolation on runc | Host user namespace | Pod user namespace | Any volume works vs container root has no host privilege |
| Device injection | Vendor runtime wrapper | CDI file | Works with old runtimes vs one format for every runtime |
| gVisor vs Kata | gVisor (no VM, syscall cost) | Kata (real VM, boot+RAM cost) | Compatibility vs isolation strength |
| Debug tooling | `crictl`/`ctr` (CRI-native) | none (distroless nodes) | Familiarity vs minimalism |

---

## 9. When to Use / When NOT to Use

**Care about the runtime layer when:** debugging node-level container issues, running untrusted/multi-tenant code (choose gVisor/Kata via RuntimeClass), optimizing pod density/startup (crun), or migrating off Docker shim.

**Don't over-engineer when:** you run trusted first-party workloads — the default containerd + runc is the right answer and tuning the runtime adds complexity without benefit.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    trust{"workload trust<br/>level?"}
    compat{"exotic syscalls or<br/>need full VM parity?"}
    density{"need max pod density<br/>or fastest startup?"}
    kata(["Kata<br/>lightweight VM"])
    gvisor(["gVisor<br/>user-space kernel"])
    crun(["crun<br/>C-based OCI runtime"])
    runc(["runc<br/>default OCI runtime"])

    trust -->|"untrusted /<br/>multi-tenant"| compat
    trust -->|"trusted<br/>first-party"| density
    compat -->|"yes"| kata
    compat -->|"no / unsure"| gvisor
    density -->|"yes"| crun
    density -->|"no, default"| runc

    class trust,compat,density mathOp
    class kata frozen
    class gvisor mathOp
    class runc base
    class crun train
```

*Trust level is the first fork: untrusted/multi-tenant code needs gVisor or Kata (choose Kata when the workload needs broader syscall parity and can absorb VM boot cost); trusted first-party workloads stay on runc by default, moving to crun only when pod density or startup latency is the binding constraint.*

---

## 10. Common Pitfalls

**Pitfall 1 — Assuming you need Docker on Kubernetes nodes.**

```bash
# BROKEN mental model: "kubectl exec failing means I should install Docker on the node"
docker ps    # command not found — there is no Docker daemon; this is expected on containerd nodes
```

```bash
# FIX: use the CRI-native tools that talk to containerd directly.
crictl ps                      # list containers
crictl logs <id>               # logs
crictl exec -it <id> sh        # exec (if the image has a shell)
```

**Pitfall 2 — Running untrusted code on runc.** A tenant's malicious workload on shared-kernel runc is one kernel CVE away from host compromise. FIX: isolate untrusted workloads with a `RuntimeClass` pointing to gVisor or Kata, accepting the overhead for the isolation.

**Pitfall 3 — gVisor compatibility surprises.** gVisor implements a *subset* of Linux syscalls in user space; some apps using exotic syscalls, raw `/proc` features, or certain `mmap` patterns misbehave. FIX: test the specific workload under gVisor before adopting it broadly; don't assume 100% syscall parity.

**Pitfall 4: A RuntimeClass with no handler behind it.** The API server accepts any `handler` string, so the mistake appears only when a pod reaches a node.

```yaml
# BROKEN: the containerd table is runtimes.runsc, and the handler says gvisor.
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: {name: gvisor}
handler: gvisor
# Pod event: FailedCreatePodSandBox ... no runtime for "gvisor" is configured
```

```yaml
# FIX: handler equals the containerd table name, and the pod can land only where the table exists.
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: {name: gvisor}
handler: runsc
scheduling:
  nodeSelector: {sandbox: gvisor}
```

The failure is on the safe side: the pod does not start on runc instead.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| containerd | Default CRI runtime; image/snapshot/lifecycle. On the 2.x line (2.3 current LTS, 2.4 non-LTS); Kubernetes 1.35 is the last release supporting containerd 1.x |
| CRI-O | K8s-focused CRI runtime (OpenShift); release train tracks the Kubernetes minor version 1:1, no 1.x/2.x migration |
| runc | Reference OCI runtime (v1.6.1 current) |
| crun | Faster C-based OCI runtime |
| gVisor (runsc) | User-space kernel sandbox |
| Kata Containers | One lightweight VM for each pod |
| Firecracker | MicroVM (Lambda/Fargate underpinning) |
| `crictl` / `ctr` | CRI / containerd debugging CLIs |
| RuntimeClass | K8s API to select runtime per pod |
| `containerd config dump` / `migrate` | Print the merged config with defaults, or convert a file to the newest config version |
| CDI and `nvidia-ctk cdi` | Device description files, and the NVIDIA tool that generates them |

---

## 12. Interview Questions with Answers

**Q: Walk through what happens when the kubelet starts a pod.**
**Short:** The kubelet calls the CRI runtime over gRPC to prep an OCI bundle, then containerd spawns a shim that invokes runc, which clones namespaces, writes cgroup limits, and execs the entrypoint.
The kubelet calls the CRI runtime (containerd/CRI-O) over gRPC to create a pod sandbox, pull/unpack the image into an OCI bundle (rootfs + config.json) via a snapshotter, and start containers. containerd spawns a shim for the pod and invokes the OCI runtime (runc), which makes the `clone()` syscall with namespace flags and writes cgroup limits, then `execve`s the entrypoint. The shim keeps the containers alive independent of the containerd daemon.

**Q: What is the CRI and why does it exist?**
**Short:** The CRI is a gRPC API the kubelet uses to manage pods and images, decoupling Kubernetes from any specific runtime so compliant runtimes plug in interchangeably.
The Container Runtime Interface is a gRPC API the kubelet uses to manage pods/containers/images, decoupling Kubernetes from any specific runtime. Before CRI, runtime support was hardcoded; with CRI, any compliant runtime (containerd, CRI-O) plugs in interchangeably. It's why "removing dockershim" was possible without breaking workloads.

**Q: Did "Docker removal from Kubernetes" break container images?**
**Short:** No — images stayed OCI-standard and kept running unchanged; only dockershim, the kubelet's Docker-daemon adapter, was removed, so node-side `docker` CLI workflows had to move to `crictl`.
No. Images are OCI-standard, and containerd (which Docker itself uses) already ran them. What was removed (1.24) was *dockershim* — the kubelet's special adapter to the Docker daemon. Clusters switched the kubelet to talk CRI directly to containerd/CRI-O; the same images run unchanged. Only `docker`-CLI-on-the-node workflows had to move to `crictl`.

**Q: What are the three OCI specifications?**
**Short:** The image spec defines the layered content-addressed format, the runtime spec defines the bundle a low-level runtime consumes, and the distribution spec defines the registry pull/push API.
The **image spec** (layered, content-addressed image format), the **runtime spec** (the bundle — rootfs + `config.json` — that a low-level runtime consumes to create a container), and the **distribution spec** (the registry pull/push HTTP API). Together they make images portable and runtimes interchangeable across the ecosystem.

**Q: runc vs gVisor vs Kata: how do they differ in isolation?**
**Short:** runc shares the host kernel via namespaces for speed, gVisor interposes a user-space kernel to intercept syscalls, and Kata runs each pod in a lightweight VM for hardware-level isolation.
runc uses host-kernel namespaces/cgroups — fast but shares the kernel (a kernel exploit can escape). gVisor (runsc) interposes a user-space kernel that intercepts syscalls, isolating the host kernel at the cost of syscall overhead and partial compatibility. Kata runs each pod in a lightweight VM (Firecracker/QEMU), and the containers of the pod share that VM. This gives hardware-virtualization isolation at the cost of VM boot time and memory for each pod.

**Q: Why does a container runtime use a shim process?**
**Short:** A shim parents the container process so it survives the containerd daemon restarting, letting the runtime upgrade without killing running pods, and reports exit status back to containerd.
The shim is a small process that parents the container so it survives restarts/upgrades of the containerd daemon — you can upgrade the runtime without killing running pods. It also reports the container's exit status back to containerd and handles I/O streams. containerd's `runc.v2` shim groups on the CRI `io.kubernetes.cri.sandbox-id` label, so all containers in one pod share a single shim rather than paying for one process each. Without a shim, the container's lifecycle would be tied to the daemon's.

**Q: How do you run a specific workload under a different runtime?**
**Short:** Define a `RuntimeClass` mapping to a handler like `runsc`, then set `runtimeClassName` on the Pod, letting one cluster run trusted workloads on runc and untrusted ones on gVisor or Kata.
Define a `RuntimeClass` mapping to a containerd handler (e.g., `runsc` for gVisor), then set `runtimeClassName` on the Pod. This lets a single cluster run trusted workloads on runc and untrusted/multi-tenant ones on gVisor/Kata, choosing isolation per workload rather than per cluster.

**Q: A pod with a RuntimeClass is stuck in ContainerCreating with "no runtime for runsc is configured". What is wrong?**
**Short:** The node's containerd config has no runtime table whose name matches the RuntimeClass handler, so the sandbox cannot be created on that node.
The node's containerd config has no table named after the RuntimeClass `handler`. The table is `[plugins."io.containerd.cri.v1.runtime".containerd.runtimes.runsc]`, and its last segment must equal the handler exactly. Check it with `containerd config dump`, because a table under the version 2 plugin ID `io.containerd.grpc.v1.cri` in a version 3 file is ignored. Also check that the shim binary `containerd-shim-runsc-v1` is in containerd's `PATH`. If only some nodes have the handler, set `scheduling.nodeSelector` in the RuntimeClass so that the pods land only on those nodes.

**Q: What is CDI, and what problem does it solve for GPU containers?**
**Short:** CDI is a vendor-written file that lists the device nodes, mounts and environment a device needs, so any runtime can inject it without vendor-specific code.
The Container Device Interface is a file format that describes how to make a device usable in a container: its device nodes, library mounts, environment variables and hooks. The runtime reads files from `/etc/cdi` and `/var/run/cdi`, and a request for a name such as `nvidia.com/gpu=0` adds those edits to the OCI spec before runc starts. Earlier setups needed a vendor wrapper around runc on each node. The failure to watch for is a stale file after a driver upgrade, so regenerate it whenever the host driver changes.

**Q: Why do pod user namespaces need idmapped mounts?**
**Short:** Image and volume files keep their on-disk owners, so the kernel must translate them to the pod's UID range at the mount, or the runtime would have to chown a copy per pod.
A pod in a user namespace sees UID 0 where the host sees a high UID, but the files in its image and volumes still have their original owners on disk. An idmapped mount translates owners in the kernel at the mount point, with no copy and no `chown`. Without it, the runtime would copy the image and change every file's owner for each pod, which costs disk space and start time. That is why the feature needs Linux 6.3 for tmpfs, runc 1.2 or crun 1.9, and containerd 2.0. It is also why a pod with an NFS volume cannot use it.

**Q: You're on a node with no `docker` command: how do you inspect containers?**
**Short:** Use `crictl` for CRI-level inspection or `ctr -n k8s.io` for containerd-native access, since both talk to the containerd socket directly.
Use `crictl` (CRI-level: `crictl ps`, `crictl logs`, `crictl inspect`, `crictl exec`) or `ctr -n k8s.io` (containerd-native). These talk to the containerd socket directly. On distroless container images there's no shell, so you'd use `kubectl debug` ephemeral containers or host-side `nsenter` into the process namespaces.

**Q: What is a snapshotter and why does it matter?**
**Short:** A snapshotter manages how image layers assemble into a container rootfs, with overlayfs the default, while lazy-pull snapshotters like stargz slash cold-start time.
A snapshotter manages how image layers are assembled into a container rootfs — overlayfs is the default. Pluggable snapshotters enable features like lazy/"stargz" pulling (start the container before the whole image downloads), which slashes cold-start time for large images. The choice affects pull time, disk usage, and start latency.

**Q: crun vs runc: when would you switch?**
**Short:** crun is a C implementation of the OCI runtime with lower memory per container and faster startup than runc, worth switching to on high pod-density or latency-sensitive nodes.
crun is a C implementation of the OCI runtime (vs runc's Go), with lower memory per container and faster startup. On high pod-density nodes or latency-sensitive scale-up, crun's lower overhead measurably improves container start time and node capacity. Functionally it's a drop-in OCI runtime; you select it via the runtime handler.

**Q: What are the security tradeoffs of shared-kernel containers?**
**Short:** All runc containers share the host kernel as the trust boundary, so a kernel escape bug compromises the host and every container on it, mitigated by seccomp and non-root users.
All runc containers share the host kernel, so the kernel is the trust boundary: a privilege-escalation or container-escape kernel bug can compromise the host and every container on it. Mitigations include dropping capabilities, seccomp/AppArmor profiles, non-root users, and — for untrusted code — moving to gVisor/Kata which don't share the host kernel directly.

**Q: How does Firecracker enable both isolation and density?**
**Short:** Firecracker boots a stripped microVM in about 125ms with a tiny footprint, giving hardware-level isolation without full-VM overhead, which is how Lambda and Fargate pack thousands per host.
Firecracker is a minimal VMM that boots a stripped microVM in ~125 ms with a tiny memory footprint, giving hardware-level isolation without a full VM's overhead. It underpins AWS Lambda and Fargate, where each function/task gets VM-grade isolation yet the platform still packs thousands per host — bridging the container-density vs VM-isolation gap.

**Q: containerd vs CRI-O: what actually differs architecturally?**
**Short:** Both are CRI-compliant and run OCI images identically, but containerd is general-purpose with a broader plugin ecosystem while CRI-O is scoped strictly to what Kubernetes needs.
Both are CRI-compliant and run OCI images identically, but containerd is a general-purpose runtime with a broader plugin/snapshotter ecosystem, while CRI-O is purpose-built for Kubernetes only. containerd is also embedded inside Docker and is the default on EKS and GKE, while Red Hat drives CRI-O as the default on OpenShift, tracking the Kubernetes release cadence closely with a smaller feature surface (no independent CLI/API beyond CRI). Pick containerd for broad ecosystem/tooling reuse, CRI-O when you want a runtime whose scope is strictly "what Kubernetes needs."

**Q: How does the OCI distribution spec make an image pull portable across registries?**
**Short:** The distribution spec defines a standard HTTP API for pulling and pushing content-addressed blobs and manifests, so any OCI client works identically against any compliant registry.
The distribution spec defines a standard HTTP API for pulling and pushing content-addressed blobs and manifests, so any OCI-compliant client can pull from any compliant registry without registry-specific code. Each layer and the manifest are identified by a SHA-256 digest, and a manifest list (index) can point to per-architecture manifests so the same tag resolves to the right binary on amd64 vs arm64. This is why `docker pull`, `crictl pull`, and `ctr images pull` all work identically against any registry — the wire protocol is the standard, not the client.

**Q: How does a namespaced resource limit in the OCI runtime spec actually get enforced on the host?**
**Short:** containerd puts the pod's limits into the resources block of the OCI `config.json`, and runc writes them into the container's cgroup files, so the kernel enforces the limit, not the runtime.
The kubelet turns the pod's CPU limit into a quota, its memory limit into a memory cap and its CPU request into a CPU weight. containerd puts these values into the `linux.resources` block of the OCI `config.json`, and runc writes them into the container's cgroup files before starting the process. A `cpu.quota: 50000` with `cpu.period: 100000` caps the container at 50 ms of CPU time per 100 ms period, which is 0.5 CPU — exceeding it throttles the process rather than killing it, while exceeding the memory limit triggers the kernel OOM killer against that cgroup specifically. This is why resource limits are enforced by the kernel, not by containerd or runc watching the process — once the cgroup is written, the runtime's job is done.

**Q: What is overlayfs and why is it the default snapshotter?**
**Short:** overlayfs layers read-only image layers under a thin writable directory as one merged view, letting many containers share the same base-image layers while each keeps its own writable layer.
overlayfs is a union filesystem that layers a container's read-only image layers under a thin writable "upper" directory, presenting them as one merged view without copying the read-only data. Multiple containers can share the same lower (image) layers on disk while each gets its own isolated upper layer for writes, which is why pulling a common base image once and starting 50 containers from it costs almost no extra disk. It's the default snapshotter because it's fast (no copy-on-first-write across whole layers, just directory merging) and built into the mainline Linux kernel, though pluggable alternatives like stargz trade this for lazy-pull startup latency instead.

**Q: What happens if you try to run Kubernetes 1.36 on a node still on containerd 1.x?**
**Short:** It isn't supported — Kubernetes 1.35 is the last release supporting containerd 1.x, and containerd 2.0+ is required before the kubelet moves to 1.36.
Kubernetes 1.35 is the last release the project supports against containerd 1.x; from 1.36 onward containerd 2.0+ is the expected runtime, so a kubelet upgraded past 1.35 while the node is still on containerd 1.x is running an unsupported combination. The 1.35 kubelet exposes a `kubelet_cri_losing_support` metric precisely so operators can find lagging containerd installs and fix the runtime first. containerd 1.7's own extended support ended in September 2026, so a node still on 1.x gets no runtime fixes either; CRI-O users don't face this cliff at all since its releases track the Kubernetes minor 1:1.

---

## 13. Best Practices

- Use **containerd + runc** as the default; debug nodes with `crictl`/`ctr`, not Docker.
- Isolate **untrusted/multi-tenant workloads** with a gVisor/Kata `RuntimeClass`.
- Apply **seccomp** (`RuntimeDefault`), AppArmor/SELinux, dropped capabilities, and non-root even on runc.
- Pin runtime versions and patch promptly — the kernel/runtime is a shared trust boundary.
- Consider **crun** for high pod-density or fast-startup needs.
- Evaluate **lazy-pull snapshotters** (stargz) to cut cold starts for large images.
- Test workloads under gVisor before broad adoption (syscall compatibility).
- Bake runtime handlers into the **node image** and set `scheduling.nodeSelector` on each RuntimeClass. Regenerate CDI files on every driver upgrade.

---

## 14. Case Study

### Scenario: Multi-tenant CI runners need to execute untrusted customer code safely

A CI SaaS runs customer-supplied build jobs as pods on shared nodes. A customer's job attempts a container escape via a known kernel exploit. On the default runc, success would compromise the node and every other tenant's job on it.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    kernel(["node kernel<br/>single trust boundary"]) --> tenantA("tenant A job")
    kernel --> tenantB("tenant B job<br/>malicious")
    tenantB --> cve{"kernel CVE"}
    cve --> escape("container escape")
    escape --> steal(["read tenant A's<br/>source + secrets"])
    steal -.->|"cross-tenant<br/>breach"| tenantA

    class kernel base
    class tenantA req
    class tenantB,cve,escape,steal lossN
```

*The shared node kernel is the only trust boundary between tenant A and tenant B — one kernel CVE lets the malicious tenant escape its container and read straight across into tenant A's source and secrets.*

```yaml
# BROKEN: untrusted jobs scheduled with no isolation beyond namespaces.
apiVersion: v1
kind: Pod
metadata: {name: ci-job-untrusted}
spec:
  containers:
    - name: build
      image: customer/build:latest      # runs on default runc, shares host kernel
```

```yaml
# FIX: isolate untrusted jobs in a gVisor sandbox via RuntimeClass; harden further.
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: {name: gvisor}
handler: runsc
---
apiVersion: v1
kind: Pod
metadata: {name: ci-job-untrusted}
spec:
  runtimeClassName: gvisor               # user-space kernel; host kernel not directly exposed
  automountServiceAccountToken: false    # no API credentials in the sandbox
  securityContext:
    runAsNonRoot: true
    seccompProfile: {type: RuntimeDefault}
  containers:
    - name: build
      image: customer/build:latest
      securityContext:
        allowPrivilegeEscalation: false
        capabilities: {drop: ["ALL"]}
        readOnlyRootFilesystem: true
```

**Outcome:** the same kernel-exploit attempt now hits gVisor's user-space kernel, which doesn't expose the host kernel syscall surface, containing the blast radius to the sandbox. Throughput dropped ~10–15% for syscall-heavy builds (the gVisor tax), an accepted cost for multi-tenant safety. Trusted first-party jobs stayed on runc for full speed.

**Discussion questions:**
1. Why is runc insufficient for untrusted multi-tenant code even with seccomp and dropped capabilities?
2. When would you choose Kata (microVM) over gVisor here, and what's the cost? (Stronger isolation/compatibility vs VM boot + memory.)
3. How would you measure the gVisor performance tax for a given workload before rolling it out fleet-wide?

---

**Cross-references:** [runtime_security_and_ebpf_observability](../runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md) (AppArmor, seccomp profiles and runtime detection), [linux_and_os_fundamentals](../linux_and_os_fundamentals/linux_and_os_fundamentals.md) (namespaces/cgroups/capabilities runc uses), [containers_and_docker](../containers_and_docker/containers_and_docker.md) (the OCI images runtimes execute), [kubernetes_architecture](../kubernetes_architecture/kubernetes_architecture.md) (kubelet → CRI), [kubernetes_security](../kubernetes_security/kubernetes_security.md) (seccomp, RuntimeClass, multi-tenant isolation).

**From first principles:** [cs_fundamentals/virtualization_and_containers_from_first_principles](../../cs_fundamentals/virtualization_and_containers_from_first_principles/virtualization_and_containers_from_first_principles.md) (trap-and-emulate, hardware virtualization, and the isolation gap that gVisor and Kata close).
