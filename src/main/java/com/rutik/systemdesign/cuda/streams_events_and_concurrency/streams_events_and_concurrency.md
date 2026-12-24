# Streams, Events & Concurrency

## 1. Concept Overview

A CUDA **stream** is an ordered queue of GPU operations — kernel launches, memory copies,
memory sets — issued from the host and executed by the device in the order they were
enqueued *within that stream*. Operations in **different** streams have no ordering
guarantee relative to each other unless the programmer explicitly creates one, which is
exactly the property that unlocks concurrency: split a large H2D-copy → compute → D2H-copy
pipeline across several streams and the hardware's independent copy engines and compute
scheduler can run different stages of different chunks at the same time, instead of the
single, serial front-to-back execution a naive single-stream (or default-stream) program gets.

**Events** are lightweight timestamps the GPU inserts into a stream's queue. They serve two
distinct jobs: (1) **timing** — record an event before and after a region, then subtract to
get GPU-side elapsed time with roughly **0.5 microsecond resolution**, far more accurate than
a CPU-side `std::chrono` wall-clock wrapped around an asynchronous launch; and (2)
**cross-stream dependencies** — `cudaStreamWaitEvent` lets one stream block until an event
recorded in a *different* stream fires, without forcing a full device-wide synchronization.

This module is where the "asynchronous" in CUDA's asynchronous execution model stops being
a slogan and becomes a concrete performance lever: the single biggest hidden cost in most
naive GPU pipelines is PCIe/NVLink transfer time sitting on the critical path in series with
compute, and streams are the mechanism that moves it into the *background*, overlapping it
with kernel execution instead. Everything here builds directly on
[memory_management_and_data_transfer](../memory_management_and_data_transfer/memory_management_and_data_transfer.md) — pinned
memory is not optional background reading here, it is a hard prerequisite for anything in
this module to work at all — and sets up
[cuda_graphs](../cuda_graphs/cuda_graphs.md), which captures a stream's operation sequence once and replays
it with near-zero per-launch CPU overhead.

---

## 2. Intuition

> **One-line analogy**: A single CUDA stream is one cashier at a grocery store scanning
> items in strict arrival order; multiple streams are multiple registers open at once — the
> store doesn't get faster per-item, but three registers process three carts' worth of
> "scan, bag, pay" simultaneously instead of one cart finishing entirely before the next starts.

**Mental model**: Think of a GPU as having three semi-independent pieces of hardware that
can each be kept busy at once: a copy engine moving host→device, a compute engine (the SMs)
running kernels, and (on GPUs with two copy engines, e.g. A100/H100) a second copy engine
moving device→host. A single stream forces these three pieces of hardware to take turns —
copy engine works, then sits idle while compute engine works, then sits idle while the
other copy engine works. Multiple streams let the scheduler feed all three pieces of
hardware different chunks of data at the same time, so while chunk 2 is copying in, chunk 1
is computing, and chunk 0 is copying out — three engines, three chunks, all busy at once.

**Why it matters**: For memory-bound or transfer-heavy pipelines — the common case in
inference serving, streaming ETL, and multi-stage image/video processing — the wall-clock
win from overlapping transfer and compute is often larger than any single kernel-level
micro-optimization (coalescing, tiling, occupancy tuning) applied to the compute stage alone.
An interview question that asks "how would you hide the cost of moving data to the GPU" is
asking specifically about this module, and the answer that separates senior candidates is
naming the **pinned-memory prerequisite** before naming streams at all.

**Key insight**: Concurrency across streams is a **hardware capability that must be
unlocked by a specific programming pattern**, not an automatic consequence of calling
`cudaMemcpyAsync` or using non-default streams. Three conditions must all hold at once:
(1) host memory must be **pinned** (page-locked), or `cudaMemcpyAsync` silently degrades to
a blocking, synchronous copy; (2) operations must be issued on **non-default streams** (or
per-thread default streams), and none on the **legacy default stream**, which synchronizes with
every blocking stream on the device and serializes everything back together; and (3) the work must be split into enough
independent chunks that the pipeline has something to overlap — one giant, monolithic
transfer and one giant, monolithic kernel cannot overlap with themselves.

---

## 3. Core Principles

- **A stream is an ordered, asynchronous work queue.** Operations enqueued in the same
  stream execute in FIFO order relative to each other; the host thread that enqueues them
  returns immediately (kernel launches and `*Async` memory operations do not block the CPU).
- **No ordering guarantee across streams.** This is the entire source of the concurrency —
  operations in stream A and stream B may run in any relative order, including
  simultaneously, unless the programmer inserts an explicit dependency via an event.
- **Pinned (page-locked) host memory is mandatory for real overlap.** `cudaMemcpyAsync` from
  pageable host memory is still *correct* — but the CUDA driver must stage the data through
  an internal pinned bounce buffer first, which serializes the copy with respect to the
  calling thread in practice, silently eliminating the overlap the programmer thought they
  had. See [memory_management_and_data_transfer](../memory_management_and_data_transfer/memory_management_and_data_transfer.md)
  for `cudaHostAlloc`/`cudaMallocHost` mechanics.
- **The legacy (null) default stream is a global synchronization point.** Any operation
  issued to stream `0` (the default stream, e.g. a bare `kernel<<<g,b>>>(...)` with no
  stream argument) implicitly waits for *all* prior work on the device and blocks all
  *later*-issued work on every other stream until it completes. The exception is a stream
  created with `cudaStreamNonBlocking`, which neither waits for stream `0` nor holds it back.
  Streams from plain `cudaStreamCreate` are blocking streams, so this is the single most common
  reason "I used streams and got zero concurrency."
- **Per-thread default stream changes this per host thread.** Compiling with
  `--default-stream per-thread` (or `#define CUDA_API_PER_THREAD_DEFAULT_STREAM` before
  including `cuda_runtime.h`) gives each host thread its own regular, non-synchronizing
  default stream — concurrency between threads' default streams becomes possible, but a
  single thread's own operations still queue in order on its own stream.
- **Events are GPU-side timestamps with two uses.** `cudaEventRecord` inserts a marker into
  a stream; `cudaEventElapsedTime` between two recorded events gives GPU-clock-accurate
  timing (~0.5 microsecond resolution); `cudaStreamWaitEvent` makes a *different* stream
  block on that marker, expressing a fine-grained cross-stream dependency without a
  device-wide `cudaDeviceSynchronize`.
- **Overlap needs enough independent chunks, not just enough streams.** Splitting one large
  transfer+compute job into 3 streams but leaving each stream with one giant, singular
  operation gives you 3 sequential pipelines running back-to-back, not overlap — the win
  comes from *interleaving* many small chunks across a handful of streams so the pipeline
  stages fill and drain concurrently.

---

## 4. Types / Architectures / Strategies

### 4.1 Stream Kinds

| Stream kind | Created via | Synchronizes with |
|-------------|-------------|--------------------|
| **Legacy default (null) stream** | Implicit — omit the stream argument | Every blocking stream on the device (both directions); not with `cudaStreamNonBlocking` streams |
| **Per-thread default stream** | `--default-stream per-thread` compile flag | Only that host thread's own operations; independent of other threads' default streams. It still synchronizes with the legacy default stream if a program uses both |
| **Non-default (explicit) stream** | `cudaStreamCreate` / `cudaStreamCreateWithFlags` | The legacy default stream only (it is a blocking stream by default); everything else is up to you via events |
| **Non-blocking non-default stream** | `cudaStreamCreateWithFlags(&s, cudaStreamNonBlocking)` | Explicitly opts *out* of synchronizing with the legacy default stream even if legacy semantics are active elsewhere in the process |
| **Priority stream** | `cudaStreamCreateWithPriority` | Same as non-default; priority only affects scheduling order among *ready* blocks, not correctness |

### Choosing Which Stream an Operation Lands On

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q{"Stream argument<br/>on this launch/copy?"}
    Q -->|"omitted,<br/>single host thread"| Legacy("Legacy default<br/>stream (0)")
    Q -->|"omitted,<br/>per-thread flag set"| PerThread("Per-thread<br/>default stream")
    Q -->|"explicit stream<br/>handle passed"| NonDefault("Non-default<br/>stream")

    Legacy --> LegacyR("Syncs with every<br/>blocking stream")
    PerThread --> PerThreadR("Own stream per<br/>host thread")
    NonDefault --> NonDefaultR("Order set by events,<br/>no sync with peers")

    class Q mathOp
    class Legacy,PerThread,NonDefault req
    class LegacyR lossN
    class PerThreadR train
    class NonDefaultR io
