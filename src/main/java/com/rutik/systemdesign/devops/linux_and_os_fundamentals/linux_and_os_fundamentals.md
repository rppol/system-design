# Linux & OS Fundamentals

> Phase 1 — Foundations · Difficulty: Intermediate

> **Version anchor (2026-11-25).** **Linux kernel mainline v7.3** (2026-10-18; 7.4 is at release candidate), with **6.18.x the current LTS line** (shipped late 2025, supported through December 2028); **cgroup v2 is what a current cluster requires**: Kubernetes 1.35's kubelet refuses to start on a cgroup v1 node by default (KEP-5573); **Memory QoS** (KEP-2570) is **Beta and on by default in Kubernetes 1.37** but writes no `memory.high`, `memory.min` or `memory.low` until the kubelet config asks for them; **systemd v262** (latest stable patch v262.2, 2026-11-05); **RHEL 10** (GA 2025-05-20); **Ubuntu 26.04 LTS "Resolute Raccoon"** (2026-04-23, current LTS; 24.04 remains supported). **PSI** (pressure stall information) has been in the kernel since 4.20, and the kubelet's `KubeletPSI` gate is stable and locked on from Kubernetes 1.36. **sched_ext** (BPF-defined schedulers, `CONFIG_SCHED_CLASS_EXT`) is mainline since Linux 6.12; the `sched-ext/scx` scheduler collection is at **v1.1.5** (2026-11-24).

The operating system is the substrate every container, pod, and cloud VM runs on. A senior DevOps engineer who understands processes, signals, file descriptors, cgroups, and namespaces can explain *why* a pod gets OOMKilled, *why* a graceful shutdown hangs, and *why* a "container" is just a process with a restricted view of the kernel — not a virtual machine.

---

## 1. Concept Overview

Linux is a multi-user, multi-tasking, monolithic-kernel operating system. For DevOps the kernel matters because **containers are a kernel feature, not a product**: Docker, containerd, and Kubernetes are orchestration layers over three Linux primitives — **namespaces** (what a process can *see*), **cgroups** (what a process can *use*), and **capabilities** (what a process can *do*).

The kernel manages four resource classes that every production incident eventually traces back to:

- **CPU** — scheduled by EEVDF (Earliest Eligible Virtual Deadline First), the SCHED_NORMAL scheduler; cgroup CPU-bandwidth quotas can throttle it.
- **Memory** — virtual memory backed by physical RAM and swap; the OOM killer reaps processes under pressure.
- **I/O** — block devices and the page cache; `iostat`/`iotop` expose saturation.
- **Processes** — created via `fork()`/`exec()`, terminated via signals, reaped via `wait()`.

User space talks to the kernel through **system calls** (`read`, `write`, `openat`, `clone`, `mmap`). Tracing those syscalls (`strace`, `bpftrace`) is how you debug a process whose logs say nothing.

---

## 2. Intuition

> **One-line analogy**: The kernel is the building's facilities management — it owns the power (CPU), the rooms (memory), the plumbing (I/O), and the keys (capabilities); every process is a tenant that must ask facilities for everything via a service desk (system calls).

**Mental model**: A running Linux system is a tree of processes descending from PID 1 (`init`/`systemd`), each with its own virtual address space, file-descriptor table, and set of credentials. The kernel time-slices the CPU among them and gives each the *illusion* of owning the whole machine. A container shrinks that illusion further: the process still runs on the host kernel, but namespaces narrow its view (it sees PID 1 = its own entrypoint) and cgroups cap its consumption.

**Why it matters**: Most production failures are resource failures — out of memory, out of file descriptors, out of PIDs, CPU-throttled, disk full. You cannot diagnose them from application logs; you read them from `/proc`, `dmesg`, `cgroup` files, and `ss`. The engineer who knows where these live resolves incidents in minutes instead of hours.

**Key insight**: "Containerization" is subtractive, not additive. You start with a normal process and *remove* its ability to see/use the rest of the system. Understanding the un-restricted process first makes every container behavior obvious.

---

## 3. Core Principles

1. **Everything is a process or a file.** Devices, sockets, and pipes are file descriptors. A process is an entry in the kernel's task list with an address space and credentials.
2. **Isolation is composed from namespaces.** There are 8 namespace types (PID, NET, MNT, UTS, IPC, USER, CGROUP, TIME). A container is a process placed into a fresh set of them.
3. **Limits come from cgroups.** Control groups (v2 is the modern unified hierarchy) cap CPU, memory, I/O, and PIDs per group. Kubernetes resource limits become cgroup limits.
4. **Signals are the IPC of lifecycle.** SIGTERM (graceful), SIGKILL (forced, uncatchable), SIGHUP (reload) drive every shutdown and restart you operate.
5. **The kernel protects itself with the OOM killer.** When memory is exhausted and cannot be reclaimed, the kernel kills the process with the worst `oom_score` to survive.
6. **Resources are finite and per-namespace.** File descriptors (`ulimit -n`), PIDs (`pids.max`), and memory (`memory.max`) all have ceilings that production workloads routinely hit.

---

## 4. Types / Architectures / Strategies

### The 8 namespace types

| Namespace | Isolates | Container effect |
|-----------|----------|------------------|
| PID | Process IDs | Container's entrypoint becomes PID 1 |
| NET | Network stack (interfaces, routes, ports) | Container gets its own `eth0`, ports |
| MNT | Mount points | Container sees only its own filesystem |
| UTS | Hostname/domain | `hostname` differs from host |
| IPC | System V IPC, POSIX message queues | Isolated shared memory |
| USER | UID/GID mappings | Root in container ≠ root on host |
| CGROUP | cgroup root view | Hides host cgroup hierarchy |
| TIME | Boot/monotonic clocks | (5.6+) per-container clock offset |

### cgroups v1 vs v2

