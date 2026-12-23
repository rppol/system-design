# MPS and GPU Sharing

This is a deep dive off [streams_events_and_concurrency](streams_events_and_concurrency.md). The parent module shows how streams let kernels from **one process** run at the same time. This file covers the next question: how do kernels from **several processes** share one GPU? The answer is the CUDA Multi-Process Service (MPS), and the alternatives it is weighed against: plain time-slicing, MIG, and in-process green contexts. Green contexts have their own deep dive, [green_contexts_and_sm_partitioning](green_contexts_and_sm_partitioning.md). This file links to it rather than repeat it.

> **Version anchor (fetched 2026-12-06):** NVIDIA Multi-Process Service documentation for driver branch r620 (CUDA 13.5). Legacy MPS v2 is the default protocol. MPS v3 is opt-in (`-p 3` or `CUDA_MPS_PROTOCOL_VERSION=3`), documented from driver branch r615, and adds named servers, namespaces and TOML configuration. Weighted timeslicing and cgroup matching need r620. MPS v3 memory partitioning needs CUDA 13.4 or newer and cgroup v2. NVIDIA k8s-device-plugin README: MPS sharing is experimental as of v0.15.0 and is not supported on MIG-enabled devices.

---

## 1. Concept Overview

A CUDA context owns the GPU state for one process. The GPU schedules work from **different** contexts with a time-sliced scheduler. NVIDIA's MPS architecture page states the result: "Work launched to the compute engine from work queues belonging to different CUDA contexts cannot execute concurrently." Two processes that each launch a 20-block kernel on a 132-SM H100 do not share the SMs. They take turns owning the whole GPU, and each turn leaves most of the SMs idle.

**MPS** is a binary-compatible alternative implementation of the CUDA API that removes this serialization. It has three parts:

| Component | Binary | Role |
|---|---|---|
| Control daemon | `nvidia-cuda-mps-control` | Starts and stops MPS servers and connects clients to them |
| Server | `nvidia-cuda-mps-server` | The clients' shared connection to the GPU and owner of the GPU scheduling resources |
| Client runtime | built into `libcuda.so` | Used transparently by any CUDA application when a daemon is reachable |

With MPS, kernels from different client processes run on the GPU at the same time, as if they came from one context. On Volta and later GPUs each client keeps its own GPU address space and submits work directly to the hardware. The server mediates only the shared scheduling resources and stays out of the launch path. No code change is needed: when CUDA initializes, the driver tries to reach the control daemon, and if the connection fails the program runs without MPS.

MPS also adds controls that time-slicing does not have. Each client can get a cap on its share of SMs, a cap on its device memory, and a priority. Ampere and later GPUs add static SM partitions. MPS v3 adds cgroup-based memory partitioning and per-server timeslice weights. MPS does **not** give full fault isolation: a fatal GPU fault in one client is reported to every client that shares a GPU with it. That property decides most "MPS or MIG" questions.

---

## 2. Intuition

> **One-line analogy**: Time-slicing is one shared kitchen where each restaurant gets the whole kitchen for a few minutes, even when it needs only two burners. MPS puts one head chef (the server) in charge so several restaurants cook at the same time on different burners. A grease fire at one station still stops cooking for every restaurant in that kitchen. MIG builds separate kitchens with their own walls.

**Mental model**: Picture the GPU's SMs as a row of seats. Without MPS, a process sits in its seats only during its time slice, and the other seats stay empty. With MPS, every client's blocks can take any free seat at any time. A client's active thread percentage limits how many seats it may hold at once, but it does not assign it particular seats, so two clients can still sit at the same SM. Only static SM partitioning gives a client its own named seats.

**Why it matters**: Many GPU workloads do not fill a modern GPU. An MPI rank in a strong-scaling run, a small-model inference server at low traffic, a CI job running unit tests on tiny tensors: each launches kernels with too few blocks to occupy 132 SMs. NVIDIA's guidance names the signal: a small number of blocks per grid. Running several such processes under MPS turns idle SMs into throughput without a code change.

**Key insight**: MPS shares **compute** well and isolates **faults** poorly. The memory limit and the SM limits are real controls, and each client's address space is private. But a client that triggers a fatal GPU fault brings down every client on the GPUs it shares, and a client killed with outstanding GPU work can leave the server in an undefined state. Treat MPS clients as members of one failure domain, and the design choices that follow are straightforward.

---

## 3. Core Principles

- **Different contexts time-slice, MPS clients run concurrently.** Without MPS, kernels from two processes never execute at the same time on the compute engine. Under MPS they do, subject to the limits below.
- **Clients have private address spaces but share a fault domain.** Volta MPS clients cannot read each other's memory. A fatal GPU fault in one client is still reported to all clients on the affected set of GPUs, without saying which client caused it, and each affected client must exit.
- **Active thread percentage is a limit, not a reservation.** NVIDIA's documentation: "Setting the limit does not reserve dedicated resources for any MPS client context... Kernels launched from different MPS client contexts may execute on the same SM." The limit rounds **down** to the nearest supported thread count.
- **The programmatic SM-count limit rounds up.** A context created with an `CU_EXEC_AFFINITY_TYPE_SM_COUNT` affinity gets at least the requested SMs, rounded up to a supported amount. Read the real value back with `cuCtxGetExecAffinity`.
- **Static SM partitioning is the only MPS control that gives disjoint SMs.** On Ampere and later, partitions are built from fixed-size chunks, 8 SMs on Hopper and later data-center GPUs. Each client is bound to one partition. When it is on, active thread percentage is ignored.
- **Limits form a hierarchy, and lower levels can only tighten.** A client's `CUDA_MPS_ACTIVE_THREAD_PERCENTAGE` or `CUDA_MPS_PINNED_DEVICE_MEM_LIMIT` can lower the daemon or server setting, never raise it.
- **One user per server in Legacy MPS v2.** The daemon queues a second user's clients until the first user's clients exit. `-multiuser-server` mode lets all users share a root server and drops isolation between users.
- **A client must be idle before it dies.** Ending a client with Ctrl-C or a signal while GPU work is outstanding is undefined behavior for the server and its other clients. Synchronize first, or ask the server to end the client with `terminate_client` (v2) or `client terminate` (v3).

---

## 4. Types / Architectures / Strategies

### 4.1 Legacy MPS v2 vs MPS v3

