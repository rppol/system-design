# Case Study: Build a GPU ANN Search Kernel

## Intuition

> **Design intuition**: A RAG system turns a question into a 768-number vector and asks "which
> 10 of my 100 million passages point the same way?". Answering exactly means 100 million dot
> products per question, 153 GB of reads, about 46 ms of HBM time on an H100 for one query. An
> approximate nearest neighbor (ANN) index answers it by reading a few megabytes. The two index
> families in this file do that in different ways. A graph index (CAGRA) walks from a random
> start toward the query, one hop at a time, and reads only the vectors it visits. An inverted
> file with product quantization (IVF-PQ) jumps to the few clusters near the query and scans a
> compressed 96-byte code per vector instead of the 1,536-byte original.
>
> On a CPU both are pointer-chasing loops. On a GPU they become two very different kernels. The
> graph walk is a latency problem with a short serial chain and a burst of parallel distance
> work at every hop. The IVF-PQ scan is a bandwidth problem with a shared-memory lookup table in
> the inner loop. Each kernel has one decision that sets its speed, and in both cases it is a
> memory decision.

**Key insight**: The GPU does not make the graph walk shorter. A search still takes tens of
dependent hops. What the GPU changes is the work per hop: CAGRA expands a fixed-degree graph
(every node has exactly `graph_degree` neighbors), so each hop is a dense batch of 64 or more
distance computations that a thread block can do at once, with a team of 4 to 32 threads per
distance. HNSW's variable-degree, multi-layer graph was built for a CPU that does one distance at
a time. CAGRA's fixed degree is a choice made for SIMT.

The second insight is about IVF-PQ. Its inner loop is `distance += lut[m][code[m]]`, 96 times
per vector. That lookup table lives in shared memory or it does not, and cuVS documents that the
shared-memory kernel is typically 2 to 5x faster than the global-memory one. `pq_dim`, `pq_bits`
and `lut_dtype` set the table size, so they are kernel launch parameters as much as accuracy
parameters.

Boundary: what an embedding is, how chunking and re-ranking fit together, and why recall@10 is
the metric are in [`llm/rag_fundamentals`](../../llm/rag_fundamentals/rag_fundamentals.md) and
[`llm/embeddings_and_similarity_search`](../../llm/embeddings_and_similarity_search/embeddings_and_similarity_search.md).
Index choice as a database decision (HNSW vs IVF vs DiskANN, filtering, replication) is in
[`database/vector_databases`](../../database/vector_databases/vector_databases.md). The FAISS API
is in [`llm/faiss_deep_dive`](../../llm/faiss_deep_dive/faiss_deep_dive.md). The algorithm survey
is in [`gpu_algorithms_sort_sparse_graph_and_search`](../gpu_algorithms_sort_sparse_graph_and_search/gpu_algorithms_sort_sparse_graph_and_search.md).
**This file owns the kernels.**

---

## 1. Requirements Clarification

### Functional Requirements

- **Corpus:** 100M passage embeddings, `d = 768`, unit-normalized, stored as FP16. Inner product
  is the similarity, so for unit vectors the L2 ranking is the same ranking
  (`||a - b||^2 = 2 - 2 a.b`).
- **Query:** return the top `k = 10` passage ids per query, with scores.
- **Two operating points, one service:**
  - Online RAG: batch 1 to 16 queries, p99 retrieval latency under 10 ms.
  - Offline bulk (evaluation sets, re-indexing jobs, dedupe): batch 10,000, maximum QPS.
- **Recall@10 at least 0.95** against exact brute-force search, measured on a held-out query set.
- **Metadata filters:** a query may restrict results to one tenant's passages.
- **Incremental adds:** new passages arrive daily. A full index rebuild is allowed weekly.

### Non-Functional Requirements

- Hardware: H100 SXM GPUs, 80 GB HBM3 at 3.35 TB/s, 132 SMs, 228 KB shared memory per SM
  (227 KB per block), 50 MB L2.
- Results must not contain the same passage id twice. A duplicate wastes one of the 10 slots
  that the LLM sees and lowers recall without any error.
- The kernels must report their own recall in CI against a fixed ground-truth file. Recall is a
  correctness property here, the same way bitwise equality is for a sort.

### Out of Scope

- Producing the embeddings (the encoder model) and re-ranking with a cross-encoder. See
  [`llm/advanced_rag`](../../llm/advanced_rag/advanced_rag.md).
- Graph construction internals (NN-Descent, IVF-PQ-based kNN graph build, pruning). This file
  builds indexes with cuVS and writes the search kernels by hand.
- Distributed serving across hosts. The design uses up to 4 GPUs in one host.

---

## 2. Scale Estimation

### Memory per index

```
  raw corpus, FP16:        100M x 768 x 2 B            = 153.6 GB   (does not fit one 80 GB GPU)
  raw corpus, FP32:        100M x 768 x 4 B            = 307.2 GB

  CAGRA graph, degree 64:  100M x 64 x 4 B (uint32)    =  25.6 GB
  CAGRA total (FP16 data + graph):  1,792 B per vector = 179.2 GB
      -> 4 shards of 25M vectors, 44.8 GB each, one shard per GPU

  IVF-PQ, pq_dim 96, pq_bits 8:
      codes                100M x 96 B                 =   9.6 GB
      ids (int64)          100M x 8 B                  =   0.8 GB
      coarse centers       65,536 x 768 x 4 B          =   0.2 GB
      total                                            ~  10.6 GB  (fits one GPU, 7x headroom)
```

The first decision is forced by arithmetic: the uncompressed corpus does not fit one GPU, so a
graph index on full-precision vectors is a 4-GPU sharded design, and a compressed index is a
1-GPU design that can be replicated 4 times.

### Bytes read per query

**Brute force:** 153.6 GB per query, 46 ms at 3.35 TB/s. This is the ground-truth generator,
never the serving path.

**CAGRA per shard.** Assume `itopk_size = 128`, `search_width = 4`, about 40 iterations, and that
the visited-set filter removes half of each hop's 4 x 64 = 256 neighbor ids:

```
  distances per query per shard   40 x 128             =  5,120
  vector bytes                    5,120 x 1,536 B      =  7.9 MB
  graph-row bytes                 40 x 4 x 256 B       =  0.04 MB
  bandwidth floor per shard       7.9 MB / 3.35 TB/s   =  2.35 us   -> ~425K QPS per GPU
```

Every query visits all 4 shards, so the 4-GPU system has the same ~425K QPS ceiling as one GPU,
for large batches. The iteration count is an assumption. cuVS chooses `max_iterations`
automatically when it is 0, so measure it on your data before trusting this line.

**IVF-PQ.** `n_lists = 65,536` gives about 1,526 vectors per list. With `n_probes = 200`:

```
  codes scanned per query         200 x 1,526          = 305,200
  code bytes                      305,200 x 96 B       = 29.3 MB
  bandwidth floor                 29.3 MB / 3.35 TB/s  =  8.7 us     -> ~114K QPS per GPU
  4 replicas                                                          -> ~457K QPS
  refine: 40 candidates x 1,536 B FP16 originals       = 61 KB per query
```

The two designs land in the same throughput range on 4 GPUs. They differ in recall per byte,
in memory, and in latency, which section 5 compares.

### Latency at batch 1

