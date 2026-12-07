# Memory Management & Data Transfer

## 1. Concept Overview

Every CUDA program begins and ends at the same boundary: the host (CPU) and the
device (GPU) have **physically separate memory** connected by a comparatively
slow interconnect — PCIe or NVLink. Before a kernel can touch a byte of data,
that byte must exist in device memory, and the mechanics of *how* it gets there
— which allocator, which copy path, synchronous or asynchronous — routinely
matters more to end-to-end throughput than the kernel itself. A perfectly
tuned, fully-coalesced kernel gains nothing if it spends 80% of wall-clock time
blocked on a `cudaMemcpy` that could have overlapped with compute.

This module covers the CUDA memory-management APIs from the transfer
angle: device allocation (`cudaMalloc`/`cudaFree`), the pinned-vs-pageable
host-memory distinction that determines DMA bandwidth, Unified/Managed memory
and its on-demand page migration, zero-copy/mapped memory for host-resident
data a kernel touches rarely, asynchronous copies on streams for
compute/transfer overlap, and the error-checking discipline that catches a
silently-failed async copy before it becomes a wrong answer three kernels
later. The full memory *hierarchy* (registers/shared/local/constant/global,
scope, and lifetime) is a separate concern — see
[cuda_memory_model_and_hierarchy](../cuda_memory_model_and_hierarchy/cuda_memory_model_and_hierarchy.md); this
module is specifically about moving bytes *across* the PCIe/NVLink boundary,
not about where they live once they arrive. Overlapping transfers with
multiple kernels via streams is introduced here only far enough to motivate
pinned memory; the full stream/event API is
[streams_events_and_concurrency](../streams_events_and_concurrency/streams_events_and_concurrency.md).

---

## 2. Intuition

> **One-line analogy**: Host and device memory are two warehouses on opposite
> sides of a toll bridge — a synchronous `cudaMemcpy` from pageable memory is
> a delivery truck that first drives to a sorting depot to repack the pallets
> (the bounce buffer) before it's even allowed on the bridge; pinned memory
> is a pre-cleared truck that drives straight across at the bridge's full
> speed limit.