```

The single most common concurrency bug traces back to the left branch of this
decision: an omitted stream argument doesn't raise an error, it silently routes the
operation onto the globally-synchronizing legacy default stream. The clip shows what one such
launch does to three streams that overlap.

<!-- clip one-default-stream-op-walls-off-every-other-stream -->

### 4.2 Concurrency Patterns

- **Copy/compute overlap (the canonical pattern)**: split input into N chunks, assign each
  chunk to one of `S` streams round-robin, issue H2D → kernel → D2H per chunk on its
  assigned stream. This is the pattern in §5's centerpiece diagram.
- **Producer/consumer across streams**: one stream produces intermediate data (e.g., a
  preprocessing kernel), a second stream consumes it once an event fires — used to pipeline
  independent stages of a multi-kernel workload without a full device sync between them.
- **Priority-tiered scheduling**: latency-sensitive work (e.g., a small interactive kernel)
  on a high-priority stream, bulk background work (e.g., a large batch job) on a
  low-priority stream, so the scheduler prefers dispatching blocks from the high-priority
  stream when both have ready work.
- **Host-callback-driven pipelines**: `cudaLaunchHostFunc` enqueues a CPU-side callback that
  fires once all prior work in that stream completes, letting the host react to GPU
  progress (e.g., mark a buffer as "reusable," update a UI, decrement a completion counter)
  without blocking the whole device.
- **Graph-captured stream sequences**: record a stream's exact operation sequence once via
  `cudaStreamBeginCapture`/`cudaStreamEndCapture`, then replay the captured graph
  repeatedly with a single, cheap launch call — see [cuda_graphs](../cuda_graphs/cuda_graphs.md) for the
  full treatment; streams are the *input* graphs are built from.

### 4.3 Hardware Concurrency Resources

A single GPU exposes a handful of independent execution/DMA engines that streams let a
program actually use simultaneously:

| Engine | Role | Typical count (data-center GPU) |
|--------|------|-----------------------------------|
| Compute | Execute kernels across resident SMs | One work distributor feeding all SMs; blocks from different kernels/streams can be resident at the same time on the same or different SMs |
| H2D copy engine | Host → device DMA transfer | At least 1 |
| D2H copy engine | Device → host DMA transfer | At least 1, separate from H2D |

Do not take the copy-engine count on faith — query it. `cudaDeviceProp::asyncEngineCount`
is `1` when the device can overlap a copy in *one* direction with kernel execution, and `2`
or more when it can run an H2D copy, a D2H copy, and a kernel all at once. Data-center parts
have reported 2-or-more for many generations (A100 and H100 both report `3`), so bidirectional
overlap is not an Ampere-era novelty — but a consumer or embedded part may report `1`, and
that single number decides whether the §5 timeline is achievable on your hardware at all.

Kernels from different streams **do** genuinely execute concurrently when the SMs have the
free registers, shared memory, and block slots to host both kernels' blocks — that is real
parallelism across SMs, not merely time-slicing. What limits compute-vs-compute overlap in
practice is resources, not the model: a kernel that already saturates the device leaves
nothing for a second one, which is why most of the practical headroom still comes from
overlapping the *copy* engines with the *compute* engine, exactly the §5 diagram's story.

---

## 5. Architecture Diagrams

### Serial vs 3-Stream Overlapped Execution — the Centerpiece Timeline

The data is split into 3 equal chunks; each chunk needs 10 ms of H2D copy, 10 ms of kernel
compute, and 10 ms of D2H copy (copy roughly equals compute, the condition under which
overlap pays off most). Time runs left to right in milliseconds.

```
SERIAL — one stream, no overlap (copy approx equals compute; 3 chunks x 3 stages x 10 ms)

time (ms):     0    10    20    30    40    50    60    70    80    90
H2D copy:     [C0]  .     .    [C1]   .     .    [C2]   .     .     .
Compute:       .   [K0]   .     .    [K1]   .     .    [K2]   .     .
D2H copy:      .    .    [D0]   .     .    [D1]   .     .    [D2]   .

Total wall-clock: 90 ms.  Every engine is idle 2/3 of the time -- each
stage waits for the previous stage of the SAME chunk to fully finish
before starting, and the next chunk cannot start until the current one
is completely done.

OVERLAPPED -- 3 streams, pinned memory, pipelined (same 3 chunks, same 10 ms stages)

time (ms):     0    10    20    30    40    50
Stream 0:     [C0] [K0] [D0]
Stream 1:      .   [C1] [K1] [D1]
Stream 2:      .    .   [C2] [K2] [D2]

Total wall-clock: 50 ms.  (3 chunks + 3 stages - 1) x 10 ms = 50 ms.
Speedup measured here: 90 / 50 = 1.8x for exactly 3 chunks.

ASYMPTOTIC LIMIT -- as chunk count N grows much larger than 3 streams/stages:
  serial time      = N x 3 x 10 ms         (grows 3x per chunk)
  pipelined time  ~= N x 10 ms + 20 ms      (grows ~1x per chunk + fixed fill/drain)
  speedup -> 3x as N -> large (bounded by the single busiest engine: compute,
  which alone must still do N x 10 ms of work no matter how many streams exist)
```

**Reading the diagram**: in the serial case every one of the three engines (H2D copy
engine, compute/SMs, D2H copy engine) sits idle two-thirds of the time because a stage can
only start once the *same chunk's* previous stage has completely finished, and no other
chunk is in flight to fill the gap. In the overlapped case, three independent streams keep
all three engines simultaneously busy from `t=20ms` to `t=30ms`: while stream 2 is still copying
in, stream 1 is computing, and stream 0 is already copying its result back out. The
concrete 3-chunk case yields 1.8x; **feeding the pipeline with many more, smaller chunks
pushes the achievable speedup toward the theoretical 3x ceiling**, because the fixed
fill/drain overhead (the first H2D and the last D2H, which have nothing to overlap with)
becomes negligible relative to the steady-state throughput, and the single shared compute
engine — the busiest of the three — becomes the true bound on total time.

**Read it like this.** The `(3 chunks + 3 stages - 1) x 10 ms` line above is the whole
pipeline compressed into one expression, `T_pipe = (N + S - 1) x T`: "you pay one
stage-time for every chunk, plus a fixed toll of `S - 1` stage-times to fill the pipe at
the start and drain it at the end."

Set that beside the serial cost, `T_serial = N x S x T`, and the structural difference is
visible in the operators alone: serial *multiplies* chunk count by stage count, pipelined
*adds* them. Turning a product into a sum is the entire trick — everything else in this
module (pinned memory, non-default streams, events) exists only to make that swap legal.

| Symbol | What it is |
|--------|------------|
| `N` | How many chunks the data is split into. `3` in the diagram above |
| `S` | How many pipeline stages each chunk passes through. `3` here — H2D, compute, D2H |
| `T` | Time for one stage on one chunk. `10 ms`, equal across all three stages by construction |
| `N x S x T` | Serial total. Every chunk waits through every stage before the next chunk starts |
| `(N + S - 1) x T` | Pipelined total. `N` steady-state beats plus `S - 1` beats of fill/drain |
| `S - 1` | The fixed toll: `2` stage-times. The very first H2D and very last D2H overlap with nothing |

**Walk one example.** Hold the stages at `S = 3` and `T = 10 ms`, raise `N`, and watch the
fixed 20 ms toll shrink as a share of the total:

```
  N chunks   serial = 3N x 10   pipelined = (N+2) x 10   speedup   toll share
      1            30 ms                30 ms            1.00x       66.7%
      2            60 ms                40 ms            1.50x       50.0%
      3            90 ms                50 ms            1.80x       40.0%
      4           120 ms                60 ms            2.00x       33.3%
      8           240 ms               100 ms            2.40x       20.0%
     16           480 ms               180 ms            2.67x       11.1%
     64          1920 ms               660 ms            2.91x        3.0%

  toll share = 20 ms of fill/drain / pipelined total.
  At N=1 the pipeline IS the toll (1.00x -- nothing to overlap with).
  At N=64 the toll is 3.0% of wall clock and the speedup sits 0.09x below the ceiling.
```

**Why the ceiling is exactly `S`, never more.** Divide the two expressions and the `T`
cancels: `speedup = NS / (N + S - 1)`, which for `S = 3` is `3N / (N + 2)` and rises to `3`
as `N` grows — but never past it. The reason is physical, not algebraic: the compute engine
is a single shared resource that must still perform `N x 10 ms` of work no matter how many
streams queue in front of it. `S` counts the independent engines you own, and no amount of
pipelining manufactures a fourth one. Remove the `S - 1` toll term and the formula would
promise `3x` at `N = 1`, which is exactly the mistake behind "I added streams to a one-shot
transfer and nothing got faster."

### Three Engines, One Instant — Actor View of the Overlap

```mermaid
sequenceDiagram
    participant Host
    participant S0 as Stream 0
    participant S1 as Stream 1
    participant S2 as Stream 2
    participant HD as H2D copy engine
    participant SM as Compute engine
    participant DH as D2H copy engine

    Host->>S0: enqueue chunk0 H2D/kernel/D2H
    Host->>S1: enqueue chunk1 H2D/kernel/D2H
    Host->>S2: enqueue chunk2 H2D/kernel/D2H

    par Stream 0 -- D2H stage
        S0->>DH: copy chunk0 result out
    and Stream 1 -- compute stage
        S1->>SM: run kernel on chunk1
    and Stream 2 -- H2D stage
        S2->>HD: copy chunk2 in
    end

    Note over HD,DH: t=20-30ms window -- all three engines busy on different chunks at once
```

This is the same `t=20-30 ms` window from the timeline above, redrawn as three
concurrent actor threads: Stream 0 is already copying a finished result out while Stream 1
is mid-kernel and Stream 2 is still copying data in — no single stream ever runs
two stages at once, but three streams together keep all three engines simultaneously busy.

### Stream Timeline as a Queue Model

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    H(["Host thread"]) --> S1["Stream A queue:\nH2D -> kernel -> D2H\n(FIFO within stream)"]
    H --> S2["Stream B queue:\nH2D -> kernel -> D2H\n(FIFO within stream)"]
    S1 -. "no ordering vs Stream B\nunless an event forces it" .-> S2
    S1 --> E1["cudaEventRecord\n(GPU timestamp)"]
    E1 -. "cudaStreamWaitEvent" .-> S2

    class H io
    class S1,S2 train
    class E1 mathOp
```