| Aspect | cgroups v1 | cgroups v2 |
|--------|-----------|-----------|
| Hierarchy | Multiple, one per controller | Single unified tree |
| Memory limit file | `memory.limit_in_bytes` | `memory.max` |
| Soft limit | `memory.soft_limit_in_bytes` | `memory.high` (throttle before OOM) |
| Default on modern distros | No longer shipped as the default anywhere mainstream | Default (RHEL 10, Ubuntu 24.04+) |
| Kubernetes support | Deprecated since 1.31; kubelet refuses to start on it by default from 1.35 (`failCgroupV1: false` overrides it; no removal date set before 1.38) | GA since 1.25; the only version a 1.35+ kubelet starts on by default |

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

    subgraph US["User Space"]
        direction TB
        systemd(["systemd (PID 1)"]) --> sshdProc(sshd)
        systemd --> ctrd(containerd)
        ctrd --> shim(container shim)
        shim --> app(["app (PID 1 in ns)"])
    end

    subgraph KS["Kernel Space"]
        direction TB
        sched("Scheduler (EEVDF)")
        memmgr("Memory mgr<br/>VM + page cache")
        vfs("VFS / block layer")
        net(Network stack)
        nsc("Namespaces + cgroups<br/>+ capabilities")
    end

    app -->|"syscalls:<br/>read / write / clone"| KS
    KS -.->|introspection| procfs(["/proc/PID/"])
    KS -.->|"limits + accounting"| cgroupfs(["/sys/fs/cgroup/"])
    KS -.->|lifecycle| signals(["signals<br/>SIGTERM / SIGKILL"])

    class systemd,app io
    class sshdProc,ctrd,shim train
    class sched,memmgr,vfs,net,nsc mathOp
    class procfs,cgroupfs,signals base
```

User-space processes reach the kernel only through syscalls; the kernel exposes its internal state back out through three interfaces — `/proc`, `/sys/fs/cgroup`, and signals — which is exactly where `strace`, `top`, and `kubectl top` get every number they show.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph NP["Normal Process"]
        direction TB
        np1(Sees all PIDs)
        np2(Sees host net)
        np3(Sees host fs)
        np4(Unlimited RAM)
    end

    subgraph CP["Containerized Process"]
        direction TB
        cp1(["PID ns: own tree only"])
        cp2(["NET ns: own eth0"])
        cp3(["MNT ns: own root fs"])
        cp4(["memory.max = 512M"])
    end

    NP -->|"apply namespaces<br/>+ cgroups"| CP

    class np1,np2,np3,np4 base
    class cp1,cp2,cp3,cp4 frozen
```

A "container" is a process with restricted views: namespaces narrow what it can see, cgroups cap what it can use — nothing is added, only subtracted (the Key Insight from §2).

---

## 6. How It Works — Detailed Mechanics

### Process creation: fork + exec

```bash
# A shell running "ls" does roughly this:
#   pid = fork();              // clone the process (copy-on-write address space)
#   if (pid == 0) execve("/bin/ls", argv, envp);  // replace image in child
#   else waitpid(pid, &status, 0);                 // parent reaps the child
```

When a child ends, the kernel frees its memory but keeps a small record: the PID, the exit status and the resource use. The record stays in the process table until the parent calls `wait()`. While it waits there, the child is a zombie. If the parent ends first, its zombies pass to PID 1, which must reap them. In a container, a small init such as `tini` does this.

<!-- clip the-child-exits-and-its-record-waits -->

Containers use `clone()` (the generalized `fork`) with namespace flags:

```c
clone(child_fn, stack, CLONE_NEWPID | CLONE_NEWNET | CLONE_NEWNS | SIGCHLD, arg);
```

### Inspecting a process via /proc

```bash
PID=$(pgrep -n nginx)
cat /proc/$PID/status      | grep -E 'VmRSS|Threads|FDSize'  # memory, thread, fd counts
ls  /proc/$PID/fd          | wc -l                            # open file descriptors
cat /proc/$PID/limits      | grep 'open files'                # soft/hard fd limit
cat /proc/$PID/cgroup                                         # which cgroups it belongs to
readlink /proc/$PID/ns/pid                                    # PID namespace inode
```

### cgroup v2 limits in practice

```bash
# Kubernetes translates "resources: limits: memory: 512Mi, cpu: 500m" into:
cat /sys/fs/cgroup/kubepods.slice/.../memory.max     # 536870912  (512 * 1024^2)
cat /sys/fs/cgroup/kubepods.slice/.../cpu.max        # 50000 100000  (0.5 CPU: 50ms per 100ms)
cat /sys/fs/cgroup/kubepods.slice/.../memory.current # live usage
cat /sys/fs/cgroup/kubepods.slice/.../memory.events  # oom_kill counter
```

`cpu.max = "50000 100000"` means 50 ms of CPU time per 100 ms period = 0.5 cores. Exceed it and the process is **throttled** (paused), not killed — which manifests as latency spikes, not crashes.

**In plain terms.** "A CPU limit is not a speed dial — it is a budget of microseconds you may burn per 100 ms, and when it runs out you are frozen until the next period starts."

```
cores       = quota / period                       both values in microseconds
memory.max  = <Mi value> x 1024 x 1024             Kubernetes Mi is binary, not decimal
```

| Symbol | What it is |
|--------|------------|
| `quota` | First number in `cpu.max` — microseconds of CPU time granted per period |
| `period` | Second number — length of the accounting window, default 100000 us = 100 ms |
| `quota / period` | Effective core count; Kubernetes `500m` means 0.5 of this ratio |
| throttled | Budget spent before the period ended — the task is descheduled until the next one |
| `memory.max` | Hard byte ceiling for the cgroup; breaching it triggers a cgroup-local OOM kill |

**Walk one example.** Kubernetes CPU limits translated into the two numbers in the file:

```
   K8s limit      cpu.max            quota / period        effective cores
      500m        50000 100000       50000 / 100000              0.5
     1000m       100000 100000      100000 / 100000              1.0
     1500m       150000 100000      150000 / 100000              1.5
     2000m       200000 100000      200000 / 100000              2.0
```