| Aspect | Legacy MPS v2 (default) | MPS v3 (opt-in) |
|---|---|---|
| Selection | Default protocol | `nvidia-cuda-mps-control -d -p 3` or `CUDA_MPS_PROTOCOL_VERSION=3` |
| Command style | Interactive shell, `echo "cmd" \| nvidia-cuda-mps-control` | `nvidia-cuda-mps-control <module> <verb> [args]` |
| Servers | One active server per UID | Multiple named servers at once |
| Resource groups | Per server | Namespaces subdivide a server (memory limit, thread percentage, priority, SM partitions) |
| Configuration | Commands and env vars | Commands, env vars and a TOML file (`-a <file>`) |
| Client routing | `CUDA_MPS_PIPE_DIRECTORY` per daemon | Socket per server and per namespace, cgroup matching from r620 |
| Static partition remainder | Given to the least recently created partition on first client connect | Not distributed unless one partition sets `--include-remainder=true` |
| Pre-Hopper chunk size | 4 SMs | 2 SMs |

If a daemon is already running, any new `nvidia-cuda-mps-control` call follows that daemon's protocol version, whatever its own `-p` flag says.

### 4.2 Resource controls

| Control | Set by | Scope | Behavior |
|---|---|---|---|
| Active thread percentage, uniform | `CUDA_MPS_ACTIVE_THREAD_PERCENTAGE` on the daemon or client, `set_default_active_thread_percentage`, `set_active_thread_percentage` | Fixed for a client process at start | Limits the share of threads, rounds down, no reservation |
| Active thread percentage, per context | `CUDA_MPS_ENABLE_PER_CTX_DEVICE_MULTIPROCESSOR_PARTITIONING` plus the percentage before each context creation | Per client context | Different contexts in one process can have different limits |
| Execution affinity | `cuCtxCreate` with `CU_EXEC_AFFINITY_TYPE_SM_COUNT` | Per context | Limits SM count, rounds up, read back with `cuCtxGetExecAffinity` |
| Static SM partition | `-S` daemon flag and `sm_partition add` (v2), `sm-partition create` (v3), client sets `CUDA_MPS_SM_PARTITION` | Per partition, Ampere and later | Disjoint SMs in chunks, overrides dynamic provisioning |
| Pinned device memory limit | `set_default_device_pinned_mem_limit`, `set_device_pinned_mem_limit`, client `CUDA_MPS_PINNED_DEVICE_MEM_LIMIT` | Daemon default, server, client | Allocations beyond the limit return out-of-memory |
| Memory partitioning (v3) | `nvidia-smi memory-limits` or NVML on a cgroup | Per cgroup, CUDA 13.4+, non-MIG | Soft limit (eviction candidate) and hard limit (allocation fails) |
| Client priority | `set_default_client_priority`, `CUDA_MPS_CLIENT_PRIORITY` | Per client | `0` normal or `1` below normal, a hint only |
| Weighted timeslicing (v3, r620) | `server set <name> --timeslice-pct=<pct>` | Per server | Scales the timeslice length between servers, not a utilization guarantee |

### 4.3 The four ways to share one GPU

| Mechanism | Granted by | Concurrency | Compute isolation | Memory isolation | Fault isolation | Scope |
|---|---|---|---|---|---|---|
| Time-slicing | The default GPU scheduler | None across contexts, they take turns | None | None, any process can fill memory | None, one fault domain in the Kubernetes device plugin's description | Any processes |
| MPS | Control daemon and server | Yes, kernels from clients overlap | Thread-percentage limit, or disjoint SMs with static partitioning | Per-client memory limit, private address spaces | Limited: a fatal fault reaches all clients on the shared GPUs | Processes, one user per server by default |
| MIG | GPU hardware partitioning, Ampere and later | Yes, instances run independently | Hardware slices of SMs and engines | Hardware slices of memory and L2 | Yes, per instance | Up to seven instances, VMs, containers or processes |
| Green context | The CUDA driver or runtime, in-process | Yes, within one process | Disjoint SM sets if the app carves them so | None, all share memory and L2 | None beyond the process | One process |

MPS is supported on top of MIG (MIG User Guide, deployment considerations), so a MIG instance can itself host several MPS clients. Kubernetes provisioning of MIG and of shared GPUs is a cluster-operations concern owned by [`devops/ml_platform_and_gpu_infrastructure`](../../devops/ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md). This file covers what each mechanism means for the code that runs on the GPU.

---

## 5. Architecture Diagrams

### Time-slicing vs MPS on the same two processes

```
H100, 132 SMs. Process A and process B each launch kernels that fill about 40 SMs.

Time-sliced (no MPS): contexts take turns owning the whole GPU
  time ->     slice 1          slice 2          slice 3          slice 4
  SMs   0-39  [A A A A A A ]   [B B B B B B ]   [A A A A A A ]   [B B B B B B ]
  SMs 40-131  [  idle      ]   [  idle      ]   [  idle      ]   [  idle      ]
  busy SMs per slice: about 40 of 132 (30%)

MPS: both clients' kernels are resident at once
  time ->     slice 1          slice 2          slice 3          slice 4
  SMs   0-39  [A A A A A A ]   [A A A A A A ]   [A A A A A A ]   [A A A A A A ]
  SMs 40-79   [B B B B B B ]   [B B B B B B ]   [B B B B B B ]   [B B B B B B ]
  SMs 80-131  [  idle      ]   [  idle      ]   [  idle      ]   [  idle      ]
  busy SMs: about 80 of 132 (61%), and neither process waits for the other's slice
```

The SM ranges are drawn as fixed blocks to keep the picture readable. In real dynamic MPS the block scheduler places blocks from both clients wherever SMs are free, and blocks from the two clients can share an SM. Only static SM partitioning pins each client to its own SMs.

### MPS components and where work flows

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef proc  fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef ctl   fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef gpu   fill:#c678dd,stroke:#9b59b6,color:#fff

    a(["Client A<br/>libcuda.so"]) -->|"connect via<br/>UNIX socket"| ctl(["Control daemon<br/>mps-control"])
    b(["Client B<br/>libcuda.so"]) -->|"connect via<br/>UNIX socket"| ctl
    ctl -->|"starts if absent,<br/>same UID"| srv(["MPS server<br/>mps-server"])
    srv -->|"shared scheduling<br/>resources"| g(["GPU<br/>work queues + SMs"])
    a -->|"submits work<br/>directly"| g
    b -->|"submits work<br/>directly"| g

    class a,b io
    class ctl ctl
    class srv proc
    class g gpu
