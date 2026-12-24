# Design a Visual Search System (Shop the Look, Camera Search, Similar Products)

## Intuition

> "A user points a phone at a lamp in a friend's living room and expects to buy it in three taps. The system must find that lamp among two billion catalog photos taken in a studio, under different light, from a different angle, and show it once, not forty times."

**Key insight:** Visual search is nearest-neighbor retrieval in an embedding space, and almost every hard problem lives in the space, not in the index. The query photo and the catalog photo of the same product look different (the **domain gap**: street light, clutter and angle against a white studio background), so an embedding trained only for classification puts them far apart. The fix is metric learning on matched pairs, so the model learns what "same product" means. Three engineering facts follow from the embedding view. The index must be compressed (two billion float vectors do not fit in memory), which costs recall that a re-rank step buys back. Filters (in stock, ships to the user, the detected category) must run inside the scan, or a selective filter empties the result page. And every embedding model change invalidates the whole index, because vectors from two models live in different spaces.

Mental model: four stages. **Detect** the object in the query photo and crop it, because a photo of a room holds many products. **Embed** the crop with the same model that embedded the catalog. **Retrieve** the nearest catalog images from a compressed ANN index with the filters applied, then re-rank the shortlist with exact vectors and metadata. **Group** the results to one slot per product, because one product often has dozens of listings from different sellers.

Why this system exists: camera search is a direct path from intent to purchase. Pinterest reported over 600 million visual searches per month in 2019. Google reported in February 2025 that Lens handles more than 20 billion visual searches a month, and in October 2024 that about 20% of Lens searches are shopping related. Alibaba's Pailitao reported over 17 million daily active users on average in 2017. This case study is asked at Pinterest, Amazon, Google, Meta, eBay, Alibaba and Shopify for senior and staff ML roles.

This study is distinct from two neighbors:
- [Image Classification Pipeline](design_image_classification_pipeline.md) assigns labels from a fixed set. Visual search ranks millions of open-ended items by similarity, and a new product needs no retraining.
- [Semantic Search Engine](design_semantic_search_engine.md) runs dense retrieval on text. The index mechanics are the same; the query here is a photo with a domain gap, and the result must collapse to products.

Four shared primitives carry most of the risk, and each has a cross-cutting reference: embedding versions and the catalog feature pipeline ([Feature Store and Point-in-Time Correctness](cross_cutting/feature_store_and_point_in_time_correctness.md)), the similarity threshold for near-duplicate grouping ([Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md)), online tests on engagement and purchase ([Experimentation and Online Evaluation](cross_cutting/experimentation_and_online_evaluation.md)), and drift in query photos as phones, seasons and catalogs change ([Drift Monitoring and Retraining](cross_cutting/drift_monitoring_and_retraining.md)).

**Vocabulary used throughout:**

| Term | Meaning in this study |
|---|---|
| Query image | The user's photo or screenshot; often cluttered, poorly lit, with several objects |
| Catalog image | A seller's product photo; usually clean, centered, on a plain background |
| Domain gap | The visual difference between query and catalog photos of the same product (§4.2) |
| Embedding | A unit vector from the image model; cosine similarity between two vectors measures visual match |
| IVF-PQ | An ANN index: an inverted file of coarse clusters (IVF) with product-quantized codes (PQ) (§4.3) |
| nprobe | How many IVF clusters a query scans; the main recall versus latency setting |
| Re-rank | Re-scoring the ANN shortlist with exact vectors and metadata |
| Product group | All listings that show the same product, grouped by near-duplicate matching (§4.5) |
| Model version | The embedding model that produced a vector; vectors from two versions cannot be compared (§4.6) |

---

## 1. Requirements Clarification

**Functional requirements:**
- Accept a query image (camera photo, screenshot, or a crop inside an existing image) and return visually similar catalog products.
- Detect objects in the query and let the user choose one; default to the most prominent.
- Apply filters: in stock, ships to the user's region, price band, and the category detected for the crop.
- Group listings of the same product and show each product once, with the best offer.
- Make a new listing searchable within minutes of upload, using its image alone (cold start).
- Support "more like this" from a product page, which is the same retrieval with a catalog image as the query.

**Non-functional requirements:**
- Latency p99 under 400 ms end to end, including upload from the phone; under 150 ms server-side for detection, embedding, retrieval and re-rank.
- Catalog: 2B images (sized in §2), with 20M new images per day.
- Throughput: 2,000 queries/s at peak.
- Freshness: a new listing searchable within 15 minutes; a sold-out item hidden within 5 minutes.
- Safety: no results for prohibited items; query photos of people are not used to search for people.

**Clarify these with the interviewer (they change the design):**
- Exact product or similar style? "Find this exact lamp" needs instance-level matching; "find lamps like this" tolerates category-level similarity. This decides the training labels and the grouping threshold.
- Which verticals? Fashion and furniture have strong domain gaps and many variants; books and electronics are easier because packaging is distinctive and text helps.
- Is there click and purchase data from an existing visual search? It becomes the main source of training pairs.
- Is text available with the query (a typed refinement such as "in blue")? That moves the design toward a joint image-text embedding.

**Out of scope:** image upload and storage, the product catalog service, the ads auction for sponsored results, and moderation of seller images (we consume its labels).

---

## 2. Scale Estimation

**Catalog (assumptions for this exercise):**
- 500M active products x about 4 images each = **2B catalog images**.
- 20M new images per day from new listings and updates, about 230/s on average.
- Deletes and stock changes: about 50M per day, about 600/s; these change filters, not vectors.

**Embeddings and index:**
- 256-dim float32 embeddings: 2B x 256 x 4 B = **2 TB**. Too large for RAM on a serving fleet.
- IVF-PQ with 32-byte codes plus an 8-byte id: 2B x 40 B = **80 GB**, sharded across 8 to 16 machines and replicated.
- Full-precision vectors for re-rank: kept in a key-value store or on local SSD, read only for the shortlist (500 per query).

**Query path:**
- 2,000 queries/s peak. Each runs detection (one forward pass), embedding (one forward pass per selected crop), an ANN search across all index shards, and a re-rank of 500 candidates.
- GPU inference: a detector plus a ViT-B or ResNet-50-class embedder at about 5 ms per pass each, in small batches. At 2,000 queries/s with about 1.3 crops each, 23 GPUs are busy; plan 32 (§10).
- ANN: each query fans out to every shard. With 16 shards that is 32,000 shard-queries/s; at about 2 ms CPU each, about 64 cores busy, so plan about 200 cores with headroom.
- Re-rank: 2,000 x 500 vectors x 1 KB = 1 GB/s of vector reads, which favors local SSD or an in-memory cache for the head of the catalog.

**Server-side latency budget (p99, 150 ms):**

| Stage | Budget | Note |
|---|---|---|
| Decode and resize | 10 ms | On CPU next to the GPU host |
| Detection | 25 ms | Batched on GPU; Pailitao reports 20 ms for its detection branch |
| Embedding | 20 ms | One crop, batched |
| ANN fan-out and merge | 40 ms | Slowest of 16 shards sets the time |
| Re-rank with exact vectors | 25 ms | 500 vector reads from local NVMe |
| Grouping, filters, response | 15 ms | In memory |
| Slack | 15 ms | Retries and GC pauses |

**Ingestion and re-embedding:**
- New images: 230/s average on about 1 GPU, more with bursts; plan 4 GPUs.
- Full re-embedding for a model change: 2B images at about 1,000 images/s per GPU = 2M GPU-seconds, about **556 GPU-hours**: 100 GPUs for about 6 hours, plus index training and build. This number decides how often the embedding model can change (§4.6).

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    q(["Query photo"])
    det("Detector<br/>crops + category")
    emb("Embedder v7<br/>256-d unit vector")
    filt("Filter set<br/>stock · region · category")
    ann("IVF-PQ shards<br/>shortlist 500")
    rr("Re-rank<br/>exact cosine + metadata")
    grp("Group by product<br/>best offer per group")
    out(["Top 20 products"])

    q --> det --> emb --> ann
    filt --> ann
    ann --> rr --> grp --> out

    class q io
    class det,emb frozen
    class filt base
    class ann req
    class rr mathOp
    class grp train
    class out io