Note that `1500m` exceeds one period's wall-clock length — 150 ms of CPU cannot be spent in a 100 ms window by one thread, so a 1.5-core limit is only reachable by a *multi-threaded* process running on two cores at once. A single-threaded app can never exceed 1.0 no matter how high you set the limit.

**Walk the throttling cost.** Now see why pitfall 3 below calls this a tail-latency problem rather than a capacity problem. Take a request that needs 120 ms of CPU work, under the `500m` limit (50 ms per 100 ms period):

```
   period 1    spend 50 ms of budget    ->  70 ms of work left, THROTTLED for 50 ms
   period 2    spend 50 ms of budget    ->  20 ms of work left, THROTTLED for 50 ms
   period 3    spend 20 ms of budget    ->  done, 30 ms of budget unused

   CPU time actually used : 120 ms
   wall-clock elapsed     : 100 + 100 + 20 = 220 ms
   latency inflation      : 220 / 120 = 1.83x
```

The request burned 120 ms of CPU but took 220 ms to answer — the extra 100 ms is pure sitting-still. This is exactly why average CPU utilization can look low (the process stands still by force for 100 of the 220 ms, about 45% of the time) while P99 latency nearly doubles, and why `container_cpu_cfs_throttled_periods_total` is the metric that gives it away.

**Walk the memory conversion.** The `512Mi` limit at the top of this block:

```
   512Mi  =  512 x 1024 x 1024  =  536,870,912 bytes   <- matches memory.max above
     1Gi  =  1024 x 1024 x 1024 = 1,073,741,824 bytes
```

The section 14 case study's fix leans on the same arithmetic: `-XX:MaxRAMPercentage=75.0` against a `1Gi` limit gives a max heap of `1073741824 x 0.75 = 805,306,368` bytes = **768 Mi**, deliberately leaving `1024 - 768 = 256 Mi` for metaspace, thread stacks, and native allocations — all of which count against `memory.max` but live outside the heap the JVM is capping.

### Pressure stall information (PSI): contention before it becomes OOM or throttling

Utilization says how busy a resource is; PSI says how much time work spent **waiting** for it. The kernel exports it per resource in `/proc/pressure/{cpu,memory,io}` and, on cgroup v2, per cgroup in `cpu.pressure`, `memory.pressure` and `io.pressure`:

```bash
cat /sys/fs/cgroup/kubepods.slice/.../memory.pressure
some avg10=23.00 avg60=9.41 avg300=2.10 total=48211904
full avg10=4.00 avg60=1.32 avg300=0.30 total=7702133
```

| Field | Meaning |
|---|---|
| `some` | Share of wall time in which at least one task was stalled on the resource |
| `full` | Share of wall time in which all non-idle tasks were stalled at once; no useful work on that resource. CPU `full` at system level is always 0 |
| `avg10` / `avg60` / `avg300` | Those shares, in percent, over 10 s, 60 s and 300 s windows |
| `total` | Cumulative stall time in microseconds, for custom windows and short spikes the averages hide |

**Walk one example.** The output above comes from a container with `memory.max` at 1 Gi whose working set is 1.1 Gi. In the last 10 s some task waited 2.3 s on page reclaim and refaults (`some avg10=23.00`), and for 0.4 s every task waited (`full avg10=4.00`). `memory.events` shows `oom_kill 0`, CPU utilization looks normal, and p99 latency has doubled. Only PSI shows that the limit is already costing time, before the OOM killer ever runs.

Three consumers act on it. The kubelet (`KubeletPSI`, stable from 1.36, needs cgroup v2 and `CONFIG_PSI=y`) exports `container_pressure_{cpu,memory,io}_waiting_seconds_total` (the `some` total) and `..._stalled_seconds_total` (the `full` total) on `/metrics/cadvisor`. **systemd-oomd** kills the cgroup with the most reclaim when its memory `full` pressure stays above 60% for 30 s (the `DefaultMemoryPressureLimit` and `DefaultMemoryPressureDurationSec` defaults), which acts before the kernel OOM killer would. A program can also register a trigger and `poll()` for it, for example `some 150000 1000000` (150 ms of stall in any 1 s window); windows must be 500 ms to 10 s, and unprivileged users must use multiples of 2 s.

```promql
# Fraction of the last 5 minutes in which some task in the container waited for memory
rate(container_pressure_memory_waiting_seconds_total{container="api"}[5m]) > 0.10
```

### sched_ext: BPF-defined CPU schedulers

Since Linux 6.12, `CONFIG_SCHED_CLASS_EXT` adds a scheduler class whose policy is a set of BPF programs implementing `struct sched_ext_ops`, loaded at runtime like any BPF program. Loading one moves all `SCHED_NORMAL`, `SCHED_BATCH`, `SCHED_IDLE` and `SCHED_EXT` tasks onto it, unless the scheduler sets `SCX_OPS_SWITCH_PARTIAL`, in which case only `SCHED_EXT` tasks move. The safety model is the reason it can run in production: if the BPF scheduler errors, leaves a runnable task unscheduled past its watchdog timeout (30 s at most), or an operator presses `SysRq-S`, the kernel unloads it and returns every task to the fair scheduler. `/sys/kernel/sched_ext/state` and `/sys/kernel/sched_ext/root/ops` show what is loaded.

The `sched-ext/scx` repository ships ready schedulers such as `scx_rusty` (load balancing across LLC domains), `scx_lavd` (latency-critical interactive work), `scx_bpfland` and `scx_layered`, the last of which Meta uses to give classes of a service their own CPU policy. For DevOps the practical use is narrow: a tuned scheduler can be tried on one node pool without a kernel rebuild, and backed out by stopping a process. It is not a substitute for CPU requests and limits, which still act through cgroups.

### The OOM killer

