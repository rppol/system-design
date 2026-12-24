# Search Engines

## 1. Concept Overview

> **Version anchor.** Release numbers for Elasticsearch, OpenSearch and Apache Lucene, and the
> features tied to each release, are kept in the version anchor of
> [Elasticsearch Internals](../elasticsearch_internals/elasticsearch_internals.md). This page
> covers behaviour common to all Lucene-based engines and names a version only where it matters.
> The backend side (keeping an index in sync with the database, zero-downtime reindex, freshness
> UX) is in [Search Integration Patterns](../../backend/search_integration_patterns/search_integration_patterns.md).

Search engine databases (Elasticsearch, OpenSearch, Solr) are built on top of Apache Lucene and provide full-text search, relevance ranking, aggregations, and near-real-time indexing at scale. They are not general-purpose databases — they excel at text search, log analytics, and faceted navigation use cases where precision recall and relevance matter more than ACID compliance.

---

## 2. Intuition

An inverted index is like a book's index: instead of "what's on page 42?" (forward index), it answers "on which pages does 'database' appear?" (inverted). Every word maps to a list of documents containing it, so finding a term costs a dictionary lookup, and the work after that grows with the number of matches, not with the corpus size.

- **Key insight**: Elasticsearch is optimized for search, not storage. It provides near-real-time (NRT) search with a 1-second default refresh interval. It is eventually consistent by design. Never use it as a primary source of truth.

---

## 3. Core Principles

### Inverted Index

```
Documents:
  Doc 1: "database internals and indexing"
  Doc 2: "indexing strategies for search engines"
  Doc 3: "database performance tuning"

Inverted Index (after tokenization and normalization):
  Term         →  Posting List (doc_id, position, frequency)
  "database"   →  [Doc1:(pos=1,freq=1), Doc3:(pos=1,freq=1)]
  "internal"   →  [Doc1:(pos=2,freq=1)]
  "index"      →  [Doc1:(pos=4,freq=1), Doc2:(pos=1,freq=1)]
  "strategy"   →  [Doc2:(pos=2,freq=1)]
  "search"     →  [Doc2:(pos=4,freq=1)]
  "engine"     →  [Doc2:(pos=5,freq=1)]
  "performanc" →  [Doc3:(pos=2,freq=1)]

Query: "database search"
  → Lookup "database": [Doc1, Doc3]
  → Lookup "search": [Doc2]
  → Score: BM25(term_freq, doc_length, corpus_freq)
  → Return ranked: Doc1 (has "database"), Doc2 (has "search"), Doc3 (has "database")
```

**The idea behind it.** "Instead of asking every document whether it contains the word, keep
a dictionary from word to the list of documents that hold it — then a query is a dictionary
lookup plus a list intersection."

The inversion is what turns search from `O(documents)` into `O(matching documents)`. Scanning
3 documents for "database" is trivial; scanning 10 million is not, and the index makes the
two cost the same per hit.

| Symbol | What it is |
|--------|------------|
| term | A normalized token after analysis. "performanc" above is stemmed, not misspelled |
| posting | One `(doc_id, freq, positions)` entry — the fact that one term is in one document |
| posting list | Every posting for a term, sorted by doc_id so lists can be merged in one pass |
| `freq` | Occurrences of the term in that document. Feeds `TF` in the BM25 formula below |
| `pos` | Token offsets, needed only for phrase queries. The single largest part of the index |

**Walk one example.** Scale the toy index above to a real corpus — 10M documents averaging
300 tokens each, of which ~200 are distinct:

```
  postings entries : 10,000,000 docs x 200 distinct terms  = 2,000,000,000
    doc_id (delta + varint)  ~2 bytes
    freq   (varint)          ~1 byte
    -> 2,000,000,000 x 3 bytes                             =  6.0 GB

  positions        : 10,000,000 docs x 300 tokens          = 3,000,000,000
    -> 3,000,000,000 x ~1.5 bytes (delta-encoded)          =  4.5 GB

  index total                                              = 10.5 GB
  raw text (3,000,000,000 tokens x ~6 bytes)               = 18.0 GB
  index is 58% of the source text it searches
```

**Why doc_ids are delta-encoded.** A posting list stores ascending doc_ids, so Lucene writes
the *gaps* — `[17, 4, 1, 220]` instead of `[17, 21, 22, 242]`. Gaps are small numbers and
varints spend 1 byte on anything under 128, which is how 4-byte doc_ids average ~2 bytes.
Drop the sort order and every gap becomes a full-range integer: the postings file doubles and
the intersection that resolves a two-term AND stops being a single linear merge.

### BM25 Scoring Algorithm

BM25 (Best Match 25) is Elasticsearch's default scoring algorithm:

```
BM25 score for document D, query term T:

score(D,T) = IDF(T) × (TF(D,T) × (k1+1)) / (TF(D,T) + k1 × (1 - b + b × |D|/avgdl))

Where:
  IDF(T) = log((N - df + 0.5) / (df + 0.5) + 1)
    N = total documents, df = documents containing T
    → Rare terms get higher IDF (more distinctive)

  TF(D,T) = frequency of T in D
    → More occurrences = higher TF, but with diminishing returns

  k1 = 1.2 (default): term frequency saturation
    → Very high TF doesn't dominate score as much as in TF-IDF

  b = 0.75 (default): field length normalization
    → Longer documents are penalized (divide by avgdl ratio)

  |D| = document length, avgdl = average document length

Tuning:
  Higher k1 (up to 2.0) → more weight to term frequency
  b=0 → no length normalization (good for short fields like product names)
  b=1 → full length normalization (good for long documents like articles)
```

**What this actually says.** "Rare words count for more, repeating a word helps but with
fast-fading returns, and being a long document is not the same as being a relevant one."

Three separate corrections to naive term counting, multiplied together. TF-IDF got the first
right and the other two wrong, which is exactly why BM25 replaced it as the default.

| Symbol | What it is |
|--------|------------|
| `IDF(T)` | Rarity weight. `log((N - df + 0.5)/(df + 0.5) + 1)` — big for rare terms, near 0 for ubiquitous ones |
| `df` | Document frequency: how many documents contain the term at all |
| `TF(D,T)` | Raw count of the term inside this one document |
| `k1 = 1.2` | Saturation dial. The TF factor can never exceed `k1 + 1 = 2.2`, no matter the count |
| `b = 0.75` | Length-penalty strength. `b=0` ignores length entirely, `b=1` applies it fully |
| `\|D\|/avgdl` | This document's length as a multiple of the corpus average. 2.0 = twice as long |

