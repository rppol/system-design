# Vector Databases

> **Version anchor — December 2026.** **pgvector 1.0.0** (8 December 2026) is the current
> release. It turns **iterative index scans** on by default for HNSW
> (`hnsw.iterative_scan = strict_order`), the fix for the overfiltering problem where a
> filtered ANN query returns fewer rows than `LIMIT` asked for, and it sets the default of
> `ivfflat.probes` to `sqrt(lists)`. IVFFlat iterative scans stay off by default. The HNSW
> default can slow a query that filters by distance (`WHERE embedding <-> $1 < 5`): put that
> filter outside a materialized CTE before you upgrade. On the 0.8
> line, run **0.8.7** (1 October 2026):
> 0.8.2 (February 2026) fixed a parallel-HNSW build buffer overflow, CVE-2026-3172; 0.8.3
> (June 2026) fixed possible index corruption during HNSW vacuuming; 0.8.6 and 0.8.7 fixed
> IVFFlat index-build buffer overflows.
> **Redis 8** ships a native HNSW-backed **vector set** type (`VADD`/`VSIM`) with
> attribute filtering applied during the graph walk — see
> [`redis_internals`](../redis_internals/redis_internals.md). **Cassandra 5.0** has a
> `VECTOR` CQL type with an SAI-backed HNSW ANN index — see
> [`wide_column_databases`](../wide_column_databases/wide_column_databases.md).
> **Elasticsearch 9.5** carries `dense_vector` with BBQ quantization — see
> [`elasticsearch_internals`](../elasticsearch_internals/elasticsearch_internals.md).
> Behaviour that depends on a version is tagged inline like `[0.8]`.

## 1. Concept Overview

Vector databases store and query high-dimensional vector embeddings — dense numerical representations of text, images, audio, and other data produced by machine learning models. They enable semantic similarity search: finding items that are conceptually similar even when they share no keywords. This is the core technology behind RAG (Retrieval-Augmented Generation), semantic search, recommendation systems, and image search.

For versioning, rebuilding, and releasing the index that a vector database serves, see [RAG and Vector Index Lifecycle](../../mlops/rag_and_vector_index_lifecycle/rag_and_vector_index_lifecycle.md) in `mlops/`.

---

## 2. Intuition

A text embedding maps meaning to position in high-dimensional space. "King minus Man plus Woman equals Queen" is the classic demonstration: vector arithmetic preserves semantic relationships. Two documents about database indexing will have embeddings close together in this space, even if they use different words.

- **Key insight**: Exact nearest-neighbor search in 1536 dimensions over 100M vectors requires comparing against every vector — O(n) operations. ANN (Approximate Nearest Neighbor) algorithms like HNSW achieve O(log n) time with ~95%+ recall via hierarchical graph structures.

---

## 3. Core Principles

### Vector Embeddings

```
Text → Embedding Model → Dense Vector

"The database uses B+tree indexing"
           ↓ (text-embedding-3-small, OpenAI)
[0.023, -0.145, 0.892, ..., -0.034]  ← 1536-dimensional vector

Dimensions:
  OpenAI text-embedding-3-small:  1536 dimensions (8192 token input limit)
  OpenAI text-embedding-3-large:  3072 dimensions (8192 token input limit)
  Sentence-transformers/all-MiniLM-L6-v2: 384 dimensions
  Google gemini-embedding-2:      128-3072, recommended 768 / 1536 / 3072
  Cohere embed-v4.0:              256 / 512 / 1024 / 1536 (default 1536)

Note the newer models let you CHOOSE the dimension count rather than fixing it.
That makes the memory arithmetic below a design decision, not a constraint.

Memory per vector:
  1536 dimensions × 4 bytes (float32) = 6144 bytes ≈ 6KB per vector
  1M vectors × 6KB = 6GB RAM
  100M vectors × 6KB = 600GB RAM (too large for single node → distributed or quantization)
```

**In plain terms.** "Your RAM bill is decided before the database is even chosen: it is
dimensions times bytes-per-number times vector count, and no index can shrink that floor."

This framing matters because engineers habitually budget vector storage by row count. Row
count is only one of three factors — swapping a 3072-dim model for a 768-dim one cuts memory
4x without deleting a single row.

| Symbol | What it is |
|--------|------------|
| `dimensions` | Numbers in one embedding. Fixed by the model: 384 (MiniLM) to 3072 (text-embedding-3-large) |
| `4 bytes` | Size of one float32 coordinate. float16 halves it; int8 quantization quarters it |
| `N` | How many vectors you store — chunks, not documents. A 50-page PDF is often 200+ vectors |
| `dim x 4 x N` | Total raw payload. Index structures and metadata sit on top of this, never below it |

**Walk one example.** Same 1M chunks, five different embedding models:

```
  model                       dims   bytes/vector   1M vectors
  all-MiniLM-L6-v2             384       1536         1.536 GB
  gemini-embedding-2 @ 768     768       3072         3.072 GB
  Cohere embed-v4.0 @ 1024    1024       4096         4.096 GB
  text-embedding-3-small      1536       6144         6.144 GB
  text-embedding-3-large      3072      12288        12.288 GB

  Same corpus. Same rows. 8x spread in RAM, purely from the model choice.
```

The 100M-vector line above is the same arithmetic run one step further: 6144 x 100M =
614.4 GB, which no single commodity node holds — hence the "distributed or quantization"
fork. Quantization attacks the `4 bytes` term; sharding attacks the `N` term; picking a
smaller model attacks `dimensions`. Those are the only three levers that exist.

### Similarity Metrics

```
Cosine Similarity: measures angle between vectors (ignores magnitude)
  sim(a, b) = (a · b) / (||a|| × ||b||)
  Range: [-1, 1], 1 = identical direction, 0 = orthogonal, -1 = opposite
  Use: text embeddings (OpenAI, Cohere) — magnitude is not meaningful, only direction

Dot Product: similar to cosine but magnitude matters
  sim(a, b) = a · b = Σ(aᵢ × bᵢ)
  Use: when embeddings are normalized to unit length (dot product = cosine similarity)
       and you want the cheapest computation (no division)

Euclidean Distance (L2): straight-line distance in vector space
  dist(a, b) = √(Σ(aᵢ - bᵢ)²)
  Use: image embeddings, embeddings where magnitude matters
  Smaller = more similar (opposite convention to similarity scores)

Note: for normalized vectors (||v|| = 1), cosine similarity = dot product
      OpenAI recommends cosine; its embeddings are normalized, so a dot product
      gives the same order and avoids the division
```

**Read it like this.** "Cosine similarity asks one question only: are these two arrows
pointing the same way? Divide out both lengths and all that survives is the angle."

That division is the whole point. A long document and a one-line summary about the same
topic produce vectors of very different magnitude but nearly the same direction — cosine
calls them similar, raw dot product would not.

| Symbol | What it is |
|--------|------------|
| `a · b` | Dot product: multiply matching coordinates, add them up. One number |
| `\|\|a\|\|` | Length of vector a, i.e. `sqrt(sum of its squared coordinates)` |
| `(a·b)/(\|\|a\|\| x \|\|b\|\|)` | The dot product with both lengths divided out — leaves `cos(angle)` |
| `sqrt(sum (ai - bi)^2)` | Euclidean distance: how far apart the arrow *tips* are, lengths included |

**Walk one example.** Two 3-dim vectors, both already unit length:

```
  a = [0.60, 0.80, 0.00]
  b = [0.00, 0.80, 0.60]

  dot     : 0.60x0.00 + 0.80x0.80 + 0.00x0.60 = 0.64
  ||a||   : sqrt(0.36 + 0.64 + 0.00) = sqrt(1.00) = 1.0
  ||b||   : sqrt(0.00 + 0.64 + 0.36) = sqrt(1.00) = 1.0
  cosine  : 0.64 / (1.0 x 1.0) = 0.64        -> angle = 50.21 degrees
  L2 dist : sqrt(0.36 + 0.00 + 0.36) = 0.8485

  Check: sqrt(2 - 2 x 0.64) = 0.8485. Identical.
```