The bandwidth numbers above assume the GPU is full. At batch 1 it is nearly empty, and latency
comes from dependent memory round trips:

```
  CAGRA, one query, one thread block:
      per iteration:  load parent's neighbor list  ->  load their vectors  (2 dependent trips)
      40 iterations x 2 trips x ~400-800 cycles at 1.98 GHz  =  16 to 32 us of pure latency

  IVF-PQ, one query:
      coarse step reads every center:  65,536 x 768 x 2 B (FP16)  = 100 MB  ->  30 us
      (201 MB and 60 us if the coarse GEMM runs in FP32)
      scan step: 29.3 MB spread over 200 blocks                     ->  ~9 us at full bandwidth
```

The coarse step is the surprise. cuVS's `coarse_search_dtype` recommends FP16 for this GEMM, and
even then, at batch 1 it is a GEMV that reads 100 MB of centers to choose 200 lists, which costs more than the scan it feeds. At batch 10,000 the same centers are read
once for all queries and the step becomes a 1.0 TFLOP GEMM
(`2 x 10,000 x 65,536 x 768`), about 1 ms against H100's 989 dense FP16 TFLOPS. The roofline
reasoning is in
[`cross_cutting/roofline_and_arithmetic_intensity.md`](cross_cutting/roofline_and_arithmetic_intensity.md).

### Shared memory for the IVF-PQ lookup table

```
  lut_size = pq_dim x 2^pq_bits x sizeof(lut_dtype)

  pq_dim 96,  FP32:   96 x 256 x 4 B  =  96 KB   ->  2 blocks per SM (228 KB)
  pq_dim 96,  FP16:   96 x 256 x 2 B  =  48 KB   ->  4 blocks per SM
  pq_dim 96,  uint8:  96 x 256 x 1 B  =  24 KB   ->  8 blocks per SM
  pq_dim 192, FP32:  192 x 256 x 4 B  = 192 KB   ->  1 block per SM
  pq_dim 256, FP32:  256 x 256 x 4 B  = 256 KB   ->  does not fit: global-memory kernel
```

The last row is the cliff. A team that raises `pq_dim` from 192 to 256 for recall can lose 2 to
5x in QPS, and the cause is shared memory, not arithmetic.

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    Q(["Query embedding<br/>768 x FP16"]) --> ROUTE{"Batch size<br/>and index"}
    ROUTE -->|"graph, 4 shards"| G(["CAGRA search<br/>per shard"])
    ROUTE -->|"compressed"| C(["Coarse GEMM<br/>pick n_probes lists"])
    C --> S(["PQ scan<br/>LUT in shared mem"])
    S --> SEL(["Top-k0 select<br/>per query"])
    SEL --> REF(["Refine<br/>exact FP16 distance"])
    G --> MRG(["Merge shard<br/>top-k lists"])
    REF --> OUT(["Top-10 ids<br/>to the LLM prompt"])
    MRG --> OUT

    classDef io fill:#61afef,stroke:#528bff,color:#282c34
    classDef proc fill:#98c379,stroke:#7a9f5f,color:#282c34
    classDef warn fill:#e5c07b,stroke:#d19a66,color:#282c34
    classDef mem fill:#c678dd,stroke:#a758c0,color:#282c34
    class Q,OUT io
    class C,SEL,REF,MRG proc
    class G,S warn
    class ROUTE mem
```

The two amber boxes are the kernels this file writes. Everything green is a library call: a
cuBLAS GEMM for the coarse step, a top-k select for both merges (built in
[Implement GPU Radix Sort and Top-K](implement_gpu_radix_sort_and_top_k.md)), and a refine step
that re-scores a short candidate list with exact distances.

### One iteration of the graph search

```mermaid
flowchart LR
    PICK(["Pick best<br/>unexpanded node"]) --> ROW(["Load its 64<br/>neighbor ids"])
    ROW --> HASH(["Visited hash<br/>drop seen ids"])
    HASH --> DIST(["Team distances<br/>8 lanes each"])
    DIST --> SORT(["Bitonic merge<br/>into itopk list"])
    SORT --> DONE{"All itopk<br/>expanded?"}
    DONE -->|"no"| PICK
    DONE -->|"yes"| RES(["Write top-k"])

    classDef io fill:#61afef,stroke:#528bff,color:#282c34
    classDef proc fill:#98c379,stroke:#7a9f5f,color:#282c34
    classDef warn fill:#e5c07b,stroke:#d19a66,color:#282c34
    classDef mem fill:#c678dd,stroke:#a758c0,color:#282c34
    class PICK,SORT proc
    class ROW,DIST warn
    class HASH,DONE mem
    class RES io
```

`ROW` and `DIST` go to HBM. `PICK`, `HASH` and `SORT` run entirely in shared memory. That split
is the design: the kernel keeps all search state on chip and touches global memory only to read
graph rows and vectors.

<!-- clip walk-the-graph-toward-the-query -->

---

## 4. Component Deep Dives

### 4.1 The distance kernel, and why one thread per candidate is wrong

Every hop computes 64 to 256 distances between the query and 768-dimension FP16 vectors. The
obvious mapping gives each thread one candidate:

```cuda
// BROKEN: one thread per candidate. Each lane walks its own 1,536-byte row.
__device__ float neg_dot_one_thread(const __half* __restrict__ vec, const __half* q) {
    float acc = 0.f;
    for (int i = 0; i < 768; ++i) acc += __half2float(vec[i]) * __half2float(q[i]);
    return -acc;
}
// Lane L of the warp computes candidate ids[L]: 32 lanes read 32 different rows.
```

On each loop step the 32 lanes of a warp read 2 bytes each from 32 rows that are 1,536 bytes or
more apart:

```
  BROKEN: one warp-wide load, i = 0

  lane:      0        1        2      ...     31
  address:   row[a]   row[b]   row[c]  ...    row[z]      (32 unrelated rows)
  sectors:   32 x 32-byte sectors fetched, 32 x 2 bytes used   ->  6.25% useful

  FIX: team of 8 lanes per candidate, 16 bytes per lane per step

  lane:      0..7          8..15         16..23        24..31
  row:       cand 0        cand 1        cand 2        cand 3
  bytes:     128 contig.   128 contig.   128 contig.   128 contig.  ->  4 full lines, 100%
```

L1 caching recovers part of the broken version's waste on later steps, because the 32-byte
sectors hold the next 15 elements of each row. The cost is still 32 sector fetches per load
instruction against 4 full lines, and 32 rows of L1 lines live at once per warp. The coalescing
rules are in
[`memory_coalescing_and_access_patterns`](../memory_coalescing_and_access_patterns/memory_coalescing_and_access_patterns.md),
and sector and line sizes are in
[`cross_cutting/cuda_memory_hierarchy_reference.md`](cross_cutting/cuda_memory_hierarchy_reference.md).

The fix assigns a team of lanes to each candidate. Lane `j` of the team reads 16-byte chunks
`j, j+8, j+16, ...`, and the team sums its partial dot products with shuffles:

```cuda
#include <cuda_fp16.h>
#include <cstdint>
#include <cmath>

