# Case Study: Implement GPU Radix Sort and Top-K

## Intuition

> **Design intuition**: A comparison sort asks "is a less than b?" about n log n times. A radix
> sort never compares two keys. It reads each key, looks at 8 of its bits, and asks "which of
> 256 buckets does this go in?". On a GPU that question is cheap and the answer for one key does
> not depend on any other key, so the whole problem turns into counting and moving bytes. The
> sort is a sequence of histograms, prefix sums and scatters. That is why a fast GPU sort is
> a memory-bandwidth problem, and why its main enemy is the number of times it reads and writes
> the array.
>
> Top-k is the same machine with one change. You do not need the whole order. You need to know
> which bucket the k-th largest key falls in, so you count, find that bucket, throw away
> everything else, and repeat on the next 8 bits. Most of the array is gone after the first pass.

**Key insight**: Least-significant-digit (LSD) radix sort is correct only if every pass is
**stable**: keys with the same digit must leave the pass in the order they entered it. Each pass
sorts by one digit and relies on the previous passes for everything below it. A scatter that
claims output slots with `atomicAdd` partitions each digit correctly and destroys that order, so
the result passes a one-byte test and fails on real keys. Stability is the hard part of the
kernel, and it is a block-level ranking problem: each thread must know how many keys before it,
in input order, share its digit.

The second insight is about traffic. The classic GPU radix sort does two passes over the data per
digit (count, then scatter), which is about 3n memory operations per digit. Onesweep (Adinets and
Merrill, NVIDIA, 2022) folds the count into the scatter with a single-pass prefix sum
(decoupled look-back) and gets to about 2n. On a bandwidth-bound kernel that one change is the
whole speedup: the paper reports about 1.5x over the previous CUB sort.

Boundary: the scan and histogram building blocks are taught in
[`parallel_patterns_reduction_scan_histogram`](../parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md).
The algorithm survey (segmented sort, sparse formats, graph traversal, hash tables, ANN indexes)
is in [`gpu_algorithms_sort_sparse_graph_and_search`](../gpu_algorithms_sort_sparse_graph_and_search/gpu_algorithms_sort_sparse_graph_and_search.md).
This file owns one radix sort and one top-k kernel, built and measured end to end. The
retrieval use of top-k is in [Build a GPU ANN Search Kernel](build_a_gpu_ann_search_kernel.md).

---

## 1. Requirements Clarification

### Functional Requirements

- **Device-wide sort.** Sort `n` keys in device memory, keys-only and key-value pairs. Key types:
  `uint32`, `int32`, `float32`, and 64-bit keys for the pairs case. Ascending and descending.
- **Stable.** Equal keys keep their input order. Callers sort `(score, item_id)` pairs and then
  sort again by a second key, which is wrong without stability.
- **Partial-bit sort.** Sort only bits `[begin_bit, end_bit)` when the caller knows the key range,
  so a 24-bit key costs 3 digit passes and not 4.
- **Batched top-k.** For each row of a `B x N` matrix, return the `k` largest (or smallest)
  values and their column indices. Two shapes must be fast:
  - LLM sampling: `B = 256` rows, `N = 128,256` (a 128K-token vocabulary), `k = 50`, FP32 logits.
  - Retrieval re-ranking: `B = 32` queries, `N = 4,000,000` candidate scores, `k = 100`.
- **Correct float order.** `-inf < negatives < -0.0 <= +0.0 < positives < +inf`, with a stated
  policy for NaN.

### Non-Functional Requirements

- **Sort throughput within 2x of the bandwidth floor** on a 256M-key `uint32` sort on an H100
  SXM (3.35 TB/s HBM3). The floor is derived in section 2.
- **Top-k at least 5x faster than a full segmented sort** of the same rows, because "just sort
  and slice" is the baseline every reviewer will ask about.
- **Bitwise reproducible sort.** A sort has one correct answer, so the output must match the CPU
  reference exactly, for every input distribution in the test set.
- **Top-k returns exactly k elements per row**, including when many values tie with the k-th one.
  Which tied elements are returned may vary between runs unless the caller asks for a tie rule.
- Temporary storage stated up front and allocated once, never inside the hot loop.

### Out of Scope

