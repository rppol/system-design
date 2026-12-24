# Computer Architecture and Memory Hierarchy

> The CPU is a race car with a tiny tank — the memory hierarchy exists because DRAM is 100x slower than the engine that consumes it.

---

## 1. Concept Overview

Modern CPUs execute billions of instructions per second, but main memory (DRAM) delivers data in ~100 nanoseconds — roughly 200–300 CPU cycles of waiting on a 3 GHz processor. The **memory hierarchy** bridges this gap by placing small, fast storage (registers, caches) close to the CPU and large, slow storage (DRAM, SSD, HDD) further away.

**Computer architecture** refers to the design of the CPU itself: how instructions move through execution stages (the **pipeline**), how the processor predicts which instructions will be needed next (**branch prediction**), and how it manages hazards that would otherwise stall forward progress.

Together, these two topics — CPU micro-architecture and the memory hierarchy — determine the actual wall-clock performance of software. A theoretically O(n) algorithm can be 10× slower than a competitor if it ignores cache locality. A tight loop can stall for 15 cycles on a single mispredicted branch.

Understanding these fundamentals is not just academic: it explains why columnar databases beat row stores for analytics, why false sharing kills multi-threaded throughput, why sorting data before a branch-heavy loop speeds it up, and why NUMA-aware thread pinning matters on two-socket servers.

For a tick-to-trade latency budget built on these effects, see [Low-Latency Trading Systems](../../fintech/low_latency_trading_systems/low_latency_trading_systems.md) in `fintech/`.

---

## 2. Intuition

> **One-line analogy**: The memory hierarchy is a chef's workspace — registers are the cutting board (instant access), L1/L2/L3 caches are the counter, fridge, and pantry (seconds to minutes to fetch), DRAM is the grocery store (10-minute round trip), and SSD/HDD is the warehouse across town (hours).

**Mental model**: Every time the CPU needs a value, it looks first in the register file (0 cycles), then L1 cache (~4 cycles), then L2 (~30 cycles), then L3 (~130 cycles), then DRAM (~300 cycles). A cache **miss** at each level wastes hundreds of cycles staring at a stalled pipeline. The pipeline exists to hide latency by executing other instructions while a load is in-flight — but it only works when those instructions are independent.

**Why it matters**: The gap between CPU speed and memory speed has widened every decade (Hennessy and Patterson call this the "memory wall"). A single cache miss to DRAM wastes ~300 CPU cycles — the same CPU that can execute 4+ instructions per cycle. Software that respects the memory hierarchy (sequential access, data-structure layout, avoiding false sharing) consistently outperforms software that ignores it, sometimes by 10–100×.

**Key insight**: Cache performance is about **locality** — spatial (access nearby addresses together) and temporal (reuse the same address soon). The CPU loads data in 64-byte **cache lines**, not individual bytes. Reading one byte of a cache line pulls all 64 bytes into cache. Software that reads data sequentially exploits spatial locality; software that reads the same data repeatedly exploits temporal locality.

---

## 3. Core Principles

**Principle 1 — The memory hierarchy is a latency/capacity tradeoff.** Faster storage is more expensive per byte and harder to manufacture at scale. The hierarchy is: registers (< 1 ns, < 1 KB) → L1 cache (1–4 ns, 32–64 KB per core) → L2 cache (~10 ns, 256 KB–3 MB per core) → L3 cache (~40 ns, 4 MB–128 MB shared on client parts, several hundred MB on server parts) → DRAM (~100 ns, 8–256 GB) → NVMe SSD (~100 µs) → HDD (~10 ms) → tape/cold storage (seconds).

**Principle 2 — Cache lines are the unit of transfer.** A cache line is 64 bytes on every x86-64 processor and on ARM Cortex-A cores; Apple Silicon (M-series) uses 128 bytes, so portable code that pads for false sharing should assume 128. When the CPU reads a single byte from DRAM, it fetches the entire aligned line containing that byte. This makes sequential memory access far cheaper than random access.

**Principle 3 — Locality drives performance.** Spatial locality: if you access address A, you will likely access A+1, A+2, ... soon — load the whole cache line. Temporal locality: if you access A now, you will likely access A again soon — keep it in cache.

**Principle 4 — The CPU pipeline hides latency by overlapping work.** A modern out-of-order processor has dozens of in-flight instructions simultaneously. Stalls happen when an instruction depends on a result not yet available (data hazard), or when the processor cannot determine which instruction to fetch next (control hazard on a branch).

**Principle 5 — Branch prediction is ~95% accurate on modern hardware.** When a branch is mispredicted, the pipeline must be flushed and refilled — a penalty of ~15 cycles on modern CPUs. The CPU uses a Branch Target Buffer (BTB) and pattern-history tables to predict outcomes.

**Principle 6 — Cache coherence is required in multi-core systems.** Each core has its own L1/L2 cache. If two cores cache the same memory address and one modifies it, the caches would diverge. The **MESI protocol** (Modified, Exclusive, Shared, Invalid) maintains coherence: a core that wants to write a line must first invalidate all other copies, triggering expensive cache-to-cache traffic.

**Principle 7 — NUMA topology matters on multi-socket servers.** A two-socket x86-64 server has two independent memory controllers. A CPU on socket 0 accessing memory attached to socket 1 pays ~200–300 ns instead of ~100 ns. OS schedulers and application code can pin threads and memory to the same NUMA node to avoid this penalty.

---

## 4. Types / Architectures / Strategies

### CPU Pipeline Stages

A classic 4-stage pipeline:

| Stage | What Happens |
|-------|-------------|
| Fetch (IF) | Load instruction bytes from I-cache (L1 instruction cache) into the instruction register |
| Decode (ID) | Decode opcode, identify operands, read registers from register file |
| Execute (EX) | Perform ALU operation, address calculation, or initiate memory load/store |
| Writeback (WB) | Write result back to destination register |

Modern out-of-order processors have 15–25+ pipeline stages, multiple execution units, and can retire 6–8 instructions per cycle (Intel Lion Cove and AMD Zen 5 are both 8-wide at rename and retire).

### Pipeline Hazards

| Hazard Type | Cause | Resolution |
|-------------|-------|-----------|
| Data hazard | Instruction depends on result of a prior instruction still in-flight | Register forwarding (bypass unit) or pipeline stall (bubble) |
| Control hazard | Branch — next PC unknown until branch resolves | Branch prediction; flush on misprediction (~15-cycle penalty) |
| Structural hazard | Two instructions need the same hardware resource simultaneously | Stall one instruction; modern CPUs mostly avoid by duplicating units |

### Branch Prediction Strategies

| Strategy | Description | Accuracy |
|----------|-------------|----------|
| Static (always-not-taken) | Predict all branches not taken | ~50–60% |
| 1-bit saturating counter | Remember last outcome | ~85% |
| 2-bit saturating counter | Hysteresis — needs 2 consecutive wrong before flipping | ~93% |
| Tournament predictor | Combine local and global history predictors | ~95%+ |
| TAGE predictor (modern Intel/AMD) | Tagged geometric history length tables | ~97–99% in benchmarks |

```mermaid
xychart-beta
    title "Branch Predictor Accuracy by Generation"
    x-axis ["Static", "1-bit", "2-bit", "Tournament", "TAGE"]
    y-axis "Prediction accuracy %" 0 --> 100
    bar [55, 85, 93, 96, 98]
```

Each predictor generation roughly halves the residual misprediction rate, and every misprediction costs ~15 cycles of flushed pipeline work — explaining why modern TAGE predictors are worth the transistor budget despite the added tagged-table complexity.

Branch Target Buffer (BTB): a cache of recent branch addresses → predicted target address. Allows the CPU to speculatively fetch from the predicted target before the branch instruction is even decoded.

### Cache Write Policies

| Policy | Write hit behavior | Write miss behavior | Use case |
|--------|--------------------|--------------------|---------| 
| Write-through | Write to cache AND the next level simultaneously | Allocate or no-allocate | Simple; always-consistent but high bandwidth. Rare in modern general-purpose CPU caches; found in embedded/DSP designs |
| Write-back | Write only to cache; mark line dirty | Allocate on write miss | Lower bandwidth; must flush dirty lines on eviction. The policy at every cache level on mainstream x86-64 and ARM |
| Write-combining | Buffer multiple writes; flush as burst | — | GPU framebuffers, PCIe DMA regions |

### Cache Replacement Policies

| Policy | Description | Notes |
|--------|-------------|-------|
| LRU (Least Recently Used) | Evict the line accessed longest ago | Too expensive to implement exactly at scale |
| Pseudo-LRU | Tree-based approximation | Used in most L1/L2 caches |
| RRIP (Re-Reference Interval Prediction) | Default Intel L3 replacement | Handles scans better than LRU |

### MESI Cache Coherence States

| State | Meaning | Can read without bus traffic? | Can write without bus traffic? |
|-------|---------|------------------------------|-------------------------------|
| Modified (M) | Only copy; dirty (differs from DRAM) | Yes | Yes |
| Exclusive (E) | Only copy; clean (matches DRAM) | Yes | Yes (transitions to M) |
| Shared (S) | Multiple cores hold clean copies | Yes | No — must invalidate others first |
| Invalid (I) | Line not present or stale | No — must fetch | No — must fetch and invalidate |

### NUMA Topologies