Each stream is its own FIFO queue fed by the host; the dashed edge shows the one thing that
*does* create ordering across streams — an event recorded in one stream that another
stream is told to wait on via `cudaStreamWaitEvent`, a far cheaper synchronization primitive
than a full `cudaDeviceSynchronize`.

### A Single Operation's Life in a Stream's Queue

```mermaid
stateDiagram-v2
    [*] --> Queued: cudaMemcpyAsync / kernel<<<>>> issued
    Queued --> Running: prior ops in this stream done,\nengine free
    Queued --> WaitingOnEvent: cudaStreamWaitEvent set
    WaitingOnEvent --> Running: producer's event fires
    Running --> Complete: engine finishes the op
    Complete --> Queued: next op in this stream\n(FIFO order preserved)
    Complete --> [*]: cudaStreamSynchronize returns
```

Once queued, an operation only starts after every earlier operation in its own stream
has finished (FIFO) and, if `cudaStreamWaitEvent` was set, after the producing stream's
event has fired — everything else about dispatch onto the copy/compute engines happens
without further host involvement.

### Legacy Default Stream vs Per-Thread Default Stream

```
Legacy (null) default stream -- ONE synchronizing stream for the whole process

  Thread 1: kernelA<<<>>>()  --\
  Thread 2: kernelB<<<>>>()  ---+--> ALL land on stream 0, which implicitly
  Stream S (explicit):      --/     waits for prior work and blocks later work
                                     on every other BLOCKING stream too.
  Result: no concurrency between threads' default-stream work, and any
  explicit stream S is forced to sync around stream-0 operations.

Per-thread default stream (--default-stream per-thread) -- ONE PER HOST THREAD

  Thread 1: kernelA<<<>>>()  --> Thread 1's own default stream (independent)
  Thread 2: kernelB<<<>>>()  --> Thread 2's own default stream (independent)
  Stream S (explicit):       --> unaffected by either default stream

  Result: Thread 1 and Thread 2's default-stream work CAN run concurrently;
  each thread's own work is still strictly ordered within its own stream.
```

Multithreaded producer/consumer host code is the case where this distinction stops being
academic: with the legacy default stream, two worker threads that each launch a kernel with
no explicit stream silently serialize against each other; with per-thread default streams,
they don't — no code change beyond a compiler flag.

---

## 6. How It Works — Detailed Mechanics

### Creating Streams and Issuing Async Work

```cpp
#include <cuda_runtime.h>
#include <cstdio>

#define CUDA_CHECK(call)                                                      \
    do {                                                                     \
        cudaError_t err = (call);                                            \
        if (err != cudaSuccess) {                                            \
            fprintf(stderr, "CUDA error %s:%d: %s\n", __FILE__, __LINE__,     \
                    cudaGetErrorString(err));                                 \
            std::exit(1);                                                    \
        }                                                                    \
    } while (0)

__global__ void scale_kernel(float* data, float factor, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) data[i] *= factor;
}

void overlapped_pipeline(float* h_pinned_in, float* h_pinned_out,
                          int total_n, int num_chunks) {
    const int chunk_n = total_n / num_chunks;
    const size_t chunk_bytes = chunk_n * sizeof(float);

    cudaStream_t streams[8];
    float* d_buf[8];
    for (int s = 0; s < num_chunks; ++s) {
        CUDA_CHECK(cudaStreamCreate(&streams[s]));      // non-default stream
        CUDA_CHECK(cudaMalloc(&d_buf[s], chunk_bytes));
    }

    for (int c = 0; c < num_chunks; ++c) {
        float* h_in_chunk = h_pinned_in + c * chunk_n;    // MUST be pinned memory
        float* h_out_chunk = h_pinned_out + c * chunk_n;  // MUST be pinned memory

        // H2D, kernel, and D2H are all enqueued on the SAME stream (in order
        // relative to each other) but DIFFERENT chunks use DIFFERENT streams
        // (no ordering relative to other chunks) -- this is what overlaps.
        CUDA_CHECK(cudaMemcpyAsync(d_buf[c], h_in_chunk, chunk_bytes,
                                    cudaMemcpyHostToDevice, streams[c]));

        int threads = 256;
        int blocks = (chunk_n + threads - 1) / threads;
        scale_kernel<<<blocks, threads, 0, streams[c]>>>(d_buf[c], 2.0f, chunk_n);

        CUDA_CHECK(cudaMemcpyAsync(h_out_chunk, d_buf[c], chunk_bytes,
                                    cudaMemcpyDeviceToHost, streams[c]));
    }

    for (int s = 0; s < num_chunks; ++s) {
        CUDA_CHECK(cudaStreamSynchronize(streams[s]));  // wait for THIS stream only
        cudaFree(d_buf[s]);
        cudaStreamDestroy(streams[s]);
    }
}
```

The key correctness rule hiding in this snippet: `h_in_chunk`/`h_out_chunk` **must** point
into memory allocated with `cudaHostAlloc`/`cudaMallocHost` (pinned). Pass a plain
`malloc`'d pointer here and the code still compiles and produces the right *answer*, but the
`cudaMemcpyAsync` calls silently degrade to blocking behavior — see §10's BROKEN→FIX.

```python
# CuPy: streams map to `cupy.cuda.Stream`; pinned memory via a memory pool.
import cupy as cp
import numpy as np

def overlapped_pipeline_cupy(h_pinned_in: np.ndarray, num_chunks: int, factor: float = 2.0):
    total_n = h_pinned_in.size
    chunk_n = total_n // num_chunks
    streams = [cp.cuda.Stream(non_blocking=True) for _ in range(num_chunks)]
    d_out_chunks = [None] * num_chunks

    for c, stream in enumerate(streams):
        h_chunk = h_pinned_in[c * chunk_n:(c + 1) * chunk_n]
        with stream:
            d_chunk = cp.asarray(h_chunk)          # H2D on THIS stream (async if pinned)
            d_chunk *= factor                       # kernel launch on THIS stream
            d_out_chunks[c] = d_chunk                # D2H deferred to caller's .get()

    for stream in streams:
        stream.synchronize()                        # wait for this stream only
    return [d.get() for d in d_out_chunks]           # D2H happens here


def make_pinned(host_array: np.ndarray) -> np.ndarray:
    """CuPy's pinned-memory pool -- required for the H2D copy above to be truly async."""
    pinned_mem = cp.cuda.alloc_pinned_memory(host_array.nbytes)
    pinned_array = np.frombuffer(pinned_mem, dtype=host_array.dtype).reshape(host_array.shape)
    pinned_array[...] = host_array
    return pinned_array
```

```python
# PyTorch: torch.cuda.Stream + torch.cuda.Event; pin_memory=True on tensors/DataLoader.
import torch

def overlapped_pipeline_torch(h_pinned_in: torch.Tensor, num_chunks: int, factor: float = 2.0):
    assert h_pinned_in.is_pinned(), "host tensor must be pinned for true async H2D overlap"
    chunk_n = h_pinned_in.numel() // num_chunks
    streams = [torch.cuda.Stream() for _ in range(num_chunks)]
    d_chunks = [None] * num_chunks

    for c, stream in enumerate(streams):
        h_chunk = h_pinned_in[c * chunk_n:(c + 1) * chunk_n]
        with torch.cuda.stream(stream):
            d_chunk = h_chunk.to("cuda", non_blocking=True)   # H2D, async (pinned + stream)
            d_chunk.mul_(factor)                                # kernel on this stream
            d_chunks[c] = d_chunk

    torch.cuda.synchronize()                                    # wait for ALL streams
    out = [d.to("cpu", non_blocking=True) for d in d_chunks]    # D2H, async per-tensor
    torch.cuda.synchronize()                                    # copies done, safe to read
    return out
```

### Timing with Events

```cpp
cudaEvent_t start, stop;
CUDA_CHECK(cudaEventCreate(&start));
CUDA_CHECK(cudaEventCreate(&stop));

CUDA_CHECK(cudaEventRecord(start, stream));
scale_kernel<<<blocks, threads, 0, stream>>>(d_data, 2.0f, n);
CUDA_CHECK(cudaEventRecord(stop, stream));

CUDA_CHECK(cudaEventSynchronize(stop));   // wait only until 'stop' has fired
float ms = 0.0f;
CUDA_CHECK(cudaEventElapsedTime(&ms, start, stop));   // ~0.5 us resolution
printf("kernel took %.4f ms (GPU clock, not CPU wall time)\n", ms);

cudaEventDestroy(start);
cudaEventDestroy(stop);
```

```python
# CuPy events mirror the C++ API almost 1:1
start = cp.cuda.Event()
stop = cp.cuda.Event()

start.record(stream)
d_data *= 2.0
stop.record(stream)
stop.synchronize()
elapsed_ms = cp.cuda.get_elapsed_time(start, stop)   # ~0.5 us resolution

# PyTorch events are the idiomatic way to time GPU work (never Python's time.time())
start_evt = torch.cuda.Event(enable_timing=True)
stop_evt = torch.cuda.Event(enable_timing=True)

start_evt.record(stream)
d_chunk.mul_(2.0)
stop_evt.record(stream)
torch.cuda.synchronize()
elapsed_ms = start_evt.elapsed_time(stop_evt)          # ~0.5 us resolution
```