```

On Volta and later the clients push work to the GPU themselves. The server is on the control path (connections, shared resources, fault handling), not on the launch path. That is why MPS adds no per-launch round trip.

### Server states

```mermaid
stateDiagram-v2
    direction LR
    classDef ok fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef bad fill:#e06c75,stroke:#c0392b,color:#fff
    [*] --> INITIALIZING
    INITIALIZING --> ACTIVE: init done
    ACTIVE --> FAULT: client fatal GPU fault
    FAULT --> ACTIVE: affected clients exited, contexts recreated
    ACTIVE --> [*]: other UID connects or quit

    class ACTIVE ok
    class FAULT bad
```

While the server is `INITIALIZING`, the daemon holds new clients in its queue. While it is `FAULT`, new clients are rejected with `CUDA_ERROR_MPS_SERVER_NOT_READY`. On Volta MPS the server returns to `ACTIVE` after the affected clients exit. Pre-Volta MPS shut the server down on a fatal fault instead.

### Fault containment across GPUs

```mermaid
flowchart LR
    classDef bad   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef warn  fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef ok    fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef gpu   fill:#c678dd,stroke:#9b59b6,color:#fff

    A(["Client A<br/>faults on GPU 0"]) --> g0(["GPU 0"])
    B(["Client B<br/>uses GPU 0 and 1"]) --> g0
    B --> g1(["GPU 1"])
    C(["Client C<br/>uses GPU 1"]) --> g1
    D(["Client D<br/>uses GPU 2"]) --> g2(["GPU 2"])

    class A bad
    class B,C warn
    class D ok
    class g0,g1,g2 gpu
```

This is NVIDIA's own example. Client A's fatal fault is contained to GPUs 0 and 1, because client B spans both. Clients A, B and C all receive the error and must exit. Client D on GPU 2 runs on. The server recreates the contexts on GPUs 0 and 1 once A, B and C have exited, and only then accepts new clients there.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Starting MPS and running a client

```bash
# Recommended: one process per GPU at the driver level, so the MPS server is
# the only thing that can open the GPU. MPS still lets many clients in.
sudo nvidia-smi -i 0 -c EXCLUSIVE_PROCESS

export CUDA_VISIBLE_DEVICES=GPU-1d925fce-3b7d   # UUIDs avoid the remapping trap (6.6)
export CUDA_MPS_PIPE_DIRECTORY=/tmp/nvidia-mps  # default; must match on daemon and clients
export CUDA_MPS_LOG_DIRECTORY=/var/log/nvidia-mps   # default; control.log and server.log

nvidia-cuda-mps-control -d          # Legacy MPS v2 daemon
# nvidia-cuda-mps-control -d -p 3   # MPS v3 daemon instead

./inference_server &                # becomes an MPS client automatically
echo ps | nvidia-cuda-mps-control   # v2: list clients
# nvidia-cuda-mps-control client list --all   # v3

echo quit | nvidia-cuda-mps-control # v2: stop the daemon and its servers
# nvidia-cuda-mps-control -q        # v3
```

The server starts on demand. When the first client connects, the daemon launches a server with that client's UID. In `nvidia-smi` the client process shows the type `M+C`, and the `nvidia-cuda-mps-server` process appears too. Monitoring and accounting tools (nvidia-smi, NVML) attribute all client behavior to the server process, so per-process GPU accounting from those tools does not see individual clients.

### 6.2 Limiting SM use with active thread percentage

```bash
# Default for all future servers of this daemon: each client may use 25% of threads.
echo "set_default_active_thread_percentage 25" | nvidia-cuda-mps-control

# A client can only tighten the limit it inherits.
CUDA_MPS_ACTIVE_THREAD_PERCENTAGE=10 ./batch_job        # gets 10%
CUDA_MPS_ACTIVE_THREAD_PERCENTAGE=50 ./greedy_job       # still gets 25%
```

Inside the client, the limit appears as a smaller SM count:

```cpp
int sms = 0;
cudaDeviceGetAttribute(&sms, cudaDevAttrMultiProcessorCount, 0);
// Under a 25% limit on a 132-SM H100 this returns a reduced count, rounded down
// to a supported value, not 132. Size grids from this value, not from a constant.
```

NVIDIA's documentation lists provisioning strategies from simplest to most precise:

| Strategy | Setting for n expected clients | Effect |
|---|---|---|
| Uniform, tight | `100% / n` each | Close to minimum context memory, no borrowing of idle SMs |
| Uniform, loose | `100% / (0.5 n)` each | More room for the load balancer to overlap clients |
| Non-uniform | Proportional to each client's load, for example 30% and 70% | Concentrates each client on different SMs, less interference |
| Exact SM counts | Execution affinity, for example 24 SMs and 60 SMs of 84 | Finest control, rounds up |

A lower percentage also shrinks each client's context storage, because a context allocates scheduling resources in proportion to the threads it may use. With every client at the default 100%, every client pays for the whole GPU's worth of context resources.

### 6.3 Exact SM counts with execution affinity (driver API)

```cpp
#include <cuda.h>

CUcontext make_limited_context(CUdevice dev, unsigned int sm_request) {
    CUexecAffinityParam affinity{};
    affinity.type = CU_EXEC_AFFINITY_TYPE_SM_COUNT;
    affinity.param.smCount.val = sm_request;

    CUctxCreateParams params{};
    params.execAffinityParams    = &affinity;
    params.numExecAffinityParams = 1;

    CUcontext ctx;
    cuCtxCreate(&ctx, &params, 0, dev);       // supported only under Volta+ MPS

    CUexecAffinityParam actual{};
    cuCtxGetExecAffinity(&actual, CU_EXEC_AFFINITY_TYPE_SM_COUNT);
    // actual.param.smCount.val >= sm_request: the driver rounds UP to a
    // hardware-supported amount. Use this value, not sm_request.
    return ctx;
}
```

This is the same "ask, then read back what you got" rule the green-context sub-file teaches for `cuDevSmResourceSplitByCount`. In both APIs the grant is never smaller than the request, and capacity math built on the request is wrong.

### 6.4 Static SM partitioning

Dynamic provisioning limits how much a client can use, but blocks from different clients still mix on the same SMs. Static partitioning (Ampere and later) gives each client a fixed set of SMs:

```bash
# Legacy MPS v2: the daemon must start in static mode.
nvidia-cuda-mps-control -d -S
echo "sm_partition add GPU-74d43ed3-cdf7-e667-3644-bf5b4f46ed65 7" | nvidia-cuda-mps-control
# -> GPU-74d43ed3-cdf7-e667-3644-bf5b4f46ed65/Dx4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
echo "lspart" | nvidia-cuda-mps-control

