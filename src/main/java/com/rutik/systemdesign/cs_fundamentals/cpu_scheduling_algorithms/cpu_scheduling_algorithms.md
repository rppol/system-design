# CPU Scheduling Algorithms

> The OS scheduler is a traffic controller deciding which process gets the runway next — optimising for throughput, fairness, and responsiveness simultaneously.

---

## 1. Concept Overview

The CPU scheduler (dispatcher) selects from the pool of ready threads and assigns one to a CPU core. With n cores and m > n ready threads, the scheduler must decide: which thread gets a core, for how long, and under what preemption conditions.

Scheduling affects four key metrics: **throughput** (tasks completed per second), **latency/response time** (time from submission to first response), **turnaround time** (submission to completion), and **fairness** (each thread gets a proportional share of CPU over time). These metrics are often in tension — prioritising low-latency interactive tasks can starve batch jobs.

This module covers the classical scheduling algorithms (FCFS, SJF, SRTF, Round-Robin, Priority, MLFQ) and the scheduler that actually runs every Linux server, Android device, and container workload: the `SCHED_NORMAL` class in `kernel/sched/fair.c`. That class was the Completely Fair Scheduler (CFS) from 2007 until Linux 6.5, and has been **EEVDF** (Earliest Eligible Virtual Deadline First) since. EEVDF keeps CFS's weights and virtual runtime and adds a per-task deadline, so nearly everything you know about vruntime and nice values still applies — but "Linux uses CFS" has been the wrong answer since 2023.

---

## 2. Intuition

> **One-line analogy**: Scheduling is a checkout queue at a supermarket — FCFS serves in arrival order (fair but slow for short tasks); SJF is express lanes for small baskets (fast but requires knowing basket size); Round-Robin is a time-share where everyone gets 1 minute then rejoins the back of the queue; MLFQ is the store manager who promotes frequent small shoppers to express lanes after observing their behaviour.

**Mental model**: Model each thread as a job with an arrival time, a burst time (CPU work remaining), and possibly a priority. The scheduler's job is to order these jobs on the CPU, minimising a weighted combination of latency and fairness.

**Why it matters**: Scheduling directly determines user-perceived latency. A web server's request thread at nice 0 and a data-crunching batch job one step away at nice +1 differ by a single priority level — a weight of 1024 against 820 — but if the scheduler does not preempt the batch job quickly enough, response times spike. Knowing the virtual-runtime mechanism explains exactly how much `nice -n 19 python crunch.py` really yields: weight 15 against 1024, so about 1.4% of the CPU when it competes with a nice-0 process, not "only when idle".

**Key insight**: All classical scheduling algorithms are approximations of the oracle algorithm **SRTN** (Shortest Remaining Time Next / SRTF). SRTN is optimal for minimising average waiting time but requires knowing future burst times — which is impossible in practice. Real schedulers approximate SRTN by using recent CPU usage as a proxy for future burst time.

---

## 3. Core Principles

**Preemptive vs non-preemptive**: A preemptive scheduler can forcibly remove a running thread from the CPU (on timer interrupt, or when a higher-priority thread becomes ready). A non-preemptive scheduler allows the thread to run until it voluntarily yields (blocks on I/O, calls sleep, or exits). Modern OS schedulers are preemptive.

**Time quantum (time slice)**: The maximum time a thread runs before the scheduler considers switching to another thread. Typical values: 4–100 ms. Short quanta improve interactive responsiveness but increase context-switch overhead. Long quanta improve throughput but increase latency for interactive tasks.

**Priority**: A numerical weight assigned to each thread. Higher-priority threads are scheduled before lower-priority ones. Linux nice values: -20 (highest priority) to +19 (lowest). Priority scheduling combined with preemption: a newly runnable high-priority thread immediately preempts the running thread.

**Starvation**: A low-priority thread that never gets CPU time because higher-priority threads are always ready. Prevention: aging (gradually increase priority of waiting threads), or proportional-share accounting, which starves nobody by construction — under EEVDF a thread that has been denied CPU accumulates positive *lag*, which is precisely what makes it eligible to run next.

**Multi-level feedback queue (MLFQ)**: Tracks a thread's recent behaviour. Threads that frequently use their full quantum are demoted (CPU-bound); threads that block early are promoted (I/O-bound/interactive). This approximates SRTN by observing actual behaviour rather than requiring future knowledge.

---

## 4. Types / Architectures / Strategies

### Classical Scheduling Algorithms

| Algorithm | Type | Optimal for | Problem |
|-----------|------|-------------|---------|
| FCFS | Non-preemptive | Simplicity | Convoy effect (short jobs stuck behind long ones) |
| SJF | Non-preemptive | Min avg waiting time | Requires knowing burst times; starvation of long jobs |
| SRTF | Preemptive SJF | Min avg waiting time (optimal) | Requires knowing remaining burst time |
| Round-Robin (RR) | Preemptive | Fairness, interactivity | Overhead for short quanta; poor for I/O-bound |
| Priority | Preemptive/Non-preemptive | Differentiated service | Starvation of low-priority threads |
| MLFQ | Preemptive | Approximates SRTN without knowledge | Complex; tunable parameters |
| CFS (Linux, 2007–6.5) | Preemptive | Weighted fairness | Complex; latency depends on how many threads are runnable |
| EEVDF (Linux `SCHED_NORMAL`, 6.6+) | Preemptive | Weighted fairness *plus* a latency guarantee per task | Complex; still not hard real-time |

### Linux `SCHED_NORMAL` — CFS, and EEVDF since kernel 6.6

Neither scheduler uses a fixed time quantum. Both give each runnable thread a **virtual runtime** (vruntime): CPU time received, divided by the thread's weight. Both keep runnable threads in a red-black tree. CFS sorted the tree by vruntime. EEVDF sorts it by virtual deadline and stores the smallest vruntime of each subtree in the node, so the pick can skip subtrees with no eligible thread.

**CFS (2007 – Linux 6.5)** simply ran the thread with the **smallest vruntime**: the one that had received the least proportional CPU. Its shape was set by two tunables:
- Target latency `sched_latency_ns` (6–24 ms) — every runnable thread should get CPU once per period.
- Minimum granularity `sched_min_granularity_ns` (0.75–4 ms) — the floor on a slice, which is what broke the target-latency promise once enough threads were runnable.

**EEVDF (Linux 6.6+)** — Earliest Eligible Virtual Deadline First — keeps the weights and vruntime and adds two ideas:
- **Lag**: how much CPU a thread is owed relative to its fair share. Positive lag = under-served. A thread is **eligible** only when its lag is ≥ 0, which can stop a thread that just ran from immediately running again.
- **Virtual deadline**: eligible-time plus the thread's *request* (its slice), scaled by weight. Among eligible threads, the one with the **earliest virtual deadline** runs. Since Linux 6.17 the pick runs again after the shortest slice in the queue, so a long request does not hold up a short one.

<!-- clip owed-time-first-then-nearest-deadline -->

The practical consequences:
- **Both tunables are gone.** `sched_latency_ns` and `sched_min_granularity_ns` no longer exist. What remains is a single base slice at `/sys/kernel/debug/sched/base_slice_ns`: 700 µs times `1 + log2(CPUs)`, with the CPU count capped at 8, so 2.8 ms on a machine with 8 or more CPUs. A thread's virtual deadline is its vruntime plus its slice divided by its weight.
- **Latency is now per-task and requestable.** A thread can ask for a shorter slice via `sched_setattr()`'s `sched_runtime`, buying an earlier deadline (better latency) at the cost of more preemptions — something CFS had no way to express.
- **Weights are unchanged.** nice → weight still comes from the same fixed `sched_prio_to_weight` table (nice 0 = 1024; each nice step is ~25%, i.e. a factor of 1.25). Everything in the vruntime arithmetic below still holds.
- **"CFS bandwidth control" keeps its name.** The cgroup quota mechanism (`cpu.max` on cgroup v2, `cpu.cfs_quota_us`/`cpu.cfs_period_us` on v1) is still called CFS bandwidth control in the kernel, and still works exactly as before. Do not "correct" that string to EEVDF.


### Multi-core: per-CPU runqueues and load balancing