**Mental model**: The GPU's DMA (Direct Memory Access) engine can only read
host memory that the operating system guarantees will **never move or be
paged out** while the transfer is in flight — because the DMA engine reads
physical addresses directly, with no CPU involvement to notice a page fault
mid-transfer. Ordinary (`malloc`'d) host memory is *pageable*: the OS is free
to swap it out or relocate it at any time, so the CUDA driver cannot hand it
directly to the DMA engine. Instead the driver silently allocates a temporary
**pinned staging buffer**, `memcpy`s your data into it on the CPU, *then* DMAs
from the staging buffer to the GPU — one extra full-speed CPU-side copy plus a
bandwidth-halving detour. Pinned (page-locked) memory, allocated with
`cudaHostAlloc`, skips the staging step entirely: the DMA engine reads it
directly, reaching the interconnect's full rated bandwidth, and only pinned
allocations can participate in truly asynchronous, stream-ordered copies that
overlap with kernel execution.

**Why it matters**: In a data pipeline that streams batches from host to
device — the common case in training loops, video/signal processing, and
inference serving — the transfer path is frequently the bottleneck the kernel
optimizer never sees, because profiling only the kernel misses it entirely.
A pipeline built on pageable `cudaMemcpy` can lose 2× throughput to the
staging-buffer bounce and *all* overlap opportunity, since a synchronous copy
blocks the entire stream until it completes. Fixing this is usually a
five-line change (switch the host buffer's allocator, switch the call to the
`Async` variant, add a stream) for a routine 1.5–2× wall-clock win — one of
the highest reward-to-effort optimizations in the whole CUDA toolkit.

**Key insight**: There are really only three questions to answer for any
host↔device transfer: (1) *is the host buffer pinned or pageable* (bandwidth),
(2) *is the copy synchronous or asynchronous on a non-default stream*
(overlap), and (3) *does the access pattern justify Unified Memory's
convenience over explicit control* (page-fault migration cost vs. programmer
effort). Get those three right and the transfer stops being the pipeline's
hidden tax.

---

## 3. Core Principles

- **Host and device memory are disjoint address spaces.** A host pointer
  (`float*` from `malloc`) is meaningless on the device and vice versa unless
  Unified Memory is in play — dereferencing the wrong one is a classic
  segfault/illegal-memory-access source.
- **`cudaMalloc`/`cudaFree` manage device-resident memory** — analogous to
  `malloc`/`free` but backed by GPU HBM, with no CPU access to the returned
  pointer at all.
- **Pinned (page-locked) host memory is required for the DMA engine's fastest
  path and for true async copies.** `cudaHostAlloc` (or `cudaMallocHost`)
  allocates it; ordinary `malloc`/`new` memory is pageable and forces a
  driver-managed staging copy.
- **`cudaMemcpy` blocks the calling CPU thread — but not always until the DMA
  finishes.** A device-to-host copy returns only once the bytes have landed in
  host memory. A host-to-device copy from *pageable* memory returns as soon as
  the driver has staged your buffer into its own pinned bounce buffer, with the
  DMA to the device still in flight — so the call is host-blocking without being
  a completion guarantee. `cudaMemcpyAsync` returns immediately and only
  *stream-orders* the copy, requiring pinned source/destination memory to
  actually overlap with other stream work.
- **Unified (Managed) memory presents one pointer valid on host and device**,
  with the CUDA runtime migrating pages (4 KB up to 2 MB, generation-
  dependent) on first-touch page fault rather than requiring an explicit copy
  call — convenience traded for migration latency you don't directly control
  unless you prefetch.
- **Zero-copy / mapped memory lets the GPU read pinned host memory directly
  over PCIe without ever copying it into device memory** — useful for data
  touched once or rarely, actively harmful for data reused across many kernel
  launches (every access pays PCIe latency, not HBM latency).
- **Every asynchronous CUDA call can fail without raising an exception** — C++
  has no exceptions across the driver boundary, so a missed
  `cudaGetLastError()`/`cudaStreamSynchronize()` check silently discards an
  error and the bug surfaces as a wrong answer far from its cause.

---

## 4. Types / Architectures / Strategies

### 4.1 Device memory allocation

| API | Lives in | Host-accessible? | Typical use |
|-----|----------|-------------------|-------------|
| `cudaMalloc` | Device HBM | No | Default device buffer for kernel input/output; synchronizes the whole device |
| `cudaFree` | — | — | Releases a `cudaMalloc` allocation; also device-synchronizing |
| `cudaMallocAsync` / `cudaFreeAsync` | Device HBM (memory pool) | No | Stream-ordered allocation: the allocation is ordered on a stream instead of synchronizing the device, and freed memory returns to a pool the next allocation on that stream can reuse. The right call for allocating inside a loop or a per-request path |
| `cudaMallocPitch` | Device HBM | No | 2D arrays with row-alignment padding for coalescing |
| `cudaMalloc3D` | Device HBM | No | 3D volumes with pitched rows |

### 4.2 Host memory strategies

| Strategy | Allocator | Bandwidth | Async-copy capable | Notes |
|----------|-----------|-----------|---------------------|-------|
| Pageable | `malloc`/`new` | ~half of pinned (staging bounce) | No (silently serializes) | Default, zero setup cost, worst transfer bandwidth |
| Pinned (page-locked) | `cudaHostAlloc` / `cudaMallocHost` | Full PCIe/NVLink rated bandwidth | Yes | Costs allocation time; pinning too much starves the OS |
| Write-combined pinned | `cudaHostAlloc(..., cudaHostAllocWriteCombined)` | Slightly faster host→device only | Yes | CPU reads from it are very slow — write-only buffers |
| Mapped / zero-copy | `cudaHostAlloc(..., cudaHostAllocMapped)` | PCIe latency per access, no bulk copy | N/A — kernel reads directly | Best for data read once; bad for reused data |
| Unified/Managed | `cudaMallocManaged` | Full bandwidth after migration; page-fault cost on first touch | Implicitly async via prefetch | Single pointer, on-demand or prefetched migration |

### 4.3 Transfer directions and kinds

`cudaMemcpy`/`cudaMemcpyAsync` take a `cudaMemcpyKind`:

- `cudaMemcpyHostToDevice` — upload input
- `cudaMemcpyDeviceToHost` — download results
- `cudaMemcpyDeviceToDevice` — GPU-to-GPU on the same device (or peer-to-peer
  across devices with P2P enabled — see
  [multi_gpu_programming_and_nccl](../multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md))
- `cudaMemcpyHostToHost` — rare, effectively a CPU `memcpy` wrapper
- `cudaMemcpyDefault` — driver infers direction from Unified Virtual
  Addressing (UVA); the modern default in most code

### 4.4 Unified Memory migration control

- **On-demand paging** (default): first device access to an unmigrated page
  triggers a page fault, the driver migrates that page (or a run of pages),
  and the kernel stalls until it lands.
- **`cudaMemPrefetchAsync(ptr, size, location, flags, stream)`** — explicitly
  moves pages to a target *before* the kernel needs them, converting
  unpredictable fault stalls into a scheduled, overlappable async copy. Since
  CUDA 13 the target is a `cudaMemLocation`, not a device ordinal:
  `type = cudaMemLocationTypeDevice` with `id = dev` for a GPU, or
  `type = cudaMemLocationTypeHost` for host memory.
- **`cudaMemAdvise(ptr, size, advice, location)`** — hints without moving data,
  with the same `cudaMemLocation` argument:
  `cudaMemAdviseSetReadMostly` replicates read-only pages to multiple GPUs
  instead of migrating and thrashing (it ignores `location`);
  `cudaMemAdviseSetPreferredLocation` pins the "home" location for a range;
  `cudaMemAdviseSetAccessedBy` maps a range into another device's page table
  without triggering a migration.
- **Batch forms** — `cudaMemPrefetchBatchAsync` prefetches many ranges in one
  stream-ordered call, `cudaMemDiscardBatchAsync` tells the driver the contents
  of many ranges are no longer needed (so it can skip migrating them), and
  `cudaMemDiscardAndPrefetchBatchAsync` does both in one call.

### One managed page's lifecycle

```mermaid
stateDiagram-v2
    [*] --> HostResident: cudaMallocManaged<br/>+ host write
    HostResident --> PageFault: kernel touches<br/>unmigrated page
    PageFault --> Migrating: driver copies page<br/>(4KB-2MB)
    Migrating --> DeviceResident: page lands,<br/>warp resumes
    DeviceResident --> PageFault: host touches<br/>page again
    HostResident --> DeviceResident: cudaMemPrefetchAsync<br/>(scheduled, no fault)
    DeviceResident --> [*]
```

The bottom edge is the whole point of prefetching: it skips `PageFault` and
`Migrating` entirely by moving the page before the kernel ever asks for it,
turning an unpredictable stall into a scheduled async copy the profiler can
see coming.

**Read it like this.** "On-demand migration moves the same bytes a bulk copy would, but it
moves them one page at a time, and you pay a fault round-trip for every single page." The
byte count is identical; only the *number of events* differs, and that count is what
dominates.

| Symbol | What it is |
|--------|------------|
| Page | The migration unit, 4 KB up to 2 MB depending on generation and access pattern |
| Page fault | A device access to an unmigrated page; the warp stalls until the page lands |
| Fault cost | Driver round-trip per fault, order ~10-20 microseconds, largely independent of page size |
| `cudaMemPrefetchAsync` | Moves a whole range in one scheduled operation — one event, not N |
| Bulk bandwidth | ~25 GB/s for a prefetched range over PCIe Gen4 x16 — under the ~28 GB/s a raw pinned `cudaMemcpy` reaches (§8), because the driver still walks page tables |

**Walk one example.** Move 1 GB to the device two ways and count events, not bytes:

```
  ON-DEMAND FAULTING, 4 KB pages
    pages       = 1 GB / 4 KB                        = 262,144 pages
    faults      = one per page                       = 262,144 faults
    at ~20 us each, if fully serialized              =   5.2 seconds

  ON-DEMAND FAULTING, 2 MB pages
    pages       = 1 GB / 2 MB                        =     512 pages
    at ~20 us each                                   =    10 ms

  PREFETCH, one bulk copy
    bytes       =                                       1 GB
    at 25 GB/s  = 1 / 25                             =    40 ms
    events      =                                          1
```

The 4 KB row is the number that ends careers: the same 1 GB that a prefetch moves in 40 ms
can cost seconds if the kernel walks it page by page. In practice the driver batches
neighbouring faults and prefetches speculatively, so real on-demand performance lands
between these rows rather than at the 5.2-second worst case — but the shape of the risk is
real, and it is entirely invisible in the source, which looks like an ordinary pointer
dereference. Note too that the 2 MB row *beats* the bulk copy on paper; that is the trap
in reverse, because it assumes perfectly sequential access with no fault serialization.
`cudaMemPrefetchAsync` wins because its cost is predictable and schedulable, not because
it is always the smaller number.

### 4.5 PCIe-Attached vs. Coherent (NVLink-C2C) Unified Memory

Everything above describes the **PCIe-attached** case: host and device sit in genuinely
separate physical memories, connected by an interconnect the page-fault machinery must
cross explicitly. That is not the only physical shape Unified Memory runs on, and the
difference between the two is not just bandwidth — it changes which access patterns are
fast.

**PCIe-attached UM** (a discrete GPU in a PCIe slot beside an x86/ARM host): host and
device have separate physical DRAM and separate page tables. A device touch of a
host-resident page raises the page fault described above, and the driver **migrates the
whole page** — 4 KB, or up to 2 MB for a large page — across PCIe, then updates both page
tables. Migration is the mechanism, so access granularity and locality dominate
performance: touch one `float` in an unmigrated 4 KB page and the driver still moves all
4,096 bytes. That is precisely why `cudaMemAdvise`/`cudaMemPrefetchAsync` exist above —
they get ahead of that migration cost before it turns into a fault storm.

**Coherent UM over NVLink-C2C** (Grace-Hopper GH200, Grace-Blackwell GB200): the CPU and
GPU sit on the same module, connected by NVLink Chip-to-Chip — a hardware cache-coherent
interconnect roughly an order of magnitude faster than PCIe. The CPU and GPU share **one
physical address space**, so the GPU can read and write host memory **at cache-line
granularity** (as small as 64 bytes) **with no page migration at all** — a scattered touch
is a coherent remote read, not a fault.

That inverts the tuning advice:

| | PCIe-attached | Coherent (NVLink-C2C) |
|---|---|---|
| Address spaces | Separate; migration required | One; hardware cache-coherent |
| Unit moved on a touch | Whole page (4 KB - 2 MB) | One cache line (as small as 64 B) |
| Sparse/scattered access | Pathological — one whole page migrates per touched cache line | Merely a remote access — no migration at all |
| Eager whole-array prefetch | A clear win — turns a fault storm into one scheduled copy | Can be wasted bandwidth — data that is never touched still moved |
| Primary tuning knob | `cudaMemAdvise` / `cudaMemPrefetchAsync` | Usually unnecessary — coherence is already the fast path |
| Who manages GPU memory | The CUDA driver | From CUDA 13.4 / R615: the driver, by default (CDMM). NUMA mode, where the OS onlines GPU memory as a NUMA node, is opt-in |

**NUMA mode vs. CDMM.** On a coherent platform the GPU's HBM can be handed to the OS as
a CPU-less NUMA node (NUMA mode), or kept under the driver's control (Coherent
Driver-based Memory Management, CDMM). From the R615 driver branch that corresponds to CUDA 13.4,
CDMM is the default on every NVIDIA hardware-coherent platform. NUMA mode stays fully
supported. The mode is a node-wide kernel-module parameter
(`NVreg_CoherentGPUMemoryMode=driver` or `=numa`) and takes effect only after a driver
reload or reboot, so pick it before the driver upgrade. A host whose tooling reads GPU
memory as a NUMA node, through `numactl` placement for example, sees that node disappear
after an upgrade to R615 unless it sets NUMA mode explicitly.

State the consequence plainly: **the same Unified Memory source code is correct on both
platforms and has different performance characteristics on each.** A tuning conclusion
measured on a PCIe-attached GPU ("always prefetch the whole array before the kernel")
is not transferable to a coherent Grace-Blackwell part, and the reverse holds too — a
sparse-access kernel painstakingly tuned to dodge migration storms on PCIe has nothing
left to fix on NVLink-C2C. Do not assume which platform you are on — read it:

```cpp
int pageableAccess = 0, concurrentManaged = 0;
cudaDeviceGetAttribute(&pageableAccess,
                        cudaDevAttrPageableMemoryAccessUsesHostPageTables, device);
cudaDeviceGetAttribute(&concurrentManaged,
                        cudaDevAttrConcurrentManagedAccess, device);
// pageableAccess != 0 on a coherent platform: the GPU walks the SAME host
// page tables the CPU does -- there is no separate device page table for
// migration to populate in the first place.
```

### 4.6 The Virtual Memory Management (VMM) API

Everything above allocates a fixed-size range up front. `cuMemCreate` /
`cuMemAddressReserve` / `cuMemMap` / `cuMemSetAccess` are lower-level driver-API
primitives that decouple **reserving virtual address space** from **backing it with
physical memory** — the mechanism underneath a growable allocation:

- `cuMemAddressReserve` reserves a large virtual address range up front (gigabytes), with
  no physical memory committed yet — cheap, since it is address-space bookkeeping only.
- `cuMemCreate` allocates a physical memory handle of a given size and location.
- `cuMemMap` binds a physical handle into a subrange of the reserved virtual range, and
  `cuMemSetAccess` grants a device (or the host) permission to touch it.

The payoff: a data structure presents one **stable virtual pointer** for its entire
lifetime while its **physical backing grows incrementally**, chunk by chunk, as the
structure grows — no `realloc`-style copy-and-relocate, because the virtual address never
moves. This is the mechanism a growable-tensor allocator or an LLM KV-cache uses to hand
out a pointer once and keep extending it page by page as new tokens arrive, and it is also
the mechanism `cudaMallocAsync`'s memory pools (§4.1) are built on underneath the
stream-ordered allocation API.