**Walk one example.** Corpus of `N = 10,000,000` documents, `avgdl = 300` tokens. The term
"database" appears in `df = 500,000` of them, so its rarity weight is fixed for every
document:

```
  IDF = ln((10,000,000 - 500,000 + 0.5) / (500,000 + 0.5) + 1)
      = ln(9,500,000.5 / 500,000.5 + 1)
      = ln(18.99998 + 1) = ln(19.99998) = 2.9957
```

Now hold the document at average length (`|D| = 300`, so the length factor is exactly 1.0)
and vary only how many times "database" appears:

```
  TF      TF factor = tf x 2.2 / (tf + 1.2)      score = IDF x factor
   1              1 x 2.2 / 2.2  = 1.0000              2.9957
   2              2 x 2.2 / 3.2  = 1.3750              4.1191
   3              3 x 2.2 / 4.2  = 1.5714              4.7076
   5              5 x 2.2 / 6.2  = 1.7742              5.3150
  10             10 x 2.2 /11.2  = 1.9643              5.8845
  20             20 x 2.2 /21.2  = 2.0755              6.2176
 100            100 x 2.2/101.2  = 2.1739              6.5125

  1 -> 2 occurrences : +1.12 score
 20 -> 100 occurrences: +0.29 score
```

That is the saturation curve doing its job. The second mention of "database" is worth almost
four times as much as mentions 21 through 100 combined, and the factor is
mathematically pinned below `k1 + 1 = 2.2` forever. Keyword stuffing cannot buy rank.

Now fix `TF = 5` and vary only document length:

```
  |D|    |D|/avgdl   1 - b + b x ratio    score
   100      0.33          0.50            5.8845
   300      1.00          1.00            5.3150
   900      3.00          2.50            4.1191
  1200      4.00          3.25            3.7026
```

A 1200-token document mentioning "database" 5 times scores below a 100-token one mentioning
it 5 times — 3.70 vs 5.88 — because 5-in-100 is a document *about* databases while 5-in-1200
is a passing reference. This is the term interviewers ask about: set `b = 0` and both score
5.3150, which is why `b=0` is recommended above for short fields like product names where
length carries no signal.

**Why IDF dominates everything else.** Compare a common and a rare term, each appearing
once in an average-length document:

```
  "database", df = 500,000  ->  IDF = 2.9957  ->  score 2.9957
  a product code, df = 200  ->  IDF = 10.8173 ->  score 10.8173   (3.61x higher)
```

One hit on a term that only 200 documents contain outranks 100 hits on a term half a million
documents contain (10.82 vs 6.51). The `+0.5` terms are smoothing, keeping the ratio finite
when `df = 0`; the trailing `+ 1` inside the log is what keeps IDF non-negative for terms
present in more than half the corpus, which the original BM25 formulation allowed to go
negative and score matches *worse* than non-matches.

---

## 4. Types / Architectures / Strategies

### Elasticsearch/OpenSearch Architecture

```
Cluster:
  Master-eligible nodes: manage cluster state (index creation, shard allocation)
  Data nodes: store data, execute searches
  Coordinating nodes: route requests, aggregate results

Index: a logical namespace
  Primary shard: basic unit of data and scale (default 1)
  Replica shard: copy of primary for HA and read scale

Shard sizing:
  Recommended shard size: 10-50GB, and under 200M documents
  Hard Lucene limit: ~2.1 billion documents per shard
  Heap: no fixed shards-per-GB ratio; each mapped field costs heap per segment
  cluster.max_shards_per_node = 1000 (non-frozen) is a hard limit:
    index creation fails past 1000 x non-frozen data nodes

Routing:
  routing_factor = index.number_of_routing_shards / index.number_of_shards
  shard = (Murmur3(_routing) % number_of_routing_shards) / routing_factor
  → collapses to hash(_id) % shards when routing_shards == shards
  → _split (multiples) and _shrink (factors) change the primary count with no
    reindex, bounded by number_of_routing_shards, which is creation-only
  → Only a mapping type change genuinely needs create-new-index + reindex
```

**Stated plainly.** "Shard count is not a performance dial you tune later — it is a
divisor fixed at index creation, chosen so every piece lands in the 10-50GB band where
Lucene is happiest."

The routing line is the reason it is permanent. `hash(id) % shards` sends a document to a
shard determined by the shard *count*; change the count and every existing document's hash
now points somewhere else — so the only ways forward are a `_split` or `_shrink` within the
routing-shard budget fixed at creation, or a full reindex. See
[Elasticsearch Internals](../elasticsearch_internals/elasticsearch_internals.md) for the
routing-factor arithmetic.

| Symbol | What it is |
|--------|------------|
| `number_of_shards` | Primary shards. The divisor in routing. Changes only through `_split`, `_shrink` or a reindex |
| `target_shard_size_GB` | Your chosen point in the 10-50GB band. 40GB is a common default |
| `ceil(total_GB / target_GB)` | The sizing rule — round up, because a partial shard still needs a whole one |
| `number_of_replicas` | Copies of each primary. Multiplies both storage and read capacity |
| `hash(document_id) % shards` | Routing. Deterministic, uniform, and count-dependent |

**Walk one example.** A log index projected to hold 1.2 TB, targeting 40GB shards, on a
4-node data tier:

```
  primaries : ceil(1200 GB / 40 GB)             = 30 shards
  per shard : 1200 / 30                         = 40 GB      (inside the 10-50GB band)
  replicas=1: 30 primaries + 30 replicas        = 60 shards total
  storage   : 1.2 TB x 2                        = 2.4 TB on disk
  routing   : shard = hash(doc_id) % 30         -> a fixed 1-of-30 choice
  shard cap : 4 nodes x 1000 max_shards_per_node = 4000 open shards cluster-wide
```