| Topology | Description | Remote memory penalty |
|----------|-------------|----------------------|
| UMA (single socket) | All cores share one memory controller | None |
| NUMA 2-socket | Two sockets, each with local DRAM, QPI/UPI interconnect | ~200–300 ns vs ~100 ns local |
| NUMA 4-socket | Four sockets; some hops cross 2 interconnects | ~300–500 ns for cross-hop |
| AMD EPYC (within-socket NUMA) | Multiple CCDs per socket, each CCD has local L3 | ~10–50 ns intra-socket NUMA hop |

---

## 5. Architecture Diagrams

### Memory Hierarchy with Latency and Size

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph CPU["CPU Core"]
        REG(["Register File<br/>under 1 ns · ~1 KB"]) --> L1["L1 Cache<br/>1-4 ns · 32-64 KB"]
        L1 --> L2["L2 Cache<br/>~10 ns · 256 KB-3 MB"]
    end
    L2 --> L3["L3 Cache shared<br/>~40 ns · 4-128 MB"]
    L3 --> DRAM["Main Memory DRAM<br/>~100 ns · 8 GB-4 TB"]
    DRAM --> SSD["NVMe SSD<br/>~100 µs · 500 GB-16 TB"]
    SSD --> HDD["HDD / Network Storage<br/>~10 ms · 1 TB-PB scale"]

    class REG io
    class L1,L2,L3 base
    class DRAM frozen
    class SSD lossN
    class HDD base
```

Each hop down trades latency for capacity: registers answer in under a cycle, but a full miss cascading to DRAM costs ~300 cycles on a 3 GHz core, a read from an NVMe SSD is five orders of magnitude slower than an L1 hit, and a read from a hard disk is seven.

**The idea behind it.** "Every step down the ladder is not a little slower — it is a different unit of time entirely, and your intuition for 'a bit slower' is wrong by a factor of ten million."

Nanoseconds are unimaginable, so nobody reasons about them correctly. The fix is to rescale the whole ladder by one constant factor until the fastest rung lands on a duration a human actually feels, then read off the rest.

| Symbol | What it actually is |
|--------|---------------------|
| `ns` | 10^-9 s. One clock tick on a 1 GHz core; a 3 GHz core ticks 3x per ns |
| `µs` | 10^-6 s = 1,000 ns |
| `ms` | 10^-3 s = 1,000,000 ns |
| scale factor | The one number you multiply every rung by. Chosen so 1 ns becomes 1 second |
| "human-scale wait" | The rescaled duration, expressed in units a person has felt |

**Walk one example with real numbers.** Multiply every real latency by 1e9 — i.e. read every nanosecond as one second — and nothing else changes:

```
  Rung          Real latency      x 1e9  ->  seconds       Human-scale wait
  ------------  ---------------   ------------------       -------------------------
  register            0.3 ns          0.3 s                a blink, half-finished
  L1 cache            1   ns          1 s                  one heartbeat
  L2 cache           10   ns         10 s                  count to ten
  L3 cache           40   ns         40 s                  walk to the coffee machine
  DRAM              100   ns        100 s                  1 min 40 s
  NVMe SSD          100   us    100,000 s                  1.16 days
  HDD / network      10   ms  10,000,000 s                 115.7 days

  The two conversions that do the work:
    100 us  = 100 x 1,000 ns     =    100,000 ns  ->    100,000 s
              100,000 s / 86,400 s per day        =      1.157 days
     10 ms  = 10 x 1,000,000 ns  = 10,000,000 ns  -> 10,000,000 s
           10,000,000 s / 86,400 s per day        =    115.741 days
```

**Why the rescale changes decisions, not just feelings.** At human scale the question "should I add a cache in front of this disk read?" answers itself: you are choosing between a heartbeat and four months. It also explains why the *middle* of the ladder is where engineering effort pays off — L1 to DRAM is 1 second to 100 seconds, a 100x gap that data layout can actually move, whereas the DRAM-to-disk gap is so large that no amount of cache-line tuning matters once you have touched the disk at all. This is the same reasoning behind the "I/O-bound code" bullet in Section 9: shaving 10-100 ns off code that already waits 10 ms is shaving a heartbeat off four months.

### CPU Pipeline (4-stage simplified)

```
Clock cycle:   1     2     3     4     5     6     7
               |     |     |     |     |     |     |
Instruction 1: [IF]--[ID]--[EX]--[WB]
Instruction 2:       [IF]--[ID]--[EX]--[WB]
Instruction 3:             [IF]--[ID]--[EX]--[WB]
Instruction 4:                   [IF]--[ID]--[EX]--[WB]

Data hazard (RAW — Read After Write):
  ADD R1, R2, R3     (R1 computed in EX at cycle 3, written to regfile in WB at cycle 4)
  SUB R4, R1, R5     (R1 read in ID at cycle 3 — TOO EARLY without forwarding)

  Without forwarding:  stall 2 cycles (bubble inserted)
  With forwarding:     result bypassed from EX output directly to next EX input
```

### Cache Line and False Sharing

```
Cache line (64 bytes):
+--------+--------+--------+--------+--------+--------+--------+--------+
| byte 0 | byte 1 | byte 2 | ...    | byte 7 | ...    | ...    |byte 63 |
+--------+--------+--------+--------+--------+--------+--------+--------+

Two threads, two counters packed in same 64-byte cache line:
   Thread 0 writes counter_a (bytes 0-7)
   Thread 1 writes counter_b (bytes 8-15)

   Core 0 cache line:  [M] counter_a | counter_b | padding...
   Core 1 cache line:  [I] <invalid — must re-fetch from Core 0>

   Every write by Thread 0 invalidates Core 1's copy, and vice versa.
   This is FALSE SHARING: two logically independent variables share a cache line.

Solution — pad to 64 bytes per counter:
   counter_a: bytes 0-7,   padding: bytes 8-63    (fills one cache line)
   counter_b: bytes 64-71, padding: bytes 72-127  (fills next cache line)
   Now writes to counter_a never touch counter_b's cache line.
```

<!-- clip two-counters-on-one-line -->

### Two-Socket NUMA Topology

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph S0["Socket 0"]
        direction TB
        c0(["Core 0"]) --> l1a["L1"]
        c1(["Core 1"]) --> l1b["L1"]
        l1a --> l2a["L2"]
        l1b --> l2c["L2"]
        l2a --> l3a["L3 Cache<br/>shared"]
        l2c --> l3a
        l3a --> mc0["Memory<br/>Controller"]
        mc0 --> dram0(["DRAM<br/>~100 ns"])
    end

    subgraph S1["Socket 1"]
        direction TB
        c4(["Core 4"]) --> l1c["L1"]
        c5(["Core 5"]) --> l1d["L1"]
        l1c --> l2b["L2"]
        l1d --> l2d["L2"]
        l2b --> l3b["L3 Cache<br/>shared"]
        l2d --> l3b
        l3b --> mc1["Memory<br/>Controller"]
        mc1 --> dram1(["DRAM<br/>~100 ns"])
    end

    S0 <-.->|"QPI/UPI<br/>200-300 ns"| S1

    class c0,c1,c4,c5 io
    class l1a,l1b,l2a,l2c,l3a,l1c,l1d,l2b,l2d,l3b base
    class mc0,mc1 mathOp
    class dram0,dram1 frozen
```

A core on Socket 0 reaching into Socket 1's DRAM crosses the QPI/UPI interconnect and pays ~200-300 ns versus ~100 ns for local memory — a 2-3x penalty that motivates NUMA-aware thread and memory pinning.

---

## 6. How It Works — Detailed Mechanics

### Demonstrating Cache Locality Impact

```python
from __future__ import annotations

import time
import ctypes
from typing import Callable

ROWS = 4096
COLS = 4096
ITERATIONS = 10


def allocate_matrix(rows: int, cols: int) -> list[list[int]]:
    return [[i * cols + j for j in range(cols)] for i in range(rows)]


def row_major_sum(matrix: list[list[int]]) -> int:
    total = 0
    for row in matrix:
        for val in row:
            total += val
    return total


def column_major_sum(matrix: list[list[int]]) -> int:
    total = 0
    for col in range(COLS):
        for row in range(ROWS):
            total += matrix[row][col]
    return total


def benchmark(fn: Callable[[], int], label: str, runs: int = 3) -> float:
    times = []
    for _ in range(runs):
        start = time.perf_counter()
        fn()
        times.append(time.perf_counter() - start)
    avg = sum(times) / len(times)
    print(f"{label}: {avg * 1000:.1f} ms")
    return avg


if __name__ == "__main__":
    matrix = allocate_matrix(ROWS, COLS)

    row_time = benchmark(lambda: row_major_sum(matrix), "Row-major (cache-friendly)")
    col_time = benchmark(lambda: column_major_sum(matrix), "Column-major (cache-unfriendly)")

    print(f"Slowdown ratio: {col_time / row_time:.1f}x")
```

A Python list of lists holds pointers to integer objects, so this benchmark mixes the cache effect with interpreter work. The numbers below are for a plain `int64` array, such as the NumPy array in Pitfall 2.

Row-major access: each successive read hits a value in the same 64-byte cache line — 8 consecutive `int64` values fit in one cache line, so every 8th access is a cache miss. Column-major: each successive read jumps 4096 columns × 8 bytes = 32 KB forward in memory, almost certainly a cache miss each time. On a modern laptop with a 12–24 MB L3 cache and a 4096×4096 int64 matrix (128 MB), column-major is typically 5–10× slower.