Everything above describes one CPU. Linux does not share one global queue across cores: each CPU has its own runqueue (`struct rq`) with its own EEVDF tree and lock, so picking the next thread never contends with other cores. The cost is that the queues drift out of balance, and the kernel corrects that in three places:
- **Wakeup placement.** When a thread wakes, `select_task_rq_fair()` chooses its CPU, preferring an idle CPU that shares a last-level cache (LLC) with the CPU it last ran on or with the waker.
- **Idle balancing.** A CPU about to go idle first tries to pull a runnable thread from a busier CPU.
- **Periodic balancing.** From the scheduler tick, each CPU walks its scheduling domains and pulls threads when it carries less than its share of the load.

Scheduling domains mirror the hardware, bottom up: SMT siblings (shared L1/L2), cores sharing one LLC, then the package and NUMA node. Balancing runs often and cheaply at the bottom and rarely at the top, because a move across an LLC boundary leaves the thread's working set behind in the old L3, and a move across NUMA nodes also makes its memory remote. That matters on chips with several LLCs per socket: an AMD EPYC built from 8-core CCDs has one 32 MB L3 per CCD, so two threads that share data run faster on the same CCD even while cores on other CCDs sit idle. Linux 7.2 (August 2026) adds cache-aware scheduling for that case: it tracks which LLC a process's threads mostly run on and steers the process's threads toward that LLC at wakeup and during load balancing, instead of spreading them across LLCs by load alone.

### sched_ext: schedulers written in BPF (Linux 6.12+)

Linux 6.12 merged **sched_ext** (`CONFIG_SCHED_CLASS_EXT`), a scheduling class whose policy is a BPF
program loaded at runtime. Changing the scheduling algorithm no longer means patching and rebooting
the kernel: load a scheduler, and `SCHED_NORMAL`, `SCHED_BATCH`, `SCHED_IDLE` and `SCHED_EXT` tasks
move to it; unload it, and they return to EEVDF. With the `SCX_OPS_SWITCH_PARTIAL` flag, only
tasks that set the `SCHED_EXT` policy move.

The BPF program fills in callbacks of `struct sched_ext_ops` and places tasks on **dispatch queues
(DSQs)**:

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    wake(["Task wakes"]) --> sel(["ops.select_cpu<br/>CPU hint"])
    sel --> enq(["ops.enqueue<br/>pick a DSQ"])
    enq --> custom(["Custom DSQ<br/>scx_bpf_create_dsq"])
    enq --> glob(["SCX_DSQ_GLOBAL<br/>FIFO"])
    enq --> loc(["SCX_DSQ_LOCAL<br/>one per CPU"])
    custom -->|"ops.dispatch<br/>when local is empty"| loc
    glob --> loc
    loc --> cpu(["CPU runs the<br/>next local task"])
    err(["BPF error, stalled task,<br/>or SysRq-S"]) --> fair(["All tasks back<br/>on EEVDF"])
    class wake io
    class sel,enq mathOp
    class custom,glob,loc req
    class cpu train
    class err lossN
    class fair req
```

A CPU only ever runs tasks from its own local DSQ, so the BPF code decides *which* task reaches each
local queue and *when*. The safety net is what makes it deployable: the BPF verifier rejects unsafe
programs at load time, and the kernel unloads the scheduler and restores EEVDF when the program
reports an error, when a runnable task stalls past the watchdog timeout, or when an operator presses
SysRq-S. `/sys/kernel/sched_ext/state` shows whether a BPF scheduler is active.

Schedulers in the `sched-ext/scx` repository show the range of policies this enables: `scx_lavd`
(latency-criticality aware, written by Igalia for gaming on the Steam Deck), `scx_rusty` (a
load balancer with its policy in user space), and `scx_layered` (Meta, groups tasks into layers
with separate CPU and slice budgets). Use sched_ext when a workload has a pattern EEVDF cannot see,
such as a game's frame thread or a service's request threads; keep EEVDF as the default.

### Kernel preemption models

Preemption *inside the kernel* is a build or boot choice, separate from the scheduling policy.
It decides how long a task that is executing a system call can hold the CPU after a higher-priority
task becomes runnable.

| Model | When a task in kernel mode gives up the CPU | Typical use |
|-------|---------------------------------------------|-------------|
| `PREEMPT_NONE` | Only at return to user space or an explicit `schedule()` / `cond_resched()` | Throughput servers (limited to architectures with no preemption support since Linux 7.0) |
| `PREEMPT_VOLUNTARY` | Also at `might_sleep()` points scattered through the kernel | Desktops (limited to architectures without lazy preemption since Linux 7.0) |
| `PREEMPT` (full) | Anywhere outside spinlocks and `preempt_disable()` sections | Low-latency desktops and embedded |
| `PREEMPT_LAZY` (Linux 6.13+) | Fair-class wakeups set a *lazy* resched flag, honored at the next tick or return to user space; RT (FIFO, RR) and DEADLINE wakeups preempt immediately, as in full | Default on architectures that support it |
| `PREEMPT_RT` (mainline since Linux 6.12) | Nearly everywhere: spinlocks become sleeping locks, interrupt handlers run as threads | Hard real-time: audio, industrial control |

Lazy preemption exists to remove the trade-off between the first two rows and full preemption.
Full preemption interrupts a `SCHED_NORMAL` task holding a sleeping lock and makes every waiter on
that lock wait for the preempted holder; voluntary preemption avoids that by depending on hundreds of
hand-placed `cond_resched()` calls. Lazy keeps the full-preemption machinery but delays fair-class
preemption to the tick boundary. Since Linux 7.0, x86, arm64, powerpc, riscv, s390 and loongarch
offer only `PREEMPT` and `PREEMPT_LAZY`. With `CONFIG_PREEMPT_DYNAMIC`, the `preempt=` boot parameter
selects the model without a rebuild.

---

## 5. Architecture Diagrams

### FCFS — Convoy Effect

```
Arrival order: P1(burst=10), P2(burst=2), P3(burst=1)

Gantt chart:
  |----P1(10)----|-P2(2)-|-P3(1)-|
  0             10      12      13

Waiting times: P1=0, P2=10, P3=12
Average waiting time: (0+10+12)/3 = 7.33

Optimal (SJF): |P3(1)|-P2(2)-|----P1(10)----|
               0      1       3             13
Waiting times: P1=3, P2=1, P3=0
Average: (3+1+0)/3 = 1.33 -> much better
```

### Decoding the Averages — FCFS vs SJF vs Round-Robin on One Process Set

This is the calculation every OS course and half of all systems interviews ask you to perform. It is worth doing slowly and completely, once, on the process set already above.

**The idea behind it.** "The scheduler cannot change how much work there is — total CPU time is fixed at 13 ms no matter what. All it can change is *who waits while someone else runs*, and the average waiting time is the single number that scores that choice."

Every algorithm below finishes the same three jobs using the same 13 ms of CPU. The averages differ by more than 5x purely from ordering. That is the entire lesson of scheduling theory.

<!-- clip same-work-in-three-orders -->

| Symbol | What it actually is |
|--------|---------------------|
| arrival | When the process becomes runnable. All three arrive at t=0 here |
| burst | CPU time the process needs. P1=10, P2=2, P3=1 |
| completion | Clock reading when the process finishes for good |
| turnaround | `completion - arrival`. Total wall-clock time the process existed |
| waiting | `turnaround - burst`. Time sat in the ready queue doing nothing |
| response | `first_run - arrival`. Time until *first* CPU, not until finish |
| quantum | RR's time slice. 3 ms here |

The one identity that prevents most arithmetic errors:

```
  waiting = turnaround - burst
          = (completion - arrival) - burst

  Compute completion times off the Gantt chart, then everything else
  is subtraction. Never try to accumulate waiting time directly.