That last line is why the "technically equivalent for normalized vectors" note in Pitfall 1
holds: when both lengths are 1, `L2 = sqrt(2 - 2 x cosine)`, a strictly decreasing function
of cosine. Ranking by smallest L2 and ranking by largest cosine give the *same order*. The
trap is that the identity needs `||a|| = ||b|| = 1` — feed unnormalized vectors to an L2
index and long documents drift away from everything, so the ordering silently diverges.

---

## 4. Types / Architectures / Strategies

### HNSW (Hierarchical Navigable Small World)

```
HNSW is a multi-layer graph where:
- Layer 0 (bottom): contains ALL nodes, most densely connected
- Layer 1: subset of nodes (logarithmic reduction)
- Layer 2: smaller subset
- ...
- Top layer: very few nodes (starting point for search)

Construction (index building):
For each new vector:
  1. Randomly select max layer for this vector (exponential distribution, most go to L0)
  2. Enter from top layer, find nearest neighbor (ef_construction candidate set)
  3. For each layer from top to bottom: connect to M nearest neighbors (M=16 default);
     on layer 0 a node may hold up to 2 x M links

Search (query):
  1. Enter at top layer, greedily navigate to the nearest neighbor
  2. Descend to lower layer, continue navigating
  3. At L0: explore ef candidates, return the closest k

Parameters:
  ef_construction=64 (build):  larger = better recall, slower build (pgvector default)
  ef_search=40 (search):       larger = better recall, slower search (pgvector default)
  M=16 (connections per layer): larger = better recall, more memory

Performance:
  Build time: O(N × M × log N) — slow for large datasets
  Query time: O(log N) — fast at query time
  Memory: O(N × M) — extra edges stored in graph
  Typical recall@10: 95-99% vs exact search
```

**What this actually says.** "M is how many friends each vector keeps permanently, ef is how
many leads the search chases before giving up. The first costs memory forever, the second
costs latency per query."

Keeping the two straight is the single most useful thing to know about HNSW tuning: raising
`M` requires an index rebuild and permanently enlarges the graph, while `ef` is a session
variable you can raise for one slow-but-accurate query and drop again.

| Symbol | What it is |
|--------|------------|
| `M` | Edges stored per node per layer, default 16, and up to `2 x M` on layer 0, where every node is. This is the `O(N x M)` memory term |
| `ef_construction` | Candidate list size while *building*: pgvector default 64, hnswlib 200. Better graph, slower build |
| `ef` | Candidate list size while *searching*: pgvector `hnsw.ef_search` default 40. Bigger = higher recall, slower query |
| `N` | Vector count. Appears as `log N` in query time — the "highway layers" payoff |
| `O(N x M x log N)` | Build cost: every vector navigates `log N` layers wiring `M` edges at each |

**Walk one example.** 1M vectors at 1536 dims, edges stored as 8-byte node IDs:

```
  raw vector payload   : 1536 x 4      = 6144 bytes/vector -> 6.144 GB
  layer 0 edges, M=16  : 2 x 16 x 8    =  256 bytes/vector -> 0.256 GB
  total                                   6400 bytes/vector -> 6.400 GB

  M =  16  ->  6.400 GB   graph is  4.17% of the payload
  M =  32  ->  6.656 GB   graph is  8.33% of the payload
  M =  64  ->  7.168 GB   graph is 16.67% of the payload

  The upper layers add little: with M=16 about one node in 16 is on layer 1.
```

This is the graph in memory. On disk pgvector fits one such vector on an 8 KB page, so its
index takes about 8.2 GB per million.

The lesson interviewers want: at 1536 dims the graph is small next to the vectors. Even
quadrupling `M` from 16 to 64 adds 12% to total memory. On 384-dim vectors the same M=16
graph is 16.7% of a 1536-byte payload — the smaller the embedding, the more the graph
matters. "HNSW uses a lot of memory" is really "HNSW keeps every raw vector resident."

**Why `ef` cannot be smaller than `k`.** `ef` is the size of the candidate frontier; the
final answer is the best `k` of it. Ask for `k=10` with `ef=5` and there are literally not
enough candidates to fill the result. The greedy descent is also a local search — with
`ef=1` it commits to the first improving neighbour and can dead-end in a pocket of the graph
that has no path to the true nearest neighbour. Enlarging `ef` to 50 keeps 50 escape routes
open at once, which is exactly how the 95-99% recall above is bought.

### IVF (Inverted File Index)

```
IVF clusters vectors into K groups (Voronoi cells) using K-means.
Each cluster has a centroid vector.

Index:
  centroid_1 → [vectors in cluster 1]
  centroid_2 → [vectors in cluster 2]
  ...

Search:
  1. Find the nprobe closest centroids to the query vector
  2. Search only those nprobe clusters (linear scan within each)
  3. Return global top-k

Parameters:
  nlist = K = number of clusters. Typical: sqrt(N) to 16*sqrt(N)
    For 1M vectors: nlist=1000-4000
  nprobe = number of clusters to search.
    nprobe=1: fastest, lowest recall
    nprobe=nlist: exact search (defeats purpose)
    nprobe=32: good balance, ~95% recall for typical data
```

**Visualizing nprobe: how many clusters actually get searched**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q(["Query vector"])
    D{"Distance to<br/>all centroids"}
    C1("Centroid 1")
    C2("Centroid 2")
    C3("Centroid 3")
    C4("Centroid K")
    S1("Scan cluster 1")
    S2("Scan cluster 2")
    Merge(("Merge"))
    Top(["Top-k results"])

    Q --> D
    D -->|"nprobe nearest"| C1
    D -->|"nprobe nearest"| C2
    D -.->|"skipped"| C3
    D -.->|"skipped"| C4
    C1 --> S1 --> Merge
    C2 --> S2 --> Merge
    Merge --> Top

    class Q io
    class D mathOp
    class C1,C2 train
    class C3,C4 frozen
    class S1,S2 base
    class Merge mathOp
    class Top io
```

**Put simply.** "Sort every vector into `nlist` buckets once, then at query time open only
the `nprobe` buckets closest to the question and ignore the rest."

The tradeoff has a shape worth memorising: recall climbs steeply for the first few probes
then flattens, while work climbs linearly forever. That gap is where the useful settings
live.

| Symbol | What it is |
|--------|------------|
| `nlist` | Number of k-means clusters built at index time. Typical `sqrt(N)` to `16 x sqrt(N)` |
| `nprobe` | Clusters actually scanned per query. The only knob you turn at runtime |
| `N / nlist` | Average vectors per cluster — how much work one probe costs |
| `nlist + nprobe x (N/nlist)` | Total distance computations: pick the centroids, then scan inside |

**Walk one example.** 1M vectors, `nlist=4000`, so 1,000,000 / 4000 = 250 vectors per cluster:

```
  nprobe   centroid cmps   vectors scanned   total cmps   vs exact 1,000,000
       1        4000         1 x 250 =   250      4,250     235x fewer
       8        4000         8 x 250 = 2,000      6,000     167x fewer
      32        4000        32 x 250 = 8,000     12,000      83x fewer
     128        4000       128 x 250 =32,000     36,000      28x fewer
    4000        4000      4000 x 250 =1,000,000  1,004,000   SLOWER than exact
```

Two things fall out. First, the `nprobe=4000` row is why the parameter block says searching
every cluster "defeats the purpose" — you pay the full brute-force scan *plus* 4000 wasted
centroid comparisons. Second, look at the plateau: going from nprobe=1 to nprobe=32 costs
under 3x the work (4,250 to 12,000 comparisons) and buys the jump from the ~70% recall of a
single cluster to the ~95% balance point. Going from 32 to 128 costs another 3x for a few
recall points. The knee sits around nprobe = 1% of nlist.

**Why nlist near `sqrt(N)` is the default.** Total work is `nlist + nprobe x (N/nlist)`.
Too few clusters and each one is enormous, so every probe is a long scan; too many and the
centroid pass alone dominates before you have scanned a single vector. `sqrt(1,000,000)` =
1000 balances the two halves, and the `16 x sqrt(N)` upper end trades a bigger centroid pass
for much tighter clusters — which is the recipe the file's `nlist=1000-4000` range encodes.

With `nlist=4000` and `nprobe=32`, only 32 of 4000 clusters are ever linear-scanned — every other centroid's cluster (purple, skipped entirely) plays no part in the answer, which is why nprobe=1 gives the "fastest, lowest recall" behavior above and nprobe=32 lands at the "~95% recall" balance point.

<!-- clip nearest-point-in-the-next-cell -->

### Product Quantization (PQ) — Compression

```
Compresses 1536-dim float32 vectors (6144 bytes each) to 96 bytes per vector -- a 64x
ratio. Do not confuse the ratio with the code size; the two are only equal by coincidence
at other settings.

