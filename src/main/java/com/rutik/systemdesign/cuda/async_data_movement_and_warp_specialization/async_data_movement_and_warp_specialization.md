# Async Data Movement & Warp Specialization

> **Version anchor (fetched 2026-12-06):** CUDA Toolkit 13.5, PTX ISA 9.5, CUDA Programming
> Guide v13.5. `cp.async` needs sm_80. `mbarrier.try_wait` and the `.cluster` scope need sm_90.
> `wgmma` and `setmaxnreg` need the architecture-specific target sm_90a. `tcgen05` targets are
> sm_100a, sm_103a, sm_107a and sm_110a (plus their `f` families). sm_120 (RTX 50) is not
> in the `tcgen05` target list.

## 1. Concept Overview

A classic CUDA kernel moves data with ordinary loads: each thread issues `ld.global`, the value
lands in a register, and the thread stores it to shared memory. The thread is the courier. It
holds a register for every byte in flight, and it cannot do math while it waits on the load
that feeds that math. Every generation since Ampere has moved more of this courier work into
hardware and made it **asynchronous**: a thread starts a copy, keeps working, and later checks
that the copy finished.

The lineage has four steps:

| Step | Architecture | Who issues | Unit of work | How completion is seen |
|------|--------------|-----------|--------------|------------------------|
| `cp.async` | Ampere, sm_80 | every thread | 4, 8 or 16 bytes per instruction | `cp.async.wait_group N`, or an `mbarrier` |
| TMA (`cp.async.bulk.tensor`) | Hopper, sm_90 | one thread | a 1D to 5D tile described by a tensor map | `mbarrier` transaction count (bytes) |
| TMA multicast | Hopper, sm_90 | one thread | one tile, written to the shared memory of several CTAs in a cluster | an `mbarrier` in each destination CTA |
| `tcgen05` + Tensor Memory | Blackwell, sm_100a | one thread issues the MMA | MMA reads shared memory, writes the accumulator to TMEM | `tcgen05.commit` arrives on an `mbarrier` |

Once data movement is asynchronous, a kernel can split its warps by job. **Warp
specialization** gives one warp (or warpgroup) the job of issuing TMA copies (the
**producer**) and gives other warpgroups the job of running Tensor Core MMAs (the
**consumers**). They talk through a ring of shared-memory stages, and each stage has two
`mbarrier` objects: one says "this stage is full", the other says "this stage is empty".
Every high-performance GEMM and attention kernel on Hopper and Blackwell uses this shape:
CUTLASS's `KernelTmaWarpSpecialized*` schedules, FlashAttention-3 and -4, and DeepGEMM.

This module covers the full stack: `cp.async` groups, TMA and tensor maps, multicast, the
`mbarrier` phase and parity protocol, `cuda::pipeline`, producer and consumer roles with
`setmaxnreg`, warpgroups and `wgmma`, thread block clusters and distributed shared memory
(DSMEM), Programmatic Dependent Launch (PDL) at the kernel level, and the Hopper to Blackwell
change to `tcgen05` and Tensor Memory.

It builds on [shared_memory_and_bank_conflicts](../shared_memory_and_bank_conflicts/shared_memory_and_bank_conflicts.md)
(clusters and DSMEM basics), [synchronization_and_atomics](../synchronization_and_atomics/synchronization_and_atomics.md)
(barriers and memory ordering) and [tensor_cores_and_mixed_precision](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md)
(the `wmma` to `wgmma` to `tcgen05` instruction lineage). PDL as a stream feature lives in
[streams_events_and_concurrency](../streams_events_and_concurrency/streams_events_and_concurrency.md).
The case studies [write_a_blackwell_gemm_with_cute_dsl](../case_studies/write_a_blackwell_gemm_with_cute_dsl.md)
and [build_a_flash_attention_kernel](../case_studies/build_a_flash_attention_kernel.md) use every
mechanism here.

---

## 2. Intuition

> **One-line analogy**: A restaurant kitchen with one runner and two chefs. The runner brings
> trays of ingredients from the cold store to a row of shelf slots. Each slot has two flags: a
> green "full" flag the runner raises, and a red "empty" flag a chef raises after using the
> tray. The chefs never walk to the cold store. The runner never cooks.

**Mental model**: Shared memory is the shelf. Each shelf slot is a pipeline **stage**. The
runner is the producer warp, and the cold store is HBM behind the L2 cache. The runner's trolley
is the TMA unit: one request moves a whole tray, and the runner does not carry each item. The
flags are `mbarrier` objects. A chef waits for the green flag on slot `k % S`, cooks, raises the
red flag, and moves to the next slot. The runner waits for the red flag on a slot before it
refills it. With enough slots, the chefs never wait for the runner, and the Tensor Cores stay
busy.

**Why it matters**: On an H100 SXM (132 SMs, 989 TFLOPS dense FP16 Tensor Core peak), one SM
must finish about 7.5 TFLOPS of work. A thread that waits on a load does no MMA during that
wait. The FlashAttention-3 paper reports that FlashAttention-2, written without these
mechanisms, reaches about 35% of H100 peak, while FlashAttention-3 reaches up to 740 TFLOPS
(75%) in FP16. The gap is almost entirely asynchrony: overlap of copy, MMA and softmax.

**Key insight**: When copies become asynchronous, the kernel stops being a loop of loads and
math. It becomes a **synchronization protocol**: who signals whom, how many arrivals a barrier
expects, how many bytes it expects, and which phase each waiter is in. Most bugs in this kind
of kernel are protocol bugs, and most of them show up as a hang or as stale data, not as a
compiler error.

---

## 3. Core Principles

1. **Issue and completion are two events.** `cp.async`, TMA, `wgmma` and `tcgen05.mma` all
   return before the work is done. The code must observe completion through a separate
   mechanism before it reads the result or reuses the buffer.
2. **Completion is observed, never assumed.** The three observers are `cp.async.wait_group`
   (per-thread groups), an `mbarrier` phase (arrivals plus transaction bytes), and
   `wgmma.wait_group` (per-warpgroup MMA groups). Writes from `cp.async` become visible to a
   thread only after one of these returns.
3. **A stage needs two barriers.** "Full" tells consumers the data landed. "Empty" tells the
   producer the consumers are done reading. One barrier per stage can protect only one of
   these two hazards.
4. **An `mbarrier` is reused by phase.** Each completed phase flips a phase bit. A waiter passes
   the parity of the phase it waits for, so one barrier serves the whole main loop. The waiter
   must track that parity across the whole lifetime of the barrier.
5. **Bytes are counted exactly.** A TMA load performs a complete-tx of the bytes it copied on
   the destination `mbarrier`. The producer must announce the same number with `expect_tx`. A
   mismatch either releases consumers early or never releases them.
6. **TMA lives in the async proxy.** Ordinary loads and stores use the generic proxy. When
   threads write shared memory that a TMA store then reads, a `fence.proxy.async` must order
   the two proxies.
7. **Roles get different register budgets.** A producer needs about 40 registers per thread.
   A consumer that holds a large accumulator needs 232 or more. `setmaxnreg` moves registers
   between warpgroups at run time.
8. **The cooperation scope keeps growing.** Thread (`cp.async`), warp (`mma.sync`), warpgroup of
   128 threads (`wgmma`), CTA (one thread issues `tcgen05.mma`), CTA pair (`cta_group::2`), and
   cluster (multicast, DSMEM).
9. **These features are architecture-specific.** `wgmma` and `setmaxnreg` need sm_90a,
   `tcgen05` needs sm_100a or an `f` family target. Code built for plain sm_90 or sm_100 cannot
   use them.

---

## 4. Types / Architectures / Strategies

### 4.1 Data-movement instructions

| Instruction | Arch | Granularity | Registers used for data | Completion | Notes |
|-------------|------|-------------|-------------------------|------------|-------|
| `ld.global` + `st.shared` | all | 4-16 B per thread | yes, every byte | the load returns | thread is blocked on first use |
| `cp.async.ca` | sm_80+ | 4, 8 or 16 B per thread | no | `cp.async.commit_group` / `wait_group N` | `.ca` caches at all levels |
| `cp.async.cg` | sm_80+ | 16 B only | no | same | `.cg` caches in L2, not L1 |
| `cp.async.bulk` | sm_90+ | contiguous 1D range, no tensor map | no | `mbarrier` complete-tx | pointer plus size, issued by one thread |
| `cp.async.bulk.tensor` (TMA) | sm_90+ | 1D-5D box from a `CUtensorMap` | no | `mbarrier` complete-tx (loads), bulk async-group (stores) | out-of-bounds elements zero-filled, hardware swizzle |
| `.multicast::cluster` | sm_90+ | one box to every CTA in a 16-bit `ctaMask` | no | `mbarrier` in each destination CTA | each destination receives the data at the same shared-memory offset |
| `tcgen05.cp` | sm_100a+ | shared memory to Tensor Memory | no | `tcgen05.commit` | feeds scale factors and operands into TMEM |

### 4.2 Completion mechanisms

| Mechanism | Scope | Counts | Reuse | Typical user |
|-----------|-------|--------|-------|--------------|
| `cp.async` groups | one thread | groups committed by this thread | implicit, FIFO | Ampere multistage GEMM |
| `mbarrier` (`.layout::v0`) | CTA or cluster | pending arrivals (1 to 2^20 - 1) and tx-count (bytes, -(2^20 - 1) to 2^20 - 1) | phase flips on completion | Hopper and Blackwell pipelines |
| bulk async-group | one thread | TMA stores committed by this thread | FIFO | TMA store epilogue |
| `wgmma` groups | one warpgroup | `wgmma.mma_async` batches | FIFO | Hopper consumers |
| `tcgen05.commit` | issuing thread | all prior `tcgen05` async ops of that thread | arrives once on an `mbarrier` | Blackwell MMA warp |

A phase of an `mbarrier` completes when **both** the pending arrival count and the tx-count
reach zero. Then the barrier moves to the next phase and resets the pending count to the
expected count. This is what lets one producer thread arrive once and the TMA engine
"arrive" with bytes.

### 4.3 API layers, from lowest to highest