When memory cannot be reclaimed, the kernel computes an `oom_score` per process (roughly proportional to memory used, adjusted by `oom_score_adj` in `-1000..1000`) and kills the highest. In a cgroup-limited container, hitting `memory.max` triggers a **cgroup-local** OOM kill even if the node has free RAM:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pressure(["Memory cannot<br/>be reclaimed"]) --> scope{"Pressure<br/>scope?"}
    scope -->|"node-wide"| nodescan("Score every process<br/>on the node")
    scope -->|"cgroup memory.max hit"| cgroupscan("Score processes<br/>in that cgroup only")
    nodescan --> pick(("Pick highest<br/>oom_score"))
    cgroupscan --> pick
    pick --> kill(["SIGKILL the victim"])

    class pressure req
    class scope,nodescan,cgroupscan,pick mathOp
    class kill lossN
```

**What the formula is telling you.** "The OOM killer does not look for the process that caused the problem — it ranks candidates by how much memory each one would free, then kills the biggest."

```
oom_score ~ memory used by the process, then shifted by oom_score_adj (-1000..1000)
victim    = argmax(oom_score) within the scope that hit its ceiling
```

| Symbol | What it is |
|--------|------------|
| `oom_score` | Per-process kill ranking, roughly proportional to its memory footprint |
| `oom_score_adj` | Operator bias, `-1000` to `+1000`; `-1000` makes a process effectively unkillable |
| scope | Either the whole node, or one cgroup — set by *which* ceiling was breached |
| `argmax` | Highest scorer wins the kill; ties broken by the kernel's scan order |

**Walk one example.** Three containers share one 1 Gi limit, set on the Pod. The sidecar proxy leaks and has grown from 90 Mi to 164 Mi, so the sum is at the limit:

```
                       memory used     oom_score_adj     effective ranking
   java (no leak)          820 Mi           same               highest  <- killed
   sidecar proxy (leaks)   164 Mi           same               middle
   log shipper              40 Mi           same               lowest
```

Two consequences follow directly. First, "biggest, not guiltiest" means a well-behaved memory-hungry process is killed for a small leaky neighbour's pressure. A memory limit on the leaking container itself changes the scope: if it is lower than the 164 Mi left for that container, only that container is killed. Second, because the scope is whichever ceiling broke, a cgroup that hits `memory.max` picks its victim *from inside that cgroup only* — the node's remaining free RAM is never consulted.

<!-- clip small-leak-gets-the-big-neighbour-killed -->

`oom_score_adj` (`-1000..1000`) shifts the ranking within whichever scope hit its ceiling — the whole node, or just the offending cgroup — which is exactly why a container can be OOM-killed while `kubectl top node` still shows free memory.

```bash
dmesg -T | grep -i 'killed process'
# [Tue ...] Memory cgroup out of memory: Killed process 12345 (java) total-vm:...
```

### Signals and graceful shutdown

```bash
kill -TERM <pid>   # 15: polite "please exit"; app can trap and drain
kill -KILL <pid>   #  9: kernel removes the process; cannot be caught/ignored
kill -HUP  <pid>   #  1: conventionally "reload config" (nginx, haproxy)
```

Kubernetes sends **SIGTERM**, waits `terminationGracePeriodSeconds` (default **30s**), then **SIGKILL**. A `preStop` hook runs first and uses up part of the same grace period. An app that ignores SIGTERM will always be hard-killed after the grace period — dropping in-flight requests.

<!-- clip grace-budget-runs-out -->

```mermaid
sequenceDiagram
    participant K as Kubelet
    participant A as App process

    K->>A: SIGTERM (please exit)
    Note over A: stop accepting new work<br/>drain in-flight requests
    alt exits before grace period
        A-->>K: process exits (0)
    else grace period expires (default 30s)
        K->>A: SIGKILL (forced)
        A-->>K: process killed (137)
    end