```

Query path: the detector finds objects and predicts a category for each crop. The embedder maps the chosen crop to a unit vector. The ANN index scans only rows that pass the filter set and returns a shortlist of 500. The re-rank step re-scores the shortlist with full-precision vectors and metadata, and the grouping step keeps one listing per product.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    up(["New listing image"])
    kafka@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>listing events", pos: "b", h: 44 }
    gpu("GPU embed<br/>micro-batches")
    vec("Vector store<br/>id, version, vector")
    delta("Delta index<br/>last 24 h")
    main("Main index<br/>rebuilt daily")
    dup("Near-duplicate<br/>grouping")
    logs("Click + purchase logs")
    tr("Retrain embedder<br/>pairs + hard negatives")

    up --> kafka --> gpu --> vec
    vec --> delta
    vec --> main
    vec --> dup
    logs --> tr -.->|"new version"| gpu

    class up io
    class gpu frozen
    class vec,main base
    class delta req
    class dup mathOp
    class logs io
    class tr train
```

Ingestion path: a new listing image is embedded within seconds in a micro-batch, written to the vector store with its model version, and added to a small delta index that serves alongside the main index until the daily rebuild absorbs it. Near-duplicate grouping assigns the image to a product group. Click and purchase logs produce training pairs for the next embedder version, which triggers a full re-embedding.

```mermaid
sequenceDiagram
    participant U as App
    participant G as Gateway
    participant M as GPU models
    participant A as ANN shards
    participant R as Re-rank
    U->>G: photo (resized on device to 640 px)
    G->>M: detect objects
    M-->>G: 3 crops, lamp 0.91 selected
    G->>M: embed crop with v7
    M-->>G: 256-d unit vector, version v7
    G->>A: search 16 shards, nprobe 64, filter set
    A-->>G: 500 candidates
    G->>R: exact cosine + metadata features
    R-->>G: ranked, grouped top 20
    G-->>U: results
```

**Component inventory:**
- Detector: finds objects and predicts a coarse category per crop; runs on GPU.
- Embedder: produces 256-dim unit vectors for queries and catalog images; one model version serves at a time per index.
- ANN index: IVF-PQ shards for the main catalog plus a delta index for recent additions, with ID-based filtering.
- Vector store: full-precision vectors keyed by image id and model version, for re-rank and rebuilds.
- Grouping service: product group id per image, used to collapse results.
- Training pipeline: pair mining from logs, hard-negative mining, multi-task training, offline evaluation and release gates.

---

## 4. Component Deep Dives

### 4.1 Query understanding: detect, crop, choose

A query photo of a living room holds a sofa, a lamp, a rug and a plant. Embedding the whole photo returns rooms that look similar, which is a different product ("shop the room"). Most systems run an object detector first, show the detected objects as tappable dots, and embed the crop the user chooses, defaulting to the largest or most central object of a shoppable category.

The detector's category prediction also narrows the search. eBay's system (Yang et al., KDD 2017) predicts the fine-grained leaf category with a ResNet-50 and limits the search to the top predicted categories. Alibaba's Pailitao (Zhang et al., KDD 2018) predicts one of 14 categories by fusing a classifier with a search over a 200 million-image reference set; the fusion reached 91.01% top-1 accuracy against 88.86% for the model alone. Pailitao also trains its detection branch without bounding-box annotations, from user click behavior, and reports 20 ms detection latency.

Category routing has a cost: a wrong category prediction removes the right product from the candidate set. Two mitigations are standard. Search the top 2 or 3 predicted categories when the classifier's confidence is low, and use the category as a ranking feature rather than a hard filter for ambiguous items (a bench is furniture and outdoor). Detection and segmentation methods are covered in [Object Detection](../computer_vision/object_detection.md).

### 4.2 The embedding: metric learning across the domain gap

A backbone pretrained for classification or self-supervised learning (ResNet, ViT, CLIP, DINOv2) gives a strong starting point. CLIP was trained on 400 million image-text pairs; DINOv2 on a curated set of 142 million images with no labels. Neither was trained to match a street photo to a studio photo of the same product, so the raw backbone puts variants of one style close together and the same product under different light far apart.

The fix is to train a projection head (or fine-tune the backbone) on matched pairs: a query-domain photo and a catalog photo of the same product. Pairs come from user behavior (a visual search followed by a click or purchase on a product), from sellers who upload both studio and in-use photos, and from human labels. The loss pulls matched pairs together and pushes other products apart. The simulation below gives each product a shop photo and a street photo through different "cameras", with a lighting shift and noise on the street side, and 20 close variants per style to make neighbors confusable.

```python
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F


def make_catalog(n_products: int, d_latent: int = 32, d_feat: int = 128,
                 seed: int = 0) -> dict[str, torch.Tensor]:
    """Synthetic backbone features. A shop photo and a street photo of the same
    product share a latent, but pass through different 'cameras' (projections),
    and street photos add a lighting shift and more noise: the domain gap."""
    g = torch.Generator().manual_seed(seed)
    styles = torch.randn(n_products // 20, d_latent, generator=g)   # 20 variants per style
    z = styles.repeat_interleave(20, 0) + 0.15 * torch.randn(n_products, d_latent, generator=g)
    shop_cam = torch.randn(d_latent, d_feat, generator=g) / d_latent ** 0.5
    street_cam = shop_cam + 2.5 * torch.randn(d_latent, d_feat, generator=g) / d_latent ** 0.5
    light = torch.randn(n_products, 1, generator=g) * torch.randn(1, d_feat, generator=g)
    shop = z @ shop_cam + 0.1 * torch.randn(n_products, d_feat, generator=g)
    street = z @ street_cam + 2.0 * light + 1.5 * torch.randn(n_products, d_feat, generator=g)
    return {"shop": shop, "street": street}


class Head(nn.Module):
    """Projection head on top of a frozen backbone. One head serves both
    domains so query and catalog land in the same space."""

    def __init__(self, d_in: int = 128, d_out: int = 64) -> None:
        super().__init__()
        self.net = nn.Sequential(nn.Linear(d_in, 256), nn.ReLU(), nn.Linear(256, d_out))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return F.normalize(self.net(x), dim=-1)


def info_nce(q: torch.Tensor, k: torch.Tensor, temperature: float = 0.05) -> torch.Tensor:
    """Row i of q (street) should match row i of k (shop); every other row in
    the batch is a negative."""
    logits = q @ k.T / temperature
    labels = torch.arange(len(q))
    return (F.cross_entropy(logits, labels) + F.cross_entropy(logits.T, labels)) / 2


def recall_at_k(q: torch.Tensor, catalog: torch.Tensor, k: int = 10) -> float:
    top = (q @ catalog.T).topk(k, dim=1).indices
    return (top == torch.arange(len(q)).unsqueeze(1)).any(1).float().mean().item()


if __name__ == "__main__":
    torch.manual_seed(0)
    data = make_catalog(55_000)
    test = {k: v[:5_000] for k, v in data.items()}       # held-out products
    train = {k: v[5_000:] for k, v in data.items()}

    q_raw, c_raw = F.normalize(test["street"], dim=-1), F.normalize(test["shop"], dim=-1)
    head = Head()
    opt = torch.optim.AdamW(head.parameters(), lr=1e-3)
    for step in range(1_500):
        idx = torch.randint(0, len(train["shop"]), (1024,))
        loss = info_nce(head(train["street"][idx]), head(train["shop"][idx]))
        opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad():
        q, c = head(test["street"]), head(test["shop"])
    for k in (1, 10):
        print(f"street-to-shop recall@{k:<2} over 5,000 held-out products: "
              f"raw backbone {recall_at_k(q_raw, c_raw, k):.2f}, "
              f"trained head {recall_at_k(q, c, k):.2f}")
```

The raw backbone finds the right product in the top 10 for 37% of held-out street photos; the trained head reaches 93%. Recall@1 goes from 0.06 to 0.38. The gap between recall@1 and recall@10 is the variant problem: 20 near-identical variants per style compete for the first slot, which is why the product grouping of §4.5 and the metadata re-rank matter.

<!-- clip street-and-studio-pairs-pull-together -->