| Layer | Example | Use it when |
|-------|---------|-------------|
| PTX inline asm | `mbarrier.try_wait.parity.shared::cta.b64` | you need an instruction no wrapper exposes |
| `cuda::ptx` (libcu++) | `cuda::ptx::cp_async_bulk_tensor(...)` | one-to-one PTX wrappers with C++ types |
| `cuda::barrier` / `cuda::device::barrier_arrive_tx` | TMA load guarded by a block-scope barrier | single-stage or simple TMA code |
| `cuda::pipeline` / `cuda::memcpy_async` | `producer_acquire` ... `consumer_release` | multi-stage pipelines of `cp.async`-class copies, portable from sm_80 |
| `cooperative_groups::memcpy_async` | group-collective copy | the whole block copies one tile together |
| CUTLASS / CuTe | `PipelineTmaAsync`, `KernelTmaWarpSpecializedPingpong` | production GEMM and attention |
| Triton | `tl.make_tensor_descriptor`, `tl.range(num_stages=..., warp_specialize=True)` | Python kernels where the compiler builds the pipeline |

### 4.4 Kernel schedules

| Schedule | Arch | Warp roles | Overlap |
|----------|------|-----------|---------|
| Multistage (no specialization) | Ampere | every warp copies and computes | copies of stage k+S-1 overlap MMA of stage k |
| Warp-specialized | Hopper | 1 producer warpgroup, 1 or more consumer warpgroups | TMA overlaps `wgmma` |
| Warp-specialized persistent cooperative | Hopper | 1 producer, 2 consumers split one output tile along M | larger tile, less register pressure per consumer |
| Warp-specialized persistent ping-pong | Hopper | 1 producer, 2 consumers on different output tiles | epilogue of one consumer overlaps MMA of the other |
| Blackwell warp-specialized | Blackwell | MMA warp, scheduler warp, mainloop-load warp, epilogue-load warp, epilogue warps | MMA writes TMEM buffer i+1 while the epilogue drains buffer i |

<!-- clip ping-pong-hides-the-epilogue -->

### 4.5 Hopper vs Blackwell

| Aspect | Hopper (sm_90a) | Blackwell data center (sm_100a) |
|--------|-----------------|---------------------------------|
| MMA instruction | `wgmma.mma_async` | `tcgen05.mma` |
| Issued by | a warpgroup, 128 threads | one thread, for the whole CTA (or CTA pair) |
| Accumulator | registers of the consumer warpgroup | Tensor Memory: 128 lanes x 512 columns x 32-bit per CTA (256 KB) |
| Operands | A from registers or shared memory, B from shared memory | A from shared memory or TMEM, B from shared memory |
| Completion | `wgmma.commit_group` / `wgmma.wait_group N` | `tcgen05.commit` to an `mbarrier` |
| Epilogue reads accumulator | already in registers | `tcgen05.ld`, one warp per 32 lanes |
| Cross-SM MMA | none | `cta_group::2` runs one MMA across a CTA pair |
| Register pressure | consumers need about 232 registers | MMA warp needs few, the accumulator is in TMEM |
| Max portable cluster | 8 (16 on H100 with opt-in) | 8 (16 on B200 with opt-in) |

Rubin (sm_107) keeps the `tcgen05` model and widens Tensor Memory to 576 columns per SM for
`.exclusive` allocations. See
[blackwell_and_rubin_architecture](../gpu_hardware_architecture/blackwell_and_rubin_architecture.md).

---

## 5. Architecture Diagrams

### The lineage: who carries the bytes

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    V(["Volta<br/>ld + st.shared<br/>thread holds bytes"]) --> A(["Ampere sm_80<br/>cp.async<br/>16 B per thread"])
    A --> H(["Hopper sm_90<br/>TMA tile copy<br/>one thread"])
    H --> M(["Hopper cluster<br/>TMA multicast<br/>one load, N CTAs"])
    M --> B(["Blackwell sm_100a<br/>tcgen05 + TMEM<br/>one thread MMA"])

    class V mathOp
    class A req
    class H io
    class M base
    class B train
```

### The stage ring with full and empty barriers

Four stages, two consumer warpgroups. The table shows which parity each side waits on for each
k-tile. Stage is `k % 4`. The consumer waits on parity `(k / 4) & 1`. The producer waits on the
opposite parity, so its first lap passes at once.

<!-- clip full-and-empty-flags-ring -->

```
stage:            0          1          2          3
smem:         [ A0 | B0 ] [ A1 | B1 ] [ A2 | B2 ] [ A3 | B3 ]    32 KB per stage
full[s]:      expects 1 producer arrive + 32768 tx bytes
empty[s]:     expects 2 arrives (one per consumer warpgroup)

k-tile:            0  1  2  3 |  4  5  6  7 |  8  9 10 11
stage:             0  1  2  3 |  0  1  2  3 |  0  1  2  3
consumer waits
full, parity:      0  0  0  0 |  1  1  1  1 |  0  0  0  0
producer waits
empty, parity:     1  1  1  1 |  0  0  0  0 |  1  1  1  1
                   ^ passes at once: parity 1 names the phase
                     before phase 0, which counts as complete
```

### One stage, one lap: producer, TMA, consumers

```mermaid
sequenceDiagram
    participant P as Producer thread
    participant T as TMA unit
    participant F as full[s] mbarrier
    participant C as Consumer WGs
    participant E as empty[s] mbarrier
    P->>E: try_wait.parity (producer phase)
    E-->>P: stage s is free
    P->>F: arrive.expect_tx 32768 bytes
    P->>T: cp.async.bulk.tensor A and B tiles
    T->>F: complete_tx 16384 bytes (A)
    T->>F: complete_tx 16384 bytes (B)
    Note over F: arrivals 0 and tx 0, phase flips
    C->>F: try_wait.parity (consumer phase)
    F-->>C: data visible
    C->>C: wgmma on stage s, then wait_group
    C->>E: arrive (one per warpgroup)
    Note over E: 2 arrivals, phase flips, producer may refill
```

### TMA multicast in a 2x1 cluster

Two CTAs compute output tiles in the same row band, so they need the same A tile. Without
multicast, both CTAs read A from L2. With multicast, one TMA load writes A into both CTAs.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    L2(["L2 / HBM"]) -->|"A tile, one read"| MC(["TMA multicast<br/>ctaMask 0b11"])
    MC --> S0(["CTA rank 0<br/>smem A + full bar<br/>B0 tile from L2"])
    MC --> S1(["CTA rank 1<br/>smem A + full bar<br/>B1 tile from L2"])
    S0 --> W0(["MMA: C00"])
    S1 --> W1(["MMA: C01"])

    class L2 base
    class MC mathOp
    class S0,S1 io
    class W0,W1 train
```

### Tensor Memory lane access on Blackwell

TMEM is 128 lanes by 512 columns of 32-bit cells per CTA. A warp can read only the 32 lanes that
match its index inside its warpgroup, so draining a 128-row accumulator takes a full warpgroup.

```
                        columns 0 ...................... 255 | 256 ..................... 511
lanes   0 -  31   warp 0 of epilogue WG  | acc buffer 0 rows   0- 31 | acc buffer 1 rows   0- 31 |
lanes  32 -  63   warp 1                 | acc buffer 0 rows  32- 63 | acc buffer 1 rows  32- 63 |
lanes  64 -  95   warp 2                 | acc buffer 0 rows  64- 95 | acc buffer 1 rows  64- 95 |
lanes  96 - 127   warp 3                 | acc buffer 0 rows  96-127 | acc buffer 1 rows  96-127 |

128 lanes x 512 columns x 4 B = 256 KB per CTA. A 128x256 FP32 accumulator uses 256 columns,
so two buffers fit: the MMA warp fills buffer 1 while the epilogue warpgroup drains buffer 0.
```

### Blackwell warp roles

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    SCH(["Scheduler warp<br/>next tile"]) --> LD(["Load warp<br/>TMA A, B"])
    LD -->|"full mbarrier"| MMA(["MMA warp<br/>1 thread issues<br/>tcgen05.mma"])
    MMA -->|"empty mbarrier<br/>via tcgen05.commit"| LD
    MMA -->|"acc-full mbarrier"| EPI(["Epilogue WG<br/>tcgen05.ld"])
    EPI -->|"acc-empty mbarrier"| MMA
    EPI --> ST(["TMA store<br/>to global"])

    class SCH frozen
    class LD io
    class MMA train
    class EPI req
    class ST base
```

---

## 6. How It Works - Detailed Mechanics

### 6.1 `cp.async` multistage pipeline (Ampere and later)

`cp.async` copies 4, 8 or 16 bytes from global to shared memory without a register. A thread
batches its copies into a group with `commit_group`, and `wait_group N` blocks until at most N
of its most recent groups are pending. With S stages, the loop keeps S-1 tiles in flight.

```cuda
#include <cuda_pipeline.h>

constexpr int STAGES = 4;
constexpr int TILE   = 128 * 32;           // floats per stage (16 KB)

__global__ void multistage(const float4* __restrict__ in, float* out, int ktiles) {
    extern __shared__ float4 smem[];       // STAGES * TILE / 4 float4
    const int vec_per_tile = TILE / 4;     // 1024 float4 per stage

    auto load = [&](int k) {
        float4* dst = smem + (k % STAGES) * vec_per_tile;
        const float4* src = in + (size_t)k * vec_per_tile;
        for (int i = threadIdx.x; i < vec_per_tile; i += blockDim.x)
            __pipeline_memcpy_async(dst + i, src + i, sizeof(float4));  // 16 B, cp.async.cg
    };

    for (int k = 0; k < STAGES - 1; ++k) {  // prologue: fill S-1 stages
        if (k < ktiles) load(k);
        __pipeline_commit();
    }
    float acc = 0.f;
    for (int k = 0; k < ktiles; ++k) {
        __pipeline_wait_prior(STAGES - 2);  // tile k has landed for THIS thread
        __syncthreads();                    // ... and for every other thread
        const float4* cur = smem + (k % STAGES) * vec_per_tile;
        for (int i = threadIdx.x; i < vec_per_tile; i += blockDim.x)
            acc += cur[i].x + cur[i].y + cur[i].z + cur[i].w;
        if (k + STAGES - 1 < ktiles) load(k + STAGES - 1);  // refills stage (k-1) % S
        __pipeline_commit();                // commit even when empty: keeps the count right
    }
    atomicAdd(out, acc);
}
```

Two details carry the correctness. First, `__pipeline_wait_prior(STAGES - 2)` (PTX
`cp.async.wait_group 2` here) waits for this thread's copies only, so the `__syncthreads()`
after it is required before any thread reads a tile that other threads copied. Second, the loop
commits a group on every iteration, even when there is nothing left to load. An empty group is
trivially complete. If the tail iterations skip the commit, `wait_group 2` counts the wrong
groups and the last tiles are read before they land.

The Python side expresses the same pipeline as a compiler hint. Triton software-pipelines the
loads of a `tl.range` loop into `num_stages` stages and emits `cp.async` on Ampere:

```python
import triton
import triton.language as tl