**Why events, not `time.time()`/`std::chrono`, for GPU timing**: kernel launches and
`*Async` copies return to the host immediately, so a CPU-side timer wrapped around a launch
measures launch *overhead* plus whatever the CPU does next, not GPU execution time. Events
are inserted directly into the stream's instruction queue and timestamped by the GPU's own
clock, giving the true device-side duration regardless of what the host is doing
concurrently.

### Cross-Stream Dependencies with `cudaStreamWaitEvent`

```cpp
cudaEvent_t producer_done;
CUDA_CHECK(cudaEventCreate(&producer_done));

// Stream A produces intermediate data
preprocess_kernel<<<blocks, threads, 0, streamA>>>(d_raw, d_intermediate, n);
CUDA_CHECK(cudaEventRecord(producer_done, streamA));

// Stream B waits ONLY for that specific event -- not a full device sync,
// and NOT blocked by anything else queued on streamA before/after this point.
CUDA_CHECK(cudaStreamWaitEvent(streamB, producer_done, 0));
consume_kernel<<<blocks, threads, 0, streamB>>>(d_intermediate, d_result, n);
```

This is the mechanism that lets two streams cooperate on a producer/consumer pipeline
without collapsing back to serial execution via `cudaDeviceSynchronize` — only the specific
dependency is enforced, leaving every other independent operation on both streams free to
run concurrently.

### Programmatic Dependent Launch (PDL): Overlapping Two Kernels in One Stream

Stream order says kernel B starts only after every block of kernel A has exited and A's
writes are flushed. For a chain of short kernels (a transformer decode step is dozens of
10-50 us kernels) the gap between A's last wave draining and B's blocks finishing their
prologue (shared-memory carve-up, `mbarrier` init, TMA descriptor prefetch, loading
weights that do not depend on A) is a real fraction of each kernel. Programmatic
Dependent Launch, available from compute capability 9.0 (Hopper), lets B launch early
and run that prologue while A's tail is still executing, then block at one explicit point
until A's results are ready.

```
Plain stream order:
A  [wave 1 ][wave 2 ][tail..]
B                              [launch][prologue][wait-free main body]

With PDL:
A  [wave 1 ][wave 2 ][tail..]
                     ^ every A block called the trigger
B                    [launch][prologue][GridDependencySync]-->[main body]
                                        blocks here until A completes and flushes
```

Three pieces, one on each side plus the launch:

```cpp
__global__ void primary(float* out, const float* in, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) out[i] = in[i] * 2.0f;
    // Signal: B may be launched now. This does NOT publish `out` to B.
    cudaTriggerProgrammaticLaunchCompletion();
}

__global__ void secondary(float* y, const float* out, const float* w, int n) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    float wi = (i < n) ? w[i] : 0.0f;      // prologue: independent of `primary`
    cudaGridDependencySynchronize();       // waits for primary to finish + flush
    if (i < n) y[i] = out[i] + wi;         // only now is `out` safe to read
}

primary<<<grid, block, 0, stream>>>(d_out, d_in, n);

cudaLaunchAttribute attr;
attr.id = cudaLaunchAttributeProgrammaticStreamSerialization;
attr.val.programmaticStreamSerializationAllowed = 1;
cudaLaunchConfig_t cfg = {};
cfg.gridDim = grid; cfg.blockDim = block; cfg.stream = stream;
cfg.attrs = &attr; cfg.numAttrs = 1;
CUDA_CHECK(cudaLaunchKernelEx(&cfg, secondary, d_y, d_out, d_w, n));
```

The rules that make it correct, from the CUDA Programming Guide (13.4):

- **The trigger is a launch permission, not a memory fence.** The guide warns that
  secondary blocks "might launch before data written by the primary kernel is visible".
  Only `cudaGridDependencySynchronize()` returns after the primary grids have completed
  and flushed to global memory, so every read of A's output goes after it.
- **No trigger means the trigger fires at exit.** If A never calls
  `cudaTriggerProgrammaticLaunchCompletion`, it implicitly fires once all of A's blocks
  exit, so B still gets launch-latency hiding but no overlap with A's tail.
- **The overlap is opportunistic.** B's early blocks run only if A left SM resources free.
  Code that spins waiting for B to make progress while A is still running can deadlock;
  never build cross-kernel handshakes on top of PDL.
- **Only `cudaLaunchKernelEx` carries the attribute.** A `<<<>>>` launch of B silently gets
  plain stream order.
- **Graphs keep it.** Stream capture turns the attribute into a programmatic edge
  (`cudaGraphDependencyTypeProgrammatic` from port `cudaGraphKernelNodePortProgrammatic`),
  and `cudaLaunchAttributeProgrammaticEvent` with `triggerAtBlockStart = 1` maps to an edge
  from `cudaGraphKernelNodePortLaunchCompletion`, which fires as soon as A's blocks start.

cuBLAS ships PDL-enabled kernels from CUDA 13.0 Update 1, so a GEMM followed by a custom
epilogue kernel can overlap without touching the GEMM. The same release notes record a
known issue in 13.0 Update 2 through 13.3 Update 1: a preceding PDL kernel that writes
device-side `alpha`/`beta` can race with the GEMM that reads them (a write-after-read
hazard), which is the trigger-is-not-a-fence rule hitting a library.

Where to place the trigger and the wait inside a warp-specialized GEMM, so that its
prologue overlaps the previous kernel's tail, is covered in [Async Data Movement and Warp Specialization](../async_data_movement_and_warp_specialization/async_data_movement_and_warp_specialization.md) (§6.8).

### Stream Priorities

```cpp
int least_priority, greatest_priority;
CUDA_CHECK(cudaDeviceGetStreamPriorityRange(&least_priority, &greatest_priority));
// Lower numeric value = higher priority. Range is device-dependent (e.g. 0 to -5).

cudaStream_t high_prio_stream, low_prio_stream;
CUDA_CHECK(cudaStreamCreateWithPriority(&high_prio_stream, cudaStreamNonBlocking,
                                        greatest_priority));
CUDA_CHECK(cudaStreamCreateWithPriority(&low_prio_stream, cudaStreamNonBlocking,
                                        least_priority));
```

Priority is a **scheduling hint**, not a preemption guarantee: it only affects which stream's
*ready* thread blocks the scheduler prefers to dispatch next when both a high- and
low-priority kernel have blocks waiting to launch — a low-priority kernel already running on
an SM is not evicted mid-flight for a higher-priority one.

### Host Callbacks with `cudaLaunchHostFunc`

```cpp
void CUDART_CB on_chunk_done(void* user_data) {
    int chunk_id = *reinterpret_cast<int*>(user_data);
    printf("chunk %d finished -- buffer now reusable on host\n", chunk_id);
    // MUST NOT call any CUDA API here (cudaMemcpy, cudaMalloc, etc.) --
    // the callback runs on an internal driver thread; calling back into
    // CUDA from it is undefined behavior and a classic deadlock source.
}

CUDA_CHECK(cudaMemcpyAsync(d_buf, h_pinned, bytes, cudaMemcpyHostToDevice, stream));
scale_kernel<<<blocks, threads, 0, stream>>>(d_buf, 2.0f, n);
CUDA_CHECK(cudaLaunchHostFunc(stream, on_chunk_done, &chunk_id));
```

`cudaLaunchHostFunc` is the stream-ordered host-callback entry point: it
enqueues a CPU function that fires once every prior operation in that stream has completed,
without blocking the device — useful for marking pinned buffers free for reuse, updating a
progress counter, or signaling a producer/consumer handoff on the host side.

### Concrete Overlap Numbers

