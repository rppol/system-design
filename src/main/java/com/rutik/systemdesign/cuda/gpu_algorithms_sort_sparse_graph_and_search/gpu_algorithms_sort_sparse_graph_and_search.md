# GPU Algorithms: Sort, Sparse, Graph and Search

> **Version anchor (fetched 2026-12-06):** CCCL 3.5.0 (2026-10-07), whose `cub::DeviceRadixSort` default policy selects the Onesweep algorithm and whose `cub::DeviceTopK` (added in CCCL 3.2) accepts only the non-deterministic, unsorted configuration. CCCL 3.5 adds `cub::DeviceBatchedTopK`. cuSPARSE generic API in CUDA 13.5: `cusparseSpMV` takes CSR, CSC, COO, Sliced-ELL and BSR, and `cusparseSpMM` takes COO, CSR, CSC, BSR and Blocked-ELL. cuVS 26.10.00 and cuGraph 26.10.00 (2026-10-08). Faiss 1.16.1 (2026-12-04) ships `GpuIndexCagra`.

## 1. Concept Overview

Reduction, scan and histogram (see [parallel_patterns_reduction_scan_histogram](../parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md)) are **regular** patterns. Every thread does the same amount of work, and the access pattern is known before the kernel starts. The algorithms in this module are **irregular**. The work per element depends on the data. A sort key decides where an element goes. A sparse row decides how many multiplies it needs. A graph vertex decides how many neighbors to visit. A hash decides which slot a key lands in. A naive GPU port of any of them gives one thread a thousand times more work than its neighbor, and the whole kernel waits for that thread.

This module covers six families that appear in production GPU code and in kernel interviews:

| Family | Canonical GPU algorithm | Library |
|---|---|---|
| Sorting | LSD radix sort (Onesweep), segmented sort | CUB / Thrust (CCCL) |
| Selection | Radix select (AIR Top-K), batched top-k | `cub::DeviceTopK`, `cub::DeviceBatchedTopK`, `torch.topk` |
| Sparse linear algebra | CSR, ELL, SELL and Blocked-ELL SpMV and SpMM | cuSPARSE |
| Graph traversal | Frontier BFS, direction-optimizing BFS | cuGraph, Gunrock |
| Hashing | Open-addressing hash tables with cooperative probing | cuCollections (`cuco`) |
| Vector search | IVF-PQ, CAGRA graph search | cuVS, Faiss, Milvus |

Each family uses the same trick. It turns irregular work into a small number of regular passes, and the glue between the passes is almost always a prefix sum. Radix sort uses a scan to turn digit counts into output offsets. SELL uses a sort to group rows of similar length. Frontier BFS uses a scan to turn vertex degrees into edge positions. Top-k uses a histogram to find the bucket that holds the k-th element. Once you see the scan underneath, the six families read as one idea.

All six are **memory-bound**. None of them does more than a few arithmetic operations per byte loaded, so the performance model is the bytes each element moves, not the FLOPs. The [roofline reference](../case_studies/cross_cutting/roofline_and_arithmetic_intensity.md) places all of them on the bandwidth slope.

---

## 2. Intuition

> **One-line analogy**: A post office sorts mail by the last digit of the ZIP code into 10 bins, then empties the bins in order and sorts again by the next digit. After five rounds the mail is in ZIP order, and no clerk ever compared two letters. Radix sort, SELL bucketing and top-k bucket selection all work this way: count, compute where each bin starts, move each item to its bin.

**Mental model**: Picture every irregular algorithm as two steps. Step one **counts**: how many keys have digit 7, how many nonzeros in row 12, how many neighbors does vertex 900 have. Step two **places**: a scan turns the counts into start offsets, and each thread writes its item to `offset + its rank`. The count step is a histogram. The place step is a scatter. The scan between them is the only part that needs cross-block communication.

**Why it matters**: These algorithms sit inside systems that do not look like "sorting" from the outside. A GPU database groupby sorts. An LLM sampler takes the top-k of 128K logits for every generated token. A graph neural network runs SpMM over the adjacency matrix on every layer. A RAG retriever runs IVF-PQ or CAGRA over millions of embeddings. A Mixture-of-Experts router sorts tokens by expert ID. When these steps are slow, the cause is almost always load imbalance or one extra pass over memory, and both are visible only if you know the algorithm underneath the library call.

**Key insight**: On a GPU, **an extra pass over memory costs more than extra arithmetic**. Onesweep beat the previous CUB radix sort by about 1.5x on an A100 mainly by cutting each digit pass from about 3n global memory operations to about 2n (Adinets and Merrill, 2022). CAGRA keeps a fixed out-degree in its graph so that each search step is a fixed-size batch. SELL pads rows only to the longest row in a slice. Every winning design here removes either a memory pass or a load imbalance.

---

## 3. Core Principles

- **Count bytes per element, not operations.** A 32-bit LSD radix sort with 8-bit digits makes 4 passes. Each pass reads and writes every key once. That is 8 bytes of traffic per key per pass, plus one histogram read. The sort time is that traffic divided by HBM bandwidth.
- **Stability is what makes LSD radix sort correct.** Each digit pass must keep the order of equal digits from the previous pass. A fast but unstable scatter gives a wrong sort with no error.
- **Load balance beats work efficiency.** A thread-per-row CSR SpMV does the minimum work, but on a power-law matrix one thread can own a million nonzeros while its warp neighbors own ten. Spend extra work (padding, a scan over degrees, a sort of rows) to give each thread a similar share.
- **Atomics are the commit point for irregular writes.** BFS claims a vertex with `atomicCAS`. A hash table claims a slot with `atomicCAS`. A frontier queue reserves output space with `atomicAdd`. A check-then-write without an atomic is a race that loses data silently.
- **Use the library first, and know its configuration knobs.** CUB, cuSPARSE, cuCollections, cuGraph and cuVS encode years of per-architecture tuning. The gains you control are the inputs: the key bit range for a sort, the sparse format, the probe scheme, the index parameters.
- **Approximate search is a recall contract.** IVF-PQ and CAGRA return approximate neighbors. Every speed knob (`n_probes`, `itopk_size`, `pq_dim`) is also a recall knob, and you tune both together against a ground-truth set.
- **Determinism is a per-algorithm setting.** cuSPARSE's default CSR SpMV algorithm can change results between runs, and `cub::DeviceTopK` in CCCL 3.5 only accepts the non-deterministic configuration. If a test compares bits, choose the deterministic variant on purpose.

---

## 4. Types / Architectures / Strategies

### 4.1 Sorting

| Algorithm | How it works | Best for | Library entry point |
|---|---|---|---|
| LSD radix sort (Onesweep) | One digit per pass, least significant first, each pass a stable counting scatter | Large arrays of fixed-width keys (int, float, half, bf16) | `cub::DeviceRadixSort`, `thrust::sort` on primitive keys |
| Merge sort | Sort tiles in shared memory, then merge pairs of runs | Arbitrary comparators, user-defined types | `cub::DeviceMergeSort`, `thrust::sort` with a custom comparator |
| Segmented radix sort | One radix sort per segment | Few, large segments (tens of thousands of items and up) | `cub::DeviceSegmentedRadixSort` |
| Segmented sort | Groups segments by size and runs a size-matched kernel per group | Many segments of mixed or moderate size | `cub::DeviceSegmentedSort` |
| Sorting network (bitonic) | Fixed compare-exchange pattern, no data-dependent branches | Small arrays inside one warp or block | `cub::WarpMergeSort`, `cub::BlockRadixSort`, hand-written |

**Onesweep** (Adinets and Merrill, arXiv 2206.01784, 2022) is an LSD radix sort with two changes. First, one up-front pass reads every key once and builds the histograms for **all** digit positions at the same time. Second, each digit pass computes its global offsets with a single-pass chained scan (decoupled look-back), so the pass reads each key once and writes it once. The paper reports 29.4 GKey/s for 256M random 32-bit keys on an A100 and about a 1.5x speedup over the previous CUB radix sort. In CCCL 3.5 the default `cub::DeviceRadixSort` policy selects the Onesweep algorithm, with 8-bit digits and tiles of 256 threads x 21 keys on compute capability 8.0 and later.

### 4.2 Selection (top-k)

| Strategy | Cost | When |
|---|---|---|
| Full sort, take first k | Sort of n items | k is a large fraction of n, or you need the full order anyway |
| Radix select (AIR Top-K) | A few histogram passes, candidates shrink each pass | Large n, any k, one or few queries |
| Warp or block select | Keep a sorted k-buffer per warp in registers or shared memory, merge | Small k (up to a few hundred), many rows |
| Batched top-k | One launch over many independent segments | One top-k per row: LLM sampling, ANN candidate lists |