- Comparison-based sorts for arbitrary user comparators (merge sort is the right tool there, and
  CUB's `DeviceMergeSort` covers it).
- Multi-GPU and out-of-core sorting. The array fits in one GPU's memory here.
- Choosing the sampling policy (temperature, top-p) that consumes the top-k. That belongs to
  [`llm/inference_and_decoding`](../../llm/inference_and_decoding/inference_and_decoding.md).

---

## 2. Scale Estimation

### Reference hardware

| Symbol | Value | Source of the number |
|---|---|---|
| HBM bandwidth | 3.35 TB/s | H100 SXM HBM3 |
| SMs | 132 | H100 SXM |
| L2 cache | 50 MB | H100 |
| Shared memory | 228 KB per SM, 227 KB per block | CUDA Programming Guide, cc 9.0 |
| Max threads | 2,048 per SM, 1,024 per block | cc 9.0 |

### The sort: bytes moved per approach

`n = 268,435,456` keys (256M), 4 bytes each, so one full read of the array is 1.07 GB. With 8-bit
digits a 32-bit key needs 4 passes.

```
  classic reduce-then-scan, per digit pass:
      read keys to count digits          n
      read keys again, write scattered   2n
      total                              ~3n accesses  = 3 * 1.07 GB = 3.22 GB
  4 passes                                             = 12.9 GB
  floor at 3.35 TB/s                                   = 3.85 ms   -> 69.8 GKey/s

  Onesweep:
      one upfront pass computes all 4 digit histograms   n         = 1.07 GB
      per digit pass: read + scattered write             2n        = 2.15 GB
  1.07 + 4 * 2.15                                                  = 9.66 GB
  floor at 3.35 TB/s                                               = 2.88 ms   -> 93.2 GKey/s
```

The floor ignores the per-tile counts array and the fact that scattered writes are not fully
coalesced, so real kernels land below it. As a calibration point, the Onesweep paper reports
29.4 GKey/s on an A100 for 256M random 32-bit keys. The same 9.66 GB at A100 bandwidth
(1.56 TB/s for the 40 GB part, 2.04 TB/s for the 80 GB part) gives a floor of 43 to 57 GKey/s, so
the published kernel runs at roughly half to two thirds of its floor. Use that ratio as the
realistic target, not the floor itself.

### How the shape of the key changes the cost

| Case | Passes | Bytes moved (Onesweep model) | Floor on H100 |
|---|---|---|---|
| 32-bit keys only | 4 | 9.66 GB | 2.88 ms |
| 32-bit keys, `end_bit = 24` | 3 | 1.07 + 3 x 2.15 = 7.52 GB | 2.24 ms |
| 32-bit key + 32-bit value | 4 | 1.07 + 4 x 4.29 = 18.3 GB | 5.45 ms |
| 64-bit key + 32-bit value | 8 | 2.15 + 8 x 6.44 = 53.7 GB | 16.0 ms |

Two rules fall out of this table. Every extra key bit you sort costs a pass, so pass `end_bit`
whenever the range is known. And a payload rides along on every pass, so sort a 4-byte index as
the value and gather the real payload once at the end, never a 64-byte struct.

### Top-k: sort and slice versus select

LLM sampling shape: `256 x 128,256` FP32 logits is 32.8M elements, 131 MB.

```
  one read of all rows                         131 MB    ->  39 us
  segmented radix sort of (value, index):
      8 bytes per element, read + write per pass, 4 passes
      32.8M * 8 B * 2 * 4                      2.10 GB   -> 627 us
  radix select, re-reading every row each pass:
      4 counting passes + 1 gather pass        657 MB    -> 196 us
  radix select with filtering after pass 1:
      1 counting pass + candidates (~V/256 per row) + 1 gather pass
                                               ~263 MB   ->  ~79 us
```

Selection beats sorting by about 8x on this shape because it never writes the array. The
retrieval shape (`32 x 4M`, 512 MB) has the same ratio with bigger absolute numbers: one read
costs 153 us, so a select near 2 reads costs about 310 us and a sort of the pairs costs about
2.4 ms.

### Parallelism per shape

256 rows of 128K with one 1,024-thread block per row is 256 blocks. An H100 holds 2 such blocks
per SM (2,048 threads), so 264 slots, and the whole batch runs in one wave. The retrieval shape
has only 32 rows: one block per row would use 32 of 132 SMs, so each row must be split across
many blocks. The kernel has to change its decomposition with the shape, and section 4.5 shows
both.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    IN(["Input keys<br/>float / int / uint"]) --> XF(["Key transform<br/>bits sort as uint"])
    XF --> HIST(["Upfront histogram<br/>all digits, one read"])
    HIST --> SCAN(["Digit scan<br/>bin start offsets"])
    SCAN --> PASS(["Digit pass x4<br/>rank + look-back + scatter"])
    PASS --> INV(["Inverse transform<br/>uint back to float"])
    INV --> OUT(["Sorted keys<br/>+ payload"])

    classDef io fill:#61afef,stroke:#528bff,color:#282c34
    classDef proc fill:#98c379,stroke:#7a9f5f,color:#282c34
    classDef warn fill:#e5c07b,stroke:#d19a66,color:#282c34
    class IN,OUT io
    class XF,INV,SCAN proc
    class HIST,PASS warn
```

The two amber stages touch the full array. Everything else touches a 256-entry table or works in
registers. The key transform and its inverse are fused into the first and last pass in a real
kernel, so they cost no extra traffic.

Top-k reuses the first two stages and replaces the scatter with a filter:

```mermaid
flowchart LR
    ROW(["Row of N scores"]) --> PICK{"k and N?"}
    PICK -->|"k <= 256,<br/>short rows"| WS(["Warp select<br/>register queues"])
    PICK -->|"large k or<br/>long rows"| RS(["Radix select<br/>histogram top digit"])
    RS --> FIND(["Find bucket<br/>holding k-th key"])
    FIND --> FILT(["Filter candidates<br/>next digit"])
    FILT --> FIND
    FILT --> GATH(["Gather > k-th<br/>+ ties up to k"])
    WS --> TOPK(["k values + indices"])
    GATH --> TOPK

    classDef io fill:#61afef,stroke:#528bff,color:#282c34
    classDef proc fill:#98c379,stroke:#7a9f5f,color:#282c34
    classDef warn fill:#e5c07b,stroke:#d19a66,color:#282c34
    classDef mem fill:#c678dd,stroke:#a758c0,color:#282c34
    class ROW,TOPK io
    class WS,FIND,GATH proc
    class RS,FILT warn
    class PICK mem
```

This is the same split that RAFT and cuVS make in `select_k`: the `kRadix*` algorithms are the
radix path and the `kWarp*` algorithms are the warp-select path, with `kAuto` choosing by shape.

### Where the time goes in one digit pass

```
  one tile = 4,096 keys, one 256-thread block

  load 4,096 keys (coalesced)          |#####                |  read n
  compute digit, rank inside the tile  |  ##                 |  registers + shared
  look back for global digit offset    |    #                |  256 status words
  scatter 4,096 keys to 256 buckets    |     ######          |  write n, partly coalesced
```

The scatter is the expensive half. Keys with the same digit inside one tile go to consecutive
addresses, so a tile writes 256 runs of about 16 keys each for uniform input. Each run is about
64 bytes, so a write fills half of a 128-byte line on average. This is why the tile must be large:
a larger tile gives longer runs and better-coalesced writes. The kernel must first order the whole
tile by digit in shared memory, as CUB's Onesweep does. The baseline in section 4.2 stores one
256-key round at a time, about one key per bucket, so its runs form only if L2 merges the rounds.
The sector and line sizes are in
[`cross_cutting/cuda_memory_hierarchy_reference.md`](cross_cutting/cuda_memory_hierarchy_reference.md).

---

## 4. Component Deep Dives

### 4.1 Making float bits sort as unsigned integers

A radix sort works on unsigned bit patterns. IEEE-754 floats are sign-magnitude, so their raw bits
do not sort correctly as `uint32`: every negative number has the top bit set and lands above every
positive number, and negatives come out in reverse order of magnitude.

```cuda
// BROKEN: reinterpret the bits and sort them as uint32.
__device__ uint32_t to_key_broken(float f) { return __float_as_uint(f); }

// Input:  { -2.0f, -1.0f, 0.5f, 3.0f }
// Bits:   0xC0000000, 0xBF800000, 0x3F000000, 0x40400000
// Sorted as uint32:  0.5, 3.0, -1.0, -2.0      <- wrong twice
```

The fix flips the sign bit of positives (so they move above all negatives) and flips every bit of
negatives (so a larger magnitude gives a smaller key):

```cuda
// FIX: order-preserving map from float to uint32, and its inverse.
__device__ __forceinline__ uint32_t to_key(float f) {
    uint32_t u = __float_as_uint(f);
    uint32_t mask = (u & 0x80000000u) ? 0xFFFFFFFFu : 0x80000000u;
    return u ^ mask;
}

__device__ __forceinline__ float from_key(uint32_t k) {
    uint32_t mask = (k & 0x80000000u) ? 0x80000000u : 0xFFFFFFFFu;
    return __uint_as_float(k ^ mask);
}

// Input:  { -2.0f, -1.0f, 0.5f, 3.0f }
// Keys:   0x3FFFFFFF, 0x407FFFFF, 0xBF000000, 0xC0400000
// Sorted: -2.0, -1.0, 0.5, 3.0
```

Three consequences of this map that the test set must cover:

| Input | Key | Effect |
|---|---|---|
| `-0.0f` (`0x80000000`) | `0x7FFFFFFF` | Sorts just below `+0.0f` (`0x80000000`). They are equal as floats but not as keys, so a "stable" sort still separates them |
| `+NaN` (`0x7FC00000`) | `0xFFC00000` | Sorts above `+inf` (`0xFF800000`) |
| `-NaN` (`0xFFC00000`) | `0x003FFFFF` | Sorts below `-inf` (`0x007FFFFF`) |

If the caller needs NaN last for both signs, canonicalize NaN to `+NaN` in the transform. For
descending order, complement the key (`~to_key(f)`) and keep the sort ascending, which keeps the
sort stable. Reversing an ascending result afterwards reverses the order of equal keys and breaks
stability. Signed integers need only the sign bit flipped: `u ^ 0x80000000u`.

### 4.2 The digit pass, and the race that makes it wrong

The first version every team writes counts digits, scans the counts into bucket start offsets,
and then claims output slots with an atomic:

```cuda
// BROKEN: correct partition by the current digit, wrong order inside each bucket.
// bin_cursor[d] starts at the exclusive prefix sum of the global digit counts.
__global__ void scatter_atomic(const uint32_t* in, uint32_t* out, uint32_t n,
                               int shift, uint32_t* bin_cursor) {
    uint32_t i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < n) {
        uint32_t d = (in[i] >> shift) & 0xFF;
        out[atomicAdd(&bin_cursor[d], 1u)] = in[i];
    }
}
```

Every key lands in the correct bucket for the current digit. The order inside a bucket is the order
in which the atomics happened to land, which depends on warp scheduling. LSD sort needs that order
to be the input order, because the input order holds the result of every earlier pass:

```
  keys (16-bit for the example), sorted LSD with 8-bit digits

  input                     0x0102   0x0101
  pass 1, low byte          0x0101   0x0102     <- correct, 0x01 before 0x02
  pass 2, high byte         both keys have digit 0x01, same bucket
     stable scatter         0x0101   0x0102     <- keeps pass-1 order: sorted
     atomic scatter         0x0102   0x0101     <- either order can win: not sorted