@triton.jit
def row_sum(x_ptr, out_ptr, K, BLOCK: tl.constexpr):
    row = tl.program_id(0)
    acc = tl.zeros((BLOCK,), dtype=tl.float32)
    for k in tl.range(0, K, BLOCK, num_stages=4):     # 4 iterations in flight
        offs = k + tl.arange(0, BLOCK)
        acc += tl.load(x_ptr + row * K + offs, mask=offs < K, other=0.0)
    tl.store(out_ptr + row, tl.sum(acc))
```

### 6.2 How many stages: Little's law per SM

A stage must arrive before the consumer finishes the stages ahead of it. Take an H100 SXM GEMM
tile of 128 x 128 x 64 in BF16:

- Bytes per stage: A is 128 x 64 x 2 B = 16 KB, B is 64 x 128 x 2 B = 16 KB, total 32 KB.
- FLOPs per stage: 2 x 128 x 128 x 64 = 2.1 MFLOP.
- Per-SM peak: 989 TFLOPS / 132 SMs = 7.5 TFLOPS, so one stage of MMA takes about 0.28 us.
- Assume a loaded memory latency of about 1 us from TMA issue to the last byte landing.

The stages in flight must cover the latency: 1 us / 0.28 us = 3.6, so at least 4 stages in
flight plus the one being consumed, which gives 4 to 5 stages. At 32 KB each, 5 stages use
160 KB of the 227 KB a Hopper block can address, which leaves room for an epilogue buffer.
This is why CUTLASS Hopper GEMMs commonly land on 4 to 7 stages. A deeper pipeline does not
help once latency is covered, and it costs shared memory that could hold a larger tile.

<!-- clip enough-stages-hide-the-latency -->

### 6.3 `mbarrier` phase and parity

An `mbarrier` is an 8-byte object in shared memory. Its state for `.layout::v0` holds an
expected arrival count (1 to 2^20 - 1), a pending arrival count, a tx-count in bytes, and a
phase bit.

<!-- clip count-and-bytes-both-reach-zero -->

```
init(count = 1)              phase 0   pending 1   tx 0
producer: arrive.expect_tx   phase 0   pending 0   tx +32768
TMA: complete_tx 16384       phase 0   pending 0   tx 16384
TMA: complete_tx 16384       phase 0   pending 0   tx 0      -> both zero: phase 0 completes
                             phase 1   pending 1   tx 0      (pending reset to count)
consumer: try_wait.parity 0  returns true (phase 0 is the immediately preceding phase)
consumer: try_wait.parity 1  returns false until phase 1 completes
```

`try_wait.parity P` asks: "has the phase with parity P completed?" It can answer only about
the current phase and the one before it, which is why a single bit is enough. A waiter that
falls two phases behind reads the wrong answer, but the ring protocol prevents that: the
producer cannot complete phase n+1 of `full[s]` until consumers release phase n through
`empty[s]`.

Minimal PTX helpers, the same shape CUTLASS uses (`cute::ClusterBarrier`):

```cuda
__device__ __forceinline__ uint32_t smem_u32(const void* p) {
    return static_cast<uint32_t>(__cvta_generic_to_shared(p));
}
__device__ __forceinline__ void mbar_init(uint64_t* bar, uint32_t count) {
    asm volatile("mbarrier.init.shared::cta.b64 [%0], %1;" :: "r"(smem_u32(bar)), "r"(count));
}
__device__ __forceinline__ void mbar_arrive_expect_tx(uint64_t* bar, uint32_t bytes) {
    asm volatile("mbarrier.arrive.expect_tx.shared::cta.b64 _, [%0], %1;"
                 :: "r"(smem_u32(bar)), "r"(bytes) : "memory");
}
__device__ __forceinline__ void mbar_arrive(uint64_t* bar) {
    asm volatile("mbarrier.arrive.shared::cta.b64 _, [%0];" :: "r"(smem_u32(bar)) : "memory");
}
__device__ __forceinline__ void mbar_wait(uint64_t* bar, uint32_t parity) {
    asm volatile("{\n\t.reg .pred p;\n"
                 "WAIT:\n\t"
                 "mbarrier.try_wait.parity.shared::cta.b64 p, [%0], %1;\n\t"
                 "@!p bra WAIT;\n}"
                 :: "r"(smem_u32(bar)), "r"(parity) : "memory");
}
```

The braces scope the `WAIT` label, so the helper can be inlined many times in one kernel.

### 6.4 TMA: tensor map on the host, one thread on the device

The host encodes a `CUtensorMap` with the driver API. The constraints that bite in practice:
the global address must be 16-byte aligned, each global stride must be a multiple of 16 bytes,
every `boxDim` entry must be 1 to 256, and `boxDim[0] x element size` must be a multiple of
16 bytes. With a swizzle mode, the inner box dimension in bytes must not exceed the swizzle span
(32, 64 or 128 B), and the shared-memory destination for 128-byte swizzle should be 1024-byte
aligned.

```cpp
#include <cuda.h>      // CUtensorMap, cuTensorMapEncodeTiled (driver API)

CUtensorMap make_map_bf16(void* gptr, uint64_t rows, uint64_t cols,
                          uint32_t box_rows, uint32_t box_cols) {
    CUtensorMap map{};
    cuuint64_t dims[2]    = {cols, rows};                    // innermost first
    cuuint64_t strides[1] = {cols * 2};                      // bytes, multiple of 16
    cuuint32_t box[2]     = {box_cols, box_rows};            // 64 x 128: 128 B inner row
    cuuint32_t estride[2] = {1, 1};
    CUresult r = cuTensorMapEncodeTiled(&map, CU_TENSOR_MAP_DATA_TYPE_BFLOAT16, 2, gptr,
        dims, strides, box, estride,
        CU_TENSOR_MAP_INTERLEAVE_NONE,
        CU_TENSOR_MAP_SWIZZLE_128B,                           // inner box 128 B <= span
        CU_TENSOR_MAP_L2_PROMOTION_L2_128B,
        CU_TENSOR_MAP_FLOAT_OOB_FILL_NONE);                   // OOB elements become zero
    if (r != CUDA_SUCCESS) { /* report and abort */ }
    return map;
}
```

On the device, the map arrives as a `const __grid_constant__` parameter, which is the method
the Programming Guide recommends. One elected thread issues the copy and announces the bytes.
This follows the Programming Guide's TMA example with `cuda::ptx`:

```cuda
#include <cuda/barrier>
#include <cuda/ptx>
namespace ptx = cuda::ptx;
using barrier = cuda::barrier<cuda::thread_scope_block>;

__global__ void tma_tile(const __grid_constant__ CUtensorMap map, int x, int y) {
    __shared__ alignas(1024) __nv_bfloat16 tile[128][64];    // 16 KB, 128B swizzle
    #pragma nv_diag_suppress static_var_with_dynamic_init
    __shared__ barrier bar;
    if (threadIdx.x == 0) init(&bar, blockDim.x);
    __syncthreads();

    barrier::arrival_token tok;
    if (threadIdx.x == 0) {
        int32_t coords[2] = {x, y};
        ptx::cp_async_bulk_tensor(ptx::space_shared, ptx::space_global,
                                  &tile, &map, coords,
                                  cuda::device::barrier_native_handle(bar));
        tok = cuda::device::barrier_arrive_tx(bar, 1, sizeof(tile));  // 16384 bytes
    } else {
        tok = bar.arrive();
    }
    bar.wait(std::move(tok));
    // tile[][] is visible here, in swizzled layout
}
```

Compare the issue cost for one 32 KB stage. With `cp.async`, 32768 B / 16 B = 2048
instructions, which is 16 per thread across 128 threads, plus address math for each. With
TMA, the producer issues 2 instructions (one for A, one for B) from one thread. The address
generation, bounds checks, zero-fill and swizzle all move into the TMA unit.

Triton exposes TMA through tensor descriptors. On a GPU with TMA, loads and stores through the
descriptor use the TMA hardware:

```python
import torch, triton
import triton.language as tl

@triton.jit
def matmul_tma(a_ptr, b_ptr, c_ptr, M, N, K,
               BM: tl.constexpr, BN: tl.constexpr, BK: tl.constexpr):
    pid_m, pid_n = tl.program_id(0), tl.program_id(1)
    a = tl.make_tensor_descriptor(a_ptr, shape=[M, K], strides=[K, 1], block_shape=[BM, BK])
    b = tl.make_tensor_descriptor(b_ptr, shape=[K, N], strides=[N, 1], block_shape=[BK, BN])
    c = tl.make_tensor_descriptor(c_ptr, shape=[M, N], strides=[N, 1], block_shape=[BM, BN])
    acc = tl.zeros((BM, BN), dtype=tl.float32)
    for k in tl.range(0, K, BK, num_stages=4):
        acc = tl.dot(a.load([pid_m * BM, k]), b.load([k, pid_n * BN]), acc)
    c.store([pid_m * BM, pid_n * BN], acc.to(tl.bfloat16))

# device-side descriptors need a global scratch allocation
triton.set_allocator(lambda size, align, stream: torch.empty(size, device="cuda", dtype=torch.int8))
```

### 6.5 Producer and consumer warpgroups on Hopper

Block of 384 threads: warpgroup 0 is the producer, warpgroups 1 and 2 are consumers. The
producer gives registers back, the consumers take them. With `__launch_bounds__(384, 1)` the
average budget is 65536 / 384 = 170 registers per thread. After `setmaxnreg`, the split is
128 x 40 + 256 x 232 = 64512 registers, which fits in 65536. These are the numbers CUTLASS's
Hopper cooperative kernel uses (`LoadRegisterRequirement = 40`, `MmaRegisterRequirement = 232`).

```cuda
constexpr int S = 4;                      // stages
constexpr int STAGE_BYTES = 32768;        // A 16 KB + B 16 KB
constexpr int CONSUMERS = 2;              // consumer warpgroups