60 shards sits far under the 4000-shard limit, so this cluster has room for many more
indices. Contrast the over-sharding war story in Section 10: 50 shards for 500MB
is `500 / 50 = 10 MB` each — 4000x below the 40GB target here. The correct answer there is
`ceil(0.5 GB / 40 GB) = 1` shard, and the cluster paid coordination overhead on 49
unnecessary ones.

**Why `ceil` and not rounding.** `1200 / 50 = 24` exactly, but `1250 / 50 = 25` and
`1201 / 50 = 24.02`. Rounding down leaves 24 shards holding 50.04 GB each — over the band's
ceiling on day one, and shards only grow. Rounding up costs one slightly-underfull shard and
buys headroom for the drift that always happens. Size for where the index will be in a year,
because the divisor cannot be changed once documents exist.

### Index Lifecycle Management (ILM)

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> Hot
    Hot --> Warm: rollover, then min_age 7d<br/>force merge, shrink
    Warm --> Cold: min_age 30d<br/>full copy, snapshot in S3
    Cold --> Frozen: min_age 60d<br/>partial snapshot in S3
    Frozen --> Deleted: min_age 90d
    Deleted --> [*]

    class Hot train
    class Warm base
    class Cold frozen
    class Frozen frozen
    class Deleted lossN
```

Each transition fires automatically off an age or size threshold — the index rolls from expensive NVMe (hot) down to object storage (frozen) and finally deletion with no manual intervention once the policy below is attached.

```
Hot tier: NVMe SSDs, active writes and reads
  Rollover: when any max_ condition is met (max_primary_shard_size=50GB, max_age=7d)
  A data stream rolls over by itself; a plain index needs index.lifecycle.rollover_alias

Warm tier: SSDs, searchable but no new writes
  Force merge: reduce segments, compress (best_compression codec)
  Shrink: reduce shard count to save resources

Cold tier: cheaper storage, searchable but slower
  Mount as a full-copy searchable snapshot, with no replicas. The snapshot in object
  storage is the redundancy, so a lost node costs a restore and no data

Frozen tier: object storage (S3, GCS)
  Index cached in local cache on access, unloaded after

Delete: based on age or size policy

ILM configuration:
PUT _ilm/policy/logs_policy {
  "policy": {
    "phases": {
      "hot":  { "actions": { "rollover": { "max_primary_shard_size": "50gb", "max_age": "7d" } } },
      "warm": { "min_age": "7d", "actions": { "forcemerge": { "max_num_segments": 1 } } },
      "cold": { "min_age": "30d",
                "actions": { "searchable_snapshot": { "snapshot_repository": "s3-repo" } } },
      "frozen": { "min_age": "60d",
                  "actions": { "searchable_snapshot": { "snapshot_repository": "s3-repo" } } },
      "delete": { "min_age": "90d", "actions": { "delete": {} } }
    }
  }
}
```

### Query Types: Filter vs Query Context

```json
{
  "query": {
    "bool": {
      "must": [
        { "match": { "title": "database indexing" } }
      ],
      "filter": [
        { "term":  { "status": "published" } },
        { "range": { "published_at": { "gte": "2024-01-01" } } }
      ]
    }
  }
}
```

Key distinction:
- **Query context** (must/should): calculates relevance score. Slower (BM25 computation).
- **Filter context** (filter/must_not): binary yes/no match. Faster, cached. No score computation.

Always put non-relevance predicates (date ranges, term filters, status) in `filter` context — they're cached and faster than query context.

### Aggregations

```json
{
  "aggs": {
    "by_category": {
      "terms": { "field": "category.keyword", "size": 10 },
      "aggs": {
        "avg_price": { "avg": { "field": "price" } },
        "monthly_revenue": {
          "date_histogram": {
            "field": "created_at",
            "calendar_interval": "month"
          },
          "aggs": {
            "total": { "sum": { "field": "revenue" } }
          }
        }
      }
    },
    "unique_users": {
      "cardinality": {
        "field": "user_id",
        "precision_threshold": 40000
      }
    }
  }
}
```

Aggregation types:
- `terms`: bucket documents by field value (equivalent to GROUP BY)
- `date_histogram`: time-based bucketing
- `cardinality`: HyperLogLog++ distinct count — `precision_threshold` defaults to 3000 (1-2% error at 100k distinct); the maximum 40000 gives ~0.4% error at 1M distinct, costing ~320 KB per shard per aggregation
- `percentiles`: p50, p95, p99 percentile computation
- `nested`/`reverse_nested`: aggregations on nested objects

---

## 5. Architecture Diagrams

**ELASTICSEARCH CLUSTER**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    CLIENT(["Client"]) --> COORD("Coordinating node<br/>receives, routes")
    COORD -->|"partial query"| P1("Shard 0<br/>Primary 1<br/>or Replica 1")
    COORD -->|"partial query"| P2("Shard 1<br/>Primary 2<br/>or Replica 2")
    COORD -->|"partial query"| P3("Shard 2<br/>Primary 3<br/>or Replica 3")
    P1 --> MERGE(("merge<br/>+ rank"))
    P2 --> MERGE
    P3 --> MERGE
    MERGE --> RESULT(["Top-N results"])

    class CLIENT io
    class COORD mathOp
    class P1,P2,P3 train
    class MERGE mathOp
    class RESULT io
```

The coordinating node fans a partial query out to one copy of each shard (primary or replica), then merges and ranks the partial result sets before returning the top-N to the client.

**NEAR-REAL-TIME (NRT) INDEXING**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    DOC(["Document<br/>indexed"]) --> MEM("Indexing buffer<br/>+ translog fsync")
    MEM -->|"refresh<br/>default 1s"| DISK("Segment in page cache<br/>searchable")
    DISK -->|"flush<br/>Lucene commit"| DUR("Segments fsynced<br/>translog trimmed")
    DUR -->|"merge"| MRG("Segments merged<br/>fewer, larger")

    class DOC io
    class MEM req
    class DISK train
    class DUR base
    class MRG frozen
```

Each acknowledged write is already durable, because the translog is fsynced per request by default (`index.translog.durability: request`). Refresh (default every 1 second) makes new writes searchable by opening a segment that still sits in the page cache. Flush is a Lucene commit: it fsyncs the segments and trims the translog, and it runs in the background when the translog grows past `index.translog.flush_threshold_size` (default 10 GB). A later merge consolidates the small segments into fewer, larger ones.

<!-- clip searchable-after-refresh -->

---

## 6. How It Works — Detailed Mechanics

### Segment Merging and Force Merge

```
Lucene index = collection of immutable segments
Each refresh creates a new small segment
Over time: many small segments → slow searches (each segment searched separately)
Background merge: Lucene merges small segments into larger ones