```

<!-- clip atomic-scatter-undoes-the-low-byte -->

This bug survives a surprising amount of testing. A test with keys below 256 runs one pass, and a
single pass of the broken kernel is a correct partition, so the test passes. A test that only
checks "output is a permutation of input" passes. The failure appears on multi-byte keys and is
nondeterministic, so it also slips through a test that runs once.

The fix is to compute each key's rank inside its bucket from input order. Inside one tile, a key's
output position is:

```
  position = global start of its digit
           + count of this digit in all earlier tiles
           + count of this digit earlier in this tile (input order)
```

The first two terms come from a scan over per-tile digit counts. The third is a stable local rank,
and warp match instructions compute it without any atomics on the key path:

```cuda
#include <cub/cub.cuh>
#include <cstdint>
#include <utility>

constexpr int RADIX_BITS = 8;
constexpr int BINS   = 1 << RADIX_BITS;   // 256
constexpr int BLOCK  = 256;               // one thread per bin in the scans below
constexpr int WARPS  = BLOCK / 32;
constexpr int ROUNDS = 16;
constexpr int TILE   = BLOCK * ROUNDS;    // 4,096 keys per tile

// Kernel 1: per-tile digit counts, stored digit-major so one flat scan gives offsets.
__global__ void tile_histogram(const uint32_t* __restrict__ keys, uint32_t n, int shift,
                               uint32_t* __restrict__ counts, uint32_t num_tiles) {
    __shared__ uint32_t hist[BINS];
    hist[threadIdx.x] = 0;
    __syncthreads();
    const uint32_t base = blockIdx.x * TILE;
    for (int r = 0; r < ROUNDS; ++r) {
        uint32_t i = base + r * BLOCK + threadIdx.x;
        if (i < n) atomicAdd(&hist[(keys[i] >> shift) & (BINS - 1)], 1u);
    }
    __syncthreads();
    counts[threadIdx.x * num_tiles + blockIdx.x] = hist[threadIdx.x];
}