**Stated plainly.** "You never pay for one byte — you pay for 64. Spatial locality is just the question of how many of those 64 bytes you actually use before the line is thrown away."

The two traversals execute the *identical* 16.7 million reads, in the identical arithmetic order, over the identical bytes. The only thing that differs is the address stride, and the stride alone decides whether each fetched line serves 8 reads or 1.

| Symbol | What it actually is |
|--------|---------------------|
| cache line | The 64-byte block the hardware always moves. The atom of memory traffic |
| stride | Address distance between consecutive accesses, in bytes |
| `line / element_size` | How many values ride along free on one fetch. Here `64 / 8 = 8` |
| miss rate | Fraction of accesses that must go fetch a line. Sequential floor is `1 / elements_per_line` |
| `int64` | 8-byte integer. Element size, and the only reason the number 8 appears |

**Walk one example with real numbers.** The same 4096x4096 `int64` matrix, both traversals, DRAM miss penalty 100 ns and L1 hit 1 ns:

```
  Matrix: 4096 x 4096 int64
    elements    = 4096 x 4096          = 16,777,216
    bytes       = 16,777,216 x 8       = 134,217,728 B = 128 MiB   (>> 24 MB L3)
    per line    = 64 B / 8 B           = 8 elements ride along free

  ROW-MAJOR   stride = 8 B  (next element is the next address)
    one fetched line serves 8 reads, so 1 read in 8 misses
    misses   = 16,777,216 / 8          =  2,097,152
    miss rate                          =  0.125
    AMAT     = 1 + 0.125 x 100         =  13.5 ns per access

  COL-MAJOR   stride = 4096 x 8 B      =  32,768 B = 32 KB
    32 KB overshoots the 64 B line, so every read fetches a fresh line
    the other 7 elements of each line are evicted long before reuse
    misses   = 16,777,216              = 16,777,216      (8x more)
    miss rate                          =  1.0
    AMAT     = 1 + 1.0 x 100           = 101.0 ns per access

  Modelled slowdown = 101.0 / 13.5     =  7.5x   <- matches the 5-10x measured
```

<!-- clip one-fetch-brings-eight -->

**Why 8, and why it is the ceiling.** The `1/8` sequential miss rate is not tunable — it falls straight out of `64 / 8`. Switch to `int32` and 16 elements ride per line, dropping the floor to a 0.0625 miss rate; switch to a 64-byte struct and you are back to one element per line, which is column-major performance with row-major code. That is the whole argument for struct-of-arrays over array-of-structs in Section 9: SoA shrinks the effective element size so more useful values fit in the line you are already paying for. The prefetcher then compounds the win, because a constant small stride is a pattern it can predict and a 32 KB jump is not.

### Simulating Branch Prediction Impact

```python
from __future__ import annotations

import random
import time


def sum_with_branch(data: list[int], threshold: int) -> int:
    total = 0
    for val in data:
        if val >= threshold:
            total += val
    return total


def benchmark_branch_prediction(size: int = 1_000_000) -> None:
    threshold = 128

    sorted_data = sorted(random.randint(0, 255) for _ in range(size))
    unsorted_data = list(random.randint(0, 255) for _ in range(size))

    runs = 5

    sorted_times = []
    for _ in range(runs):
        t = time.perf_counter()
        sum_with_branch(sorted_data, threshold)
        sorted_times.append(time.perf_counter() - t)

    unsorted_times = []
    for _ in range(runs):
        t = time.perf_counter()
        sum_with_branch(unsorted_data, threshold)
        unsorted_times.append(time.perf_counter() - t)

    s_avg = sum(sorted_times) / runs * 1000
    u_avg = sum(unsorted_times) / runs * 1000

    print(f"Sorted data:   {s_avg:.1f} ms  (branch predictor learns the pattern)")
    print(f"Unsorted data: {u_avg:.1f} ms  (branch predictor mispredicts ~50%)")
    print(f"Speedup from sorting: {u_avg / s_avg:.1f}x")


if __name__ == "__main__":
    benchmark_branch_prediction()
```

With sorted data the branch predictor sees a long run of "not taken" (values < 128) followed by a long run of "taken" (values >= 128). It learns the pattern, achieving near-zero mispredictions. With random data it mispredicts ~50% of branches. Each misprediction flushes the pipeline and wastes ~15 cycles. At 1 million branches, 500 K × 15 cycles at 3 GHz = 2.5 ms of pure penalty. In Python the GIL and interpreter overhead swamp this; in compiled C/C++ the difference can be 3–6×.

<!-- clip wrong-guess-empties-the-belt -->

### Cache Line False Sharing (Python simulation)

```python
from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field


ITERATIONS = 10_000_000
CACHE_LINE = 64  # bytes


@dataclass
class SharedCounters:
    """Two counters packed tightly — they likely share a cache line."""
    counter_a: int = 0
    counter_b: int = 0


@dataclass
class PaddedCounters:
    """Two counters separated by padding to occupy distinct cache lines."""
    counter_a: int = 0
    _pad_a: bytes = field(default_factory=lambda: bytes(CACHE_LINE - 8))
    counter_b: int = 0
    _pad_b: bytes = field(default_factory=lambda: bytes(CACHE_LINE - 8))


def increment_a_shared(counters: SharedCounters) -> None:
    for _ in range(ITERATIONS):
        counters.counter_a += 1


def increment_b_shared(counters: SharedCounters) -> None:
    for _ in range(ITERATIONS):
        counters.counter_b += 1


def benchmark_false_sharing() -> None:
    shared = SharedCounters()
    t1 = threading.Thread(target=increment_a_shared, args=(shared,))
    t2 = threading.Thread(target=increment_b_shared, args=(shared,))

    start = time.perf_counter()
    t1.start()
    t2.start()
    t1.join()
    t2.join()
    shared_time = time.perf_counter() - start

    print(f"Shared cache line (false sharing): {shared_time:.3f} s")
    print(f"  Note: Python GIL serializes threads — use ctypes or C extension")
    print(f"  to observe hardware-level false sharing. In C, expect 5-10x slowdown.")
    print(f"  In Java, use @jdk.internal.vm.annotation.Contended.")


if __name__ == "__main__":
    benchmark_false_sharing()
```

Note: Python's GIL prevents true parallel execution of threads, so the false sharing penalty is not visible at the Python level. The real penalty appears in compiled languages (C, C++, Java, Rust) where two cores genuinely write to adjacent bytes simultaneously. In Java, `@jdk.internal.vm.annotation.Contended` (public as `sun.misc.Contended` before JDK 9) adds 128 bytes of padding around a field or class, ensuring it occupies its own cache line. See `../../java/concurrency/` for the JVM-specific treatment.

### MESI Protocol Walkthrough (conceptual)

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> Invalid

    Invalid --> Exclusive: local read, sole copy
    Invalid --> Shared: local read, other core has copy
    Invalid --> Modified: local write

    Exclusive --> Modified: local write, silent
    Exclusive --> Shared: remote read snoop
    Exclusive --> Invalid: remote write snoop

    Shared --> Modified: local write, invalidate others
    Shared --> Invalid: remote write snoop

    Modified --> Shared: remote read, writeback
    Modified --> Invalid: remote write snoop

    class Modified train
    class Exclusive base
    class Shared req
    class Invalid lossN
```

Every cache line moves between these four states on local or remote reads/writes; a core wanting to write a Shared line must broadcast an invalidation, forcing every peer copy to Invalid before the write can proceed. The Python walkthrough below implements the remote-triggered edges (`on_remote_read`, `on_remote_write`) and traces a full two-core scenario across the local-read/write edges.

<!-- clip one-writes-all-other-copies-die -->

```python
from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class MESIState(Enum):
    MODIFIED = "M"
    EXCLUSIVE = "E"
    SHARED = "S"
    INVALID = "I"


@dataclass
class CacheLine:
    address: int
    state: MESIState
    data: int = 0

    def can_read_locally(self) -> bool:
        return self.state != MESIState.INVALID

    def can_write_locally(self) -> bool:
        return self.state in (MESIState.MODIFIED, MESIState.EXCLUSIVE)

    def on_remote_read(self) -> None:
        """Another core snoops a read. If we hold Modified, we must write back."""
        if self.state == MESIState.MODIFIED:
            print(f"  Core holding M: writing back line {self.address:#x} to DRAM")
            self.state = MESIState.SHARED
        elif self.state == MESIState.EXCLUSIVE:
            self.state = MESIState.SHARED

    def on_remote_write(self) -> None:
        """Another core requests write ownership — we must invalidate."""
        print(f"  Invalidating line {self.address:#x} (state was {self.state.value})")
        self.state = MESIState.INVALID


def mesi_scenario() -> None:
    line_core0 = CacheLine(address=0x1000, state=MESIState.EXCLUSIVE, data=42)
    print(f"Core 0 has line 0x1000 in {line_core0.state.value} state")

    print("\nCore 1 reads line 0x1000:")
    line_core0.on_remote_read()
    line_core1 = CacheLine(address=0x1000, state=MESIState.SHARED, data=42)
    print(f"  Core 0: {line_core0.state.value}, Core 1: {line_core1.state.value}")

    print("\nCore 1 writes to line 0x1000:")
    line_core0.on_remote_write()
    line_core1.state = MESIState.MODIFIED
    line_core1.data = 99
    print(f"  Core 0: {line_core0.state.value}, Core 1: {line_core1.state.value}")

    print("\nCore 0 attempts to read line 0x1000:")
    if not line_core0.can_read_locally():
        print("  Core 0 cache miss — must fetch from Core 1 (cache-to-cache transfer)")
        line_core1.on_remote_read()
        line_core0 = CacheLine(address=0x1000, state=MESIState.SHARED, data=99)
        print(f"  Core 0: {line_core0.state.value}, Core 1: {line_core1.state.value}")