Three training choices decide quality at production scale:
- **Hard negatives.** In-batch negatives are mostly easy (a lamp against a shoe). Mining negatives from the same category, or from the current model's top results that were not clicked, teaches the fine distinctions. Pailitao uses non-clicked results that differ from the query as hard negatives.
- **Classification-based metric learning.** Pinterest's unified embedding (Zhai et al., KDD 2019) trains with softmax cross-entropy over class proxies, with no bias term, and subsamples classes per batch so the proxy bank fits in CPU RAM. It uses four heads for three products (Flashlight, Lens and Shop the Look) on an SE-ResNeXt101 backbone and sums the losses with equal weights.
- **One embedding for many surfaces.** Pinterest replaced three specialized embeddings with the unified one and reports, for example, Shop the Look precision@1 of 52.8 against 33.0 and Lens engagement lifts of 32.7% in close-ups and 46.7% in repins in online tests. One embedding also means one index and one migration instead of three.

The self-supervised and contrastive objectives behind these backbones are covered in [Self-Supervised and Contrastive Learning](../self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md) and [Open-Vocabulary and Vision Foundation Models](../computer_vision/open_vocabulary_and_vision_foundation.md).

### 4.3 The index: IVF-PQ, recall, and the re-rank

At 2B vectors, exact search and float storage are both out of reach. IVF-PQ splits the space into `nlist` coarse clusters and stores each vector as `m` one-byte codes from product quantization. A query scans the `nprobe` nearest clusters and ranks their codes by approximate distance. Two settings trade recall for cost: `nprobe` (more clusters scanned) and the code size `m`. Compression loses recall that more `nprobe` cannot recover, so production systems fetch a longer shortlist from the compressed index and re-score it with full-precision vectors.

```python
from __future__ import annotations

import faiss
import numpy as np


def unit(x: np.ndarray) -> np.ndarray:
    return (x / np.linalg.norm(x, axis=1, keepdims=True)).astype("float32")


def clustered(n: int, d: int, n_clusters: int, rng: np.random.Generator) -> np.ndarray:
    centers = rng.normal(size=(n_clusters, d))
    return unit(centers[rng.integers(0, n_clusters, n)] + 0.6 * rng.normal(size=(n, d)))


def build_ivfpq(x: np.ndarray, nlist: int, m: int) -> faiss.IndexIVFPQ:
    """Inner product on unit vectors = cosine. m sub-quantizers x 8 bits each,
    so every vector is stored in m bytes plus an 8-byte id."""
    d = x.shape[1]
    index = faiss.IndexIVFPQ(faiss.IndexFlatIP(d), d, nlist, m, 8, faiss.METRIC_INNER_PRODUCT)
    index.train(x[:100_000])
    index.add_with_ids(x, np.arange(len(x), dtype=np.int64))
    return index


def search_rerank(index: faiss.IndexIVFPQ, full: np.ndarray, q: np.ndarray, k: int,
                  nprobe: int, shortlist: int = 500) -> np.ndarray:
    """PQ distances are approximate. Fetch a longer shortlist from the
    compressed index, then re-score it with the full-precision vectors."""
    _, cand = index.search(q, shortlist, params=faiss.SearchParametersIVF(nprobe=nprobe))
    out = np.empty((len(q), k), dtype=np.int64)
    for i, row in enumerate(cand):
        row = row[row >= 0]
        out[i] = row[np.argsort(-(full[row] @ q[i]))[:k]]
    return out


def recall(found: np.ndarray, truth: np.ndarray) -> float:
    return float(np.mean([len(set(f) & set(t)) / len(t) for f, t in zip(found, truth)]))


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    n, d = 300_000, 64
    x = clustered(n, d, 2_000, rng)
    q = unit(x[rng.choice(n, 500)] + 0.2 * rng.normal(size=(500, d)))
    flat = faiss.IndexFlatIP(d); flat.add(x)
    _, truth = flat.search(q, 50)

    index = build_ivfpq(x, nlist=1_024, m=16)
    print(f"flat: {x.nbytes / 2**20:.0f} MiB   ivfpq codes: {n * (16 + 8) / 2**20:.0f} MiB")
    for nprobe in (1, 8, 32, 128):
        _, got = index.search(q, 50, params=faiss.SearchParametersIVF(nprobe=nprobe))
        rr = search_rerank(index, x, q, 50, nprobe)
        print(f"nprobe {nprobe:>3}: recall@50 PQ only {recall(got, truth):.2f}, "
              f"with re-rank of 500 {recall(rr, truth):.2f}")
```

| nprobe | Recall@50, PQ only | Recall@50, re-rank of 500 |
|---|---|---|
| 1 | 0.35 | 0.42 |
| 8 | 0.56 | 0.73 |
| 32 | 0.62 | 0.89 |
| 128 | 0.64 | 0.97 |

```mermaid
xychart-beta
    title "Recall@50 against exact search"
    x-axis "nprobe" ["1", "8", "32", "128"]
    y-axis "recall@50" 0 --> 1
    line "PQ only" [0.35, 0.56, 0.62, 0.64]
    line "PQ + re-rank of 500" [0.42, 0.73, 0.89, 0.97]
```

The 16-byte codes take 7 MiB against 73 MiB of float vectors, a 10x cut. With PQ alone, recall stalls near 0.64 however many clusters are scanned, because the codes cannot tell close neighbors apart. Re-ranking a shortlist of 500 with exact vectors lifts recall to 0.97 at `nprobe` 128. The re-rank costs a read of 500 vectors per query, which is why the full-precision vectors sit on local SSD or in a cache, not in a remote database.

<!-- clip rough-list-then-exact-order -->

Binary codes are an alternative to PQ. eBay stores 4,096-bit binary hashes, 512 bytes per image, and estimates under 100 GB for 200M images; Pinterest binarizes its unified embedding by thresholding at zero and reports better results than float embeddings at equal storage. Pailitao uses a binary inverted index with Hamming distance for the coarse filter and a metadata re-rank after it. The choice between PQ and binary codes is a measured one: build both on a sample and compare recall at equal bytes per vector.

### 4.4 Filters inside the scan

Every visual search query carries filters: in stock, ships to the user's country, the detected category, sometimes a price band. The obvious implementation searches the top k and then removes rows that fail the filter. With a selective filter that leaves almost nothing.

```python
from __future__ import annotations

import faiss
import numpy as np


def unit(x: np.ndarray) -> np.ndarray:
    return (x / np.linalg.norm(x, axis=1, keepdims=True)).astype("float32")


def ivf(x: np.ndarray, nlist: int = 512) -> faiss.IndexIVFFlat:
    index = faiss.IndexIVFFlat(faiss.IndexFlatIP(x.shape[1]), x.shape[1], nlist,
                               faiss.METRIC_INNER_PRODUCT)
    index.train(x)
    index.add_with_ids(x, np.arange(len(x), dtype=np.int64))
    return index


# BROKEN: search top-k, then drop rows that fail the filter. With a selective
# filter (in stock AND ships to the user's country AND the detected category),
# most of the k results are thrown away and the page shows a handful.
def search_post_filter(index: faiss.Index, q: np.ndarray, k: int,
                       allowed: np.ndarray) -> list[np.ndarray]:
    _, ids = index.search(q, k, params=faiss.SearchParametersIVF(nprobe=32))
    return [row[allowed[row]] for row in ids]


# FIX: push the filter into the index scan, so every returned row passes it.
# For very selective filters, a separate small index per partition is cheaper.
def search_filtered(index: faiss.Index, q: np.ndarray, k: int,
                    allowed: np.ndarray) -> list[np.ndarray]:
    sel = faiss.IDSelectorBatch(np.flatnonzero(allowed).astype(np.int64))
    _, ids = index.search(q, k, params=faiss.SearchParametersIVF(nprobe=32, sel=sel))
    return [row[row >= 0] for row in ids]


# BROKEN: the catalog was embedded with model v1; the query path was upgraded
# to v2. Both produce unit vectors of the same size, so nothing errors.
# FIX: stamp every index with its model version and refuse a mismatched query.
class VersionedIndex:
    def __init__(self, index: faiss.Index, model_version: str) -> None:
        self.index, self.model_version = index, model_version

    def search(self, q: np.ndarray, k: int, query_version: str) -> np.ndarray:
        if query_version != self.model_version:
            raise ValueError(f"query from {query_version}, index built with {self.model_version}")
        return self.index.search(q, k, params=faiss.SearchParametersIVF(nprobe=32))[1]


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    n, d, k = 200_000, 64, 50
    v1 = unit(rng.normal(size=(n, d)))
    index = ivf(v1)
    q_ids = rng.choice(n, 200)
    q = unit(v1[q_ids] + 0.1 * rng.normal(size=(200, d)))

    allowed = rng.uniform(size=n) < 0.04                  # 4% of the catalog passes
    post = search_post_filter(index, q, k, allowed)
    pre = search_filtered(index, q, k, allowed)
    print(f"post-filter: mean {np.mean([len(r) for r in post]):.1f} of {k} results")
    print(f"filtered scan: mean {np.mean([len(r) for r in pre]):.1f} of {k} results, "
          f"all allowed: {all(allowed[r].all() for r in pre)}")

    rotation, _ = np.linalg.qr(rng.normal(size=(d, d)))   # v2: same data, new space
    q_v2 = (q @ rotation).astype("float32")
    hit = lambda ids: np.mean([qi in row for qi, row in zip(q_ids, ids)])
    _, mixed = index.search(q_v2, k, params=faiss.SearchParametersIVF(nprobe=32))
    print(f"v2 query on v1 index: self-hit@{k} {hit(mixed):.2f}")
    same = VersionedIndex(index, "v1").search(q, k, "v1")
    print(f"v1 query on v1 index: self-hit@{k} {hit(same):.2f}")
    try:
        VersionedIndex(index, "v1").search(q_v2, k, "v2")
    except ValueError as e:
        print(f"guard: {e}")
```