constexpr int DIM       = 768;               // FP16 elements per vector
constexpr int DEGREE    = 64;                // graph_degree
constexpr int ITOPK     = 64;                // itopk_size, a power of two for the bitonic sort
constexpr int TEAM      = 8;                 // lanes per distance (cuVS team_size: 4, 8, 16, 32)
constexpr int BLOCK     = 256;
constexpr int TEAMS     = BLOCK / TEAM;      // 32 distances in flight per block
constexpr int HASH_BITS = 13;                // 8,192 slots, 32 KB of shared memory
constexpr int HASH_SIZE = 1 << HASH_BITS;
constexpr uint32_t EMPTY  = 0xFFFFFFFFu;
constexpr uint32_t PARENT = 0x80000000u;     // marks kept entries that were already expanded

struct Cand { float d; uint32_t id; };

// FIX: one team of TEAM lanes per candidate. Vectors must be 16-byte aligned.
__device__ float team_neg_dot(const __half* __restrict__ vec, const __half* q,
                              int lane_in_team, uint32_t team_mask) {
    const uint4* v4 = reinterpret_cast<const uint4*>(vec);
    const uint4* q4 = reinterpret_cast<const uint4*>(q);
    float acc = 0.f;
    for (int c = lane_in_team; c < DIM / 8; c += TEAM) {      // 96 chunks of 8 halves
        uint4 a = __ldg(v4 + c);
        uint4 b = q4[c];
        const __half2* ha = reinterpret_cast<const __half2*>(&a);
        const __half2* hb = reinterpret_cast<const __half2*>(&b);
        #pragma unroll
        for (int j = 0; j < 4; ++j) {
            float2 fa = __half22float2(ha[j]);
            float2 fb = __half22float2(hb[j]);
            acc += fa.x * fb.x + fa.y * fb.y;
        }
    }
    for (int off = TEAM / 2; off > 0; off >>= 1)
        acc += __shfl_xor_sync(team_mask, acc, off);
    return -acc;                                               // smaller is closer
}
```

The shuffle uses a mask of only the team's 8 lanes, so different teams in one warp may skip a
candidate independently, and each team still reduces correctly. Accumulating in FP32 matters:
an FP16 accumulator over 768 products loses enough bits to reorder near-tied neighbors, which
shows up as lower recall, not as an error. See
[`cross_cutting/numerical_precision_and_determinism.md`](cross_cutting/numerical_precision_and_determinism.md).

Team size is a real tuning knob. With `d = 768` a team of 8 does 12 chunk loads per lane. With
`d = 96` (the Deep-1B shape) a team of 8 has 1.5 chunks per lane, so a team of 4 or even 2 keeps
lanes busy. cuVS exposes this as `team_size` with valid values 4, 8, 16 and 32, and chooses it
automatically when it is 0.

### 4.2 The visited set, and a race that puts duplicates in the results

A graph walk reaches the same node from many parents. Without a visited set the kernel recomputes
distances it already has, and the same id can enter the kept list twice. The set lives in shared
memory as an open-addressing hash table. The first version usually looks like this:

```cuda
// BROKEN: check-then-set. Two lanes inserting the same id can both see EMPTY.
__device__ bool hash_insert_broken(uint32_t* table, uint32_t id) {
    uint32_t h = (id * 2654435761u) >> (32 - HASH_BITS);
    while (true) {
        if (table[h] == EMPTY) { table[h] = id; return true; }   // race window
        if (table[h] == id) return false;
        h = (h + 1) & (HASH_SIZE - 1);
    }
}
```

With `search_width = 4`, four parents expand in the same iteration and their neighbor lists
overlap: a node near the query is a neighbor of most nodes near the query. Two teams take the same
id at the same time, both read `EMPTY`, both return "new", both compute the distance, and both
copies enter the kept list. The final top-10 then holds the same passage twice. The prompt gets 9
distinct passages, recall@10 drops, and nothing reports an error.

<!-- clip two-teams-claim-the-same-id -->

The fix makes the claim atomic. `atomicCAS` either installs the id or returns what is already
there, so exactly one caller sees "new":

```cuda
// FIX: atomic claim. Returns true only for the one caller that installed the id.
__device__ bool hash_insert(uint32_t* table, uint32_t id) {
    uint32_t h = (id * 2654435761u) >> (32 - HASH_BITS);
    for (int probe = 0; probe < HASH_SIZE; ++probe) {
        uint32_t prev = atomicCAS(&table[h], EMPTY, id);
        if (prev == EMPTY) return true;
        if (prev == id)    return false;
        h = (h + 1) & (HASH_SIZE - 1);
    }
    return false;            // table full: treat as visited, which costs recall, not correctness
}
```

The table needs room. Each iteration inserts up to 64 ids. At a fill rate of 0.5 (the cuVS default
for `hashmap_max_fill_rate`), 8,192 slots hold about 4,096 ids, which is the 64 seeds plus 63
iterations. cuVS's `hashmap_mode = "small"` uses a small shared-memory table "with resetting", so
the table stays small for long searches. Its `"hash"` mode uses a single hash table in global
memory. Atomic order and visibility rules are in
[`synchronization_and_atomics`](../synchronization_and_atomics/synchronization_and_atomics.md).

### 4.3 The search kernel

One thread block searches one query. All state is in shared memory: the query (1.5 KB), the kept
list and the new-candidate buffer (1 KB), the visited table (32 KB) and one neighbor row (256 B),
about 35 KB per block, so 6 blocks of 256 threads fit on an SM.

```cuda
// Each team takes one candidate id, filters it through the visited set, and scores it.
__device__ void score_candidates(const uint32_t* ids, int count, const __half* data,
                                 const __half* q, uint32_t* table, Cand* out) {
    const int team = threadIdx.x / TEAM;
    const int lane_in_team = threadIdx.x % TEAM;
    const int leader = (threadIdx.x & 31) & ~(TEAM - 1);
    const uint32_t team_mask = ((1u << TEAM) - 1) << leader;

    for (int c0 = 0; c0 < count; c0 += TEAMS) {
        const int c = c0 + team;
        const uint32_t id = (c < count) ? ids[c] : EMPTY;
        bool fresh = false;
        if (lane_in_team == 0 && id != EMPTY) fresh = hash_insert(table, id);
        fresh = __shfl_sync(team_mask, fresh, leader);          // whole team agrees
        if (fresh) {
            float d = team_neg_dot(data + (size_t)id * DIM, q, lane_in_team, team_mask);
            if (lane_in_team == 0) out[c] = {d, id};
        } else if (lane_in_team == 0 && c < count) {
            out[c] = {INFINITY, EMPTY};
        }
    }
}

// Sorts 2 * ITOPK candidates ascending by distance. Uses the first ITOPK threads.
__device__ void bitonic_sort(Cand* a) {
    constexpr int N = 2 * ITOPK;
    for (int size = 2; size <= N; size <<= 1) {
        for (int stride = size >> 1; stride > 0; stride >>= 1) {
            __syncthreads();
            const int t = threadIdx.x;
            if (t < N / 2) {
                const int i = 2 * t - (t & (stride - 1));       // lower index of the pair
                const int j = i + stride;
                const bool up = (i & size) == 0;
                if ((a[i].d > a[j].d) == up) { Cand tmp = a[i]; a[i] = a[j]; a[j] = tmp; }
            }
        }
    }
    __syncthreads();
}