if __name__ == "__main__":
    mesi_scenario()
```

### NUMA-Aware Memory Allocation (Linux/Python)

```python
from __future__ import annotations

import subprocess
import sys


def get_numa_topology() -> None:
    """Display NUMA topology — requires numactl on Linux."""
    try:
        result = subprocess.run(
            ["numactl", "--hardware"],
            capture_output=True,
            text=True,
            timeout=5
        )
        print(result.stdout)
    except FileNotFoundError:
        print("numactl not found — run on Linux: sudo apt-get install numactl")
    except subprocess.TimeoutExpired:
        print("numactl timed out")


def numa_bind_example() -> None:
    """
    To pin a process to NUMA node 0 (uses only local memory and CPU):
      numactl --cpunodebind=0 --membind=0 python my_app.py

    To check which NUMA node a running process uses:
      numastat -p <pid>

    Python-level: use os.sched_setaffinity() to pin to specific CPU cores.
    For memory locality in NumPy/PyTorch:
      - Allocate arrays on the process's NUMA node
      - Use torch.Tensor.pin_memory() for pinned (page-locked) CPU memory
        that enables faster PCIe DMA to GPU
    """
    print(__doc__)


if __name__ == "__main__":
    get_numa_topology()
```

---

## 7. Real-World Examples

### Columnar vs Row Storage (Cache Locality in Databases)

PostgreSQL and MySQL store rows contiguously on a heap page (row-oriented). An analytics query scanning a single column (e.g., `SELECT SUM(revenue) FROM orders`) must load every column of every row into cache even though it only needs one field. ClickHouse and Apache Parquet store each column contiguously. The query reads only the relevant column's bytes, achieving far better cache utilization. For a table with 100 columns and 10 million rows, columnar storage reads ~1/100th of the data — the rest stays on disk.

### Linux Kernel — Cache-Line Padding with `____cacheline_aligned_in_smp`

A Linux `spinlock_t` has no padding of its own. The structure around a hot lock or counter puts it on its own line with `____cacheline_aligned_in_smp`: `_xmit_lock` in `struct netdev_queue` and `mm_count` in `struct mm_struct` are two examples. Without this, a write to the lock or the counter would take the line with the neighbouring fields away from the other cores. In `struct task_struct`, the load average `struct sched_avg` starts on its own cache line, so its frequent writes do not disturb the read-mostly scheduler fields above it.

### Java — `@Contended` in `LongAdder`

Java's `java.util.concurrent.atomic.LongAdder` (introduced in Java 8) uses cell striping: each thread increments a separate `Cell` object. The `Cell` class is annotated with `@jdk.internal.vm.annotation.Contended`, which the JVM expands to 128 bytes of padding (accounting for a 64-byte cache line on each side). Without this, all cells would fit in a few cache lines, and parallel increments would trigger MESI invalidation storms. With padding, each cell occupies its own cache line and threads never share cache lines. `LongAdder.sum()` aggregates all cells at read time. See `../../java/concurrency/` for the full treatment.

### NUMA on Two-Socket Servers (PostgreSQL, Elasticsearch)

A 2-socket server running PostgreSQL with `shared_buffers = 64GB` allocates the buffer pool across both NUMA nodes. A query serviced by a CPU on socket 0 that needs a buffer page allocated on socket 1's DRAM incurs ~200 ns instead of ~100 ns — a 2× penalty on every buffer pool access. Production deployments of Elasticsearch and PostgreSQL on NUMA systems commonly use `numactl --interleave=all` to spread memory round-robin across nodes, trading the worst-case remote penalty for a predictable average (~150 ns), or use `--membind=0 --cpunodebind=0` to run each instance entirely on one NUMA node.

### Branch Prediction — The Famous Sorting Example

In 2012, a Stack Overflow answer by Mysticial became one of the most-viewed programming answers ever. It demonstrated that a loop processing a sorted array ran 6× faster than the same loop on unsorted data, because the branch predictor in the sorted case learned the pattern (all values < 128, then all >= 128) and achieved near-zero mispredictions. This popularized the concept among working engineers and is now a standard interview illustration.

### Hardware Prefetcher

Modern CPUs include a **hardware prefetcher** that monitors access patterns and issues prefetch requests to L3/DRAM before the CPU explicitly requests the data. The prefetcher works best with sequential (strided) access patterns. It fails on pointer-chasing patterns (linked lists, tree traversals) where the next address is not known until the current load completes. This is why array-based data structures (arrays, vectors, flat hash maps) consistently outperform pointer-based structures (linked lists, trees with pointer children) even when asymptotic complexity is equal.

<!-- clip next-address-is-inside-the-box -->

---

## 8. Tradeoffs

### Cache Write Policies

| Dimension | Write-Through | Write-Back |
|-----------|--------------|------------|
| Consistency | Always consistent with DRAM | Dirty data in cache; DRAM stale until eviction |
| Write bandwidth | High (every write goes to DRAM) | Low (writes batched; only evictions write DRAM) |
| Read after write | No stale reads | No stale reads (reads hit cache) |
| Power loss risk | Safe — DRAM always current | Dirty data lost if power fails before flush |
| Common use | Embedded/DSP caches; special memory types (write-combining framebuffers, some MMIO) | Every cache level (L1d, L2, L3) on mainstream x86-64 and ARM CPUs — write-back is the default memory type for normal system RAM |

### False Sharing vs True Sharing

| Dimension | True Sharing | False Sharing |
|-----------|-------------|--------------|
| Definition | Two threads access the same variable | Two threads access different variables on the same cache line |
| Correct fix | Synchronization (lock, atomic) | Padding / alignment to separate cache lines |
| Symptom | Data race / incorrect results | Correct results but poor scalability |
| Detection | Sanitizers (TSan), code review | Hardware PMU events: `perf stat -e cache-misses`; Intel VTune; Linux `perf c2c` |
| Java solution | `synchronized`, `volatile`, `Atomic*` | `@Contended` annotation |

### NUMA Strategies

| Strategy | Latency | Bandwidth | Complexity | Use case |
|----------|---------|-----------|-----------|---------|
| Bind to single node | Best local (~100 ns) | Limited to single node | Low (numactl --membind) | Small apps, microservices |
| Interleave across nodes | Average (~150 ns) | Full bandwidth of all nodes | Low (numactl --interleave) | Large in-memory databases |
| First-touch policy (OS default) | Varies (depends on which core first touches) | Full | None (OS handles) | General purpose; can cause imbalance |
| Manual NUMA-aware allocator | Best achievable | Full | High (custom allocator) | HPC, DPDK, NUMA-aware caches |

### Sequential vs Random Access

| Access Pattern | L1 hit rate | Cache misses per 1M ops | Throughput |
|---------------|-------------|------------------------|-----------|
| Sequential (row-major), with the prefetcher | ~99% | ~10,000 | ~10 GB/s effective |
| Strided (stride = cache line), with the prefetcher | ~99% | ~10,000 | ~1.3 GB/s effective (8 of each 64 bytes are used) |
| Strided (stride = page = 4 KB) | ~60% | ~400,000 | ~500 MB/s effective |
| Random (linked list traversal) | ~5% | ~950,000 | ~100–200 MB/s effective |

The first two rows count on the hardware prefetcher, which brings each line before the read asks for it. Without it, the row-major walk misses on 12.5% of the reads (13.5 ns each, Section 6), and a stride of one cache line misses on every read.

### Decoding the Hit Rates — Average Memory Access Time (AMAT)

The hit rates above only become actionable once they are turned into a time. The standard formula does that:

```
AMAT = hit_time + miss_rate x miss_penalty
```

**What the formula is telling you.** "Every access pays the fast-path cost no matter what; on top of that you pay the slow-path cost, but only on the fraction of accesses that actually miss."

The shape matters more than the numbers: it is a fixed toll plus a probabilistic surcharge. That is why a hit rate dropping from 99% to 95% — which sounds like a rounding error — is not a 4% regression: the misses go up 5x, and AMAT goes 2.00 ns to 6.00 ns, a 3x regression.

| Symbol | What it actually is |
|--------|---------------------|
| `AMAT` | Average memory access time. What one memory read costs, averaged over hits and misses |
| `hit_time` | Cost of the fast path, paid on every access. L1 is ~1 ns |
| `miss_rate` | `1 - hit_rate`. The probability you pay the surcharge |
| `miss_penalty` | *Extra* time when the fast path fails — the next level's cost, not the total |
| `x` | Ordinary multiplication. It is an expected value: probability times cost |

**Walk one example with real numbers.** L1 hit time 1 ns, miss penalty 100 ns (straight to DRAM), using the exact hit rates from the table above:

```
  Access pattern         hit    miss   AMAT = 1 + miss x 100        cycles @ 3 GHz
  ---------------------  -----  -----  ---------------------------  --------------
  sequential             0.99   0.01   1 + 0.01 x 100 =   2.00 ns          6
  strided, 4 KB page     0.60   0.40   1 + 0.40 x 100 =  41.00 ns        123
  random (linked list)   0.05   0.95   1 + 0.95 x 100 =  96.00 ns        288

  random / sequential = 96.00 / 2.00 = 48x

  Same code. Same instruction count. Same number of reads.
  48x apart because of where the bytes sit.