---

## 5. Architecture Diagrams

### Pageable-copy bounce vs. pinned direct-DMA path

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef slow    fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef fast    fill:#98c379,stroke:#27ae60,color:#1a1a1a,font-weight:bold
    classDef driver  fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef dma     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a,font-weight:bold
    classDef gpu     fill:#c678dd,stroke:#9b59b6,color:#fff

    subgraph pageable["Pageable path — cudaMemcpy(pageablePtr, ...)"]
        direction TB
        PBUF["Pageable host buffer\n(malloc'd, may be swapped)"]
        STAGE["Driver-managed pinned\nstaging (bounce) buffer"]
        CPUCOPY["CPU memcpy\npageable -> staging"]
        PBUF --> CPUCOPY --> STAGE
    end

    subgraph pinned["Pinned path — cudaMemcpyAsync(pinnedPtr, ..., stream)"]
        direction TB
        HBUF["Pinned host buffer\n(cudaHostAlloc, page-locked)"]
    end

    DMA1["DMA engine\nreads staging buffer"]
    DMA2["DMA engine\nreads pinned buffer directly"]
    DEV["Device HBM\n(destination buffer)"]

    STAGE --> DMA1 --> DEV
    HBUF --> DMA2 --> DEV

    class PBUF,HBUF io
    class STAGE,CPUCOPY slow
    class DMA1 slow
    class DMA2 fast
    class DEV gpu
```

The pageable path inserts a full-speed CPU `memcpy` and a second DMA hop
before a single byte crosses PCIe, roughly halving realized bandwidth and
making the call synchronous; the pinned path lets the DMA engine read the
host buffer directly, reaching the link's full rated bandwidth and letting
`cudaMemcpyAsync` actually run concurrently with kernels on other streams.

**What this actually says.** "Two transfers happen back to back instead of one, and when
you chain two pipes in series the combined rate is worse than the slower of the two — not
the average of them." The "roughly half" figure is not a fudge factor; it falls straight
out of the reciprocal-sum rule for stages that cannot overlap.

| Symbol | What it is |
|--------|------------|
| CPU `memcpy` | The driver copying your pageable buffer into its own pinned staging buffer, ~20 GB/s |
| DMA hop | The staging buffer crossing PCIe to the device, at the link's rated ~32 GB/s |
| Series | The two stages cannot overlap — byte N must be staged before it can be DMA'd |
| `1/(1/a + 1/b)` | Combined rate of two serial stages; always below `min(a, b)` |
| Pinned path | One stage only: DMA reads your buffer directly, so the rate is just the link's |

**Walk one example.** Chain the two pageable stages and see where the 12 GB/s bar in §8
comes from:

```
  PAGEABLE (two stages, in series)
    stage 1  CPU memcpy into staging buffer  =  20 GB/s
    stage 2  DMA staging buffer over PCIe    =  32 GB/s
    combined = 1 / (1/20 + 1/32)
             = 1 / (0.0500 + 0.03125)
             = 1 / 0.08125                   =  12.3 GB/s

  PINNED (one stage)
    DMA reads the host buffer directly       =  ~28 GB/s achieved on a 32 GB/s link

  ratio = 28 / 12.3                          =  2.3x
```

The reciprocal-sum shape is the part worth internalizing: making the *faster* stage faster
barely helps. Upgrade the link from 32 to 64 GB/s and the pageable path only moves from
12.3 to 15.2 GB/s, because the 20 GB/s CPU copy now dominates. That is why pinning — which
deletes a stage rather than speeding one up — is the fix, and why pageable transfers get
*relatively worse* on every new interconnect generation.

### Overlapped copy + compute across streams (ASCII timeline)

```
Single default stream (no overlap):
  time -->
  [ H2D copy (10ms) ][ kernel (8ms) ][ D2H copy (10ms) ]
  total = 28ms

Two streams, pinned memory + cudaMemcpyAsync (overlap):
  stream 0: [ H2D chunk0 ][ kernel chunk0 ][ D2H chunk0 ]
  stream 1:              [ H2D chunk1 ][ kernel chunk1 ][ D2H chunk1 ]
  total ~= 10ms/2 + 8ms/2 + 10ms/2 + 10ms/2  ~= 18-20ms   (roughly 30-35% faster)

Copy engines and compute run on independent hardware queues, so a
copy in stream 1 executes while a kernel runs in stream 0 -- the two
timelines interleave instead of stacking end to end.
```

This overlap requires pinned host buffers (Section 4.2) and multiple streams
(full treatment in
[streams_events_and_concurrency](../streams_events_and_concurrency/streams_events_and_concurrency.md)); the
diagram here shows only enough to motivate *why* pinning matters for anything
beyond raw bandwidth.

**Put simply.** "Splitting the work in two does not make any single stage faster — it lets
the second chunk's upload hide inside the first chunk's kernel, so you pay for the pipeline
to fill and drain but not for the middle." The saving is bounded by how much of the
timeline is genuinely overlappable, which is why 28 ms becomes 19 ms and not 10 ms.

| Symbol | What it is |
|--------|------------|
| 10ms / 8ms / 10ms | Whole-problem H2D, kernel, and D2H times on the single-stream baseline |
| Chunking into 2 | Each stage's per-chunk time halves: 5 ms, 4 ms, 5 ms |
| Copy engine | Dedicated DMA hardware, a separate queue from the SMs — this is what allows overlap |
| Fill | The first chunk's upload, which nothing can hide behind — pure added latency |
| Drain | The last chunk's download, likewise unhidden at the tail |

**Walk one example.** Lay the two streams on a shared clock and read off the finish time:

```
  BASELINE, one stream
    10 + 8 + 10                                        = 28 ms

  TWO STREAMS, two chunks of half size each
    stream 0   H2D0  0 -> 5     K0  5 -> 9     D2H0  9 -> 14
    stream 1   H2D1  5 -> 10    K1 10 -> 14    D2H1 14 -> 19
                                                  ^ overlaps K0
    finish time                                        = 19 ms

  breakdown  fill 5 + kernel 4 + drain 5 + tail 5      = 19 ms
  speedup    28 / 19                                   = 1.47x
  saved      (28 - 19) / 28                            = 32%
```

Notice what the 19 ms is made of: 14 of those milliseconds are pipeline fill and drain,
and only 5 came free. Chunk into 4 instead of 2 and the per-chunk stages shrink further, so
fill and drain shrink too — the asymptote as chunk count grows is *the busiest single
engine*, and which engine that is depends on the hardware. A GPU with one DMA engine runs
H2D and D2H through the same queue, so its floor is 10 + 10 = 20 ms and the speedup tops out
at 28/20 = 1.4x. Data-center parts ship separate H2D and D2H engines
(`cudaDeviceProp::asyncEngineCount == 2`), the two directions overlap, and the floor becomes
`max(10, 8, 10) = 10 ms` for a 2.8x ceiling. Query `asyncEngineCount` before predicting which
one you get — never the 28/8 = 3.5x you would see only if copies were free.

### Overlap as an actor timeline — copy engine vs. SM

```mermaid
sequenceDiagram
    participant Host
    participant Copy as Copy Engine (DMA)
    participant SM as SM (Compute)

    Host->>Copy: H2D chunk0 (stream0)
    Copy-->>SM: chunk0 landed
    activate SM
    SM->>SM: kernel chunk0 (stream0)
    Host->>Copy: H2D chunk1 (stream1)
    Note over Copy,SM: independent hardware queues -<br/>chunk1 upload runs while chunk0 computes
    deactivate SM
    SM-->>Copy: chunk0 done
    Copy->>Host: D2H chunk0 (stream0)
    Copy-->>SM: chunk1 landed
    SM->>SM: kernel chunk1 (stream1)
```

This is the same 18-20ms timeline from the ASCII diagram above, redrawn as
actor messages: the copy engine and the SM are separate hardware queues, so
`H2D chunk1` and `kernel chunk0` genuinely execute at the same time rather
than one waiting on the other.

---

## 6. How It Works — Detailed Mechanics

### 6.1 Device allocation and a basic pageable copy (C++)

```cpp
#include <cuda_runtime.h>
#include <cstdio>
#include <cstdlib>

#define CUDA_CHECK(call)                                                     \
    do {                                                                     \
        cudaError_t err__ = (call);                                          \
        if (err__ != cudaSuccess) {                                         \
            fprintf(stderr, "CUDA error %s:%d: %s\n", __FILE__, __LINE__,    \
                    cudaGetErrorString(err__));                              \
            std::exit(EXIT_FAILURE);                                        \
        }                                                                    \
    } while (0)