Method:
1. Split the 1536-dim vector into M=96 sub-vectors of 16 dims each
2. For each sub-space: run k-means with k=256 centroids
3. For each sub-vector, store only the centroid ID (1 byte per sub-space)
4. Reconstruction: look up centroid for each sub-space

Compression: 1536 × 4 bytes → M=96 × 1 byte = 6144 bytes → 96 bytes (64x compression)
Recall loss: ~5-15% at k=256 centroids per sub-space

IVF+PQ: combine for large-scale (>100M vectors)
  - IVF partitions into clusters (coarse quantization)
  - PQ compresses within each cluster (fine quantization)
  - Query: O(nprobe × cluster_size × M) operations (fast, mostly integer ops)
```

**The idea behind it.** "Chop the vector into M slices, and replace each slice with the ID
of the nearest of 256 pre-learned prototype slices. You store the IDs, not the numbers."

The compression is not a clever encoding of the original floats — it is a deliberate
substitution of a *lookalike*. That is why PQ recall loss is irreducible: the original
coordinates are gone, and the index only ever sees the prototype it was rounded to.

| Symbol | What it is |
|--------|------------|
| `M` | Sub-vectors the embedding is split into, here 96. Each becomes exactly one stored byte |
| `dim / M` | Dimensions per sub-vector: 1536 / 96 = 16. Wider slices = harsher rounding |
| `k = 256` | Prototypes learned per sub-space. 256 is chosen so an ID fits in one byte exactly |
| `codebook` | The `M x 256` prototype table. Stored once for the whole index, not per vector |
| compression | `(dim x 4) / (M x 1)` — original bytes over code bytes |

**Walk one example.** One text-embedding-3-small vector, then the whole 100M-vector index:

```
  original : 1536 dims x 4 bytes                    = 6144 bytes
  split    : 1536 / 96                              =   16 dims per sub-vector
  encode   : 96 sub-vectors x 1 byte (a centroid ID)=   96 bytes
  ratio    : 6144 / 96                              =   64x smaller

  at 100M vectors
    float32 : 6144 x 100,000,000                    = 614.4 GB   -- needs a cluster
    PQ code :   96 x 100,000,000                    =   9.6 GB   -- fits one big node
    codebook: 96 x 256 x 16 dims x 4 bytes          =   1.57 MB  -- once, total
```

The codebook line is the punchline: 1.57 MB of prototypes, shared by all 100 million
vectors, is what buys the 604.8 GB saving. Amortised over 100M vectors the table costs
0.016 bytes each, which is why PQ's compression ratio is quoted as a flat 64x with no
per-vector footnote.

**Why `k = 256` and not 1024.** The ID has to be *stored*, and 256 prototypes is the largest
set addressable in a single byte. Jump to `k=1024` and each ID needs 10 bits, in practice
rounded up to 2 bytes — compression halves to 32x while recall improves only slightly,
because the error is dominated by squeezing 16 real dimensions into one prototype, not by
having too few prototypes. The 5-15% recall loss quoted above is the price of that
16-dims-to-1-ID collapse, and it is why production systems rescore PQ's top candidates
against the full float vectors before returning results.

### Scalar and Binary Quantization — the other two levers

PQ is the most intricate compression scheme but rarely the first one reached for, because two
simpler ones give most of the win with a one-line schema change and no codebook to train.

| Scheme | Bytes per dim | 1536-dim vector | Typical recall cost | Mechanism |
|--------|---------------|-----------------|---------------------|-----------|
| float32 (none) | 4 | 6144 B | — | store the coordinate as-is |
| float16 / `halfvec` | 2 | 3072 B | negligible | drop mantissa bits; embeddings do not use the range |
| int8 scalar | 1 | 1536 B | small | linear map of each dim onto 256 levels |
| binary (1 bit) | 0.125 | 192 B | large alone, small after rescore | keep only the sign of each coordinate |
| PQ, M=96 | — | 96 B | 5-15% | replace 16 dims at a time with a learned prototype ID |

Scalar quantization rounds each dimension by itself. PQ rounds 16 dimensions together: all
16 decide which prototype is nearest, and only the ID of that prototype is stored. The
rounding step of PQ is much coarser, which is why scalar degrades gracefully and PQ has a
recall floor.

In pgvector all three are types or expressions rather than index options:

```sql
-- half precision: half the storage, half the index, same query syntax
CREATE TABLE items (id bigserial PRIMARY KEY, embedding halfvec(1536));
CREATE INDEX ON items USING hnsw (embedding halfvec_cosine_ops);

-- binary quantization via an expression index, compared by Hamming distance
CREATE INDEX ON items USING hnsw
  ((binary_quantize(embedding)::bit(1536)) bit_hamming_ops);
```

**Binary quantization is only usable with a rescore step.** One bit per dimension discards
magnitude entirely, so it is a *filter*, not an answer: retrieve a few hundred candidates by
Hamming distance (fast, and 192 bytes each stays resident), then re-rank exactly that
shortlist against the full-precision vectors. This is the same two-stage shape as IVF+PQ's
rescore, and the reason a 32x compression can be nearly free in recall while the same
compression applied without rescoring is not.

<!-- clip rough-list-then-exact-order -->

**Visualizing PQ compression: splitting then quantizing a vector**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    V(["Vector<br/>1536 dims, 6144 bytes"])
    Split{"Split into<br/>M=96 sub-vectors"}
    S1("Sub-vector 1<br/>16 dims")
    S2("Sub-vector 2<br/>16 dims")
    S3("Sub-vector 96<br/>16 dims")
    Q1("k-means<br/>k=256 centroids")
    Q2("k-means<br/>k=256 centroids")
    Q3("k-means<br/>k=256 centroids")
    Code(["PQ code<br/>96 bytes, 64x smaller"])

    V --> Split
    Split --> S1 --> Q1 --> Code
    Split --> S2 --> Q2 --> Code
    Split --> S3 --> Q3 --> Code

    class V frozen
    class Split mathOp
    class S1,S2,S3 req
    class Q1,Q2,Q3 mathOp
    class Code train
```

Each 16-dim sub-vector collapses to a single 1-byte centroid ID, so the 6144-byte original (purple, uncompressed) becomes a 96-byte code (green, compressed) — the 64x compression described above, at the cost of the ~5-15% recall loss from that lossy round-trip.

### pgvector — Vector Search in PostgreSQL

```sql
-- Extension setup:
CREATE EXTENSION vector;

-- Table with vector column:
CREATE TABLE documents (
    id          BIGSERIAL PRIMARY KEY,
    content     TEXT,
    embedding   vector(1536),  -- 1536-dimensional vector
    tenant_id   BIGINT,
    created_at  TIMESTAMPTZ DEFAULT now()
);

-- IVFFlat index (faster to build, good for large datasets):
CREATE INDEX idx_documents_embedding_ivf
ON documents USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);
-- lists = number of clusters (default 100). pgvector's own guidance is
--   rows/1000 for up to 1M rows, and sqrt(rows) above 1M -- note the two are
--   the other way round from the intuition that sqrt always applies
-- ivfflat.probes = clusters searched per query. The default is sqrt(lists), here 10
--   (before pgvector 1.0 it was 1); raise it for better recall

-- HNSW index (better recall, slower to build, more memory):
CREATE INDEX idx_documents_embedding_hnsw
ON documents USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
-- m = max connections per layer (16 default)
-- ef_construction = candidate set size during build (64 default)

-- Query: semantic search
SELECT id, content, 1 - (embedding <=> $1) AS similarity
FROM documents
WHERE tenant_id = $2  -- With an ANN index this is checked after the index scan (section 6)
ORDER BY embedding <=> $1  -- <=> = cosine distance operator
LIMIT 10;

-- Operators:
-- <=>   cosine distance   (1 - cosine_similarity)
-- <->   Euclidean distance
-- <#>   negative dot product (for dot product similarity: ORDER BY embedding <#> query_vec)
```