# MPS v3: no special mode, partitions belong to a named server.
nvidia-cuda-mps-control -d -p 3
nvidia-cuda-mps-control server create training
nvidia-cuda-mps-control sm-partition create large --server=training \
    --device=GPU-74d43ed3-cdf7-e667-3644-bf5b4f46ed65 --chunks=7
# -> SM partition 'large' created ... (sm-count=56)

# Every client must name its partition before it creates a context.
export CUDA_MPS_SM_PARTITION=GPU-74d43ed3-cdf7-e667-3644-bf5b4f46ed65/Dx4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
./trainer
```

| GPU class | Chunk size |
|---|---|
| Data-center GPU, Hopper and later | 8 SMs (chunks are cluster-capable) |
| Data-center GPU, pre-Hopper | 4 SMs in Legacy MPS v2, 2 SMs in MPS v3 |
| Integrated GPU (iGPU) | 2 SMs |

On a 132-SM H100 that is 16 chunks of 8 SMs plus 4 SMs left over. In v2 the leftover SMs go to the least recently created partition when the first client connects. In v3 they stay unused unless exactly one partition per device is created with `--include-remainder=true`.

The rules that bite:

- With static mode on, a client that does not set `CUDA_MPS_SM_PARTITION`, or sets an invalid one, fails at initialization with `CUDA_ERROR_INVALID_RESOURCE_CONFIGURATION`.
- Several clients may share one partition, but one client may not hold two partitions on the same device.
- A partition cannot be removed while a client uses it.
- Static mode ignores active thread percentage and per-context partitioning.
- Static partitioning and locality domains (a Blackwell-and-later feature that splits one GPU into lower-latency devices) cannot be combined.
- Inside a partition, `CU_DEVICE_ATTRIBUTE_MULTIPROCESSOR_COUNT` returns the partition's SM count, and `cuOccupancyMaxActiveClusters` reports the partition's cluster occupancy on Hopper and later.

### 6.5 Memory limits

```bash
# Hierarchy: daemon default -> per-server -> per-client (client can only lower it).
nvidia-cuda-mps-control set_default_device_pinned_mem_limit 0 3G   # all future servers, device 0
nvidia-cuda-mps-control -d
nvidia-cuda-mps-control set_device_pinned_mem_limit <server_pid> 0 2G  # this server's clients

# Client side: same syntax as CUDA_VISIBLE_DEVICES, ordinals or UUIDs.
export CUDA_MPS_PINNED_DEVICE_MEM_LIMIT="0=1G,1=512MB"
```

The limit covers CUDA's internal device allocations too, so a client with a 1 GB limit gets less than 1 GB for its own tensors. An allocation past the limit returns an out-of-memory error inside that client only.

**MPS v3 memory partitioning** goes further. It requires CUDA 13.4 or newer, cgroup v2 at `/sys/fs/cgroup`, and a non-MIG device. It accounts for all device memory per cgroup with two thresholds:

```
-- hard limit --  allocations past here fail with CUDA_ERROR_OUT_OF_MEMORY   (dmem.max)
   pressure zone: allocations succeed, the client "borrows" from others,
                  and becomes an eviction candidate
-- soft limit --  (dmem.min)
   safe zone:     guaranteed available
-- 0 ----------
```

On kernel 6.14 and newer with the DMEM cgroup controller, the kernel enforces the limits. Otherwise the driver falls back to its own per-cgroup accounting (the `misc` backend). Set limits with `nvidia-smi memory-limits --set --namespace <cgroup> --soft-limit <MiB> --hard-limit <MiB> -i <gpu>` or the NVML call, never by writing `dmem.*` files directly, because the tools also update parent cgroups. Eviction is reactive: when a client inside its soft limit hits the hard wall, the server force-terminates an over-soft client and retries the allocation.

### 6.6 Environment and limits that catch people

| Item | Value or rule |
|---|---|
| Client contexts per server per device | Up to 60 with the default `CUDA_DEVICE_MAX_CONNECTIONS = 2`. Raising it lowers the client count |
| Recommended contexts per process | One (the primary context) |
| `CUDA_VISIBLE_DEVICES` on the daemon | Devices are remapped: with `0,2` on the daemon, clients see devices `0` and `1`. Use UUIDs |
| Supported OS | Linux and QNX only, 64-bit applications only |
| Dynamic parallelism | Not supported. Module load fails if the module uses it |
| CUDA-GDB | Works only without MPS. Bypass by setting `CUDA_MPS_PIPE_DIRECTORY` to an empty string or a missing directory |
| Compute Sanitizer, CUPTI profilers | Supported under MPS |
| Users | One user per active server. The daemon queues other users' clients until the active user's clients exit |

### 6.7 Ending a client safely

```bash
# v2: terminate_client takes the server PID and the client PID.
echo "terminate_client 6472 9741" | nvidia-cuda-mps-control   # returns 0 on success
# v3: only the client PID.
nvidia-cuda-mps-control client terminate 9741
kill -9 9741    # safe only after the command returns
```

The server ends the client's CUDA contexts on its behalf. The client then sees the sticky error `CUDA_ERROR_MPS_CLIENT_TERMINATED`, and only then is it safe to kill the process with a signal. For a client inside a container, pass its PID as seen in the MPS daemon's PID namespace (the host PID), not the PID inside the container.

---

## 7. Real-World Examples

- **MPI strong scaling on a GPU node.** NVIDIA's documentation names this case first. When a fixed problem is split across more ranks, each rank's kernels shrink until no single rank fills the GPU. MPS lets several ranks share each GPU at the same time instead of in turns.
- **Many small inference models per GPU.** A fleet serves dozens of small models (embeddings, classifiers, rerankers) at low traffic per model. It runs one process per model and shares each GPU through MPS. A memory limit per process stops one model from taking every byte.
- **Kubernetes GPU sharing.** NVIDIA's device plugin offers two sharing strategies that cannot be combined. With time-slicing, workloads interleave in one fault domain with no memory isolation. With MPS (experimental as of v0.15.0), the MPS daemon gives each replica an equal fraction of memory and compute. MPS sharing is not supported on MIG-enabled devices in the plugin.
- **Mixed training and inference on one GPU.** MPS v3 namespaces let one server hold a `training` namespace and a `high_priority` inference namespace. Each namespace has its own memory limit, thread percentage and client priority. Cgroup matching routes each container's clients to the right namespace automatically.
- **Blackwell locality domains.** Some Blackwell and later GPUs support locality domains, and the documentation's example is a B300. An MPS server created with locality domains exposes each GPU as two devices whose compute and memory are physically close. Each device has half the SMs, 64 of 128 in the example.

---

## 8. Tradeoffs

| Question | Time-slicing | MPS (dynamic) | MPS (static partitions) | MIG | Green context |
|---|---|---|---|---|---|
| Kernels from different processes overlap? | No | Yes | Yes | Yes (separate instances) | N/A (one process) |
| Can a client be starved of SMs by another? | Waits for its slice | Yes, within the limits | No, own SMs | No | No, if partitions are disjoint |
| Memory capacity isolation | None | Per-client limit | Per-client limit | Hardware slice | None |
| Memory bandwidth and L2 isolation | None | None | None | Yes | None |
| Fault isolation | None | Limited to clients sharing the GPU | Same as dynamic | Per instance | None |
| Reconfigure without draining? | N/A | Limits apply to new clients | Partitions removable only when unused | No, instances must be idle | Destroy and recreate |
| Who sets it up | Nobody | Operator (daemon) | Operator | Operator, Ampere+ | Application code |

```mermaid
quadrantChart
    title Sharing mechanisms: concurrency vs isolation
    x-axis "Weak isolation" --> "Strong isolation"
    y-axis "No cross-process overlap" --> "Kernels overlap"
    quadrant-1 "Overlap and isolation"
    quadrant-2 "Overlap, shared fate"
    quadrant-3 "Take turns, shared fate"
    quadrant-4 "Isolated, take turns"
    Time-slicing: [0.1, 0.1]
    MPS dynamic: [0.3, 0.85]
    MPS static: [0.5, 0.8]
    MIG: [0.92, 0.75]