```

Only two outcomes exist: the app traps SIGTERM and exits cleanly, or the grace period elapses and SIGKILL ends it unconditionally — this is why "always trap SIGTERM" (§13) is the single highest-leverage shutdown fix.

---

## 7. Real-World Examples

- **Kubernetes pod eviction**: under node memory pressure the kubelet evicts BestEffort pods first by sending SIGTERM; the underlying mechanism is cgroup accounting plus the OOM killer for limit breaches.
- **Datadog/Prometheus node exporters** read `/proc` and `/sys/fs/cgroup` to produce `node_memory_*`, `container_cpu_cfs_throttled_seconds_total`, etc. — the metrics you alert on are literally these files.
- **systemd as PID 1** on cloud VMs manages service units, restarts, and journald logging; `systemctl` and `journalctl -u <svc>` are the first tools on any EC2 debugging session.
- **gVisor (Google)** and **Kata Containers** trade some of the "shared kernel" model for stronger isolation by interposing a user-space kernel or a lightweight VM — relevant when running untrusted multi-tenant workloads.

---

## 8. Tradeoffs

| Decision | Option A | Option B | Key factor |
|----------|----------|----------|-----------|
| Init in containers | App as PID 1 (simple) | `tini`/`dumb-init` (reaps zombies, forwards signals) | Does the app spawn children / handle SIGTERM? |
| Memory control | `memory.max` hard limit (OOM on breach) | `memory.high` throttle (reclaim pressure); on Kubernetes the kubelet writes it only when `memoryThrottlingFactor` is set | Tolerate latency vs tolerate kills |
| CPU control | CPU limits (throttling) | CPU requests only (no cap) | Latency-sensitive vs throughput batch |
| Isolation strength | Namespaces (shared kernel, fast) | microVM/gVisor (stronger, overhead) | Trust level of workload |
| Swap | kubelet `NoSwap` (default) | kubelet `LimitedSwap` (`memory.swap.max` per container) | Predictability vs memory headroom |
| Contention signal | Utilization (`memory.current`, CPU %) | PSI (`*.pressure`, `container_pressure_*`) | How full vs how much time work lost waiting |
| CPU scheduling policy | In-kernel fair scheduler (EEVDF) | sched_ext BPF scheduler (6.12+) | Default for all vs workload-specific policy tested without a kernel rebuild |

---

## 9. When to Use / When NOT to Use

**Reach for OS-level reasoning when:**
- Diagnosing OOMKills, CPU throttling, "too many open files", zombie processes, or hung shutdowns.
- Sizing requests/limits and `ulimit`s for a workload.
- Hardening a container (drop capabilities, run non-root, read-only rootfs).

**Do NOT over-index on it when:**
- The problem is clearly application logic (a 500 from a bad query) — go to app logs/traces first.
- A managed platform abstracts it well; you rarely tune kernel scheduler parameters by hand on a managed node pool.

---

## 10. Common Pitfalls

**Pitfall 1 — PID 1 doesn't reap zombies, and ignores SIGTERM.**

```dockerfile
# BROKEN: shell-form CMD makes /bin/sh PID 1; it does NOT forward SIGTERM to your app,
# and a parent process leaves <defunct> zombie children.
CMD npm start
```

```dockerfile
# FIX: exec-form with a tiny init. tini is PID 1: it forwards SIGTERM to node
# and reaps zombies whose parent has ended.
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server.js"]
# Or in Kubernetes: spec.shareProcessNamespace + a proper init, or just exec-form CMD,
# which makes node PID 1. Then node must handle SIGTERM and reap its own children.
```

An init at PID 1 reaps only the children that it has. While a parent that never calls `wait()` is alive, its zombies stay, with `tini` too.

<!-- clip the-child-exits-and-its-record-waits -->

**Pitfall 2 — "Too many open files" under load.** The default soft `ulimit -n` is often **1024**. A high-connection proxy or DB pool exhausts it and `accept()` returns `EMFILE`.

```bash
# Diagnose:
cat /proc/$(pgrep -n envoy)/limits | grep 'open files'   # 1024  524288
ls /proc/$(pgrep -n envoy)/fd | wc -l                    # 1023  <- at the ceiling
# FIX (systemd unit): LimitNOFILE=1048576
# A Pod has no field for this limit. Containers get it from the container runtime, and an
# entrypoint can raise its soft limit up to the hard limit: ulimit -n 524288
```

**Put simply.** "Every socket is a file descriptor, so a proxy needs at least two descriptors per connection it brokers — one facing the client, one facing the upstream."

```
fds needed ~= (client conns) + (upstream conns) + listeners + log files + epoll fds
EMFILE      when open fds reach the soft limit shown by `ulimit -n`
```

| Symbol | What it is |
|--------|------------|
| soft limit | Enforced ceiling, raisable by the process itself up to the hard limit; often 1024 |
| hard limit | Ceiling only root/systemd can raise; the `524288` in the `limits` output above — systemd's `DefaultLimitNOFILE` is `1024:524288` |
| `EMFILE` | The errno `accept()` returns once the soft limit is hit — new connections refused |
| `LimitNOFILE` | systemd directive that sets both limits for the unit |

**Walk one example.** A proxy fronting 5000 client connections against the default limit:

```
   client-side sockets            5,000
   upstream-side sockets          5,000
   listeners + logs + epoll         ~20
                                 -------
   descriptors required          10,020
   default soft ulimit -n         1,024   <- exceeded ~10x over
   after LimitNOFILE=1048576  1,048,576   <- ~105x headroom