With 4% of the catalog passing the filter, post-filtering returns 1.9 results out of 50 on average. Pushing the filter into the scan with an ID selector returns 50 results, all of which pass. The same file shows the version bug of §4.6: a query from model v2 against an index built with v1 finds its own product 0% of the time, against 89% for a matched query, and nothing raises an error until the version guard does.

<!-- clip filter-after-search-leaves-four -->

Choosing the filter method by selectivity:
- **Broad filters (more than about 20% of rows pass):** post-filter with an over-fetch of more than 1 / (share that passes). At 20%, search 7k to keep k: 5k gives k rows only on average. Cheap and simple.
- **Medium filters:** ID selector or bitmap inside the scan, as above.
- **Very selective, stable filters (country, top-level category):** a separate index per partition. Each partition is small, and a query scans only its own.

Stock changes arrive at about 600 per second, so the filter set must update without rebuilding the index: a bitmap or ID set in memory, updated from the stock event stream, read at query time.

### 4.5 Product grouping: one slot per product

A popular product is sold by many sellers, each with photos of the same item, and many photos are re-shot or re-cropped copies. Without grouping, a query for that product returns the same item in all ten slots, and the user sees one choice. Grouping links images whose embeddings are above a high similarity threshold and takes connected components as product groups. At query time the result list keeps the best-ranked listing per group.

```python
from __future__ import annotations

import faiss
import numpy as np


class UnionFind:
    def __init__(self, n: int) -> None:
        self.parent = np.arange(n)

    def find(self, a: int) -> int:
        while self.parent[a] != a:
            self.parent[a] = self.parent[self.parent[a]]
            a = self.parent[a]
        return a

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[max(ra, rb)] = min(ra, rb)


def group_near_duplicates(x: np.ndarray, threshold: float) -> np.ndarray:
    """Link every pair with cosine >= threshold, then take connected components.
    Each component is one product group; its id is the smallest member id."""
    index = faiss.IndexFlatIP(x.shape[1])
    index.add(x)
    lims, _, ids = index.range_search(x, threshold)
    uf = UnionFind(len(x))
    for i in range(len(x)):
        for j in ids[lims[i]:lims[i + 1]]:
            if j != i:
                uf.union(i, int(j))
    return np.array([uf.find(i) for i in range(len(x))])


def collapse(result_ids: np.ndarray, group: np.ndarray, k: int) -> list[int]:
    """Keep the best-ranked listing per product group, so one product sold by
    40 sellers fills one slot, not 40."""
    seen: set[int] = set()
    out: list[int] = []
    for i in result_ids:
        if group[i] not in seen:
            seen.add(group[i]); out.append(int(i))
            if len(out) == k:
                break
    return out


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    d, n_products = 64, 2_000
    base = rng.normal(size=(n_products, d))
    sellers = rng.integers(1, 40, n_products)             # 1 to 39 listings per product
    product = np.repeat(np.arange(n_products), sellers)
    x = base[product] + 0.05 * rng.normal(size=(len(product), d))  # re-shot photos
    x = (x / np.linalg.norm(x, axis=1, keepdims=True)).astype("float32")

    group = group_near_duplicates(x, threshold=0.95)
    n_groups = len(np.unique(group))
    pure = np.mean([len(set(product[group == g])) == 1 for g in np.unique(group)])
    print(f"{len(x):,} listings -> {n_groups:,} groups (true products {n_products:,}), "
          f"{pure:.0%} of groups hold one product")

    q = x[0] + 0.3 * rng.normal(size=d).astype("float32")
    flat = faiss.IndexFlatIP(d); flat.add(x)
    _, top = flat.search((q / np.linalg.norm(q))[None].astype("float32"), 200)
    raw10 = top[0][:10]
    print(f"raw top 10: {len(set(product[raw10]))} distinct products; "
          f"collapsed top 10: {len(set(product[collapse(top[0], group, 10)]))} distinct products")
```

On 39,746 listings of 2,000 products, the grouping recovers exactly 2,000 groups, each holding one product. A query that returns 10 copies of one product before collapsing returns 10 distinct products after. The threshold is the risk: too low and variants (the same shirt in blue and in green) merge into one group and the user cannot reach the variant they photographed; too high and re-shot photos stay separate. Set it from a labeled sample of pairs and check precision and recall per category, because the right threshold differs between fashion and electronics (see [Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md)). In production the all-pairs range search runs on candidate pairs from the ANN index plus metadata blocking (same brand, same title tokens), not on the full catalog.

### 4.6 Model versions and the re-embedding migration

An embedding model change moves every vector to a new space. The new space can be better and still incompatible: a v2 query against a v1 index matches nothing, and both produce unit vectors of the same size, so nothing fails loudly. The migration therefore has a fixed shape:

1. Re-embed the whole catalog with v2 into the vector store, keyed by (image id, model version). At 2B images that is about 556 GPU-hours (§2).
2. Train the v2 IVF centroids and PQ codebooks on a v2 sample, and build the v2 index next to v1.
3. Dual-write: new listings are embedded with both models until the cutover.
4. Switch queries to v2 per traffic slice, with the version guard on every index, and compare online metrics.
5. Keep v1 for the rollback window, then delete it.

eBay describes the same pattern: when models change, a separate job recomputes hashes and keeps up to two versions per image. The cost of steps 1 to 3 is why embedding models change on a cadence of months, not days, and why a team should batch several model improvements into one migration. Backward-compatible training, which adds a loss that keeps new embeddings comparable with old ones, can avoid re-embedding for small changes, at some cost in quality.

<!-- clip new-query-encoder-old-passage-map -->

### 4.7 Cold start: new listings and new categories

Visual search has an easy cold-start case and a hard one. A **new listing** is easy: its image is all the model needs, so it can be searchable within minutes, unlike a collaborative recommender that waits for interactions. The pipeline embeds it in a GPU micro-batch, writes it to the vector store, and adds it to a small delta index (a flat or HNSW index of the last 24 hours) that each query searches next to the main index. The daily rebuild moves the delta into the main index. eBay detects image updates in near-real-time and hashes new images in micro-batches on GPU servers; Pailitao rebuilds its offline index daily.

A **new category** is hard. If the catalog adds a vertical the embedder never saw in training (industrial parts, say), the embeddings for that vertical cluster poorly and recall drops, even though every image is indexed. Detection may also assign the wrong category and route the query away. The signals are a low click-through rate and a high "no good results" rate for that category. The remedies are to add labeled pairs for the vertical to the next training run, and in the meantime to fall back to text search on titles for queries the detector assigns to it.