### Vector Database Options

| Database | Architecture | Best For | Max Scale |
|----------|-------------|---------|-----------|
| pgvector | PostgreSQL extension | SQL integration, ACID, HNSW index that fits in RAM | about 50M with HNSW, 100M+ with IVFFlat |
| Pinecone | Managed, proprietary | Serverless, no-ops | Billions |
| Weaviate | Open-source, modular | Multi-modal, GraphQL | Billions (distributed) |
| Qdrant | Rust-based, open-source | High performance, filtering | Billions (distributed) |
| Milvus | Distributed, open-source | Large-scale production | Tens of billions |
| Chroma | Embedded, simple | Prototyping, small datasets | Millions |
| Redis | Redis Query Engine + vector sets | Low-latency cache + vector | Millions |
| Amazon S3 Vectors | Serverless, vectors stored in S3 vector buckets | Large, rarely queried corpora; RAG cold tier | 2B per index, 10,000 indexes per bucket |

### Object-Storage Tier: Amazon S3 Vectors

Amazon S3 Vectors (GA 2 December 2025, 14 Regions at launch) stores vectors in a new bucket type, a *vector bucket*, and answers similarity queries through `QueryVectors` without any cluster to size. AWS positions it at "up to 90%" lower total cost than in-memory vector stores, and the price for that is latency: under 1 second for infrequent queries, around 100 ms or less for frequently queried indexes, against single-digit milliseconds for an in-RAM HNSW graph.

Limits from the S3 Vectors documentation:

| Limit | Value |
|-------|-------|
| Vectors per index | 2 billion |
| Indexes per vector bucket | 10,000 |
| Dimensions | 1 to 4,096 (float32), cosine or Euclidean |
| Metadata per vector | 40 KB total, 2 KB filterable, 50 keys |
| Writes per index | 1,000 `PutVectors`/`DeleteVectors` requests/s, 2,500 vectors/s, 500 vectors per call |

Pricing in us-east-1 has five parts: storage at $0.06 per GB-month, PUT at $0.20 per logical GB uploaded, $2.50 per million `QueryVectors` calls, a data-processed charge on every query, and $0.01 per GB of data returned (the first 512 KB per query is free). Data processed is the whole index size (vector data, key, and filterable metadata) on every query, billed in tiers: $0.004/TB for the first 100K vectors, $0.002/TB from 100K to 10M, and $0.0004/TB above 10M. That charge, not the per-call fee, dominates query cost on a large index:

```
corpus: 10M vectors x 1,024 dims x 4 B, plus a ~100 B key = ~4.1 KB per vector, ~40 GB

in-memory HNSW (r7g.2xlarge, 64 GiB, $0.4284/hr on-demand)
  instance             0.4284 x 730 h                         = ~$313 / month, idle or busy

S3 Vectors, one 10M-vector index
  storage              40 GB x $0.06                          =     $2.40 / month
  data processed       100K x 4.1 KB x $0.004/TB
                       + 9.9M x 4.1 KB x $0.002/TB            =    ~$77 per million queries
  per-call fee                                                =     $2.50 per million queries
  at 1 QPS             2.6M queries x ~$79.6 / 1M             =   ~$206 / month
  at 100 QPS           259M queries x ~$79.6 / 1M             = ~$20,600 / month

break-even with the instance: ~3.9M queries/month, about 1.5 sustained QPS
```

At 300,000 queries a month the object tier costs about $26 ($24 for queries, $2.40 for storage) where the in-memory node costs about $313. Above about 1.5 sustained queries per second on this 10M-vector index the in-memory node is cheaper, and at 100 QPS S3 Vectors costs about 65 times as much. Because data processed scales with the size of the index queried, many small indexes are far cheaper to query than one large one: a query against a 100K-vector tenant index costs about $1.53 per million in data processed. The latency also stays at around 100 ms at best. The pattern that follows is tiering: keep the hot tenants or the recent window in an in-memory index (OpenSearch, Qdrant, pgvector) and the long tail in S3 Vectors. AWS ships two wired versions of this: Bedrock Knowledge Bases can use an S3 vector index as its store, and OpenSearch Service can keep vector data in S3 Vectors and serve hybrid search over it.

What it does not give you: no hybrid BM25 scoring inside S3 Vectors itself, no transactions with your relational rows, and a write ceiling of 2,500 vectors per second per index, so a 100M-vector backfill into one index takes at least 100M / 2,500 = 40,000 s, about 11 hours. Spread a large backfill across several indexes.

---

## 5. Architecture Diagrams

**HNSW graph structure and greedy descent search:**

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    Q(["Query Q"])

    subgraph L2["Layer 2 - top, sparse"]
        direction LR
        A2(("A"))
        G2(("G"))
    end

    subgraph L1["Layer 1"]
        direction LR
        A1(("A"))
        C1(("C"))
        E1(("E"))
        G1(("G"))
        I1(("I"))
    end

    subgraph L0["Layer 0 - all vectors, dense"]
        direction LR
        A0(("A"))
        B0(("B"))
        C0(("C"))
        D0(("D"))
        E0(("E"))
        F0(("F"))
        G0(("G"))
        H0(("H"))
        I0(("I"))
        J0(("etc."))
    end

    Result(["Top-k: G, H, I, F, E"])

    Q -->|"enter at A"| L2
    A2 --- G2
    A1 --- C1 --- E1 --- G1 --- I1
    A0 --- B0 --- C0 --- D0 --- E0 --- F0 --- G0 --- H0 --- I0 --- J0

    L2 -.->|"descend at G"| L1
    L1 -.->|"descend at G"| L0
    L0 -->|"explore ef=50"| Result

    class Q io
    class A2,A1,A0,B0,C0,D0,J0 frozen
    class G2,G1,G0,H0,I0,F0,E0 train
    class C1,E1,I1 mathOp
    class Result io
```

Fewer nodes survive at each higher layer, so the search greedily hops the top layer's long "highway" edges (reaching G in one jump) before descending into Layer 0's dense connections, where it explores ef=50 candidates and returns the top-k closest to Q.

<!-- clip big-hops-then-small-hops -->

**RAG pipeline using a vector database for retrieval:**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    U(["User Query"])
    E("Embedding model")
    QV("Query Vector<br/>1536 dims")
    ANN("ANN search")
    TK("Top-K Docs<br/>k=5-10")
    RR{"Rerank?<br/>optional"}
    TN("Top-N Reranked<br/>N=3-5")
    LLM("LLM")
    A(["Answer"])

    U --> E --> QV --> ANN --> TK --> RR
    RR -->|"yes"| TN --> LLM --> A
    RR -.->|"skip"| LLM

    class U io
    class E mathOp
    class QV req
    class ANN mathOp
    class TK base
    class RR mathOp
    class TN base
    class LLM train
    class A io
```

The optional reranking hop (Cohere Rerank, BGE-Reranker) trims the k=5-10 retrieved candidates down to a precise top-N=3-5 before the prompt is built — trading a little latency for the higher answer relevance the case study in section 14 measures.

---

## 6. How It Works — Detailed Mechanics

### Hybrid Search (Vector + Keyword)

Pure vector search has limitations: rare entity names (product IDs, proper nouns) may not be well-represented in embedding space. Hybrid search combines vector similarity with BM25 keyword scoring.