```

MIG sits alone in the top-right because only hardware partitioning isolates memory bandwidth, L2 and faults. MPS with static partitions moves right on compute isolation, but it stays in the same fault domain as dynamic MPS, so it cannot cross to MIG's corner.

---

## 9. When to Use / When NOT to Use

### Use MPS when

- Several cooperating processes each underuse the GPU: few blocks per grid, low occupancy per process, many small kernels.
- The processes trust each other enough to share a fate. One crash ending its neighbors' work is acceptable, or the neighbors restart cheaply.
- You need per-process memory caps and SM caps but cannot repartition the GPU with MIG, or the GPU does not support MIG.
- The workload is MPI with one rank per CPU core and fewer GPUs than ranks.

### Do NOT use MPS when

- **Tenants do not trust each other.** Address spaces are private, but faults are shared, and `-multiuser-server` mode drops isolation between users. Use MIG or separate GPUs.
- **One process already fills the GPU.** A large training job gains nothing from sharing and loses to interference.
- **The application uses dynamic parallelism.** Module load fails under MPS.
- **You need to debug with CUDA-GDB.** Run that session without MPS.
- **Memory bandwidth is the contended resource.** No MPS control partitions HBM bandwidth or L2. MIG does.
- **The sharing is inside one process.** Streams or green contexts solve that without a daemon.

---

## 10. Common Pitfalls

1. **Treating active thread percentage as a reservation.** A 30% limit caps a client's use. It does not reserve 30% of the SMs, and blocks from different clients still share SMs. Teams that expect isolation from it see latency spikes when a neighbor's load grows. Use static partitions when disjoint SMs are the requirement.
2. **Killing clients with SIGKILL during work.** Scaling down a pod, `docker stop` past its grace period, or an OOM kill can end a client mid-kernel. NVIDIA's documentation says the server and all its clients may then hang, fail or corrupt data, and must be restarted. Drain and synchronize before exit, or use `terminate_client` / `client terminate`.
3. **Ignoring the shared fault domain.** One client's out-of-bounds access becomes a fatal fault for every client on that GPU. The error does not say which client caused it, so each client's logs show the same failure. The server log names the faulting PID for memory faults.
4. **Raising a limit from the client.** `CUDA_MPS_ACTIVE_THREAD_PERCENTAGE=80` or a larger `CUDA_MPS_PINNED_DEVICE_MEM_LIMIT` on a client cannot loosen the server's setting. The client silently gets the lower value.
5. **Setting `CUDA_VISIBLE_DEVICES` to indices on both the daemon and the clients.** The daemon remaps devices, so a client that repeats `0,2` asks for a device that does not exist. Use UUIDs.
6. **Running out of client slots.** Raising `CUDA_DEVICE_MAX_CONNECTIONS` for more work queues per client lowers the number of clients a server accepts below 60. The extra clients fail at context creation.
7. **Expecting per-process numbers from nvidia-smi.** Under MPS, NVML and nvidia-smi attribute client activity to the server process. Per-client attribution needs the MPS logs or `ps` / `client list`.
8. **Two users on one GPU without knowing the queue rule.** User B's job waits, silently, until every client of user A exits, regardless of compute mode. It looks like a hang.

**BROKEN -> FIX: shutting down an MPS client**

```cpp
// BROKEN: the SIGTERM handler exits at once. Kernels and copies may still be in
// flight on the GPU. Under MPS that can leave the server and every other client
// in an undefined state: hangs, failures or corruption, and a forced restart of
// the server and all clients.
#include <csignal>
#include <cstdlib>

void on_sigterm(int) { std::_Exit(0); }

int main() {
    std::signal(SIGTERM, on_sigterm);
    while (true) {
        launch_batch(stream);           // asynchronous kernels and copies
    }
}
```

```cpp
// FIX: the handler only sets a flag. The main loop stops submitting, waits for
// all outstanding GPU work, then exits. A signal handler must not call CUDA, so
// the synchronization happens on the main thread.
#include <atomic>
#include <csignal>

std::atomic<bool> stop_requested{false};
void on_sigterm(int) { stop_requested.store(true); }