// Kernel 3: stable scatter. offsets = exclusive scan of counts (kernel 2 is CUB's scan).
__global__ void stable_scatter(const uint32_t* __restrict__ keys_in,
                               uint32_t* __restrict__ keys_out,
                               const uint32_t* __restrict__ vals_in,
                               uint32_t* __restrict__ vals_out,
                               uint32_t n, int shift,
                               const uint32_t* __restrict__ offsets, uint32_t num_tiles) {
    __shared__ uint32_t warp_counts[WARPS][BINS];
    __shared__ uint32_t running[BINS];
    const int lane = threadIdx.x & 31;
    const int warp = threadIdx.x >> 5;

    running[threadIdx.x] = offsets[threadIdx.x * num_tiles + blockIdx.x];
    const uint32_t base = blockIdx.x * TILE;

    for (int r = 0; r < ROUNDS; ++r) {
        for (int w = 0; w < WARPS; ++w) warp_counts[w][threadIdx.x] = 0;
        __syncthreads();

        const uint32_t i = base + r * BLOCK + threadIdx.x;
        const bool valid = i < n;
        const uint32_t key = valid ? keys_in[i] : 0;
        const uint32_t digit = valid ? (key >> shift) & (BINS - 1) : BINS;  // BINS = no digit

        // Lanes holding the same digit, and how many of them come before this lane.
        const uint32_t peers = __match_any_sync(0xFFFFFFFFu, digit);
        const uint32_t rank_in_warp = __popc(peers & ((1u << lane) - 1));
        if (valid && rank_in_warp == 0) warp_counts[warp][digit] = __popc(peers);
        __syncthreads();

        // Thread t owns digit t. Scan across warps in warp order: this keeps input order.
        uint32_t sum = running[threadIdx.x];
        for (int w = 0; w < WARPS; ++w) {
            uint32_t c = warp_counts[w][threadIdx.x];
            warp_counts[w][threadIdx.x] = sum;
            sum += c;
        }
        running[threadIdx.x] = sum;
        __syncthreads();

        if (valid) {
            const uint32_t pos = warp_counts[warp][digit] + rank_in_warp;
            keys_out[pos] = key;
            vals_out[pos] = vals_in[i];
        }
        __syncthreads();
    }
}
```

Why this is stable: rounds run in input order, warps are scanned in warp order inside a round, and
lanes are ranked in lane order inside a warp. Input index `base + r * 256 + tid` grows in exactly
that order, so equal digits leave in input order. `__match_any_sync` needs compute capability 7.0
or newer. The histogram kernel may use shared-memory atomics because a count does not depend on
order. Only the position assignment must be ordered.

The host loop, with the error-check idiom from
[`cross_cutting/cuda_error_handling_and_launch_config_patterns.md`](cross_cutting/cuda_error_handling_and_launch_config_patterns.md):

```cuda
void radix_sort_pairs(uint32_t* d_keys, uint32_t* d_keys_alt,
                      uint32_t* d_vals, uint32_t* d_vals_alt,
                      uint32_t n, int end_bit, cudaStream_t s) {
    const uint32_t num_tiles = (n + TILE - 1) / TILE;
    uint32_t *d_counts, *d_offsets;
    CUDA_CHECK(cudaMallocAsync(&d_counts,  sizeof(uint32_t) * BINS * num_tiles, s));
    CUDA_CHECK(cudaMallocAsync(&d_offsets, sizeof(uint32_t) * BINS * num_tiles, s));

    size_t temp_bytes = 0;
    CUDA_CHECK(cub::DeviceScan::ExclusiveSum(nullptr, temp_bytes, d_counts, d_offsets,
                                             BINS * num_tiles, s));
    void* d_temp;
    CUDA_CHECK(cudaMallocAsync(&d_temp, temp_bytes, s));

    for (int shift = 0; shift < end_bit; shift += RADIX_BITS) {
        tile_histogram<<<num_tiles, BLOCK, 0, s>>>(d_keys, n, shift, d_counts, num_tiles);
        CUDA_CHECK(cudaGetLastError());
        CUDA_CHECK(cub::DeviceScan::ExclusiveSum(d_temp, temp_bytes, d_counts, d_offsets,
                                                 BINS * num_tiles, s));
        stable_scatter<<<num_tiles, BLOCK, 0, s>>>(d_keys, d_keys_alt, d_vals, d_vals_alt,
                                                   n, shift, d_offsets, num_tiles);
        CUDA_CHECK(cudaGetLastError());
        std::swap(d_keys, d_keys_alt);
        std::swap(d_vals, d_vals_alt);
    }
    // After an odd number of passes the result is in the caller's alt buffers.
    CUDA_CHECK(cudaFreeAsync(d_temp, s));
    CUDA_CHECK(cudaFreeAsync(d_offsets, s));
    CUDA_CHECK(cudaFreeAsync(d_counts, s));
}
```

For 256M keys this is 65,536 tiles and a 64 MB counts array that is written, scanned and read on
every pass. That array, plus the second read of the keys in `tile_histogram`, is the 3n traffic of
section 2. This kernel is the correct baseline. It is not the fast one.

### 4.3 Onesweep: one read and one write per digit

Onesweep removes the per-pass histogram kernel and the counts scan with two changes.

1. **All digit histograms in one upfront pass.** A single kernel reads every key once and counts
   all four 8-bit digits at the same time into four 256-bin tables. A scan of each table gives the
   global start of every digit for every pass. That costs n reads once, not n reads per pass.
2. **Decoupled look-back for the per-tile term.** The term "count of this digit in all earlier
   tiles" is a prefix sum across tiles. Each tile publishes its own digit counts in a status word
   and reads its predecessors' words, in the same pass that scatters the keys.

```
  status words for digit d, one per tile, in tile order

  tile:      0          1          2          3          4  (this tile)
  word:   [P:812]    [P:1640]   [L:803]    [L:829]    [ ? ]
           ^ inclusive prefix              ^ local count only

  tile 4 walks left:  829 (L) + 803 (L) + 1640 (P, stop)  = 3272 keys before it
  tile 4 publishes:   [L:its count] first, then [P:3272 + its count]
```

<!-- clip look-back-stops-at-the-first-prefix -->

A tile does not wait for its predecessor to finish. It adds local counts while it walks and stops
at the first inclusive prefix it finds. The status word packs a 2-bit flag and a 30-bit count into
one 32-bit value, so a single atomic store publishes both. That is why no extra fence is needed
between the value and the flag:

```cuda
constexpr uint32_t FLAG_NONE   = 0u;
constexpr uint32_t FLAG_LOCAL  = 1u << 30;
constexpr uint32_t FLAG_PREFIX = 2u << 30;
constexpr uint32_t VALUE_MASK  = (1u << 30) - 1;

// Called by thread `digit` of tile `tile`. Returns keys of this digit in earlier tiles.
__device__ uint32_t look_back(uint32_t* status, uint32_t tile, uint32_t digit,
                              uint32_t local_count) {
    uint32_t* mine = &status[(size_t)tile * BINS + digit];
    atomicExch(mine, FLAG_LOCAL | local_count);          // later tiles may use this now

    uint32_t exclusive = 0;
    for (int64_t t = (int64_t)tile - 1; t >= 0;) {
        uint32_t s = atomicOr(&status[(size_t)t * BINS + digit], 0u);  // read through L2
        uint32_t flag = s & ~VALUE_MASK;
        if (flag == FLAG_NONE) continue;                 // predecessor not published: spin
        exclusive += s & VALUE_MASK;
        if (flag == FLAG_PREFIX) break;                  // inclusive prefix found
        --t;                                             // local count only: keep walking
    }
    atomicExch(mine, FLAG_PREFIX | (exclusive + local_count));
    return exclusive;
}
```

Two constraints come with this design and both are easy to miss.

- **Tile ids must follow scheduling order.** A tile spins until its predecessor publishes. If the
  tile id were `blockIdx.x` and the hardware made block 9,000 resident before block 8,999, and
  every SM were full of blocks waiting on block 8,999, the kernel would hang. The fix is to take
  the tile id from a global `atomicAdd` counter as the first action of each block, so a tile id is
  only handed to a block that is already running.
- **The count field is finite.** 30 bits holds about 1.07 billion. CUB's Onesweep dispatcher
  processes the input in portions of just under 2^28 keys (`PORTION_SIZE` in
  `dispatch_radix_sort.cuh`) and runs the look-back per portion.

The paper uses 8-bit digits, so a 32-bit key takes 4 digit passes plus the upfront histogram, which
is the 9.66 GB of section 2. Look-back and scan theory are in the
[scan section of the parallel patterns module](../parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md).

### 4.4 Using the library version

In production, call CUB. In CCCL 3.5 its `DeviceRadixSort` dispatches the Onesweep kernel, and
it handles every key type, the portions, the tile counter and the tuning per architecture.

```cuda
#include <cub/cub.cuh>