// One block per query. data: N x DIM FP16, graph: N x DEGREE uint32, seeds: ITOPK random ids.
__global__ void __launch_bounds__(BLOCK)
graph_search(const __half* __restrict__ data, const uint32_t* __restrict__ graph,
             const __half* __restrict__ queries, const uint32_t* __restrict__ seeds,
             int max_iters, int k,
             uint32_t* __restrict__ out_ids, float* __restrict__ out_d) {
    __shared__ __align__(16) __half q[DIM];
    __shared__ Cand buf[2 * ITOPK];          // [0, ITOPK) kept list, [ITOPK, 2*ITOPK) new
    __shared__ uint32_t table[HASH_SIZE];
    __shared__ uint32_t nbr[DEGREE];
    __shared__ uint32_t parent;

    const __half* qg = queries + (size_t)blockIdx.x * DIM;
    for (int i = threadIdx.x; i < DIM; i += BLOCK) q[i] = qg[i];
    for (int i = threadIdx.x; i < HASH_SIZE; i += BLOCK) table[i] = EMPTY;
    for (int i = threadIdx.x; i < 2 * ITOPK; i += BLOCK) buf[i] = {INFINITY, EMPTY};
    __syncthreads();

    score_candidates(seeds, ITOPK, data, q, table, buf + ITOPK);
    bitonic_sort(buf);

    for (int it = 0; it < max_iters; ++it) {
        if (threadIdx.x == 0) {               // best kept node not yet expanded
            parent = EMPTY;
            for (int i = 0; i < ITOPK; ++i) {
                if (buf[i].id != EMPTY && !(buf[i].id & PARENT)) {
                    parent = buf[i].id;
                    buf[i].id |= PARENT;
                    break;
                }
            }
        }
        __syncthreads();
        if (parent == EMPTY) break;           // every kept node expanded: converged
        for (int i = threadIdx.x; i < DEGREE; i += BLOCK)
            nbr[i] = graph[(size_t)parent * DEGREE + i];
        __syncthreads();
        score_candidates(nbr, DEGREE, data, q, table, buf + ITOPK);
        bitonic_sort(buf);
    }

    for (int i = threadIdx.x; i < k; i += BLOCK) {         // requires k <= ITOPK
        out_ids[(size_t)blockIdx.x * k + i] = buf[i].id & ~PARENT;
        out_d[(size_t)blockIdx.x * k + i]   = buf[i].d;
    }
}
// Launch: graph_search<<<num_queries, BLOCK, 0, stream>>>(d_data, d_graph, d_q, d_seeds,
//                                                         64, 10, d_ids, d_dist);
```

What this sketch simplifies, and what production kernels do instead:

| This kernel | cuVS CAGRA |
|---|---|
| `search_width = 1`: one parent per iteration | `search_width` parents per iteration, so `search_width x graph_degree` candidates per hop |
| Full bitonic sort of 128 entries every hop | Merges the new candidates into an already sorted list, which is cheaper |
| Thread 0 scans for the next parent | Parallel selection of the next parents |
| Fixed `max_iters` | `max_iterations` and `min_iterations`, chosen automatically when 0 |
| Global random seeds | `num_random_samplings` rounds of seed selection with `rand_xor_mask` |
| Top bit of the id marks "expanded", so `N < 2^31` | Its own encoding. The limit matters for a 2-billion-vector index |

The structure is the same: a short serial loop whose body is wide. The serial part (pick parent,
merge) runs on chip in a few microseconds per hop. The wide part (64 distances by 32 teams) is
where the bytes are.

### 4.4 Single-CTA, multi-CTA, and the batch size

The kernel above gives one query one block. That is right for the bulk operating point: 10,000
queries fill 132 SMs many times over, and each SM runs 6 independent searches.

At batch 1 it is wrong. One block runs on one SM, and 131 SMs stay idle while that block walks
40 hops. cuVS offers three search algorithms and documents when each fits:

| `algo` | Work per query | Best for |
|---|---|---|
| `single_cta` | One thread block | Many queries ("better when query contains larger number of vectors (e.g. >10)") |
| `multi_cta` | Several blocks per query | Few queries ("better when query contains only a few vectors") |
| `multi_kernel` | Each search step is a separate kernel launch | Listed as an option. Let `auto` decide |
| `auto` | cuVS chooses by query count | Default |

Multi-CTA does not shorten the chain of hops either. It spreads one query's search over more SMs,
so the GPU is not idle while a single walk runs. For the online RAG path at batch 1 to 16, `multi_cta` or `auto` is the setting. For
the bulk path, `single_cta`. A service that hard-codes one of them for both paths leaves either
latency or throughput on the table.

cuVS also offers a persistent single-CTA kernel (`persistent = True`): the kernel stays resident
and takes queries as they arrive, which removes the launch overhead per small batch. Its
`persistent_device_usage` parameter limits it to a fraction of the GPU so other work can share the
device. Launch overhead and how CUDA Graphs remove it are in
[`cuda_graphs`](../cuda_graphs/cuda_graphs.md).

### 4.5 The IVF-PQ scan kernel

IVF-PQ stores each vector as the id of its nearest coarse center (one of 65,536 lists) plus a PQ
code: the residual (vector minus center) is split into 96 sub-vectors of 8 dimensions, and each
sub-vector is replaced by the index of its nearest entry in a 256-entry codebook. 96 bytes replace
1,536.

At query time the distance to a coded vector is a sum of 96 table lookups:

```
  for list L, query q:   r = q - center[L]                        (768 floats)
  lut[m][c] = || r[8m : 8m+8] - codebook[m][c] ||^2               (96 x 256 entries)
  dist(q, x) ~= sum over m of lut[m][ code_x[m] ]                 (96 lookups per vector)
```

The table depends on the list's center, so it is rebuilt for every (query, probe) pair. That is
why one block per (query, probe) is the natural decomposition: build the table into shared memory
once, then scan the whole list against it.

<!-- clip code-becomes-a-distance-by-lookup -->

```cuda
constexpr int PQ_DIM  = 96;
constexpr int PQ_BOOK = 256;                 // pq_bits = 8
constexpr int SUB     = DIM / PQ_DIM;        // 8 dimensions per sub-vector
constexpr int CHUNKS  = PQ_DIM / 16;         // a code is 6 chunks of 16 bytes
// Code layout: groups of 32 rows. Inside a group, chunk c of all 32 rows is 32 x 16 = 512
// contiguous bytes. Lists are padded to a multiple of 32 rows and start 16-byte aligned.