int main() {
    std::signal(SIGTERM, on_sigterm);
    while (!stop_requested.load()) {
        launch_batch(stream);
    }
    CUDA_CHECK(cudaStreamSynchronize(stream));   // or cudaDeviceSynchronize()
    return 0;                                    // client is idle: safe to exit
}
// And give the orchestrator a grace period longer than one batch, so SIGKILL
// never arrives first. For a client that hangs, the operator runs
// `client terminate <pid>` (v3) or `terminate_client <server> <pid>` (v2),
// then kills it.
```

---

## 11. Technologies & Tools

| Tool / setting | Purpose | Notes |
|---|---|---|
| `nvidia-cuda-mps-control` | Control daemon and command interface | `-d` daemon, `-p 3` for MPS v3, `-S` static partitioning (v2), `-q` quit (v3) |
| `nvidia-cuda-mps-server` | Per-user server process | Started on demand by the daemon |
| `CUDA_MPS_PIPE_DIRECTORY` | Socket and pipe location | Default `/tmp/nvidia-mps`, unique per node on shared filesystems |
| `CUDA_MPS_LOG_DIRECTORY` | `control.log` and `server.log` | Default `/var/log/nvidia-mps` |
| `CUDA_MPS_ACTIVE_THREAD_PERCENTAGE` | Thread-share limit | Daemon, client process or (opt-in) per context |
| `CUDA_MPS_PINNED_DEVICE_MEM_LIMIT` | Per-device memory cap | `"0=1G,1=512MB"` syntax |
| `CUDA_MPS_SM_PARTITION` | Bind a client to a static partition | Required for every client in static mode |
| `CUDA_MPS_CLIENT_PRIORITY` | `0` normal, `1` below normal | Maps stream priorities to a lower internal range, a hint only |
| `cuCtxCreate` + `CU_EXEC_AFFINITY_TYPE_SM_COUNT` | Programmatic SM limit | Volta+ MPS only, rounds up, check with `cuCtxGetExecAffinity` |
| `nvidia-smi` | Compute mode | Recommended so the MPS server is the single arbiter |
| `nvidia-smi` / NVML | MPS v3 cgroup memory limits | CUDA 13.4+, cgroup v2, non-MIG |
| NVIDIA k8s-device-plugin | `sharing.timeSlicing` or `sharing.mps` replicas | Mutually exclusive, MPS sharing experimental, not on MIG devices |
| MIG (`nvidia-smi mig`) | Hardware partitions | Up to seven instances, supports MPS on top |

---

## 12. Interview Questions with Answers

**Q: Without MPS, can kernels from two different processes run on the same GPU at the same time?**
**Short:** No: each process has its own context, and the GPU time-slices between contexts, so their kernels take turns owning the GPU instead of overlapping.
The GPU has a concurrent scheduler for work queues inside one context and a time-sliced scheduler across contexts. NVIDIA's MPS documentation says work from work queues of different contexts cannot execute concurrently on the compute engine. Two processes that each fill 40 of 132 SMs therefore leave about 90 SMs idle in every slice. MPS makes the clients' kernels run concurrently, which is the whole reason it exists. Streams only give concurrency inside one process.

**Q: Does `CUDA_MPS_ACTIVE_THREAD_PERCENTAGE` reserve SMs for a client?**
**Short:** No: it caps the share of threads a client may use and rounds down, but reserves nothing, and kernels from different clients can still run on the same SM.
NVIDIA's documentation says the limit "does not reserve dedicated resources for any MPS client context" and that kernels from different clients "may execute on the same SM, depending on load-balancing". It is a quality-of-service cap and also shrinks each client's context storage. A client inside its 25% can still be slowed by neighbors on shared SMs. For disjoint SMs per client, use static SM partitioning on Ampere or later.

**Q: One MPS client hits an illegal memory access. What happens to the other clients?**
**Short:** The fatal fault is reported to every client on the set of GPUs it shares with the faulting client, without naming the culprit, and each affected client must exit.
Volta MPS contains a fatal GPU fault to the GPUs shared, directly or through other clients, with the faulting client. Every client on those GPUs gets the error, and the server moves from `ACTIVE` to `FAULT`, rejecting new clients with `CUDA_ERROR_MPS_SERVER_NOT_READY`. After all affected clients exit, the server recreates the contexts and returns to `ACTIVE`. Clients on unrelated GPUs keep running. The server log records the faulting PID for memory faults, which is how you find the culprit.

**Q: Why is killing an MPS client with Ctrl-C or SIGKILL dangerous, and what is the safe way?**
**Short:** Ending a client with GPU work in flight can leave the server and all its clients undefined. Synchronize before exit, or have the server end it with terminate_client or client terminate.
NVIDIA's documentation calls early termination without synchronizing undefined behavior that may cause hangs, failures or corruption, after which the server and all clients must restart. A client should stop submitting work and call `cudaStreamSynchronize` or `cudaDeviceSynchronize` before it exits. For a stuck client, an operator runs `terminate_client <server PID> <client PID>` (v2) or `client terminate <client PID>` (v3). The client then sees `CUDA_ERROR_MPS_CLIENT_TERMINATED`, and only then is a `kill -9` safe.

**Q: How do you stop one MPS client from taking all GPU memory?**
**Short:** Set a pinned device memory limit: a daemon default, an optional per-server override, and a client CUDA_MPS_PINNED_DEVICE_MEM_LIMIT that can only lower it.
`set_default_device_pinned_mem_limit <dev> <size>` sets the default for future servers, `set_device_pinned_mem_limit <server PID> <dev> <size>` overrides it for one server, and the client's `CUDA_MPS_PINNED_DEVICE_MEM_LIMIT="0=1G"` can tighten it further but never loosen it. Allocations past the limit return out-of-memory in that client, and the limit also counts CUDA's internal allocations. MPS v3 adds cgroup-based soft and hard limits (CUDA 13.4+, cgroup v2), where crossing the soft limit makes a client an eviction candidate under pressure.

**Q: Untrusted tenants need to share one GPU. MPS or MIG?**
**Short:** MIG: it partitions SMs, memory and L2 in hardware with fault isolation per instance, while MPS clients share a fault domain and contend for bandwidth.
MPS gives private address spaces and caps, but a fatal fault in one client ends the others on that GPU, and no MPS control partitions memory bandwidth or L2. `-multiuser-server` mode also drops isolation between users. MIG, on Ampere and later, splits the GPU into up to seven instances with their own SMs, memory and L2, and NVIDIA describes it as providing quality of service with fault isolation. MPS fits trusted, cooperating processes. MPS can also run inside a MIG instance when one tenant has several processes.

**Q: How does Kubernetes time-slicing differ from MPS sharing in NVIDIA's device plugin?**
**Short:** Time-slicing interleaves workloads with no memory isolation in one fault domain, and MPS sharing runs them concurrently and enforces an equal memory and compute fraction per replica.
The device plugin README says that with time-slicing nothing isolates replicas: each sees all GPU memory and they share one fault domain, so if one crashes they all do. With MPS sharing the MPS control daemon limits each replica to an equal fraction of device memory and compute. The two strategies are mutually exclusive and apply to every GPU on a node. MPS sharing is experimental as of plugin v0.15.0 and is not supported on MIG-enabled devices.

**Q: When do you use a green context instead of MPS?**
**Short:** A green context partitions SMs inside one process with no daemon, and MPS shares a GPU across processes, so the process boundary decides which one applies.
A green context is application code splitting one process's view of the SMs, for example a decode partition and a prefill partition in one inference server. It has no effect across processes. MPS is an operator-run daemon that lets separate processes share a GPU with caps. The two can interact: NVIDIA's driver API notes say a green-context kernel can use more SMs than provisioned under Volta+ MPS with `CUDA_MPS_ACTIVE_THREAD_PERCENTAGE`. The green-context sub-file covers that API in depth.

**Q: What is MPS static SM partitioning, and how big is a partition unit?**
**Short:** On Ampere and later it binds clients to disjoint SM partitions built from chunks: 8 SMs on Hopper and later data-center GPUs, 4 or 2 SMs on older ones.
Static mode starts with `nvidia-cuda-mps-control -d -S` in v2 (or partitions on a named server in v3). The operator creates partitions in chunks, and each client sets `CUDA_MPS_SM_PARTITION` before it creates a context or fails with `CUDA_ERROR_INVALID_RESOURCE_CONFIGURATION`. A chunk is 8 SMs on Hopper and later, 4 SMs (v2) or 2 SMs (v3) on pre-Hopper data-center GPUs, and 2 SMs on integrated GPUs. Static mode ignores active thread percentage. Inside a partition, the multiprocessor count attribute reports the partition's SMs.

**Q: How many clients can one MPS server take per GPU?**
**Short:** Up to 60 client contexts per device with the default CUDA_DEVICE_MAX_CONNECTIONS of 2, and raising that setting lowers the number of clients the server accepts.
Each client exclusively owns its share of a pool of hardware work-queue connections, and the default is 2 per Volta MPS client. With that default a server supports up to 60 client contexts per device, ideally one primary context per process. A client that asks for more connections with a larger `CUDA_DEVICE_MAX_CONNECTIONS` uses more of the pool, so fewer clients fit. Past the limit, context creation fails with an API error and the server logs the failed connection.

**Q: Why do jobs from a second Linux user appear to hang on an MPS GPU?**
**Short:** Legacy MPS runs one server per user, so the daemon queues the second user's clients until all of the first user's clients exit, whatever the compute mode.
The control daemon allows one active server at a time, launched with the UID of its first client. A client with a different UID waits while the daemon asks the current server to shut down once its clients disconnect. That serializes users regardless of GPU exclusivity settings. `-multiuser-server` mode lets all users connect to one root server, but it drops isolation between users and shares error containment across them. MPS v3 can run several named servers at once.

**Q: Why does `nvidia-smi` not show each MPS client's GPU usage?**
**Short:** Monitoring and accounting tools attribute all MPS client activity to the MPS server process, so per-client data must come from MPS's own logs and client listings.
NVIDIA's documentation states that nvidia-smi and NVML attribute all MPS client behavior to the MPS server process. Client processes appear with type `M+C`, but utilization and accounting land on the server. For per-client views use `echo ps | nvidia-cuda-mps-control` (v2), `nvidia-cuda-mps-control client list --all` (v3), and `server.log`. Plan for this before building a chargeback or alerting system on per-process NVML data.

**Q: What does `CUDA_MPS_CLIENT_PRIORITY` do?**
**Short:** It sets a client to normal (0) or below-normal (1) priority, mapping its stream priorities into a lower internal range, and it is a scheduling hint, not a guarantee.
Normally only `cudaStreamCreateWithPriority` inside the program sets priority. With client priority, an operator can mark a whole process below normal, so even its high-priority streams rank under a normal client's default stream. NVIDIA's example: process B at below normal with stream priority -3 no longer runs ahead of process A at normal priority on its default stream. Changes apply on the next client connection. Like stream priority, it never preempts work already running.

**Q: Why does NVIDIA recommend `EXCLUSIVE_PROCESS` compute mode with MPS?**
**Short:** It lets only one process open the GPU, which under MPS is the server, so no non-MPS process can bypass the server and time-slice against it.
Exclusive-mode rules apply to the MPS server, not to MPS clients, so exclusive-process mode still lets any number of clients share the GPU through the server. What it blocks is a second process opening the GPU directly, for example a job started with a different pipe directory, which would otherwise time-slice against the whole MPS group. NVIDIA calls it insurance that the server is the single point of arbitration for that GPU. Compute modes are not supported on Tegra.

**Q: How do you give an MPS context an exact number of SMs from code?**
**Short:** Create the context with an execution affinity of type CU_EXEC_AFFINITY_TYPE_SM_COUNT, then read the real count with cuCtxGetExecAffinity, because the request rounds up.
`cuCtxCreate` takes a `CUctxCreateParams` whose `execAffinityParams` array can hold a `CU_EXEC_AFFINITY_TYPE_SM_COUNT` entry. The driver API documentation says the limit is rounded up to the next hardware-supported amount and is supported only under Volta+ MPS. So the context may get more SMs than requested, and capacity math must use the value from `cuCtxGetExecAffinity`. NVIDIA lists exact SM counts per client as the most precise provisioning strategy.

**Q: What does MPS v3 change compared with Legacy MPS v2?**
**Short:** It is an opt-in protocol with scriptable module-verb commands, multiple named servers, namespaces that subdivide a server's limits, TOML config, and cgroup-aware routing and memory limits.
v3 starts with `-p 3` or `CUDA_MPS_PROTOCOL_VERSION=3`, and v2 stays the default and keeps working. Commands look like `nvidia-cuda-mps-control server create training`. A namespace gives a group of clients its own memory limit, thread percentage, priority and SM partitions inside one server. From r620, a namespace can map to a cgroup v2 subtree so container clients route to it automatically, and weighted timeslicing scales each server's timeslice. Memory partitioning with soft and hard limits needs CUDA 13.4+ and cgroup v2.

**Q: Which CUDA features break or need care under MPS?**
**Short:** Dynamic parallelism is unsupported, CUDA-GDB needs MPS bypassed, only 64-bit Linux and QNX are supported, and on Tegra client termination, CUDA IPC and cooperative launches are unsupported.
A module that uses dynamic parallelism fails to load under MPS. CUDA-GDB works only without MPS, so set `CUDA_MPS_PIPE_DIRECTORY` to an empty or missing directory for a debug session. Compute Sanitizer and CUPTI-based profilers are supported. The server fails to start for 32-bit applications or on operating systems other than Linux and QNX. Check these before moving a workload under MPS, because the failures show up as load or init errors far from the cause.

---

## 13. Best Practices

1. **Decide the failure domain first.** Put only processes that can share a fate on one MPS GPU. Give untrusted or critical tenants MIG instances or their own GPUs.
2. **Set `EXCLUSIVE_PROCESS` and pin devices by UUID.** The server becomes the only arbiter, and the daemon's device remapping cannot confuse clients.
3. **Always set a memory limit per client.** Size it with headroom for CUDA's internal allocations, which count against it.
4. **Use active thread percentage for caps and static partitions for isolation.** Do not expect a percentage to stop interference.
5. **Read back what you were granted.** Size grids from `cudaDevAttrMultiProcessorCount` inside the client, and read `cuCtxGetExecAffinity` after a programmatic limit.
6. **Drain before exit and wire termination into the orchestrator.** Synchronize in the shutdown path, give a grace period longer than one batch, and use `terminate_client` / `client terminate` before a forced kill.
7. **Watch `server.log`, not only nvidia-smi.** Per-client connects, exits, faults and the faulting PID are there, and NVML attributes everything to the server.
8. **Prefer MPS v3 namespaces over many daemons for mixed workloads.** One daemon with named servers and namespaces replaces the v2 pattern of several daemons on separate pipe directories.

---

## 14. Case Study

**Scenario (illustrative).** A platform team serves 6 small transformer models (embedding, reranking, classification) on each H100 80 GB node GPU. Each model runs as its own Python process with its own CUDA context. At typical traffic, each process launches kernels that occupy about 20-30 SMs of 132, and each holds 6-9 GB of weights and buffers. The first deployment shares the GPU with plain time-slicing through the Kubernetes device plugin with 6 replicas.

**What time-slicing gives.** Only one context runs on the compute engine at a time. With six contexts, each process waits through the others' slices, and the SMs outside the running process's 20-30 stay idle. Tail latency grows with the number of co-located processes even when the GPU is mostly empty. There is also no memory cap: one model that leaks or receives an oversized batch takes the free memory, and the next process to allocate gets an out-of-memory error.

**BROKEN configuration.**

```yaml
# BROKEN: device plugin time-slicing, no memory or compute limits, one fault domain.
# Six processes take turns, so most SMs idle in every slice. A leak in one model
# OOMs the others. One model's illegal access can end every process on the GPU.
sharing:
  timeSlicing:
    resources:
      - name: nvidia.com/gpu
        replicas: 6