`cub::DeviceTopK` (CCCL 3.2) is based on **AIR Top-K** (Zhang et al., SC23, "Parallel Top-K Algorithms on GPU: A Comprehensive Study and New Methods"). The CCCL 3.2 release notes report up to 5x over a full radix sort when k is small. CCCL 3.5 adds `cub::DeviceBatchedTopK` for many segments with a per-segment k.

### 4.3 Sparse matrix formats

| Format | Stores | Strength | Weakness |
|---|---|---|---|
| COO | (row, col, value) per nonzero | Simple to build, any order | Row ownership needs a sort or atomics |
| CSR | `row_ptr[m+1]`, `col_idx[nnz]`, `val[nnz]` | Compact, the standard interchange format | Row lengths vary, so naive kernels load-imbalance |
| ELL | Every row padded to the longest row, column-major | Perfectly coalesced, no `row_ptr` | One long row pads the whole matrix |
| SELL (Sliced ELL) | ELL per slice of `C` rows, each slice padded to its own longest row | Coalesced like ELL, padding bounded per slice | Needs row sorting (the "sigma" window in SELL-C-sigma) to keep padding low on skewed matrices |
| Blocked-ELL | ELL of dense blocks | Tensor Core friendly for block-sparse weights | Only pays off when nonzeros cluster in blocks |
| BSR | CSR of dense blocks | Block-sparse matrices with irregular block rows | Wastes work if blocks are mostly zero |

SELL-C-sigma comes from Kreutzer, Hager, Wellein, Fehske and Bishop (SIAM J. Sci. Comput., 2014). cuSPARSE's Sliced-ELL format takes a slice size, pads with column index `-1`, and stores each slice column-major. It has no row-permutation argument, so you apply the sigma sort yourself as a row permutation before you build it.

**SpMV vs SpMM.** SpMV (`y = A x`) reads every nonzero of `A` once and uses it once: about 2 FLOPs per 8 bytes (4-byte value + 4-byte column index), so it is always bandwidth-bound. SpMM (`C = A B` with `B` dense and `n` columns wide) reuses each nonzero `n` times, so its arithmetic intensity grows with `n`. A GNN layer with 256 features per node is an SpMM, not 256 SpMVs.

### 4.4 Graph traversal

| Strategy | Each step does | Wins when |
|---|---|---|
| Top-down (push) | Each frontier vertex visits its neighbors and claims unvisited ones | The frontier is small |
| Bottom-up (pull) | Each unvisited vertex scans its neighbors for one in the frontier, stops at the first hit | The frontier is a large fraction of the graph |
| Direction-optimizing | Switches between the two by frontier size | Low-diameter, power-law graphs (social, web) |
| Topology-driven | Every vertex checks every iteration | Small graphs, simple code |
| Data-driven (frontier queue) | Only active vertices do work | Large graphs, the default |

Merrill, Garland and Grimshaw ("Scalable GPU Graph Traversal", PPoPP 2012) showed that a frontier BFS needs a prefix sum over the frontier's degrees to give each thread an equal share of **edges**, not vertices. Beamer, Asanovic and Patterson ("Direction-Optimizing Breadth-First Search", SC12) added the switch between push and pull.

### 4.5 GPU hash tables

| Design | Collision handling | GPU fit |
|---|---|---|
| Open addressing, linear probing | Try slot `h`, `h+1`, `h+2` ... | Good: neighboring slots share cache lines |
| Open addressing, double hashing | Step size from a second hash | Fewer long clusters at high load factor |
| Cooperative-group probing | A group of 2-32 threads tests a window of slots at once | Turns one long serial probe into one wide load |
| Chaining (slab lists) | Linked slabs of slots per bucket | Supports dynamic growth, more pointer chasing |

cuCollections implements open addressing with `cuco::linear_probing<CGSize, Hash>` and `cuco::double_hashing<CGSize, Hash1, Hash2>`, where `CGSize` is the number of threads that probe one key together. Its `static_map` has a fixed capacity and reserves an empty-key sentinel and an empty-value sentinel. Inserting a pair that contains a sentinel is undefined behavior.

### 4.6 Approximate nearest neighbor (ANN) search

| Index | Build | Search | Memory |
|---|---|---|---|
| Brute force | None | GEMM of queries x dataset, then top-k | Full vectors |
| IVF-Flat | k-means into `n_lists` clusters | Probe `n_probes` nearest clusters, scan full vectors | Full vectors |
| IVF-PQ | k-means, then product-quantize residuals into `pq_dim` codes of `pq_bits` each | Probe clusters, score codes through a lookup table, optional refine | `pq_dim * pq_bits / 8` bytes per vector |
| CAGRA | Build a k-NN graph (IVF-PQ or NN-Descent), then prune and reorder to a fixed out-degree | Batched greedy graph walk with an internal top-k buffer | Full vectors + `graph_degree` neighbor IDs per vector |

CAGRA (Ootomo et al., ICDE 2024, arXiv 2308.15136) reports graph construction 2.2-27x faster than CPU HNSW. At 90-95% recall, its large-batch throughput is 33-77x higher than HNSW and 3.8-8.8x higher than prior GPU methods. At 95% recall, its single-query latency is 3.4-53x lower than HNSW.

---

## 5. Architecture Diagrams

### LSD radix sort: four stable passes over 8-bit digits

```
32-bit key  = [ digit3 | digit2 | digit1 | digit0 ]   each digit = 8 bits = 256 buckets

pass 0 (bits  0-7 ): stable scatter by digit0   -> keys ordered by low byte
pass 1 (bits  8-15): stable scatter by digit1   -> ordered by low 16 bits
pass 2 (bits 16-23): stable scatter by digit2   -> ordered by low 24 bits
pass 3 (bits 24-31): stable scatter by digit3   -> fully sorted

worked example, 2-bit digits on 4-bit keys (4 buckets per pass):

  input      : 1101  0110  1001  0010  1110  0001
  by bits 0-1: 1101  1001  0001  0110  0010  1110    (01 01 01 | 10 10 10)
  by bits 2-3: 0001  0010  0110  1001  1101  1110    (00 | 00 | 01 | 10 | 11 | 11)

  equal digits keep their previous order in every pass: that is the stability rule
```

The worked example shows why stability carries the result. In pass two, `0001` and `0010` both have high bits `00`. They come out in the order pass one left them, which is already ordered by the low bits.

<!-- clip atomic-scatter-undoes-the-low-byte -->

### Onesweep: one histogram pass, then one read and one write per digit

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef proc  fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef scan  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef mem   fill:#c678dd,stroke:#9b59b6,color:#fff

    keys(["Keys in HBM<br/>n x 4 B"]) --> hist(["Histogram pass<br/>all 4 digits, 1 read"])
    hist --> excl(["Exclusive scan<br/>4 x 256 counters"])
    excl --> pass(["Digit pass d<br/>tile = 256 x 21 keys"])
    pass --> rank(["Rank digits<br/>inside the block"])
    rank --> look(["Decoupled look-back<br/>per-digit tile prefix"])
    look --> scatter(["Scatter<br/>global + tile + rank"])
    scatter --> buf(["Ping-pong buffer<br/>1 read + 1 write"])
    buf -->|"next digit"| pass

    class keys,buf mem
    class hist,rank,scatter proc
    class excl,look scan
    class pass io
```

Each digit pass touches each key twice: one load and one store. The earlier reduce-then-scan design read the keys once to count digits and again to scatter them, which is about 3n operations per pass. The look-back step is the same single-pass scan the parallel-patterns module teaches in its decoupled look-back section, applied to 256 digit counters per tile instead of one sum.

### CSR vs ELL vs SELL on a skewed matrix

```
8 rows, 20 nonzeros, row lengths = [1, 2, 1, 9, 1, 2, 1, 3]

CSR   row_ptr = [0, 1, 3, 4, 13, 14, 16, 17, 20]      20 slots, 0 padding
      thread-per-row: thread 3 walks 9 entries, threads 0,2,4,6 walk 1

ELL   every row padded to 9                            8 x 9 = 72 slots
      row 0: X . . . . . . . .                         52 padding (72%)
      row 3: X X X X X X X X X

SELL  C = 4, no sorting                                slice 0 (rows 0-3): 4 x 9 = 36
      slice 0 max = 9, slice 1 max = 3                 slice 1 (rows 4-7): 4 x 3 = 12
                                                       48 slots, 28 padding (58%)

SELL  C = 4, sigma = 8 (sort rows by length first)     sorted lengths [9,3,2,2 | 1,1,1,1]
      slice 0 max = 9, slice 1 max = 1                 36 + 4 = 40 slots, 20 padding (50%)
```

ELL pays for its one long row across all eight rows. SELL pays for it only inside the slice that holds it, and sorting rows first moves all the short rows into a slice with almost no padding. On a real power-law matrix with millions of rows the gap between ELL and SELL-C-sigma is far larger than in this toy, because one row can hold a million nonzeros.

### Direction-optimizing BFS

```mermaid
stateDiagram-v2
    direction LR
    [*] --> TopDown
    TopDown --> BottomUp: m_f > m_u / 14 and frontier growing
    BottomUp --> TopDown: n_f < n / 24 and frontier shrinking
    TopDown --> [*]: frontier empty
    BottomUp --> [*]: frontier empty