struct Smem {
    alignas(1024) __nv_bfloat16 A[S][128 * 64];
    alignas(1024) __nv_bfloat16 B[S][64 * 128];
    uint64_t full[S], empty[S];
};

__global__ void __launch_bounds__(384, 1)
ws_gemm(const __grid_constant__ CUtensorMap mapA,
        const __grid_constant__ CUtensorMap mapB, int ktiles) {
    extern __shared__ __align__(1024) unsigned char raw[];
    Smem& sm = *reinterpret_cast<Smem*>(raw);
    const int wg = threadIdx.x / 128;

    if (threadIdx.x == 0) {
        for (int s = 0; s < S; ++s) {
            mbar_init(&sm.full[s], 1);           // 1 producer arrive (+ tx bytes)
            mbar_init(&sm.empty[s], CONSUMERS);  // 1 arrive per consumer warpgroup
        }
        asm volatile("fence.mbarrier_init.release.cluster;" ::: "memory");
    }
    __syncthreads();

    if (wg == 0) {                                            // ---- producer
        asm volatile("setmaxnreg.dec.sync.aligned.u32 40;");
        if (threadIdx.x == 0) {
            for (int k = 0; k < ktiles; ++k) {
                int s = k % S;
                mbar_wait(&sm.empty[s], ((k / S) & 1) ^ 1);  // first lap passes at once
                mbar_arrive_expect_tx(&sm.full[s], STAGE_BYTES);
                int32_t ca[2] = {k * 64, blockIdx.y * 128};
                int32_t cb[2] = {blockIdx.x * 128, k * 64};
                cuda::ptx::cp_async_bulk_tensor(cuda::ptx::space_shared, cuda::ptx::space_global,
                                                sm.A[s], &mapA, ca, &sm.full[s]);
                cuda::ptx::cp_async_bulk_tensor(cuda::ptx::space_shared, cuda::ptx::space_global,
                                                sm.B[s], &mapB, cb, &sm.full[s]);
            }
        }
    } else {                                                  // ---- consumers
        asm volatile("setmaxnreg.inc.sync.aligned.u32 232;");
        for (int k = 0; k < ktiles; ++k) {
            int s = k % S;
            mbar_wait(&sm.full[s], (k / S) & 1);
            mma_stage(sm.A[s], sm.B[s], wg);   // wgmma fence / mma_async / commit / wait<0>
            if (threadIdx.x % 128 == 0) mbar_arrive(&sm.empty[s]);
        }
        store_epilogue(wg);
    }
}
```

`mma_stage` stands in for the `wgmma` sequence of §6.6. It must not return until the `wgmma`
operations that read stage `s` have completed (`wgmma.wait_group`), because the arrive on
`empty[s]` lets the producer overwrite that shared memory. Production kernels keep one `wgmma`
group in flight and release stage k-1 after `wait_group 1` returns, which overlaps two stages of
MMA instead of draining each one.

The same split is available without PTX through a partitioned `cuda::pipeline`, which the
Programming Guide shows with `cuda::memcpy_async`:

```cuda
#include <cuda/pipeline>
#include <cooperative_groups.h>
namespace cg = cooperative_groups;

__global__ void pc_pipeline(const float* in, float* out, int batches, int len) {
    extern __shared__ float buf[];                         // 2 * len floats
    auto block = cg::this_thread_block();
    constexpr auto scope = cuda::thread_scope_block;
    constexpr int stages = 2;
    __shared__ cuda::pipeline_shared_state<scope, stages> state;
    const bool producer = block.thread_rank() < 32;        // warp 0 produces
    auto pipe = cuda::make_pipeline(block, &state,
        producer ? cuda::pipeline_role::producer : cuda::pipeline_role::consumer);

    for (int b = 0; b < batches; ++b) {
        float* stage = buf + (b % stages) * len;
        if (producer) {
            pipe.producer_acquire();                       // waits for a free stage
            for (int i = block.thread_rank(); i < len; i += 32)
                cuda::memcpy_async(stage + i, in + (size_t)b * len + i,
                                   cuda::aligned_size_t<4>(sizeof(float)), pipe);
            pipe.producer_commit();
        } else {
            pipe.consumer_wait();                          // oldest stage complete
            /* consume stage */
            pipe.consumer_release();                       // stage goes back to producers
        }
    }
}
```

`cuda::pipeline` hides the full and empty barriers and the parity bookkeeping. It does not
drive TMA tensor copies or `setmaxnreg`, so production Hopper kernels use CUTLASS's
`PipelineTmaAsync` or hand-written `mbarrier` code instead.

### 6.6 Warpgroups and `wgmma`

A warpgroup is four contiguous warps, 128 threads, whose first warp index is a multiple of 4.
`wgmma.mma_async` shapes are `m64nNk16` for FP16/BF16, with N from 8 to 256 in steps of 8. The
A operand comes from registers or from shared memory through a 64-bit matrix descriptor. B
always comes from shared memory through a descriptor. The accumulator lives in the
warpgroup's registers: an m64n256 FP32 accumulator is 64 x 256 = 16384 values over 128
threads, 128 registers per thread. That is why consumers need about 232 registers.

```ptx
wgmma.fence.sync.aligned;                       // order register accesses before wgmma
wgmma.mma_async.sync.aligned.m64n256k16.f32.bf16.bf16
        {d0, ..., d127}, descA, descB, 1, 1, 1, 0, 0;
// ... three more k16 steps for a k64 stage
wgmma.commit_group.sync.aligned;                // close this batch into a group
wgmma.wait_group.sync.aligned 1;                // at most 1 group still in flight
```

The descriptors must match the shared-memory layout TMA wrote, including the swizzle mode.
A 128-byte TMA swizzle needs a 128-byte-swizzle descriptor. A mismatch gives wrong numbers,
not an error. Nobody hand-writes these descriptors in production. CuTe builds them from the
same layout object that built the tensor map.

### 6.7 Clusters, DSMEM and multicast

A cluster is a group of CTAs that the hardware co-schedules on one GPC. The portable maximum is
8 CTAs, and H100 and B200 allow 16 with `cudaFuncAttributeNonPortableClusterSizeAllowed`. CTAs
in a cluster can read, write and run atomics on each other's shared memory (DSMEM), and a TMA
load can multicast one tile into several of them.

```cuda
#include <cooperative_groups.h>
namespace cg = cooperative_groups;

__global__ void __cluster_dims__(2, 1, 1) __launch_bounds__(384, 1)
ws_gemm_mc(const __grid_constant__ CUtensorMap mapA,
           const __grid_constant__ CUtensorMap mapB, int ktiles) {
    auto cluster = cg::this_cluster();
    const unsigned rank = cluster.block_rank();          // 0 or 1
    // ... barrier init as in 6.5, then:
    cluster.sync();       // peers' barriers are initialized before anyone multicasts into them

    // producer, stage s: rank 0 multicasts A to both CTAs, each CTA loads its own B.
    // Each CTA's full[s] still expects the full 32768 bytes: 16384 of A + 16384 of B.
    // empty[s] must now count consumers of BOTH CTAs (2 x 2 = 4 arrivals), because rank 0's
    // multicast overwrites A in rank 1's shared memory too.
    // PTX: cp.async.bulk.tensor.2d.shared::cluster.global.mbarrier::complete_tx::bytes
    //          .multicast::cluster [smemA], [mapA, {x, y}], [full_s], 0b11;

    // ... main loop ...
    cluster.sync();       // no CTA exits while a peer may still write its shared memory
}
```

Multicast cuts the A reads from L2 by the cluster size along N: in a 2x1 cluster, two CTAs need
one A load instead of two. In a 2x2 cluster with A multicast along one axis and B along the
other, L2 reads for both operands halve. The cost is coupling: the empty barrier now gathers
arrivals from consumers in every destination CTA (remote arrives use `shared::cluster`
addresses), so the slowest CTA in the cluster sets the pace for all of them.

### 6.8 Programmatic Dependent Launch inside the kernel

PDL lets kernel B launch while kernel A drains. The stream-level setup is in
[streams_events_and_concurrency](../streams_events_and_concurrency/streams_events_and_concurrency.md).
The kernel-level rule is simple: put everything that does not read A's output before the
wait, and put the trigger for the next kernel as early as correctness allows.

```cuda
__global__ void gemm_b(const __grid_constant__ CUtensorMap mapX,   // X = output of kernel A
                       const __grid_constant__ CUtensorMap mapW, int ktiles) {
    extern __shared__ __align__(1024) unsigned char raw[];
    Smem& sm = *reinterpret_cast<Smem*>(raw);
    if (threadIdx.x == 0) {
        for (int s = 0; s < S; ++s) { mbar_init(&sm.full[s], 1); mbar_init(&sm.empty[s], 2); }
        asm volatile("prefetch.tensormap [%0];" :: "l"(&mapX) : "memory");
        asm volatile("prefetch.tensormap [%0];" :: "l"(&mapW) : "memory");
    }
    __syncthreads();
    // Prologue above overlaps kernel A's tail. Weight tiles (mapW) could also be loaded here.
    cudaGridDependencySynchronize();       // PTX griddepcontrol.wait: A done, writes visible
    cudaTriggerProgrammaticLaunchCompletion();  // griddepcontrol.launch_dependents: next kernel
    // ... main loop reads mapX ...
}
```

`griddepcontrol.wait` waits until every prerequisite grid has completed and its memory
operations are visible. `griddepcontrol.launch_dependents` only allows the dependent grid to be
scheduled. It publishes nothing. DeepGEMM added PDL to its kernels in its 2026-04-16 release.

### 6.9 Blackwell: `tcgen05` and Tensor Memory

The MMA moves out of the register file. Steps for one CTA with `cta_group::1`:

1. One warp allocates Tensor Memory: `tcgen05.alloc.cta_group::1.sync.aligned.shared::cta.b32
   [dst], 512;`. Without `.exclusive`, the column count must be a power of 2 from 32 to 512. The
   TMEM address lands in shared memory for the other warps to read.
2. The warp calls `tcgen05.relinquish_alloc_permit` so other CTAs on the SM know this CTA will
   not allocate again.
3. The load warp runs the same TMA and `full`/`empty` ring as on Hopper.
4. One thread of the MMA warp waits on `full[s]`, issues `tcgen05.mma` for the stage (operands
   from shared-memory descriptors, D in TMEM), then issues `tcgen05.commit` on `empty[s]`. The
   commit arrives on the barrier when those MMAs finish reading shared memory, so the MMA
   thread never blocks on its own math.
5. After the last k-tile of an output tile, the MMA thread commits to an `acc_full` barrier.
6. The epilogue warpgroup waits on `acc_full`, and each of its four warps runs `tcgen05.ld` on
   its 32 lanes, converts, and writes the result through shared memory and a TMA store. Then
   it arrives on `acc_empty` so the MMA warp can reuse that TMEM buffer.
7. Before exit, the allocating warp frees the columns with `tcgen05.dealloc`. All Tensor Memory
   a kernel allocates must be freed before the kernel exits.

With `cta_group::2`, one thread in a CTA pair issues an MMA that uses the Tensor Memory of both
CTAs, so one instruction covers a tile that spans two SMs. All `tcgen05` instructions in a
kernel must use the same `cta_group` value. TMA loads also take `.cta_group::2`: the
`mbarrier` signal can then go to the peer CTA of the pair, so one barrier tracks the bytes that
land in both CTAs.

Register pressure changes completely. On Hopper the consumer warpgroups hold the accumulator
and need 232 registers. On Blackwell the accumulator sits in TMEM, the MMA warp needs a few
registers for descriptors and loop counters, and the epilogue holds only the slice it is
converting.

Triton exposes warp specialization as a loop flag. The Triton docs state it works only on
Blackwell and only on simple matmul loops:

```python
for k in tl.range(0, K, BK, num_stages=3, warp_specialize=True):
    acc = tl.dot(a.load([pid_m * BM, k]), b.load([k, pid_n * BN]), acc)