__global__ void __launch_bounds__(256)
ivfpq_scan(const float* __restrict__ queries,       // [Q][DIM]
           const float* __restrict__ centers,       // [n_lists][DIM]
           const float* __restrict__ codebook,      // [PQ_DIM][PQ_BOOK][SUB]
           const uint32_t* __restrict__ probes,     // [Q][P] list ids from the coarse step
           const uint32_t* __restrict__ out_base,   // [Q][P] offset of this probe's results
           int P,
           const uint64_t* __restrict__ list_start, // byte offset of each list's codes
           const uint32_t* __restrict__ list_size,  // rows per list
           const uint8_t*  __restrict__ codes,
           float* __restrict__ dist_out) {
    extern __shared__ float lut[];                   // PQ_DIM * PQ_BOOK floats = 96 KB
    __shared__ float resid[DIM];
    const int qi = blockIdx.x / P, pi = blockIdx.x % P;
    const uint32_t list = probes[qi * P + pi];

    for (int i = threadIdx.x; i < DIM; i += blockDim.x)
        resid[i] = queries[(size_t)qi * DIM + i] - centers[(size_t)list * DIM + i];
    __syncthreads();

    for (int e = threadIdx.x; e < PQ_DIM * PQ_BOOK; e += blockDim.x) {
        const int m = e / PQ_BOOK;
        const float* cb = codebook + (size_t)e * SUB;
        float s = 0.f;
        #pragma unroll
        for (int j = 0; j < SUB; ++j) { float t = resid[m * SUB + j] - cb[j]; s += t * t; }
        lut[e] = s;
    }
    __syncthreads();

    const uint8_t* base = codes + list_start[list];
    const uint32_t rows = list_size[list];
    float* out = dist_out + out_base[qi * P + pi];
    for (uint32_t r = threadIdx.x; r < rows; r += blockDim.x) {
        const uint8_t* group = base + (size_t)(r / 32) * 32 * PQ_DIM;
        float d = 0.f;
        #pragma unroll
        for (int c = 0; c < CHUNKS; ++c) {
            uint4 v = *reinterpret_cast<const uint4*>(group + c * 512 + (r % 32) * 16);
            const uint8_t* b = reinterpret_cast<const uint8_t*>(&v);
            #pragma unroll
            for (int j = 0; j < 16; ++j) d += lut[(c * 16 + j) * PQ_BOOK + b[j]];
        }
        out[r] = d;
    }
}
// 96 KB of dynamic shared memory is above the 48 KB default. Opt in once:
//   cudaFuncSetAttribute(ivfpq_scan, cudaFuncAttributeMaxDynamicSharedMemorySize, 98304);
//   ivfpq_scan<<<Q * P, 256, 98304, stream>>>(...);
```

Three memory decisions sit in this kernel.

1. **The interleaved code layout.** If codes were stored row-major (96 consecutive bytes per row),
   lanes of a warp would read 16-byte pieces 96 bytes apart. With 32-row groups, the 32 lanes of a
   warp read one 512-byte run per chunk, which is 4 full 128-byte lines. cuVS exposes the list
   layout as the `codes_layout` build parameter, with `interleaved` as the default and `flat` as
   the alternative.
2. **The LUT in shared memory.** Each vector does 96 lookups at random columns. From shared
   memory a lookup costs a few cycles. Lanes that hit the same bank serialize, and with 256
   random columns per row some conflicts are certain (bank rules are in
   [`shared_memory_and_bank_conflicts`](../shared_memory_and_bank_conflicts/shared_memory_and_bank_conflicts.md)).
   From global memory each lookup is an L1 or L2 access. That gap is the documented 2 to 5x.
3. **`lut_dtype`.** An FP16 table halves shared memory and doubles the blocks per SM. An 8-bit table
   quarters it. cuVS documents that recall is "slightly degraded" with the low-precision types,
   which is a recall-for-occupancy trade you measure, not assume.

This kernel writes one distance per scanned vector to `dist_out`: 305,200 floats, 1.2 MB per query
against 29.3 MB of codes read, 4% extra traffic. A top-k0 select over each query's row (section
4.6) then picks the candidates. Fusing a warp-level select into the scan removes that write.

### 4.6 Merge, refine, and why k0 is larger than k

PQ distances are approximate. Two vectors that are 0.001 apart in true distance can swap places
after quantization, so the PQ top-10 is not the true top-10. The standard fix is to ask the PQ
index for more candidates and re-score them with the original vectors:

```
  PQ search      -> k0 = 4 x k = 40 candidates per query    (approximate distances)
  refine         -> read 40 FP16 originals (61 KB), exact inner product
  final select   -> top 10
```

cuVS documents this workflow with `k0 = 4 * k`. The refine cost is small per query but it reads
the originals, which do not live on the GPU in the 1-GPU design (153.6 GB). They stay in host
memory and the 61 KB per query crosses PCIe. At batch 10,000 that is 614 MB per batch, about 10 ms
at the roughly 64 GB/s per direction of a PCIe Gen5 x16 link. That transfer, not the kernel, can
cap the bulk path. Pinned memory and copy-compute overlap are in
[`memory_management_and_data_transfer`](../memory_management_and_data_transfer/memory_management_and_data_transfer.md).

For the sharded graph design, each GPU returns its own top-10 with exact distances (CAGRA reads
the FP16 originals during the walk), and a merge selects 10 of 40. No refine is needed, which is
the graph design's main latency advantage.

### 4.7 The library version in Python

The kernels above teach the mechanics. In production the cuVS implementations are the baseline
to beat:

```python
import cupy as cp
import numpy as np
from cuvs.neighbors import cagra, ivf_pq, refine

queries = cp.asarray(np.load("queries_fp16.npy"))           # (B, 768) float16, unit-norm

# Graph index on one 25M-vector shard. One index per GPU.
shard = cp.asarray(np.load("shard0_fp16.npy"))              # (25_000_000, 768) float16
cagra_index = cagra.build(
    cagra.IndexParams(metric="inner_product", graph_degree=64,
                      intermediate_graph_degree=128, build_algo="nn_descent"),
    shard)

online  = cagra.SearchParams(itopk_size=64,  algo="multi_cta")                  # batch 1-16
offline = cagra.SearchParams(itopk_size=128, search_width=4, algo="single_cta") # batch 10K
distances, neighbors = cagra.search(online, cagra_index, queries, 10)

# Compressed index over the full corpus: train on a sample, then add in batches.
sample = cp.asarray(np.load("train_sample_fp16.npy"))       # (5_000_000, 768)
pq_index = ivf_pq.build(
    ivf_pq.IndexParams(n_lists=65_536, metric="sqeuclidean", pq_dim=96, pq_bits=8,
                       add_data_on_build=False),
    sample)
for start, block in load_corpus_blocks():                   # host batches of 1M vectors
    ids = cp.arange(start, start + len(block), dtype=cp.int64)
    pq_index = ivf_pq.extend(pq_index, cp.asarray(block, dtype=cp.float32), ids)

search = ivf_pq.SearchParams(n_probes=200, lut_dtype=np.float16)
_, candidates = ivf_pq.search(search, pq_index, queries, 40)                    # k0 = 4k
distances, neighbors = refine(corpus_fp16_host, queries, candidates, 10,
                              metric="sqeuclidean")
```

Three points that the API does not make obvious:

- `metric="sqeuclidean"` for IVF-PQ on unit vectors gives the same ranking as inner product, and
  the residual-based LUT in section 4.5 is defined for L2.
- `ivf_pq.extend` documents float, int8 and uint8 inputs, so the FP16 blocks are cast to FP32 on the
  way in. `ivf_pq.build` accepts FP16 directly.
- In FAISS, installing `faiss-gpu-cuvs` does not route the classic GPU indexes through cuVS. Since
  FAISS 1.15.1 `use_cuvs` defaults to `False`, so set it explicitly. `GpuIndexCagra` is always
  cuVS-backed. Details are in [`llm/faiss_deep_dive`](../../llm/faiss_deep_dive/faiss_deep_dive.md).

### 4.8 Recall harness

Recall is the correctness gate. Ground truth comes from exact search, computed once and stored:

```python
import torch