```

The proxy stops at `(1024 - 20) / 2 = 502` brokered connections, not 5000, because each one costs two descriptors — which is why the diagnostic above shows `1023` open fds against a `1024` ceiling and the symptom is refused connections rather than a crash. The fix is deliberately enormous: descriptors are cheap kernel bookkeeping, so there is no reason to set a limit that merely covers today's peak.

**Pitfall 3 — Setting CPU limits on a latency-sensitive service.** A limit of `cpu: 500m` throttles the process every 100 ms period once it spends 50 ms; tail latency spikes appear with `container_cpu_cfs_throttled_periods_total` climbing while average CPU looks low. Often the fix is to set **requests** for scheduling but drop the **limit**.

<!-- clip quota-used-up-then-wait -->

---

## 11. Technologies & Tools

| Tool | Purpose | When |
|------|---------|------|
| `top` / `htop` / `btop` | Live process + resource view | First glance at load |
| `ps aux` / `pgrep` | Process enumeration/lookup | Find a PID |
| `strace` / `ltrace` | Trace syscalls / library calls | "Why is it stuck?" |
| `bpftrace` / `bcc` | eBPF tracing, low overhead | Production deep-dive |
| `lsof` | List open files/sockets | FD leaks, port owners |
| `ss` (replaces `netstat`) | Socket statistics | Connection states |
| `dmesg` / `journalctl` | Kernel ring buffer / systemd logs | OOM kills, driver errors |
| `systemctl` | Service management | Start/stop/status on VMs |
| `nsenter` | Enter a process's namespaces | Debug a container from the host |
| `vmstat` / `iostat` / `mpstat` | Memory / I/O / per-CPU stats | Saturation triage |
| PSI | PSI stall time per resource, node and cgroup | Contention before OOM or visible throttling |
| systemd-oomd | Kills by cgroup memory pressure (default 60% `full` for 30 s) | Desktop and VM hosts that should act before the kernel OOM killer |
| `sched-ext/scx` (`scx_rusty`, `scx_lavd`, `scx_layered`) | BPF CPU schedulers loaded at runtime | Testing a scheduling policy on Linux 6.12+ |

---

## 12. Interview Questions with Answers

**Q: A container's p99 latency doubled, it has had no OOM kill, and CPU utilization looks normal. What signal tells you memory is the cause?**
**Short:** Its cgroup `memory.pressure` (PSI): a rising `some` value means tasks are stalled on reclaim and refaults near `memory.max`, a cost that shows up long before any OOM kill.
Near its limit the kernel keeps the cgroup alive by reclaiming page cache and anonymous memory, and tasks wait for that reclaim and for refaults of pages it just evicted. Utilization metrics show a steady `memory.current` just under `memory.max`, and `memory.events` shows `oom_kill 0`, so nothing looks wrong. PSI measures the waiting directly: `some avg10=23.00` means some task was stalled on memory for 23% of the last 10 s. On Kubernetes 1.36+ the same data is `container_pressure_memory_waiting_seconds_total`, so alert on its rate rather than on percent-of-limit. The fix is a larger limit or a smaller working set (heap, cache size), not more CPU.

**Q: What is the difference between PSI `some` and `full`?**
**Short:** `some` is the share of time at least one task was stalled on the resource; `full` is the share in which every non-idle task was stalled at once, so no useful work happened.
Both are percentages over 10, 60 and 300 second windows plus a cumulative `total` in microseconds. `some` rises first and measures added latency for some of the work. `full` measures lost throughput: during that time the resource was the only thing anyone was doing. A memory `full` value that stays high means thrashing, which is what systemd-oomd acts on by default (60% for 30 s). CPU `full` is undefined at system level and reported as 0, but it is meaningful per cgroup. For alerting, `some` catches latency problems early and `full` catches the cases where the workload has effectively stopped.

**Q: What is sched_ext, and what happens if a BPF scheduler misbehaves?**
**Short:** A Linux 6.12+ scheduler class whose policy is a loaded BPF program; on an error, a stalled runnable task or `SysRq-S` the kernel unloads it and returns all tasks to the fair scheduler.
`CONFIG_SCHED_CLASS_EXT` lets a userspace loader attach BPF programs that implement `struct sched_ext_ops` (task enqueue, CPU selection, dispatch). Once loaded, normal tasks run under it, or only `SCHED_EXT` tasks if it sets `SCX_OPS_SWITCH_PARTIAL`. The kernel keeps the right to take control back: a BPF error, a runnable task not scheduled within the watchdog timeout (30 s at most), or `SysRq-S` aborts the scheduler and reverts every task to the fair class, so a buggy policy degrades to the default instead of hanging the machine. That makes it practical to test schedulers such as `scx_lavd` or `scx_layered` on one node pool, and to back them out by stopping a process rather than rebooting into another kernel.

**Q: What actually is a container at the kernel level?**
**Short:** A container is an ordinary process placed into its own namespaces and constrained by cgroups, with no separate "container" kernel object at all.
A container is an ordinary Linux process placed into its own set of namespaces and constrained by cgroups, optionally with reduced capabilities and a pivoted root filesystem. There is no "container" object in the kernel — `docker run` calls `clone()` with `CLONE_NEW*` flags, writes cgroup limits, and `execve()`s the entrypoint. This is why containers share the host kernel and start in milliseconds, unlike VMs.

**Q: A pod is OOMKilled but `kubectl top node` shows free memory. Why?**
**Short:** The container exceeded its cgroup `memory.max`, triggering a local OOM kill independent of node-level free memory.
The container exceeded its cgroup `memory.max` (its `resources.limits.memory`), triggering a *cgroup-local* OOM kill independent of node-level free memory. Requests affect scheduling and QoS; limits are a hard ceiling enforced per cgroup. Check `dmesg` for "Memory cgroup out of memory" and `memory.events` `oom_kill` count.

**Q: Difference between a process's requests and limits, and how do they map to the kernel?**
**Short:** Requests are a scheduling guarantee mapped to `cpu.weight` or reserved memory, while limits enforce via `cpu.max` throttling or `memory.max` OOM kill.
Requests are a scheduling guarantee (`cpu.weight` / reserved memory used by the scheduler to place the pod); limits are enforcement — `cpu.max` (CFS quota, causes throttling) and `memory.max` (causes OOM kill on breach). Requests never throttle or kill; limits do.

**Q: SIGTERM vs SIGKILL — why does graceful shutdown sometimes fail?**
**Short:** SIGTERM is catchable so a well-behaved app drains gracefully, while SIGKILL is uncatchable, and shutdown drops requests when SIGTERM is ignored or too slow.
SIGTERM (15) is catchable: a well-behaved app traps it, stops accepting new work, drains in-flight requests, then exits. SIGKILL (9) is uncatchable — the kernel destroys the process immediately. Shutdown "fails" (drops requests) when the app ignores SIGTERM or takes longer than `terminationGracePeriodSeconds`, after which Kubernetes escalates to SIGKILL.

**Q: What does the OOM killer use to choose a victim?**
**Short:** It computes an `oom_score` roughly proportional to memory footprint, adjusted by `oom_score_adj`, and kills the highest scorer under pressure.
It computes `oom_score` per process, roughly proportional to memory footprint, adjusted by `oom_score_adj` (`-1000` = never kill, `+1000` = kill first). Under whole-node pressure it kills the highest scorer; under cgroup pressure it kills within the offending cgroup. Kubernetes sets `oom_score_adj` so BestEffort pods die before Guaranteed ones.

**Q: Why might a process show 100% CPU but the service is slow, vs low CPU but slow?**
**Short:** High CPU with slowness is genuinely CPU-bound, rising `throttled_usec` means CFS bandwidth throttling, and high iowait means blocked disk or network I/O.
High CPU + slow = genuinely CPU-bound (profile the hot path). Low CPU + slow + a rising `nr_throttled`/`throttled_usec` in the cgroup's `cpu.stat` = CFS bandwidth throttling against a CPU limit. Low CPU + slow + high iowait (`vmstat`/`iostat`) = blocked on disk/network I/O. The metrics distinguish the three.

**Q: What is a zombie process and how does it arise in containers?**
**Short:** A zombie is an ended child whose parent has not read its exit status; in containers they pile up when the app or PID 1 never calls `wait()`.
A zombie (`<defunct>`) is a terminated child whose exit status hasn't been reaped by its parent via `wait()`. In containers, a shell or an app at PID 1 also gets the children of every process that has ended. If it never reaps them, zombies accumulate and can exhaust the PID table. Fix for those: an init like `tini`/`dumb-init` as PID 1, or `shareProcessNamespace` with a proper init. An app that never calls `wait()` for its own children must be fixed in its code, because an init cannot reap them while the app runs.

**Q: How do you debug a running container from the host without a shell inside it?**
**Short:** Use `nsenter` to enter the container's namespaces with host tools, or `kubectl debug` ephemeral containers, since distroless images have no shell.
Use `nsenter --target <host-pid> --mount --net --pid` to enter the container's namespaces with host tools, or `kubectl debug` ephemeral containers. Distroless/scratch images have no shell, so host-side `nsenter`, `crictl`, `strace -p`, and `/proc/<pid>/` inspection are essential.

**Q: What are Linux capabilities and why drop them?**
**Short:** Capabilities split root's powers into narrow units, and dropping all and adding back only what's needed shrinks the blast radius of a compromise.
Capabilities split root's powers into ~40 units (`CAP_NET_BIND_SERVICE`, `CAP_SYS_ADMIN`, etc.). Dropping all and adding back only what's needed shrinks the blast radius of a compromise — a container that only needs to bind port 80 gets `CAP_NET_BIND_SERVICE` and nothing else. `securityContext.capabilities.drop: ["ALL"]` is the hardened default.

**Q: cgroups v1 vs v2 — why does it matter for Kubernetes?**
**Short:** cgroups v2 gives better memory pressure control and, since Kubernetes 1.35, is what the kubelet requires — it won't start on a cgroup v1 node by default.
v2 is a single unified hierarchy with better memory pressure control (`memory.high` throttles before `memory.max` OOMs) and accurate accounting. Kubernetes added GA cgroup v2 support in 1.25, and starting in 1.35 the kubelet refuses to start on a cgroup v1 node by default (override with `failCgroupV1: false`, though the KEP sets no removal date before 1.38) — cgroup v2 is no longer just the modern option, it's what a current cluster requires. Mismatches between the runtime's expectation and the node's cgroup version cause subtle resource-enforcement bugs.

**Q: What does `ulimit -n` control and where does it bite in production?**
**Short:** It's the per-process soft limit on open file descriptors, so high-connection servers hit `EMFILE` and stop accepting connections once it's exhausted.
It's the per-process soft limit on open file descriptors (default often 1024). Sockets are FDs, so high-connection servers (proxies, brokers, DB pools) hit `EMFILE` ("too many open files") and stop accepting connections while CPU/memory look fine. Raise it with systemd `LimitNOFILE`. A Pod has no field for it: containers inherit it from the container runtime, and an entrypoint can raise the soft limit with `ulimit -n` up to the hard limit. Monitor open FDs against the ceiling.

**Q: How does the page cache affect "memory usage" readings?**
**Short:** Linux uses free RAM as reclaimable page cache, so "used" memory readings that include cache look alarming even though the cache is reclaimable.
Linux uses free RAM as page cache for file I/O; tools that report "used" memory including cache look alarming but the cache is reclaimable. `free -m` distinguishes `used` from `buff/cache` and `available`. In cgroups, page cache counts toward `memory.current`, which is why a file-heavy container can approach `memory.max` from cache alone and trigger reclaim.

**Q: What does the USER namespace isolate, and why is it a key container security boundary?**
**Short:** The USER namespace remaps UID/GID so a process can be root inside its container while mapping to an unprivileged host UID, so root in a container isn't root on the host.
The USER namespace remaps UID/GID numbers so a process can be root (UID 0) inside its own namespace while mapping to an unprivileged UID on the host, meaning root in a container is not root on the host. This is what lets rootless container runtimes (Podman, rootless Docker) run without host root privileges at all, shrinking the blast radius if the container is compromised. Without a USER namespace mapping, a container running as UID 0 that escapes its namespace (via a kernel exploit or a misconfigured volume mount) has genuine host root. Combine USER namespace remapping with capability dropping (see the Linux capabilities question in section 12) for defense in depth rather than relying on either alone.

**Q: What's the difference between cgroup v2's memory.max and memory.high, and when do you use each?**
**Short:** `memory.max` is a hard ceiling that OOM-kills on breach, while `memory.high` is a soft throttle applying reclaim pressure before any kill happens.
memory.max is a hard ceiling that triggers an OOM kill the instant it's breached, while memory.high is a soft throttle that applies reclaim pressure before any kill happens. Setting memory.high below memory.max gives a workload room to shed cache and slow down gracefully instead of being SIGKILLed the moment it spikes, which is valuable for bursty or GC-heavy workloads like the JVM. Kubernetes maps a container's memory limit to memory.max. Since 1.37 Memory QoS (Beta) is on by default, but the kubelet writes memory.high for Burstable and BestEffort containers only when the node's KubeletConfiguration sets `memoryThrottlingFactor` (for example 0.9; the default is null), and writes memory.min (Guaranteed) and memory.low (Burstable) only with `memoryReservationPolicy: TieredReservation` (default None). Both are node-wide settings: no Pod can opt in or out on its own. Use memory.max when you need a hard, predictable ceiling, and layer memory.high underneath it when you can tolerate throttling over killing.

**Q: In the JVM OOMKill case study, why must -XX:MaxRAMPercentage leave headroom below 100%?**
**Short:** Heap is only part of a JVM's footprint — metaspace, thread stacks, and native buffers consume memory outside it that MaxRAMPercentage must leave room for.
Heap is only part of a JVM container's memory footprint — metaspace, thread stacks, JIT-compiled code, and native/off-heap buffers all consume memory outside the heap that MaxRAMPercentage sizes. At 75% of a 1Gi limit the heap caps around 768Mi, leaving roughly 256Mi for those non-heap consumers so the container doesn't hit memory.max and get cgroup-OOM-killed even though the heap itself never overflows. Setting MaxRAMPercentage close to 100 reproduces the original bug in a different form, since enough headroom disappears that a modest rise in thread count or metaspace still triggers exit 137. Size MaxRAMPercentage with an explicit non-heap budget in mind — thread count x stack size, expected metaspace — not just as "leave some margin."

**Q: When would you choose gVisor or Kata Containers over standard namespace-based containers?**
**Short:** Choose gVisor or Kata for untrusted multi-tenant workloads needing stronger isolation than a shared kernel, at the cost of extra syscall or virtualization overhead.
Choose gVisor or Kata Containers when running untrusted, multi-tenant workloads that need stronger isolation than a shared kernel provides. gVisor interposes a user-space kernel that intercepts syscalls, and Kata runs each container in a lightweight VM with its own kernel, so a container escape no longer hands an attacker the host kernel directly, at the cost of added syscall-interception or virtualization overhead versus native namespaces/cgroups. This tradeoff matters for platforms like serverless multi-tenant sandboxes or CI runners executing arbitrary customer code, where the isolation strength justifies the performance hit. For trusted, single-tenant workloads such as your own microservices, standard namespace isolation is faster and sufficient.

**Q: A node still on cgroup v1 fails to join a freshly upgraded Kubernetes 1.35 cluster. Why, and what are the options?**
**Short:** Kubernetes 1.35 sets `failCgroupV1` to true by default, so the kubelet refuses to start on a cgroup v1 node unless that flag is explicitly overridden.
Kubernetes 1.35 flips the kubelet's `FailCgroupV1` setting from `false` to `true` by default, so a kubelet that detects cgroup v1 on startup exits instead of running in a degraded state — this is a hard failure, not a warning buried in the logs. The supported fix is migrating the node to a cgroup-v2 distro (RHEL 10 and Ubuntu 24.04+ ship it by default); the escape hatch is setting `failCgroupV1: false` in the kubelet config, which is explicitly a stopgap since the removal KEP commits to eventually deleting the cgroup v1 code path entirely, with no removal date set before 1.38. Treat the override as a migration deadline you're borrowing time against, not a setting to leave in place.

---

## 13. Best Practices

- **Run as non-root**, drop all capabilities, add back the minimum (`securityContext: runAsNonRoot: true`, `capabilities.drop: ["ALL"]`).
- **Use exec-form `CMD`/`ENTRYPOINT`** so the app is PID 1 and receives SIGTERM; add `tini` if its children can leave processes behind.
- **Always trap SIGTERM** in long-running services to drain connections within the grace period.
- **Set memory limits = requests** for predictable QoS (Guaranteed class); be cautious with CPU limits on latency-sensitive paths.
- **Raise `LimitNOFILE`** for connection-heavy services and alert on FD usage approaching the ceiling.
- **Read `/proc` and `/sys/fs/cgroup` first** during resource incidents — they are ground truth, not the application logs.
- **Alert on pressure, not only on utilization:** the rate of `container_pressure_memory_waiting_seconds_total` and `..._cpu_waiting_...` shows contention before OOM kills and throttling incidents.
- **Treat a sched_ext scheduler as a node-pool experiment:** run it on Linux 6.12+, watch `/sys/kernel/sched_ext/state`, and keep the fair scheduler as the fallback.
- **Leave the kubelet in `NoSwap` mode** for predictable OOM behavior; opt into `LimitedSwap` only deliberately, for workloads whose cold pages you genuinely want paged out.

---

## 14. Case Study

### Scenario: Java service randomly killed in Kubernetes; node has free RAM

A payments service running OpenJDK 11.0.15 on cgroup v2 nodes in Kubernetes is restarted every few hours with exit code 137 (128 + SIGKILL=9). The on-call engineer sees no application errors and `kubectl top node` shows 40% memory free.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    pod(["Pod: payments<br/>limits.memory: 1Gi"]) --> noxmx("JVM started<br/>no -Xmx flag")
    noxmx --> ergo("Ergonomics reads<br/>node memory: 32Gi")
    ergo --> heap("Max heap set<br/>~= 8Gi")
    heap --> grow{"Heap grows past<br/>memory.max (1Gi)"}
    grow --> oom(["cgroup OOM kill<br/>exit 137"])

    class pod io
    class noxmx,ergo,heap mathOp
    class grow,oom lossN
```