```

---

## 7. Real-World Examples

**CUTLASS Hopper GEMM.** CUTLASS's sm_90 kernels ship three warp-specialized designs. The basic
one has one producer warpgroup and consumers. The persistent cooperative kernel puts two
consumer warpgroups on one output tile, split along M, to allow larger tiles at lower
per-warpgroup register pressure. The persistent ping-pong kernel gives the two consumers
different output tiles, so one consumer's epilogue overlaps the other's MMA, and the producer
fills their buffers in turn through an ordered sequence barrier. The cooperative kernel sets
`LoadRegisterRequirement = 40` and `MmaRegisterRequirement = 232` (24 and 240 under heavy
register pressure).

**CUTLASS Blackwell GEMM.** The sm_100 warp-specialized kernel assigns warp categories: one MMA
warp, one scheduler warp, one mainloop-load warp, one epilogue-load warp, and the epilogue
warps. One warp of 32 threads is enough to drive the Tensor Cores because `tcgen05.mma` has
single-thread issue semantics. CUTLASS's SM120 (RTX 50) builders, by contrast, require a
1x1x1 cluster and state there is no multicast on that architecture. They use pingpong (two
groups of 4 MMA warps) and cooperative (one group of 8) schedules like Hopper.

**FlashAttention-3 (Hopper).** The paper's two main techniques are this module: warp
specialization with TMA producers and `wgmma` consumers, and ping-pong scheduling, where two
warpgroups alternate so one runs softmax while the other runs GEMMs. The motivation is in the
H100 numbers it quotes: 989 TFLOPS of FP16 matmul against 3.9 TFLOPS for special functions such
as `exp`. The arXiv v2 abstract reports up to 740 TFLOPS in FP16 (75% utilization) and close to
1.2 PFLOPS in FP8. The ping-pong ablation lifts FP16 forward throughput from about 570 TFLOPS
to 620-640 TFLOPS at head dimension 128 and sequence length 8192.

**FlashAttention-4 (Blackwell).** Written in the CuTe DSL with 2-CTA MMA, Tensor Memory
accumulators and warpgroup ping-pong. The lineage is in
[build_a_flash_attention_kernel](../case_studies/build_a_flash_attention_kernel.md).

**DeepGEMM (DeepSeek).** FP8 GEMMs for DeepSeek-V3 class models, on SM90 and SM100. Its README
reports up to 1550 TFLOPS on H800 (2025-04-18 news entry). The 2026-04-16 release added PDL, and
the SM90 path supports only the NT layout while SM100 supports all four layouts.

**cuBLAS and PDL.** CUDA 13.0 Update 2 through 13.3 Update 1 list a known write-after-read
hazard when a preceding PDL kernel produces device-side `alpha`/`beta`. It is the PDL rule of
§6.8 broken inside a vendor library.

---

## 8. Tradeoffs

### Copy mechanism

| | Plain loads | `cp.async` | TMA | TMA multicast |
|---|---|---|---|---|
| Min arch | any | sm_80 | sm_90 | sm_90 + cluster |
| Instructions per 32 KB stage | 2048 loads + 2048 stores (16 B each) | 2048 | 2 | 2 per cluster for the shared operand |
| Registers for data in flight | yes | no | no | no |
| Address math and bounds | per thread | per thread | hardware, tensor map | hardware |
| Swizzle | manual XOR | manual XOR | hardware, 32/64/128 B | hardware |
| Setup cost | none | none | host `cuTensorMapEncodeTiled`, alignment rules | cluster launch plus cross-CTA barriers |
| Irregular gathers | easy | easy | hard (box shapes; `tile::gather4` on newer targets) | hard |

### Schedule

| | Multistage, all warps copy | Warp-specialized cooperative | Warp-specialized ping-pong |
|---|---|---|---|
| Copy and MMA overlap | inside each warp's instruction stream | across warpgroups | across warpgroups |
| Epilogue overlap | none | none (both consumers finish together) | one consumer's epilogue hides behind the other's MMA |
| Tile per consumer | n/a | half of a large tile | a full tile each |
| Best fit | Ampere, small problems | large K, compute-bound tiles | epilogue-heavy GEMMs, attention softmax |

### Cluster size

| Cluster | L2 reads saved by multicast | Cost |
|---------|-----------------------------|------|
| 1x1 | none | no coupling |
| 2x1 | A reads halved | 2 CTAs must co-schedule on one GPC, slowest CTA sets the pace |
| 2x2 | A and B reads halved | 4 CTAs co-scheduled, empty barriers gather 4 CTAs' arrivals |
| 16 (non-portable) | most | opt-in attribute, may fail on other SKUs, can lower active blocks per GPU |

---

## 9. When to Use / When NOT to Use

**Use asynchronous copies and warp specialization when:**

- The kernel is a GEMM, convolution or attention mainloop on Hopper or Blackwell, and the
  Tensor Cores idle while waiting for operands.
- Tiles are regular boxes that a tensor map can describe.
- Several CTAs read the same operand tile, so multicast saves L2 bandwidth.
- A chain of short kernels has visible gaps between them (PDL).
- You build through CUTLASS, CuTe DSL or Triton, which generate the barrier protocol for you.

**Do NOT reach for them when:**

- The kernel is elementwise or a reduction with no data reuse. It is HBM-bound, and plain
  vectorized loads already saturate bandwidth. See
  [memory_coalescing_and_access_patterns](../memory_coalescing_and_access_patterns/memory_coalescing_and_access_patterns.md).
- The target includes pre-Hopper GPUs and you cannot ship two code paths. Stay with `cp.async`
  or `cuda::pipeline`, which run from sm_80.
- The access pattern is a pointer chase or a scattered gather that no box describes.
- The code must run on sm_120 consumer Blackwell with `tcgen05` assumptions. That target has no
  `tcgen05`, and CUTLASS uses 1x1x1 clusters there.
- A library kernel (cuBLAS, cuBLASLt, cuDNN) already covers the shape. Writing your own
  warp-specialized GEMM is weeks of work for a few percent.

---

## 10. Common Pitfalls

**1. Producer waits on the empty barrier with parity 0 on its first lap.** Every barrier starts
in phase 0, incomplete. A producer that waits for "phase 0 of empty[s] complete" waits for
consumers who are waiting for the producer. The kernel hangs on the first stage, with every
warp spinning in `try_wait`.

```cuda
// BROKEN: deadlock on the first lap
mbar_wait(&sm.empty[s], (k / S) & 1);        // k < S: waits for phase 0, nobody will complete it

// FIX: the producer starts one phase ahead. Parity 1 names the phase before phase 0,
// which try_wait.parity treats as complete, so the first S waits pass at once.
mbar_wait(&sm.empty[s], ((k / S) & 1) ^ 1);
```

CUTLASS encodes this in its pipeline state: the producer start state has phase 1.

**2. `expect_tx` does not match the bytes TMA delivers.** A kernel computed the expected bytes
for an edge tile from the valid rows only. TMA writes the full box, zero-filling the
out-of-bounds part, and performs complete-tx for the full box. The tx-count then ends below zero,
so the phase never completes and the consumers spin forever.

```cuda
// BROKEN: residue-sized expectation on edge tiles
uint32_t rows = min(128, M - tile_m * 128);
mbar_arrive_expect_tx(&sm.full[s], rows * 64 * 2 + 64 * 128 * 2);