def ground_truth(corpus_fp16: torch.Tensor, queries: torch.Tensor, k: int = 10,
                 chunk: int = 4_000_000) -> torch.Tensor:
    """Exact top-k by inner product, chunked so 100M x 768 never sits in one matmul."""
    best_s = torch.full((queries.shape[0], k), -float("inf"), device="cuda")
    best_i = torch.zeros((queries.shape[0], k), dtype=torch.int64, device="cuda")
    for start in range(0, corpus_fp16.shape[0], chunk):
        block = corpus_fp16[start:start + chunk].cuda(non_blocking=True)
        s = queries.float() @ block.float().T                # cast first: an FP16 product rounds the scores
        s_top, i_top = torch.topk(s, k, dim=1)
        all_s = torch.cat([best_s, s_top], dim=1)
        all_i = torch.cat([best_i, i_top + start], dim=1)
        best_s, pos = torch.topk(all_s, k, dim=1)
        best_i = torch.gather(all_i, 1, pos)
    return best_i

def recall_at_k(found: torch.Tensor, truth: torch.Tensor) -> float:
    hits = (found.unsqueeze(2) == truth.unsqueeze(1)).any(dim=2).sum().item()
    return hits / truth.numel()
```

Two checks go next to recall in CI. First, no row of `found` may contain a repeated id (the
section 4.2 race shows up here first). Second, run the same query set twice and compare: graph
search with random seeds can return different near-tied neighbors between runs, and the team must
decide whether that is acceptable before a customer reports it.

---

## 5. Design Decisions & Tradeoffs

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Online index | CAGRA, 4 FP16 shards | IVF-PQ + refine | No refine step and no PCIe hop on the latency path. Needs 4 GPUs for memory |
| Bulk index | IVF-PQ, replicated | CAGRA shards | 10.6 GB per replica, one GPU per replica, similar QPS ceiling (section 2) |
| Graph degree | 64 | 32 or 128 | Degree sets the distances per hop and the graph size (25.6 GB at 64). Milvus and cuVS both default to 64 with an intermediate degree of 128 |
| Distance mapping | Team of 8 lanes | One thread per candidate | Coalesced 128-byte rows (section 4.1) |
| Visited set | Shared-memory hash with `atomicCAS` | Global table, or none | On-chip and race-free. Without it, duplicates and wasted distances |
| Search algorithm | `multi_cta` online, `single_cta` bulk | One setting for both | Single-CTA uses one SM per query, which idles the GPU at batch 1 |
| PQ code size | `pq_dim = 96`, 8 bits | `pq_dim = 192` | LUT fits shared memory with 2 to 4 blocks per SM. Recall is recovered by refine, not by a larger LUT |
| LUT precision | FP16 | FP32 | Halves shared memory, documented small recall loss |
| Candidates for refine | `k0 = 40` | `k0 = 10` | PQ order is approximate. 4x is the documented starting point |
| Accumulator | FP32 | FP16 | Near-tied neighbors reorder in FP16 |

The row that generalizes is the PQ code size. Recall can be bought in two places: more bits per
vector inside the index, or a refine pass on a short list. The first grows the LUT past shared
memory and slows every vector scanned. The second costs 61 KB per query. Buy recall with refine
first.

---

## 6. Real-World Implementations

- **CAGRA paper (NVIDIA, ICDE 2024).** Ootomo, Naruse, Nolet, Wang, Feher and Wang. The paper
  reports graph construction 2.2 to 27x faster than HNSW, large-batch query throughput 33 to 77x
  higher than HNSW and 3.8 to 8.8x higher than the previous GPU state of the art at 90 to 95%
  recall, and single-query search 3.4 to 53x faster than HNSW at 95% recall.
- **Meta FAISS with NVIDIA cuVS.** FAISS 1.10.0 added the cuVS algorithms. Meta's engineering
  post (May 2025) reports IVF build times up to 4.7x faster and search latency up to 8.1x lower
  than the classic FAISS GPU indexes, and CAGRA builds up to 12.3x faster than CPU HNSW on a 5M x
  1,536 embedding dataset (6.4x on a 100M x 96 dataset). CAGRA graphs can be converted to HNSW
  format and searched on CPU.
- **Milvus `GPU_CAGRA`.** Defaults to `intermediate_graph_degree = 128` and `graph_degree = 64`.
  Its `adapt_for_cpu` option builds the index on GPU and searches it on CPU, and from Milvus 2.6.4
  this can be turned on at load time, converting the index to an HNSW-like CPU format.
- **OpenSearch and Amazon OpenSearch Service.** OpenSearch 3.0 introduced GPU-accelerated vector
  index builds as a preview using cuVS: a separate GPU fleet builds a CAGRA graph through FAISS and
  converts it to HNSW for CPU search. Amazon OpenSearch Service offers GPU acceleration on version
  3.1 and later. The pattern is the same as Milvus `adapt_for_cpu`: GPU for the build, CPU for
  serving.
- **FAISS GPU, 2017.** Johnson, Douze and Jegou's "Billion-scale similarity search with GPUs"
  brought IVF-PQ to the GPU with a k-selection running at up to 55% of theoretical peak, 8.5x
  faster than the prior GPU state of the art. It built a k-NN graph over 1 billion vectors in under
  12 hours on 4 Maxwell Titan X GPUs.

The industry pattern in this list: GPUs are used first for index **builds**, where the batch is
large and the win is 5 to 12x, and second for **serving** at high QPS. Batch-1 serving on GPU is
the hardest case and the one this file's multi-CTA discussion is about.

---

## 7. Technologies & Tools

| Tool | Role here |
|---|---|
| cuVS 26.10 (`cagra`, `ivf_pq`, `refine`, `hnsw.from_cagra`) | Production index build and search, and the baseline for hand-written kernels |
| FAISS 1.16 (`faiss-gpu-cuvs`, `GpuIndexCagra`) | The same kernels through the FAISS API. `use_cuvs` must be set explicitly |
| Milvus `GPU_CAGRA`, `GPU_IVF_PQ` | Vector database with GPU index types |
| cuBLAS GEMM | The IVF coarse step at large batch |
| RAFT / cuVS `select_k` | Top-k0 selection and shard merges |
| PyTorch (`torch.topk`, matmul) | Ground-truth generator and recall harness |
| Nsight Compute (`ncu`) | Shared-memory use, occupancy and bank conflicts in the scan kernel |
| Nsight Systems (`nsys`) | Coarse GEMM, scan, select and PCIe refine copies on one timeline |
| `compute-sanitizer --tool racecheck` | Shared-memory races in the visited set and the sort |

---

## 8. Operational Playbook

The loop is the one in
[`cross_cutting/nsight_profiling_workflow.md`](cross_cutting/nsight_profiling_workflow.md), with
one change: every performance number is recorded together with the recall it was measured at. A
QPS figure without a recall figure means nothing, because every ANN index can trade one for the
other with a single parameter.

### The measure-first loop

```bash
# 1. Recall-QPS curve: sweep the main knob, record both numbers per point.
python bench_ann.py --index cagra --sweep itopk_size=32,64,128,256 --batch 1,16,10000
python bench_ann.py --index ivf_pq --sweep n_probes=50,100,200,400 --k0 40