```

```mermaid
flowchart LR
    classDef bad   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef proc  fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef warn  fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold

    ts(["Time-slicing<br/>6 replicas"]) --> turns(["Contexts take turns<br/>most SMs idle"])
    ts --> oom(["No memory cap<br/>one leak OOMs all"])
    mps(["MPS<br/>static partitions"]) --> overlap(["Kernels overlap<br/>own SM chunks"])
    mps --> caps(["Memory limit<br/>per client"])
    mps --> shared(["Fault domain<br/>still shared"])

    class ts io
    class turns,oom bad
    class mps proc
    class overlap,caps proc
    class shared warn
```

**FIX: MPS with static partitions and memory limits.**

```bash
# FIX: one MPS v3 daemon per GPU, one named server, static partitions sized to
# each model's measured SM use, and a memory limit per namespace.
sudo nvidia-smi -i 0 -c EXCLUSIVE_PROCESS
nvidia-cuda-mps-control -d -p 3
nvidia-cuda-mps-control server create serving --allowed-devices=GPU-<uuid>

# H100: 132 SMs = 16 chunks of 8 SMs + 4 left over. Six models, measured at
# 20-30 SMs each, get 3 chunks (24 SMs) or 2 chunks (16 SMs).
for m in embed rerank cls_a; do
  nvidia-cuda-mps-control sm-partition create $m --server=serving \
      --device=GPU-<uuid> --chunks=3