// FIX: always expect the full box bytes. OOB rows arrive as zeros.
mbar_arrive_expect_tx(&sm.full[s], 128 * 64 * 2 + 64 * 128 * 2);   // 32768
```

**3. TMA store reads shared memory before thread writes are visible to the async proxy.**
Threads write the epilogue tile with ordinary stores (generic proxy), then one thread issues a
TMA store (async proxy). Without a proxy fence, TMA can read stale bytes. The Programming
Guide's TMA example puts `fence.proxy.async` on the shared space, then `__syncthreads()`, then
the store. Before the tile buffer is overwritten, the storing thread must also call
`cp.async.bulk.commit_group` and `cp.async.bulk.wait_group.read 0`.

**4. A cluster CTA exits while a peer still uses its shared memory.** DSMEM and multicast
targets belong to the CTA that owns them. If rank 1 finishes its last stage and exits while rank
0's multicast or a remote `mbarrier` arrive still targets rank 1's shared memory, the behavior
is undefined. Every cluster kernel that touches peer shared memory ends with `cluster.sync()`.

**5. Consumer releases a stage while `wgmma` still reads it.** `wgmma.mma_async` returns at
once. A consumer that arrives on `empty[s]` right after issuing the MMA lets the producer's TMA
overwrite operands the Tensor Cores have not read yet. The result is silently wrong numbers,
worse under load. Release stage k-1 only after `wgmma.wait_group 1` (or 0) returns.

<!-- clip stage-refilled-while-still-read -->

**6. Skipping `cp.async.commit_group` in tail iterations.** See §6.1. `wait_group N` counts
groups. Skip the empty commits and the last N tiles are read before they land. It passes when
`ktiles` is a multiple of the stage count and fails on other shapes.

**7. Two CTAs on one SM each allocate 512 TMEM columns.** `tcgen05.alloc` blocks until columns
are free. A second CTA resident on the same SM waits until the first deallocates, so the two
run in series, and if the first waits on the second (for example through a cluster barrier),
both hang. Size the allocation to fit the CTAs per SM you expect, call
`tcgen05.relinquish_alloc_permit` after allocating, and always `tcgen05.dealloc` before exit.

**8. Building for sm_90 or sm_100 instead of sm_90a or sm_100a.** `wgmma`, `setmaxnreg` and
`tcgen05` exist only on the architecture-specific targets. Libraries fall back to slower paths,
and hand-written PTX fails to assemble. The details are in
[tensor_cores_and_mixed_precision](../tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md).

**9. Tensor map passed by pointer and edited on the device without a fence.** A kernel patched
the global address of a tensor map in global memory for each MoE expert, then used it at once.
TMA reads tensor maps through the tensormap proxy. A device-side edit needs
`fence.proxy.tensormap::generic.release` by the writer and the matching acquire before use.
The simple fix for a static map is the recommended one: pass it as a `const __grid_constant__`
parameter.

**10. `setmaxnreg` executed by part of a warpgroup.** The instruction must run in all four
warps of a warpgroup with the same immediate (24 to 256, a multiple of 8). Placing it inside a
branch on `threadIdx.x == 0` is undefined behavior. Also, `setmaxnreg.inc` blocks until the CTA
pool has enough registers, so the producer must run its `.dec` first or the consumers wait.

**11. Consumer parity that never advances.** A consumer kept its parity in a local that it set
to 0 once and never updated. The first lap ran correctly. From the second lap on,
`try_wait.parity 0` asked about a phase that had already completed, returned at once, and the
consumer read the previous lap's tile. Nothing hung and `compute-sanitizer` reported nothing:
the kernel produced plausible, wrong numbers that looked like a precision bug.

<!-- clip stuck-parity-reads-last-lap -->

```cuda
// BROKEN: parity fixed at 0 for the whole loop
uint32_t parity = 0;
for (int k = 0; k < ktiles; ++k) {
    int s = k % S;
    mbar_wait(&sm.full[s], parity);              // laps 2+: returns at once, stale tile
    consume(sm.tile[s]);
}