```

Real hardware has three cache levels, and the formula simply nests — each level's "miss penalty" is the next level's whole AMAT:

```
  Given: L1 1 ns  (misses 5% of accesses)
         L2 10 ns (misses 40% of the accesses that reach it)
         L3 40 ns (misses 25% of the accesses that reach it)
         DRAM 100 ns

  innermost:  40  + 0.25 x 100  = 65.0 ns   <- cost of reaching L3
  then:       10  + 0.40 x 65.0 = 36.0 ns   <- cost of reaching L2
  finally:     1  + 0.05 x 36.0 =  2.8 ns   <- AMAT the core actually sees

  Note the local miss rates: 40% of L2 accesses miss, but that is 0.05 x 0.40
  = 2% of ALL accesses. Local vs global miss rate is the classic exam trap.
```

**Why the miss penalty dominates.** Because `miss_penalty` is roughly 100x `hit_time`, the surcharge term outruns the toll as soon as the miss rate clears about 1%. Chasing hit time is therefore almost never the lever — hardware already picked it — while miss rate is entirely under your control through data layout. Concretely: at a 0.99 hit rate the miss term contributes 1.00 of the 2.00 ns, already half the total; at 0.95 it contributes 5.00 of 6.00 ns, five-sixths. This is also why the two "~99%" rows in the table above cost the same time for each read: the prefetcher sees both patterns coming. The row with the cache-line stride still moves 64 bytes for each 8 that it uses, so it delivers an eighth of the useful data.

---

## 9. When to Use / When NOT to Use

### When Cache-Friendly Design Matters Most

- **Analytics and scan-heavy queries**: choosing columnar storage or column-first array layout gives 5–20× improvement for wide tables.
- **Tight numerical loops** (ML inference, physics simulation, cryptography): struct-of-arrays (SoA) layout instead of array-of-structs (AoS) improves SIMD vectorization and cache hit rate.
- **High-throughput multi-threaded counters**: use per-thread/per-core counters (e.g., `LongAdder`) padded to cache-line boundaries to avoid false sharing.
- **Lock-free data structures**: any shared mutable state must be on its own cache line to avoid triggering MESI invalidations on unrelated state.
- **NUMA-aware services**: databases, message brokers, and key-value stores on multi-socket servers should bind threads and memory to the same NUMA node, or explicitly interleave.

### When It is NOT Worth the Complexity

- **Rarely-executed code paths** (startup, configuration loading, error handling): cache optimization has no measurable impact.
- **I/O-bound code**: if the bottleneck is a network call (100 µs–10 ms) or disk read (100 µs–10 ms), shaving cache misses (10–100 ns) is irrelevant.
- **Low-concurrency services**: false sharing only matters when multiple threads run simultaneously on different cores. A single-threaded service cannot suffer false sharing.
- **Interpreted languages at the prototype stage**: Python's interpreter overhead dwarfs cache effects; optimize in Python only after profiling confirms the bottleneck is a tight loop that will be compiled (e.g., NumPy, Cython, PyPy).
- **Premature micro-optimization**: profile first with `perf`, VTune, or async-profiler before restructuring data layouts. The most impactful optimization is almost always algorithmic (O(n log n) vs O(n²)), not cache-level.

---

## 10. Common Pitfalls

### Pitfall 1 — False Sharing From a Naive Shared Counter Array

A common pattern in concurrent aggregation: allocate an array of per-thread counters to avoid locks, then sum them at the end. If each counter is just an integer, all eight counters for eight threads fit in a single 64-byte cache line. Every thread's write invalidates all other threads' cache-line copies.

**BROKEN** — all 8 counters share one or two cache lines:

```python
from __future__ import annotations

import threading
import time

NUM_THREADS = 8
ITERS = 5_000_000

def run_broken() -> float:
    counters = [0] * NUM_THREADS  # 8 ints packed together

    def increment(idx: int) -> None:
        for _ in range(ITERS):
            counters[idx] += 1  # writes to shared cache line

    threads = [threading.Thread(target=increment, args=(i,)) for i in range(NUM_THREADS)]
    start = time.perf_counter()
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return time.perf_counter() - start
```

In CPython, the GIL masks the hardware-level effect. In C/C++/Rust, this pattern causes a 5–10× throughput loss due to MESI invalidation between cores.

**FIX** — pad each counter to its own cache line:

```python
from __future__ import annotations

import ctypes
import threading
import time

NUM_THREADS = 8
ITERS = 5_000_000
CACHE_LINE = 64

class PaddedCounter(ctypes.Structure):
    _fields_ = [
        ("value", ctypes.c_long),
        ("_pad", ctypes.c_byte * (CACHE_LINE - ctypes.sizeof(ctypes.c_long)))
    ]

def run_fixed() -> float:
    counters = (PaddedCounter * NUM_THREADS)()

    def increment(idx: int) -> None:
        for _ in range(ITERS):
            counters[idx].value += 1  # each counter on its own cache line

    threads = [threading.Thread(target=increment, args=(i,)) for i in range(NUM_THREADS)]
    start = time.perf_counter()
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return time.perf_counter() - start
```

Each `PaddedCounter` is exactly 64 bytes. In C or Rust with true parallel threads, the padded version achieves near-linear scaling with core count while the packed version saturates the coherence interconnect.

### Pitfall 2 — Column-Major Traversal of a Row-Major Matrix

Iterating a 2D array (or NumPy ndarray) in column-major order when the underlying storage is row-major causes a cache miss on almost every element access.

**BROKEN** — column-major traversal of a row-major array (C-order NumPy):

```python
from __future__ import annotations

import numpy as np
import time

ROWS, COLS = 4096, 4096

def broken_column_sum(matrix: np.ndarray) -> np.intp:
    total = np.intp(0)
    for col in range(COLS):
        for row in range(ROWS):
            total += matrix[row, col]  # jumps COLS * 8 bytes in memory each step
    return total
```

Each `matrix[row, col]` access moves forward by `COLS * sizeof(int64) = 32 KB` in physical memory — virtually guaranteed cache miss at every step.

**FIX** — row-major traversal, or use NumPy's vectorized sum which internally handles this:

```python
from __future__ import annotations

import numpy as np
import time

ROWS, COLS = 4096, 4096

def fixed_row_sum(matrix: np.ndarray) -> np.intp:
    total = np.intp(0)
    for row in range(ROWS):
        for col in range(COLS):
            total += matrix[row, col]  # sequential access — 1 cache miss per 64-byte line, amortized over 8 elements
    return total

def vectorized_sum(matrix: np.ndarray) -> np.intp:
    return matrix.sum()  # NumPy uses SIMD + cache-friendly sequential scan internally

def benchmark() -> None:
    rng = np.random.default_rng(42)
    matrix = rng.integers(0, 100, size=(ROWS, COLS), dtype=np.int64)

    t = time.perf_counter()
    broken_column_sum(matrix)
    broken_time = time.perf_counter() - t

    t = time.perf_counter()
    fixed_row_sum(matrix)
    fixed_time = time.perf_counter() - t

    t = time.perf_counter()
    vectorized_sum(matrix)
    vec_time = time.perf_counter() - t

    print(f"Column-major (broken):   {broken_time * 1000:.1f} ms")
    print(f"Row-major (fixed):       {fixed_time * 1000:.1f} ms")
    print(f"Vectorized (best):       {vec_time * 1000:.1f} ms")

if __name__ == "__main__":
    benchmark()
```

If you need to work column-by-column, use Fortran-order storage: `np.array(..., order='F')`. A transposed view `matrix.T` gives a Fortran-order view with no data copy.

### Pitfall 3 — Ignoring NUMA on Multi-Socket Servers

A service starts threads without NUMA awareness on a 2-socket server. The OS schedules some threads on socket 0, some on socket 1. All threads allocate memory via the default first-touch policy — the memory is mapped to whichever socket first touches each page. Cross-socket memory accesses incur 200–300 ns instead of 100 ns.

**BROKEN** — default OS scheduling, no NUMA affinity:

```python
import multiprocessing as mp

def worker(n: int) -> int:
    data = list(range(n))  # allocated on whichever NUMA node OS chose
    return sum(data)

pool = mp.Pool(processes=16)  # OS may place workers across both sockets freely
results = pool.map(worker, [10_000_000] * 16)
```

**FIX** — bind workers to a single NUMA node via numactl or `os.sched_setaffinity`:

```python
import os
import multiprocessing as mp

NUMA_NODE_0_CPUS = list(range(0, 16))   # first 16 logical CPUs on socket 0

def worker_numa_pinned(n: int) -> int:
    os.sched_setaffinity(0, NUMA_NODE_0_CPUS)  # pin this process to socket 0 cores
    data = list(range(n))  # first-touch now happens on socket 0 → local memory
    return sum(data)