For a workload where each of 3 chunks needs 10 ms H2D, 10 ms compute, 10 ms D2H (matching
§5's diagram): serial = 90 ms; 3-stream pipelined = 50 ms (1.8x). Scaling to 12 chunks of
the same per-stage cost across the same 3-4 streams: serial = 360 ms; pipelined
`(12 + 3 - 1) x 10 ms` = 140 ms, a **2.57x** speedup, closing in on the 3x ceiling as
chunk count grows and the fixed pipeline fill/drain (the very first H2D and very last D2H,
which have nothing to overlap with) becomes a smaller fraction of total time.

### Speedup vs Stream Count

```mermaid
xychart-beta
    title "Speedup vs Stream Count (copy time approx equals compute time)"
    x-axis "Number of streams" ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16"]
    y-axis "Speedup over serial (x)" 0 --> 3.2
    line [1.00, 1.50, 1.80, 2.00, 2.14, 2.25, 2.33, 2.40, 2.45, 2.50, 2.54, 2.57, 2.60, 2.63, 2.65, 2.67]
```

Using one chunk per stream and three equal 10 ms stages (serial = `3N x 10 ms`,
pipelined = `(N + 2) x 10 ms`), speedup climbs fast at first — matching the 1.8x
measured for 3 streams above — then flattens as it approaches the 3x ceiling set by
the single shared compute engine, which alone must still do `N x 10 ms` of work no
matter how many streams feed it.

**What this actually says.** The curve is one ratio, `speedup(N) = 3N / (N + 2)`, and it
reads as: "you keep `3N` stage-times of work but now pay for only `N + 2` of them." The
flattening is not a hardware limit kicking in at some stream count — it is the `+2` in the
denominator becoming irrelevant.

| Symbol | What it is |
|--------|------------|
| `N` | Chunks in flight, one per stream in this plot. The x-axis |
| `3N` | Serial stage-times — the numerator never stops growing linearly |
| `N + 2` | Pipelined stage-times: `N` of real throughput plus the 2-stage fill/drain toll |
| `3N / (N + 2)` | The speedup. The y-axis of the chart above |
| `3 - speedup` | Distance still left to the ceiling. Algebraically equal to `6 / (N + 2)` |

**Walk one example.** Track the remaining gap rather than the speedup, and the shape stops
being mysterious — it is a `1/N` decay:

```
   N     speedup = 3N/(N+2)     gap to 3x = 6/(N+2)
    3          1.800                  1.200
   12          2.571                  0.429
   30          2.812                  0.188
   60          2.903                  0.097
  120          2.951                  0.049

  Doubling N roughly halves the remaining gap: 0.188 -> 0.097 -> 0.049.
  Getting from 1.8x to 2.57x costs 9 extra chunks.
  Getting from 2.90x to 2.95x costs 60 extra chunks.
```

That asymmetry is the practical lesson hiding in the curve: the first handful of chunks buy
almost all the available win, and everything past roughly `N = 8` is chasing tenths. The
count that matters is chunks, not streams. A three-stage pipeline has at most three chunks in
flight, so production pipelines keep 3-4 streams and feed them more chunks: 4 chunks capture
`2.00 / 3.00` of the maximum, and 12 chunks on the same 3-4 streams capture `2.57 / 3.00`,
with device buffers for the streams only.

---

## 7. Real-World Examples

- **Video/image processing pipelines** — decode a frame batch, transfer it to the GPU while
  the previous batch's filter kernel is still running, transfer the previous batch's result
  back while the current batch computes: classic 3-stream software pipelining used in
  NVIDIA's Video Codec SDK sample applications.
- **Data-loading overlap in deep learning training** — PyTorch's `DataLoader` with
  `pin_memory=True` plus a dedicated "prefetch stream" overlaps the next batch's H2D copy
  with the current batch's forward/backward pass, hiding transfer latency behind compute
  that is typically an order of magnitude longer.
- **Multi-stream inference serving** — an inference server assigns each concurrent request
  (or a small batch of requests) its own stream so that one request's D2H result copy does
  not block another request's kernel from starting, improving tail latency under load.
- **Scientific simulation checkpointing** — a long-running simulation kernel on stream 0
  overlaps with an asynchronous D2H copy of the *previous* timestep's state to host memory
  on stream 1, so checkpoint I/O never stalls the simulation's forward progress.
- **cuDNN/cuBLAS internal stream usage** — these libraries accept a user-supplied stream
  handle precisely so application code can interleave library calls with its own kernels and
  copies on other streams instead of forcing a synchronization boundary at every library call.

---

## 8. Tradeoffs

| Approach | Concurrency | Complexity | When it wins |
|----------|-------------|------------|---------------|
| Legacy default stream (single, implicit) | None — every op serializes | Lowest (nothing to manage) | Prototyping, correctness-first code, tiny workloads |
| Per-thread default stream | Across host threads only | Low (one compile flag) | Multithreaded host code with independent GPU work per thread |
| Explicit non-default streams, few chunks | Partial (limited by fill/drain overhead) | Medium (manual stream/buffer bookkeeping) | Small N — 2-4 chunks where the win is modest but easy to reason about |
| Explicit non-default streams, many small chunks | Approaches hardware ceiling (~3x for 3-stage pipelines) | Higher (buffer management, chunk sizing) | Large, chunkable transfer+compute workloads — the main event for this module |
| CUDA graphs over captured streams | Same runtime concurrency, near-zero *launch* overhead | Highest upfront (capture/instantiate lifecycle) | Same operation sequence replayed thousands of times — see [cuda_graphs](../cuda_graphs/cuda_graphs.md) |

### Concurrency vs Implementation Complexity

```mermaid
quadrantChart
    title Concurrency vs Implementation Complexity
    x-axis Low complexity --> High complexity
    y-axis Low concurrency --> High concurrency
    quadrant-1 Worth the effort
    quadrant-2 "Best ROI (rare)"
    quadrant-3 Prototyping only
    quadrant-4 Avoid
    Legacy default: [0.08, 0.05]
    Per-thread default: [0.22, 0.32]
    Few streams: [0.45, 0.5]
    Many streams: [0.68, 0.88]
    CUDA graphs: [0.88, 0.9]
```

Plotting this table's five approaches on complexity vs achieved concurrency tells the
same story as the prose: per-thread default streams buy a little concurrency almost
for free, but the real win — many small chunks across explicit streams — costs the
most engineering effort short of graph capture, which buys back launch overhead rather
than more concurrency.

| Memory choice | Async copy actually async? | Bandwidth | Setup cost |
|---------------|------------------------------|-----------|------------|
| Pageable (`malloc`) | No — silently staged/blocking | Roughly half of pinned or worse, due to the extra staging copy | None |
| Pinned (`cudaHostAlloc`/`cudaMallocHost`) | Yes | Close to full PCIe/NVLink bandwidth | Allocation is slower; page-locked memory is a finite OS resource |

---

## 9. When to Use / When NOT to Use

### Use explicit streams + events when

- The pipeline has a **transfer stage that is a meaningful fraction of total time** — if
  copy time is negligible next to compute time, overlap buys little.
- The workload is **naturally chunkable** — a large array, a batch of independent
  requests, a sequence of video frames — so multiple chunks can be genuinely in flight.
- Host memory can be **pinned** for the buffers on the hot path — without this, none of the
  overlap machinery activates regardless of how many streams exist.
- You need **fine-grained cross-stage dependencies** (producer/consumer) without paying for
  a full `cudaDeviceSynchronize` between every stage.
- You need **accurate, GPU-clock-based timing** of a kernel or region in isolation from CPU
  scheduling noise — that's exactly what events are for.

### Do NOT reach for multi-stream overlap when

- The workload is a **single, one-shot, tiny transfer+kernel** — the fixed pipeline
  fill/drain cost dominates and there's nothing to overlap with (see
  [gpu_computing_foundations](../gpu_computing_foundations/gpu_computing_foundations.md) §14 for the underlying
  arithmetic-intensity argument, which applies here too).
- Copy time is **already negligible** relative to compute time (high arithmetic intensity,
  data resident across many kernel launches) — the serial and overlapped totals barely
  differ, so the added complexity isn't worth it.
- The kernel itself is **not yet optimized** — overlapping transfer with a slow, unoptimized
  kernel just hides transfer cost behind an even bigger compute cost; profile and fix the
  kernel first (see [occupancy_and_launch_configuration](../occupancy_and_launch_configuration/occupancy_and_launch_configuration.md),
  [memory_coalescing_and_access_patterns](../memory_coalescing_and_access_patterns/memory_coalescing_and_access_patterns.md)).
- You are about to **replay the exact same operation sequence thousands of times** — at that
  point the bottleneck shifts from stream overlap to per-launch CPU overhead, and
  [cuda_graphs](../cuda_graphs/cuda_graphs.md) is the better tool.
- You need concurrency **across GPUs**, not within one — that's the domain of
  [multi_gpu_programming_and_nccl](../multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md), where streams are
  still used but per-device, coordinated via NCCL/P2P rather than events alone.

---

## 10. Common Pitfalls

1. **Pageable memory silently kills overlap.** `cudaMemcpyAsync` from a plain `malloc`'d
   buffer is not an error — it just quietly behaves like a blocking `cudaMemcpy`, and the
   program "works" while delivering zero speedup, which is far worse than a crash because
   nothing signals the mistake.
2. **Everything landing on the default stream.** Forgetting the `<<<g,b,0,stream>>>` fourth
   launch argument (or the trailing stream argument on `cudaMemcpyAsync`) silently routes
   the operation to the legacy default stream, which synchronizes with every blocking stream —
   one missed argument re-serializes an otherwise-correct multi-stream design.
3. **Calling `cudaDeviceSynchronize` between every stage "to be safe."** This collapses all
   concurrency back to serial execution; use `cudaStreamSynchronize` (one stream) or
   `cudaStreamWaitEvent` (one specific dependency) instead of the device-wide hammer.
4. **Timing with `std::chrono`/`time.time()` around an async call.** Because the launch
   returns immediately, a CPU-side timer measures launch overhead, not GPU execution time —
   use `cudaEvent_t` pairs, which timestamp on the GPU's own clock.
5. **Calling a CUDA API from inside a `cudaLaunchHostFunc` callback.** The callback executes
   on an internal driver thread; calling back into the CUDA API from it is undefined
   behavior and a well-known way to deadlock a process.
6. **Reusing a single pinned buffer across all in-flight chunks.** If chunk 0 and chunk 1
   share one host buffer, the CPU can write chunk 1 into it while chunk 0's H2D copy still
   reads it — each chunk needs its own buffer (or an event-gated reuse scheme)
   for the pipeline to be both fast *and* correct.

**BROKEN → FIX: async copy issued from pageable memory**