// Keys and values with ping-pong buffers. DoubleBuffer avoids a final copy:
// CUB flips the selector, so read the result from d_keys.Current().
void sort_scores(float* d_k0, float* d_k1, uint32_t* d_v0, uint32_t* d_v1,
                 int n, cudaStream_t s) {
    cub::DoubleBuffer<float>    d_keys(d_k0, d_k1);
    cub::DoubleBuffer<uint32_t> d_vals(d_v0, d_v1);

    size_t temp_bytes = 0;
    CUDA_CHECK(cub::DeviceRadixSort::SortPairsDescending(
        nullptr, temp_bytes, d_keys, d_vals, n, 0, sizeof(float) * 8, s));
    void* d_temp;
    CUDA_CHECK(cudaMallocAsync(&d_temp, temp_bytes, s));
    CUDA_CHECK(cub::DeviceRadixSort::SortPairsDescending(
        d_temp, temp_bytes, d_keys, d_vals, n, 0, sizeof(float) * 8, s));
    CUDA_CHECK(cudaFreeAsync(d_temp, s));
    // Result: d_keys.Current(), d_vals.Current()
}
```

The `begin_bit` and `end_bit` arguments are the partial-bit sort of section 2. For a key known to
be below 2^24, pass `0, 24` and the sort runs 3 digit passes. CUB does the float transform of
section 4.1 inside the kernel.

The Python side reaches the same kernels:

```python
import torch

x = torch.randn(256 * 1024 * 1024, device="cuda")
keys, perm = torch.sort(x, stable=True)                 # CUB radix sort underneath

logits = torch.randn(256, 128_256, device="cuda")
vals, idx = torch.topk(logits, k=50, dim=-1, sorted=True)   # radix select, then sort the 50
```

`torch.topk` on CUDA finds the k-th value with a radix select
(`aten/src/ATen/native/cuda/SortingRadixSelect.cuh`, 2 bits per digit) and then gathers. It does
not sort the row.

### 4.5 Radix select for top-k

The select kernel runs the radix idea from the top digit down and keeps only the bucket that holds
the k-th key. One block per row fits the sampling shape (256 rows, section 2):

```cuda
// One block per row. Returns the k largest values and their column indices, unsorted.
template <int THREADS>
__global__ void __launch_bounds__(THREADS)
topk_radix_select(const float* __restrict__ x, int N, int k,
                  float* __restrict__ out_val, int* __restrict__ out_idx) {
    __shared__ uint32_t hist[256];
    __shared__ uint32_t s_prefix, s_mask, s_need;
    __shared__ uint32_t s_out, s_ties;
    const float* row = x + (size_t)blockIdx.x * N;

    if (threadIdx.x == 0) { s_prefix = 0; s_mask = 0; s_need = k; s_out = 0; s_ties = 0; }

    for (int shift = 24; shift >= 0; shift -= 8) {
        for (int b = threadIdx.x; b < 256; b += THREADS) hist[b] = 0;
        __syncthreads();
        const uint32_t prefix = s_prefix, mask = s_mask;
        for (int i = threadIdx.x; i < N; i += THREADS) {
            uint32_t key = to_key(row[i]);
            if ((key & mask) == prefix) atomicAdd(&hist[(key >> shift) & 0xFF], 1u);
        }
        __syncthreads();
        if (threadIdx.x == 0) {                 // walk buckets from the largest digit down
            uint32_t need = s_need;
            int b = 255;
            for (; b > 0 && hist[b] < need; --b) need -= hist[b];
            s_need = need;                      // how many keys to take from bucket b
            s_prefix |= (uint32_t)b << shift;
            s_mask   |= 0xFFu << shift;
        }
        __syncthreads();
    }

    // s_prefix is now the exact key of the k-th largest value.
    const uint32_t kth = s_prefix, ties = s_need;
    for (int i = threadIdx.x; i < N; i += THREADS) {
        uint32_t key = to_key(row[i]);
        bool take = key > kth;
        if (key == kth) take = atomicAdd(&s_ties, 1u) < ties;   // exactly `ties` of the equal keys
        if (take) {
            uint32_t slot = atomicAdd(&s_out, 1u);
            out_val[(size_t)blockIdx.x * k + slot] = row[i];
            out_idx[(size_t)blockIdx.x * k + slot] = i;
        }
    }
}
// Launch: topk_radix_select<1024><<<B, 1024, 0, stream>>>(d_x, N, k, d_val, d_idx);
```

The kernel always writes exactly `k` outputs: all keys strictly above the k-th key, plus the first
`ties` keys equal to it in atomic order. Which equal keys win is not deterministic. If the caller
needs "lowest index wins", replace the atomic tie counter with a block scan over the tie flags in
index order. The `k` outputs are unsorted. Sort them with a block-level sort if the caller asks for
`sorted=True`. At `k = 50` that sort is a rounding error.

<!-- clip keep-only-the-bucket-with-the-kth -->

This version re-reads the full row on all 4 counting passes and the gather, which is the 196 us
line in section 2. The fix, used by AIR Top-K, is to write the candidates that match the prefix
into a small buffer after the first pass. With uniform data about `N / 256` keys survive the first
digit, so later passes read about 500 elements per row, not 128,256. The paper behind RAFT's
`select_k` reports 1.98x to 21.48x speedups over the previous radix top-k at batch 1, and 8.01x to
574.78x at batch 100.

Two shape changes matter:

- **Few long rows (retrieval, 32 x 4M).** One block per row uses 32 of 132 SMs. Split each row
  across many blocks, build the histogram with one shared-memory histogram per block, and merge
  the block histograms with global atomics (256 per block per pass, not one per key). The
  "find bucket" step then runs once per row after a grid-wide sync or in a tiny follow-up kernel.
- **Adversarial distributions.** If every value in a row is equal, no pass removes anything and
  filtering saves nothing. A select that assumes "the first pass removes 255/256 of the row" has
  no bound on its candidate buffer for that input. AIR Top-K uses an adaptive strategy that cuts
  device memory traffic across data distributions. A hand-written kernel must at least size the candidate buffer for the full row or
  fall back to the no-filter path.

### 4.6 Warp select for small k

For `k <= 256` on rows that are not huge, a different design wins. Each warp keeps the best `k`
seen so far, spread across lanes in registers, plus a small per-lane queue of new candidates. A
candidate worse than the current k-th value is rejected with one comparison and never touches the
queue. When any lane's queue is full, the warp merges the queues into the kept set with a bitonic
sort that uses `__shfl_xor_sync`.

| Property | Radix select | Warp select |
|---|---|---|
| Passes over the data | 1 to 4 counting passes + gather | 1 |
| Works for any k | Yes | `k <= 256` in RAFT (`kMaxCapacity`), `k <= 2048` in FAISS GPU |
| Output order | Unsorted (sort after) | Sorted |
| Best at | Large `N`, large `k`, any batch | Small `k`, many short rows, fused into a distance kernel |
| Fuses into a producer kernel | Hard (needs the full row per pass) | Easy (consumes a stream of values) |

The last row is why ANN search kernels use warp select: the distances are produced one at a time
inside the search kernel and never written to memory. The FAISS GPU paper (Johnson, Douze and
Jegou) reports that its WarpSelect runs at up to 55% of theoretical peak. The shuffle mechanics are
in [`warp_level_primitives_and_cooperative_groups`](../warp_level_primitives_and_cooperative_groups/warp_level_primitives_and_cooperative_groups.md).

### 4.7 Correctness harness

A sort has exactly one correct answer, so the gate is bitwise equality against a CPU reference:

```cuda
#include <algorithm>
#include <cstring>
#include <vector>