pool = mp.Pool(processes=8)  # use only socket 0 capacity
results = pool.map(worker_numa_pinned, [10_000_000] * 8)
```

For production systems, launch the entire process with `numactl --cpunodebind=0 --membind=0 python service.py`, which guarantees both CPU affinity and memory locality without code changes.

---

## 11. Technologies & Tools

| Tool / Technology | Category | What It Does | Key Notes |
|-------------------|----------|-------------|-----------|
| `perf` (Linux) | Performance profiling | Hardware PMU events: `cache-misses`, `cache-references`, `branch-misses`, `instructions` | `perf stat -e cache-misses,branch-misses ./program` |
| `perf c2c` | False sharing detection | Reports cache-line contention between cores | Available in Linux perf >= 4.10; shows hot false-sharing lines |
| Intel VTune Profiler | Micro-architecture analysis | Memory access patterns, NUMA hot spots, pipeline stalls, false sharing | Detailed hardware event breakdown; free to download and use (standalone or via the Intel oneAPI Base Toolkit) |
| AMD uProf | Micro-architecture analysis (AMD) | Same as VTune for AMD Ryzen/EPYC | Includes NUMA topology view |
| `numactl` | NUMA management | Bind processes to NUMA nodes; query topology | `numactl --hardware`; `numactl --cpunodebind=0 --membind=0 <cmd>` |
| `numastat` | NUMA stats | Show per-node memory allocation and hit/miss rates | `numastat -p <pid>` |
| `lstopo` / `hwloc` | Topology visualization | ASCII/graphical view of CPU, cache, NUMA topology | `lstopo` produces cache hierarchy diagram |
| `valgrind --tool=cachegrind` | Cache simulation | Simulate L1/L2 cache; report miss rates per source line | Slower than real execution (~20–100×) |
| `callgrind` + `KCachegrind` | Instruction-level profiling | Cache simulation + call graph | GUI in KCachegrind |
| `taskset` | CPU affinity | Pin a process to specific CPU cores | `taskset -c 0-3 python script.py` |
| `@Contended` (Java) | False sharing prevention | Pads a field/class to a cache-line boundary | `@jdk.internal.vm.annotation.Contended`; requires `-XX:-RestrictContended` |
| `LongAdder` (Java) | High-concurrency counter | Striped counter with `@Contended` padded cells | Preferred over `AtomicLong` under high contention |
| `numpy` order parameter | Data layout | Control row-major (C) vs column-major (F) array layout | `np.array(data, order='F')` for Fortran-order |
| LIKWID | HPC performance tools | Measure hardware counters, bandwidth, NUMA | `likwid-perfctr`; common in HPC environments |

---

## 12. Interview Questions with Answers

**Q: Why does sorting data before a branch-heavy loop speed it up?**
**Short:** Sorting groups branch outcomes contiguously so the branch predictor learns the pattern instead of mispredicting ~50% of random branches, each costing a ~15-cycle pipeline flush.
Sorting places all values that satisfy a branch condition contiguously, so the CPU's branch predictor learns the pattern (long run of "not taken" → long run of "taken"). With random data, the predictor mispredicts ~50% of branches; with sorted data, it mispredicts only at the transition point. Each misprediction flushes the pipeline — ~15-cycle penalty on modern CPUs. At millions of iterations, this compounds to a measurable speedup, often 3–6× in C/C++ benchmarks. The canonical example (std::sort before a branch loop) is a standard interview gotcha.

**Q: What is false sharing, and how do you detect and fix it?**
**Short:** False sharing is two threads writing different variables on the same cache line, causing MESI invalidation ping-pong; fix by aligning each variable to its own cache-line boundary.
False sharing occurs when two threads on different cores write to different variables that happen to occupy the same 64-byte cache line. Thread A's write invalidates Thread B's cache-line copy (MESI protocol), forcing Thread B to re-fetch the line — even though Thread B's variable never changed. Symptom: correct results but poor multi-threaded scalability. Detected with `perf c2c` (Linux), Intel VTune Memory Access analysis, or by padding structs and observing throughput change. Fixed by aligning each independently-written variable to a cache-line boundary (64 bytes on x86-64): C `alignas(64)`, Java `@Contended`, Rust `#[repr(align(64))]`.

**Q: What is a cache miss penalty, and what are the three types of cache misses?**
**Short:** The three types are compulsory (cold, unavoidable), capacity (working set too big), and conflict (addresses collide in a set-associative cache), each stalling the CPU while data is fetched from a lower level.
A cache miss forces the CPU to stall (or switch to other independent instructions) while fetching data from a lower cache level or DRAM. Penalty, using the ~4 / ~30 / ~130 / ~300-cycle ladder from Section 2: L1 miss → L2 hit: ~25 extra cycles; L2 miss → L3 hit: ~100 extra cycles; L3 miss → DRAM: ~170–200 extra cycles. The three types: (1) Compulsory (cold) miss — first access to a line that was never in cache; unavoidable. (2) Capacity miss — working set exceeds cache size; reduce working set or improve temporal locality. (3) Conflict miss — two frequently-used addresses map to the same cache set in a set-associative cache; resolve with data padding or changing array sizes.

**Q: Explain the MESI protocol and why it is necessary.**
**Short:** MESI keeps per-core caches coherent using four line states (Modified, Exclusive, Shared, Invalid), broadcasting invalidations whenever a core writes a Shared line.
In a multi-core CPU, each core has its own L1/L2 cache. Without coordination, two cores could hold contradictory values for the same address. MESI is a cache coherence protocol with four states per cache line: Modified (dirty, only copy), Exclusive (clean, only copy), Shared (clean, multiple copies), Invalid (stale/absent). When a core wants to write a Shared line, it broadcasts an invalidation to all other cores; they transition to Invalid. When they next read the line, they get the updated value. MESI ensures cache coherence with minimal bus traffic.

**Q: What is the difference between spatial and temporal locality?**
**Short:** Spatial locality means nearby addresses are likely accessed soon, exploited by loading a full cache line, while temporal locality means the same address is likely reaccessed soon.
Spatial locality: if you access address A, you are likely to access addresses near A (A+1, A+2, ...) soon. The CPU exploits this by loading a full 64-byte cache line on each miss. Sequential array traversal achieves near-perfect spatial locality. Temporal locality: if you access address A, you are likely to access A again soon. Loop bodies, counters, and frequently-used objects exhibit temporal locality and stay in L1/L2 cache between accesses.

**Q: What is a pipeline hazard, and how do modern CPUs handle data hazards?**
**Short:** A RAW data hazard, where an instruction reads a register before a prior one writes it, is resolved by forwarding the Execute stage's output directly into the next instruction's input.
A pipeline hazard is a situation that prevents the next instruction from executing in the next cycle. Data hazard (RAW — Read After Write): instruction i+1 reads a register that instruction i has not yet written. Solution: register forwarding (bypass) — the output of the Execute stage is wired directly to the input of the next Execute stage, skipping Writeback→Decode. Without forwarding, 1–2 stall cycles are inserted. Modern out-of-order processors also reorder instructions to find independent ones that can execute while a dependent instruction waits.

**Q: What is branch misprediction, and what is its cost?**
**Short:** A misprediction flushes speculatively-executed instructions when a branch resolves the wrong way, costing roughly 15 cycles on modern Intel/AMD CPUs.
Branch misprediction occurs when the CPU's branch predictor guesses the wrong path for a conditional branch. The CPU has been executing instructions on the wrong path speculatively; when the branch resolves, the pipeline is flushed and those instructions are discarded. Cost: ~15 cycles on modern Intel/AMD (varies 10–20 cycles by microarchitecture). Modern predictors (TAGE) achieve ~97–99% accuracy in benchmarks. Misprediction rate spikes with random/unpredictable branches (e.g., a search loop terminating at a random position).

**Q: What is a cache line, and how large is it on modern hardware?**
**Short:** A cache line is the minimum data-transfer unit between cache levels: 64 bytes on x86-64 and ARM Cortex-A, but 128 bytes on Apple Silicon.
A cache line is the minimum unit of data transfer between cache levels and between cache and DRAM. It is 64 bytes on every x86-64 processor (Intel, AMD) and on ARM Cortex-A cores — but **128 bytes on Apple Silicon** (`sysctl hw.cachelinesize` returns 128 on M-series). Assuming 64 everywhere is the classic portability bug: padding to 64 bytes on an M-series Mac leaves two "isolated" counters sharing one line. When you read one byte, the CPU fetches the entire aligned line. When you write one byte, the entire line is loaded (write-allocate policy), modified, and marked dirty. Cache-line alignment is why struct padding and `alignas(64)` matter for false sharing — and why the JVM's `@Contended` pads 128 bytes rather than 64.

**Q: Explain NUMA and why it matters for multi-socket servers.**
**Short:** NUMA means each socket has its own local DRAM (~100 ns), while accessing another socket's memory over the interconnect costs ~200-300 ns, roughly double the latency.
Non-Uniform Memory Access (NUMA): in a multi-socket server, each CPU socket has its own memory controller and local DRAM. Accessing local memory takes ~100 ns; accessing the other socket's DRAM crosses an inter-socket interconnect (Intel QPI/UPI, AMD Infinity Fabric) and costs ~200–300 ns. A process running threads across both sockets with memory allocated on one socket will incur ~2× memory latency for cross-socket accesses. On 2-socket servers running Elasticsearch, PostgreSQL, or Redis, `numactl --interleave=all` spreads memory round-robin across nodes; for latency-critical workloads, `--membind=0 --cpunodebind=0` keeps everything local.