```

**Walk one example with real numbers.** Process set P1(burst 10), P2(burst 2), P3(burst 1), all arriving at t=0, queue order P1 then P2 then P3, RR quantum 3:

```
  ===== FCFS ===== run in arrival order: P1, P2, P3
  |------------P1(10)------------|--P2(2)--|-P3(1)-|
  0                             10        12      13

        completion    turnaround = comp - 0    waiting = ta - burst
  P1        10             10                    10 - 10 =  0
  P2        12             12                    12 -  2 = 10
  P3        13             13                    13 -  1 = 12
                     sum = 35                    sum     = 22
       avg turnaround = 35 / 3 = 11.67    avg waiting = 22 / 3 = 7.33

  ===== SJF ===== non-preemptive, shortest burst first: P3, P2, P1
  |P3(1)|--P2(2)--|------------P1(10)------------|
  0     1         3                             13

        completion    turnaround               waiting
  P3         1              1                    1 -  1 =  0
  P2         3              3                    3 -  2 =  1
  P1        13             13                   13 - 10 =  3
                     sum = 17                    sum     =  4
       avg turnaround = 17 / 3 =  5.67    avg waiting =  4 / 3 = 1.33

  ===== ROUND-ROBIN, quantum = 3 =====
  slice-by-slice trace (queue shown after each slice):

    t= 0- 3  P1 runs 3, remaining 7   queue: P2, P3, P1
    t= 3- 5  P2 runs 2, DONE at 5     queue: P3, P1        (needed < quantum)
    t= 5- 6  P3 runs 1, DONE at 6     queue: P1
    t= 6- 9  P1 runs 3, remaining 4   queue: P1
    t= 9-12  P1 runs 3, remaining 1   queue: P1
    t=12-13  P1 runs 1, DONE at 13    queue: empty

  |--P1--|-P2-|P3|--P1--|--P1--|P1|
  0      3    5  6      9     12  13

        completion    turnaround               waiting
  P1        13             13                   13 - 10 =  3
  P2         5              5                    5 -  2 =  3
  P3         6              6                    6 -  1 =  5
                     sum = 24                    sum     = 11
       avg turnaround = 24 / 3 =  8.00    avg waiting = 11 / 3 = 3.67

  ===== SCOREBOARD =====
  Algorithm  avg waiting   avg turnaround   P3 waits   dispatches
  ---------  -----------   --------------   --------   ----------
  FCFS          7.33           11.67          12          3
  SJF           1.33            5.67           0          3
  RR (q=3)      3.67            8.00           5          6

  Same 13 ms of work in every row. FCFS makes the 1 ms job wait 12 ms
  behind the 10 ms job -- the convoy effect, costing it 12x its own runtime.
```

**Why SJF wins the average and still loses in practice.** SJF is provably optimal for average waiting time, and the reason is visible in the arithmetic: putting a job of burst `b` first adds `b` to the wait of *every* job behind it, so the total waiting time is minimised by front-loading the smallest bursts. Running P1 first charges its 10 ms to two other processes (20 ms of induced waiting); running it last charges nobody. Yet SJF is unusable as a general-purpose scheduler for two reasons the table cannot show — it requires knowing burst times in advance, which no OS does, and a steady arrival of short jobs starves P1 forever. Round-Robin's 3.67 is the deliberate compromise: it gives up 2.34 ms of average waiting against SJF and pays 6 dispatches instead of 3, and buys back a bounded response time (no process waits more than one full queue cycle for *first* CPU) plus immunity to starvation. MLFQ, further down, is the attempt to get SJF's numbers without SJF's oracle — it *infers* short bursts by watching which processes yield before their quantum expires.

### Round-Robin (Quantum = 3)

```mermaid
sequenceDiagram
    participant S as "Scheduler"
    participant P1 as "P1 (burst 5)"
    participant P2 as "P2 (burst 3)"
    participant P3 as "P3 (burst 7)"

    Note over S,P3: initial queue order - P1, P2, P3
    S->>P1: run t=0-3
    P1-->>S: yield, remaining=2
    S->>P2: run t=3-6
    P2-->>S: done at t=6
    S->>P3: run t=6-9
    P3-->>S: yield, remaining=4
    S->>P1: run t=9-11
    P1-->>S: done at t=11
    S->>P3: run t=11-14
    P3-->>S: yield, remaining=1
    S->>P3: run t=14-15
    P3-->>S: done at t=15
```

Each process gets a 3 ms slice before rejoining the back of the queue. Turnaround: P1=11, P2=6, P3=15 (average 10.67); response time: P1=0, P2=3, P3=6 — every process is touched within one quantum cycle, which is why RR beats FCFS on interactivity.

### MLFQ — Queue Demotion

<!-- clip long-jobs-sink-down -->

```mermaid
stateDiagram-v2
    [*] --> Q0: new process
    Q0 --> Q0: blocks before quantum<br/>expires (I/O-bound)
    Q0 --> Q1: uses full 8ms quantum
    Q1 --> Q1: blocks before quantum<br/>expires
    Q1 --> Q2: uses full 16ms quantum
    Q2 --> Q2: FCFS, no time limit
    Q2 --> Q0: waited over T (aging boost)
```

Q0 is the high-priority queue (8ms quantum), Q1 is mid (16ms), Q2 is low (plain FCFS). An interactive web request that blocks after ~3ms of CPU stays in Q0 for low latency; a CPU-bound batch job burns through its full quantum at each level and sinks to Q2, returning to Q0 only via aging.

### Virtual Runtime — CFS's Pick, and What EEVDF Adds

```mermaid
sequenceDiagram
    participant S as "Fair-class scheduler"
    participant A as "A (vruntime)"
    participant B as "B (vruntime)"
    participant C as "C (vruntime)"

    Note over S,C: t=0 - A=0, B=0, C=0 (tie, pick A)
    S->>A: run 4ms
    A-->>S: vruntime=4
    Note over S,C: A=4, B=0, C=0 (pick B)
    S->>B: run 4ms
    B-->>S: vruntime=4
    Note over S,C: A=4, B=4, C=0 (pick C)
    S->>C: run 4ms
    C-->>S: vruntime=4
    Note over S,C: A=4, B=4, C=4 (tie, pick A)
    S->>A: run 4ms
    A-->>S: vruntime=8
    Note over S,C: A=8, B=4, C=4 - smallest is B, runs next
```

CFS always dispatched the runnable thread with the smallest vruntime (kept in a red-black tree), so three equal-weight (nice 0) threads converge on exactly 33% of CPU each. A thread at nice=-5 has 3x the weight of nice=0, so its vruntime advances only 1/3 as fast and it earns 3x more CPU time. EEVDF changes only the *pick*, not the billing: it first filters to threads whose lag is ≥ 0 (those owed CPU) and then takes the earliest virtual deadline among them. On this trace — three identical threads, all eligible, all with the same slice — EEVDF selects exactly the same order, which is why the vruntime arithmetic below is still the right mental model.

**Stated plainly.** "Charge every thread a bill for the CPU time it uses, but let high-priority threads pay a discounted rate — then always run whoever owes the least."

<!-- clip smallest-bill-runs-next -->

Priority here is not a queue position. It is a *billing rate*. That single reframing is what makes nice values predictable instead of folklore: a nice value maps to a weight, and CPU share is just that weight over the sum of all weights.

| Symbol | What it actually is |
|--------|---------------------|
| vruntime | Accumulated *billed* CPU time in nanoseconds. CFS's tree was sorted by it |
| weight | The thread's priority as a number. nice 0 = 1024, by definition |
| `1024 / weight` | Multiplier applied to real runtime before adding it to vruntime |
| nice | The user-facing knob, -20 to +19. *Higher* nice = nicer to others = less CPU |
| `w_i / sum(w)` | The steady-state fraction of CPU this thread receives |

**Walk one example with real numbers.** Three runnable threads, each given a 4 ms slice; A and B at nice 0, C at nice -5 (Linux weight table value 3121):

```
  weight comes from nice via a fixed table, ~25% per step: 1024 x 1.25^(-nice)
    nice  0 -> 1024                          (the definition)
    nice -5 -> 1024 x 1.25^5 = 3125 approx   (real kernel table says 3121)
    ratio 3121 / 1024 = 3.05  -> "nice -5 is about 3x the weight"

  vruntime charged for 4 ms of REAL CPU:
    A (w=1024):  4 ms x 1024/1024 = 4.00 ms billed   <- pays full price
    B (w=1024):  4 ms x 1024/1024 = 4.00 ms billed
    C (w=3121):  4 ms x 1024/3121 = 1.31 ms billed   <- pays 1/3 price

  With equal 4 ms turns and CFS's rule (SMALLEST vruntime first), C's slow-growing
  bill means C is picked back up roughly 3x as often:

    total weight = 1024 + 1024 + 3121 = 5169
    A share = 1024 / 5169 = 19.8%
    B share = 1024 / 5169 = 19.8%
    C share = 3121 / 5169 = 60.4%
              (19.8 + 19.8 + 60.4 = 100%)

  Sanity check with three equal nice-0 threads:
    1024 / (1024 x 3) = 33.3% each, exactly as the trace above shows.