// Generates one distribution, sorts on the GPU, compares with std::stable_sort.
bool check_sort(const std::vector<float>& h_in) {
    std::vector<uint32_t> idx(h_in.size());
    for (uint32_t i = 0; i < idx.size(); ++i) idx[i] = i;

    std::vector<uint32_t> ref = idx;                 // stable: ties keep index order
    std::stable_sort(ref.begin(), ref.end(), [&](uint32_t a, uint32_t b) {
        return host_to_key(h_in[a]) < host_to_key(h_in[b]);   // same map as 4.1
    });

    std::vector<uint32_t> got = gpu_sort_indices(h_in);       // keys = floats, values = idx
    return std::memcmp(ref.data(), got.data(), ref.size() * sizeof(uint32_t)) == 0;
}
```

Compare the permutation (the values), not only the keys. A sort that returns the right keys with
the wrong indices for ties has broken stability, and a key-only comparison cannot see it. The
distributions that find real bugs:

| Distribution | Bug it finds |
|---|---|
| Uniform random 32-bit | Baseline. Finds almost nothing by itself |
| All keys equal | Look-back with every tile publishing the same digit. Top-k tie handling |
| Keys `< 256` and keys `>= 2^24` | One-pass and three-pass paths. The atomic-scatter bug passes the first and fails the second |
| Already sorted, reverse sorted | Every tile's keys in one or two buckets: the worst scatter pattern |
| Many `-0.0`, `+0.0`, NaN, denormals | Section 4.1 |
| `n` not a multiple of the tile, `n = 1`, `n = 0` | Partial tiles and empty launches |
| `n` just above 2^28 | The portion boundary in section 4.3 |

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Sort algorithm | LSD radix (Onesweep) | Merge sort, MSD radix | LSD radix moves about 2n bytes per digit and never compares keys. Merge sort is the choice only for a custom comparator. The paper reports Onesweep beats the MSD sort HRS in almost all distributions |
| Digit width | 8 bits | 4 or 11 bits | 8 bits = 256 bins, one bin per thread in a 256-thread block, 4 passes for 32-bit keys. 4 bits doubles the passes. 11 bits (2,048 bins) is used for select, where only the counting matters |
| Per-digit offsets | Decoupled look-back | Reduce-then-scan (3 kernels) | Saves about n reads per digit pass, 25% of the traffic |
| Local rank | `__match_any_sync` + popc | Per-key atomics, 256 block scans | Stable by construction and uses no atomics on the key path |
| Payload | 4-byte index, gather once | Carry the full record | Each byte of payload is read and written once per pass |
| Top-k for large k | Radix select with filtering | Sort and slice | About 8x less traffic on the sampling shape (section 2) |
| Top-k for k <= 256 inside a producer | Warp select | Write all scores, then select | No write of the scores at all |
| Top-k tie rule | Any k of the tied keys (default) | Lowest index wins | The deterministic version costs a block scan. Offer it as an option, as CUB does |

The digit-width row is the one that generalizes. Wider digits mean fewer passes but bigger
histograms and shorter runs in the scatter. 8 bits balances these for sorting. For select, the
scatter disappears, so the wider 11-bit digit is free and saves a pass: RAFT's `kRadix11bits`
variant uses it.

---

## 6. Real-World Implementations

- **NVIDIA CUB and Thrust.** `cub::DeviceRadixSort` dispatches a `DeviceRadixSortOnesweepKernel`
  with a per-architecture tuning policy and splits large inputs into portions of just under 2^28
  keys. Thrust's `sort` on primitive types calls it. CCCL 3.5.0 (2026-10-07) also ships
  `cub::DeviceTopK` and `cub::DeviceBatchedTopK`. Per the CCCL top-k documentation, `DeviceTopK` supports only unsorted output with
  no promise of determinism. `DeviceBatchedTopK` offers run-to-run and GPU-to-GPU determinism with
  tie-break rules, but only on compute capability 9.0 and newer.
- **The Onesweep paper** (Adinets and Merrill, NVIDIA, arXiv 2206.01784, 2022): about 2n global
  memory operations per digit pass against about 3n for the previous design, about 1.5x faster
  than the previous CUB sort, and 29.4 GKey/s on an A100 for 256M random 32-bit keys.
- **PyTorch.** `torch.topk` on CUDA uses a radix select with 2-bit digits
  (`SortingRadixSelect.cuh`), so a 32-bit key takes 16 select passes, and then gathers. `torch.sort`
  calls CUB's segmented sort for large inputs.
- **RAPIDS RAFT and cuVS `select_k`.** The `SelectAlgo` enum documents its sources: the `kRadix*`
  variants are AIR Top-K and the `kWarp*` variants are GridSelect, both from "Parallel Top-K
  Algorithms on GPU: A Comprehensive Study and New Methods" (SC'23). `kAuto` picks by shape. The
  warp-sort path caps `k` at 256. cuVS uses `select_k` inside its ANN indexes.
- **FAISS GPU.** The 2017 paper by Johnson, Douze and Jegou made k-selection the center of GPU
  nearest-neighbor search: WarpSelect at up to 55% of theoretical peak, and an 8.5x speedup over
  the prior GPU state of the art. The FAISS GPU code limits `k` to 2,048
  (`GPU_MAX_SELECTION_K` in `DeviceDefs.cuh`).

---

## 7. Technologies & Tools

| Tool | Role here |
|---|---|
| CUB `DeviceRadixSort` (CCCL 3.5) | Production sort: Onesweep, every key type, `begin_bit`/`end_bit`, `DoubleBuffer` |
| CUB `DeviceSegmentedRadixSort`, `DeviceSegmentedSort` | Many independent rows, such as the sort-and-slice top-k baseline |
| CUB `DeviceTopK`, `DeviceBatchedTopK` | Library top-k, with determinism and tie-break controls in the batched form on cc 9.0+ |
| CUB `DeviceScan::ExclusiveSum` | The scan in the 3-kernel baseline (section 4.2) |
| RAFT / cuVS `select_k` | Batched top-k with AIR Top-K and GridSelect, chosen by shape |
| `torch.sort(stable=True)`, `torch.topk` | The Python entry points and the comparison baseline |
| `__match_any_sync`, `__popc` | Stable warp-level ranking (cc 7.0+) |
| Nsight Compute (`ncu`) | DRAM bytes per pass, the number that decides everything here |
| `compute-sanitizer --tool racecheck` | Shared-memory hazards in the ranking scans |

---

## 8. Operational Playbook

The loop is the one in
[`cross_cutting/nsight_profiling_workflow.md`](cross_cutting/nsight_profiling_workflow.md), with
one metric that matters more than any other: bytes moved per key. Use the roofline framing in
[`cross_cutting/roofline_and_arithmetic_intensity.md`](cross_cutting/roofline_and_arithmetic_intensity.md).
A radix sort does almost no arithmetic per byte, so it sits far left of the ridge point and its only
ceiling is HBM bandwidth.

### The measure-first loop

```bash
# 1. Bytes actually moved per kernel. Compare against section 2's model.
ncu --metrics dram__bytes_read.sum,dram__bytes_write.sum,gpu__time_duration.sum \
    --kernel-name regex:".*(Onesweep|Histogram|scatter).*" ./sort_bench --n 268435456