```

`m_f` is the number of edges out of the frontier, `m_u` the number of edges out of unvisited vertices, `n_f` the frontier size and `n` the vertex count. Beamer et al. chose alpha = 14 and beta = 24 for their graph suite. The switch also changes the frontier's data structure: a queue for top-down, a bitmap for bottom-up.

<!-- clip bfs-switches-from-push-to-pull -->

### CAGRA search loop (one query, single-CTA mode)

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef proc  fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mem   fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef warn  fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    seed(["Random seeds<br/>into itopk buffer"]) --> pick(["Pick search_width<br/>unexpanded parents"])
    pick --> nbr(["Read graph_degree<br/>neighbors each"])
    nbr --> vis(["Visited hash table<br/>drop seen IDs"])
    vis --> dist(["Distances<br/>team_size threads each"])
    dist --> merge(["Merge into<br/>itopk buffer"])
    merge -->|"not converged"| pick
    merge -->|"converged"| out(["Return top k"])

    class seed,out io
    class pick,merge proc
    class nbr,dist mem
    class vis warn
```

Every iteration expands a fixed number of parents with a fixed number of neighbors, so a thread block knows its workload before it starts. That fixed shape is what lets CAGRA batch thousands of queries efficiently, where HNSW's variable-degree, multi-layer walk does not map well to SIMT.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Radix sort through CUB, and the bit-range lever

CUB's device-wide algorithms use a two-phase call. The first call, with a null temp pointer, reports the scratch size. The second call does the work.

```cuda
#include <cub/cub.cuh>
#include "cuda_check.h"   // CUDA_CHECK macro from the cross-cutting error-handling reference

// Sort (key, value) pairs. Keys are known to be < 2^20, for example bucket IDs.
void sort_pairs(const uint32_t* d_keys_in, uint32_t* d_keys_out,
                const uint32_t* d_vals_in, uint32_t* d_vals_out,
                int n, cudaStream_t stream) {
    void*  d_temp     = nullptr;
    size_t temp_bytes = 0;
    const int begin_bit = 0;
    const int end_bit   = 20;   // only 20 significant bits: 3 digit passes, not 4

    CUDA_CHECK(cub::DeviceRadixSort::SortPairs(d_temp, temp_bytes,
        d_keys_in, d_keys_out, d_vals_in, d_vals_out, n,
        begin_bit, end_bit, stream));
    CUDA_CHECK(cudaMallocAsync(&d_temp, temp_bytes, stream));
    CUDA_CHECK(cub::DeviceRadixSort::SortPairs(d_temp, temp_bytes,
        d_keys_in, d_keys_out, d_vals_in, d_vals_out, n,
        begin_bit, end_bit, stream));
    CUDA_CHECK(cudaFreeAsync(d_temp, stream));
}
```

With 8-bit digits, a full 32-bit key needs 4 passes. Keys below 2^20 need `ceil(20 / 8) = 3` passes, which removes a quarter of the digit-pass traffic. A 64-bit key whose real range fits in 40 bits drops from 8 passes to 5. CUB cannot know your key range, so the default sorts every bit.

The same sort in Python:

```python
import cupy as cp
import torch

keys = cp.random.randint(0, 1 << 20, size=10_000_000, dtype=cp.uint32)
order = cp.argsort(keys)            # CuPy sorts through Thrust, which uses CUB radix sort here
sorted_keys = keys[order]

t = torch.randint(0, 1 << 20, (10_000_000,), device="cuda", dtype=torch.int32)
vals, idx = torch.sort(t, stable=True)   # stable=True when equal keys must keep input order
```

**Float keys.** Radix sort compares bit patterns as unsigned integers. CUB flips the bits of float, half and bfloat16 keys before the passes and flips them back after. It flips the sign bit of a positive value and all bits of a negative value, so the unsigned order matches the numeric order. A hand-written radix sort that skips this step puts every negative number after every positive one.

### 6.2 Onesweep traffic, worked

Take the paper's case: 256M (268,435,456) random 32-bit keys, keys only.

| Phase | Reads | Writes | Traffic |
|---|---|---|---|
| Up-front histogram (all 4 digits) | 1.07 GB | negligible | 1.07 GB |
| 4 digit passes | 4 x 1.07 GB | 4 x 1.07 GB | 8.59 GB |
| Total | | | about 9.66 GB |

At the reported 29.4 GKey/s the sort takes `268,435,456 / 29.4e9 = 9.1 ms`, which is about `9.66 GB / 9.1 ms = 1.06 TB/s` of sustained traffic. An A100's HBM2e peak is 1.555 TB/s (40 GB) or 2.039 TB/s (80 GB). The kernel runs at a large fraction of the memory system, which is the ceiling for any LSD sort. A reduce-then-scan design adds about one more read per pass, roughly 4.3 GB here, and the 1.5x difference falls out of that arithmetic.

For key-value pairs with 32-bit values, every pass moves 16 bytes per element instead of 8. Sort indices and gather the payload once at the end when the payload is wide, because a 64-byte payload carried through 4 passes moves 512 bytes per element.

### 6.3 Segmented sort

```cuda
// Sort each row of a ragged batch independently, e.g. per-query candidate lists.
// d_offsets has num_segments + 1 entries: segment i is [d_offsets[i], d_offsets[i+1]).
void sort_segments(const float* d_keys_in, float* d_keys_out,
                   const int* d_vals_in, int* d_vals_out,
                   int num_items, int num_segments,
                   const int* d_offsets, cudaStream_t stream) {
    void* d_temp = nullptr;
    size_t temp_bytes = 0;
    CUDA_CHECK(cub::DeviceSegmentedSort::SortPairs(d_temp, temp_bytes,
        d_keys_in, d_keys_out, d_vals_in, d_vals_out,
        num_items, num_segments, d_offsets, d_offsets + 1, stream));
    CUDA_CHECK(cudaMallocAsync(&d_temp, temp_bytes, stream));
    CUDA_CHECK(cub::DeviceSegmentedSort::SortPairs(d_temp, temp_bytes,
        d_keys_in, d_keys_out, d_vals_in, d_vals_out,
        num_items, num_segments, d_offsets, d_offsets + 1, stream));
    CUDA_CHECK(cudaFreeAsync(d_temp, stream));
}
```

`DeviceSegmentedSort` sorts segments into size groups and runs a different kernel per group: tiny segments per warp, medium segments per block, large ones with a device-wide algorithm. Its documentation leaves the underlying algorithm unspecified, and `SortPairs` is not stable (`StableSortPairs` is). `DeviceSegmentedRadixSort` is tuned for large segments of tens of thousands of items and up. A host loop that launches one `DeviceRadixSort` per segment is the anti-pattern: 100,000 segments of 50 items each means 100,000 launches of a kernel built for millions of items.

In PyTorch, a ragged batch is often padded to a dense `[batch, max_len]` tensor with `+inf` padding, then sorted with `torch.sort(x, dim=-1)`. That works when lengths are similar and wastes most of the work when they are skewed.

### 6.4 Top-k: radix select and `cub::DeviceTopK`

Radix select finds the k-th largest key without sorting:

1. Build a histogram of the top 8 bits of every key (256 buckets).
2. Scan the buckets from the largest down until the running count reaches k. That bucket holds the k-th key. Every key in a higher bucket is in the answer. Every key in a lower bucket is out.
3. Keep only the keys in the boundary bucket as candidates, set k to the number still needed, and repeat on the next 8 bits.
4. After at most 4 rounds for 32-bit keys, the boundary is exact. One more pass writes out every key above it, plus enough keys equal to it.

<!-- clip keep-only-the-bucket-with-the-kth -->

For uniformly distributed keys, each round shrinks the candidate set by about 256x: 10M candidates become about 39K, then about 150. AIR Top-K adds an adaptive rule: when the candidate set stays large (skewed data), it skips writing a candidate buffer and re-reads the input instead.

```cuda
#include <cub/cub.cuh>
#include <cuda/stream_ref>

// Largest k scores and their indices. CCCL 3.5 only accepts this requirement set:
// non-deterministic selection, unsorted output. Sort the k results yourself if order matters.
void top_k(const float* d_scores, float* d_top_scores,
           const int* d_ids, int* d_top_ids, int n, int k, cudaStream_t stream) {
    auto req = cuda::execution::require(cuda::execution::determinism::not_guaranteed,
                                        cuda::execution::output_ordering::unsorted);
    auto env = cuda::std::execution::env{cuda::stream_ref{stream}, req};

    void* d_temp = nullptr;
    size_t temp_bytes = 0;
    CUDA_CHECK(cub::DeviceTopK::MaxPairs(d_temp, temp_bytes, d_scores, d_top_scores,
                                         d_ids, d_top_ids, n, k, env));
    CUDA_CHECK(cudaMallocAsync(&d_temp, temp_bytes, stream));
    CUDA_CHECK(cub::DeviceTopK::MaxPairs(d_temp, temp_bytes, d_scores, d_top_scores,
                                         d_ids, d_top_ids, n, k, env));
    CUDA_CHECK(cudaFreeAsync(d_temp, stream));
}
```