```

**Why this beats fixed priorities and fixed quanta.** A strict priority scheduler answers "who runs next" and nothing else, which is why it starves low-priority threads — there is no accounting that ever lets them catch up. Here the bill always grows for whoever is running, so *every* runnable thread eventually holds the minimum vruntime (equivalently, accumulates positive lag under EEVDF) and gets the CPU; nice -5 makes C's turn come around three times as often, but it never stops A's turn from arriving. The knob is also composable: this is exactly the mechanism behind cgroup CPU weights (`cpu.weight` on cgroup v2, `cpu.shares` on v1), where a container's share is its weight over the sum of sibling weights, computed with the identical `w_i / sum(w)` arithmetic one level up the hierarchy.

---

## 6. How It Works — Detailed Mechanics

### Simulating Scheduling Algorithms

```python
from __future__ import annotations
from dataclasses import dataclass, field
from typing import List, Optional
from collections import deque
import heapq


@dataclass
class Process:
    pid: int
    arrival: int
    burst: int
    priority: int = 0      # lower = higher priority
    remaining: int = field(init=False)

    def __post_init__(self) -> None:
        self.remaining = self.burst


@dataclass
class Result:
    pid: int
    arrival: int
    finish: int

    @property
    def turnaround(self) -> int:
        return self.finish - self.arrival

    def waiting(self, burst: int) -> int:
        return self.turnaround - burst


def fcfs(processes: List[Process]) -> List[Result]:
    """First Come First Served. O(n log n) for sort."""
    sorted_p = sorted(processes, key=lambda p: p.arrival)
    results = []
    time = 0
    for p in sorted_p:
        time = max(time, p.arrival) + p.burst
        results.append(Result(p.pid, p.arrival, time))
    return results


def sjf_preemptive(processes: List[Process]) -> List[Result]:
    """
    Shortest Remaining Time First (SRTF). Preemptive.
    Uses min-heap on (remaining_burst, arrival_time, pid).
    O(n log n).
    """
    events = sorted(processes, key=lambda p: p.arrival)
    heap: list[tuple[int, int, int, Process]] = []   # (remaining, arrival, pid, process)
    results: dict[int, tuple[int, int]] = {}          # pid -> (arrival, finish)
    time = 0
    idx = 0
    n = len(processes)
    completed = 0

    while completed < n:
        # Enqueue all processes that have arrived by time
        while idx < n and events[idx].arrival <= time:
            p = events[idx]
            heapq.heappush(heap, (p.remaining, p.arrival, p.pid, p))
            idx += 1

        if not heap:
            time = events[idx].arrival
            continue

        remaining, arrival, pid, p = heapq.heappop(heap)
        # Run until next arrival or completion
        next_arrival = events[idx].arrival if idx < n else float("inf")
        run_for = min(remaining, next_arrival - time)
        time += run_for
        p.remaining -= run_for

        if p.remaining == 0:
            results[pid] = (arrival, time)
            completed += 1
        else:
            heapq.heappush(heap, (p.remaining, arrival, pid, p))

    return [Result(pid, arr, fin) for pid, (arr, fin) in results.items()]


def round_robin(processes: List[Process], quantum: int) -> List[Result]:
    """Round-Robin scheduling. O(n * burst / quantum)."""
    sorted_p = sorted(processes, key=lambda p: p.arrival)
    queue: deque[Process] = deque()
    results: list[Result] = []
    time = 0
    idx = 0
    n = len(processes)

    while idx < n or queue:
        if not queue:
            time = sorted_p[idx].arrival
        # Enqueue arrivals
        while idx < n and sorted_p[idx].arrival <= time:
            queue.append(sorted_p[idx])
            idx += 1

        p = queue.popleft()
        run = min(p.remaining, quantum)
        time += run
        p.remaining -= run

        # Enqueue new arrivals while running
        while idx < n and sorted_p[idx].arrival <= time:
            queue.append(sorted_p[idx])
            idx += 1

        if p.remaining > 0:
            queue.append(p)
        else:
            results.append(Result(p.pid, p.arrival, time))

    return results
```

### CFS Virtual Runtime Simulation

```python
import heapq
from dataclasses import dataclass, field


@dataclass(order=True)
class CFSTask:
    vruntime: float             # sort key
    weight: int = field(compare=False, default=1024)   # nice 0
    name: str = field(compare=False, default="")
    remaining_us: int = field(compare=False, default=0)


def cfs_simulate(tasks: list[CFSTask], total_time_us: int) -> None:
    """
    Simplified CFS simulation.
    Each tick: run the task with minimum vruntime for min_granularity.
    """
    min_granularity_us = 750    # 0.75 ms
    heap = list(tasks)
    heapq.heapify(heap)
    time = 0

    while time < total_time_us and heap:
        task = heapq.heappop(heap)
        run_us = min(min_granularity_us, task.remaining_us)
        task.remaining_us -= run_us
        # vruntime advances inversely proportional to weight
        task.vruntime += run_us * (1024 / task.weight)
        time += run_us
        if task.remaining_us > 0:
            heapq.heappush(heap, task)
        print(f"  t={time:6d}µs: ran {task.name} for {run_us}µs, vruntime={task.vruntime:.1f}")
```

---

## 7. Real-World Examples

**Linux scheduling in containers**: Docker and Kubernetes use Linux cgroups to limit CPU. On cgroup v2 — the unified default on all current distros — `cpu.weight` (1–10000, default 100) is the proportional share and `cpu.max` (`"<quota> <period>"`, e.g. `50000 100000`) is the hard limit; on legacy cgroup v1 those are `cpu.shares` and `cpu.cfs_quota_us`/`cpu.cfs_period_us`. A container with `--cpus=0.5` gets at most 50% of one CPU, enforced by **CFS bandwidth control** — which kept that name after the EEVDF switch, because throttling was never part of the pick algorithm. See [`devops/linux_and_os_fundamentals`](../../devops/linux_and_os_fundamentals/linux_and_os_fundamentals.md).

**Android UI responsiveness**: Android runs the same fair scheduling class as mainline (CFS on older kernels, EEVDF on 6.6+) and boosts the UI thread on top of it. When the user touches the screen, the UI thread is boosted to a high priority for ~100 ms to ensure sub-16 ms frame rendering (60 FPS = 16.67 ms per frame). After 100 ms of inactivity, it returns to normal priority.

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> Boosted: user touches screen
    Boosted --> Boosted: input within 100ms
    Boosted --> Normal: 100ms of inactivity
```

The UI thread's priority is a two-state lifecycle keyed on touch activity: boosted for about 100 ms after each touch to hit the 16.67 ms (60 FPS) frame budget, then dropped back to normal fair-class priority once input goes quiet.

**Database background work**: PostgreSQL sets no nice value for autovacuum. It throttles the worker itself: each page adds to a cost counter, and at `vacuum_cost_limit` the worker sleeps for `autovacuum_vacuum_cost_delay` (2 ms by default). This keeps maintenance from starving user queries, at the cost of autovacuum potentially falling behind during high-load periods.

**Cache-aware scheduling on multi-LLC servers**: Linux 7.2 (released 2026-08-16) ships cache-aware scheduling for CPUs with several last-level-cache domains, such as AMD EPYC parts built from 8-core CCDs that each own an L3. A multi-threaded service whose threads share hot data (a database buffer pool, an in-process cache) used to be spread across CCDs by the load balancer, paying cross-CCD cache misses on every shared line; the scheduler now keeps a process's threads on its preferred LLC while that LLC is not overloaded. Before 7.2 the usual workaround was manual: `taskset` or a cpuset per CCD.

**Real-time scheduling in Linux**: `SCHED_FIFO` and `SCHED_RR` are real-time policies that preempt every `SCHED_NORMAL` thread. Used for latency-sensitive tasks (audio processing, industrial control). `SCHED_DEADLINE` (EDF — Earliest Deadline First) is the theoretical-optimal real-time scheduler, available since Linux 3.14.

---

## 8. Tradeoffs

### Algorithm Comparison

| Algorithm | Avg Wait | Throughput | Fairness | Starvation | Response time |
|-----------|----------|------------|----------|------------|---------------|
| FCFS | High (convoy) | Moderate | Weak | None | High for short jobs |
| SJF | Optimal | High | Weak | Long jobs | Low for short jobs |
| SRTF | Optimal (preemptive) | Highest | Weak | Long jobs | Optimal |
| Round-Robin | Moderate | Lower (more switches) | High | None | Good |
| Priority | Variable | Variable | Weak | Low priority | Good for high prio |
| MLFQ | Approximates SRTF | High | Good | With aging | Good |
| CFS / EEVDF | Fair weighted | High | Excellent | None (proportional-share accounting) | Good; EEVDF adds a per-task requestable slice |