**Q: Why are linked lists often slower than arrays in practice, even when O(n) in both cases?**
**Short:** Linked-list traversal is a pointer chase the prefetcher cannot predict, so each node access risks an L3 or DRAM miss, making it 5-20x slower than an array despite identical O(n).
Each node in a linked list is independently heap-allocated at an arbitrary address. Traversal is a pointer-chase: you cannot know the address of node n+1 until you have loaded node n (pointer field). This defeats spatial prefetching — the hardware prefetcher cannot predict the next address. Each node access is a potential L3 miss (~40 ns) or DRAM miss (~100 ns). A sequentially-allocated array allows the prefetcher to stream ahead, keeping data in L1/L2. Traversing 1 million linked-list nodes can be 5–20× slower than traversing an equivalent array, despite identical O(n) complexity.

**Q: What is write-through vs write-back caching, and which does x86-64 use?**
**Short:** Write-through updates cache and the next level on every store, while write-back marks the line dirty and defers the write until eviction; x86-64 uses write-back at every cache level by default.
Write-through: every store writes simultaneously to the cache and to the next level of the hierarchy (L2 or DRAM). Simpler to implement and always consistent, but generates high write bandwidth. Write-back: the store writes only to the cache; the line is marked "dirty." The dirty line is written back to the next level only when evicted. Generates far less write traffic. Modern x86-64 processors use write-back at **every** cache level, L1d included — write-back (WB) is the default memory type for normal system RAM, and write-through (WT) and write-combining (WC) are reserved for special regions such as MMIO and framebuffers, set via MTRRs or page-table attributes. DRAM writes happen only on cache eviction or explicit `clflush`/`clwb`.

**Q: How does the hardware prefetcher work, and what patterns does it handle poorly?**
**Short:** It detects stride patterns in miss addresses and speculatively fetches ahead, but handles pointer chasing and irregular strides poorly since the next address is unknown in advance.
The hardware prefetcher monitors the stream of cache miss addresses. If it detects a stride pattern (e.g., misses at +64, +128, +192 bytes), it issues speculative DRAM reads ahead of time, filling the cache before the CPU explicitly requests the data. It handles sequential access and fixed-stride access well. It handles poorly: pointer chasing (linked lists, trees) where the next address is unknown until the current load completes; irregular strides; access patterns that switch stride mid-stream. Software prefetch (`__builtin_prefetch` in GCC, `_mm_prefetch` intrinsic) can compensate for pointer-chase patterns in performance-critical code.

**Q: What is the Branch Target Buffer (BTB)?**
**Short:** The BTB caches branch addresses mapped to predicted targets so the CPU can start fetching from the target before fully decoding the branch instruction.
The BTB is a CPU cache that stores recent branch instruction addresses mapped to their predicted target addresses. When the CPU fetches a branch instruction, it looks it up in the BTB before even fully decoding the instruction. If found, the CPU immediately starts fetching from the predicted target. The BTB handles both conditional branches (predicting not-taken/taken) and indirect branches (e.g., virtual function calls, function pointers), where the target address is computed at runtime. Spectre variant 2 (branch target injection) exploits the BTB to leak data across process boundaries.

**Q: How does row-major vs column-major storage affect NumPy performance?**
**Short:** NumPy's default row-major (C-order) layout makes row-by-row iteration sequential and cache-friendly, while column-by-column iteration jumps by a full row stride and likely misses cache.
NumPy defaults to C-order (row-major) storage: elements of a row are contiguous in memory. Iterating row-by-row achieves sequential memory access (spatial locality). Column-by-column iteration jumps by `ncols * 8` bytes between accesses — almost certainly a cache miss for large arrays. For column-heavy workloads, use Fortran-order: `np.array(data, order='F')` or `np.asfortranarray(arr)`. For mixed-access patterns, explicit transposition `arr.T` returns a Fortran-order view with zero data copy. NumPy's vectorized operations (`.sum()`, `.mean()`) internally stride optimally and use SIMD regardless of order for simple reductions.

**Q: What are the concrete latency numbers for each level of the memory hierarchy?**
**Short:** Roughly registers under 1 ns, L1 ~1-4 ns, L2 ~10 ns, L3 ~40 ns, DRAM ~100 ns, NVMe SSD ~100 us, and HDD ~10 ms. The largest step is DRAM to SSD: 1,000 times.
Registers: < 1 ns (0–1 cycle). L1 cache: 1–4 ns (4–12 cycles), 32–64 KB per core. L2 cache: ~10 ns (30–40 cycles), 256 KB–3 MB per core. L3 cache: ~40 ns (100–130 cycles), 4–128 MB shared on client parts and several hundred MB on server parts (AMD EPYC Turin reaches 384–512 MB, Intel Xeon 6 up to 504 MB). DRAM: ~100 ns (~300 cycles at 3 GHz). NVMe SSD: ~100 µs (100,000 ns). SATA SSD: ~500 µs. HDD: ~10 ms (10,000,000 ns). These numbers vary slightly by microarchitecture (Intel Lion Cove, AMD Zen 5, Apple M5) but the ratios are stable: L1 is ~100× faster than DRAM; DRAM is ~1,000× faster than an NVMe SSD and ~100,000× faster than an HDD.

**Q: What is out-of-order execution, and how does it relate to the memory hierarchy?**
**Short:** Out-of-order execution issues ready instructions regardless of program order, hiding a ~300-cycle L3-miss stall by keeping execution units busy on independent work.
Out-of-order (OoO) execution: the CPU does not execute instructions in strict program order. Instead, a scheduler (reservation station) tracks which instructions have all their operands ready and issues them to execution units as soon as they are ready, regardless of program order. The reorder buffer (ROB) holds results until they can be committed in program order (ensuring precise exceptions). OoO execution hides memory latency: while an L3-miss load is pending (~300 cycles, the trip to DRAM), the CPU finds other independent instructions to execute, keeping execution units busy. Without OoO, a single L3 miss would stall the pipeline for the whole ~300 cycles.

---

## 13. Best Practices

**Structure data for access patterns, not logical grouping.** Choose struct-of-arrays (SoA) over array-of-structs (AoS) when hot loops only access a subset of fields. Example: a particle simulation that updates position (x, y, z) every frame should store all x-values contiguously, then all y-values, rather than storing `{x, y, z, mass, charge, ...}` per particle.

**Align independently-written fields to cache-line boundaries.** Any variable written by one thread while other threads may read or write nearby variables should be aligned to a cache line — 64 bytes on x86-64, 128 bytes on Apple Silicon, so pad to 128 if the code must be portable. In Python/C: `ctypes.Structure` with explicit padding. In Java: `@Contended` (which already pads 128). In Rust: `#[repr(align(64))]`. In C: `alignas(64)`, or C++17 `std::hardware_destructive_interference_size`.

**Prefer sequential memory access over random access.** Hash tables, linked lists, and trees have poor spatial locality. When performance is critical and the working set fits in cache, consider sorted arrays with binary search (log n lookups; the first jumps go far, only the last few stay inside one cache line) or flat hash maps (Robin Hood, open addressing) that avoid pointer chasing.

**Minimize working-set size.** A smaller working set fits in a faster cache level. Compress data structures (use `int32` instead of `int64` where range permits; use bitfields). Process data in cache-sized chunks (cache-oblivious algorithms, tiling/blocking for matrix operations).

**Loop tiling (cache blocking) for matrix operations.** Instead of traversing an entire N×N matrix row-by-row (which may evict earlier rows from cache before they are reused in a subsequent pass), tile the matrix into B×B blocks where B × B × element_size fits in L2 cache (~256 KB). Process all operations on a block before moving to the next. BLAS libraries (OpenBLAS, MKL) do this automatically.

**On multi-socket NUMA systems, use numactl.** For latency-critical single-instance services: `numactl --cpunodebind=0 --membind=0`. For throughput services that need all memory: `numactl --interleave=all`. Check NUMA topology with `numactl --hardware` and `lstopo`. Monitor with `numastat`.

**Avoid branch-heavy inner loops on unpredictable data.** Restructure loops to use branchless equivalents where possible. Example: instead of `if x > 0: total += x`, use `total += x * (x > 0)` (branchless; the condition evaluates to 0 or 1). Or sort the data first if multiple passes will be made. Profile with `perf stat -e branch-misses` to quantify misprediction cost before restructuring.

**Profile before optimizing.** Use `perf stat`, `perf record`/`perf report`, Intel VTune, or `cachegrind` to identify actual hotspots. A 10× cache miss reduction on a function that accounts for 1% of runtime yields at most a 0.9% total speedup — not worth the code complexity.

**Understand your CPU's cache topology before micro-optimizing.** L1/L2 sizes, associativity, and replacement policy vary by CPU. `lstopo`, `lscpu`, or `cpuid` reveal these. What fits in L2 on one machine may spill to L3 on another.

---

## 14. Case Study

### Cache-Line False Sharing: Measuring the True Cost

#### Scenario

A Python web service aggregates request counts per route. The original implementation uses a shared dict protected by a lock. After profiling, the team moves to a lock-free per-thread counter approach: each thread increments its own slot in a pre-allocated array. Initial benchmarks show no improvement over the lock-based approach. The investigation leads to false sharing.

#### Architecture

```
8 worker threads, 8 logical CPUs (4 physical cores × 2 HT, single-socket)

Array layout (BROKEN):
  [cnt_t0][cnt_t1][cnt_t2][cnt_t3][cnt_t4][cnt_t5][cnt_t6][cnt_t7]
   8 bytes  8 bytes  ...   <- all 8 counters fit in one cache line (64 bytes)

Thread 0 writes cnt_t0 → invalidates cache line on ALL cores
Thread 1 writes cnt_t1 → re-fetches same cache line → invalidates on ALL cores
...
Result: 8 threads serialize through the cache coherence protocol

Array layout (FIXED):
  [cnt_t0 + 56 bytes padding][cnt_t1 + 56 bytes padding]...
  Each counter occupies its own 64-byte cache line
  Writes are independent → no inter-core invalidation
```