```cpp
// BROKEN: looks correct, uses streams, uses cudaMemcpyAsync -- but h_data
// came from a plain malloc(), so the "async" copy is actually synchronous.
void broken_overlap(int num_chunks, int chunk_n) {
    float* h_data = (float*)malloc(num_chunks * chunk_n * sizeof(float));  // PAGEABLE
    cudaStream_t streams[4];
    float* d_buf[4];
    for (int s = 0; s < num_chunks; ++s) {
        cudaStreamCreate(&streams[s]);
        cudaMalloc(&d_buf[s], chunk_n * sizeof(float));
        // The driver must stage this through an internal pinned bounce buffer
        // first -- the call blocks the calling thread in practice, so every
        // "concurrent" chunk actually runs back-to-back, exactly like the
        // serial case in Section 5, despite using 4 streams.
        cudaMemcpyAsync(d_buf[s], h_data + s * chunk_n, chunk_n * sizeof(float),
                         cudaMemcpyHostToDevice, streams[s]);
        scale_kernel<<<(chunk_n + 255) / 256, 256, 0, streams[s]>>>(d_buf[s], 2.0f, chunk_n);
    }
    // Measured: total time ~= serial baseline. No overlap occurred.
}
```

```cpp
// FIX: allocate the host buffer as PINNED memory via cudaHostAlloc/cudaMallocHost.
// Same code otherwise -- the cudaMemcpyAsync calls now genuinely overlap.
void fixed_overlap(int num_chunks, int chunk_n) {
    float* h_data;
    cudaMallocHost(&h_data, num_chunks * chunk_n * sizeof(float));   // PINNED
    cudaStream_t streams[4];
    float* d_buf[4];
    for (int s = 0; s < num_chunks; ++s) {
        cudaStreamCreate(&streams[s]);
        cudaMalloc(&d_buf[s], chunk_n * sizeof(float));
        cudaMemcpyAsync(d_buf[s], h_data + s * chunk_n, chunk_n * sizeof(float),
                         cudaMemcpyHostToDevice, streams[s]);
        scale_kernel<<<(chunk_n + 255) / 256, 256, 0, streams[s]>>>(d_buf[s], 2.0f, chunk_n);
    }
    // Two equal stages (H2D, kernel), 4 chunks: 4 x 2 = 8 stage-times serially,
    // 4 + 2 - 1 = 5 overlapped, so about 1.6x by Section 5's formula.
    for (int s = 0; s < num_chunks; ++s) cudaStreamSynchronize(streams[s]);
    cudaFreeHost(h_data);
}
```

**BROKEN → FIX: everything issued to the default stream**

```cpp
// BROKEN: 4 "streams" allocated but every launch/copy omits the stream
// argument, so all of it lands on the legacy default stream anyway.
void broken_default_stream(int num_chunks, int chunk_n, float* h_pinned, float** d_buf) {
    for (int s = 0; s < num_chunks; ++s) {
        cudaMemcpyAsync(d_buf[s], h_pinned + s * chunk_n, chunk_n * sizeof(float),
                         cudaMemcpyHostToDevice);                       // no stream arg!
        scale_kernel<<<(chunk_n + 255) / 256, 256>>>(d_buf[s], 2.0f, chunk_n); // no stream!
    }
    // Every one of these implicitly targets stream 0, which synchronizes
    // with everything else on the device -- fully serial despite the intent.
}
```

```cpp
// FIX: pass the actual stream handle to every launch and every async copy.
void fixed_explicit_streams(int num_chunks, int chunk_n, float* h_pinned,
                             float** d_buf, cudaStream_t* streams) {
    for (int s = 0; s < num_chunks; ++s) {
        cudaMemcpyAsync(d_buf[s], h_pinned + s * chunk_n, chunk_n * sizeof(float),
                         cudaMemcpyHostToDevice, streams[s]);            // explicit stream
        scale_kernel<<<(chunk_n + 255) / 256, 256, 0, streams[s]>>>(     // explicit stream
            d_buf[s], 2.0f, chunk_n);
    }
}
```

---

## 11. Technologies & Tools

| Tool / API | Purpose | Notes |
|-----------|---------|-------|
| `cudaStreamCreate` / `cudaStreamCreateWithFlags` / `cudaStreamCreateWithPriority` | Create non-default streams | `cudaStreamNonBlocking` flag opts out of legacy default-stream sync |
| `cudaMemcpyAsync` | Non-blocking host<->device copy | Only truly async from pinned host memory |
| `cudaEventCreate` / `cudaEventRecord` / `cudaEventElapsedTime` / `cudaEventSynchronize` | GPU-side timestamping | ~0.5 us resolution; correct way to time GPU work |
| `cudaStreamWaitEvent` | Cross-stream dependency | Cheaper than `cudaDeviceSynchronize` for partial ordering |
| `cudaStreamSynchronize` / `cudaDeviceSynchronize` | Host-blocking sync | Prefer the per-stream call; the device-wide call kills concurrency |
| `cudaLaunchHostFunc` | Host-side callback from a stream | Must not call CUDA APIs inside the callback |
| `cudaLaunchKernelEx` + `cudaLaunchAttributeProgrammaticStreamSerialization` | Programmatic Dependent Launch | cc 9.0+; pair with `cudaTriggerProgrammaticLaunchCompletion` / `cudaGridDependencySynchronize` in the kernels |
| `cudaDeviceGetStreamPriorityRange` | Query valid priority range | Lower numeric value = higher priority; device-dependent range |
| Nsight Systems | Visualize actual stream/engine overlap on a timeline | The definitive way to confirm overlap is really happening, not just assumed |
| `cupy.cuda.Stream` / `cupy.cuda.Event` | Python (CuPy) equivalent API | Near 1:1 mapping to the CUDA C++ runtime API |
| `torch.cuda.Stream` / `torch.cuda.Event` | Python (PyTorch) equivalent API | `pin_memory=True` on tensors/`DataLoader` is the pinned-memory prerequisite |

---

## 12. Interview Questions with Answers

**Q: Why doesn't `cudaMemcpyAsync` overlap with kernel execution when the host buffer came from a plain `malloc`?**
**Short:** Pageable host memory forces the driver to stage the copy through an internal pinned bounce buffer, serializing the transfer despite the non-blocking API call.
Pageable host memory forces the driver to stage the copy through an internal pinned bounce buffer first, which serializes the transfer in practice even though the API call itself is non-blocking. The code still produces the correct result — it just delivers none of the expected speedup, making this a silent performance bug rather than a crash. The fix is allocating the host buffer with `cudaHostAlloc`/`cudaMallocHost` so the DMA engine can transfer directly.

**Q: Why does putting all my kernels and copies on the default stream give zero concurrency, even with multiple `cudaMemcpyAsync` calls?**
**Short:** The legacy null stream implicitly synchronizes with every blocking stream on the device in both directions, so work issued to it runs alone.
The legacy (null) default stream implicitly synchronizes with every blocking stream on the device in both directions; only streams created with `cudaStreamNonBlocking` are exempt. Any operation issued without an explicit stream argument lands there, and it both waits for all prior device work and blocks all later work on those streams — the single most common reason a multi-stream design measures no speedup at all.

**Q: Does `cudaStreamSynchronize` block the whole GPU or just other streams?**
**Short:** It blocks the host thread until only that one stream's queued operations complete, leaving other streams unaffected — cheaper than `cudaDeviceSynchronize`.
It blocks the calling CPU host thread until every operation queued in that one specific stream has completed, and has no effect on any other stream's progress. This makes it strictly cheaper than `cudaDeviceSynchronize`, which waits for the entire device, and is the right tool when only one stream's completion actually needs to be observed.

**Q: Can two kernels from different streams truly run at the same time on one GPU?**
**Short:** Yes, genuinely in parallel across SMs — but only for small or resource-light kernels, since a kernel already filling the device leaves nothing for a second one.
Yes — blocks from both kernels can be resident simultaneously across the SMs, which is genuine parallel execution, not time-slicing. The catch is resources rather than the execution model: a single kernel that already fills the device with blocks leaves nothing for a second one, so concurrent kernel execution only materializes for small or resource-light kernels. That is why the reliable overlap opportunity in practice is copy engines running alongside compute, not compute-vs-compute.

**Q: Is `--default-stream per-thread` a free way to get full concurrency?**
**Short:** No — it only makes each thread's default stream independent of other threads', fixing one serialization source without touching pageable copies or chunking.
No — it only makes each host thread's own default stream independent of other threads' default streams; it does nothing to fix pageable-memory copies or chunk your workload for you. It solves exactly one specific serialization source (the shared legacy null stream across threads), not the whole overlap problem.

**Q: What happens if a CUDA runtime API is called from inside a `cudaLaunchHostFunc` callback?**
**Short:** Undefined behavior and a well-documented deadlock risk, since the callback runs on an internal driver thread, not the thread that issued the enqueue.
This is undefined behavior and a well-documented way to deadlock the process, because the callback executes on an internal driver thread, not the thread that issued the enqueue. Any work the callback needs to trigger on the GPU must be enqueued from the original host thread instead, using the callback only to signal or read host-side state.

**Q: Are events accurate enough to time a single warp instruction inside a kernel?**
**Short:** No — `cudaEventElapsedTime` has roughly 0.5 microsecond resolution, fine for whole kernels but far too coarse for sub-microsecond intra-kernel measurement.
No — `cudaEventElapsedTime` has roughly 0.5 microsecond resolution, which is more than sufficient for timing whole kernels, streams, or overlap regions but far too coarse for sub-microsecond intra-kernel measurement. For that finer granularity, Nsight Compute's per-warp/per-instruction metrics are the correct tool, not events.