### Time Quantum Tradeoff

| Quantum | Response time | Throughput | Context switches |
|---------|--------------|------------|-----------------|
| Very short (1 ms) | Excellent | Poor (overhead) | Very high |
| Short (4–10 ms) | Good | Good | High |
| Medium (50–100 ms) | Moderate | Good | Moderate |
| Very long (infinite) | Poor (= FCFS) | Good | Minimal |

**Rule of thumb**: Quantum should be much larger than context-switch cost (~1 µs) but small enough to provide good response time. Linux's equivalent knob today is EEVDF's base slice, `/sys/kernel/debug/sched/base_slice_ns`: 700 µs on one CPU, 2.8 ms from 8 CPUs on.

```
overhead = c / (q + c)
```

**What the formula is telling you.** "Every time slice ends you burn a fixed setup cost, so the fraction of the CPU you lose to overhead is just that cost divided by the slice length — shrink the slice and the tax rate climbs."

The table's "Poor (overhead)" verdict on a 1 ms quantum only makes sense once you separate the two costs a switch carries: the *direct* register-save-and-restore, and the *indirect* cache and TLB refill that follows.

| Symbol | What it actually is |
|--------|---------------------|
| quantum `q` | Length of one time slice before preemption |
| `c` | Direct context-switch time — save/restore registers, swap page tables. ~1 µs |
| `c / (q + c)` | Share of wall-clock time spent switching rather than computing |
| indirect cost | Cold L1/L2/TLB after the switch. Not in `c`, often several times larger |

**Walk one example with real numbers.** Direct switch cost 1 µs = 0.001 ms, across the quanta in the table above:

```
  overhead = c / (q + c)

  quantum q      c / (q + c)              overhead     table verdict
  -------------  -----------------------  -----------  ----------------------
  0.1 ms         0.001 / 0.101            0.9901%      (below the table)
  1   ms         0.001 / 1.001            0.0999%      "Poor (overhead)"
  4   ms         0.001 / 4.001            0.0250%      old CFS min granularity
  10  ms         0.001 / 10.001           0.0100%      "Good"
  100 ms         0.001 / 100.001          0.0010%      "Moderate response time"

  Direct cost alone does NOT justify calling 1 ms "poor" -- 0.1% is nothing.
  The real bill is indirect: after each switch the new thread runs with a cold
  L1 and a flushed TLB, and refilling those costs several microseconds of
  degraded execution that never appears in the 1 us figure.
```

**Why the quantum is chosen from the response-time side instead.** Since direct overhead is negligible above ~1 ms, the binding constraint is the other end: with `n` runnable threads, the worst-case wait for first CPU is `(n - 1) x q`. At `q = 100 ms` and 10 runnable threads that is 900 ms — visibly unresponsive — while at `q = 4 ms` it is 36 ms, under a typical interaction budget. This is why CFS derived a slice from a *target latency* (`sched_latency_ns`) divided among runnable threads by weight rather than fixing a quantum, and clamped it at `sched_min_granularity_ns` to stop a large `n` from driving slices into the region where cache-refill overhead dominates. EEVDF inverts that: it starts from a fixed base slice (`base_slice_ns`, 2.8 ms from 8 CPUs on), and gets its latency guarantee from the virtual *deadline* instead — a thread that wants better latency asks for a **smaller** slice via `sched_setattr()`, which earns it an earlier deadline. Equal threads with equal slices still wait up to `(n - 1) x q`; a thread that asks for a shorter slice gets its turn sooner.

---

## 9. When to Use / When NOT to Use

**FCFS**: Use only for batch systems where all tasks are equal priority and arrival order matters. Never use for interactive systems — one long-running task blocks all others (convoy effect).

**Round-Robin**: Good for time-sharing systems with many short interactive tasks. Poor for mixed CPU-bound + I/O-bound workloads (I/O-bound tasks are penalised for not using their full quantum).

**Priority scheduling**: Use when tasks have different service-level requirements (OS threads vs user threads, real-time vs batch). Must pair with aging to prevent starvation.

**MLFQ**: Best approximation of SRTF without prior knowledge. Used in general-purpose OS schedulers (Windows MLFQ, earlier Linux). Requires careful tuning of queue levels and quantum sizes.