```python
# Hybrid search in Elasticsearch: RRF is expressed with the RETRIEVER API.
# A bool/should containing a knn clause is valid, but it SUMS the two scores --
# it does not do RRF, and summing a cosine score against a BM25 score compares
# two incomparable scales. Use an rrf retriever to fuse by RANK instead:
{
  "retriever": {
    "rrf": {
      "retrievers": [
        {
          "standard": {
            "query": {"match": {"content": "database B+tree indexing"}}
          }
        },
        {
          "knn": {
            "field": "embedding",
            "query_vector": [0.023, -0.145],
            "k": 50,
            "num_candidates": 100
          }
        }
      ],
      "rank_window_size": 50,
      "rank_constant": 20
    }
  }
}
```

```python
# Qdrant: built-in hybrid search via the universal Query API. Each prefetch is
# an independent search; the outer query fuses their RANKS.
from qdrant_client import QdrantClient, models

client.query_points(
    collection_name="documents",
    prefetch=[
        models.Prefetch(
            query=models.SparseVector(indices=[1, 2, 3], values=[0.1, 0.5, 0.3]),
            using="sparse",
            limit=20,
        ),
        models.Prefetch(query=query_embedding, using="dense", limit=20),
    ],
    query=models.FusionQuery(fusion=models.Fusion.RRF),  # or Fusion.DBSF
    limit=10,
)
```

### Multi-Tenancy in Vector Databases

```sql
-- pgvector: filter by tenant_id. READ THE ORDER OF OPERATIONS CAREFULLY --
-- with an approximate index (HNSW or IVFFlat), the filter is applied AFTER the
-- index is scanned, not before. The index returns its candidates, THEN
-- tenant_id is checked, so a tenant holding 10% of rows keeps ~4 of the 40
-- candidates hnsw.ef_search returns by default. With one scan only (iterative
-- scans off: HNSW before 1.0, IVFFlat in every version), your LIMIT 10 silently
-- returns 4 rows.
SELECT id, content, embedding <=> $query_vector AS distance
FROM documents
WHERE tenant_id = $1
ORDER BY embedding <=> $query_vector
LIMIT 10;

-- Three real fixes, in order of preference:
-- 1. Iterative index scans: keep scanning until LIMIT is met. The default for HNSW
--    since pgvector 1.0; set it yourself on 0.8
SET hnsw.iterative_scan = strict_order;   -- or relaxed_order for better recall
SET hnsw.max_scan_tuples = 20000;         -- bound the work: a very rare tenant can
                                          -- still get fewer than 10 rows
-- 2. Partial index per high-value tenant: the filter becomes free
CREATE INDEX ON documents USING hnsw (embedding vector_cosine_ops)
  WHERE tenant_id = 42;
-- 3. Partition by tenant, so each tenant gets its own index and one tenant's
--    vectors cannot degrade another tenant's recall
CREATE TABLE documents (tenant_id BIGINT, embedding vector(1536))
  PARTITION BY LIST (tenant_id);

-- Pinecone: namespace isolation
index.upsert(vectors=[...], namespace=f"tenant_{tenant_id}")
results = index.query(vector=query_vector, top_k=10, namespace=f"tenant_{tenant_id}")

-- Weaviate: multi-tenancy mode (each tenant gets isolated shard)
client.collections.create("Document", multi_tenancy_config=Configure.multi_tenancy(enabled=True))
client.collections.get("Document").with_tenant("tenant-42").query.near_vector(...)

-- Qdrant: per-tenant collections or filtered search
client.query_points(
    collection_name="documents",
    query=query_embedding,
    query_filter=models.Filter(
        must=[models.FieldCondition(
            key="tenant_id", match=models.MatchValue(value=tenant_id))]
    ),
    limit=10,
)
-- Build a payload index on tenant_id so the filter is applied during graph
-- traversal rather than after it
```

<!-- clip filter-after-search-leaves-four -->

---

## 7. Real-World Examples

- **Notion AI**: Semantic search across user notes using vector embeddings. pgvector for smaller workloads, dedicated vector DB for scale.
- **Code assistants**: retrieval over a repository's own code, embedded with a model trained on code rather than prose, so that a natural-language request can surface the function that implements it. Repository-scale vector search supplying context to the generation step is the standard shape; the specific embedding model each vendor uses is generally not published.
- **Spotify**: Audio embeddings for music recommendation — songs with similar sound are near in embedding space.
- **Pinterest**: Image embeddings for visual similarity search (find similar products from photos).
- **Airbnb**: Listing embeddings combining text descriptions and image features for semantic property recommendations.

---

## 8. Tradeoffs

| Approach | Recall | Query Speed | Memory | Build Speed | Best For |
|----------|--------|-------------|--------|-------------|---------|
| Exact (brute force) | 100% | O(N) slow | O(N) | Instant | < 100K vectors |
| HNSW | 95-99% | O(log N) fast | O(N × M) high | Slow | 1M-10B vectors, high recall |
| IVF | 90-97% | O(nlist + nprobe×N/nlist) | O(N) medium | Fast | 1M-1B vectors, large scale |
| IVF+PQ | 80-95% | Very fast | O(N × M) bytes, 1/64 of float32 | Medium | 100M+ vectors, memory-limited |
| Exact + GPU | 100% | Very fast (GPU) | GPU RAM | Instant | < 10M, GPU available |

---

## 9. When to Use / When NOT to Use

**Use pgvector when**:
- The HNSW index fits in RAM. pgvector stores one 1536-dimension vector per 8 KB page: 10M vectors need about 82 GB, 50M about 410 GB (half of that with `halfvec`); IVFFlat with tuning goes to about 100M
- Need to join with relational data (users, products, permissions)
- ACID compliance required (vector + metadata atomicity)
- Team already uses PostgreSQL
- Cost-sensitive (no additional infrastructure)

**Use dedicated vector database (Pinecone, Qdrant, Weaviate) when**:
- More than about 50M vectors in one HNSW index, or any size that no single server can hold in RAM
- Team wants managed service (no ops overhead)
- Need advanced features (multi-modal, automatic embedding, graph+vector)
- Performance is critical at scale

**Use Amazon S3 Vectors when**:
- The corpus is large (hundreds of millions to billions of vectors) and most of it is queried rarely
- Sub-second latency is acceptable and 10 ms is not required
- Query rate is low or bursty, so an always-on in-memory cluster would sit idle
- It is the cold tier behind a smaller in-memory index for hot data

**Avoid vector databases when**:
- You just need keyword search (BM25 is better)
- All queries use exact filters with no semantic component
- Dataset is small (< 10K vectors) — brute force is fast enough

**Use an in-process ANN library instead of any database when** the workload is offline or
batch (deduplication, candidate generation, k-NN graph construction), the index is embedded in
one process, and you need none of durability, replication, metadata filtering, multi-tenancy,
auth or a query language. That is the library-versus-service decision, and it is argued
capability by capability — with the twelve things you would have to build yourself — in
[FAISS Deep Dive §9](../../llm/faiss_deep_dive/faiss_deep_dive.md). The short version: a
vector database is FAISS plus those twelve things, so count how many of them your workload
needs before choosing.

---

## 10. Common Pitfalls

**Pitfall 1: Using wrong similarity metric for the model**
OpenAI embeddings are normalized to unit length. Using Euclidean distance (L2) instead of cosine similarity: technically equivalent for normalized vectors, but if the implementation doesn't normalize, L2 gives wrong results. Always check the embedding model documentation. OpenAI recommends cosine similarity; `<=>` in pgvector = cosine distance.

**Pitfall 2: One probe on an IVF index**
```sql
-- ivfflat.probes = 1 searches only 1 cluster. It is the default before pgvector 1.0,
-- and some teams set it for speed; FAISS nprobe also starts at 1
-- For 100 clusters (lists=100): probes=1 means 1% of vectors searched
-- Recall at probes=1: ~70% (poor)
-- Fix:
SET ivfflat.probes = 10;  -- Search 10% of clusters, recall ~95%
-- pgvector 1.0 picks sqrt(lists) = 10 here by itself
-- Set per-session or for one database: ALTER DATABASE mydb SET ivfflat.probes = 10;
```