done
for m in cls_b cls_c; do
  nvidia-cuda-mps-control sm-partition create $m --server=serving \
      --device=GPU-<uuid> --chunks=2
done
nvidia-cuda-mps-control sm-partition create cls_d --server=serving \
    --device=GPU-<uuid> --chunks=3 --include-remainder=true   # 24 + 4 = 28 SMs
# 3+3+3+2+2+3 = 16 chunks: every SM is assigned.

# Each process: its partition and a 10 GB memory cap.
#   CUDA_MPS_SM_PARTITION=<value printed by sm-partition create>
#   CUDA_MPS_PINNED_DEVICE_MEM_LIMIT="0=10G"
```

The `CUDA_MPS_SM_PARTITION` value is the `GPU-<uuid>/<id>` string that `sm-partition create` prints. Each pod's environment carries its own value. Each process now runs its kernels concurrently on its own SMs. A leak hits that process's 10 GB cap instead of the whole GPU. Grid sizes come from the multiprocessor count attribute, which reports the partition size inside each client.

**What the fix does not change.** All six processes still share one fault domain. A fatal fault in the reranker is reported to the five other clients, the server goes to `FAULT`, and all six must exit and restart. The team therefore makes every process restart fast, with weights loaded from a local NVMe cache. It adds the drain-before-exit shutdown path from Section 10, so a rolling deploy never kills a client mid-kernel. A customer-facing model with strict availability targets moves to a separate MIG instance or GPU. Memory bandwidth and L2 also stay shared: if a profile later shows HBM saturation from one model degrading the others, MIG is the tool, because no MPS control partitions bandwidth.

**How to verify.** `nvidia-cuda-mps-control sm-partition list --server=serving --all` shows every chunk assigned. Inside each client, `cudaDevAttrMultiProcessorCount` matches its partition. `server.log` shows six clients `ACTIVE`. Nsight Systems on two clients at once shows their kernels overlapping in time rather than alternating, which is the direct evidence that time-slicing is gone.