**CFS / EEVDF (`SCHED_NORMAL`)**: Default for Linux (and thus most of the world's servers) — CFS through 6.5, EEVDF from 6.6. Ideal when you want fair CPU allocation with optional weighting (nice values), and, under EEVDF, a per-task latency request. Not suitable for hard real-time tasks (use SCHED_DEADLINE or SCHED_FIFO instead).

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start{What does<br/>the workload need?}
    start -->|"batch jobs,<br/>order matters"| fcfs([FCFS])
    start -->|"many short<br/>interactive tasks"| rr([Round-Robin])
    start -->|"differentiated<br/>SLA tiers"| prio([Priority + Aging])
    start -->|"general purpose,<br/>no burst-time knowledge"| mlfq([MLFQ])
    start -->|"Linux server,<br/>weighted fairness"| cfs([EEVDF / CFS<br/>Linux SCHED_NORMAL])
    start -->|"hard real-time<br/>deadline"| rt([SCHED_DEADLINE /<br/>SCHED_FIFO])

    class start mathOp
    class fcfs frozen
    class rr train
    class prio req
    class mlfq base
    class cfs base
    class rt base
```

A quick decision guide distilling the five profiles above: match the workload's knowledge, latency, and fairness needs to the scheduler that targets them, falling back to a dedicated real-time policy when the fair class's guarantees are not tight enough.

---

## 10. Common Pitfalls

### Pitfall 1 — Priority inversion (high-priority thread blocked by low-priority thread)

<!-- clip middle-one-holds-up-the-top-one -->

```mermaid
sequenceDiagram
    participant H as "P_high (prio 1)"
    participant M as "P_medium (prio 5)"
    participant L as "P_low (prio 10)"

    L->>L: acquires mutex
    H->>L: request mutex
    Note over H: blocked - waiting on L
    M->>M: becomes ready, preempts L
    Note over L: never scheduled - M keeps running
    Note over H: waits forever - priority inversion
```

Real incident: Mars Pathfinder (1997) — priority inversion caused repeated system resets until VxWorks priority inheritance, which had been disabled, was turned back on.

```mermaid
sequenceDiagram
    participant H as "P_high (prio 1)"
    participant M as "P_medium (prio 5)"
    participant L as "P_low (prio 10 to 1)"

    L->>L: acquires mutex
    H->>L: request mutex
    Note over L: priority inheritance -<br/>boosted from 10 to 1
    Note over M: L now outranks M,<br/>M cannot preempt
    L->>L: finishes critical section
    L-->>H: releases mutex
    Note over L: priority restored to 10
    H->>H: runs at real priority
```

FIX — Priority Inheritance Protocol (PIP): while P_low holds a mutex that P_high is waiting for, the OS temporarily boosts P_low's priority to P_high's level so it finishes and releases the mutex quickly; P_low's priority is then restored. In Java, `ReentrantLock` priority inheritance is OS-dependent; in POSIX, use `pthread_mutexattr_setprotocol(PTHREAD_PRIO_INHERIT)`.

### Pitfall 2 — Starvation from pure priority scheduling

```python
# BROKEN: low-priority thread never runs if high-priority threads are always ready
import threading, time

results = []

def low_priority_work():
    time.sleep(0.001)   # simulate computation
    results.append("low")

def high_priority_work():
    while True:   # continuous high-priority work
        pass      # keeps CPU busy -> low-priority thread starves
```

```python
# FIX option 1: Use nice values to give low-priority thread some CPU but less
# FIX option 2: MLFQ (demote high-priority CPU-bound thread over time)
# FIX option 3: Aging — increase priority of waiting threads periodically
# FIX option 4: Reserve CPU weight for low-priority tasks (cgroup v2 cpu.weight)
```

### Pitfall 3 — Thrashing due to too many runnable threads

```
Problem: 10,000 runnable OS threads on an 8-core machine.
  Round-Robin quantum = 10ms.
  Time to cycle through all threads = 10,000 * 10ms / 8 cores = 12.5 seconds!
  Effective scheduling latency per thread = 12.5 seconds.
  Direct switch cost: 100 switches/second per core * 5µs = 0.05% CPU.
  The damage is the waiting and the cold caches, not the switch itself.
```

```
FIX: Reduce the number of OS threads.
  Use a thread pool with max_workers = 2-4 * CPU_count for CPU-bound.
  Use async I/O (asyncio, epoll) for I/O-bound work.
  Use M:N threading (goroutines, virtual threads) for high-concurrency I/O.
```

### Pitfall 4 — Ignoring the convoy effect in FCFS

```
BROKEN: Using FCFS for a web server request queue.
  A 50ms HTML generation task arrives just before 1000 health-check
  requests of 0.1ms each.
  Result: they wait 50ms for the task and then for each other. The last
  one is done after 50 + 1000 * 0.1 = 150ms -> p99 latency = 149ms.

FIX: Use priority queue (health checks get higher priority) or
     Round-Robin with short quanta to interleave requests.
```

### Pitfall 5 — Misunderstanding Linux nice values

```bash
# BROKEN assumption 1: nice -n 19 makes a process run "only when idle"
# BROKEN assumption 2: each nice step is a big jump, so nice 19 is "about a quarter"
#
# Reality: nice maps to a weight from the kernel's sched_prio_to_weight table.
#   nice   0 -> 1024      nice +1 -> 820     (each step is a factor of ~1.25)
#   nice +19 ->   15      nice -20 -> 88761
# Against a single nice=0 competitor a nice=19 task gets 15/(15+1024) = ~1.4%
# of the CPU -- not 25% -- but it is still >0, so it WILL consume CPU, and it
# takes 100% of the CPU when nothing else is runnable.

# FIX: if you want background execution, use:
#   cgroup v2 cpu.max (v1: cpu.cfs_quota_us) to hard-limit CPU time, OR
#   chrt --idle --pid 0 <pid> / schedtool -D <pid> for SCHED_IDLE, the lowest
#     weight of the fair class (3, so ~0.3% beside one nice=0 task), OR
#   SCHED_BATCH (chrt --batch) if you only want to suppress wakeup preemption
```

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `nice` / `renice` | Set/change process priority (nice value -20 to +19) | User can only increase nice (reduce priority) without root |
| `chrt` | Set real-time scheduling policy (SCHED_FIFO, SCHED_RR, SCHED_DEADLINE) | Requires root; use with care |
| `taskset` | Pin process/thread to specific CPU cores | Reduces cache misses; used in latency-sensitive services |
| `perf sched` | Profile scheduler behaviour (latency, wakeups) | `perf sched latency` shows scheduling delays |
| `/proc/<pid>/sched` | Per-process scheduler stats (vruntime, nr_switches; `se.slice` and lag fields under EEVDF) | Read-only; live data |
| EEVDF `base_slice_ns` | EEVDF's base time slice (700 µs on one CPU, 2.8 ms from 8 CPUs on), exposed at `/sys/kernel/debug/sched/base_slice_ns` | Replaced `sched_latency_ns` / `sched_min_granularity_ns`, both removed in 6.6 |
| cgroup v2 `cpu.weight` | Weighted CPU allocation between cgroups (1–10000, default 100) | v1 name is `cpu.shares`; Docker `--cpu-shares` |
| cgroup v2 `cpu.max` | Hard CPU limit — `"<quota_us> <period_us>"` | v1 names are `cpu.cfs_quota_us`/`cpu.cfs_period_us`; Docker `--cpus=0.5`. Still called CFS bandwidth control |
| `schedtool` | Inspect/set scheduling policy per thread | Linux; `schedtool -D <pid>` for idle scheduling |
| sched_ext (`CONFIG_SCHED_CLASS_EXT`) | Load a BPF scheduling policy at runtime (Linux 6.12+) | Schedulers in `sched-ext/scx` (`scx_lavd`, `scx_rusty`, `scx_layered`); `/sys/kernel/sched_ext/state` shows status; SysRq-S reverts to EEVDF |
| `preempt` | Pick the kernel preemption model (`full`, `lazy`, and on older architectures `none`/`voluntary`) | Needs `CONFIG_PREEMPT_DYNAMIC` |

---

## 12. Interview Questions with Answers

**Q1: What is the convoy effect in FCFS and why is it a problem?**
**Short:** In FCFS, one long CPU-bound process at the head of the queue blocks every process behind it, so average waiting time can grow to O(longest_burst).
In FCFS, a long CPU-bound process at the head of the queue blocks all subsequent processes until it completes. If a 30-second job arrives just before 100 one-second jobs, each of the 100 jobs waits at least 30 seconds before it gets any CPU, and the last one waits 129. Average waiting time becomes O(longest_burst). Interactive systems are severely affected because even tiny requests (mouse events, key presses) queue behind long batch jobs. Solution: preemptive scheduling with prioritisation for short tasks.

**Q2: Why is SJF optimal for minimising average waiting time, and what makes it impractical?**
**Short:** An exchange argument proves SJF optimal, since swapping any out-of-order adjacent pair reduces average wait, but it is impractical because burst times aren't known in advance.
SJF is optimal because it can be proved by exchange argument: if any two adjacent jobs are out of SJF order, swapping them reduces average waiting time (a shorter job waiting for a longer one increases the short job's wait by the longer job's burst; swapping eliminates this). SJF is impractical because burst times are not known in advance. Approximation: predict next burst as exponential moving average of past bursts: τ_{n+1} = α × t_n + (1-α) × τ_n (α typically 0.5).

**Q3: How does Round-Robin differ from FCFS in terms of response time and throughput?**
**Short:** RR gives every process CPU within one quantum for much better response time, but slightly lower throughput than FCFS due to frequent context-switch overhead.
Response time: RR is much better — every process gets CPU within one quantum period (10–50 ms is typical). A new process waits at most (n-1) × quantum if there are n runnable processes. Throughput: RR is slightly lower than FCFS because context-switch overhead is paid frequently. For purely CPU-bound tasks with equal bursts, RR's turnaround time is actually worse than FCFS (each task completes later because it interleaves). RR excels for interactive workloads where response time matters more than turnaround time.

**Q4: What is Multi-Level Feedback Queue (MLFQ) and how does it approximate SRTF?**
**Short:** MLFQ demotes processes that use their full quantum (assumed CPU-bound) and keeps processes that block early at high priority, approximating shortest-job-first without knowing burst times.
MLFQ maintains multiple queues with decreasing priority and increasing quantum. New processes start in the highest-priority queue (short quantum). If a process uses its full quantum, it is demoted to a lower queue (assumed to be CPU-bound, given longer quantum). If it blocks before its quantum expires, it stays in the same or higher queue (assumed to be interactive/I/O-bound, needs low latency). CPU-bound processes are demoted over time; I/O-bound processes stay at high priority — approximating "give short jobs priority" without knowing burst times. Aging prevents starvation.

**Q5: What scheduler does Linux use for normal threads, and how is it different from Round-Robin?**
**Short:** `SCHED_NORMAL` has used EEVDF since Linux 6.6 (CFS before that), tracking virtual runtime and deadlines rather than the fixed quantum Round-Robin uses.
`SCHED_NORMAL` was the Completely Fair Scheduler from 2007 until Linux 6.5, and has been **EEVDF** (Earliest Eligible Virtual Deadline First) since 6.6 — answering "CFS" is the most common way to date yourself in this question. Both track each runnable thread's virtual runtime: CPU time received, divided by a weight derived from its nice value. CFS simply ran the smallest vruntime (leftmost in a red-black tree) with a dynamic slice = target latency x the thread's share of the total weight. EEVDF keeps the weights and vruntime but adds *lag* (how much CPU a thread is owed) and a *virtual deadline*: only threads with lag ≥ 0 are eligible, and among those the earliest deadline runs. That makes latency a per-task property a thread can request via `sched_setattr()`: a shorter slice gives an earlier deadline. Unlike RR, neither uses a fixed quantum. Weights are exponential in nice level — each step is a factor of ~1.25 — and that table is unchanged across the switch.

**Q6: What is priority inversion and how does priority inheritance solve it?**
**Short:** Priority inversion lets a medium-priority thread indirectly block a high-priority one via a mutex held by a low-priority thread; priority inheritance temporarily boosts the lock holder to fix it.
Priority inversion: a high-priority thread H waits for a mutex held by low-priority thread L; a medium-priority thread M preempts L and runs indefinitely; H is blocked because M prevents L from releasing the mutex. Priority inheritance: when L holds a mutex that H is waiting for, the OS temporarily boosts L's priority to H's level. L finishes quickly, releases the mutex, H unblocks. L's priority returns to its normal level. Example: Mars Pathfinder (1997) — a VxWorks real-time system reset repeatedly due to priority inversion until priority inheritance was re-enabled.

**Q7: What is the time quantum selection tradeoff in Round-Robin?**
**Short:** A short quantum gives great response time but pays hidden costs from cold caches and flushed TLBs on every switch, while a long quantum trades response time for throughput.
Short quantum (1 ms): excellent response time (every process gets CPU within n ms), at a *direct* switch cost of only ~0.1–0.5% — the real bill is indirect, because each switch leaves the incoming thread with a cold L1 and a flushed TLB, which costs several microseconds of degraded execution that never shows up in the switch time itself. Long quantum (100 ms): good throughput; poor response time for n > 10 processes (wait up to 1 second). Sweet spot: quantum >> context-switch time, but small enough for interactive responsiveness. Linux no longer exposes a quantum at all: EEVDF (6.6+) starts from a base slice (`/sys/kernel/debug/sched/base_slice_ns`, 2.8 ms from 8 CPUs on) and lets a latency-sensitive thread request a shorter one via `sched_setattr()`. The old CFS knobs `sched_min_granularity_ns` and `sched_latency_ns` were removed with the switch.

**Q8: How does SCHED_DEADLINE work in Linux and when should you use it?**
**Short:** SCHED_DEADLINE implements Earliest Deadline First, guaranteeing a task's declared runtime within its period, and suits hard real-time work like audio processing, not general scheduling.
SCHED_DEADLINE implements Earliest Deadline First (EDF) — the theoretically optimal real-time scheduling algorithm. Each task specifies runtime (max CPU time per period), deadline (must finish within deadline of activation), and period. Linux guarantees that the task runs for `runtime` within every `period`, preempting other tasks if necessary. Use for hard real-time tasks. Audio is one: at 48 kHz a block of 64 samples lasts 1.33 ms, so the task declares a period of 1.33 ms and, for example, a runtime of 0.3 ms. Not suitable for general-purpose scheduling — requires careful capacity planning (sum of runtime/period over all SCHED_DEADLINE tasks must be ≤ 1 per CPU).

**Q9: What is the difference between CPU burst and I/O burst, and how do they affect scheduling?**
**Short:** A CPU burst is pure computation and an I/O burst is time blocked on disk/network; schedulers infer interactive vs. CPU-bound processes from observed burst patterns, not declarations.
A CPU burst is a period of pure computation without I/O. An I/O burst is a period blocked waiting for disk/network. Most interactive processes alternate short CPU bursts with I/O bursts. Most batch/compute processes have long CPU bursts and rare I/O. Schedulers (MLFQ, and Linux's fair class) try to detect burst patterns: frequent short CPU bursts → high priority (interactive, I/O-bound); infrequent long CPU bursts → lower priority (CPU-bound). The scheduler classifies processes by observed behaviour, not by declaration.

**Q10: How does the Linux `nice` value map to scheduling priority?**
**Short:** Nice values -20 to +19 map to weights via a fixed table where each step differs by ~25%, so a nice-19 thread gets only about 1.4% of a nice-0 competitor's CPU share.
Nice values: -20 (highest priority) to +19 (lowest). The kernel maps each nice value to a weight using the fixed `sched_prio_to_weight` table, where adjacent levels differ by ~25% (factor 1.25) — the same table under CFS and EEVDF. Nice 0 → weight 1024. Nice -1 → 1277 (1024 × 1.25). Nice +1 → 820 (1024 / 1.25). The two ends of the table are nice -20 → **88761** and nice +19 → **15**. Get the ratios right: a nice-0 process gets 1024/15 ≈ **68×** more CPU than a nice +19 one, while nice -20 against nice +19 is 88761/15 ≈ **5,900×**. In general two runnable threads split the CPU as `w_a : w_b`, so nice +19 against a single nice-0 competitor receives 15/(15+1024) ≈ 1.4%. A process at nice +19 is still not "idle-only" — it takes the whole CPU when nothing else is runnable. `SCHED_IDLE` (weight 3) goes lower, to 3/1027 ≈ 0.3% beside one nice-0 competitor.

**Q11: What is scheduling latency vs throughput, and how do they conflict?**
**Short:** Latency is the wait until a runnable thread gets CPU, while throughput is tasks completed per second, and lowering latency needs frequent switches that cost throughput-eating overhead.
Scheduling latency: time from a thread becoming runnable to when it actually gets CPU. Throughput: tasks completed per second. They conflict because reducing latency requires frequent context switches (preempt the running task quickly for the newly ready task), and context switches have overhead (~1–10 µs) that reduces CPU time available for actual work. Real-time systems minimise latency (preempt immediately); batch systems maximise throughput (run tasks to completion). Servers balance: low latency for interactive requests, high throughput for batch jobs.

**Q12: How does CPU affinity improve performance and when do you use it?**
**Short:** Pinning a thread to a core keeps its working set warm in that core's L1/L2 and reduces NUMA overhead, which is why databases and trading systems pin hot threads to isolated cores.
CPU affinity (taskset, pthread_setaffinity_np) pins a thread to specific CPU cores. Benefits: (1) Warm L1/L2 cache — if a thread always runs on the same core, its working set stays in that core's private L1/L2 (a few ns per access) instead of migrating to a different core's cold cache (~40 ns L3 miss). (2) Reduced NUMA overhead on multi-socket servers — pin processes to the socket with local memory. (3) Predictable latency for real-time tasks. Use in: database servers (pin the hot shard to a core), trading systems (pin the order-matching engine to an isolated core), and network packet processing (poll-mode drivers with per-core queues).

**Q13: What is work stealing in multi-core scheduling and why is it important for task-parallel programs?**
**Short:** An idle CPU steals the oldest task from the far end of another CPU's deque while the owner works on its newest one, so the load evens out with rare synchronization, as in Java's ForkJoinPool.
Work stealing: each CPU has a local deque of tasks. The owning CPU pushes and pops at its own end, newest task first (LIFO, for locality). A CPU that runs out of work steals from the other end of another CPU's deque, oldest task first (FIFO). Work stealing achieves near-optimal load balancing with minimal synchronisation — steals are rare (only when idle). Used in: Java's ForkJoinPool, Go's goroutine scheduler, Cilk (MIT), and Intel TBB. It is why `ForkJoinPool.commonPool()` used by Java's parallel streams is efficient for divide-and-conquer workloads.

**Q14: How does Linux keep per-CPU runqueues balanced, and why does the last-level cache matter?**
**Short:** Each CPU has its own runqueue; Linux places waking threads on idle CPUs sharing a cache and pulls work at idle and on the tick, balancing inside one LLC before crossing to another LLC or NUMA node.
Linux keeps one runqueue per CPU, each with its own EEVDF tree and lock, so the pick path never contends across cores, and it pays for that with load balancing. A waking thread is placed by `select_task_rq_fair()`, which prefers an idle CPU in the same last-level-cache domain as its previous CPU or its waker; a CPU going idle pulls work from a busier one; and the scheduler tick runs periodic balancing up a hierarchy of scheduling domains (SMT siblings, cores sharing an LLC, package, NUMA node). The hierarchy exists because migration is not free: moving a thread to another LLC leaves its working set in the old L3, and moving it to another NUMA node also makes its memory remote, so the kernel balances freely at the bottom and reluctantly at the top. On multi-LLC chips such as AMD EPYC with one L3 per 8-core CCD, pure load-based spreading puts threads that share data on different CCDs; Linux 7.2 (August 2026) added cache-aware scheduling, which steers a process's threads toward the LLC they mostly run on. When a service shows high cross-CCD cache-miss rates on an older kernel, pin it with a cpuset per CCD.

**Q15: What is the difference between preemptive and non-preemptive scheduling and why does it matter for latency?**
**Short:** Preemptive scheduling bounds latency by letting the OS forcibly reclaim the CPU, while non-preemptive scheduling can be delayed arbitrarily by a thread that never yields.
Preemptive: the OS can forcibly take the CPU from a running thread (on timer interrupt or higher-priority thread wake-up). Non-preemptive: a thread runs until it voluntarily yields. Preemptive scheduling guarantees bounded scheduling latency: a high-priority thread waiting for CPU will get it within one time quantum (4–10 ms). Non-preemptive scheduling can delay arbitrarily — a compute-bound thread that never yields blocks everyone. Modern OS schedulers are fully preemptive. `PREEMPT_RT`, in mainline since Linux 6.12, makes even kernel code fully preemptible, achieving sub-100 µs scheduling latency for SCHED_FIFO tasks.

**Q16: How does CPU scheduling interact with cache performance?**
**Short:** Every context switch flushes the evicted process's cache footprint, so running more threads than fit their combined working sets in shared L3 causes extra cache misses regardless of scheduler tuning.
Every context switch has a "cache footprint" cost: the evicted process's working set is flushed from L1/L2 caches (often 128 KB–1 MB); the incoming process starts with cold caches. On a 4-core machine with 6 MB shared L3: if 10 threads each have 1 MB working sets, only 6 can be "warm" at once — the other 4 incur L3 misses (~40 ns each) or even DRAM reads (~100 ns). For latency-sensitive services, limiting the number of runnable threads to fit their combined working sets in L3 improves performance more than scheduler tuning.

**Q17: What is sched_ext, and what stops a buggy BPF scheduler from hanging the machine?**
**Short:** sched_ext (Linux 6.12+) runs a BPF program as the scheduling policy; on a BPF error, a stalled runnable task, or SysRq-S, the kernel unloads it and puts every task back on EEVDF.
sched_ext is a scheduling class whose policy lives in a BPF program implementing `struct sched_ext_ops` callbacks: `ops.select_cpu()` gives a CPU hint at wakeup, `ops.enqueue()` places the task on a dispatch queue, and `ops.dispatch()` refills a CPU's local queue when it runs dry. A CPU only runs tasks from its local DSQ (`SCX_DSQ_LOCAL`), with `SCX_DSQ_GLOBAL` and BPF-created queues feeding it. Safety comes in two layers: the BPF verifier rejects unsafe code at load time, and at run time the kernel aborts the scheduler on an error, on a runnable task that stalls past the watchdog timeout, or on SysRq-S, restoring the fair class with no reboot. That fallback is why teams can test a scheduling policy on production hosts; examples are `scx_lavd` for gaming latency and `scx_layered` at Meta.

**Q18: What is lazy preemption (PREEMPT_LAZY), and why does the kernel prefer it to PREEMPT_VOLUNTARY?**
**Short:** It is full preemption that delays fair-class preemption to the next tick or return to user space, keeping RT latency while avoiding hand-placed cond_resched() calls.
Under `PREEMPT_LAZY` (Linux 6.13+), a wakeup that would preempt a `SCHED_NORMAL` task sets a lazy flag instead of rescheduling at once; the switch happens at the next timer tick or when the task returns to user space. RT (FIFO, RR) and DEADLINE wakeups still preempt immediately, as under full `PREEMPT`. This gives voluntary preemption's throughput benefit, fewer preemptions of a lock holder, without its cost: voluntary preemption depends on hundreds of hand-placed `cond_resched()` calls, and any long kernel loop that misses one becomes a latency spike. Since Linux 7.0, mainstream architectures (x86, arm64, powerpc, riscv, s390, loongarch) offer only full and lazy, with lazy as the Kconfig default. When a latency benchmark regresses after a kernel upgrade, check `preempt=` on the command line and the configured model before blaming EEVDF.

---

## 13. Best Practices

**Use thread pools instead of unbounded thread creation**: Unbounded threads lead to thrashing (too many runnable threads, high context-switch overhead). Set thread pool size to match the workload (CPU count for CPU-bound; higher for I/O-bound but still bounded).

**Use `nice` and cgroups for workload prioritisation**: For mixed-workload servers, set batch jobs to nice +10 or higher. On cgroup v2 (the default everywhere now) use `cpu.weight` for container-level proportional fairness and `cpu.max` for hard limits; the legacy v1 spellings are `cpu.shares` and `cpu.cfs_quota_us`.

**Measure scheduling latency, not just throughput**: A server with 100% throughput at 10,000 QPS may have a p99 latency of 5 seconds if scheduler latency spikes. Use `perf sched latency` and histogram-based latency monitoring.

**Pin latency-critical threads to isolated CPU cores**: In trading systems and real-time audio, isolate cores from the general scheduler (Linux `isolcpus=` boot parameter) and pin the critical thread to that core. Eliminates scheduling preemption for the critical thread.

---

## 14. Case Study

### Scenario: API Server Request Prioritisation

A REST API serves both high-priority user-facing requests (<5 ms SLA) and low-priority background sync tasks (best-effort). Design the scheduling model.

```python
from __future__ import annotations
import heapq
from enum import IntEnum
from typing import Optional
from dataclasses import dataclass, field


class Priority(IntEnum):
    HIGH = 0      # user-facing API requests
    NORMAL = 5    # internal service calls
    LOW = 10      # background sync, bulk export


@dataclass(order=True)
class Request:
    priority: int
    arrival_time: float
    request_id: str = field(compare=False)
    handler: object = field(compare=False)


class PriorityRequestScheduler:
    """
    Priority-based request scheduler with starvation prevention (aging).
    """
    def __init__(self, aging_threshold_ms: float = 500.0) -> None:
        self.queue: list[Request] = []
        self.aging_threshold = aging_threshold_ms
        self.current_time = 0.0

    def submit(self, req: Request) -> None:
        heapq.heappush(self.queue, req)

    def next_request(self, current_time_ms: float) -> Optional[Request]:
        self.current_time = current_time_ms
        # Age requests: a request that waited past the threshold goes to the top
        for req in self.queue:
            wait_time = current_time_ms - req.arrival_time
            if wait_time > self.aging_threshold and req.priority > Priority.HIGH:
                req.priority = Priority.HIGH   # its older arrival_time puts it first
        heapq.heapify(self.queue)    # re-heapify after mutations
        return heapq.heappop(self.queue) if self.queue else None
```

**BROKEN — FCFS queue ignoring priorities**:

```python
# BROKEN: simple FIFO queue; background tasks block user requests
from collections import deque

class BrokenFIFOScheduler:
    def __init__(self):
        self.queue = deque()

    def submit(self, req):
        self.queue.append(req)   # all requests equal; FCFS

    def next_request(self):
        return self.queue.popleft() if self.queue else None

# Impact: a 500ms bulk export task blocking 100 user-facing requests (each 1ms)
# -> they finish after 501 to 600ms -> p99 latency = 599ms (SLA breached)
```

```python
# FIX: priority queue with aging; high-priority requests jump the queue
# -> user requests (prio=0) are picked before background tasks (prio=10)
# -> after 500ms of waiting a background task is picked next
# -> exports are cut into chunks of ~2ms; the next chunk is submitted when the last one ends
```

The chunks are part of the fix. A queue only picks the *next* request: an export of 500 ms that has started still holds its worker, and every user request behind it waits. Cut the export into chunks and submit each one when the last one ends, or give exports workers of their own. Chunks that are all queued at once reach the aging threshold together and block the users again.

**Capacity planning**:

| Metric | FCFS (broken) | Priority + Aging + Chunks (fixed) |
|--------|---------------|--------------------------|
| p50 user request latency | 1 ms | 1 ms |
| p99 user request latency | 599 ms (blocked by bulk) | < 5 ms up to 40% user load, with chunks of ~2 ms |
| Background task max wait | The queue ahead of it | About 500 ms (aging threshold) |
| Starvation of background | None | Prevented by aging |

**Discussion questions**:
1. How would you implement priority-based scheduling in a thread pool without modifying the OS scheduler?
2. What is the risk of setting the aging threshold too low?
3. How does a Kubernetes CPU request/limit map onto cgroup v2's `cpu.weight` and `cpu.max` (v1: `cpu.shares` and `cpu.cfs_quota_us`)?

---

## See Also

- [processes_threads_and_context_switching](../processes_threads_and_context_switching/processes_threads_and_context_switching.md) — what gets switched and what it costs
- [deadlocks_and_synchronization](../deadlocks_and_synchronization/deadlocks_and_synchronization.md) — priority inversion (affects scheduling)
- [`devops/linux_and_os_fundamentals`](../../devops/linux_and_os_fundamentals/linux_and_os_fundamentals.md) — the Linux fair scheduler in production (cgroups, nice, taskset, perf)
- [`java/concurrency`](../../java/concurrency/concurrency.md) — Java thread priorities, ForkJoinPool work-stealing
- [virtualization_and_containers_from_first_principles](../virtualization_and_containers_from_first_principles/virtualization_and_containers_from_first_principles.md) — cgroup CPU bandwidth control on top of the fair scheduler, and CPU throttling in containers