An empty environment does not compile against CCCL 3.5's `cub::DeviceTopK`: a `static_assert` requires `determinism::not_guaranteed` and `output_ordering::unsorted`.

```python
import torch

logits = torch.randn(64, 128_256, device="cuda")      # batch of 64, Llama-3-sized vocabulary
top_vals, top_idx = torch.topk(logits, k=50, dim=-1)  # batched top-k, sorted by default
```

### 6.5 SpMV: three CSR kernels and the cuSPARSE call

**Scalar CSR: one thread per row.** Correct, compact, and badly balanced on skewed rows. Neighboring threads also read `col_idx` at unrelated offsets, so the loads do not coalesce.

```cuda
__global__ void spmv_csr_scalar(int m, const int* __restrict__ row_ptr,
                                const int* __restrict__ col_idx,
                                const float* __restrict__ val,
                                const float* __restrict__ x, float* __restrict__ y) {
    int row = blockIdx.x * blockDim.x + threadIdx.x;
    if (row >= m) return;
    float sum = 0.0f;
    for (int j = row_ptr[row]; j < row_ptr[row + 1]; ++j)
        sum += val[j] * x[col_idx[j]];
    y[row] = sum;
}
```

**Vector CSR: one warp per row.** The 32 lanes stride through the row together, so the `val` and `col_idx` loads coalesce. A shuffle reduction combines the partial sums (see [warp_level_primitives_and_cooperative_groups](../warp_level_primitives_and_cooperative_groups/warp_level_primitives_and_cooperative_groups.md)). It wastes lanes on rows shorter than 32.

```cuda
__global__ void spmv_csr_vector(int m, const int* __restrict__ row_ptr,
                                const int* __restrict__ col_idx,
                                const float* __restrict__ val,
                                const float* __restrict__ x, float* __restrict__ y) {
    int warp = (blockIdx.x * blockDim.x + threadIdx.x) / 32;
    int lane = threadIdx.x % 32;
    if (warp >= m) return;                       // whole warp exits together
    float sum = 0.0f;
    for (int j = row_ptr[warp] + lane; j < row_ptr[warp + 1]; j += 32)
        sum += val[j] * x[col_idx[j]];
    for (int off = 16; off > 0; off >>= 1)
        sum += __shfl_down_sync(0xffffffff, sum, off);
    if (lane == 0) y[warp] = sum;
}
```

**Merge-path CSR.** Merrill and Garland ("Merge-based Parallel Sparse Matrix-Vector Multiplication", SC16) treat SpMV as a merge of the `row_ptr` list and the nonzero list. Each thread takes an equal-length diagonal of the merge, so every thread gets the same number of (row-end + nonzero) items, whatever the row lengths. Rows that span threads are fixed up at the end. It is the scan-based balance trick again.

<!-- clip merge-path-cuts-rows-and-nonzeros-evenly -->

**cuSPARSE generic API.** Build a descriptor, query the buffer, run. `CUSPARSE_SPMV_CSR_ALG1` is the CSR default and may give slightly different results between runs. `CUSPARSE_SPMV_CSR_ALG2` is deterministic. `CUSPARSE_SPMV_SELL_ALG1` is the Sliced-ELL default and is deterministic.

```cuda
#include <cusparse.h>

void spmv_cusparse(cusparseHandle_t h, int m, int n, int nnz,
                   int* d_row_ptr, int* d_col_idx, float* d_val,
                   float* d_x, float* d_y, cudaStream_t stream) {
    cusparseSetStream(h, stream);
    cusparseSpMatDescr_t A;
    cusparseDnVecDescr_t X, Y;
    cusparseCreateCsr(&A, m, n, nnz, d_row_ptr, d_col_idx, d_val,
                      CUSPARSE_INDEX_32I, CUSPARSE_INDEX_32I,
                      CUSPARSE_INDEX_BASE_ZERO, CUDA_R_32F);
    cusparseCreateDnVec(&X, n, d_x, CUDA_R_32F);
    cusparseCreateDnVec(&Y, m, d_y, CUDA_R_32F);

    const float alpha = 1.0f, beta = 0.0f;
    size_t bytes = 0;
    void* d_buf = nullptr;
    cusparseSpMV_bufferSize(h, CUSPARSE_OPERATION_NON_TRANSPOSE, &alpha, A, X, &beta, Y,
                            CUDA_R_32F, CUSPARSE_SPMV_CSR_ALG2, &bytes);   // deterministic
    cudaMallocAsync(&d_buf, bytes, stream);
    cusparseSpMV(h, CUSPARSE_OPERATION_NON_TRANSPOSE, &alpha, A, X, &beta, Y,
                 CUDA_R_32F, CUSPARSE_SPMV_CSR_ALG2, d_buf);

    cudaFreeAsync(d_buf, stream);
    cusparseDestroySpMat(A);
    cusparseDestroyDnVec(X);
    cusparseDestroyDnVec(Y);
}
```

When the same sparsity pattern is multiplied many times (an iterative solver, PageRank, every GNN layer), call `cusparseSpMV_preprocess` once. The documentation says it may speed up the later `cusparseSpMV` calls on that matrix.

**Building SELL.** `cusparseCreateSlicedEll(&A, rows, cols, nnz, sellValuesSize, sliceSize, sellSliceOffsets, sellColInd, sellValues, ...)` takes `nslices + 1` slice offsets and column-major slices padded with column index `-1`. Count the padding before you switch formats: `sellValuesSize / nnz` is your extra traffic factor.

**SpMM and the Python side.**

```python
import cupy as cp
import cupyx.scipy.sparse as cpsp
import torch

A = cpsp.random(1_000_000, 1_000_000, density=1e-5, format="csr", dtype=cp.float32)
x = cp.random.rand(1_000_000, dtype=cp.float32)
y = A @ x                                  # SpMV through cuSPARSE

idx = torch.randint(0, 100_000, (2, 2_000_000), device="cuda")
adj = torch.sparse_coo_tensor(idx, torch.ones(2_000_000, device="cuda"),
                              (100_000, 100_000)).coalesce().to_sparse_csr()
h = torch.randn(100_000, 256, device="cuda")
h_next = adj @ h                           # SpMM: each nonzero reused 256 times
```

### 6.6 Frontier BFS

A level-synchronous top-down BFS keeps the current frontier as a queue of vertex IDs. Each thread takes one frontier vertex, walks its neighbors, and claims each unvisited one with `atomicCAS` on the distance array. Only the thread whose CAS succeeds appends the vertex to the next frontier.

```cuda
__global__ void bfs_top_down(const int* __restrict__ row_ptr,
                             const int* __restrict__ col_idx,
                             const int* __restrict__ frontier, int frontier_size,
                             int* next_frontier, int* next_size,
                             int* dist, int level) {
    int i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i >= frontier_size) return;
    int u = frontier[i];
    for (int e = row_ptr[u]; e < row_ptr[u + 1]; ++e) {
        int v = col_idx[e];
        if (atomicCAS(&dist[v], -1, level + 1) == -1) {   // exactly one thread wins v
            int pos = atomicAdd(next_size, 1);
            next_frontier[pos] = v;
        }
    }
}

// Host loop: swap frontiers until the next one is empty.
// Copying next_size back each level is a sync point. Keep the loop on the
// device (CUDA graph with a WHILE node) when levels are many and small.
```

Two weaknesses remain, and both have standard fixes:

1. **Vertex-level imbalance.** A frontier vertex with degree 100,000 makes one thread walk 100,000 edges. The fix is Merrill's gather: scan the frontier's degrees to get each vertex's edge range, then give each thread a fixed slice of **edges**. Large-degree vertices get a whole block, medium ones a warp, small ones a thread.
2. **Atomic contention on `next_size`.** Every successful claim does a global `atomicAdd`. Warp-aggregated atomics (one `atomicAdd` per warp, then a ballot-and-popcount rank per lane) cut that by up to 32x.

With cuGraph the same traversal is one call:

```python
import cudf
import cugraph

edges = cudf.read_parquet("edges.parquet")          # columns: src, dst
G = cugraph.Graph(directed=False)
G.from_cudf_edgelist(edges, source="src", destination="dst")
result = cugraph.bfs(G, start=0)                    # cudf DataFrame: vertex, distance, predecessor
```

### 6.7 Open-addressing hash table

A slot holds a key and a value packed into one 64-bit word, so one `atomicCAS` claims both at once. The empty slot is the all-ones word, so key `0xFFFFFFFF` is reserved.