Five hops from a missing `-Xmx` flag to `exit 137` — none of them visible in the application's own logs, which is why the diagnosis path below starts at `dmesg`, not the app.

**Diagnosis path:**

```bash
kubectl describe pod payments | grep -A2 'Last State'
#  Last State: Terminated  Reason: OOMKilled  Exit Code: 137
kubectl exec payments -- cat /sys/fs/cgroup/memory.events
#  oom_kill 4
dmesg -T | grep -i 'cgroup out of memory'
#  Memory cgroup out of memory: Killed process ... (java)
```

```dockerfile
# BROKEN: JDK 11.0.15 cannot read cgroup v2 limits, so it sizes the heap from host RAM
# (a quarter of 32Gi).
CMD ["java", "-jar", "app.jar"]
```

```dockerfile
# FIX: a JDK that reads cgroup v2 (8u372+, 11.0.16+, 15+). Its default heap is a quarter of the
# limit (256Mi of 1Gi), so also set the fraction.
CMD ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
# Result: with memory.limit=1Gi, max heap ~= 768Mi, leaving headroom for
# metaspace/threads/native; no more OOMKills.
```

**Outcome metrics:** OOMKills dropped from ~6/day to 0; P99 latency stabilized (no restart-induced cold starts); the fix was a JDK update and one JVM flag once the cgroup mechanism was understood.

**Discussion questions:**
1. Why does `MaxRAMPercentage` need to leave 25% headroom — what else lives in the container's memory besides heap?
2. How would you alert on this *before* the first OOMKill? (Hint: `container_memory_working_set_bytes / container_spec_memory_limit_bytes`.)
3. If the app were Node.js or Python instead of Java, what is the equivalent "sees host memory" trap?

---

**Cross-references:** [containers_and_docker](../containers_and_docker/containers_and_docker.md) (how images become these processes), [kubernetes_scheduling_and_autoscaling](../kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) (requests/limits/QoS), [kubernetes_security](../kubernetes_security/kubernetes_security.md) (capabilities, non-root), [`../../backend/async_and_concurrency_patterns`](../../backend/async_and_concurrency_patterns/async_and_concurrency_patterns.md) (thread/connection sizing).

**From first principles:** [cs_fundamentals/virtualization_and_containers_from_first_principles](../../cs_fundamentals/virtualization_and_containers_from_first_principles/virtualization_and_containers_from_first_principles.md) (namespaces and cgroups as the isolation model, compared with hypervisors).