Force merge (for read-only indexes):
POST /my-index/_forcemerge?max_num_segments=1
→ Merges ALL segments into ONE large segment
→ Maximum search performance (one segment = one sequential scan)
→ Expensive I/O during merge; should only run on warm/cold tiers
→ NEVER on an index still receiving writes: normal merges skip a segment above
  index.merge.policy.max_merged_segment (default 5gb) until more than
  deletes_pct_allowed (default 20%) of it and of the shard is deleted. Up to then the
  deleted documents keep their disk space, and then one merge rewrites it all

Segment count monitoring:
GET /_cat/indices?v&h=index,segments.count,store.size
```

See [Elasticsearch Internals](../elasticsearch_internals/elasticsearch_internals.md) for
`TieredMergePolicy`, the 5 GB ceiling, and why a force-merged live index holds on to its
deletes for so long.

<!-- clip too-large-to-merge-again -->

### The Deep Pagination Problem

```
Default max_result_window = 10000
GET /products/_search { "from": 9900, "size": 100 }
→ Coordinating node asks ALL shards for their top 10000 results
→ Each shard returns 10000 rows → N shards × 10000 rows collected in memory
→ Coordinator merges N×10000, returns rows 9900-10000
→ For 5 shards: 50,000 documents loaded to find 100

At page 1000 (offset 99900) on 5 shards: 500,000 documents in memory → OOM risk

Fix 1: Search After (cursor-based, like keyset pagination):
GET /products/_search {
  "size": 100,
  "sort": [{"price": "asc"}, {"id": "asc"}],
  "search_after": [29.99, "prod-1234"]
}
→ Returns next 100 docs after {price=29.99, id="prod-1234"}
→ O(log n) per page, no offset accumulation

Fix 2: Point-in-time (PIT) + Search After — the answer for bulk export too:
POST /products/_pit?keep_alive=1m
GET /products/_search { "pit": { "id": "..." }, "search_after": [...] }
→ Consistent snapshot pinned by the PIT id + cursor pagination
→ Sort by {"_shard_doc": "asc"} for the cheapest full-index walk
→ DELETE /_pit when done, so the pinned segments can be merged away
```

```mermaid
xychart-beta
    title "Deep Pagination: Documents Loaded Into Coordinator Memory (5 shards)"
    x-axis ["Page 100 (offset 9,900)", "Page 1,000 (offset 99,900)"]
    y-axis "Documents loaded" 0 --> 500000
    bar [50000, 500000]
```

Coordinator memory scales with `(from + size) × shard count`, not with the 100 rows actually requested — a 10x deeper page loads 10x more documents (50,000 to 500,000) just to return the same page size, which is why `max_result_window` caps `from + size` at 10,000 by default.

**Put simply.** "To return rows 9,900-10,000 the coordinator must first collect the top
10,000 from every shard, because no shard can know whether its 7,000th-best row is the
global 9,900th."

<!-- clip each-shard-sends-its-full-top -->

The cost is driven entirely by `from + size`, never by `size`. A user asking for 100 results
on page 100 triggers exactly as much work as one asking for 10,000 results on page 1.

| Symbol | What it is |
|--------|------------|
| `from` | Rows to skip. The offset — and the whole problem |
| `size` | Rows actually returned to the caller. Almost irrelevant to cost |
| shard count | Every primary shard must contribute its own top `from + size` |
| `(from + size) x shards` | Documents materialised in coordinator heap for one request |
| `max_result_window` | Hard cap on `from + size`, default 10,000. Guards the heap, not the shard |
| `search_after` | Cursor: "resume after this exact sort key". No offset, so no accumulation |

**Walk one example.** Same query on a 5-shard and a 30-shard index, `size = 100` throughout:

```
  page      from      5 shards            30 shards
     1         0     100 x  5 =     500   100 x 30 =      3,000
    10       900   1,000 x  5 =   5,000 1,000 x 30 =     30,000
   100     9,900  10,000 x  5 =  50,000 10,000 x 30 =    300,000
 1,000    99,900 100,000 x  5 = 500,000     ^ blocked by max_result_window

  Same 100 rows returned in every cell.
```

Two lessons live in that grid. First, the horizontal read: adding shards for write
throughput multiplies deep-pagination cost by the same factor — 30 shards at page 100 loads
300,000 documents to return 100. Second, the vertical read: page 1,000 loads 500,000
documents on just 5 shards, the OOM risk the text above names, which is precisely what
`max_result_window` exists to stop.

**Why `search_after` escapes the trap.** It replaces "skip 99,900 rows" with "start after
sort key `[29.99, prod-1234]`" — a value each shard can seek to directly in its sorted index,
so every shard returns exactly `size` rows and the coordinator merges `100 x shards`
regardless of depth. The cost of page 1,000 becomes identical to page 1. The tradeoff is
that you can only move forward one page at a time, which is why it powers infinite scroll
but cannot implement a "jump to page 1,000" control.

### Zero-Downtime Index Mapping Changes

```
Elasticsearch mappings are mostly immutable after creation.
You cannot change a field's type (e.g., text → keyword) without reindexing.

Zero-downtime alias pattern:
1. Create new index with correct mapping:
   PUT /products_v2 { "mappings": { ... new mapping ... } }

2. From now on, send every write to both indexes. The copy below reads products_v1
   as it was at the start, so a write that goes only to products_v1 is missing after the swap.

3. Copy the old documents, but do not replace a newer one that a write put there:
   POST /_reindex { "conflicts": "proceed", "source": { "index": "products_v1" },
                    "dest": { "index": "products_v2", "op_type": "create" } }
   A document deleted during the copy can come back, so repeat those deletes at the end.

4. Add alias pointing to new index:
   POST /_aliases { "actions": [
     { "add": { "index": "products_v2", "alias": "products", "is_write_index": true } },
     { "remove": { "index": "products_v1", "alias": "products" } }
   ]}
   → Atomic alias swap: no downtime