```cuda
constexpr unsigned long long EMPTY_SLOT = 0xFFFFFFFFFFFFFFFFull;

__device__ __forceinline__ uint32_t hash32(uint32_t k) {   // murmur3 finalizer
    k ^= k >> 16; k *= 0x85ebca6bu; k ^= k >> 13; k *= 0xc2b2ae35u; k ^= k >> 16;
    return k;
}

__device__ bool insert(unsigned long long* slots, uint32_t capacity_pow2,
                       uint32_t key, uint32_t value) {
    unsigned long long desired = (static_cast<unsigned long long>(key) << 32) | value;
    uint32_t mask = capacity_pow2 - 1;
    uint32_t i = hash32(key) & mask;
    for (uint32_t probe = 0; probe < capacity_pow2; ++probe) {
        unsigned long long old = atomicCAS(&slots[i], EMPTY_SLOT, desired);
        if (old == EMPTY_SLOT) return true;                       // claimed an empty slot
        if (static_cast<uint32_t>(old >> 32) == key) return false; // key already present
        i = (i + 1) & mask;                                       // linear probe
    }
    return false;                                                 // table full
}
```

The expected probe count for linear probing grows sharply as the load factor approaches 1, so GPU tables usually run at 50-80% load. cuCollections wraps all of this, adds cooperative-group probing, and gives a host bulk API and a device-side `ref` API:

```cuda
#include <cuco/static_map.cuh>
#include <thrust/device_vector.h>

cuco::static_map<int, int> map{200'000,                 // capacity: 50% load for 100K keys
                               cuco::empty_key{-1},
                               cuco::empty_value{-1}};
// Bulk API from the host:
//   map.insert(pairs_begin, pairs_end);
//   map.find(keys_begin, keys_end, out_begin);   missing keys come back as -1
// Device API inside your own kernel:
//   auto ref = map.ref(cuco::insert);   then   ref.insert(cuco::pair{k, v});
```

**Why cooperative probing helps.** With `CGSize = 4`, four threads load four adjacent slots in one coalesced access and vote on the result with a ballot. A key that would need 8 serial probes alone needs 2 group steps. The cost is that each key now uses 4 threads, so the win depends on the load factor and the key distribution, and the right `CGSize` is something you benchmark.

### 6.8 IVF-PQ and CAGRA with cuVS

**IVF-PQ mechanics.** Build runs k-means to split the dataset into `n_lists` clusters. Each vector's residual (vector minus its cluster center) is split into `pq_dim` sub-vectors. Each sub-vector is replaced by the ID of its nearest codeword among `2^pq_bits` codewords. A 768-dimensional float32 vector is 3,072 bytes. With `pq_dim = 96` and `pq_bits = 8` its code is 96 bytes, a 32x reduction.

Search finds the `n_probes` nearest clusters (a small GEMM), then, for each query and probed cluster, builds a lookup table of distances from the query's sub-vectors to every codeword: `pq_dim x 2^pq_bits` entries. Scoring a database vector is then `pq_dim` table lookups and adds, with no multiplies.

| `pq_dim` | `pq_bits` | LUT entries | LUT size, float32 | LUT size, float16 |
|---|---|---|---|---|
| 64 | 8 | 16,384 | 64 KB | 32 KB |
| 96 | 8 | 24,576 | 96 KB | 48 KB |
| 128 | 8 | 32,768 | 128 KB | 64 KB |

The LUT must live in shared memory for the fast kernel. cuVS exposes `lut_dtype` (float32, float16 or uint8) because a smaller table fits more queries per SM, with a small recall loss that the documentation notes.

```python
import cupy as cp
from cuvs.neighbors import ivf_pq, cagra, refine

dataset = cp.random.rand(10_000_000, 768, dtype=cp.float32)
queries = cp.random.rand(10_000, 768, dtype=cp.float32)
k = 10

# IVF-PQ: compressed scan, then exact re-ranking of 4k candidates
pq_index = ivf_pq.build(ivf_pq.IndexParams(n_lists=4096, pq_dim=96, pq_bits=8), dataset)
sp = ivf_pq.SearchParams(n_probes=64, lut_dtype=cp.float16)
cand_d, cand_i = ivf_pq.search(sp, pq_index, queries, 4 * k)
dist, nbrs = refine(dataset, queries, cand_i, k, metric="sqeuclidean")

# CAGRA: fixed-degree graph, batched greedy walk
cg_index = cagra.build(cagra.IndexParams(graph_degree=64, intermediate_graph_degree=128), dataset)
dist, nbrs = cagra.search(cagra.SearchParams(itopk_size=128, search_width=1), cg_index, queries, k)
```

**CAGRA mechanics.** Build makes an initial k-NN graph with `intermediate_graph_degree = 128` neighbors per node, using IVF-PQ by default or NN-Descent as an option. It then prunes the graph to `graph_degree = 64` with rank-based reordering and adds reverse edges so the graph stays navigable. Search keeps an internal top-k buffer of `itopk_size` candidates (must be at least k, default 64). Each iteration picks `search_width` unexpanded candidates and loads their 64 neighbors. A small hash table filters IDs it has already seen. `team_size` threads compute each distance, and the new candidates merge into the buffer. `algo="single_cta"` gives each query one thread block and suits large batches. `"multi_cta"` spreads one query across several blocks and suits batches of a few queries, where single-CTA would leave most SMs idle.

---

## 7. Real-World Examples

- **LLM token sampling.** Every decode step of a serving engine takes the top-k (and often top-p) of a logits row for every sequence in the batch. The row is as wide as the vocabulary, 128,256 entries for Llama 3. That is a batched selection problem, and a full sort per row is the slow way to solve it.
- **Mixture-of-Experts dispatch.** MoE layers sort or histogram token-to-expert assignments to group each expert's tokens into a contiguous range before the expert GEMMs. The [MoE dispatch case study](../case_studies/optimize_moe_expert_parallel_dispatch.md) carries this through end to end.
- **GPU dataframes.** RAPIDS cuDF builds groupby, sort and join on Thrust and CUB primitives such as radix sort and segmented reduce, as the [library module](../cuda_math_and_dnn_libraries/cuda_math_and_dnn_libraries.md) describes.
- **Vector databases and RAG retrieval.** Milvus exposes CAGRA as its `GPU_CAGRA` index type, built on cuVS. Faiss ships `GpuIndexCagra`. The retrieval side of these systems is in [embeddings_and_similarity_search](../../llm/embeddings_and_similarity_search/embeddings_and_similarity_search.md) and [information_retrieval_and_search](../../ml/information_retrieval_and_search/information_retrieval_and_search.md).
- **Graph neural networks.** A message-passing layer is an SpMM between the (normalized) adjacency matrix and the node-feature matrix. The model side lives in [graph_neural_networks](../../ml/graph_neural_networks/graph_neural_networks.md). This module covers why the sparse format and the feature width decide its speed.
- **Graph500.** The Graph500 benchmark ranks machines by BFS throughput (traversed edges per second) on synthetic power-law graphs. Direction-optimizing BFS was developed against exactly this kind of graph.

---

## 8. Tradeoffs

### Sort choice

| Situation | Choice | Why |
|---|---|---|
| 1M+ primitive keys | `cub::DeviceRadixSort` | Bandwidth-bound passes, about 2n traffic per digit with Onesweep |
| Custom comparator or struct keys | `cub::DeviceMergeSort` / `thrust::sort` with comparator | Radix needs a bit decomposition (CUB accepts a decomposer for user types) |
| Keys use few significant bits | Radix sort with `end_bit` | Fewer passes, proportional saving |
| Many small, uneven segments | `cub::DeviceSegmentedSort` | Size-grouped kernels, no per-segment launch |
| Few huge segments | `cub::DeviceSegmentedRadixSort` | Tuned for tens of thousands of items per segment and up |
| Need only the top k | `cub::DeviceTopK` / `torch.topk` | Up to 5x over a full sort for small k (CCCL 3.2 notes) |

### Sparse format choice

| Matrix shape | Format | Padding cost | Load balance |
|---|---|---|---|
| Uniform row lengths (stencil, FEM) | ELL or SELL | Near zero | Perfect |
| Moderate variation | SELL-C-sigma | Bounded per slice | Good |
| Power-law (web, social graphs) | CSR with a balanced kernel (merge path, cuSPARSE) | None | Depends on the kernel |
| Block-sparse weights | Blocked-ELL or BSR | Zeros inside blocks | Good, Tensor Core friendly |

### ANN index choice

| Need | IVF-PQ | CAGRA | Brute force |
|---|---|---|---|
| Memory per vector | Smallest (code bytes) | Full vector + graph | Full vector |
| Large-batch throughput | High | Highest in the CAGRA paper's comparison | Good for small datasets (GEMM) |
| Single-query latency | Moderate | Low (multi-CTA) | Grows with dataset |
| Recall control | `n_probes`, `pq_dim`, refine | `itopk_size`, `search_width` | Exact |
| Build time | k-means + encoding | k-NN graph + optimize | None |