// FIX: derive the parity from the loop counter every iteration
for (int k = 0; k < ktiles; ++k) {
    int s = k % S;
    mbar_wait(&sm.full[s], (k / S) & 1);         // flips once per lap of the ring
    consume(sm.tile[s]);
}
```

---

## 11. Technologies & Tools

| Tool / API | What it is | Notes |
|------------|-----------|-------|
| `cp.async` / pipeline_memcpy_async | per-thread async global-to-shared copy | sm_80+; 4/8/16 B; `.cg` only 16 B |
| `cuda::pipeline` / `cuda::memcpy_async` | stage queue with producer and consumer roles | unified or partitioned; `pipeline_shared_state<scope, stages>` |
| `cuda::barrier`, `cuda::device::barrier_arrive_tx` | C++ wrapper over `mbarrier` with tx support | simple TMA kernels |
| `cuda::ptx` (libcu++) | one-to-one PTX wrappers | `cp_async_bulk_tensor`, `fence_proxy_async`, `cp_async_bulk_commit_group` |
| `cuTensorMapEncodeTiled` / `cuTensorMapEncodeIm2col` (driver API) | encode a `CUtensorMap` | 16 B address and stride alignment; `boxDim` 1-256 |
| `cooperative_groups::this_cluster()` | cluster rank, `map_shared_rank`, `sync` | DSMEM access |
| `__cluster_dims__`, `cudaLaunchAttributeClusterDimension` | set cluster shape | `cudaOccupancyMaxActiveClusters` checks feasibility |
| `cudaLaunchAttributeProgrammaticStreamSerialization` | enable PDL on a launch | kernel side: `cudaGridDependencySynchronize`, `cudaTriggerProgrammaticLaunchCompletion` |
| CUTLASS / CuTe | `PipelineTmaAsync`, `KernelTmaWarpSpecialized{,Cooperative,Pingpong}`, SM100 kernels | production GEMM, the reference implementation of every protocol here |
| CuTe DSL | Python DSL over CuTe | FlashAttention-4 is written in it; public beta per the CUTLASS 4.8.0 notes |
| OpenAI Triton (3.9.0) | `tl.make_tensor_descriptor`, `tl.range(num_stages, warp_specialize)` | warp specialization on Blackwell matmul loops only |
| Nsight Compute | per-kernel stall reasons | long-scoreboard and barrier stalls show a starved consumer; see [profiling_and_performance_analysis](../profiling_and_performance_analysis/profiling_and_performance_analysis.md) |
| `compute-sanitizer --tool racecheck` / `synccheck` | shared-memory race and barrier misuse detection | run on small shapes before tuning |

---

## 12. Interview Questions with Answers

**Q: Why does the producer in a warp-specialized pipeline wait on the empty barrier with the opposite parity from the consumer?**
**Short:** Every mbarrier starts in an incomplete phase 0, so the producer starts one phase ahead: parity 1 names the phase before phase 0, which counts as complete, and its first lap does not block.

Every `mbarrier` begins in phase 0, and phase 0 of `empty[s]` completes only when consumers release stage s. A producer that waits for parity 0 on its first lap waits for consumers that are waiting for it, and the kernel deadlocks on the first stage. `try_wait.parity` reports on the current phase or the one before it, and the phase before phase 0 has parity 1 and counts as complete. So the producer waits on `((k / S) & 1) ^ 1` and the consumer on `(k / S) & 1`. CUTLASS encodes this as a producer start state with phase 1. If a new pipeline hangs on its first iteration, check this parity before anything else.

**Q: What happens if the bytes passed to expect_tx differ from the bytes TMA delivers?**
**Short:** The phase completes too early with a partial tile, or never completes and the kernel hangs, because a phase needs pending arrivals and tx-count both at zero.

An `mbarrier` phase completes when the pending arrival count and the tx-count both reach zero. `expect_tx` raises the tx-count by the announced bytes, and each TMA completion lowers it by the bytes copied. If the announcement is too large, tx never reaches zero and the consumers spin forever. If it is too small, tx ends negative and the phase never completes either. The exception is a count that equals the bytes of the first copy to land, for example A announced without B: tx is zero while B is in flight, and consumers read a partial tile. The classic cause is an edge tile: TMA zero-fills out-of-bounds elements and counts the full box, so the producer must announce the full box size for every tile. Compute the byte count from the box shape, never from the valid residue.

**Q: Why does a warp-specialized pipeline need two barriers per stage instead of one?**
**Short:** There are two hazards per stage: consumers must not read before the data lands (full barrier), and the producer must not overwrite before consumers finish (empty barrier).

A single barrier can order only one direction. The full barrier is signaled by the producer's `arrive.expect_tx` plus the TMA bytes, and consumers wait on it before reading. The empty barrier is signaled by each consumer warpgroup after its MMAs have finished reading the stage, and the producer waits on it before issuing the next TMA into that buffer. Without the empty barrier, a fast producer laps the consumers and overwrites operands in use. The Programming Guide's `cuda::barrier` producer-consumer example uses the same two-barriers-per-buffer pattern, called `ready` and `filled`.

**Q: What exactly does cp.async.wait_group N wait for?**
**Short:** It blocks the calling thread until at most N of its own most recent cp.async groups are pending, which says nothing about copies issued by other threads.

`cp.async.commit_group` packs the thread's uncommitted copies into a group, and `wait_group N` returns when only the N newest groups may still be pending and all older groups are complete. It is per thread: a tile copied by 128 threads is ready only after every thread's wait returns, so a `__syncthreads()` must follow before threads read each other's bytes. With S stages and S-1 loads in flight, the wait is `wait_group S-2`. Commit a group in every loop iteration even when there is nothing to copy, because an empty group is trivially complete and keeps the count aligned. Skipping tail commits makes the last tiles race.

**Q: Why must threads issue fence.proxy.async before a TMA store reads shared memory they wrote?**
**Short:** Thread stores go through the generic proxy and TMA reads through the async proxy, and only a proxy fence orders the two, so without it TMA can store stale bytes.

The GPU memory model treats TMA as a separate proxy. A `__syncthreads()` orders generic-proxy accesses between threads but does not make those writes visible to the async proxy. The Programming Guide's TMA example writes shared memory, calls `fence.proxy.async` on the shared space, then `__syncthreads()`, then has one thread issue the TMA store. After the store, that thread commits a bulk async-group and waits on `wait_group.read 0` before the buffer is reused. The missing fence produces rare stale tiles that pass small tests, so add it to every epilogue that stores through TMA.

**Q: How do mbarrier phases and parity let one barrier serve an entire main loop?**
**Short:** Each completed phase flips a phase bit and resets the arrival count, and waiters pass the parity of the phase they need, so the same barrier is reused once per lap of the ring.

When pending arrivals and tx-count both reach zero, the barrier atomically moves to the next phase and reloads the pending count with the expected count. `try_wait.parity P` returns true if the phase with parity P (the current or immediately preceding one) has completed. One bit is enough because the ring protocol keeps every waiter within one phase: the producer cannot complete the next phase of `full[s]` until consumers release the current one through `empty[s]`. The waiter must track its parity for the whole loop, typically as `(k / S) & 1`. A barrier is 8 bytes, so a 6-stage ring costs 96 bytes for both barrier arrays.

**Q: What is the Tensor Memory Accelerator, and how does it differ from cp.async?**
**Short:** TMA is a per-SM copy engine that moves a whole 1D to 5D tile described by a tensor map from one thread's instruction, while cp.async needs every thread to copy 4 to 16 bytes.

With `cp.async`, a 32 KB stage takes 2048 16-byte instructions, 16 per thread at 128 threads, plus address math and bounds checks in each thread. With TMA, one thread issues one `cp.async.bulk.tensor` per operand, and the unit does address generation, out-of-bounds zero-fill and 32, 64 or 128-byte swizzle. Completion is reported in bytes on an `mbarrier`, not through per-thread groups. TMA needs a `CUtensorMap` encoded on the host with 16-byte aligned addresses and strides and box dimensions of at most 256. Use TMA for regular tiles on sm_90 and later, and keep `cp.async` for gathers that no box describes.

**Q: What does TMA multicast save, and what does it cost?**
**Short:** One TMA load writes a tile into the shared memory of several CTAs in a cluster, cutting L2 reads for shared operands, at the cost of coupling those CTAs through cross-CTA barriers.

The PTX form adds `.multicast::cluster` and a 16-bit `ctaMask`, one bit per destination `%cluster_ctarank`, and the data lands at the same shared-memory offset in each CTA. In a 2x1 cluster whose CTAs share the A tile, A reads from L2 halve; in 2x2 with A and B multicast along different axes, both halve. Each destination CTA's full barrier still expects the full stage bytes. The empty barrier of the issuing CTA must gather arrivals from consumers in every destination, because the multicast overwrites their buffers too. The slowest CTA then sets the pace, so multicast pays when L2 bandwidth, not skew, is the limit.

**Q: What is warp specialization, and why did Hopper make it the standard GEMM design?**
**Short:** Warp specialization gives warps fixed jobs, one producer issuing TMA and consumer warpgroups issuing MMAs, so copy and math overlap across warps instead of inside each warp's instruction stream.

On Ampere every warp both copied with `cp.async` and computed, so copy issue slots and registers competed with math in the same warp. Hopper made the copy a single TMA instruction and the MMA an asynchronous warpgroup instruction, so one producer thread can keep a stage ring full while consumer warpgroups do only MMA. The roles also need different register budgets, which `setmaxnreg` provides. CUTLASS's `KernelTmaWarpSpecialized*` kernels, FlashAttention-3 and DeepGEMM all use this split. On Blackwell the split goes further, with a single MMA warp and separate load, scheduler and epilogue warps.

**Q: Why do Hopper warp-specialized kernels call setmaxnreg, and what numbers do they use?**
**Short:** The producer needs few registers and the consumers hold large accumulators, so the producer drops to 40 registers per thread and consumers rise to 232, the split CUTLASS's cooperative kernel uses.

`__launch_bounds__(384, 1)` gives each of 384 threads about 170 registers from the 65536-register file. An m64n256 FP32 `wgmma` accumulator alone takes 128 registers per consumer thread, and a producer issuing TMA needs a few dozen. After `setmaxnreg.dec 40` in the producer warpgroup and `setmaxnreg.inc 232` in two consumer warpgroups, the total is 128 x 40 + 256 x 232 = 64512, which fits. The immediate must be 24 to 256 and a multiple of 8, all four warps of a warpgroup must execute it, and `.inc` blocks until the CTA pool has the registers. CUTLASS drops to 24 and 240 under heavy register pressure. Without `setmaxnreg`, the single `__launch_bounds__` figure caps every warpgroup at the same ceiling whatever its role, and CUTLASS's warpgroup register helpers wrap the instruction so most kernels never write it by hand.

**Q: How do the CUTLASS cooperative and ping-pong schedules differ?**
**Short:** Cooperative puts two consumer warpgroups on one output tile split along M, while ping-pong gives them different tiles so one consumer's epilogue overlaps the other's MMA.

Both use one producer warpgroup and two consumer warpgroups in a persistent kernel driven by a tile scheduler. In cooperative, the consumers split a large tile, which halves per-warpgroup register pressure and allows bigger tiles, but both reach the epilogue together and the Tensor Cores idle during it. In ping-pong, the producer fills the two consumers' buffers in turn through an ordered sequence barrier, and while one consumer runs its epilogue the other runs MMA. FlashAttention-3 uses the same ping-pong idea to hide softmax behind GEMMs. Pick ping-pong when the epilogue or the non-MMA work is a large share of each tile.

**Q: What is a warpgroup, and how does the wgmma completion model work?**
**Short:** A warpgroup is four contiguous warps (128 threads) that issue one asynchronous MMA together, and completion is tracked with wgmma.commit_group and wgmma.wait_group N.

`wgmma.mma_async` shapes are `m64nNk16` for FP16 and BF16, with N from 8 to 256 in steps of 8, A from registers or a shared-memory descriptor, B from a descriptor, and the accumulator in registers. The sequence is `wgmma.fence` (order earlier register accesses), one or more `mma_async`, `wgmma.commit_group`, then `wgmma.wait_group N` before the accumulator is read or the operand stage is released. Keeping one group in flight (`wait_group 1`) overlaps consecutive stages. `wgmma` exists only on sm_90a: Blackwell replaces it with `tcgen05.mma`. The descriptor swizzle must match the TMA swizzle, or results are wrong with no error.

**Q: Why must every CTA in a cluster sync before exiting when the kernel uses DSMEM or multicast?**
**Short:** A CTA's shared memory disappears when it exits, so a peer that still writes to it or arrives on its barriers causes undefined behavior, and a final cluster.sync() keeps all CTAs alive until those accesses finish.

Distributed shared memory lets CTAs in a cluster read, write and run atomics on each other's shared memory, and multicast TMA writes into peers. If one CTA finishes its last tile early and exits, a peer's remote `mbarrier` arrive or a multicast still in flight targets memory that no longer belongs to a live CTA. A `cluster.sync()` (PTX `barrier.cluster.arrive` and `wait`) at the end prevents this. A `cluster.sync()` is also needed after barrier initialization so no CTA multicasts into a peer whose barriers are not ready. Treat both syncs as mandatory boilerplate for cluster kernels.

**Q: What is Tensor Memory on Blackwell, and how do threads read the accumulator out of it?**
**Short:** Tensor Memory is a per-CTA on-chip space of 128 lanes by 512 32-bit columns (256 KB) that holds tcgen05 accumulators, and threads read it with tcgen05.ld, each warp reaching only its 32 lanes.

One warp allocates columns with `tcgen05.alloc`, a power of 2 from 32 to 512 without `.exclusive`, and every allocation must be freed with `tcgen05.dealloc` before the kernel exits. `tcgen05.mma` writes D there, so the accumulator no longer occupies the register file. To read it, a warpgroup runs `tcgen05.ld`: warp 0 of the warpgroup reaches lanes 0-31, warp 1 lanes 32-63, and so on, so draining 128 rows takes all four warps. A 128x256 FP32 accumulator uses 256 columns, so two buffers fit and the epilogue of one tile can overlap the MMA of the next. Rubin raises exclusive allocations to 576 columns.

**Q: How do warp roles change from Hopper to Blackwell?**
**Short:** Hopper uses a producer warpgroup and register-heavy consumer warpgroups issuing wgmma, while Blackwell uses one MMA warp whose single thread issues tcgen05.mma, plus load, scheduler and epilogue warps.

On Hopper the consumer warpgroups both issue the MMA and hold the accumulator, so they need about 232 registers each and also run the epilogue. On Blackwell, `tcgen05.mma` has single-thread issue semantics and writes Tensor Memory, so one MMA warp drives the Tensor Cores and signals completion through `tcgen05.commit` on an `mbarrier`. CUTLASS's sm_100 kernel defines warp categories MMA, Sched, MainloopLoad, EpilogueLoad and Epilogue. The epilogue warpgroup drains TMEM with `tcgen05.ld` while the MMA warp fills the other accumulator buffer. Kernel design shifts from register budgeting to TMEM column budgeting.

**Q: What does cta_group::2 do in a tcgen05 kernel?**
**Short:** It makes one thread in a CTA pair issue an MMA that uses the Tensor Memory of both CTAs, so one instruction covers a tile that spans two SMs.

With `.cta_group::1`, an MMA uses the issuing CTA's Tensor Memory only. With `.cta_group::2`, it uses the TMEM of the issuing CTA and its peer CTA in the cluster, and the peer must still be running. Allocation also becomes collective: one warp in each CTA of the pair runs `tcgen05.alloc` and `tcgen05.dealloc`, and the first may block until the second arrives. Every `tcgen05` instruction in a kernel must use the same `cta_group` value. TMA loads with `.cta_group::2` can send their `mbarrier` signal to the peer CTA, so one barrier tracks the bytes for both CTAs. CUTLASS's 2-SM kernels and FlashAttention-4 use this form for their largest tiles, so read their pipelines before writing one.

**Q: How many pipeline stages does a TMA GEMM mainloop need?**
**Short:** Enough stages in flight to cover memory latency at the MMA rate: on H100 a 128x128x64 BF16 stage takes about 0.28 us of MMA, so a 1 us latency needs about 4 stages in flight.

Apply Little's law per SM. The stage holds 32 KB (16 KB of A and 16 KB of B) and 2.1 MFLOP of MMA. At 989 TFLOPS over 132 SMs, an SM runs 7.5 TFLOPS, so one stage takes about 0.28 us. Covering an assumed 1 us loaded latency takes 1 / 0.28 = 3.6, rounded to 4 stages in flight plus the one being consumed. Five stages use 160 KB of the 227 KB per block, which leaves room for an epilogue buffer. More stages add nothing once latency is covered and take shared memory from a larger tile, so tune stage count and tile size together.

**Q: When should you use cuda::pipeline instead of hand-written mbarrier code?**
**Short:** Use cuda::pipeline for portable sm_80+ multi-stage memcpy_async pipelines, and use mbarrier code or CUTLASS when you need TMA tensor copies, expect_tx byte accounting, multicast or setmaxnreg.

`cuda::pipeline` exposes `producer_acquire`, `producer_commit`, `consumer_wait` and `consumer_release`, and hides the stage barriers and parity tracking. A unified pipeline has each thread produce and consume. A partitioned pipeline, built with `cuda::make_pipeline(group, &shared_state, role)`, gives producer and consumer roles fixed for its lifetime. It tracks `cuda::memcpy_async` copies, which run on Ampere as well as Hopper. It does not issue tensor-map TMA, announce transaction bytes, multicast, or rebalance registers, so production Hopper and Blackwell GEMMs use CUTLASS's `PipelineTmaAsync` or raw `mbarrier` code. Start with `cuda::pipeline` and drop down only when a profile shows the need.

**Q: What should a kernel do before griddepcontrol.wait under Programmatic Dependent Launch?**
**Short:** Only work that does not read the previous kernel's output, such as barrier init, tensor-map prefetch and loads of weights, because the wait is the point where that output becomes visible.

`griddepcontrol.wait` (`cudaGridDependencySynchronize()`) waits until every prerequisite grid has completed and its writes are visible. `griddepcontrol.launch_dependents` (`cudaTriggerProgrammaticLaunchCompletion()`) only lets the next grid be scheduled and publishes nothing. So the prologue before the wait holds `mbarrier` init, `prefetch.tensormap`, shared-memory setup and TMA loads of tensors the previous kernel did not write. A read of the previous kernel's output before the wait is a race that passes light tests. PDL needs compute capability 9.0 or later, and DeepGEMM added it to its kernels in 2026.

**Q: Why is a CUtensorMap passed as a const __grid_constant__ kernel parameter?**
**Short:** It is the Programming Guide's recommended path: the 128-byte map stays in parameter space with a stable address TMA can read, with no copy into global memory and no proxy fence.

A tensor map is a 128-byte opaque descriptor that TMA reads through the tensormap proxy. The alternatives are copying it to `__constant__` memory with `cudaMemcpyToSymbol` or reading it from global memory. A map edited in global memory on the device needs a `fence.proxy.tensormap::generic` release by the writer and an acquire before use, or TMA may read the old descriptor. `__grid_constant__` also forbids writes to the parameter, so taking its address gives the parameter's own address, not a local copy, and that address stays valid for TMA. Use per-launch `__grid_constant__` maps unless you patch descriptors on the device, as grouped MoE GEMMs do.

**Q: Which of these features work on sm_120 consumer Blackwell (RTX 50)?**
**Short:** TMA and warp-specialized schedules work, but sm_120 is not a tcgen05 target, so there is no Tensor Memory, and CUTLASS's SM120 builders require a 1x1x1 cluster with no multicast.

The PTX ISA lists `tcgen05` targets as sm_100a, sm_103a, sm_107a and sm_110a and their families, and sm_120 is not among them. CUTLASS's SM120 GEMMs keep the Hopper-style split, a pingpong schedule with two groups of 4 MMA warps or a cooperative one with 8, and assert that the cluster shape is 1 with the message that there is no multicast on that architecture. Kernels that assume TMEM, `cta_group::2` or multicast need a separate code path for RTX 50. Treat compute capability 10.x and 12.x as different targets, not as one Blackwell.

**Q: How does Triton expose asynchronous copies and warp specialization?**
**Short:** Triton pipelines loop loads into num_stages stages, uses TMA through tl.make_tensor_descriptor, and offers warp_specialize=True on tl.range, which its docs limit to simple matmul loops on Blackwell.

`tl.range(start, end, step, num_stages=N)` asks the compiler to keep N iterations in flight, which lowers to `cp.async` on Ampere and asynchronous copies on newer GPUs. `tl.make_tensor_descriptor(base, shape, strides, block_shape)` builds a TMA descriptor when the GPU has TMA, with a 16-byte aligned base and 16-byte multiple leading strides, and device-side descriptors need `triton.set_allocator` for scratch memory. `warp_specialize=True` partitions memory, MMA and vector work into separate warp groups and raises the kernel's warp count. When Triton's generated schedule falls short, the next step is CuTe DSL or CUTLASS, where you write the roles yourself.

---

## 13. Best Practices

- **Start from CUTLASS or CuTe DSL.** Their pipeline classes encode the parity, byte-count and
  release rules that this module lists as pitfalls. Read `PipelineTmaAsync` before you write
  your own.
- **Derive parity from the loop counter.** Use `stage = k % S` and `parity = (k / S) & 1`, with
  `^ 1` on the producer's empty wait. Do not keep a separate phase variable that can drift.
- **Compute `expect_tx` from the box shape.** One `constexpr` for stage bytes, used by both the
  tensor map's `boxDim` and the `expect_tx` call.
- **Release a stage only after the MMA that read it has completed.** `wgmma.wait_group` on
  Hopper, `tcgen05.commit` on the empty barrier on Blackwell.
- **Fence across proxies.** `fence.proxy.async` before a TMA store of thread-written shared
  memory, `fence.mbarrier_init.release.cluster` after barrier init in cluster kernels.
- **Bracket cluster kernels with `cluster.sync()`** after barrier init and before exit.
- **Size stages with Little's law,** then trade stages against tile size within the 227 KB
  per-block shared-memory limit on Hopper.
- **Build for the `a` or `f` target** (`sm_90a`, `sm_100a`, `sm_100f`) and keep a portable path
  for other GPUs.
- **Debug on small shapes with a timeout.** A protocol bug hangs the GPU. Run
  `compute-sanitizer --tool synccheck` and `racecheck` first, and add a bounded spin count in a
  debug build of `mbar_wait` that traps with the stage and parity.
- **Use PDL on chains of short kernels.** Put init and prefetch before
  `cudaGridDependencySynchronize()`, never reads of the previous kernel's output.

---

## 14. Case Study

**Scenario.** A team ports its FP16 GEMM from an Ampere-style multistage `cp.async` kernel to a
Hopper warp-specialized TMA kernel for an H100 SXM inference server. The output tile is 128 x 128,
the K tile is 64, and the main shapes have K = 4096, so each output tile runs 64 k-tiles. The
team wants the producer to stay out of the consumers' way and to free registers for a larger
accumulator.

**Issue budget, before and after.** The Ampere kernel, run on Hopper, uses 128 threads. Each 32
KB stage takes 2048 `cp.async` instructions of 16 bytes, which is 16 per thread, each with its
own address math, for 64 k-tiles per output tile: 1024 copy instructions per thread per tile,
issued from the same warps that issue the MMAs. The TMA producer issues 2 instructions per stage
from one thread, 128 per output tile. Registers move the same way: with `setmaxnreg` 40/232 the
consumers can hold an m64n256 FP32 accumulator (128 registers per thread) with room for
addresses and epilogue math.

**First version, which hangs on some shapes.** The kernel ran correctly on M = 4096 and hung on
M = 4000. The producer computed the bytes of each A tile from the valid rows:

```cuda
// BROKEN: edge tiles announce fewer bytes than TMA delivers
const uint32_t rows   = min(128, M - (int)blockIdx.y * 128);   // 4000 - 31*128 = 32 rows
const uint32_t bytesA = rows * 64 * sizeof(__half);            // 4096 instead of 16384
mbar_arrive_expect_tx(&sm.full[s], bytesA + 64 * 128 * sizeof(__half));
cuda::ptx::cp_async_bulk_tensor(cuda::ptx::space_shared, cuda::ptx::space_global,
                                sm.A[s], &mapA, ca, &sm.full[s]);  // writes 128 rows, 96 of them zero