5. Stop writing to products_v1, then delete it:
   DELETE /products_v1

Application always queries "products" alias, not the versioned index.
```

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    APP(["Application<br/>queries alias only"]) --> ALIAS("products<br/>alias")
    ALIAS -.->|"points to<br/>before swap"| V1("products_v1<br/>old mapping")
    V1 -->|"Reindex API<br/>old documents"| V2("products_v2<br/>new mapping")
    APP -->|"writes to both<br/>during the copy"| V2
    V2 --> SWAP{"Atomic swap:<br/>add v2, remove v1"}
    SWAP -.->|"points to<br/>after swap"| ALIAS
    SWAP --> DEL("Delete<br/>products_v1")

    class APP io
    class ALIAS base
    class V1 frozen
    class V2 train
    class SWAP mathOp
    class DEL mathOp
```

The application only ever queries the `products` alias. Its writes go to both indexes while the copy runs; a single `_aliases` call adds it to `products_v2` and removes it from `products_v1` atomically, so there is no instant where the alias resolves to nothing — that indirection is what makes the reindex invisible to callers.

---

## 7. Real-World Examples

- **Log analytics (ELK Stack)**: Filebeat collects logs → Logstash parses → Elasticsearch indexes → Kibana visualizes. ILM manages retention.
- **E-commerce search**: Products indexed in Elasticsearch with full-text (match on title/description), term filters (category, brand), range filters (price), and faceted aggregations.
- **GitHub code search**: GitHub ran code search on Elasticsearch, then replaced it in 2023 with Blackbird, a custom Rust engine built on n-gram indexes. Code needs exact substring and regex matches, which a word-level analyzer does not give.
- **Airbnb listing search**: Elasticsearch for full-text (neighborhood descriptions), combined with geospatial filters (geo_shape, geo_distance) for location-based search.

---

## 8. Tradeoffs

| Feature | Elasticsearch | PostgreSQL Full-Text | Solr |
|---------|--------------|---------------------|------|
| Relevance ranking | Excellent (BM25, LTR, ELSER, RRF) | Good (tsvector + rank_cd) | Excellent (BM25, function queries, LTR) |
| Scale | Excellent (horizontal) | Limited (vertical) | Excellent (horizontal) |
| Real-time indexing | NRT (1s refresh) | Immediate | NRT (~1s) |
| Complex aggregations | Excellent | Limited | Excellent |
| Faceted navigation | Excellent | Complex | Excellent |
| ACID compliance | None | Full | None |
| Operational complexity | High | Low | High |

---

## 9. When to Use / When NOT to Use

**Use Elasticsearch/OpenSearch when**:
- Full-text search with relevance ranking
- Log analytics and monitoring (ELK/OpenSearch stack)
- Faceted navigation (e-commerce, job boards)
- Geospatial search
- Large-scale aggregations on unstructured data

**Do not use as a primary database when**:
- ACID transactions required
- It would hold the only copy of the data. An acknowledged write is durable, but there are no transactions across documents, and a mapping change needs a full reindex from a source
- Complex relational queries needed
- Real-time writes with immediate read-after-write consistency

---

## 10. Common Pitfalls

**Pitfall 1: Too many shards (over-sharding)**
A team created an index with 50 primary shards for a 500MB dataset. Each shard has overhead: heap for its segments and mapped fields, file handles, an entry in cluster state, and one search task per shard on every query. 50 shards for 500MB = each shard is 10MB — far below the recommended 10-50GB. Cluster performance degraded due to coordination overhead. Fix: 1-2 shards for this dataset size. Rule: `number_of_shards = ceil(total_size_GB / target_shard_size_GB)`.

**Pitfall 2: Using keyword field for full-text and vice versa**
```json
-- Broken: querying a text field for exact match (aggregation will fail)
{ "aggs": { "by_status": { "terms": { "field": "status" } } } }
-- status is mapped as "text" (analyzed) → terms aggregation on analyzed field = incorrect

-- Fix: use keyword field for aggregations and exact matches
{ "mappings": {
  "properties": {
    "status": { "type": "keyword" },  -- Exact match, aggregation-friendly
    "description": { "type": "text", "fields": { "keyword": { "type": "keyword", "ignore_above": 256 } } }
    -- Multi-field: text for search, keyword for aggregation
  }
}}
```

**Pitfall 3: Not using filter context for non-scoring predicates**
A team put all predicates in `must` (query context). Every query computed BM25 scores for all documents matching date range and status filters, even though only the text match needed scoring. Switching status and date filters to `filter` context: 40% query speedup (filter results are cached, no BM25 computation).

**Pitfall 4: Mapping explosion from dynamic mapping**
An application indexed user-provided JSON without specifying mappings. Dynamic mapping created a new field for every unique key in JSON. After 3 months: 100,000 mapped fields. Elasticsearch cluster entered a "mapping explosion" state — cluster state became multi-GB, cluster stability issues. Fix: `dynamic: strict` (reject unmapped fields) or `dynamic: false` (ignore unmapped fields). Explicitly map expected fields.

**Pitfall 5: Missing index refresh awareness**
An application indexed a document, then immediately queried for it — returned no results. The document existed in the translog but hadn't been refreshed into a searchable segment yet (default refresh = 1 second). Fix: (1) Call `POST /index/_refresh` after indexing for immediate visibility (high overhead, only for testing). (2) Use the `refresh=true` parameter on index API (sync refresh, high cost). (3) Design the application to not expect immediate read-after-write from Elasticsearch — use a different source of truth (PostgreSQL) for immediate lookups.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| Kibana / OpenSearch Dashboards | Visualization, index management, ILM |
| `_cat/indices` | Quick cluster status |
| `_cat/shards` | Shard allocation, state |
| `_cluster/health` | Cluster health (green/yellow/red) |
| Profile API | Query execution profiling |
| `explain` API | Why a document scored the way it did |
| Logstash | Log processing pipeline |
| Filebeat | Log shipping agent |
| Fluent Bit | Lightweight log forwarder |
| Amazon OpenSearch Service | Managed OpenSearch on AWS |
| Elastic Cloud | Managed Elasticsearch |

---

## 12. Interview Questions with Answers