---

## 9. When to Use / When NOT to Use

### Use these GPU algorithms when

- The data is already on the GPU. Sorting 10M keys on the device avoids two PCIe transfers that each cost more than the sort.
- The problem is large enough to fill the device. CUB's radix sort uses tiles of 5,376 keys (256 threads x 21) on recent GPUs, so an array of a few thousand keys is a single block's work and pays launch overhead for nothing.
- A step in a GPU pipeline (sampling, routing, retrieval, a solver) would otherwise force a round trip to the CPU.
- You need many independent small problems solved at once (batched top-k, segmented sort, one BFS per source), which is where the GPU's width pays off.

### Do NOT reach for them when

- The array is tiny and on the host. `std::sort` on 1,000 elements finishes before a kernel launch returns.
- You can avoid the sort. A histogram or a hash-based groupby can replace "sort, then find runs". A top-k can replace "sort, then take the first k".
- The graph is a long path or a deep tree. BFS on a high-diameter graph runs thousands of tiny levels, and each level is a kernel launch plus a sync. A CPU or a different algorithm may win.
- You need exact nearest neighbors over a small dataset. A brute-force GEMM plus top-k is exact and often faster than building any index under about a million vectors.
- The sparse matrix is not very sparse. The library module's guidance stands: below roughly 90-95% sparsity (workload-dependent), a dense cuBLAS GEMM can beat cuSPARSE.

---

## 10. Common Pitfalls

1. **Sorting every bit of a key that uses 20.** The default `end_bit` is the key width. Bucket IDs, vertex IDs and timestamps relative to a base rarely use all 32 or 64 bits. Passing the real bit range removes whole passes.
2. **Carrying a wide payload through every pass.** Sorting 64-byte records directly multiplies the traffic of every pass. Sort `(key, index)` pairs and gather once.
3. **A host loop over segments.** One launch per segment turns a 2 ms batched sort into seconds of launch overhead. Use `DeviceSegmentedSort`.
4. **Expecting sorted output from `cub::DeviceTopK`.** In CCCL 3.5 it returns the k items unsorted and non-deterministically chosen among ties. Code that reads `out[0]` as the maximum is wrong. Sort the k results (cheap) when you need order.
5. **Thread-per-row CSR on a power-law matrix.** The kernel runs as long as its longest row. On a web graph with a vertex of degree 1,000,000, one thread does a million loop trips while 31 lanes of its warp sit idle. Use a balanced kernel or SELL with row sorting.
6. **Converting to ELL without counting padding.** One long row can make ELL several times larger than CSR. Compute `padded_slots / nnz` before switching.
7. **Bitwise tests on default cuSPARSE SpMV.** `CUSPARSE_SPMV_CSR_ALG1` may change the last bits between runs. A golden-output test that passes locally and fails in CI often comes from this. Use `CSR_ALG2` for tests that compare bits.
8. **Check-then-write in a hash table or BFS.** Reading a slot or a distance, seeing it empty, and then writing it is a race. Two threads both see empty, both write, and one key or one parent is lost with no error. The fix is a single `atomicCAS`, shown below.
9. **A hash table that is too full.** At load factors near 1, linear probing degenerates into long scans, and an insert into a full table without a probe limit loops forever.
10. **Tuning ANN speed without measuring recall.** Lowering `n_probes` or `itopk_size` always makes the benchmark faster. Without a ground-truth recall check, the "optimization" quietly returns worse neighbors to the RAG pipeline.

**BROKEN -> FIX: losing keys in a GPU hash table insert**

```cuda
// BROKEN: check-then-write. Two threads hashing to the same empty slot both pass
// the check, both store, and the first key is overwritten. Duplicate keys can
// also land in two slots. No error is raised. The loop also never ends when the
// table is full.
__device__ void insert_broken(unsigned long long* slots, uint32_t capacity_pow2,
                              uint32_t key, uint32_t value) {
    uint32_t mask = capacity_pow2 - 1;
    uint32_t i = hash32(key) & mask;
    while (true) {
        if (slots[i] == EMPTY_SLOT) {                                   // check
            slots[i] = (static_cast<unsigned long long>(key) << 32) | value; // write
            return;
        }
        i = (i + 1) & mask;
    }
}
// Symptom in production: a GPU groupby reports 9,998,712 groups for 10,000,000
// distinct keys, and the count changes from run to run.
```

```cuda
// FIX: claim the slot and write the pair in one atomicCAS on the packed 64-bit word.
// Exactly one thread can move a slot from EMPTY_SLOT to its pair. A loser re-reads
// what the winner wrote, detects a duplicate key, or probes on. The probe count is
// bounded, so a full table returns false instead of hanging.
__device__ bool insert_fixed(unsigned long long* slots, uint32_t capacity_pow2,
                             uint32_t key, uint32_t value) {
    unsigned long long desired = (static_cast<unsigned long long>(key) << 32) | value;
    uint32_t mask = capacity_pow2 - 1;
    uint32_t i = hash32(key) & mask;
    for (uint32_t probe = 0; probe < capacity_pow2; ++probe) {
        unsigned long long old = atomicCAS(&slots[i], EMPTY_SLOT, desired);
        if (old == EMPTY_SLOT) return true;
        if (static_cast<uint32_t>(old >> 32) == key) return false;
        i = (i + 1) & mask;
    }
    return false;
}
```

The same pattern fixes BFS: `atomicCAS(&dist[v], -1, level + 1)` makes exactly one thread the discoverer of `v`. The memory-model reasoning behind why the plain store races is in [synchronization_and_atomics](../synchronization_and_atomics/synchronization_and_atomics.md).

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|---|---|---|
| CUB (CCCL 3.5) | Device-wide sort, segmented sort, top-k, scan | `DeviceRadixSort` (Onesweep policy), `DeviceSegmentedSort`, `DeviceTopK`, `DeviceBatchedTopK` |
| Thrust (CCCL 3.5) | STL-style `sort`, `sort_by_key`, `unique` | Dispatches to CUB radix sort for primitive keys |
| cuSPARSE | SpMV, SpMM, SpGEMM, sparse solvers | Generic API: CSR, CSC, COO, Sliced-ELL, Blocked-ELL, BSR |
| cuCollections (`cuco`) | `static_map`, `static_set`, multimap, bloom filter, HyperLogLog | Header-only, open addressing with cooperative-group probing |
| cuGraph (26.10) | BFS, SSSP, PageRank, connected components, Louvain | Python API over cuDF edge lists |
| Gunrock | Research GPU graph library | Frontier-centric programming model |
| cuVS (26.10) | IVF-Flat, IVF-PQ, CAGRA, brute force, k-means | C, C++, Python, Rust bindings |
| FAISS (1.16.1) | Vector search library | `GpuIndexCagra`, GPU IVF indexes |
| Milvus | Vector database | `GPU_CAGRA` and other `GPU_*` index types built on cuVS |
| CuPy | NumPy/SciPy-style arrays | `cupy.sort`, `cupy.argsort`, `cupyx.scipy.sparse` |
| PyTorch | Tensors on GPU | `torch.sort`, `torch.topk`, `torch.sparse` CSR and COO |
| Nsight Compute | Kernel profiling | Check DRAM throughput against peak for the bandwidth-bound passes |

---

## 12. Interview Questions with Answers

**Q: Why is LSD radix sort the default large sort on a GPU instead of a comparison sort?**
**Short:** Radix sort does a fixed number of bandwidth-bound passes with no data-dependent branches, so it runs near HBM bandwidth where a comparison sort needs log n rounds.
A comparison sort needs about `log2(n)` rounds of compares: 28 rounds for 256M keys, each with branches that diverge on the data. LSD radix sort with 8-bit digits makes exactly 4 passes over 32-bit keys, and each pass is a histogram, a scan and a stable scatter with no compares at all. Every pass is a streaming read and write, which is the access pattern GPUs do best. Onesweep reports 29.4 GKey/s for 256M 32-bit keys on an A100. Merge sort is still the right tool when keys have no fixed-width bit representation or need a custom comparator.

**Q: What does `cub::DeviceTopK` in CCCL 3.5 return, and what goes wrong if you treat the output as sorted?**
**Short:** It returns the k largest or smallest items in unspecified order, with ties chosen non-deterministically, so reading out[0] as the maximum is a bug.
CCCL 3.5's `DeviceTopK` only compiles when the caller requests `determinism::not_guaranteed` and `output_ordering::unsorted` through `cuda::execution::require`. The k items are the right set, but in no particular order, and which of several equal keys gets picked can change between runs. Code that assumes `out[0]` is the maximum, or that compares top-k outputs bit for bit across runs, breaks. Sort the k results afterwards when you need order. That sort is cheap because k is small.