**Q: Do streams guarantee that a copy and a kernel actually overlap just because they're on different streams?**
**Short:** No — different streams are necessary but not sufficient; overlap also needs pinned memory, free engine resources, and enough independent chunks in flight.
No — different streams are necessary but not sufficient for overlap. Concurrency additionally requires pinned host memory for the copy, enough free hardware resources on the relevant engines, and, in practice, enough independent chunks in flight to fill the pipeline.

**Q: Under Programmatic Dependent Launch, can the secondary kernel read the primary's output right after the primary calls `cudaTriggerProgrammaticLaunchCompletion`?**
**Short:** No. The trigger only permits the secondary to launch; its reads of the primary's output must come after `cudaGridDependencySynchronize()`, which waits for completion and flush.
No. `cudaTriggerProgrammaticLaunchCompletion()` is a launch permission, not a memory fence: the CUDA Programming Guide states that secondary blocks "might launch before data written by the primary kernel is visible". Only `cudaGridDependencySynchronize()` in the secondary returns after every primary grid has completed and flushed its results to global memory. A secondary that reads the primary's buffer before that call has a data race that passes most test runs and fails under load, when the primary's tail runs longer. cuBLAS hit this exact shape: CUDA 13.0 Update 2 through 13.3 Update 1 list a known write-after-read hazard when a preceding PDL kernel produces device-side `alpha`/`beta`. Put only work that is independent of the primary (weight loads, barrier init, descriptor prefetch) before the synchronize call.

**Q: What is a CUDA stream, in one sentence?**
**Short:** An in-order, asynchronous host-issued queue with no ordering guarantee relative to any other stream, which is exactly what enables concurrency.
A stream is an in-order, asynchronous queue of GPU operations issued from the host, where operations within one stream execute in the order enqueued but carry no ordering guarantee relative to any other stream. That lack of cross-stream ordering is precisely what makes concurrency possible.

**Q: How many copy engines does a typical data-center GPU like the A100 or H100 have, and why does that matter?**
**Short:** Query `cudaDeviceProp::asyncEngineCount` rather than assume — A100 and H100 both report 3, letting H2D, compute, and D2H run at once for a 3x overlap speedup.
Query it rather than assume: `cudaDeviceProp::asyncEngineCount` reports `1` if the device can overlap a copy in one direction with kernel execution and `2` or more if it can do H2D, D2H, and compute simultaneously — A100 and H100 both report `3`. Two or more is what allows a well-pipelined program to have H2D, compute, and D2H running at once on three different chunks, which is the mechanism behind the 3x asymptotic overlap speedup; on a part reporting `1`, the ceiling is 1.5x with three equal stages, because the one copy engine must do both transfers of each chunk (2 of the 3 stage-times).

**Q: What is the practical difference between the legacy default stream and the per-thread default stream?**
**Short:** The legacy default stream implicitly synchronizes with every blocking stream process-wide; the per-thread default stream gives each host thread its own private one.
The legacy default stream is a single, process-wide stream that implicitly synchronizes with every blocking stream on the device. The per-thread default stream, enabled via a compile flag, instead gives each host thread its own regular, non-synchronizing default stream — explicit non-default streams behave identically either way.

**Q: How do CUDA stream priorities actually affect scheduling?**
**Short:** `cudaStreamCreateWithPriority` tags a stream so the scheduler prefers dispatching its ready blocks first — a hint, not a preemption guarantee for running blocks.
`cudaStreamCreateWithPriority` tags a stream with a priority from `cudaDeviceGetStreamPriorityRange`, where a lower numeric value means higher priority. The scheduler then prefers dispatching ready blocks from the higher-priority stream when both streams have work ready — but it is a scheduling hint, not a preemption guarantee, so a low-priority block already executing on an SM is not interrupted mid-flight.

**Q: How do you express a fine-grained dependency between two streams without a full device synchronization?**
**Short:** Record a `cudaEvent_t` in the producing stream and call `cudaStreamWaitEvent` on the consuming stream, enforcing only that dependency while everything else runs free.
Record a `cudaEvent_t` in the producing stream via `cudaEventRecord`, then call `cudaStreamWaitEvent` on the consuming stream with that event. Only the specific dependency is enforced — every other operation queued on either stream that doesn't depend on that event remains free to run concurrently, unlike `cudaDeviceSynchronize`, which stalls everything.

**Q: What does Programmatic Dependent Launch overlap that plain stream ordering cannot, and what does it require?**
**Short:** It lets a dependent kernel launch and run its prologue while the previous kernel's tail is still executing in the same stream; it needs cc 9.0+ and `cudaLaunchKernelEx` with the PDL attribute.
Plain stream order starts kernel B only after every block of kernel A has exited, so the drain of A's last wave plus B's launch and prologue (shared-memory setup, `mbarrier` init, loading data that does not depend on A) is dead time between them. With PDL, B is launched with `cudaLaunchKernelEx` carrying `cudaLaunchAttributeProgrammaticStreamSerialization` with `programmaticStreamSerializationAllowed = 1`; once every block of A has called `cudaTriggerProgrammaticLaunchCompletion()` (or exited), B's blocks can start, run their prologue, and block in `cudaGridDependencySynchronize()` until A finishes. It needs compute capability 9.0 or newer, and a `<<<>>>` launch of B silently falls back to plain ordering. It pays off on chains of short kernels, such as an LLM decode step, where the inter-kernel gap is a visible share of each kernel's runtime; stream capture keeps it as a programmatic edge inside a CUDA graph.

**Q: What happens if too many streams each request large pinned-memory buffers?**
**Short:** Pinned memory is a finite, non-swappable OS resource, so over-allocating it can starve the rest of the system and degrade overall performance, not just the GPU.
Pinned (page-locked) memory is a finite, non-swappable OS resource, so over-allocating it can starve the rest of the system of usable memory and even degrade overall performance, not just GPU throughput. The practical guidance is to pin only the buffers actually on the hot transfer path, sized to what the pipeline needs, not the entire dataset.

**Q: How do streams relate to CUDA graphs?**
**Short:** A stream's exact operation sequence can be captured once into a CUDA graph and replayed with one cheap launch call, attacking per-launch CPU overhead on repeats.
A stream's exact sequence of operations can be captured once via `cudaStreamBeginCapture`/`cudaStreamEndCapture` into a CUDA graph. That graph is then instantiated and replayed with a single, much cheaper launch call on subsequent iterations — streams still express the underlying concurrency, while graphs attack the separate problem of per-launch CPU overhead when the same sequence repeats many times; see [cuda_graphs](../cuda_graphs/cuda_graphs.md) for the full mechanics.

**Q: Can a single stream be partially synchronized, waiting for only some of its queued operations?**
**Short:** Not directly — `cudaStreamSynchronize` waits for everything queued; waiting for one point requires recording an event and calling `cudaEventSynchronize` on it.
Not directly — `cudaStreamSynchronize` waits for everything currently queued in that stream. Waiting for a specific point requires recording an event at that point and calling `cudaEventSynchronize` on it, which blocks only until that particular marker has been reached, ignoring anything enqueued after it.

**Q: Are streams shared across multiple GPUs in a multi-GPU program?**
**Short:** No — a stream is bound to whichever device was active when it was created, so a multi-GPU pipeline must manage separate streams per device.
No — a stream is bound to whichever device is active (via `cudaSetDevice`) at the moment it is created, so a multi-GPU pipeline must create and manage separate streams per device. Coordinating work across those per-device streams for collective operations is the domain of [multi_gpu_programming_and_nccl](../multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md).

---

## 13. Best Practices

1. **Pin host memory before reaching for streams.** Streams and events accomplish nothing
   for overlap if the underlying `cudaMemcpyAsync` calls are secretly synchronous — verify
   pinned allocation first, always.
2. **Pass the stream argument to every launch and every async API call, every time.** A
   single omitted stream argument silently re-routes that operation to the synchronizing
   legacy default stream and can quietly undo an otherwise correct design.
3. **Prefer `cudaStreamSynchronize` or `cudaStreamWaitEvent` over `cudaDeviceSynchronize`.**
   Reach for the device-wide sync only when you genuinely need every stream to have
   finished, not as a reflexive "just to be safe" habit.
4. **Time GPU work with `cudaEvent_t`, never a CPU-side wall clock around an async call.**
   Events give GPU-clock-accurate elapsed time; CPU timers around asynchronous launches
   measure launch overhead, not execution time.
5. **Chunk generously when overlap is the goal.** A handful of large chunks captures only
   part of the theoretical speedup; more, smaller chunks push the achievable overlap toward
   the asymptotic ceiling set by the busiest single engine.
6. **Verify overlap actually happened in Nsight Systems.** Do not assume concurrency from
   source code alone — the timeline view shows directly whether copy and compute engines
   were simultaneously busy or secretly serialized.
7. **Never call a CUDA API from inside a `cudaLaunchHostFunc` callback.** Use the callback
   purely to update host-side state or signal a condition variable; enqueue any further GPU
   work from the original host thread.
8. **Consider CUDA graphs once the operation sequence stabilizes and repeats.** If the exact
   same chain of streamed operations runs every iteration of a hot loop, graph capture
   removes the remaining per-launch CPU dispatch cost — see [cuda_graphs](../cuda_graphs/cuda_graphs.md).