```

On the last row band, TMA wrote the full 128-row box (rows 4000 to 4095 zero-filled) and
performed complete-tx for 16384 bytes of A. The barrier expected 4096 + 16384 = 20480 bytes and
received 32768. The first completion of 16384 left 4096 and the second one left -12288. The
tx-count was never zero, so the phase never completed. Every warp in the last row band spun in `try_wait`, and the launch timed out.

```cuda
// FIX: the box is always full, so the byte count is a constant
constexpr uint32_t STAGE_BYTES = (128 * 64 + 64 * 128) * sizeof(__half);   // 32768
static_assert(STAGE_BYTES == sizeof(Smem::A[0]) + sizeof(Smem::B[0]));
mbar_arrive_expect_tx(&sm.full[s], STAGE_BYTES);
```

The zero rows are harmless: they produce zero products in output rows the epilogue masks. The
same change removed a runtime `min` from the producer loop.

**Second bug, found by `racecheck` on the fixed kernel.** The consumers arrived on `empty[s]`
straight after issuing `wgmma.mma_async` for stage s. Most runs matched the reference, but under
load about one output tile in several thousand differed in the last bits. The arrive let the
producer overwrite stage s while the Tensor Cores still read it. The fix kept one `wgmma` group
in flight and released stage k-1 after `wgmma.wait_group 1` returned for stage k.

**Third step: multicast.** Moving to a 2x1 cluster with A multicast halved the A reads from L2:
two CTAs in the same row band now share one A load per stage. The empty barrier of the issuing
CTA went from 2 to 4 expected arrivals, one per consumer warpgroup in both CTAs, and the kernel
gained `cluster.sync()` after barrier init and before exit.

**Results the team checked, and how.**

| Check | Method | Outcome |
|-------|--------|---------|
| Correctness on edge shapes | M, N, K sweeps that are not multiples of 128 and 64, compared to cuBLAS | passes after the byte-count fix |
| Races | `compute-sanitizer --tool racecheck` on a 512 x 512 x 512 problem | clean after the release fix |
| Barrier misuse | `compute-sanitizer --tool synccheck` | clean |
| Copy issue overhead | instruction count per output tile | 1024 copy instructions per thread down to 128 from one thread |
| L2 reads of A | Nsight Compute L2 sector counts, 1x1 vs 2x1 cluster | halved, as the multicast arithmetic predicts |

**Lessons.** The two bugs were protocol bugs: a byte count and a release point. Neither produced a
compiler warning, one produced a hang only on non-multiple shapes, and one produced rare wrong
bits under load. Derive byte counts from constants, release stages only after the reading MMA
completes, and test shapes that are not tile multiples before measuring speed. The Blackwell
version of this kernel, with an MMA warp, TMEM accumulators and `cta_group::2`, is built step by
step in [write_a_blackwell_gemm_with_cute_dsl](../case_studies/write_a_blackwell_gemm_with_cute_dsl.md).