# 2. Is the scan kernel on the shared-memory path? Check shared memory per block and occupancy.
ncu --section LaunchStats --section Occupancy --kernel-name regex:".*ivf_pq.*" \
    python bench_ann.py --index ivf_pq --batch 10000 --steps 1

# 3. Where does batch-1 time go? Coarse step, scan, select, refine copy.
nsys profile -t cuda,nvtx -o rag_query python bench_ann.py --index ivf_pq --batch 1 --steps 200

# 4. Races in the visited set.
compute-sanitizer --tool racecheck python bench_ann.py --index custom_graph --batch 64 --steps 1
```

### Reading the result

| Symptom | Likely cause | Where to look |
|---|---|---|
| IVF-PQ QPS drops 2 to 5x after a rebuild | `pq_dim` raised, LUT left shared memory | Shared memory per block in `ncu` LaunchStats |
| Recall below target only for some queries | Few seeds land near the query region | `num_random_samplings`, `itopk_size` |
| Duplicate ids in results | Non-atomic visited set (section 4.2) | The duplicate check in the harness |
| Batch-1 latency high, GPU mostly idle | `single_cta` at batch 1 | `algo` setting per path |
| Bulk QPS far below the section 2 ceiling | PCIe refine copy on the critical path | `nsys` timeline: gaps during host-to-device copies |
| Recall drops when a tenant filter is on | Filtered-out nodes still on the walk path | Filtered search settings, or brute force on small tenants |

### Rollout checklist

1. Build the ground-truth file once per corpus version. Recall is meaningless against a stale one.
2. Record the recall-QPS curve for both operating points. Pick the knob setting from the curve,
   not from a default.
3. Check that no result row repeats an id.
4. Verify the IVF-PQ scan runs the shared-memory path at the chosen `pq_dim` and `lut_dtype`.
5. After each daily `extend`, re-measure recall on the held-out set. Clusters trained on old data
   drift as new data arrives, and the weekly rebuild exists for that reason.

---

## 9. Common Pitfalls & War Stories

- **One thread per candidate (section 4.1).** The kernel is correct and slow: each warp load
  touches 32 sectors to use 64 bytes. The other 15 elements of each sector serve later loop steps
  only while the sector stays in L1. So the kernel needs 8x as many load instructions as a team of
  8 lanes (2 bytes per lane against 16), and it reads each evicted sector from HBM again, on top of
  the 7.9 MB per query of section 2. A team reads full 128-byte lines and needs each of them once.

- **Duplicate passages in the prompt (section 4.2).** A check-then-set visited table lets two teams
  insert the same id. The LLM receives the same passage twice and one of 10 slots is gone. With
  `search_width = 4` the race is common, because neighbor lists of nearby parents overlap. It never
  raises an error. The harness duplicate check is the only thing that finds it.

- **The LUT cliff.** A team raises `pq_dim` from 192 to 256 to recover recall. The FP32 table grows
  from 192 KB to 256 KB, no longer fits the 227 KB per-block limit, and the scan falls back to the
  global-memory kernel, which cuVS documents as 2 to 5x slower. Switching `lut_dtype` to FP16
  (128 KB) restores the shared-memory path at the cost of a small recall loss. A refine pass
  recovers recall without touching the LUT at all.

- **Batch-1 coarse step.** A team profiles the IVF-PQ scan at batch 10,000, then serves batch 1
  and finds latency several times worse than expected. The coarse step reads all 65,536 FP16
  centers, 100 MB, about 30 us, for every single query, before the 9 us scan starts. Batching
  even 16 queries reads the centers once for all 16 and cuts that step's cost per query 16x.

- **PCIe-bound refine.** The 1-GPU IVF-PQ design keeps the 153.6 GB of originals in host memory.
  At batch 10,000 the 614 MB of refine reads take about 10 ms over PCIe Gen5, longer than the scan
  of the same batch. The kernel looks idle in `nsys` while the copy engine runs. Pinned memory,
  overlap with the next batch's scan, or an FP16 copy of only the hot shard on the GPU fixes it.

- **Single-CTA everywhere.** One `SearchParams` object is shared by the online and bulk code
  paths. Online queries at batch 1 run on one SM out of 132, about 0.8% of the GPU. The fix is two
  parameter sets, as in section 4.7, or `algo="auto"`.

- **Tenant filters on a graph index.** A tenant owns 0.1% of passages. A filtered graph walk skips
  filtered nodes as results but must still traverse them, so most hops find nothing useful, and
  recall drops while latency rises. For small tenants, brute force over the tenant's passages is
  both exact and fast: 100,000 vectors x 1,536 B is 154 MB, about 46 us of reads. cuVS search
  parameters include a `filtering_rate` estimate for this case, and the database-level answer is
  in [`database/vector_databases`](../../database/vector_databases/vector_databases.md).

- **FP16 accumulation.** A kernel accumulates the 768-term dot product in `__half2` arithmetic to
  save registers. Near-tied neighbors reorder and recall@10 drops a few points, with no error and
  no visible change in the top-1 result. Accumulate in FP32.

- **The silent backend switch.** A FAISS service upgrades its wheel and its IVF results change
  numerically, because an older FAISS build defaulted `use_cuvs` to `True` when cuVS was present.
  Since 1.15.1 the default is `False` in every build. Pin the flag in code, not in the install.

---

## 10. Capacity Planning

Sizing for the section 1 workload on H100 SXM GPUs, from the section 2 model:

| Quantity | CAGRA, 4 FP16 shards | IVF-PQ, 4 replicas |
|---|---|---|
| Index memory per GPU | 44.8 GB (25M x 1,792 B) | 10.6 GB |
| GPUs for one copy | 4 | 1 |
| Bandwidth ceiling, large batch | ~425K QPS (all 4 GPUs per query) | ~457K QPS (114K per GPU) |
| Batch-1 latency floor | 16 to 32 us of dependent memory trips per shard | ~30 us coarse + ~9 us scan + refine copy |
| Refine | None | 61 KB per query over PCIe |
| Daily adds | Graph insert or rebuild | `extend` into existing lists |

The QPS lines are bandwidth floors under stated assumptions (40 iterations, half the neighbors
new, 200 probes). Real kernels reach a fraction of a floor, so measure the recall-QPS curve before
committing hardware.

Three planning conclusions, in order of value:

1. **Memory decides the shape before speed does.** 153.6 GB of FP16 vectors forces either 4
   shards or compression. Everything after that is tuning inside the chosen shape. A corpus that
   doubles to 200M forces 8 CAGRA shards but still fits a single IVF-PQ replica (21.2 GB).
2. **Batch size decides the kernel.** The same index needs `multi_cta` at batch 1 and
   `single_cta` at batch 10,000, and the IVF coarse step goes from 100 MB per query to a shared
   GEMM. Size the online fleet on latency at batch 1 to 16 and the bulk fleet on QPS at large
   batch, and do not average the two.
3. **Shared memory is the IVF-PQ budget.** The LUT size table in section 2 is the most useful
   single table here. Keep the LUT in shared memory with at least 2 blocks per SM, and buy recall
   with `k0` and refine.

For the RAG system around this kernel, retrieval at tens of microseconds per query is a small
part of a request whose LLM generation takes hundreds of milliseconds. The GPU index pays off
first on bulk work (re-indexing, evaluation, dedupe) and on very high query rates. The serving
platform view is in
[`llm/case_studies/design_gpu_inference_platform.md`](../../llm/case_studies/design_gpu_inference_platform.md).

---

## 11. Interview Discussion Points

**Q: Why does CAGRA use a fixed-degree graph when HNSW uses a variable-degree, layered one?**
**Short:** A fixed degree makes every hop a dense batch of the same number of distance computations, which maps onto a thread block with no load imbalance.

HNSW was designed for a CPU that computes one distance at a time, so a variable number of
neighbors and an upper-layer skip list cost nothing. On a GPU, a hop with 7 neighbors next to a
hop with 90 leaves most lanes idle. CAGRA prunes every node to exactly `graph_degree` neighbors
(64 by default) and starts from random seeds instead of a hierarchy, so each hop is
`search_width x graph_degree` distances that teams of threads compute in parallel. The paper
reports 33 to 77x higher large-batch throughput than HNSW at 90 to 95% recall.

**Q: Why is one thread per distance the wrong mapping for a 768-dimension vector?**
**Short:** Lanes then read 32 different rows at once, so each warp load fetches 32 sectors to use 64 bytes, while a team of lanes per vector reads full 128-byte lines.

Coalescing works when neighboring lanes read neighboring addresses. One thread per candidate puts
each lane on a different 1,536-byte row. A team of 8 lanes per candidate, each lane reading 16
bytes, makes 8 lanes read one contiguous 128-byte segment of the same row, and the team sums its
partials with `__shfl_xor_sync` over a mask of the team's lanes. cuVS exposes the team size as
`team_size` (4, 8, 16 or 32). Smaller vectors want smaller teams.

**Q: How can a GPU graph search return the same passage twice, and how do you prevent it?**
**Short:** A non-atomic visited set lets two teams insert the same id at once, so both score it, while an atomicCAS claim lets exactly one caller win.

With several parents expanded per hop, neighbor lists overlap. A check-then-set hash insert has a
window where two teams both see an empty slot and both treat the id as new. Both copies enter the
kept list and can reach the final top-k. `atomicCAS(&slot, EMPTY, id)` returns `EMPTY` to exactly
one caller. CI should check every result row for repeated ids, because recall alone hides a
single duplicate.

**Q: What is the IVF-PQ lookup table, and why does its size matter so much?**
**Short:** It holds the distance from the query residual to every codebook entry per sub-space, and its size decides whether the scan reads it from shared memory or global memory.

For each probed list, the kernel computes `lut[m][c]`, the squared distance from sub-vector `m`
of the query residual to codebook entry `c`. Scanning a vector is then `pq_dim` lookups and adds.
The table is `pq_dim x 2^pq_bits x sizeof(lut_dtype)`, 96 KB for `pq_dim = 96` in FP32. If it fits
in shared memory, lookups cost a few cycles. If not, cuVS falls back to a global-memory kernel that
it documents as typically 2 to 5x slower. FP16 or 8-bit `lut_dtype` shrinks the table at a small
recall cost.

**Q: Why does IVF-PQ search ask for more candidates than k and then refine?**
**Short:** PQ distances are approximate, so the true top-k may sit just below the PQ top-k, and re-scoring a 4x longer list with exact vectors recovers it cheaply.

Quantization error is a few percent of the distance, enough to swap near neighbors. Asking the
index for `k0 = 4k` candidates and re-scoring them with the original vectors costs 40 vector reads
per query, 61 KB in FP16. Raising `pq_dim` instead improves every distance but grows the LUT and
slows the scan of all 305,000 vectors. cuVS documents the `k0 = 4 * k` workflow with its `refine`
function.

**Q: When should graph search use single-CTA versus multi-CTA?**
**Short:** Single-CTA gives each query one thread block, which is efficient for many queries, while multi-CTA spreads a query over several blocks, which is needed for low latency at small batch.

At batch 10,000 every SM has several independent searches, so one block per query uses the GPU
fully. At batch 1, one block runs on one of 132 SMs. Multi-CTA gives one query several blocks,
so its search work spreads over more SMs. cuVS documents single-CTA as better above
about 10 queries, and `algo="auto"` picks by query count. Use separate settings for online and
bulk paths.

**Q: Why is the IVF coarse step a problem at batch 1 and not at batch 10,000?**
**Short:** At batch 1 it is a GEMV that reads every center for one query, about 100 MB, while at large batch the same read is shared by all queries in one GEMM.

Choosing 200 of 65,536 lists means scoring every center. One query reads all 65,536 x 768
centers, 100 MB in FP16, about 30 us, which is more than the 9 us scan that follows. At batch 10,000 the
centers are read once and the step becomes a 1.0 TFLOP GEMM, about 1 ms total, or 0.1 us per
query. Batching even 16 online queries cuts the per-query cost of this step 16x.

**Q: Your 100M x 768 FP16 corpus does not fit on one GPU. What are the options?**
**Short:** Shard the full-precision vectors and graph over several GPUs and merge results, or compress with IVF-PQ to about 104 bytes per vector and refine from host memory.

The FP16 corpus is 153.6 GB and a degree-64 graph adds 25.6 GB, so CAGRA needs 4 x 80 GB GPUs as
shards, each returning its own top-k for a merge. IVF-PQ at 96-byte codes is 10.6 GB and fits one
GPU, but its distances are approximate, so the refine pass reads originals over PCIe. The graph
design is lower latency, the compressed one uses a quarter of the GPUs per copy. Many systems
build on GPU and serve on CPU after converting CAGRA to HNSW, as Milvus `adapt_for_cpu` and
OpenSearch do.

**Q: How do you make a QPS benchmark for an ANN index honest?**
**Short:** Report QPS together with recall at the same setting, at a stated batch size, against exact ground truth, because any index trades recall for speed through one knob.

Every ANN index has a knob (`itopk_size`, `n_probes`) that moves along a recall-QPS curve. A QPS
number without recall can describe a useless setting. Compute exact ground truth once with
brute force, sweep the knob, and report the curve at batch 1 and at large batch, since the best
kernel differs between them. Check for duplicate ids and for run-to-run differences as well.

**Q: Why accumulate distances in FP32 when the vectors are FP16?**
**Short:** An FP16 sum of 768 products loses enough precision to reorder near-tied neighbors, which lowers recall without any error.

FP16 has 10 mantissa bits. A dot product accumulates 768 terms, and each addition rounds to that
precision, so two candidates whose true scores differ in the third decimal place can swap. The
top-1 usually survives, which makes the bug hard to see, but recall@10 drops. Converting each
`__half2` pair to `float2` and accumulating in FP32 costs a few registers and no bandwidth.

**Q: A tenant filter makes graph search slow and inaccurate. What do you do?**
**Short:** For small tenants, brute-force the tenant's own vectors, which is exact and cheap, and reserve filtered graph search for filters that keep a large fraction of the corpus.

A filtered graph walk still has to traverse nodes that the filter removes, so with a very
selective filter most hops add nothing and the walk can end far from the true neighbors. A tenant
with 100,000 passages is 154 MB of FP16 vectors, about 46 us to read in full, which is exact and
fast. Route by filter selectivity, and give the graph search a `filtering_rate` estimate when it
does handle a filter.