**Pitfall 3: HNSW index build outgrows its memory**
An HNSW build is fast while the graph with its vectors fits in memory. For 10M vectors at 1536 dimensions that is 10M × (6,144 bytes data + 32 links × 8 bytes) = 64 GB. An in-memory library such as hnswlib needs all of it and fails without it. pgvector builds in up to `maintenance_work_mem`; when the graph no longer fits, it writes the graph to disk and goes on with a notice: "Building will take significantly more time." Fix: raise `maintenance_work_mem` as far as the server allows (too high a value takes the memory that the server needs), store `halfvec`, or use IVFFlat, which needs much less build memory.

**Pitfall 4: No chunking strategy for long documents**
Embedding models have token limits (8192 tokens for OpenAI's text-embedding-3 models). Long documents must be chunked. Naive fixed-size chunking splits mid-sentence → poor embeddings. Fix: semantic chunking (split at paragraph or sentence boundaries), sliding window chunking (chunks with 20% overlap to preserve context across boundaries).

**Pitfall 5: Embedding model mismatch**
Query embedded with model A, documents embedded with model B → completely different embedding space → no meaningful similarity. Always use the same embedding model for all data in the same collection. When upgrading embedding models: re-embed ALL documents before switching query embedding.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| pgvector | PostgreSQL vector extension (HNSW + IVFFlat) |
| Pinecone | Managed vector database (serverless, pod-based) |
| Weaviate | Open-source vector DB with modules (OpenAI, Cohere auto-embedding) |
| Qdrant | Rust-based, high-performance, rich filtering |
| Milvus | Distributed vector database for billion-scale |
| Chroma | Embedded vector DB for prototyping and development |
| Amazon S3 Vectors | Vector buckets with `PutVectors`/`QueryVectors`; serverless object-storage tier, 2B vectors per index |
| FAISS | Meta's in-process ANN library (CPU + GPU) — the algorithms without the service; see [FAISS Deep Dive](../../llm/faiss_deep_dive/faiss_deep_dive.md) |
| Annoy | Spotify's tree-based ANN library, read-only index |
| LangChain VectorStores | Abstraction layer over multiple vector DBs |
| LlamaIndex VectorStoreIndex | Index abstraction for RAG pipelines |

---

## 12. Interview Questions with Answers

**Q: How does HNSW achieve sub-linear query time?**
**Short:** HNSW's multi-layer graph takes large hops at top layers and fine steps at the bottom for O(log N) search.

HNSW builds a multi-layer graph where higher layers have fewer nodes and longer connections ("highways"), lower layers have more nodes and shorter connections. Search starts at the top layer (few nodes) and greedily navigates toward the query vector. At each layer, the algorithm moves to the current best neighbor, then descends to the next layer. This hierarchical approach: at the top layer, large steps eliminate most of the search space. At lower layers, fine-grained navigation within the relevant region. The total path length through layers is O(log N) — logarithmic in the number of vectors. The ef parameter controls how many candidates are tracked during descent — larger ef = better recall at cost of more computation.

**Q: What is the recall-vs-speed tradeoff in ANN search?**
**Short:** ANN search trades some recall for speed via parameters like HNSW's ef or IVF's nprobe.

ANN (Approximate Nearest Neighbor) algorithms sacrifice some recall (percentage of true nearest neighbors returned) for faster search. For HNSW: `ef` parameter controls this tradeoff at query time — ef=10 (fast, ~90% recall) vs ef=200 (slow, ~99% recall). For IVF: `nprobe` controls how many clusters are searched — nprobe=1 (~70% recall) vs nprobe=100 (near-exact, very slow). In practice for RAG: 95% recall is sufficient — missing 5% of relevant chunks rarely affects answer quality significantly. For medical or legal use cases requiring near-perfect recall: increase ef/nprobe or use exact search (small enough datasets). Benchmark your specific data and embedding model — recall degrades differently depending on data distribution.

**Q: How do you handle multi-tenancy in a vector database?**
**Short:** Vector database multi-tenancy uses separate namespaces, metadata filtering, or a hybrid depending on tenant scale.

Three approaches: (1) Namespace/collection isolation: each tenant gets a separate namespace or collection. Best for: strong isolation, different schemas per tenant, enterprise customers. Cost: cannot do cross-tenant queries, many collections have overhead. (2) Metadata filtering: single collection with `tenant_id` metadata field. Queries add `WHERE tenant_id = X` pre-filter. Best for: many small tenants, shared infrastructure. Risk: filter effectiveness depends on index structure — a post-filtering engine applies the condition to whatever the ANN scan already returned, so a selective filter can leave you with far fewer rows than you asked for. Check which your engine does before relying on it: Qdrant applies filters during graph traversal with a filterable index, while pgvector post-filters and compensates with `hnsw.iterative_scan` (on by default since 1.0, off on 0.8), a partial index, or table partitioning. (3) Hybrid: shared collection for small tenants, dedicated collections for large enterprise tenants. Each approach has operational trade-offs.

**Q: When would you use pgvector vs a dedicated vector database?**
**Short:** Use pgvector when vectors must join relational data transactionally; use a dedicated DB past roughly 50M vectors, when one HNSW index no longer fits in the RAM of one server.

Use pgvector when the vectors need to be queried alongside relational data that already lives in PostgreSQL. The decisive case is a query like "find similar products to X that are also in stock and available in the user's region" — one SQL statement in pgvector, versus a vector query plus a second lookup and an application-side intersection with a dedicated vector DB. In detail: (1) Vectors are joinable to relational data (products, users, documents). (2) Transactional writes: embedding a document and its metadata atomically. (3) Compliance requirements favor single database system. (4) The HNSW index fits in RAM: about 82 GB for 10M vectors at 1536 dimensions, about 410 GB for 50M (IVFFlat with tuning goes to about 100M). (5) Team is PostgreSQL-only and doesn't want to operate another database. Use dedicated vector DB when: (1) More than about 50M vectors in one index. (2) Need managed service, auto-scaling, zero-ops. (3) Need features like multi-modal search, automatic embedding, advanced similarity functions. (4) Performance at extreme scale is critical.

**Q: Where does Amazon S3 Vectors fit next to an in-memory vector database, and where does it lose?**
**Short:** S3 Vectors is a cheap object-storage tier for large, rarely queried corpora at 100 ms to 1 s per query; above a few sustained QPS on a large index, or for single-digit-ms targets, in-memory wins.

S3 Vectors (GA 2 December 2025) keeps vectors in S3 vector buckets, up to 2 billion per index and 10,000 indexes per bucket, and serves `QueryVectors` with no cluster to provision. It bills storage at $0.06 per GB-month, $2.50 per million queries, and a data-processed charge that bills the whole index size on every query ($0.002/TB for the 100K-10M vector tier). For 10M 1,024-dimension vectors (40 GB) storage is $2.40 a month, against roughly $313 a month for a 64 GiB r7g.2xlarge that holds the same set in an HNSW graph. Queries reverse the comparison: data processed on that index is about $77 per million queries, so the two break even near 3.9M queries a month (about 1.5 sustained QPS), and at 100 QPS S3 Vectors costs about $20,600 a month. Latency is around 100 ms for frequent queries and under 1 s for infrequent ones, instead of a few milliseconds. Splitting the corpus into small per-tenant indexes cuts the data-processed charge, because each query bills only the index it hits. Writes are capped at 2,500 vectors per second per index, so bulk loads need to spread over several indexes. Use it as the cold tier: hot tenants or recent data in OpenSearch, Qdrant, or pgvector, the long tail in S3 Vectors, which Bedrock Knowledge Bases and OpenSearch Service can use directly.

**Q: What is hybrid search and when is it necessary?**
**Short:** Hybrid search combines dense vector similarity with sparse keyword matching because pure vector search misses exact terms.

Hybrid search combines dense vector similarity (semantic) with sparse keyword similarity (BM25). Pure vector search fails for: exact keyword matches (product IDs, proper nouns, rare technical terms — the embedding model may not represent "CUDA-12.3" vs "CUDA-12.4" as distinct), domain-specific jargon, and queries where exact term match matters more than semantic similarity. Example: query "CUDA 12.3 installation error" — vector search finds semantically related documents, but BM25 helps ensure "CUDA 12.3" is specifically matched. Implementation: (1) Run both searches, merge results using RRF (Reciprocal Rank Fusion) which weights results by their rank in each list. (2) Use a single model that produces both dense and sparse vectors (SPLADE, SparseEmbed). Weaviate and Qdrant support hybrid search natively; pgvector requires combining with tsvector for hybrid.

**Q: How do embedding models affect retrieval quality in RAG systems?**
**Short:** Embedding model choice affects RAG recall and precision through dimensionality, domain match, and context window.

Embedding model choice affects recall (finding relevant documents) and precision (avoiding irrelevant ones). Key factors: (1) Dimensionality: higher dims (3072 vs 384) = more information but more memory and slower search. (2) Domain match: a model fine-tuned on code embeddings (e.g., CodeBERT) dramatically outperforms general models for code retrieval. (3) Context window: sentence-transformers process up to 512 tokens; OpenAI's text-embedding-3 models up to 8192 and Cohere embed-v4.0 up to 128k — longer context = can embed entire pages instead of chunks. (4) Task: asymmetric search (short queries vs long documents) needs models designed for asymmetric pairs (E5, BGE). Evaluation: use MTEB (Massive Text Embedding Benchmark) as reference, but always evaluate on your specific domain with your actual queries.

**Q: What is product quantization and what is its recall-speed tradeoff?**
**Short:** Product quantization compresses vectors into learned centroid codes, trading a recall floor for large storage savings.

Product Quantization (PQ) compresses high-dimensional vectors into compact codes (e.g., 1536 dims × 4 bytes = 6144 bytes → 96 bytes with 64x compression) by: (1) Splitting the vector into M sub-spaces. (2) For each sub-space, learning K centroids via k-means. (3) Replacing each sub-vector with the index of the nearest centroid (1 byte per sub-space at K=256). Distance computation between query and PQ-compressed vectors: look up precomputed distance tables (fast, integer operations). Recall-speed tradeoff: more sub-spaces (M) = less compression, better recall. More centroids (K) = larger codebook, better accuracy. Typical configuration: M=96, K=256 achieves 64x compression with ~90-95% recall vs exact search. IVF+PQ (used by FAISS, Milvus): IVF narrows to relevant clusters, PQ compresses for fast distance computation within clusters.

**Q: How do you measure embedding quality and which metrics matter for RAG?**
**Short:** Recall@K, MRR, and NDCG@K measure retrieval quality on a domain-specific query-document test set.

Key metrics for RAG retrieval: (1) Recall@K: percentage of queries where the relevant document appears in the top K results. For RAG, recall@5 or recall@10 matters most. (2) MRR (Mean Reciprocal Rank): 1/rank of the first relevant result, averaged across queries. (3) NDCG@K (Normalized Discounted Cumulative Gain): accounts for graded relevance and position. Evaluation approach: create a test set of (query, relevant_document) pairs from your domain. Run retrieval, measure recall@5, MRR@10. Compare embedding models on this test set. Also measure: embedding latency (query embedding time), index build time, memory per vector, and query throughput. BEIR and MTEB are public benchmarks, but domain-specific evaluation on your own data is essential for production decisions.

**Q: How do scalar and binary quantization differ from product quantization, and when do you reach for each?**
**Short:** Scalar and binary quantization round each dimension by itself; PQ replaces a whole group of dimensions with the ID of one learned prototype, which is smaller and coarser.

Scalar quantization stores each dimension in fewer bits, while product quantization takes a group of dimensions together and stores only the ID of the nearest learned prototype for that group. That difference sets their failure modes: half precision (`halfvec`, 2 bytes per dimension) and int8 scalar quantization (1 byte) degrade gracefully because each coordinate is still individually represented, so they need no training step, no codebook, and cost almost nothing in recall — halving a 1536-dim vector from 6144 to 3072 bytes is usually free. PQ compresses far harder (96 bytes at M=96, a 64x ratio) but has an irreducible recall floor of roughly 5-15%, because the original coordinates no longer exist anywhere in the index. Binary quantization sits at the extreme: one bit per dimension, 192 bytes for a 1536-dim vector, keeping only each coordinate's sign. Alone it loses too much, but as a first-stage filter followed by an exact rescore of a few hundred candidates against the full-precision vectors, it is close to free. Reach for half precision first since it is a type change with no downside, add binary-plus-rescore when the index must fit in RAM at hundreds of millions of vectors, and reserve PQ for when even that is not small enough.

**Q: What is the "lost in the middle" problem for RAG and how does vector search help?**
**Short:** Vector search eases "lost in the middle" by feeding the LLM only a few precisely relevant chunks, not whole documents.

When many relevant documents are injected into an LLM's context window, the LLM performs poorly on information in the middle of the context — it focuses on the beginning and end (attention sparsity for mid-context). Vector search helps by providing precisely the most relevant chunks (top-K) rather than entire documents. Best practices: (1) Use reranking after retrieval to ensure the most relevant chunk is at the beginning of the context. (2) Limit context to 3-5 chunks (not 20). (3) Use hybrid retrieval + reranking (e.g., Cohere Rerank, BGE-Reranker) to improve chunk precision. (4) For multi-document queries, structure prompts so critical information is at the beginning.

**Q: How does the IVFFlat index build and what happens when vectors are added after building?**
**Short:** IVFFlat centroids freeze after build, so vectors inserted later just join the nearest existing cluster.

IVFFlat index build: (1) Run K-means on a sample of training vectors to learn `lists` centroids. pgvector targets 50 samples per list with a floor of 10,000 samples, so a `lists = 100` index samples 10,000 rows and a `lists = 4000` index samples 200,000 — which is why building the index on a nearly empty table produces useless centroids and terrible recall. (2) Each vector is assigned to its nearest centroid and stored in that centroid's inverted list. When new vectors are added after index build: they are assigned to existing centroids (centroids do NOT move — the centroids are frozen post-build). Over time, if the data distribution shifts significantly, the fixed centroids become suboptimal → recall degrades. Fix: periodically rebuild the index (`REINDEX INDEX CONCURRENTLY`) to recompute centroids on the current data distribution.

**Q: What is the HNSW ef_construction parameter and how does it differ from ef at query time?**
**Short:** ef_construction sizes the candidate list at build time; ef sizes it at query time, both trading speed for recall.

`ef_construction` (build time): the size of the dynamic candidate list when building the HNSW graph. When inserting a new vector: start a greedy search, maintaining `ef_construction` candidates. The `M` best candidates become the new vector's connections. Larger `ef_construction` = more candidates considered during build = better connections = better recall at query time. Trade-off: slow build time (O(N × ef_construction × log N)), more memory during build. `ef` (query time): the size of the dynamic candidate list during search traversal. Larger `ef` = more candidates evaluated = better recall = slower query. Default pgvector: `ef_construction=64, hnsw.ef_search=40`. For high-recall production: `ef_construction=200, hnsw.ef_search=100`.

**Q: How does cosine similarity differ from dot product similarity for normalized vectors?**
**Short:** Cosine similarity equals dot product for unit-normalized vectors, so normalized embeddings can use the cheaper dot product.

For unit-normalized vectors (||v|| = 1, where the vector has been divided by its magnitude): cosine similarity = dot product. `cos(a,b) = (a·b)/(||a||×||b||)`. If ||a|| = ||b|| = 1, this simplifies to `cos(a,b) = a·b`. OpenAI embeddings are normalized to unit length. Therefore: use dot product (`<#>` in pgvector) which avoids the division and is computationally cheaper. For non-normalized embeddings (image models, some sentence transformers): use cosine similarity (`<=>` in pgvector) which normalizes during comparison. Practical rule: check the embedding model documentation. If it says "normalized" or "unit vectors," use dot product for 10-20% faster distance computation.

**Q: What happens if queries are embedded with a different model than the stored documents?**
**Short:** Embedding a query with a different model than its documents makes similarity scores meaningless with no error raised.

Similarity scores become meaningless, because each embedding model defines its own vector space and coordinates from two different models are not comparable. A query embedded with model A lands at coordinates that have no geometric relationship to documents embedded with model B — nearest-neighbor search still returns results, but the "closest" vectors are effectively arbitrary, which makes this failure mode dangerously silent. It commonly appears during embedding model upgrades, when new queries switch to the new model while the index still holds vectors from the old one. Re-embed every stored document with the new model before switching the query side, and treat the embedding model name as part of the collection's schema so a mismatch is impossible to introduce accidentally.

**Q: Why does an IVF index with one probe return poor recall, and what is the fix?**
**Short:** With one probe the query searches only the nearest cluster, so close vectors just over its border are never examined and recall stays around 70%; search about sqrt(lists) clusters.

`ivfflat.probes` (`nprobe` in FAISS) is the number of clusters that a query opens. With lists=100, probes=1 scans just 1% of the vectors, yielding roughly 70% recall — true nearest neighbors sitting in an adjacent cluster are simply never examined. One probe is the default on pgvector before 1.0 and in FAISS, so engineers benchmark with it, conclude vector search "doesn't work," and never realize a one-line setting was the problem. pgvector 1.0 uses `sqrt(lists)` by default, 10 clusters here, which lifts recall to around 95%. Tune upward from there with `SET ivfflat.probes` per session or `ALTER DATABASE ... SET` against an offline recall benchmark on your own data.

**Q: How should long documents be chunked before embedding, and what goes wrong with naive chunking?**
**Short:** Naive fixed-size chunking severs sentences mid-thought; semantic or overlapping chunking keeps each chunk coherent.

Documents longer than the embedding model's token limit must be split into chunks, and naive fixed-size chunking that cuts mid-sentence produces embeddings of broken fragments that retrieve poorly. Models cap input length — OpenAI's text-embedding-3 models accept 8,192 tokens — so a long contract or manual cannot be embedded whole; but slicing at arbitrary byte offsets severs sentences and separates statements from their context, so the resulting vectors represent incoherent text. Better strategies: semantic chunking that splits at paragraph or sentence boundaries so each chunk is a self-contained thought, and sliding-window chunking with roughly 20% overlap so information near a boundary appears intact in at least one chunk. Match chunk size to both the embedding model's context window and the granularity of answers users need, since retrieval returns whole chunks.

**Q: What happens when an HNSW build needs more memory than it has, and what are the options?**
**Short:** An in-memory library fails, while pgvector moves the graph to disk and goes on much more slowly; raise maintenance_work_mem, store halfvec, or build IVFFlat.

Each new vector is linked to its nearest neighbors, so the build reads random parts of the graph and is fast only while the graph with its vectors is in memory. For 10M vectors at 1536 dimensions, the vectors are about 6 KB each and up to 32 links on layer 0 add 256 bytes per node, about 64 GB. hnswlib holds all of that in RAM and fails when it cannot. pgvector keeps the graph in `maintenance_work_mem`; when it no longer fits, a notice says that building will take significantly more time and the build goes on with the graph on disk. Options: raise `maintenance_work_mem` for this session, but not so far that the server itself runs out of memory; store `halfvec`, which halves the vectors; add parallel workers; or use IVFFlat, which builds faster and with less memory, for lower query performance.

---

## 13. Best Practices

1. Use the same embedding model for all vectors in a collection — mixing models destroys similarity.
2. Start from `ivfflat.probes = sqrt(lists)` for balanced recall/speed (the default since pgvector 1.0).
3. Use HNSW for production with high recall requirements, as long as its index fits in RAM.
4. Use IVFFlat for initial prototyping and larger datasets (faster build).
5. Do not assume metadata filters are applied before the ANN search — in pgvector they are applied after it, so keep iterative index scans on (default since 1.0 for HNSW) or use a partial index / partition per tenant.
6. Normalize embeddings before storing if using dot product similarity (pgvector: embedding / ||embedding||).
7. Monitor recall with offline evaluation before and after index parameter changes.
8. For RAG: use hybrid search (dense + sparse) for production — pure vector search misses exact keyword matches.
9. Implement reranking after top-K retrieval for precision-critical applications.
10. Choose chunk size to match the embedding model's context window and typical answer granularity.

---

## 14. Case Study

**Scenario**: A legal firm needs semantic search across 50M legal documents (briefs, contracts, case law). Requirement: find semantically similar precedents for a new case, even when different terminology is used. Query: "contract breach due to force majeure" should find cases about "acts of God" and "impossibility of performance."

**Architecture: pgvector + hybrid search**:

```sql
-- Schema:
CREATE TABLE legal_documents (
    id          BIGSERIAL PRIMARY KEY,
    doc_id      TEXT UNIQUE NOT NULL,
    content     TEXT,
    embedding   vector(1536),
    full_text_search tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
    jurisdiction TEXT,
    case_date   DATE,
    doc_type    TEXT
);

-- HNSW index. 50M vectors x 8 KB (one per page) = 410 GB, and the server needs that much RAM
-- to serve it fast; embedding halfvec(1536) puts two on a page, about 205 GB:
CREATE INDEX idx_legal_hnsw ON legal_documents
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 128);

-- Full-text search index:
CREATE INDEX idx_legal_fts ON legal_documents USING GIN (full_text_search);

-- The vector CTE asks for 50 rows after a jurisdiction filter. Default
-- hnsw.ef_search = 40 caps the scan below that, and the filter runs after it,
-- so raise ef_search and let pgvector keep scanning until 50 rows pass (the
-- second line is the default since 1.0, and needed on 0.8).
SET hnsw.ef_search = 100;
SET hnsw.iterative_scan = strict_order;

-- Hybrid search query. The rank MUST be computed inside each CTE, over that
-- list alone -- see the note below for what happens if you rank after the join.
WITH vector_search AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> $1::vector) AS v_rank
    FROM legal_documents
    WHERE jurisdiction = $2 AND doc_type = ANY($3)
    ORDER BY embedding <=> $1::vector
    LIMIT 50  -- Get top-50 vector candidates
),
text_search AS (
    SELECT id, ROW_NUMBER() OVER (
               ORDER BY ts_rank(full_text_search, plainto_tsquery('english', $4)) DESC
           ) AS t_rank
    FROM legal_documents
    WHERE full_text_search @@ plainto_tsquery('english', $4)
      AND jurisdiction = $2 AND doc_type = ANY($3)
    ORDER BY ts_rank(full_text_search, plainto_tsquery('english', $4)) DESC
    LIMIT 50  -- Get top-50 text candidates
),
rrf AS (
    SELECT COALESCE(v.id, t.id) AS id,
           COALESCE(1.0/(60 + v.v_rank), 0) +
           COALESCE(1.0/(60 + t.t_rank), 0) AS rrf_score
    FROM vector_search v FULL OUTER JOIN text_search t ON t.id = v.id
)
SELECT d.id, d.doc_id, d.content, r.rrf_score
FROM rrf r JOIN legal_documents d ON d.id = r.id
ORDER BY r.rrf_score DESC
LIMIT 10;
```

**The mistake this shape exists to avoid.** Writing the window functions in the `rrf` CTE
instead — `ROW_NUMBER() OVER (ORDER BY v.vector_score DESC)` computed after the `FULL OUTER
JOIN` — produces a query that runs, returns rows, and is silently wrong. `ROW_NUMBER()` is
never NULL, so the `COALESCE(..., 0)` never fires and every document collects a contribution
from *both* lists, including the lists it never appeared in. Worse, a document missing from
the text side has a NULL text score, and `ORDER BY ... DESC` puts NULLs first, so it is
awarded rank 1 on the side it did not match. The result inverts RRF exactly: documents found
by only one retriever outrank documents both retrievers agreed on. Ranking inside each CTE,
where the absent side is a genuine NULL row from the outer join, is what makes `COALESCE`
meaningful and gives documents on both lists the higher score they are supposed to get.

**Reranking pass** (Cohere Rerank API):
- Send top-20 documents to reranker
- Reranker uses cross-attention (query-document pair scoring) for precision
- Return top-5 most relevant

**Result**: Retrieved relevant precedents using "acts of God" language for a "force majeure" query (vector similarity). Combined with keyword matching for specific case numbers and legal citations (BM25). Precision improved by 40% over keyword-only search. Average query time: 120ms (vector search 80ms + reranking 40ms).