# 2. Where the scatter loses efficiency: Memory Workload Analysis section.
ncu --section MemoryWorkloadAnalysis --kernel-name regex:".*Onesweep.*" ./sort_bench

# 3. Races in the ranking code.
compute-sanitizer --tool racecheck ./sort_test --n 100000
```

### Reading the result

| Symptom | Likely cause | Where to look |
|---|---|---|
| DRAM bytes about 1.33x the model | A separate histogram read per pass (3n design) | Kernel list: one histogram kernel per pass |
| Write bytes much above read bytes | Short scatter runs: tile too small | Tile size, digit width |
| Sorted output fails only for multi-byte keys | Unstable scatter (section 4.2) | Any `atomicAdd` that returns an output position |
| Hang on large `n` | Tile ids from `blockIdx.x` in a look-back kernel | Tile id allocation (section 4.3) |
| Top-k slower than sort on one shape | One block per row with few rows | Grid size vs 132 SMs |
| Top-k time grows on real data, not on random data | Filtering assumes spread-out values | Candidate count after pass 1 |

### Rollout checklist

1. Run the distribution table in section 4.7. Compare permutations, not keys.
2. Measure DRAM bytes per key. A 32-bit keys-only sort near 36 bytes per key (9.66 GB / 268M) is
   on the Onesweep model. Near 48 means a 3n design.
3. For top-k, record time for both shapes (many short rows, few long rows). They fail differently.
4. Record whether ties are deterministic and document it in the API. Callers will ask.

---

## 9. Common Pitfalls & War Stories

- **The atomic scatter (section 4.2).** It passes every single-byte test and fails on real keys,
  nondeterministically. A team that tests with small integer keys ships it. The quantified cost is
  simple: the output is wrong, so every downstream join, dedupe and binary search is wrong. The
  stable-rank version is the fix, and the permutation check in section 4.7 catches it in one run.

- **Sorting floats as raw bits.** All negatives sort after all positives, in reverse. The bug hides
  in pipelines whose test data was all positive (probabilities, distances) and appears when a
  model starts emitting negative logits. The section 4.1 transform costs two instructions per key.

- **Sorting 32 bits when the keys use 20.** A sort of bucket ids below 2^20 with the default
  `end_bit = 32` does 4 passes when 3 would do, about 28% more traffic (9.66 GB against 7.52 GB in
  the section 2 model). Passing `end_bit` is the cheapest optimization in this file.

- **Carrying a fat payload.** A 64-byte record as the value turns a 9.66 GB keys-only sort into
  about 147 GB of traffic (1.07 GB of upfront histogram plus 4 passes that each read and write
  68 bytes per key). Sorting a 4-byte index and gathering once afterwards costs one pass over the
  records instead of four.

- **Sort and slice for top-k.** On the sampling shape a segmented sort of `(value, index)` moves
  2.1 GB where a filtered select moves about 263 MB. That is about 0.55 ms per decode step on the
  section 2 floors. At 50 steps per second for a serving replica, that is about 27 ms of every
  second spent sorting logits that were never needed in order.

- **Reversing for descending order.** Sorting ascending and reversing the array reverses the order
  of equal keys, so the "stable" sort is no longer stable. Complement the key instead, or call the
  `Descending` entry point.

- **Look-back with `blockIdx.x` as the tile id.** It works on small inputs, where all blocks are
  resident at once, and hangs on large ones when a waiting block holds the slot its predecessor
  needs. Take the tile id from an atomic counter.

- **Top-k ties that differ between runs.** A ranking service compares top-100 lists between two
  replicas and finds they disagree on the last few items. The values are identical and the kernel
  picked different tied items. This is correct per the API and still breaks an A/B comparison.
  Offer a deterministic tie rule (lowest index wins), and see
  [`cross_cutting/numerical_precision_and_determinism.md`](cross_cutting/numerical_precision_and_determinism.md)
  for the general rule on atomics and order.

- **Uneven bucket sizes in select.** A row where 90% of the scores are exactly `0.0f` (masked
  tokens) leaves 90% of the row in the bucket after the top digit, so a filtered select reads
  almost the full row on every pass. Mask with `-inf` and filter masked entries in the first pass.

---

## 10. Capacity Planning

Sizing from the section 2 model on one H100 SXM, using the Onesweep paper's ratio (about half to
two thirds of the floor) as the expected efficiency:

| Workload | Bytes moved | Floor | Expected at 50-66% of floor |
|---|---|---|---|
| Sort 256M `uint32` keys | 9.66 GB | 2.88 ms | 4.4 to 5.8 ms |
| Sort 256M `uint32` keys, 24-bit range | 7.52 GB | 2.24 ms | 3.4 to 4.5 ms |
| Sort 256M (key, index) pairs | 18.3 GB | 5.45 ms | 8.3 to 10.9 ms |
| Sort 256M (64-bit key, index) pairs | 53.7 GB | 16.0 ms | 24 to 32 ms |
| Top-50 of 256 x 128K logits, filtered select | ~263 MB | ~79 us | 120 to 160 us |
| Top-100 of 32 x 4M scores, filtered select | ~1.0 GB | ~310 us | 470 to 620 us |

Temporary memory: the CUB sort needs a second buffer for keys and one for values (ping-pong), plus
temporary storage that `temp_bytes` reports. Plan for 2x the input in total. For 256M pairs that is
2 x 2.15 GB = 4.3 GB. The 3-kernel baseline adds the 64 MB counts array and its scan.

Three planning conclusions, in order of value:

1. **Bits and bytes per key decide the time.** The table spans 7.1x between a 24-bit keys-only sort
   and a 64-bit key with a payload. Shrink the key and the payload before you tune a kernel.
2. **Top-k is a read, not a sort.** Budget it at about 2 reads of the input. If a profile shows it
   near the sort number, something is sorting.
3. **By this model one H100 sorts about 50 GKey/s of 32-bit keys.** A pipeline that sorts 10 billion
   keys per second of traffic needs about 0.2 GPU-seconds per second. That is small, and it means
   sort is rarely the bottleneck once it runs on the GPU. The bottleneck is usually the PCIe copy
   in front of it, which is the subject of
   [Port a CPU Pipeline to the GPU](port_a_cpu_pipeline_to_gpu.md).

---

## 11. Interview Discussion Points

**Q: Why must each pass of an LSD radix sort be stable?**
**Short:** Each pass sorts by one digit and keeps the order of earlier passes inside each bucket, so an unstable pass destroys the lower digits already sorted.

LSD sorts from the lowest digit up. After pass 1, keys are in order of their lowest byte. Pass 2
groups by the second byte, and inside each group the keys must keep their pass-1 order, or the
lowest byte is no longer sorted. A scatter that takes output slots with `atomicAdd` is unstable,
because slot order follows scheduling order. The fix is a stable local rank: count how many keys
earlier in input order share this key's digit, which `__match_any_sync` and `__popc` do inside a
warp and a cross-warp scan does inside a block.

**Q: Why does a GPU prefer radix sort to a comparison sort?**
**Short:** Radix sort does a fixed number of passes, each a histogram, scan and scatter with no data-dependent branches, so it runs at memory bandwidth.

A comparison sort needs about n log n comparisons, and the GPU versions (bitonic, merge) do many
passes with data-dependent control flow. Radix sort on 32-bit keys with 8-bit digits does 4 passes
regardless of n, and every thread does the same work. Each pass is close to one read and one write
of the array, so the sort is a bandwidth problem and gets close to HBM speed. The cost is that keys
must map to unsigned bit patterns, which is why floats need a transform and a custom comparator
needs merge sort instead.

**Q: What does Onesweep change compared with the classic GPU radix sort?**
**Short:** It replaces the per-pass count kernel with one upfront histogram and a single-pass decoupled look-back, cutting traffic from about 3n to 2n per digit.

The classic design reads the keys once to count digits per tile, scans the counts, and reads them
again to scatter: about 3n memory operations per digit. Onesweep counts all digits in one upfront
pass, then in each digit pass every tile publishes its digit counts in status words and walks back
over its predecessors' words to find its offset, in the same kernel that scatters. The paper
reports about 1.5x over the previous CUB sort and 29.4 GKey/s on an A100.

**Q: How do you sort IEEE floats with a radix sort?**
**Short:** Flip the sign bit of positive values and all bits of negative values, so the unsigned bit order matches the float order, then invert after sorting.

Raw float bits are sign-magnitude: negatives have the top bit set and sort above positives, and
their order is reversed. The map `u ^ (sign ? 0xFFFFFFFF : 0x80000000)` fixes both. Watch the
edges: `-0.0` and `+0.0` become different keys, positive NaN sorts above `+inf` and negative NaN
below `-inf`. For descending order, complement the key and sort ascending, because reversing an
ascending result breaks stability.

**Q: Why is top-k faster than sorting and taking the first k?**
**Short:** Top-k only needs the bucket holding the k-th key, so it counts and filters without writing the array, which cuts traffic by about 8x on a sampling-sized batch.

A segmented sort reads and writes every `(value, index)` pair on every pass. Radix select builds a
histogram of the top digit, finds the bucket that contains the k-th largest key, and keeps only
that bucket for the next digit. After the first pass about 1/256 of uniform data survives. A final
pass gathers keys above the k-th key plus enough ties. On 256 rows of 128K logits that is about
263 MB against 2.1 GB for the sort.

**Q: When does warp select beat radix select?**
**Short:** When k is small (up to a few hundred) and the values are produced inside another kernel, because warp select consumes a stream in one pass with no extra memory.

Warp select keeps the best k in registers across a warp and rejects most candidates with one
comparison against the current k-th value. It needs one pass and never writes the values, so it
fuses into a distance kernel. Its limit is k: RAFT caps it at 256 and FAISS GPU at 2,048, because
the kept set must fit in registers. Radix select handles any k and long rows but needs the whole
row available for several passes.

**Q: How does a decoupled look-back avoid a deadlock?**
**Short:** Tile ids come from an atomic counter at block start, so a tile only waits on tiles that are already running and will finish.

Each tile spins until its predecessor publishes at least a local count. If the tile id were
`blockIdx.x`, the hardware could make a later block resident before an earlier one, and if all
SMs filled with blocks waiting on a block that is not resident, nothing would progress. Taking
the id from `atomicAdd` on a global counter gives ids in the order blocks actually start. Packing
the flag and the count into one 32-bit word also matters: a single atomic store publishes both,
so a reader can never see a flag with a stale count.

**Q: How do you handle top-k ties deterministically?**
**Short:** Take all keys above the k-th key, then pick tied keys by index order with a scan, not an atomic counter, so the same ties win on every run.

The default kernel takes the first `ties` equal keys in atomic order, which can change between
runs. Replacing the atomic with a block-wide exclusive scan over "is equal to k-th" flags, in index
order, makes "lowest index wins" exact and deterministic. It costs one scan per row. The CCCL documentation exposes
this choice as an execution requirement on `DeviceBatchedTopK`, where deterministic tie-breaking
needs compute capability 9.0 or newer.

**Q: Your sort is at 40% of bandwidth. What do you check first?**
**Short:** Measure DRAM bytes per key against the model, then check scatter write efficiency, then check the payload and key width.

Bytes per key separates "too much traffic" from "traffic moved slowly". If bytes are about 1.33x
the Onesweep model, there is a separate histogram read per pass. If bytes match but time does not,
the scatter is the cause: short runs per bucket from a small tile or a wide digit, visible as
partial-line writes in Memory Workload Analysis. Then check whether the sort covers more bits than
the keys use and whether a large payload rides along.

**Q: How would you split a top-k over 4 million scores per row with only 32 rows?**
**Short:** Split each row over many blocks, merge per-block histograms with a few global atomics, and find the k-th bucket once per row between passes.

One block per row would use 32 of 132 SMs and leave most of the bandwidth unused. Each block counts
its slice into a shared-memory histogram and adds the 256 bins into a per-row global histogram,
so global atomics scale with blocks, not with keys. A small step then finds the bucket for each
row, and the next pass filters on the new prefix. The same structure with one block per row is
right for many short rows, so the dispatcher must choose by shape.

**Q: What tests catch a broken GPU sort?**
**Short:** Compare the full permutation with a stable CPU sort on adversarial inputs: equal keys, multi-byte keys, sorted input, signed zeros, NaN and odd sizes.

Uniform random keys find almost nothing. All-equal keys stress look-back and tie handling. Keys
above 2^24 run several passes and expose an unstable scatter that a one-byte test hides. Sorted
and reverse-sorted inputs put each tile into one bucket. Signed zeros and NaN test the float map.
Sizes like 0, 1, a non-multiple of the tile, and just above 2^28 test the edges. Compare values
as well as keys, because unstable ties have correct keys and wrong indices.