#### Implementation

```python
from __future__ import annotations

import ctypes
import multiprocessing
import threading
import time
from dataclasses import dataclass

CACHE_LINE_BYTES = 64
ITERATIONS = 20_000_000
NUM_THREADS = 8


class PackedCounterArray(ctypes.Structure):
    """8 counters packed — will likely share cache lines."""
    _fields_ = [("values", ctypes.c_int64 * NUM_THREADS)]


class PaddedCounterEntry(ctypes.Structure):
    """Single counter padded to exactly one cache line."""
    _fields_ = [
        ("value", ctypes.c_int64),
        ("_pad", ctypes.c_byte * (CACHE_LINE_BYTES - ctypes.sizeof(ctypes.c_int64))),
    ]


class PaddedCounterArray(ctypes.Structure):
    """8 counters each on their own cache line."""
    _fields_ = [("entries", PaddedCounterEntry * NUM_THREADS)]


def run_packed() -> float:
    arr = PackedCounterArray()
    barrier = threading.Barrier(NUM_THREADS)

    def worker(tid: int) -> None:
        barrier.wait()
        for _ in range(ITERATIONS):
            arr.values[tid] += 1

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(NUM_THREADS)]
    t0 = time.perf_counter()
    for th in threads:
        th.start()
    for th in threads:
        th.join()
    return time.perf_counter() - t0


def run_padded() -> float:
    arr = PaddedCounterArray()
    barrier = threading.Barrier(NUM_THREADS)

    def worker(tid: int) -> None:
        barrier.wait()
        for _ in range(ITERATIONS):
            arr.entries[tid].value += 1

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(NUM_THREADS)]
    t0 = time.perf_counter()
    for th in threads:
        th.start()
    for th in threads:
        th.join()
    return time.perf_counter() - t0


def verify_layout() -> None:
    packed_size = ctypes.sizeof(PackedCounterArray)
    padded_entry_size = ctypes.sizeof(PaddedCounterEntry)
    padded_total = ctypes.sizeof(PaddedCounterArray)

    print(f"Packed array total size:   {packed_size} bytes")
    print(f"  ({NUM_THREADS} counters × 8 bytes = {NUM_THREADS * 8} bytes)")
    print(f"  All {NUM_THREADS} counters fit in {packed_size // CACHE_LINE_BYTES} cache line(s)")
    print()
    print(f"Padded entry size:         {padded_entry_size} bytes (= 1 cache line)")
    print(f"Padded array total size:   {padded_total} bytes")
    print(f"  Each of {NUM_THREADS} counters occupies its own {CACHE_LINE_BYTES}-byte cache line")


if __name__ == "__main__":
    verify_layout()
    print()

    packed_time = run_packed()
    padded_time = run_padded()

    throughput_packed = (NUM_THREADS * ITERATIONS) / packed_time / 1e6
    throughput_padded = (NUM_THREADS * ITERATIONS) / padded_time / 1e6

    print(f"Packed  (false sharing): {packed_time:.3f} s  |  {throughput_packed:.0f} M ops/s")
    print(f"Padded  (no sharing):    {padded_time:.3f} s  |  {throughput_padded:.0f} M ops/s")
    print(f"Speedup: {packed_time / padded_time:.1f}x")
    print()
    print("Note: CPython GIL serializes Python bytecode execution.")
    print("ctypes C-level writes bypass Python object overhead but GIL still present.")
    print("In C/Rust/Java with true parallelism, expect 5-10x speedup from padding.")
```

#### BROKEN → FIX: Route Counter Service

Each thread has its own counter for each route, so no two threads write the same number and no count is lost.

**BROKEN** — the counters of all threads are packed together:

```python
from __future__ import annotations

import threading

class RouteCounter:
    def __init__(self, num_threads: int, num_routes: int) -> None:
        # the slots of all threads for one route lie next to each other
        self._counts = [[0] * num_threads for _ in range(num_routes)]

    def increment(self, thread_id: int, route_id: int) -> None:
        self._counts[route_id][thread_id] += 1  # writes from different threads
                                                # share cache lines → false sharing

    def get(self, route_id: int) -> int:
        return sum(self._counts[route_id])
```

**FIX** — pad each counter to its own cache line using ctypes:

```python
from __future__ import annotations

import ctypes
import threading

CACHE_LINE = 64

class _PaddedInt(ctypes.Structure):
    _fields_ = [
        ("count", ctypes.c_int64),
        ("_pad", ctypes.c_byte * (CACHE_LINE - 8)),
    ]

class RouteCounter:
    def __init__(self, num_threads: int, num_routes: int) -> None:
        self._counts = ((_PaddedInt * num_threads) * num_routes)()

    def increment(self, thread_id: int, route_id: int) -> None:
        self._counts[route_id][thread_id].count += 1  # writes to isolated cache lines

    def get(self, route_id: int) -> int:
        return sum(slot.count for slot in self._counts[route_id])
```

#### Metrics

| Configuration | 8-thread throughput (C/Rust baseline) | Cache-line invalidations/s | Scalability |
|--------------|---------------------------------------|--------------------------|-------------|
| Packed (false sharing) | ~50 M ops/s | ~7.5 M/s per cross-core write | Worse than single-threaded on 4+ cores |
| Padded (cache-line isolated) | ~400 M ops/s | ~0 cross-core invalidations | Near-linear scaling to core count |
| Speedup | **8×** | | |
| Java `LongAdder` vs `AtomicLong` under 16-thread contention | 12× higher throughput | | |

Representative figures for an 8-core Intel server CPU; the Java row is the shape consistently reported by JMH microbenchmarks of `LongAdder` vs `AtomicLong` under heavy write contention. Treat them as orders of magnitude and re-measure on your own hardware. Python GIL prevents observing the full hardware effect; use ctypes, Cython, or Rust extensions to benchmark at the hardware level.

#### Discussion Questions

1. **Your service runs 16 worker threads on a 2-socket NUMA server (8 cores per socket). The RouteCounter is allocated by the main thread at startup. How would you diagnose and fix NUMA-related memory latency on top of the false-sharing fix?**

   Allocate the counter array per NUMA node: 8 counters for socket-0 threads, 8 for socket-1 threads. Use `numactl` to pin threads to their respective sockets. At read time (reporting counters), aggregate across both per-node arrays. Use `perf c2c` to confirm false sharing is resolved, and `numastat` to confirm memory locality.

2. **The production system shows high cache-miss rates despite padding the counters. What else could be causing L3 misses?**

   Candidate causes: (a) the padded counter array itself is cold at startup — compulsory misses on first access; (b) another hot data structure (e.g., the routing table) is cache-unfriendly and polluting L3; (c) the working thread is sharing an L3 with a co-located container process doing I/O, causing capacity evictions; (d) the counter reads (done by a reporter thread summing all counters) are causing cross-core cache traffic if they race with writer threads. Use `perf record -e cache-misses -g` to identify which call sites are generating misses.

3. **Can you apply the same false-sharing principle to a lock-based counter implementation? Where does the cache-line effect appear in the lock itself?**

   Yes. A lock is a small struct: `pthread_mutex_t` has 40 bytes on x86-64 Linux and 48 on arm64, and the `PyMutex` inside a `threading.Lock()` has one byte (CPython 3.13 and later). If two locks protecting different data items sit in the same cache line, locking/unlocking one lock invalidates the cache line holding the other lock — even though they protect unrelated state. This is false sharing on the lock objects themselves. Fix: allocate lock objects with 64-byte alignment. In Java, two `ReentrantLock` instances can also false-share: the `state` field of `AbstractQueuedSynchronizer` carries no `@Contended` annotation, so hot locks need padding around them in your own class. See `../../java/concurrency/` for the full treatment of `@Contended` and AQS layout.

---

## See Also

- [processes_threads_and_context_switching](../processes_threads_and_context_switching/processes_threads_and_context_switching.md) — TLB flush on context switch; OS thread model; per-core stack allocation
- [memory_management_and_virtual_memory](../memory_management_and_virtual_memory/memory_management_and_virtual_memory.md) — TLB, page tables, physical frames, virtual address space layout; how the MMU translates virtual to physical addresses
- [memory_models_and_concurrency_theory](../memory_models_and_concurrency_theory/memory_models_and_concurrency_theory.md) — what the store buffer means for correctness: TSO vs weak ordering, happens-before, acquire-release, and the store-buffer litmus test
- [deadlocks_and_synchronization](../deadlocks_and_synchronization/deadlocks_and_synchronization.md) — the primitives built on top: mutex, semaphore, monitor, the Coffman conditions
- [file_systems_and_persistent_storage](../file_systems_and_persistent_storage/file_systems_and_persistent_storage.md) — the bottom of the hierarchy: block devices, the page cache and what makes a write durable
- [spatial_and_persistent_data_structures](../spatial_and_persistent_data_structures/spatial_and_persistent_data_structures.md) — cache-line-sized nodes and cache-oblivious layouts that exploit this hierarchy
- [../../java/concurrency](../../java/concurrency/concurrency.md) — `@Contended` annotation, false sharing in Java, memory barriers, `LongAdder` internals, the JMM as Java's spelling of the memory model