**Q: How does BM25 scoring work and when would you customize it?**
**Short:** BM25 combines term rarity, saturating term frequency, and field length normalization into a relevance score.

BM25 scores a document based on: (1) IDF (Inverse Document Frequency): rare terms across the corpus score higher — "database" in a corpus mostly about cooking is more distinctive than in a database technology corpus. (2) TF (Term Frequency) with saturation: more occurrences raise the score but with diminishing returns (controlled by k1=1.2). (3) Field length normalization (controlled by b=0.75): shorter documents get a boost for the same term frequency as longer documents. Customization scenarios: product title search — disable length normalization (b=0) since all titles are short; product catalog where recency matters — add a `function_score` to boost recent products; domain-specific vocabulary — add synonym expansion or custom analyzers before indexing.

**Q: What is the deep pagination problem in Elasticsearch and how do you solve it?**
**Short:** search_after cursor pagination replaces from+size, which loads every skipped document into coordinator memory.

Deep pagination with `from + size`: the coordinating node requests `from + size` results from all shards, merges them, and returns the requested page. At offset 100,000 with 10 shards: each shard returns 100,010 documents → 1,000,100 documents loaded in coordinator memory to return 10. Memory exhaustion and extreme latency at deep offsets. max_result_window defaults to 10,000 — attempts beyond this fail. Solutions: (1) `search_after` with a sort key (preferred): cursor-based pagination — include the sort values of the last returned document as the `search_after` parameter. O(log n) per page, no memory accumulation. (2) Point-in-time (PIT) + `search_after`: consistent snapshot for pagination — new documents don't appear mid-pagination, and this is also the supported way to export millions of documents. Sorting on `_shard_doc` makes that walk cheapest, and `DELETE /_pit` afterwards releases the pinned segments so merging can resume.

**Q: How do you change a field mapping without downtime using aliases?**
**Short:** Reindex into a new index with the corrected mapping, then atomically swap the alias to point at it.

Elasticsearch field mappings are immutable for most type changes. Zero-downtime approach: (1) Create a new index with the correct mapping. (2) Use the Reindex API to copy data from old to new index (can take hours for large indexes — run in background). (3) Before the copy starts, begin to write each change to both indexes (dual-write), and copy with `op_type: create` so that an old document never replaces a newer one. (4) After reindex is complete, perform an atomic alias swap: `POST /_aliases` with one action removing the alias from the old index and adding it to the new index simultaneously. (5) Delete the old index. The alias (not the versioned index name) should be used by all application code — this enables seamless index version changes.

**Q: What is a Lucene segment and why does force merge improve search performance?**
**Short:** Force merge collapses many small immutable Lucene segments into one, cutting per-segment search overhead.

A Lucene segment is an immutable mini-index: a set of files containing the term dictionary, postings, stored fields, doc values and norms for one "snapshot" of data. Each Elasticsearch refresh (default 1 second) creates a new segment. Over time: hundreds of small segments. Search: each segment must be searched separately, results merged → O(segments) overhead. Force merge (`POST /index/_forcemerge?max_num_segments=1`): merges all segments into one. After: search scans one segment = maximum efficiency. Only applies to read-only indexes (warm/cold tier) — writing to a force-merged index immediately creates new segments.

**Q: Explain the near-real-time (NRT) search mechanism in Elasticsearch.**
**Short:** Refresh makes new documents searchable about every second, the per-request translog fsync makes them durable, and flush commits segments.

NRT involves two operations: refresh and flush. Refresh (default every 1 second): Lucene "opens" a new segment reader on any new segments that have been written to the in-memory buffer. After refresh, new documents are searchable. Refresh does NOT fsync to disk — the data exists in Lucene's buffer and OS page cache. Durability comes from the translog, which is fsynced before each write is acknowledged (`index.translog.durability: request`, the default), so an acknowledged document survives a process crash even before any flush. Flush is a Lucene commit: it fsyncs the segments to disk and starts a new translog generation, so the old translog can be trimmed. It runs in the background when the translog passes `index.translog.flush_threshold_size` (default 10 GB). Translog: all operations since the last flush are in the translog. On crash recovery: Elasticsearch replays the translog to reconstruct any unflushed operations.

**Q: How do Elasticsearch aggregations differ from SQL GROUP BY?**
**Short:** Elasticsearch aggregations are often approximate on high-cardinality fields, unlike SQL's exact GROUP BY.

Elasticsearch aggregations are approximate for high-cardinality fields by default: the `terms` aggregation uses a distributed approximate count (each shard returns its top-N, coordinator merges), which can miss low-frequency terms that appear across many shards. SQL GROUP BY is exact. Elasticsearch `cardinality` aggregation uses HyperLogLog++: near-exact below `precision_threshold` (default 3000), with a small percentage error above it. SQL `COUNT(DISTINCT)` is exact but slow. Elasticsearch aggregations run on doc values (columnar on-disk format) — very efficient for analytics. SQL aggregations use B+tree index or sequential scan. For aggregations requiring exact counts on high-cardinality fields, Elasticsearch's `shard_size` parameter increases per-shard candidate set at cost of memory and latency.

**Q: What is the difference between match and term queries in Elasticsearch?**
**Short:** term matches exact unanalyzed values; match applies the indexing analyzer for full-text relevance scoring.