New users are not a problem at all: the query is the photo. Personalization (re-ranking by a user's style or price history) is a re-rank feature, not a retrieval requirement.

### 4.8 The re-rank: visual similarity is one feature among several

The ANN shortlist is ordered by cosine similarity alone. The final order uses more: whether the listing's category agrees with the detected category, the quality of the listing photo, the seller's rating and delivery time, price relative to the product group, and personalization signals such as the user's price range. A small model (logistic regression or a GBDT) trained on clicks and purchases from past visual searches combines them. Pailitao reports that a quality-aware re-rank raised conversion by 7.85% relative, which is a large gain for a stage that never changes which items are retrieved.

| Feature | Why it helps | Trap |
|---|---|---|
| Exact cosine to the query crop | The core visual match | Over-weights near-duplicate photos of popular items |
| Category agreement with the detector | Removes cross-category look-alikes (a lamp shade that looks like a hat) | A wrong detection demotes the right product |
| Listing photo quality score | Users click clear photos | Penalizes small sellers with phone photos |
| Price relative to the product group | Puts the best offer forward after grouping | Can hide the exact listing the user photographed |
| Seller rating and delivery time | Predicts purchase, not only click | Concentrates traffic on large sellers |

Two cautions. The re-ranker is trained on clicks from the current system, so it inherits position bias: items shown first get clicked more. Log the position and train with it as a feature that is set to a constant at serving, the same method used for feed rankers. And exposure concentration on large sellers is a marketplace health issue, so track the share of impressions by seller size as a guardrail, as described in [Responsible AI, Fairness and Explainability](cross_cutting/responsible_ai_fairness_and_explainability.md).

### 4.9 Monitoring query drift with the index's own centroids

Query photos change over time: new phones, new app features (screenshot search, video frames), seasons, and fashion. Drift in query embeddings shows up before any engagement metric moves. A cheap monitor uses the IVF centroids that already exist: assign each query embedding to its nearest centroid, compare the daily occupancy distribution with a baseline, and compute the population stability index (PSI).

```python
from __future__ import annotations

import numpy as np


def unit(x: np.ndarray) -> np.ndarray:
    return x / np.linalg.norm(x, axis=1, keepdims=True)


def occupancy(q: np.ndarray, centroids: np.ndarray) -> np.ndarray:
    """Share of queries whose nearest coarse centroid is each cluster. The IVF
    centroids already exist, so this costs one small matmul per query batch."""
    nearest = np.argmax(q @ centroids.T, axis=1)
    counts = np.bincount(nearest, minlength=len(centroids)).astype(float)
    return counts / counts.sum()


def psi(expected: np.ndarray, actual: np.ndarray, eps: float = 1e-4) -> float:
    e, a = expected + eps, actual + eps
    return float(np.sum((a - e) * np.log(a / e)))


if __name__ == "__main__":
    rng = np.random.default_rng(0)
    d, n_clusters = 64, 256
    centroids = unit(rng.normal(size=(n_clusters, d)))
    ui_border = unit(rng.normal(size=(1, d)))              # what a screenshot frame adds

    def camera(n: int) -> np.ndarray:
        return unit(centroids[rng.integers(0, n_clusters, n)] + 0.5 * rng.normal(size=(n, d)))

    def screenshot(n: int) -> np.ndarray:
        return unit(camera(n) + 0.8 * ui_border)

    baseline = occupancy(camera(200_000), centroids)
    for share in (0.0, 0.1, 0.35):
        n_s = int(50_000 * share)
        day = np.vstack([camera(50_000 - n_s), screenshot(n_s)]) if n_s else camera(50_000)
        print(f"screenshot share {share:.0%}: PSI {psi(baseline, occupancy(day, centroids)):.3f}")
```

With no screenshots the PSI is 0.008; at 10% screenshots it is 0.050; at 35% it is 0.368, above the common alert level of 0.25. The monitor costs one small matrix product per query batch and needs no labels. When it fires, slice by query source and app version to find the new population, then check recall on a labeled sample from it. The thresholds and the retraining trigger follow [Drift Monitoring and Retraining](cross_cutting/drift_monitoring_and_retraining.md).

### 4.10 Image plus text: "this, but in blue"

Users often want a change to what they photographed: the same chair in another color, the same dress in a longer cut. A joint image-text embedding, such as one from a CLIP-style model trained on image and caption pairs, puts text and images in one space, so the system can combine the query image embedding with a text embedding of the refinement and search with the result. The simple version adds a weighted text vector and renormalizes; better versions train a small composition model on (image, text, target image) triples.

Two cautions. A joint embedding trained on web captions is weaker at fine product identity than an embedding trained on product pairs, so many systems keep the product embedding for retrieval and apply the text refinement as an attribute filter or a re-rank feature (color, material). And text refinements change the filter selectivity: "in blue" on a small category can leave few results, the same problem as §4.4.

---

## 5. Design Decisions & Tradeoffs

**Decision 1: Backbone and training.**

| Option | Pro | Con |
|---|---|---|
| Off-the-shelf CLIP or DINOv2, no fine-tuning | No training data needed, strong general features | Weak across the street-to-shop gap, confuses variants |
| Fine-tuned projection head on matched pairs | Cheap to train, large gain (§4.2) | Needs pairs; backbone limits the ceiling |
| Full fine-tuning, multi-task proxies | Best quality, one embedding for all surfaces | Expensive training, every change needs re-embedding |

Start with a fine-tuned head on a strong frozen backbone; move to full multi-task fine-tuning when pairs number in the millions.

**Decision 2: Index type.**
IVF-PQ gives the best memory per vector and is the standard at billions of rows. HNSW gives higher recall at low latency but stores full or lightly compressed vectors plus graph links, so it costs several times more memory; it suits the delta index and small partitions. Binary codes with Hamming distance are fast on CPU and simple to shard. Measure recall at equal memory on a sample of real queries before choosing.

```mermaid
quadrantChart
    title Index choice by memory and recall
    x-axis Low memory per vector --> High memory per vector
    y-axis Lower recall --> Higher recall
    quadrant-1 "Small indexes"
    quadrant-2 "Best value"
    quadrant-3 "Cheap coarse filter"
    quadrant-4 "Avoid"
    "IVF-PQ + re-rank": [0.3, 0.8]
    "IVF-PQ alone": [0.2, 0.45]
    "Binary codes": [0.35, 0.5]
    "HNSW flat": [0.85, 0.9]
    "Exact flat": [0.95, 0.97]
```

The positions are qualitative. Measure the real recall and bytes per vector on your own queries before choosing.

**Decision 3: Category routing as a filter or a feature.**
A hard category filter makes each search smaller and more precise but drops the right product when the category prediction is wrong. A soft feature in the re-rank keeps recall but searches the whole index. Use a hard filter only above a confidence threshold and search the top 2 or 3 categories otherwise.

**Decision 4: Re-rank depth.**
A longer shortlist raises recall and costs vector reads. On the §4.3 data at `nprobe` 128, recall@50 is 0.84 with a shortlist of 100, 0.93 with 200, 0.97 with 500 and 0.98 with 1,000, while 500 candidates x 1 KB x 2,000 queries/s = 1 GB/s of reads. A shortlist of 200 to 1,000 is typical; choose the knee of the recall curve on real queries.

**Decision 5: Group at index time or at query time.**
Grouping at index time stores one vector per product group, which shrinks the index but loses the best-matching photo of each listing (the query might match the in-use photo, not the studio one). Grouping at query time keeps every image and collapses results after retrieval, at the cost of a larger index. Most systems index every image and collapse at query time, with a cap on images per product.

**Decision 6: When to change the embedding model.**

| Cadence | Gain | Cost |
|---|---|---|
| Every few weeks | Fast quality gains | Re-embedding every few weeks (about 556 GPU-hours each), constant dual indexes |
| Every 3 to 6 months | Batches several improvements per migration | Slower gains, longer-lived training pairs |
| Backward-compatible updates | No re-embedding for small changes | Constrained model, quality ceiling |

---

## 6. Real-World Implementations

**Pinterest, first visual search (Jing et al., "Visual Search at Pinterest", KDD 2015).** Argued that a small engineering team can build, launch and maintain a cost-effective visual search system on cloud infrastructure and open-source tools, and showed through live experiments that recommendations powered by visual search improve engagement.

**Pinterest, unified embedding (Zhai, Wu, Tzeng, Park and Rosenberg, "Learning a Unified Embedding for Visual Search at Pinterest", KDD 2019).** One multi-task embedding for Flashlight (crop-based browsing), Lens (camera search) and Shop the Look, trained with proxy-based softmax over four heads on an SE-ResNeXt101 backbone, replacing specialized 4,096-dim and 2,048-dim embeddings. The paper reports over 600 million visual searches per month, Shop the Look precision@1 of 52.8 against 33.0 for the old embedding, human-judged precision@5 gains of 22.2% for Flashlight and 110.1% for Lens, and Lens online lifts of 32.7% in close-ups, 46.7% in repins and 35.0% in click-throughs. Embeddings are binarized at zero and beat float embeddings at equal storage. The training sets were modest: about 800K images in 15K classes for Flashlight, 540K images in 2K classes for Lens, and 340K images for Shop the Look.

**eBay (Yang et al., "Visual Search at eBay", KDD 2017).** One shared network predicts the leaf category and produces 4,096-bit binary hashes (512 bytes per image, over 90% smaller than pool5 features), with XGBoost models on top of the network for aspects such as color and brand. Search is limited to the top predicted categories. New images are detected in near-real-time, hashed in GPU micro-batches and stored in Bigtable; daily Spark jobs extract the index; a model change triggers re-hashing with up to two versions kept per image. It powered eBay ShopBot and Close5; the paper reports a 65% rise in anchor search engagement and a doubled Close5 click-through rate. Ranking 1,000 items takes 70 ms.

**Alibaba Pailitao (Zhang et al., "Visual Search at Alibaba", KDD 2018).** Category prediction fuses a GoogLeNet classifier with a top-30 neighbor search over a 200 million-image reference set (91.01% top-1 accuracy). A detection branch trained from click logs, with no box labels, localizes the object in 20 ms. Deep features are trained on click-based weak labels, with non-clicked results as hard negatives, which raised identical-product recall@1 by 17 points over category-trained features. The index holds 3 billion images, uses a binary inverted index with Hamming distance for the coarse filter and a metadata re-rank, and is rebuilt daily. Quality-aware re-ranking raised conversion by 7.85% relative. The paper reports over 17 million daily active users on average in 2017 and over 30 million during the Double 11 festival.

**Google Lens (Google blog posts, 2023 to 2025).** Google reported more than 10 billion Lens uses per month in February 2023, nearly 20 billion visual searches per month in October 2024 with about 20% of them shopping related, and more than 20 billion per month in February 2025.

| Company | What this study borrows | Primary source |
|---|---|---|
| Pinterest | Unified multi-task embedding, proxy softmax, binarized codes (§4.2, §4.3) | Zhai et al., KDD 2019 |
| eBay | Category-limited search, binary hashes, two versions per image (§4.1, §4.6) | Yang et al., KDD 2017 |
| Alibaba | Click-trained detection and features, hard negatives, daily rebuild (§4.1, §4.2, §4.7) | Zhang et al., KDD 2018 |
| Google | Query volume and shopping share | Google blog, 2024 and 2025 |

---

## 7. Technologies & Tools

| Tool | Use case | Advantage | Limitation |
|------|----------|-----------|------------|
| FAISS | IVF-PQ, HNSW and flat indexes, ID-selector filtering | Mature, CPU and GPU, many index types | Library, not a service: sharding and updates are yours |
| ScaNN | ANN with anisotropic quantization | Strong recall per byte | Fewer index types than FAISS |
| Milvus, Vespa or a managed vector database | Sharded serving with filters and updates | Handles sharding, replication, filtered search | Less control over index internals, cost |
| PyTorch with timm or open_clip | Backbones and embedding training | Wide model zoo (ResNet, ViT, CLIP) | Training at scale needs a distributed setup |
| Triton Inference Server | GPU serving of detector and embedder | Dynamic batching, multiple models per GPU | Another service to operate |
| Kafka | Listing and stock events | Ordered, replayable | Consumers must handle re-embedding bursts |
| Grounding DINO or a fine-tuned YOLO-family detector | Object detection and crops on the query | Open-vocabulary or fast closed-set detection | Open-vocabulary models are slower; closed-set needs labels per category |
| Bigtable, Cassandra or local NVMe stores | Full-precision vectors keyed by image id and version | Point reads for the re-rank shortlist | Remote stores add latency at 500 reads per query |
| Spark | Daily index extraction, pair mining from logs | Scales batch jobs over billions of rows | Not for the query path |

---

## 8. Operational Playbook

### Eval pipeline
- **Offline retrieval:** recall@k and mAP on a labeled set of query photos with known target products, per category and per query source (camera, screenshot, crop). Include near-duplicate variants as distractors.
- **Human judgment:** side-by-side relevance ratings on a fixed query set for every model change. Pinterest launched Shop the Look changes on human judgments without an A/B test.
- **Index quality:** recall@50 of the production index against exact search on a sample of queries, at the production `nprobe` and shortlist, after every rebuild.
- **Online:** click-through on results, saves, add-to-cart and purchases per query, "no good results" feedback, and the share of queries with fewer than 10 results.

### Observability
- Latency per stage: upload, detection, embedding, ANN fan-out, re-rank, grouping.
- Result count per query after filters, with an alert when the share of short result pages rises.
- Model version on every index shard and in every query log; a mismatch pages.
- Delta index size and age; the daily rebuild must absorb it.
- Embedding distribution drift for queries (mean, norms of un-normalized outputs, cluster occupancy), split by app version and camera type.
- Detector category mix per day; a sudden shift points at a detector change or a new query source.
- Share of results that come from the delta index; a rising share means the daily rebuild is falling behind.
- Impression share by seller size after the re-rank, as a marketplace guardrail (§4.8).

### Incident runbooks
1. **Recall falls to near zero after a deploy:** check model versions on query and index first (§4.6). Roll back the query-side model.
2. **Short result pages in one region:** a stock or shipping filter broke or became too selective. Check the filter set size per region and switch to partitioned indexes if one filter dominates.
3. **New listings not found:** check the embedding consumer lag and the delta index; a stalled consumer leaves hours of listings unsearchable.
4. **Results show one product many times:** grouping service lag or a threshold change. Check group assignment coverage for recent images.
5. **Category-specific drop in clicks:** detector routing errors for that category. Check category prediction confidence and widen to top-3 categories.
6. **Latency p99 doubles with no traffic change:** check the slowest ANN shard. A shard with a hot partition (one large category after a catalog import) sets the time for every query; rebalance it.
7. **Prohibited item appears in results:** remove it from the filter set at once (no rebuild needed), then trace why the moderation label did not reach the index.

### Release gates for a new embedder
- **Data gate:** pair counts per category, hard-negative share, and label noise audit on a sample, with drift checks on query embeddings following [Drift Monitoring and Retraining](cross_cutting/drift_monitoring_and_retraining.md).
- **Offline gate:** recall@10 and mAP no worse than production in any category with more than 1% of queries.
- **Safety gate:** prohibited-item queries return no prohibited results; queries of people do not return people. Review sensitive categories per [Responsible AI, Fairness and Explainability](cross_cutting/responsible_ai_fairness_and_explainability.md).
- **Migration gate:** full catalog re-embedded, v2 index recall against exact search at or above v1, version guard on every shard.
- **Online gate:** 5% traffic on v2 for 7 days, with purchases per query and short-page rate as the main metrics.

---

## 9. Common Pitfalls & War Stories

**Pitfall 1: The half-migrated index.** (Illustrative composite; the mechanism is the §4.4 code.) The query service picked up a new embedder through a shared model registry alias before the catalog re-embedding finished. For 3 hours, queries ran v2 vectors against a v1 index. Click-through on results fell 70%, and no error was logged because both vectors were valid 256-dim unit vectors. Fix: a model version stamped on every index shard, checked on every query, and pinned versions instead of a moving alias for the query model. Lesson: two embedding models produce vectors that look identical and mean nothing to each other.

**Pitfall 2: Post-filtering on a selective filter.** (Illustrative composite.) A launch in a new country with a small local catalog used the global index with a "ships to country" post-filter. 40% of queries showed fewer than 5 results, and the country's visual search usage fell by half in the first month. Fix: a partitioned index per country for small catalogs and an ID selector inside the scan elsewhere. Lesson: filter selectivity varies by user, so test the worst slice, not the average.

**Pitfall 3: A classification backbone as the embedding.** (Illustrative composite; the mechanism is the §4.2 simulation.) A team shipped embeddings from an ImageNet classifier's penultimate layer. Category-level similarity was good, but exact-product recall@10 on camera photos was 31%, and users received "lamps like this" when they wanted "this lamp". Training a head on 2 million click-derived pairs raised recall@10 to 74%. Lesson: classification learns what kind of thing an image shows, and visual search needs which thing.

**Pitfall 4: Grouping threshold set on one category.** (Illustrative composite.) A threshold of 0.92 tuned on electronics merged color variants in fashion: a navy and a black dress landed in one group. 12% of fashion queries for a specific color showed the wrong color as the only offer. Fix: per-category thresholds set from labeled pairs, and a color attribute check before merging. Lesson: a similarity threshold is a calibration problem, and calibration differs by category.

**Pitfall 5: Hard negatives that were positives.** (Illustrative composite.) Hard negatives were mined as "top results the user did not click". Many of them were the same product from another seller, so the model learned to push identical products apart. Exact-match recall fell 6 points after retraining. Fix: exclude candidates in the same product group from the negative pool, and audit a sample of mined negatives by hand before each training run. Lesson: a non-click is not a label of difference.

**Pitfall 6: The stale delta index.** (Illustrative composite.) The daily rebuild failed silently for 4 days, the delta index grew to 80M images, and its flat scan pushed p99 latency from 140 ms to 900 ms. Fix: delta index size and age alerts, an HNSW delta index instead of a flat one, and a rebuild job that fails loudly. Lesson: the fallback path for freshness becomes the bottleneck when the main path stops.

**Pitfall 7: Screenshots look nothing like camera photos.** (Illustrative composite.) After the app added screenshot search, 35% of queries were screenshots of social media posts with overlaid text and borders. Recall for screenshots was 20 points below camera photos because training pairs held almost no screenshots. Fix: crop UI borders before detection, and add screenshot pairs to training. Lesson: each new query source is a new domain gap, and query-source drift needs its own metric.

**Pitfall 8: PQ codebooks trained on the wrong distribution.** (Illustrative composite.) The IVF centroids and PQ codebooks were trained on a sample of catalog images from one category, for speed. Recall@50 against exact search was 0.55 for other categories and 0.85 for the sampled one. Fix: train codebooks on a stratified sample across categories, and gate every rebuild on recall against exact search per category. Lesson: compression is learned, so it inherits the bias of its training sample.

**Pitfall 9: Position bias in the re-ranker.** (Illustrative composite.) The re-ranker was trained on clicks without the position feature. It learned that whatever the old ranker put first was good, and a new embedding's better candidates stayed below the fold. An A/B test of the new embedding showed no gain until the re-ranker was retrained with position as a feature fixed at serving; then purchases per query rose 4%. Lesson: a re-ranker trained on its own exposure can hide improvements in the stage before it.

**Pitfall 10: Exposure concentrated on large sellers.** (Illustrative composite.) A seller-rating feature raised purchases per query by 2%, and the share of impressions going to sellers with fewer than 100 listings fell from 31% to 18% in a quarter. New sellers complained that their items never appeared. Fix: an exposure guardrail by seller size in the release gate, and a cap on the weight of seller-level features. Lesson: a marketplace re-rank changes who sells, not only what users click.

---

## 10. Capacity Planning

```
Target: 2B catalog images, 2,000 queries/s peak, p99 < 150 ms server-side

Embeddings:
  2B x 256 dims x 4 B = 2 TB float32 (vector store, local SSD for re-rank)
  IVF-PQ codes: 2B x (32 B code + 8 B id) = 80 GB
  16 shards x 5 GB, 3 replicas -> 48 index servers (headroom for growth and rebuilds)
  IVF: nlist ~ 4 x sqrt(N) = ~180k clusters; centroids 180k x 256 x 4 B = 184 MB per shard set

Query compute:
  Detector + embedder on GPU: ~5 ms per pass in small batches, 200 passes/s per GPU
    2,000 detector passes/s + 2,000 q/s x ~1.3 crops = 2,600 embedder passes/s
    4,600 passes/s / 200 = 23 GPUs busy, plan 32 (~70% load)
  ANN: 2,000 q/s x 16 shards = 32,000 shard-queries/s at ~2 ms CPU each
    -> 64 cores busy, plan ~200 cores across the replicas
  Re-rank: 2,000 q/s x 500 vectors x 1 KB = 1 GB/s of vector reads
    -> local NVMe or an in-memory cache for the most-retrieved 10% of the catalog

Ingestion:
  20M new images/day = ~230/s average, bursts of 5x -> plan 4 GPUs
  Delta index: up to 20M x 256 x 4 B = 20 GB as HNSW-flat over 24 h, rebuilt daily

Model migration:
  2B images / (1,000 img/s per GPU) = 2M GPU-s = ~556 GPU-hours
  100 GPUs -> ~6 h, plus codebook training and index build ~4 h
  Dual indexes during cutover: 2 x 80 GB codes, 2 x 2 TB vectors
```

**Peaks.** Shopping events raise query volume several-fold for days, and new-listing volume rises before them. Scale the GPU tier on query rate and keep the ANN tier sized for the peak fan-out, because adding index replicas takes hours (load 5 GB per shard, warm caches).

**Where the money goes.** At these sizes the GPU tier (about 32 serving GPUs plus periodic migrations of about 556 GPU-hours) and the full-precision vector storage (2 TB per model version, doubled during a migration) dominate. The PQ index itself is small. Two levers cut cost the most: a smaller embedding dimension (128 instead of 256 halves vector storage and re-rank reads, measure the recall loss first) and fewer images per product in the index (cap at 4 to 6 per product group).

**Growth.** Index memory grows linearly with catalog images; query cost grows with shard count. When a shard passes about 10 GB of codes, split shards rather than raising `nprobe` limits, and re-measure recall against exact search after every resharding.

---

## 11. Interview Discussion Points

**Q: Why not use embeddings from a pretrained classifier or CLIP directly?**
**Short:** They capture what kind of object an image shows, not which exact product, and they do not bridge the street-to-shop gap; fine-tune on matched query and catalog pairs.
Pretrained features are a strong start but were not trained to match a cluttered phone photo with a studio photo of the same item, and they place close variants of one style together. Train a projection head or fine-tune on matched pairs from clicks, purchases, seller in-use photos and labels, with hard negatives from the same category. In the §4.2 simulation, recall@10 rises from 0.37 to 0.93. Pinterest's unified embedding is a production example of this training.

**Q: Why run object detection before embedding the query?**
**Short:** Query photos hold several objects; embedding the whole scene matches similar scenes, while a crop of the chosen object matches products, and the detector's category narrows the search.
A photo of a room contains a sofa, a lamp and a rug, and a whole-image embedding returns similar rooms. Detect objects, let the user choose one, and embed the crop. The detector's category prediction can also limit the search, as eBay does with its leaf-category prediction and Alibaba with 14 categories. Search the top 2 or 3 categories when confidence is low, because a wrong category removes the right product entirely.

**Q: How does the index fit 2 billion images in memory?**
**Short:** Product quantization stores each vector in about 32 bytes instead of 1 KB, and an IVF layer limits each query to a few clusters; full vectors stay on SSD for re-ranking a shortlist.
Float32 256-dim vectors for 2B images are 2 TB. IVF-PQ stores each vector as 32 one-byte codes plus an id, about 80 GB, sharded and replicated, and each query scans only `nprobe` clusters. Binary codes are an alternative: eBay uses 512-byte hashes and Pinterest binarizes its embedding. Compression loses recall, so fetch a shortlist of a few hundred and re-score it with full-precision vectors read from local SSD.

**Q: Why does PQ recall stop improving as you raise nprobe, and what fixes it?**
**Short:** Quantized codes cannot separate close neighbors, so scanning more clusters stops helping; re-scoring a longer shortlist with exact vectors recovers the lost recall.
`nprobe` fixes the coarse search: more clusters scanned means fewer true neighbors missed. But PQ distances are approximate, so among the scanned rows the close neighbors are mis-ordered. In §4.3, recall@50 stalls at 0.64 with PQ alone and reaches 0.97 when a shortlist of 500 is re-ranked with exact vectors. Tune the shortlist length and `nprobe` together on real queries.

**Q: Why is post-filtering a bad way to apply stock and region filters?**
**Short:** With a selective filter most of the top k fail it and the page shows a few results; apply the filter inside the scan, or partition the index for very selective filters.
Searching top 50 and then dropping out-of-stock or non-shipping items leaves almost nothing when only a few percent of the catalog passes: 1.9 of 50 results in §4.4. Use an ID selector or bitmap inside the scan for medium filters, over-fetch for broad ones, and a separate index per partition for very selective, stable filters such as country. Keep the filter set in memory and update it from the stock event stream.

**Q: What happens when you deploy a new embedding model?**
**Short:** Every catalog vector must be recomputed, because new and old vectors live in different spaces; re-embed, build a new index beside the old one, dual-write, then cut over with a version guard.
A v2 query against a v1 index finds nothing, and both are valid unit vectors, so nothing errors. Re-embed the catalog (about 556 GPU-hours for 2B images), train new IVF and PQ codebooks, build the v2 index alongside v1, dual-write new listings, and move traffic per slice with a model-version check on every index. eBay keeps up to two hash versions per image for this reason. The cost is why embedding models change every few months.

**Q: How do you make a new listing searchable within minutes?**
**Short:** Embed it in a GPU micro-batch on upload and add it to a small delta index searched with the main index; the daily rebuild absorbs it.
Visual search needs only the image, so there is no interaction cold start. A listing event triggers embedding in a micro-batch within seconds, the vector goes to the vector store with its model version, and a delta index (HNSW or flat over the last 24 hours) serves it next to the main index. The daily rebuild merges it, and alerts on delta size and age catch a failed rebuild before the delta becomes the latency bottleneck.

**Q: How do you avoid showing the same product ten times?**
**Short:** Group near-duplicate listings into product groups by a high similarity threshold and connected components, then keep the best-ranked listing per group in the results.
Popular products have many sellers and many copies of the same photo. Link images above a similarity threshold (with metadata blocking such as brand) and take connected components as product groups; at query time keep one listing per group, with the best offer. Set the threshold per category from labeled pairs, because a threshold that is right for electronics merges color variants in fashion.

**Q: Where do training pairs come from, and what goes wrong with them?**
**Short:** From visual searches followed by clicks or purchases, seller in-use photos and human labels; non-clicked results make noisy negatives because many are the same product from another seller.
Click and purchase logs give query-to-product pairs at scale; Alibaba trains on click-based weak labels and uses non-clicked results as hard negatives. The trap is that a non-click is not a label of difference: the same product from another seller is often skipped, and treating it as a negative teaches the model to separate identical items. Exclude same-group candidates from negatives and audit a sample by hand before each run.

**Q: How do you evaluate a visual search change before an A/B test?**
**Short:** Recall@k and mAP on labeled query photos per category and query source, human side-by-side ratings, and index recall against exact search at production settings.
Use a labeled set of real query photos with known target products, sliced by category and by source (camera, screenshot, crop), with variants as distractors. Add human side-by-side relevance ratings; Pinterest launched Shop the Look on human judgments. Check the built index against exact search at the production `nprobe` and shortlist. Then run an online test on clicks, saves and purchases per query.

**Q: What is the hard cold-start case in visual search?**
**Short:** A new category the embedder never trained on: images are indexed but cluster poorly, so recall drops; add labeled pairs for it and fall back to text search meanwhile.
A new listing is easy because its image is enough. A new vertical is hard: the embedder has not learned what distinguishes items in it, so they cluster poorly, and the detector may route its queries to the wrong category. Watch per-category click-through and "no good results" rates, add pairs for the vertical to the next training run, and fall back to title search for queries routed to it.

**Q: How would you size the serving fleet for 2,000 queries per second?**
**Short:** About 32 GPUs for detection and embedding, about 200 CPU cores for 16-shard ANN fan-out, 80 GB of PQ codes replicated three times, and fast storage for 1 GB/s of re-rank reads.
GPU: 2,000 detector passes and about 2,600 embedder passes per second, about 200 passes per GPU, so 23 GPUs are busy and 32 give headroom. ANN: 2,000 queries x 16 shards = 32,000 shard-queries per second at about 2 ms each, so 64 busy cores and about 200 planned. Memory: 80 GB of codes per replica set. Re-rank reads 500 vectors per query, 1 GB/s in total, which needs local NVMe or a cache for the most-retrieved images.

**Q: Why keep full-precision vectors if the index stores PQ codes?**
**Short:** The re-rank step re-scores the shortlist with exact vectors to recover the recall that quantization loses, and index rebuilds and new codebooks are trained from them.
PQ codes give approximate distances, and recall stalls well below exact search (0.64 in §4.3). Re-scoring a shortlist of a few hundred with exact vectors lifts recall to near 0.97. The full vectors are also the input for every index rebuild, codebook retraining and resharding, so they are the durable copy of the embedding. Keep them per model version on local NVMe or a fast key-value store.

**Q: When would you choose HNSW over IVF-PQ?**
**Short:** HNSW for small or fast-changing indexes where memory is affordable, such as the delta index or per-country partitions; IVF-PQ for the billion-scale main index where memory dominates.
HNSW gives high recall at low latency and supports incremental inserts well, but stores vectors plus graph links, several times the memory of PQ codes. That suits the 24-hour delta index and small partitions. IVF-PQ compresses each vector to tens of bytes and suits the main index at billions of rows. Measure recall per byte on real queries for both before choosing.

**Q: How do you detect that query photos have drifted?**
**Short:** Assign query embeddings to the index's own IVF centroids, compare daily cluster occupancy with a baseline using PSI, and slice by query source when it crosses about 0.25.
Drift in query photos (new phones, screenshot search, seasons) appears in the embeddings before engagement moves. The IVF centroids already partition the space, so assigning each query to its nearest centroid costs almost nothing. Compare the daily occupancy distribution with a baseline using PSI; in §4.9 a 35% share of screenshots gives a PSI of 0.368. When it fires, slice by query source and app version, measure recall on a labeled sample of the new population, and add pairs for it to training.

**Q: What does the re-rank stage add on top of visual similarity?**
**Short:** Category agreement, photo quality, seller rating, price within the product group and personal signals, combined by a model trained on clicks and purchases with position bias handled.
Cosine similarity orders the shortlist by look alone. The re-ranker adds signals that predict purchase: agreement with the detected category, listing photo quality, seller rating and delivery time, price relative to the product group, and the user's price range. Pailitao reports 7.85% higher conversion from a quality-aware re-rank. Train it with logged position as a feature fixed at serving, and guard exposure by seller size.

**Q: How does "find this exact product" differ from "find similar products" in the design?**
**Short:** Exact match needs instance-level training pairs, a high grouping threshold and a match confidence; similar search tolerates category-level embeddings and a lower threshold with more diversity.
Exact match ("this lamp") needs pairs of the same item across domains and hard negatives from the same style, and it should show a confidence so the UI can say "exact match" only above a calibrated threshold. Similar search ("lamps like this") works with category-level similarity and benefits from diversity across product groups. Clarify which one the product needs, because it changes the labels, the thresholds and the success metric.

**Q: How would you support a text refinement such as "in blue"?**
**Short:** Combine the image embedding with a text embedding in a joint image-text space, or keep the product embedding for retrieval and apply the text as an attribute filter or re-rank feature.
A CLIP-style joint space lets you add a weighted text vector to the image vector and search with the result, or train a composition model on (image, text, target) triples. Web-caption embeddings are weaker at exact product identity, so many systems retrieve with the product embedding and apply "blue" as an attribute filter or re-rank feature. Check filter selectivity, because a refinement on a small category can empty the page.

**Q: What safety rules apply to visual search?**
**Short:** Block prohibited items in results, never use a photo of a person to find that person, and handle query photos as private data with short retention.
Filter prohibited items with the moderation labels at index time and in the result filter. A face or a person in the query must not be matched against people; restrict the detector to product categories and drop person crops. Treat query photos as private user data with short retention and no use for training without consent. Add these checks to the release gate for every model change.