void basicPageableCopy(const float* hostSrc, size_t n) {
    float* devBuf = nullptr;
    size_t bytes = n * sizeof(float);

    CUDA_CHECK(cudaMalloc(&devBuf, bytes));
    // hostSrc came from plain malloc/new -- pageable. This call blocks the
    // host thread and forces a driver-managed staging copy underneath.
    CUDA_CHECK(cudaMemcpy(devBuf, hostSrc, bytes, cudaMemcpyHostToDevice));

    // ... launch kernel on devBuf ...

    CUDA_CHECK(cudaFree(devBuf));
}
```

### 6.2 Pinned memory + async copy on a stream (C++)

```cpp
void pinnedAsyncCopy(const float* srcData, size_t n) {
    size_t bytes = n * sizeof(float);
    float* hostPinned = nullptr;
    float* devBuf = nullptr;
    cudaStream_t stream;

    CUDA_CHECK(cudaHostAlloc(&hostPinned, bytes, cudaHostAllocDefault));
    CUDA_CHECK(cudaMalloc(&devBuf, bytes));
    CUDA_CHECK(cudaStreamCreate(&stream));

    memcpy(hostPinned, srcData, bytes);  // ordinary CPU copy into pinned buf

    // Async: returns immediately: the copy is only *ordered* on `stream`.
    CUDA_CHECK(cudaMemcpyAsync(devBuf, hostPinned, bytes,
                                cudaMemcpyHostToDevice, stream));

    someKernel<<<grid, block, 0, stream>>>(devBuf, n);

    // Must synchronize before touching hostPinned/devBuf from the host again,
    // or reading results that depend on the kernel having finished.
    CUDA_CHECK(cudaStreamSynchronize(stream));
    // Async ops fail silently -- always check the *stream's* status too.
    CUDA_CHECK(cudaGetLastError());

    CUDA_CHECK(cudaStreamDestroy(stream));
    CUDA_CHECK(cudaFree(devBuf));
    CUDA_CHECK(cudaFreeHost(hostPinned));
}
```

### 6.3 Unified Memory with prefetch and advise (C++)

```cpp
void unifiedMemoryExample(size_t n, int deviceId) {
    size_t bytes = n * sizeof(float);
    float* data = nullptr;

    CUDA_CHECK(cudaMallocManaged(&data, bytes));

    // Fill on the host -- pages are host-resident, no fault yet.
    for (size_t i = 0; i < n; ++i) data[i] = static_cast<float>(i);

    // CUDA 13 API: targets are cudaMemLocation structs, not device ordinals.
    cudaMemLocation gpu{};
    gpu.type = cudaMemLocationTypeDevice;
    gpu.id   = deviceId;
    cudaMemLocation host{};
    host.type = cudaMemLocationTypeHost;   // id is ignored for host

    // Hint: this range is read-mostly -- replicate rather than migrate
    // when multiple GPUs touch it, avoiding thrash. (location is ignored
    // for this advice, but the parameter is still required.)
    CUDA_CHECK(cudaMemAdvise(data, bytes, cudaMemAdviseSetReadMostly, gpu));

    // Explicitly move pages to the GPU *before* the kernel launch so the
    // migration becomes a scheduled async copy instead of per-page faults
    // stalling the kernel mid-flight.
    CUDA_CHECK(cudaMemPrefetchAsync(data, bytes, gpu, /*flags=*/0, /*stream=*/0));
    CUDA_CHECK(cudaStreamSynchronize(0));

    someKernel<<<grid, block>>>(data, n);
    CUDA_CHECK(cudaDeviceSynchronize());

    // Prefetch back to the host before reading.
    CUDA_CHECK(cudaMemPrefetchAsync(data, bytes, host, /*flags=*/0, /*stream=*/0));
    CUDA_CHECK(cudaStreamSynchronize(0));

    CUDA_CHECK(cudaFree(data));
}
```

Without the prefetch call, the first kernel access to each unmigrated page
triggers an on-demand fault: the GPU's page-fault handler migrates that page
(4 KB up to 2 MB depending on generation and access pattern) from host to
device and the warp that touched it stalls until the page lands — correct,
but with latency the programmer cannot schedule around.

### 6.4 Zero-copy / mapped memory (C++)

```cpp
void zeroCopyExample(size_t n) {
    size_t bytes = n * sizeof(float);
    float* hostMapped = nullptr;
    float* devMappedPtr = nullptr;

    CUDA_CHECK(cudaHostAlloc(&hostMapped, bytes, cudaHostAllocMapped));
    // Get the device-side pointer aliasing the same pinned host memory --
    // no bulk copy occurs; the kernel reads over PCIe on each access.
    CUDA_CHECK(cudaHostGetDevicePointer(&devMappedPtr, hostMapped, 0));

    touchOnceKernel<<<grid, block>>>(devMappedPtr, n);
    CUDA_CHECK(cudaDeviceSynchronize());

    CUDA_CHECK(cudaFreeHost(hostMapped));
}
```

### 6.5 Python equivalents — CuPy

```python
import cupy as cp
import numpy as np

# cudaMalloc equivalent: CuPy arrays are device-resident by construction.
host_array = np.arange(1_000_000, dtype=np.float32)
device_array = cp.asarray(host_array)          # H2D copy, synchronous

# Explicit pinned staging buffer for repeated fast transfers.
pinned_pool = cp.cuda.PinnedMemoryPool()
cp.cuda.set_pinned_memory_allocator(pinned_pool.malloc)

pinned_host = cp.cuda.alloc_pinned_memory(host_array.nbytes)
pinned_view = np.frombuffer(pinned_host, dtype=np.float32, count=host_array.size)
pinned_view[:] = host_array

stream = cp.cuda.Stream(non_blocking=True)
# cp.empty_like() takes a CuPy array; build the device buffer from shape/dtype
# so a NumPy source does not raise TypeError.
device_buf = cp.empty(host_array.shape, dtype=host_array.dtype)
device_buf.set(pinned_view, stream=stream)     # async H2D on `stream`
stream.synchronize()

# Unified memory: allocate with the managed pool.
cp.cuda.set_allocator(cp.cuda.MemoryPool(cp.cuda.malloc_managed).malloc)
managed_array = cp.zeros(1_000_000, dtype=cp.float32)  # cudaMallocManaged
```

### 6.6 Python equivalents — PyTorch

```python
import torch

# cudaMalloc + cudaMemcpy equivalent: .cuda() / .to("cuda") allocates device
# memory and copies. Default is synchronous.
cpu_tensor = torch.randn(1_000_000)
gpu_tensor = cpu_tensor.cuda()                 # blocking H2D copy

# Pinned host memory: allocate with pin_memory=True (or DataLoader's
# pin_memory=True for the common training-loop case), then use
# non_blocking=True to request an async copy on the current stream.
pinned_tensor = torch.empty(1_000_000, pin_memory=True)   # cudaHostAlloc
pinned_tensor.copy_(cpu_tensor)
gpu_tensor = pinned_tensor.cuda(non_blocking=True)         # cudaMemcpyAsync

# non_blocking=True is a silent no-op (falls back to a blocking copy) unless
# the source tensor is pinned -- pairing it with a pageable tensor gains
# nothing and gives a false sense of overlap.
stream = torch.cuda.Stream()
with torch.cuda.stream(stream):
    gpu_tensor = pinned_tensor.cuda(non_blocking=True)
torch.cuda.current_stream().wait_stream(stream)

# DataLoader idiom for overlapping host->device transfer with training step:
loader = torch.utils.data.DataLoader(dataset, batch_size=256, pin_memory=True,
                                      num_workers=4)
for batch in loader:
    batch = batch.cuda(non_blocking=True)      # overlaps with prior step's
    ...                                         # backward/optimizer work
```

---

## 7. Real-World Examples

- **PyTorch `DataLoader(pin_memory=True)`** — pins every batch tensor host-side
  so the subsequent `.cuda(non_blocking=True)` in the training loop can
  overlap with the previous iteration's backward pass and optimizer step;
  omitting `pin_memory=True` silently falls back to a blocking pageable copy
  that stalls the GPU every step.
- **NVIDIA DALI (Data Loading Library)** — decodes and augments images on the
  GPU and stages host-side reads through pinned buffers specifically to keep
  the PCIe upload from becoming the training bottleneck at high throughput.
- **cuDF / RAPIDS** — Unified Memory is a common allocator choice for
  exploratory data-science workloads where dataset size is unpredictable and
  correctness/convenience outweighs squeezing out the last few percent of
  transfer bandwidth.
- **TensorRT inference servers** — pre-allocate pinned input/output buffers
  once at server startup and reuse them per request, avoiding the
  allocation/pinning overhead (pinning itself is not free — it is a kernel
  call that page-locks physical memory) on the hot request path.
- **Video decode pipelines (NVDEC + CUDA)** — decoded frames are written into
  pinned buffers so the frame can be asynchronously copied to the GPU on one
  stream while the previous frame is processed by a kernel on another,
  keeping the decode-transfer-compute pipeline fully overlapped.

---

## 8. Tradeoffs

| Approach | Bandwidth | Setup cost | Overlap capable | Best for |
|----------|-----------|-----------|------------------|----------|
| Pageable `cudaMemcpy` | ~half of pinned (staging bounce) | None | No | One-off transfers, prototyping |
| Pinned `cudaHostAlloc` + `cudaMemcpyAsync` | Full PCIe/NVLink rated bandwidth | Allocation is slower than `malloc`; over-pinning starves OS paging | Yes | Repeated transfers in a hot loop (training, streaming inference) |
| Unified Memory (`cudaMallocManaged`), no prefetch | Full bandwidth after migration; unpredictable fault stalls before | Lowest programmer effort | Implicit only | Prototyping, irregular/unpredictable access patterns |
| Unified Memory + `cudaMemPrefetchAsync`/`cudaMemAdvise` | Near pinned-explicit levels | Moderate — must reason about access pattern | Yes, if prefetched ahead of use | Multi-GPU shared read-mostly data, iterative algorithms |
| Zero-copy / mapped memory | PCIe latency per access (no bulk transfer) | Low | N/A (no batch copy to overlap) | Data touched once or very rarely by the kernel |

### Achieved H2D bandwidth: pinned vs. pageable

```mermaid
xychart-beta
    title "H2D bandwidth on PCIe Gen4 x16 (32 GB/s rated)"
    x-axis ["Pageable cudaMemcpy", "Pinned cudaMemcpyAsync"]
    y-axis "Bandwidth (GB/s)" 0 --> 32
    bar [12, 28]