`term` query: exact match, no analysis applied. Used for keyword fields, IDs, booleans. `{"term": {"status": "published"}}` matches documents where status field is exactly "published". `match` query: full-text match, applies the same analyzer used during indexing (tokenization, lowercasing, stemming). `{"match": {"title": "Database Indexing"}}` → analyzed to ["database", "index"] → matches documents containing either term. Use `term` for keyword fields (status, category, user_id) in filter context (fast, cached). Use `match` for text fields (title, description, body) in query context (relevance scored). Common mistake: using `match` on a keyword field and expecting it to ignore case (the field has no analyzer, so `Published` does not match `published` unless the mapping sets a `normalizer`) or `term` on a text field (searching for unstemmed form that doesn't exist in the inverted index).

**Q: What is index lifecycle management (ILM) and how does it reduce costs?**
**Short:** ILM automatically moves aging indices from expensive hot storage down to cheaper warm, cold, and frozen tiers.

ILM automates the movement of indices through phases based on age, size, or document count. Hot phase: active writes on NVMe SSDs (most expensive). Warm phase: after rollover (e.g., after index reaches 50GB or 7 days): move to HDD-backed nodes, force merge to 1 segment (reduce overhead), possibly shrink shard count. Cold phase: after 30 days: mount the index as a searchable snapshot on cheaper storage, with no replicas, because the snapshot in object storage is the second copy. Frozen phase: move index to object storage (S3/GCS), load segments on demand. Delete phase: after 90 days, delete the index. Cost savings example: hot data at $500/TB-month, cold data at $50/TB-month, frozen at $5/TB-month — ILM automatically moves data to cheaper tiers as it ages.

**Q: How does Elasticsearch handle cluster state and shard allocation?**
**Short:** The elected master node owns cluster state and decides shard placement based on capacity and balance.

Cluster state: maintained by the elected master node and replicated to all nodes. Contains: index metadata (mappings, settings), shard routing table (which shard lives on which node). On any cluster change (new index, failed node, shard move): master serializes the change and broadcasts updated cluster state to all nodes. Shard allocation: the master decides which nodes host which shards based on: node capacity, shard count balance, allocation filtering rules, zone awareness settings. Default: shards distributed evenly across all nodes. Zone-aware allocation: replicas placed on different availability zones. `index.routing.allocation.require.zone=us-east-1a` pins an index to specific nodes. Unassigned shards (cluster status YELLOW or RED): can indicate disk full, node offline, or insufficient nodes for the replica count.

**Q: What are doc values and why do they matter for aggregations?**
**Short:** Doc values store field values in a columnar on-disk format, making aggregations fast without loading heap.

Doc values are a columnar on-disk format for field values — all values for field "price" stored sequentially, then all values for "status", etc. This contrasts with the row-oriented stored fields (all fields for document 1, then document 2). For aggregations (`terms`, `avg`, `max`): the aggregation engine reads all values for a specific field in sorted order — doc values enable this with sequential disk reads. Without doc values (fielddata in heap, the old approach): field values must be loaded into heap memory from inverted index — slow and causes OOM on large datasets. Doc values are enabled by default for all non-text fields. Text fields use `fielddata: true` (heap-based, expensive) — avoid; use a `.keyword` sub-field instead for aggregations.

**Q: How do you diagnose why a search query is slow in Elasticsearch?**
**Short:** Use the Profile API, _explain, hot threads, and slow logs to find which phase or shard is slow.

Tools: (1) Profile API: `GET /index/_search { "profile": true, "query": {...} }` — shows time spent in each phase of each shard's query execution (match, score, fetch). (2) `_explain` API: `GET /index/_explain/doc_id { "query": {...} }` — shows why a document matched (or didn't) and how its score was computed. (3) Hot threads API: `GET /_nodes/hot_threads` — shows which threads are consuming CPU across the cluster. (4) Slow log: set `index.search.slowlog.threshold.query.warn: 1s` in index settings — logs all queries taking > 1s. Common causes: missing filter context (scoring when not needed), large `terms` filter (hundreds of values), scripted scoring (Painless scripts per-document), deep pagination, aggregation on high-cardinality field.

**Q: What is the difference between a nested object and a flattened object in Elasticsearch?**
**Short:** Nested mappings preserve field relationships in array objects by storing each object as its own hidden document.

Standard object mapping: sub-document fields are flattened into the parent document's index. `{"author": {"name": "Alice", "city": "NYC"}}` → indexed as `author.name=Alice, author.city=NYC`. Problem: array of objects loses the relationship between fields of the same object: `authors: [{"name":"Alice","city":"NYC"}, {"name":"Bob","city":"LA"}]` → can incorrectly match a query for `author.name=Alice AND author.city=LA`. Nested mapping: each nested object stored as a separate hidden Lucene document, preserving field relationships. Queries use `nested` query type. Tradeoff: nested documents increase index size and query complexity. Flattened field type: stores all subfields in a single field as keywords. It supports `term` queries, `range` queries that compare strings, and `terms` aggregations, but no numeric ranges and no full-text search — useful for dynamic/unknown object structures.

**Q: How do you scale Elasticsearch horizontally and what are the limits?**
**Short:** Scaling adds data nodes and rebalances shards, but the primary count changes only by _split, _shrink or a reindex.

Horizontal scaling: add data nodes. Elasticsearch automatically rebalances shards across new nodes. The primary shard count is set at creation. `_split` can multiply it within the `number_of_routing_shards` budget fixed at creation, and anything else needs a reindex to a new index with more shards. Scaling limits: Elasticsearch cluster health degrades with too many shards. Each shard costs heap for its segments and mapped fields, plus an entry in cluster state. `cluster.max_shards_per_node` (default 1000 non-frozen shards per data node) is a hard limit: index creation fails past it. The old "20 shards per GB of heap" rule no longer applies. Keep heap at or below about 31 GB so the JVM keeps compressed object pointers, and add nodes for more capacity. More nodes allow more shards but each additional shard adds coordination overhead. For very large-scale, cross-cluster search (CCS) federation across multiple clusters provides isolation and avoids single-cluster shard count limits.

**Q: How do you determine the right number of primary shards for a new index, and why does over-sharding hurt?**
**Short:** Size shards to 10-50GB each for the expected mature data volume, since changing the primary count later needs _split, _shrink or a reindex.

The sizing rule is `number_of_shards = ceil(total_size_GB / target_shard_size_GB)`, using the recommended 10-50GB target shard size, so a 500MB dataset needs 1-2 shards, not 50. Each shard carries fixed overhead regardless of how much data it actually holds: heap for segments and mapped fields, cluster-state metadata tracked by the master node, file handles, and one search task per shard on every query. So 50 shards on a 500MB dataset means each shard averages 10MB, far below the useful minimum, paying coordination overhead with no compensating benefit. Because the primary shard count is set at index creation and changes only by `_split` (multiples, within the routing-shard budget), `_shrink` (factors, on a read-only index) or a full reindex into a new index, undersizing is nearly as costly as oversizing: too few shards limits parallelism and caps how large the index can grow before individual shards get unwieldy. Monitor actual shard sizes with `_cat/indices?v&h=index,segments.count,store.size` after data has accumulated, and alert well before crossing 1,000 shards per node, since `cluster.max_shards_per_node` rejects new indices at that point. Size shards for the data volume you expect at maturity, not the volume at index creation time, since resizing later requires a reindex.