**Q: What did Onesweep change compared with the earlier reduce-then-scan radix sort?**
**Short:** It builds all digit histograms in one upfront pass and uses a decoupled look-back scan, so each digit pass reads and writes each key once: about 2n traffic instead of 3n.
The older design ran each digit pass as two kernels: one read all keys to count digits per tile, and a second read them again to scatter, which is about 3n global operations per pass. Onesweep reads the input once at the start and computes the histograms for every digit position together. Each digit pass then ranks its tile in shared memory, gets its per-digit global offset through a chained (decoupled look-back) scan across tiles, and scatters, all in one kernel. Adinets and Merrill report about a 1.5x speedup over the previous CUB sort on an A100. CCCL 3.5's default `DeviceRadixSort` policy selects it.

**Q: Your sort keys are bucket IDs below 2^20. How do you make CUB's radix sort faster without changing the algorithm?**
**Short:** Pass begin_bit = 0 and end_bit = 20, so CUB sorts only the significant bits and runs 3 digit passes instead of 4.
CUB sorts all bits of the key type by default because it cannot know your value range. With 8-bit digits, a 32-bit key costs 4 passes, but keys below 2^20 need only `ceil(20 / 8) = 3`, a 25% cut in digit-pass traffic. The saving is larger for 64-bit keys whose real range is small: 40 significant bits take 5 passes instead of 8. The same thinking applies to payloads: sort `(key, index)` and gather wide records once at the end.

**Q: Why would a CSR SpMV with one thread per row run slowly on a social-network adjacency matrix?**
**Short:** Row lengths follow a power law, so a few threads walk huge rows while their warp neighbors finish at once, and the uneven column reads do not coalesce.
The kernel cannot finish before its longest row does. In a power-law graph one vertex can have a million neighbors while the median has ten, so one thread does a million loop trips while 31 lanes of its warp idle. Neighboring threads also read `val` and `col_idx` at unrelated offsets, so each warp load touches many cache lines. Fixes are a warp-per-row kernel for long rows, a merge-path kernel that gives every thread an equal share of nonzeros, SELL-C-sigma with row sorting, or cuSPARSE's tuned SpMV.

**Q: Is cuSPARSE SpMV deterministic?**
**Short:** It depends on the algorithm: the CSR default CUSPARSE_SPMV_CSR_ALG1 may vary between runs, while CSR_ALG2 and the Sliced-ELL SELL_ALG1 give bitwise-identical results.
The cuSPARSE documentation says `CUSPARSE_SPMV_CSR_ALG1`, the default for CSR and CSC, "may produce slightly different results during different runs with the same input parameters", because the order of floating-point additions can change. `CUSPARSE_SPMV_CSR_ALG2` and `CUSPARSE_SPMV_COO_ALG2` are deterministic, and `CUSPARSE_SPMV_SELL_ALG1` (the Sliced-ELL default) is deterministic too. Choose a deterministic algorithm on purpose for golden-output tests and reproducible training. Otherwise a test can pass locally and fail in CI on the last bit.

**Q: What problem does SELL solve that ELL and CSR each fail to solve?**
**Short:** ELL coalesces but pads every row to the longest row, and CSR has no padding but load-imbalances. SELL pads only within slices of C rows, keeping coalescing with bounded padding.
ELL stores every row padded to the longest row in column-major order, so lane i of a warp reads row i and every load coalesces. But one 10,000-nonzero row pads a million short rows to 10,000. CSR stores no padding but leaves row lengths uneven across threads. SELL cuts the matrix into slices of `C` rows and pads each slice only to its own longest row. SELL-C-sigma first sorts rows by length inside windows of `sigma` rows, so long rows share slices with long rows. In the 8-row example in Section 5, ELL needs 72 slots for 20 nonzeros, SELL with C = 4 needs 48, and SELL with sorting needs 40.

**Q: Why is SpMM so much more efficient per FLOP than SpMV?**
**Short:** SpMV uses each nonzero once, about 2 FLOPs per 8 bytes, while SpMM with n dense columns reuses each nonzero n times, raising arithmetic intensity with n.
In SpMV every nonzero (4-byte value plus 4-byte column index) is loaded for one multiply-add, so the kernel is bandwidth-bound whatever you do. In SpMM `C = A B` with `B` having `n` columns, each nonzero of `A` is loaded once and used for `n` multiply-adds against a row of `B`. A GNN layer with 256 features per node therefore gets far more work per byte of the sparse matrix. That is why you batch: 256 separate SpMVs reload the sparse matrix 256 times.

**Q: In a frontier BFS kernel, how do you stop two threads from adding the same vertex to the next frontier?**
**Short:** Claim each vertex with atomicCAS on its distance from -1 to level + 1, and only the thread whose CAS succeeds appends it to the next frontier.
Two frontier vertices that share a neighbor can reach it in the same level. If both threads read `dist[v] == -1` and then write, both append `v`, and the frontier grows with duplicates (or the parent array gets two writers). `atomicCAS(&dist[v], -1, level + 1)` returns `-1` to exactly one thread. Only that thread reserves a slot with `atomicAdd` on the frontier size and writes `v`. Warp-aggregated atomics then cut the `atomicAdd` traffic by up to 32x.

**Q: When does direction-optimizing BFS switch from top-down to bottom-up, and why does it help?**
**Short:** It switches to bottom-up when frontier out-edges exceed unvisited-vertex edges divided by alpha (14), and back when the frontier drops below n divided by beta (24).
Top-down checks every edge out of the frontier, which is wasteful when the frontier is a large part of the graph and most neighbors are already visited. Bottom-up has each unvisited vertex scan its neighbors and stop at the first one in the frontier, which skips most edges in the middle levels of a low-diameter graph. Beamer, Asanovic and Patterson switch when `m_f > m_u / alpha` and the frontier is growing, and switch back when `n_f < n / beta` and it is shrinking, with alpha = 14 and beta = 24 tuned on their graph suite. The frontier changes from a queue to a bitmap at each switch.

**Q: Why do GPU hash tables usually use open addressing instead of chaining?**
**Short:** Open addressing keeps keys in one flat array, so a probe is a coalescible load and an insert is one atomicCAS, while chaining needs allocation and pointer chasing.
A chained table needs a node allocation per insert and a dependent load per chain step, both slow on a GPU. Open addressing stores keys and values directly in a fixed array: an insert claims a slot with a single `atomicCAS`, and linear probing walks neighboring slots in the same cache lines. The price is a fixed capacity, reserved sentinel values for empty (and erased) slots, and a load-factor ceiling, usually 50-80%, beyond which probe sequences grow long. cuCollections' `static_map` is this design. Slab-based chaining (SlabHash) exists for tables that must grow.

**Q: What is cooperative-group probing in cuCollections, and what does it trade?**
**Short:** A group of CGSize threads probes CGSize adjacent slots at once with one coalesced load and a ballot, trading more threads per key for fewer serial probe steps.
With `cuco::linear_probing<4, Hash>`, four threads handle one key together. They load four neighboring slots in one access, vote with a ballot on whether any slot matches or is empty, and advance by four slots per step. A key that needs 8 probes serially needs 2 group steps. Each key now occupies 4 threads instead of 1, so at low load factors (short probe sequences) a group size of 1 can win, and at high load factors larger groups win. Benchmark `CGSize` for your load factor and key distribution.

**Q: How does radix select find the top k without sorting?**
**Short:** It histograms the top digit, finds the bucket containing the k-th key, keeps only that bucket's keys as candidates, and repeats on the next digit until the boundary is exact.
For 32-bit keys and 8-bit digits, the first pass counts keys per top-byte bucket. Scanning buckets from the largest down shows which bucket holds the k-th key: everything above it is in the answer, everything below is out. Only the boundary bucket's keys go to the next pass, with k reduced by the keys already accepted. For uniform data each pass shrinks the candidates by about 256x, so 10M become about 39K and then about 150. AIR Top-K, which `cub::DeviceTopK` builds on, adapts to skewed data by skipping the candidate buffer when it would not shrink.

**Q: How does CAGRA's graph search differ from HNSW, and why does that suit a GPU?**
**Short:** CAGRA uses a flat graph with a fixed out-degree and expands a fixed number of parents per step, so each step is a regular batch of distance computations instead of HNSW's variable multi-layer walk.
HNSW is a multi-layer graph with variable degree, walked greedily one node at a time, which is pointer-chasing with little parallelism per query. CAGRA prunes its graph to a fixed `graph_degree` (default 64) and keeps an internal top-k buffer (`itopk_size`). Each iteration expands `search_width` parents, computes 64 distances per parent with `team_size` threads each, and filters revisits through a small hash table. The fixed shape lets one thread block (single-CTA) or several (multi-CTA) process a query with predictable work. The CAGRA paper reports 33-77x higher large-batch throughput than HNSW at 90-95% recall.