```

The staging-buffer bounce (Section 5's flowchart) is not a rounding error —
it costs roughly half the link's rated bandwidth, which is the concrete
number behind the "~half of pinned" row in the table above.

**The idea behind it.** "The 32 GB/s on the chart's title is not a marketing round number
— it is 16 lanes each running at 16 gigatransfers per second, minus the encoding tax,
divided by 8 to get bytes." Knowing where the ceiling comes from is what lets you judge
whether 28 GB/s is a good result or a disappointing one.

| Symbol | What it is |
|--------|------------|
| `x16` | Lane count — PCIe scales linearly with lanes, so x8 is exactly half of x16 |
| Gen4 | Generation, which sets the per-lane signalling rate: 16 GT/s (gigatransfers/second) |
| `128b/130b` | Encoding overhead — 130 bits go on the wire to carry 128 bits of payload |
| `/ 8` | Bits to bytes |
| GT/s vs GB/s | Transfers per second vs bytes per second; confusing them is a 8x error |
| Achieved | What a real `cudaMemcpy` measures, always under rated because of protocol overhead |

**Walk one example.** Derive the ceiling, then score both bars against it:

```
  rated one-direction bandwidth, PCIe Gen4 x16
    raw bits/s   = 16 lanes x 16 GT/s                =    256 Gbit/s
    encoding tax = x 128/130                         =  252.1 Gbit/s
    to bytes     = / 8                               =   31.5 GB/s  ~= "32 GB/s"

  score the two bars
    pinned    = 28 / 31.5                            =    89% of rated
    pageable  = 12 / 31.5                            =    38% of rated
    gap                                              =    51 points
```

89% of rated is close to the practical ceiling for a real DMA transfer — the missing 11%
is packet headers, flow control, and the driver's own descriptor overhead, none of which
your code can remove. So when a profiler reports ~28 GB/s on a Gen4 x16 link, the transfer
path is *done*; further optimization has to come from moving fewer bytes or overlapping
the transfer, not from moving them faster. The 38% figure, by contrast, is a bug you can
fix in one line.

### Bandwidth vs. setup cost, all five strategies

```mermaid
quadrantChart
    title Achieved bandwidth vs. setup cost
    x-axis Low setup cost --> High setup cost
    y-axis Low achieved bandwidth --> High achieved bandwidth
    quadrant-1 "Ideal: fast and cheap"
    quadrant-2 Costly but fast
    quadrant-3 "Avoid: slow and cheap"
    quadrant-4 Costly and slow
    Pageable cudaMemcpy: [0.10, 0.30]
    Pinned + async: [0.55, 0.90]
    Unified, no prefetch: [0.15, 0.55]
    Unified + prefetch: [0.60, 0.80]
    Zero-copy mapped: [0.25, 0.20]
```

Zero-copy's low position here is about *bulk* bandwidth, not its intended use
— it belongs in quadrant-3 for repeated access, but Section 9's decision
diagram routes single-touch data to it anyway because there is no bulk
transfer to amortize in the first place.

---

## 9. When to Use / When NOT to Use

### Decision: pageable, pinned, unified, or zero-copy?

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef slow    fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef fast    fill:#98c379,stroke:#27ae60,color:#1a1a1a,font-weight:bold
    classDef driver  fill:#d19a66,stroke:#e67e22,color:#1a1a1a
    classDef dma     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a,font-weight:bold
    classDef gpu     fill:#c678dd,stroke:#9b59b6,color:#fff

    START(["New host<->device<br/>buffer"]) --> Q1{"Transferred<br/>more than once?"}
    Q1 -- "No, one-off" --> PAGEABLE["Pageable<br/>cudaMemcpy"]
    Q1 -- "Yes, repeated" --> Q2{"Access pattern<br/>known ahead of time?"}
    Q2 -- "No, irregular" --> UNIFIED["Unified Memory<br/>+ prefetch/advise"]
    Q2 -- "Yes, predictable" --> Q3{"Reused across<br/>many launches?"}
    Q3 -- "No, touched once" --> ZEROCOPY["Zero-copy<br/>mapped memory"]
    Q3 -- "Yes, reused often" --> PINNED["Pinned +<br/>cudaMemcpyAsync"]

    class START io
    class Q1,Q2,Q3 driver
    class PAGEABLE slow
    class UNIFIED gpu
    class ZEROCOPY dma
    class PINNED fast
```

The three questions in this tree are exactly the three from Section 2's "key
insight" — bandwidth, overlap, and access-pattern predictability — collapsed
into a single lookup before reading the detailed bullets below.

**Use pinned memory + async copies when:**
- The same host buffer is transferred repeatedly (training loops, streaming
  video/sensor pipelines, request-serving hot paths).
- You need genuine compute/transfer overlap across streams.
- You control buffer lifetime and can afford the allocation-time cost once,
  amortized over many transfers.

**Avoid over-pinning when:**
- The amount of memory you want to pin is large relative to system RAM —
  page-locking memory removes it from the OS's swappable pool and can starve
  other processes or force the OS to reclaim aggressively elsewhere.
- The transfer is a one-time, cold-path operation (startup config load) where
  the fixed cost of pinning outweighs the one-time bandwidth win.

**Use Unified Memory when:**
- Development velocity matters more than squeezing the last 10-20% of
  bandwidth — one pointer, no manual copy bookkeeping.
- The access pattern is genuinely unpredictable (graph algorithms, sparse
  structures) where explicit prefetch targets are hard to determine.
- Multiple GPUs share mostly-read data — `cudaMemAdviseSetReadMostly`
  replicates instead of thrashing pages between devices.

**Avoid Unified Memory when:**
- The access pattern is well known ahead of time and interview/production
  code needs deterministic, profileable transfer timing — explicit
  `cudaMemcpyAsync` is easier to reason about in a profiler trace.
- The working set exceeds device memory and you are on Windows in the default
  WDDM driver mode, where Unified Memory cannot oversubscribe a single
  allocation past device capacity. Oversubscription requires Linux (or a
  Windows TCC-mode device); check the platform before relying on it.

**Use zero-copy when:**
- The kernel touches a buffer once, or very rarely, and copying it wholesale
  would waste device memory and bandwidth for no reuse benefit.

**Avoid zero-copy when:**
- The buffer is read many times per kernel launch or across many launches —
  every access is served over the interconnect instead of from HBM, and a
  PCIe Gen4 x16 link carries ~32 GB/s against an A100's 1,935 GB/s of HBM2e,
  so a reused buffer runs roughly 60x slower on the mapped path.

---

## 10. Common Pitfalls

**BROKEN: synchronous pageable copy blocks the whole pipeline**

```cpp
// BROKEN: host buffer is a plain std::vector-backed pointer (pageable).
// cudaMemcpy blocks the CPU thread, and the driver silently inserts a
// pinned-staging bounce copy underneath -- roughly half the achievable
// bandwidth, and zero chance of overlapping with the kernel that follows.
std::vector<float> input(N);
float* d_input;
cudaMalloc(&d_input, N * sizeof(float));
cudaMemcpy(d_input, input.data(), N * sizeof(float), cudaMemcpyHostToDevice);
myKernel<<<grid, block>>>(d_input, N);
cudaMemcpy(output.data(), d_output, N * sizeof(float), cudaMemcpyDeviceToHost);
// Total time = copy_in + kernel + copy_out, fully serialized.
```