**Q: What is the difference between query context and filter context, and why should non-scoring predicates use filter?**
**Short:** Filter context predicates skip scoring and are cacheable, making them faster than the same predicate in query context.

Query context (`must`/`should`) computes a BM25 relevance score for every matching document, while filter context (`filter`/`must_not`) only answers yes-or-no with no score computed at all. Because filter-context results are cacheable — Elasticsearch can reuse the bitset of matching documents across repeated queries with the same filter — a term or range filter in filter context is both faster on first execution and faster on repeat execution, whereas the same predicate in query context recomputes scoring every time. This module's own benchmark shows the effect directly: moving date-range and status filters from `must` into `filter` context produced a 40% query speedup with no change to relevance ranking, since those predicates were never meant to affect the score in the first place. The rule of thumb is that only text predicates whose relevance genuinely matters for ranking, like title and description matches, belong in query context; everything else — status flags, category IDs, date ranges, boolean toggles — belongs in filter context by default. Push every non-relevance predicate into filter context first, and only move something to query context if it genuinely needs to influence the score.

**Q: How do you optimize Elasticsearch for high-throughput bulk indexing?**
**Short:** Disable refresh and replicas during a bulk load, then restore both afterward, for roughly a 10x throughput gain.

Setting `refresh_interval: -1` before a bulk load stops Elasticsearch from creating a new searchable segment every second, a change worth roughly a 10x throughput gain on its own. Reset it back to the normal `1s` once the load completes, since leaving it disabled means new documents stay invisible to search indefinitely. Temporarily set `number_of_replicas: 0` during the load so each document is written once instead of also being copied synchronously to replica shards, then restore the replica count afterward to regain normal HA and read-scale characteristics. Use the `_bulk` API with a batch size tuned to the cluster, typically 5-15MB per request or a few thousand documents, rather than individual index requests that each pay network round-trip and per-request overhead. Skip force-merge during the load itself, since running it concurrently with active writes cancels its own benefit, and only force-merge after the load completes and the index moves to a read-only warm or cold tier.

---

## 13. Best Practices

1. Use filter context for non-scoring predicates (date ranges, status, category) — they're cached and faster.
2. Right-size shards: 10-50GB per shard. Avoid micro-shards (< 1GB) and mega-shards (> 50GB).
3. Use ILM to automatically move data through hot→warm→cold tiers.
4. Always use aliases (not index names) in application code to enable zero-downtime reindexing.
5. Use `search_after` for pagination instead of `from/size` beyond page 10.
6. Force merge read-only indexes (warm/cold tier) to 1 segment for best search performance.
7. Set `refresh_interval: -1` during bulk indexing, then reset to `1s` after completion (10x faster bulk).
8. Use `dynamic: strict` to prevent mapping explosion from user-provided data.
9. Monitor shard count: alert when > 500 shards/node, critical at 1000.
10. Use `keyword` fields for aggregations and sorting, `text` for full-text search — often use both via multi-fields.

---

## 14. Case Study

**Scenario**: A B2B marketplace has 10M product listings. Users search with text queries + faceted filters (category, price range, rating, in-stock). Current solution: PostgreSQL `tsvector` full-text search is too slow (2-3 seconds) and cannot support facets efficiently.

**Elasticsearch solution**:
```json
// Index mapping:
PUT /products {
  "settings": {
    "number_of_shards": 5,
    "number_of_replicas": 1,
    "analysis": {
      "analyzer": {
        "product_analyzer": {
          "type": "custom",
          "tokenizer": "standard",
          "filter": ["lowercase", "asciifolding"]
        },
        "product_search_analyzer": {
          "type": "custom",
          "tokenizer": "standard",
          "filter": ["lowercase", "asciifolding", "product_synonyms"]
        }
      },
      "filter": {
        "product_synonyms": {
          "type": "synonym_graph",
          "synonyms_set": "product-synonyms",  // "notebook, laptop, computer" and so on, PUT _synonyms/product-synonyms
          "updateable": true                   // search time only: a new synonym needs no reindex
        }
      }
    }
  },
  "mappings": {
    "properties": {
      "title":       { "type": "text", "analyzer": "product_analyzer", "search_analyzer": "product_search_analyzer", "fields": {"keyword": {"type": "keyword"}} },
      "description": { "type": "text", "analyzer": "product_analyzer", "search_analyzer": "product_search_analyzer" },
      "category":    { "type": "keyword" },
      "brand":       { "type": "keyword" },
      "price":       { "type": "float" },
      "rating":      { "type": "float" },
      "in_stock":    { "type": "boolean" },
      "created_at":  { "type": "date" }
    }
  }
}

// Search query:
POST /products/_search {
  "query": {
    "bool": {
      "must": [
        { "multi_match": {
          "query": "laptop 16GB RAM",
          "fields": ["title^3", "description"],
          "type": "best_fields"
        }}
      ],
      "filter": [
        { "term": { "category": "Electronics" } },
        { "range": { "price": { "gte": 500, "lte": 2000 } } },
        { "term": { "in_stock": true } }
      ]
    }
  },
  "aggs": {
    "by_brand": { "terms": { "field": "brand", "size": 20 } },
    "price_range": { "histogram": { "field": "price", "interval": 100 } },
    "avg_rating": { "avg": { "field": "rating" } }
  },
  "sort": [{"_score": "desc"}, {"rating": "desc"}],
  "size": 20,
  "from": 0
}
```

**CDC sync from PostgreSQL to Elasticsearch**:
- Debezium PostgreSQL connector tails WAL changes
- Kafka topic receives product change events
- Kafka Connect Elasticsearch sink connector writes to ES
- Lag: 1-3 seconds for new products/updates to appear in search

**Result**: Search latency: 30ms p50, 80ms p99 (vs 2-3s on PostgreSQL). Facet aggregations included in same query. Synonym expansion (laptop = notebook) improved recall by 15%. No ILM and no force merge: CDC updates `products` all the time, and ILM moves whole indexes, not old rows inside one. Listings older than 12 months are deleted from the index and stay in PostgreSQL.