**Q: What does IVF-PQ trade for its memory savings, and why do you refine the results?**
**Short:** It stores each vector as pq_dim short codes, so distances are approximate, and refine re-scores a larger candidate set with exact vectors to recover recall.
IVF-PQ clusters the dataset into `n_lists` lists and stores each residual as `pq_dim` codes of `pq_bits` bits. A 768-dim float32 vector (3,072 bytes) becomes 96 bytes with `pq_dim = 96` and `pq_bits = 8`. Distances computed from codes are approximations, so the true nearest neighbor can rank below an impostor. The standard fix is to search for about `4k` candidates and call `refine` to re-rank them with exact distances from the original vectors, which costs one small extra read per candidate. `n_probes` sets how many lists each query scans, the main speed-versus-recall knob.

**Q: Why does the IVF-PQ lookup-table size matter for kernel performance?**
**Short:** The LUT has pq_dim x 2^pq_bits entries and must fit in shared memory. At pq_dim 128 and 8 bits it is 128 KB in float32, so cuVS offers float16 or uint8 LUTs.
Scoring a code is `pq_dim` lookups into a table of distances from the query's sub-vectors to every codeword, so the table must sit in shared memory to be fast. With `pq_dim = 128` and `pq_bits = 8` it holds 32,768 entries: 128 KB in float32, more than most configurations give one block. cuVS exposes `lut_dtype` as float32, float16 or uint8. Its documentation says a smaller type reduces shared memory so the fast kernel fits, with a slight recall loss. Fewer bytes per LUT also means more queries in flight per SM.

**Q: When should you use `cub::DeviceSegmentedSort` rather than `DeviceSegmentedRadixSort` or a loop of device sorts?**
**Short:** Use DeviceSegmentedSort for many segments of mixed or moderate size, SegmentedRadixSort for a few very large segments, and never a host loop of one sort per segment.
`DeviceSegmentedSort` groups segments by size and launches a kernel matched to each group, so warp-sized and block-sized segments do not waste a device-wide sort. CUB documents `DeviceSegmentedRadixSort` as optimized for large segments of tens of thousands of items and more. A host loop launches one device sort per segment, so 100,000 small segments become 100,000 launches of a kernel built for millions of keys. Note that `DeviceSegmentedSort::SortPairs` is not stable. Use `StableSortPairs` when equal keys must keep their order.

---

## 13. Best Practices

1. **Start from the library call and profile it.** CUB, cuSPARSE, cuCollections, cuGraph and cuVS are tuned per architecture. Write a custom kernel only when a profile shows the library call is the bottleneck and you can name what it does wrong.
2. **Give the library what you know.** Pass the real bit range to radix sort. Pass segment offsets instead of looping. Request the determinism and ordering you need from top-k.
3. **Sort indices, not records.** Carry a 4-byte index through the passes and gather wide payloads once.
4. **Measure padding before changing sparse formats.** `padded_slots / nnz` is the traffic multiplier. Move to SELL only when sorting rows keeps it near 1.
5. **Balance by edges or nonzeros, not by rows or vertices.** Scan the degrees, then split the work evenly. This is the single fix behind merge-path SpMV and Merrill's BFS gather.
6. **Commit irregular writes with one atomic.** `atomicCAS` to claim, `atomicAdd` (warp-aggregated) to reserve output space. Never check-then-write.
7. **Keep hash tables at 50-80% load and bound every probe loop.** Size the table up front and return a failure instead of spinning.
8. **Tune ANN parameters against a ground-truth recall set.** Report recall@k next to every QPS number. Use `refine` with IVF-PQ when recall matters more than a small extra read.
9. **Pick deterministic variants for tests.** `CUSPARSE_SPMV_CSR_ALG2`, a stable sort, and sorting the top-k output keep golden tests stable.
10. **Check DRAM throughput in Nsight Compute.** These kernels are bandwidth-bound. A sort or SpMV well below the device's memory throughput has an imbalance, a non-coalesced pattern or an extra pass to find.

---

## 14. Case Study

**Scenario (illustrative).** A team runs PageRank on a web graph inside a GPU analytics pipeline on one H100 SXM (HBM3, 3.35 TB/s peak). The graph has 50M vertices and 1B directed edges, stored as CSR. The degree distribution is power-law: the median vertex has 8 in-links, and the largest has about 2M. Each PageRank iteration is one SpMV over the transposed adjacency matrix, and a run needs about 50 iterations. The first version wrote its own thread-per-row CSR kernel. The numbers below are a bandwidth model, not a measurement. They show where the time must go, and a real profile is the check.

**Bandwidth floor for one SpMV.**

| Array | Size |
|---|---|
| `val` (float32, 1B entries) | 4.0 GB |
| `col_idx` (int32, 1B entries) | 4.0 GB |
| `row_ptr` (int32, 50M + 1) | 0.2 GB |
| `y` write (float32, 50M) | 0.2 GB |
| `x` gathers (best case, cached) | 0.2 GB |
| Total, best case | about 8.6 GB |

At 3.35 TB/s the floor is `8.6 GB / 3.35 TB/s = 2.6 ms` per iteration, about 130 ms for 50 iterations. PageRank's values are all `1 / out_degree`, so storing them is optional: a pattern-only kernel that scales `x` by the out-degree first drops 4 GB and moves the floor to about 1.4 ms. It has to be your own kernel, because the cuSPARSE CSR descriptor takes a values array.

```mermaid
flowchart LR
    classDef io    fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef bad   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef proc  fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef warn  fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    g(["CSR graph<br/>50M rows, 1B nnz"]) --> naive(["Thread per row<br/>naive kernel"])
    naive --> tail(["Tail set by<br/>2M-entry row"])
    g --> bal(["Balanced SpMV<br/>cuSPARSE or SELL"])
    bal --> floor(["Near bandwidth floor<br/>about 2.6 ms"])

    class g io
    class naive,tail bad
    class bal proc
    class floor warn
```

**BROKEN: the naive kernel.**

```cuda
// BROKEN: thread per row on a power-law matrix. The row with 2,000,000 in-links is
// one thread's serial loop. Its warp holds 31 idle lanes, and the kernel cannot
// retire until that thread finishes. Short rows also read col_idx at scattered
// offsets, so most warp loads touch many cache lines.
__global__ void pagerank_spmv_naive(int m, const int* row_ptr, const int* col_idx,
                                    const float* contrib, float* next) {
    int row = blockIdx.x * blockDim.x + threadIdx.x;
    if (row >= m) return;
    float sum = 0.0f;
    for (int j = row_ptr[row]; j < row_ptr[row + 1]; ++j)
        sum += contrib[col_idx[j]];          // contrib[v] = rank[v] / out_degree[v]
    next[row] = 0.15f / m + 0.85f * sum;
}
```

The structural problem is visible without a stopwatch. The 2M-entry row is a chain of 2M dependent adds in one thread, which no amount of occupancy can parallelize. Every other thread of the grid finishes early, so the end of the kernel runs with one warp resident on one SM of 132. Nsight Systems GPU metrics sampling shows the SMs Active metric falling toward zero for the tail of the kernel, and Nsight Compute's DRAM throughput stays far below peak.

**FIX: balance by nonzeros.**

```cuda
// FIX, option 1: cuSPARSE. Every value of A_T is 1.0f, and the scaling by the
// out-degree is in `contrib`. The values are still read, so the floor is 2.6 ms.
// The library's CSR kernel splits work by nonzeros, not rows, so the 2M-entry row
// is spread across many threads. ALG2 keeps results bitwise reproducible, which
// lets the team compare PageRank vectors across runs exactly.
//   contrib = rank / out_degree      (one elementwise kernel, about 0.6 GB of traffic)
//   next    = A_T * contrib          (cusparseSpMV, CUSPARSE_SPMV_CSR_ALG2)
//   next    = 0.15/m + 0.85 * next   (fused into the next elementwise kernel)
//
// cusparseSpMV_preprocess runs once before the 50 iterations, because the
// sparsity pattern never changes.
//
// FIX, option 2: split the matrix by row length.
//   rows with   < 32 nnz -> SELL-C-sigma slices, one lane per row, coalesced
//   rows with 32-64K nnz -> one warp per row (spmv_csr_vector, Section 6.5)
//   rows with  > 64K nnz -> one block per row, block-wide reduction
// The three passes write disjoint rows of `next`, so they can run on three streams.
```

**What to verify.** The fixed kernel should approach the 2.6 ms floor (or 1.4 ms for your own pattern-only kernel), so Nsight Compute's DRAM throughput is the pass-fail metric, not a speedup ratio. If throughput stays low after balancing, the next suspect is the `x` gather. A random gather over 50M floats (200 MB) does not fit in L2. Reordering vertex IDs once, offline, so that neighbors get nearby IDs raises the cache hit rate of every iteration. GNN SpMM and sparse solvers follow the same two steps: balance by nonzeros, then cut bytes per nonzero.