```cpp
// FIX: pin the host buffer once, use cudaMemcpyAsync on a stream so the
// upload, kernel, and download for *different* chunks can overlap, and
// check every call's status -- async failures are otherwise silent.
float* h_pinned_in;
float* h_pinned_out;
cudaHostAlloc(&h_pinned_in, N * sizeof(float), cudaHostAllocDefault);
cudaHostAlloc(&h_pinned_out, N * sizeof(float), cudaHostAllocDefault);
memcpy(h_pinned_in, input.data(), N * sizeof(float));

cudaStream_t stream;
cudaStreamCreate(&stream);
CUDA_CHECK(cudaMemcpyAsync(d_input, h_pinned_in, N * sizeof(float),
                            cudaMemcpyHostToDevice, stream));
myKernel<<<grid, block, 0, stream>>>(d_input, N);
CUDA_CHECK(cudaMemcpyAsync(h_pinned_out, d_output, N * sizeof(float),
                            cudaMemcpyDeviceToHost, stream));
CUDA_CHECK(cudaStreamSynchronize(stream));
CUDA_CHECK(cudaGetLastError());
memcpy(output.data(), h_pinned_out, N * sizeof(float));
// Splitting into multiple chunks across two streams lets chunk 1's upload
// overlap chunk 0's kernel -- see the timeline in Section 5.
```

**BROKEN: missing error check after an async call**

```cpp
// BROKEN: cudaMemcpyAsync queues the copy and returns immediately even if
// the arguments are invalid (e.g. size exceeds the allocation) -- the error
// is recorded internally but never surfaces here.
cudaMemcpyAsync(d_buf, h_buf, badSize, cudaMemcpyHostToDevice, stream);
myKernel<<<grid, block, 0, stream>>>(d_buf, n);
cudaStreamSynchronize(stream);
// Kernel silently reads garbage/out-of-bounds memory; no exception, no
// crash at the call site -- the bug surfaces as a wrong numerical result
// several functions away from its true cause.
```

```cpp
// FIX: wrap every CUDA call, including async ones, in CUDA_CHECK, and
// treat cudaStreamSynchronize's return value as the authoritative status
// of everything queued on that stream since the last check.
CUDA_CHECK(cudaMemcpyAsync(d_buf, h_buf, correctSize, cudaMemcpyHostToDevice,
                            stream));
myKernel<<<grid, block, 0, stream>>>(d_buf, n);
CUDA_CHECK(cudaGetLastError());          // catches launch-config errors
CUDA_CHECK(cudaStreamSynchronize(stream)); // catches everything queued
```

**Other common pitfalls:**
- **Over-pinning host memory.** Pinning gigabytes of host RAM removes it from
  the OS's page-eviction pool; on a memory-constrained host this can trigger
  swapping or OOM-kill elsewhere in the system. Pin only working buffers, not
  entire datasets.
- **Forgetting `cudaFreeHost` for `cudaHostAlloc` memory.** Freeing a pinned
  buffer with plain `free()`/`delete` corrupts the CUDA driver's page-lock
  bookkeeping; always pair `cudaHostAlloc`/`cudaMallocHost` with
  `cudaFreeHost`.
- **Treating Unified Memory as free.** `cudaMallocManaged` without a prefetch
  hides the migration cost, it doesn't remove it — page faults on first touch
  can dominate a kernel's wall time on a cold buffer.
- **Reading device output on the host before synchronizing.** Reading
  `output.data()` right after a `cudaMemcpyAsync(..., DeviceToHost, stream)`
  without a matching `cudaStreamSynchronize` reads whatever bytes happened to
  be there before the copy completed.
- **Using non_blocking=True in PyTorch on a pageable tensor.** The call
  silently degrades to a blocking copy instead of erroring — always pair it
  with `pin_memory=True` (tensor or `DataLoader`).

---

## 11. Technologies & Tools

| Tool / API | Purpose |
|------------|---------|
| `cudaMalloc` / `cudaFree` | Device-resident allocation (device-synchronizing) |
| `cudaMallocAsync` / `cudaFreeAsync` | Stream-ordered device allocation out of a memory pool — no device-wide synchronization |
| `cudaMemPoolSetAttribute` / `cudaDeviceSetMemPool` | Tune the stream-ordered allocator's pool (release threshold, reuse policy) |
| `cudaHostAlloc` / `cudaMallocHost` / `cudaFreeHost` | Pinned host allocation/deallocation |
| `cudaMemcpy` / `cudaMemcpyAsync` | Synchronous / async host↔device↔device copy |
| `cudaMallocManaged` | Unified Memory allocation |
| `cudaMemPrefetchAsync` | Explicit page migration ahead of use |
| `cudaMemAdvise` | Migration hints (read-mostly, preferred location, accessed-by) |
| `cudaHostGetDevicePointer` | Device-side alias for mapped (zero-copy) host memory |
| `cudaMemGetLocationInfo` / `cuMemGetLocationInfo` (CUDA 13.4+) | Query where a Unified Memory allocation currently resides, so a library can pick compute and communication resources near the data |
| `cudaGetLastError` / `cudaPeekAtLastError` | Synchronous error-state check |
| `cudaStreamSynchronize` / `cudaDeviceSynchronize` | Blocking wait + surfaces queued-op errors |
| Nsight Systems | Timeline view showing copy-engine vs. compute-engine overlap (see [profiling_and_performance_analysis](../profiling_and_performance_analysis/profiling_and_performance_analysis.md)) |
| CuPy | Python array library with `PinnedMemoryPool`, managed-memory allocator |
| PyTorch | `pin_memory=True`, `.cuda(non_blocking=True)`, `DataLoader(pin_memory=True)` |
| NVIDIA DALI | GPU-accelerated data-loading pipeline built on pinned staging buffers |

---

## 12. Interview Questions with Answers

**Q: What is the difference between pinned and pageable host memory?**
**Short:** Pinned memory can't be swapped or relocated by the OS, so the DMA engine reads it directly at full bandwidth, while pageable memory forces a staging copy first.
Pinned
(page-locked) memory cannot be swapped or relocated by the OS, so the GPU's
DMA engine can read it directly at full interconnect bandwidth; pageable
memory forces the CUDA driver to stage through an internal pinned buffer
first, roughly halving achievable bandwidth and making the transfer
effectively synchronous.

**Q: Why does a `cudaMemcpy` from pageable memory run at about half the
bandwidth of pinned memory?**
**Short:** The driver can't let the DMA engine touch pageable memory since the OS could move it mid-transfer, so it inserts a full-speed CPU memcpy into a pinned staging buffer first.
The driver cannot let the DMA engine touch
pageable memory directly because the OS could move or evict it mid-transfer,
so it inserts a full-speed CPU `memcpy` into an internal pinned staging buffer
before the actual DMA — that extra copy plus the serialization is where the
roughly 2× bandwidth loss comes from.

**Q: Why does `cudaMemcpyAsync` require pinned memory to actually be
asynchronous?**
**Short:** Only pinned memory can be handed to the DMA engine without a staging copy, so a pageable pointer forces cudaMemcpyAsync to silently fall back to a synchronous staged copy.
Only pinned memory can be handed to the DMA engine without a
staging copy, so passing a pageable pointer to `cudaMemcpyAsync` forces the
driver to fall back to a synchronous staged copy — the call still "succeeds"
but silently gives up all overlap.

**Q: What happens if you forget to check the return value of an async CUDA
call?**
**Short:** The error is recorded internally by the driver but never raised at the call site, so execution continues with corrupted data until a much later, unrelated failure.
The error is recorded internally by the driver but never raised at
the call site, so execution continues with corrupted or garbage data and the
failure typically surfaces as a wrong numerical result far from its actual
cause; always follow async work with `cudaGetLastError()` and a synchronize.

**Q: What is Unified (Managed) memory and how does it decide when to move
data?**
**Short:** Unified Memory exposes one pointer valid on both host and device, migrating pages on demand via a page fault the first time either processor touches an unmigrated page.
Unified Memory (`cudaMallocManaged`) exposes one pointer valid on
both host and device, migrating pages on demand via a page fault the first
time either processor touches an unmigrated page — 4 KB up to 2 MB per
migration depending on architecture and access pattern.

**Q: Why would you call `cudaMemPrefetchAsync` on Unified Memory if migration
already happens automatically?**
**Short:** Automatic migration is reactive, stalling the kernel on the fault, while cudaMemPrefetchAsync moves pages proactively before the kernel needs them as a scheduled async copy.
Automatic migration is reactive — the
kernel stalls on the fault before the page arrives — while
`cudaMemPrefetchAsync` moves pages proactively before the kernel needs them,
turning an unpredictable stall into a scheduled, overlappable async copy.

**Q: What does `cudaMemAdviseSetReadMostly` do and when is it useful?**
**Short:** cudaMemAdviseSetReadMostly hints a range is read far more than written, so the runtime replicates read-only page copies across GPUs instead of thrashing one copy back and forth.
It hints
that a memory range is read far more often than written, so the runtime
replicates read-only copies of its pages across multiple accessing GPUs
instead of migrating (and thrashing) a single copy back and forth — valuable
for shared read-only weights or lookup tables in multi-GPU workloads.

**Q: What is zero-copy (mapped) memory, and why is it dangerous for data reused
across many kernel launches?**
**Short:** Zero-copy lets a kernel read pinned host memory directly over PCIe/NVLink, efficient for single-touch data but disastrous for reused data since every access pays interconnect latency.
Zero-copy lets a kernel read pinned host
memory directly over PCIe/NVLink without ever copying it into device memory,
which is efficient for data touched once but disastrous for reused data
because every single access pays interconnect latency instead of the much
faster on-device HBM latency.