---

## 14. Case Study

**Scenario**: An image-processing service resizes and color-corrects incoming photo
uploads. Each photo is decoded on the CPU into a 12 MB float buffer, then must be copied to
the GPU, processed by a filter kernel (~8 ms of compute per photo on the target GPU), and
copied back for re-encoding. At peak, 200 photos/second arrive, and the first, naive GPU
port processes them one at a time on the default stream.

**Naive architecture (as first shipped):**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["Photo buffer\n12 MB, pageable"]) --> B["cudaMemcpy H2D\n(blocking)"]
    B --> C["filter_kernel\n(default stream)"]
    C --> D["cudaMemcpy D2H\n(blocking)"]
    D --> E(["Re-encode on CPU"])

    class A,E io
    class B,D req
    class C train
```

**Measured baseline**: with a pageable 12 MB buffer on PCIe Gen4 (~32 GB/s theoretical, but
pageable transfers typically achieve roughly half that due to the internal staging copy —
call it ~15 GB/s effective), H2D takes ~0.8 ms, D2H ~0.8 ms, kernel ~8 ms — total ~9.6 ms
per photo, fully serial. At 200 photos/sec the service needs 200 x 9.6 ms = 1,920 ms of GPU
time per wall-clock second — already over budget before accounting for launch overhead.

**BROKEN → FIX, with measured numbers:**

```cpp
// BROKEN: pageable buffer, no explicit stream, one photo processed start-to-finish
// before the next begins -- exactly the Section 5 "serial" timeline pattern.
void broken_photo_pipeline(float* h_photo_pageable, float* h_result_pageable, int n) {
    float* d_photo;
    cudaMalloc(&d_photo, n * sizeof(float));
    cudaMemcpy(d_photo, h_photo_pageable, n * sizeof(float), cudaMemcpyHostToDevice);
    filter_kernel<<<(n + 255) / 256, 256>>>(d_photo, n);
    cudaMemcpy(h_result_pageable, d_photo, n * sizeof(float), cudaMemcpyDeviceToHost);
    cudaFree(d_photo);
    // Measured: ~9.6 ms/photo, fully serial -- caps throughput well under the
    // 200 photos/sec target regardless of how many CPU threads submit work,
    // because every submission still funnels through the synchronizing
    // default stream and a staged, pageable copy.
}
```

```cpp
// FIX: pinned double-buffered photo pool + a small ring of non-default streams,
// each photo assigned round-robin so H2D/compute/D2H of DIFFERENT photos overlap.
constexpr int NUM_STREAMS = 4;

struct PhotoPipeline {
    cudaStream_t streams[NUM_STREAMS];
    float* h_pinned_in[NUM_STREAMS];   // pinned, reused round-robin
    float* h_pinned_out[NUM_STREAMS];
    float* d_buf[NUM_STREAMS];

    void init(int n) {
        for (int i = 0; i < NUM_STREAMS; ++i) {
            cudaStreamCreate(&streams[i]);
            cudaMallocHost(&h_pinned_in[i], n * sizeof(float));   // PINNED
            cudaMallocHost(&h_pinned_out[i], n * sizeof(float));  // PINNED
            cudaMalloc(&d_buf[i], n * sizeof(float));
        }
    }

    void submit_photo(const float* decoded_photo, int n, int photo_index) {
        int slot = photo_index % NUM_STREAMS;
        cudaStream_t s = streams[slot];
        // Wait for the photo that used this slot before, and take its result,
        // or the memcpy overwrites a buffer that its H2D copy still reads.
        if (photo_index >= NUM_STREAMS) {
            CUDA_CHECK(cudaStreamSynchronize(s));
            consume_result(h_pinned_out[slot], photo_index - NUM_STREAMS);
        }
        memcpy(h_pinned_in[slot], decoded_photo, n * sizeof(float));  // CPU-side, cheap
        cudaMemcpyAsync(d_buf[slot], h_pinned_in[slot], n * sizeof(float),
                         cudaMemcpyHostToDevice, s);
        filter_kernel<<<(n + 255) / 256, 256, 0, s>>>(d_buf[slot], n);
        cudaMemcpyAsync(h_pinned_out[slot], d_buf[slot], n * sizeof(float),
                         cudaMemcpyDeviceToHost, s);
    }
};
// Measured: pinned H2D/D2H at ~28 GB/s effective (close to full PCIe Gen4
// bandwidth) drops each transfer to ~0.43 ms; with 4 streams pipelining
// photos, steady-state throughput approaches the compute-bound ceiling of
// 1 / 8 ms = 125 photos/sec/GPU -- 2 GPUs clear the 200/sec target with 25%
// headroom, against 4% for the same 2 GPUs under the serial, pageable baseline.
```

**Metrics comparison:**

| Path | H2D | Kernel | D2H | Effective throughput ceiling | GPUs needed for 200/sec |
|------|-----|--------|-----|-------------------------------|--------------------------|
| Naive (pageable, default stream) | ~0.8 ms | ~8 ms | ~0.8 ms | ~104 photos/sec/GPU (1 / 9.6 ms) | ~2 (with no margin) |
| Pinned + 4 streams (pipelined) | ~0.43 ms (hidden) | ~8 ms (the bound) | ~0.43 ms (hidden) | ~125 photos/sec/GPU (1 / 8 ms) | ~2 (with headroom) |

**Stated plainly.** The two throughput numbers in that table come from two different
operators applied to the same three stage times: serial throughput is `1 / (H2D + K + D2H)`
— a **sum** — while pipelined throughput is `1 / max(H2D, K, D2H)` — a **max**. "Overlap
does not delete the transfer cost; it demotes the transfer from an addend to a loser in a
max()."

That framing answers the question the table only implies — *which* stage is worth
optimizing. In a sum, every stage matters proportionally. In a max, only the largest one
does, and shaving anything off the other two changes the answer by exactly zero.

| Symbol | What it is |
|--------|------------|
| `H2D` | Host-to-device copy time for one photo. `0.8 ms` pageable, `0.43 ms` pinned |
| `K` | Kernel time for one photo. `8 ms` — fixed by the filter, unchanged by any stream work |
| `D2H` | Device-to-host copy of the result. Same size, so same cost as `H2D` |
| `1 / (H2D + K + D2H)` | Serial ceiling. Every stage is on the critical path |
| `1 / max(H2D, K, D2H)` | Pipelined ceiling. Only the slowest engine is on the critical path |
| `photos_per_sec / ceiling` | GPUs required to hold the 200 photos/sec target |

**Walk one example.** The same 12 MB photo through both formulas, with bytes divided by
bandwidth to get each transfer:

```
  pageable H2D : 12 MB / 15 GB/s  = 0.80 ms      (staging copy halves PCIe Gen4)
  pinned   H2D : 12 MB / 28 GB/s  = 0.43 ms      (near full PCIe Gen4)

  serial    : 0.80 + 8.00 + 0.80  = 9.60 ms  ->  1000 / 9.60  = 104.2 photos/sec
  pipelined : max(0.43, 8.00, 0.43) = 8.00 ms ->  1000 / 8.00  = 125.0 photos/sec

  GPUs for 200/sec :  200 / 104.2 = 1.92   (2 GPUs, 4% headroom -- one hiccup and it misses)
                      200 / 125.0 = 1.60   (2 GPUs, 25% headroom)
```

**What pinning alone would have bought, and why it is not enough.** Swapping to pinned
memory without streams still leaves a *sum*: `0.43 + 8.00 + 0.43 = 8.86 ms`, or 112.9
photos/sec — it recovers 8.7 of the 20.8 photos/sec on the table, less than half. Pinning
makes the transfers faster; only the streams make them free. Note also that transfers were
never the dominant cost here — they are `1.6 / 9.6 = 16.7%` of serial time, so 16.7% is the
absolute most any transfer optimization could ever return. Both facts are worth carrying
into an interview, because the instinct is to reach for pinned memory as the fix and stop
there.

**Resolution**: switching to pinned, double-buffered host memory and a 4-stream
round-robin pipeline moves the bottleneck from "serial transfer + compute" to purely
"compute," which is the best a fixed kernel can do without further kernel-level
optimization (coalescing, occupancy tuning — see the Performance Engineering phase). The
transfer cost never disappears; it is simply moved off the critical path, overlapping with
the compute of neighboring photos exactly as in §5's pipelined timeline.

**Discussion questions:**
1. If the filter kernel were optimized down to 2 ms of compute per photo, would adding more
   streams still help, and what would eventually become the new bottleneck?
2. How would you decide the right number of streams (`NUM_STREAMS`) for this pipeline as a
   function of per-stage timing, rather than picking 4 arbitrarily?
3. If photos arrived from 8 independent upload threads, would per-thread default streams
   (`--default-stream per-thread`) simplify or complicate this design compared to the
   explicit stream ring shown here?

---

**See also**: [memory_management_and_data_transfer](../memory_management_and_data_transfer/memory_management_and_data_transfer.md)
for the pinned-vs-pageable and unified-memory mechanics this module assumes as a
prerequisite; [cuda_graphs](../cuda_graphs/cuda_graphs.md) for capturing a stable stream sequence to
eliminate remaining per-launch CPU overhead; and
[multi_gpu_programming_and_nccl](../multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md) for extending streams
and events across multiple devices via P2P and NCCL collectives.