**Q: Why can over-pinning host memory hurt overall system performance?**
**Short:** Page-locking memory removes it from the OS's evictable pool, so pinning a large fraction of system RAM can starve other processes of swappable memory.
Page-locking memory removes it from the OS's pool of pages eligible for
eviction or relocation, so pinning a large fraction of system RAM can starve
other processes of swappable memory or force the OS into aggressive reclaim
elsewhere on the host.

**Q: What is the actual bandwidth difference between PCIe Gen4 x16, PCIe Gen5
x16, and NVLink on an H100?**
**Short:** PCIe Gen4 x16 tops out around 32 GB/s, PCIe Gen5 x16 around 64 GB/s, while NVLink on an H100 reaches roughly 900 GB/s aggregate, nearly 30x Gen4.
PCIe Gen4 x16 tops out around 32 GB/s, PCIe Gen5
x16 around 64 GB/s, while NVLink on an H100 reaches roughly 900 GB/s
aggregate — nearly 30× the PCIe Gen4 figure, which is why multi-GPU
all-reduce traffic is routed over NVLink whenever possible.

**Q: Given a training loop stalling on host-to-device transfer, what two
changes give the highest-leverage fix?**
**Short:** Switch the input buffer to pinned memory and issue the copy asynchronously on its own stream to overlap it with the previous iteration's compute.
Switch the input buffer to pinned
memory (`pin_memory=True` in PyTorch, `cudaHostAlloc` in C++) and issue the
copy asynchronously on its own stream so it overlaps with the previous
iteration's compute — together these are usually a 1.5-2x wall-clock win for
a five-line change.

**Q: What is the difference between `cudaMemcpyDeviceToDevice` and peer-to-peer
(P2P) copy between two GPUs?**
**Short:** cudaMemcpyDeviceToDevice moves data within a single device, while a true cross-GPU copy routes through the host without P2P or transfers directly GPU-to-GPU with P2P/NVLink enabled.
`cudaMemcpyDeviceToDevice` moves data within a
single device's memory; a true cross-GPU copy either routes through the host
(slow, no P2P) or, with P2P/NVLink enabled, transfers directly GPU-to-GPU
without staging through host memory at all.

**Q: Does `cudaFree` block the calling thread?**
**Short:** Yes — cudaFree is synchronous like cudaMalloc and can implicitly synchronize the whole device, making repeated alloc/free inside a hot loop expensive.
Yes — like `cudaMalloc`,
`cudaFree` is synchronous and can also implicitly synchronize the whole
device, which is why repeatedly allocating and freeing inside a hot loop is
expensive: every iteration drains every stream. Pre-allocate buffers once and
reuse them, or when the sizes genuinely vary per iteration use the
stream-ordered allocator (`cudaMallocAsync`/`cudaFreeAsync`), whose
allocations are ordered on a stream and served from a memory pool rather than
forcing a device-wide sync.

**Q: How do you copy a host 2D array into a `cudaMallocPitch` allocation, and why does one
flat `cudaMemcpy` corrupt it?**
**Short:** Use cudaMemcpy2D with the source and destination pitches, because a flat cudaMemcpy ignores the row padding and lands every row after the first at the wrong offset.
`cudaMallocPitch` pads each row to an alignment boundary
optimal for coalesced access, returning a pitch (row stride in bytes) the
kernel must use for indexing instead of assuming `width * sizeof(element)` —
trading a small amount of extra memory for guaranteed-aligned row starts.
The host array is usually dense, so its rows sit `width * sizeof(element)`
bytes apart while the device rows sit `pitch` bytes apart. `cudaMemcpy2D(dst,
dpitch, src, spitch, widthBytes, height, kind)` copies `height` rows of
`widthBytes` each and steps each side by its own pitch. A flat `cudaMemcpy` of
`width * height * sizeof(element)` bytes ignores the padding, so row `r` lands
at the wrong offset for every `r > 0`. The same rule holds for the copy back
and for `cudaMemcpy2DAsync`.

**Q: In PyTorch, why does `tensor.cuda(non_blocking=True)` sometimes silently
behave like a blocking call?**
**Short:** non_blocking=True only has an effect when the source tensor is pinned; an ordinary pageable CPU tensor silently falls back to a synchronous copy with no warning.
`non_blocking=True` only has an effect when
the source tensor is in pinned memory; if the tensor is an ordinary pageable
CPU tensor, PyTorch falls back to a synchronous copy with no error or warning,
so the "async" flag alone does not guarantee overlap.

**Q: What is the purpose of a `CUDA_CHECK` macro, and why wrap even
seemingly-infallible calls like `cudaFree`?**
**Short:** The CUDA_CHECK macro centralizes checking every API's cudaError_t return and aborts with file/line context, since a prior unchecked error can surface on a later, unrelated call.
The macro centralizes checking
every CUDA API's `cudaError_t` return value and aborts with file/line context
on failure, and wrapping "infallible" calls matters because a prior
unchecked error can leave the CUDA context in a broken state that surfaces on
the *next* call instead of the one that actually failed.

**Q: Why does the same Unified Memory source code perform differently on a
PCIe-attached GPU versus a Grace-Hopper (NVLink-C2C) system?**
**Short:** PCIe-attached UM migrates whole pages on a device touch, while NVLink-C2C coherent UM serves touches at cache-line granularity with no migration.
Because the two platforms back the same
single-pointer abstraction with physically different mechanisms: a
PCIe-attached GPU has a separate physical memory and page table, so a device
touch of an unmigrated page triggers the whole-page (4 KB-2 MB) migration
covered above; a Grace-Hopper/Grace-Blackwell system shares one physical
address space with the CPU over hardware-coherent NVLink-C2C, so the GPU
reads and writes host memory at cache-line granularity with no migration
step at all — the source is identical, but the cost model underneath it is
not.

**Q: What replaces page migration on a Grace-Hopper/Grace-Blackwell system, and
why does that invert the usual Unified Memory tuning advice?**
**Short:** Hardware cache coherence over NVLink-C2C lets the GPU read host memory at cache-line granularity, so a scattered access pattern that was pathological on PCIe becomes cheap.
Hardware cache coherence over
NVLink-C2C replaces it: the GPU can touch host memory one cache line (as
small as 64 bytes) at a time instead of faulting in a whole page. A sparse,
scattered access pattern that would be pathological on a PCIe box — one
entire 4 KB-2 MB page migrated per touched cache line — is merely a remote
coherent read here, while an eager whole-array `cudaMemPrefetchAsync` that
was a clear win on PCIe can now move bytes the kernel never touches. Read
`cudaDevAttrPageableMemoryAccessUsesHostPageTables` before assuming either
tuning conclusion transfers.

**Q: What problem does the virtual memory management (VMM) API
(`cuMemCreate`/`cuMemAddressReserve`/`cuMemMap`/`cuMemSetAccess`) solve that
plain `cudaMalloc` cannot?**
**Short:** VMM lets a data structure keep one stable virtual pointer while its physical backing grows incrementally, avoiding a realloc-style copy.
`cudaMalloc` allocates a fixed-size range
that cannot grow without a new allocation and a copy. VMM decouples
reserving virtual address space (`cuMemAddressReserve`) from backing it with
physical memory (`cuMemCreate` + `cuMemMap` + `cuMemSetAccess`), so a
structure can present one stable virtual pointer for its entire lifetime
while its physical backing grows incrementally, chunk by chunk — the
mechanism a growable-tensor allocator or an LLM KV-cache uses to keep
extending a buffer page by page, and the same mechanism `cudaMallocAsync`'s
memory pools are built on underneath.

---

## 13. Best Practices

- **Pin any host buffer that is transferred more than once.** The one-time
  cost of pinning is amortized quickly; reuse the same pinned buffer across
  iterations rather than allocating and pinning fresh memory each time.
- **Pair every `cudaMemcpyAsync` with a stream, and every stream's work with
  an explicit synchronization point** before the host reads the results —
  never assume completion just because the call returned.
- **Wrap all CUDA API calls, sync and async, in a `CUDA_CHECK` macro** — see
  [cuda_error_handling_and_launch_config_patterns](../case_studies/cross_cutting/cuda_error_handling_and_launch_config_patterns.md)
  for the canonical pattern used across every case study in this section.
- **Prefetch Unified Memory ahead of the kernel that needs it** whenever the
  access pattern is known in advance — treat `cudaMemPrefetchAsync` as the
  default rather than relying on reactive page-fault migration.
- **Use `cudaMemAdviseSetReadMostly` for shared read-only data across
  multiple GPUs** instead of letting Unified Memory thrash a single copy back
  and forth between devices.
- **Reserve zero-copy memory for genuinely single-touch data** — profile
  before assuming zero-copy is "free" convenience; repeated access is a
  latency trap.
- **Pre-allocate and reuse device and pinned-host buffers** outside hot
  loops — `cudaMalloc`/`cudaFree`/`cudaHostAlloc` are all synchronizing,
  non-trivial-cost calls. When the per-iteration size genuinely varies, reach
  for `cudaMallocAsync`/`cudaFreeAsync` so the allocation is stream-ordered
  out of a pool instead of synchronizing the device.
- **Profile the transfer, not just the kernel**, with Nsight Systems' timeline
  view before concluding a pipeline is "kernel-bound" — see
  [profiling_and_performance_analysis](../profiling_and_performance_analysis/profiling_and_performance_analysis.md).
- **Split large transfers into chunks across multiple streams** to overlap
  transfer with compute, following the pattern in Section 5's timeline;
  the full stream-programming model lives in
  [streams_events_and_concurrency](../streams_events_and_concurrency/streams_events_and_concurrency.md).

---

## 14. Case Study

### Scenario: a machine-vision pipeline stalls on upload

A team ships a real-time inspection pipeline: a 12-megapixel camera delivers
one `float32` mono frame (12M x 4 B = **48 MB**) every 10 ms at 100 fps. Each
frame is uploaded to the GPU, denoised by a CUDA kernel, and downloaded for
the defect classifier. Profiling shows the pipeline barely keeps up with
real-time (10 ms budget per frame), and the kernel itself measures at only
3 ms in isolation. Sanity-check the copy times against §8's bars before
reading on: 48 MB at the pageable path's 12 GB/s is 4 ms; at the pinned
path's 28 GB/s it is 1.7 ms.

### Diagram: the original synchronous pipeline

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef slow  fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef fast  fill:#98c379,stroke:#27ae60,color:#1a1a1a,font-weight:bold

    IN(["Host: 48 MB camera frame\n(pageable buffer)"])
    UP["cudaMemcpy H2D\n~4ms (pageable, staged)"]
    K["Denoise kernel\n~3ms"]
    DOWN["cudaMemcpy D2H\n~4ms (pageable, staged)"]
    OUT(["Defect classifier"])

    IN --> UP --> K --> DOWN --> OUT
    class IN,OUT io
    class UP,DOWN slow
    class K fast
```

Total per-frame latency: 4 + 3 + 4 = 11 ms against a 10 ms real-time budget —
the pipeline is falling behind by 1 ms every frame, and it is the two
pageable copies, not the kernel, causing it.

### Real kernel and the broken initial implementation

```cpp
// BROKEN: pageable host buffers, synchronous copies, no overlap between
// frame N's download and frame N+1's upload.
struct FramePipeline {
    float* h_in;   // plain new[] -- pageable
    float* h_out;  // plain new[] -- pageable
    float* d_in;
    float* d_out;
    size_t frameElems;

    void processFrame() {
        size_t bytes = frameElems * sizeof(float);
        cudaMemcpy(d_in, h_in, bytes, cudaMemcpyHostToDevice);
        denoiseKernel<<<grid, block>>>(d_in, d_out, frameElems);
        cudaMemcpy(h_out, d_out, bytes, cudaMemcpyDeviceToHost);
        // No error check on any of the three calls above.
    }
};
```

### FIX: pinned double-buffering with async copies

```cpp
// FIX: pinned buffers + async copies on a dedicated stream let frame N+1's
// upload begin while frame N's kernel is still running, and the pipeline's
// steady-state latency drops to roughly the max(upload, kernel, download)
// stage instead of their sum.
struct FramePipelineFixed {
    float* h_in;   // cudaHostAlloc -- pinned
    float* h_out;  // cudaHostAlloc -- pinned
    float* d_in;
    float* d_out;
    cudaStream_t stream;
    size_t frameElems;

    void init() {
        size_t bytes = frameElems * sizeof(float);
        CUDA_CHECK(cudaHostAlloc(&h_in, bytes, cudaHostAllocDefault));
        CUDA_CHECK(cudaHostAlloc(&h_out, bytes, cudaHostAllocDefault));
        CUDA_CHECK(cudaMalloc(&d_in, bytes));
        CUDA_CHECK(cudaMalloc(&d_out, bytes));
        CUDA_CHECK(cudaStreamCreate(&stream));
    }

    void processFrame() {
        size_t bytes = frameElems * sizeof(float);
        CUDA_CHECK(cudaMemcpyAsync(d_in, h_in, bytes, cudaMemcpyHostToDevice,
                                    stream));
        denoiseKernel<<<grid, block, 0, stream>>>(d_in, d_out, frameElems);
        CUDA_CHECK(cudaGetLastError());
        CUDA_CHECK(cudaMemcpyAsync(h_out, d_out, bytes, cudaMemcpyDeviceToHost,
                                    stream));
        CUDA_CHECK(cudaStreamSynchronize(stream));
    }

    void teardown() {
        CUDA_CHECK(cudaStreamDestroy(stream));
        CUDA_CHECK(cudaFreeHost(h_in));
        CUDA_CHECK(cudaFreeHost(h_out));
        CUDA_CHECK(cudaFree(d_in));
        CUDA_CHECK(cudaFree(d_out));
    }
};
```

### Metrics: before vs. after

| Metric | Pageable, synchronous | Pinned, async + double-buffered |
|--------|------------------------|----------------------------------|
| H2D copy | ~4 ms | ~2 ms |
| D2H copy | ~4 ms | ~2 ms |
| Kernel | ~3 ms | ~3 ms |
| Steady-state per-frame latency | ~11 ms (over budget) | ~4-5 ms (overlap of stages, under budget) |
| Real-time margin at 10ms budget | -1 ms (falling behind) | +5-6 ms headroom |

**Stated plainly.** "Two independent fixes stack: pinning cut each copy in half, and
overlap turned the remaining sum into a maximum — and only the two together get under the
budget." Either change alone leaves the pipeline failing, which is exactly why the team
could not find the win by tuning one thing at a time.

| Symbol | What it is |
|--------|------------|
| 10 ms budget | Real-time deadline — a frame arrives every 10 ms, so the pipeline must finish in 10 ms |
| ~4 ms copy | Per-direction transfer time on the pageable path, with the staging bounce |
| ~2 ms copy | Same transfer once the host buffer is pinned; the bounce stage is gone |
| ~3 ms kernel | Denoise time, unchanged by any of this — the part that was already fast |
| Sum vs max | Serialized stages add; overlapped stages converge on the slowest single stage |

**Walk one example.** Apply the two fixes one at a time and check each against the budget:

```
  BROKEN     pageable, synchronous
    4 + 3 + 4                                   = 11 ms   vs 10 ms budget  -> FAIL by 1 ms

  FIX 1 only pinned, still synchronous
    2 + 3 + 2                                   =  7 ms   vs 10 ms budget  -> passes,
                                                            but only 3 ms of margin

  FIX 2 only pageable, but overlapped
    max(4, 3, 4)                                =  4 ms steady state
    ... except pageable copies cannot overlap at all, so this fix is UNAVAILABLE
        without fix 1 -- async requires pinned memory

  BOTH       pinned + async + double-buffered
    steady state ~ max(2, 3, 2) + overhead      = ~4-5 ms
    margin      = 10 - 4.5                      = ~5.5 ms headroom
    improvement = 11 / 4.5                      = 2.4x
```

The third row is the interesting one and it is not arithmetic at all — it is a dependency.
Pinning is not merely the larger of two independent wins; it is the *precondition* for the
other one, because `cudaMemcpyAsync` silently degrades to a blocking copy on a pageable
buffer (the same trap as PyTorch's `non_blocking=True` in §10). A team that tried overlap
first would have measured no change, concluded overlap does not help this workload, and
moved on.

Pinning alone roughly doubled the copy bandwidth (removing the staging
bounce); moving to `cudaMemcpyAsync` on a dedicated stream then let the next
frame's upload begin while the current frame's kernel and download were still
in flight, converting the pipeline from copy-plus-kernel-plus-copy addition
into roughly the maximum of the three stages once steady state is reached.

### Discussion Questions

- Why did pinning the buffers alone (without async) already roughly halve
  copy time, before any overlap was introduced?
- What would happen to this pipeline's latency if the frames were large
  enough that pinning them exhausted a meaningful fraction of system RAM?
- How would you verify the claimed overlap actually happened, rather than
  trusting the wall-clock numbers — see
  [profiling_and_performance_analysis](../profiling_and_performance_analysis/profiling_and_performance_analysis.md)
  for the Nsight Systems timeline view that shows copy-engine and
  compute-engine activity on separate tracks.
- If a second denoising stage needed a *different* kernel reading the first
  kernel's output, what would change about the buffering (double vs. triple
  buffering) to keep the pipeline saturated?
- This case study fixes the transfer path but does not address whether
  `denoiseKernel` itself is memory-bound — how would you decide whether it's
  worth also profiling and tiling the kernel using
  [cuda_memory_model_and_hierarchy](../cuda_memory_model_and_hierarchy/cuda_memory_model_and_hierarchy.md) and
  [shared_memory_and_bank_conflicts](../shared_memory_and_bank_conflicts/shared_memory_and_bank_conflicts.md)?
