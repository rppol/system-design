# Deep Learning Recommenders
## 1. Concept Overview

Deep learning recommenders replace hand-crafted similarity functions and shallow matrix factorization with learned neural representations that can capture complex, non-linear interactions between users, items, and context. They are the foundation of modern large-scale recommendation systems at Google (Wide & Deep, YouTube deep candidate generation and its two-tower successors), Meta (DLRM), and Pinterest (PinSage).

The key advancement over collaborative filtering is the ability to incorporate heterogeneous features: sparse ID features (user_id, item_id, category), dense numerical features (price, age, click rate), and sequential features (last 50 items viewed) — all jointly learned in a single model. Deep models also learn cross-feature interactions automatically, eliminating manual feature engineering.

The most recent turn in this lineage reframes the problem again. SASRec and BERT4Rec (Section 4.5) already treat recommendation as sequence modeling — predict the next item from a sequence of past items — but they still predict over a fixed embedding table with one row per item ID. Meta's HSTU (Hierarchical Sequential Transduction Units, 2024) and Google's TIGER push the sequence-modeling framing one step further: instead of scoring a candidate set, the model **generates** the next item as a short sequence of discrete tokens, the same way an LLM generates text token by token. That only works if the catalogue itself can be re-expressed as a vocabulary — see Section 3.

---

## 2. Intuition

One-line analogy: Where matrix factorization gives each user and item a fixed address in latent space, a two-tower neural network gives each user a GPS coordinate computed from everything known about them right now — and each item a coordinate computed from its full description.

Mental model: The user tower is a function user_vec = f(user_id, history, context) and the item tower is item_vec = g(item_id, category, metadata). Both towers output vectors in the same d-dimensional space. Retrieval is a nearest-neighbor search in this space. The beauty: at serving time, item vectors are pre-computed and cached; only the user vector is computed on the fly.

Key insight for Wide & Deep: Memorization and generalization are complementary. A feature cross like "user searched 'action movie' AND device=mobile AND time=evening" is a strong signal for recommending a specific film — but it is too rare to be captured by a deep network alone. The wide (linear) component memorizes such rare but reliable patterns while the deep component generalizes across them.

---

## 3. Core Principles

**Representation Learning**: Learn dense vector representations (embeddings) for all categorical features (user IDs, item IDs, categories). These embeddings are trained end-to-end with the recommendation objective.

**Feature Interaction**: Deep models can learn high-order feature interactions (user age × item category × time of day) that are prohibitively expensive to enumerate manually.

**Two-Stage Architecture**: Separate the representation (towers) from the interaction (scoring). This enables efficient ANN-based retrieval for the user-item dot product while keeping model expressiveness in the towers.

**Sequential Modeling**: A user's recent interaction sequence is highly predictive of their next action. Self-attention (SASRec, BERT4Rec) or RNNs (GRU4Rec) model temporal dynamics.

**Negative Sampling**: Training data is sparse positive examples. Models need negative examples (items not clicked). Uniform negative sampling is simple but biased toward popular items. Hard negative mining (sample items the model nearly recommends) improves discrimination.

**In-Batch Negatives**: In two-tower training, use all other items in the batch as negatives for each user. Efficient — no extra sampling needed. Requires correction for sampling bias because popular items appear as negatives more often.

**The Catalogue as Vocabulary**: Every architecture above — two-tower, NCF, Wide & Deep, DeepFM, SASRec — treats "which item" as a lookup: one row of an embedding table, one class in a softmax over N items. Generative retrieval (HSTU, TIGER) instead assigns each item a short sequence of discrete tokens (a **semantic ID**, Section 4.7) drawn from a shared, much smaller vocabulary — a few thousand codebook entries instead of tens of millions of item rows. Recommendation becomes decoding: a Transformer generates the next item's token sequence the way a language model generates the next word. This is the principle that lets scaling laws start applying to recommendation at all — a two-tower model's item embedding table grows linearly with catalogue size and has no shared structure for a bigger model to exploit, while a shared token vocabulary means adding model capacity (more layers, wider attention) improves the fit for *every* item simultaneously, the same mechanism that makes a bigger LLM a better model of language rather than just a bigger lookup table.

---

## 4. Types / Architectures / Strategies

### 4.1 Two-Tower (Dual Encoder)

User tower: [user_id, demographics, watch history] → MLP → user_embedding (256-dim)
Item tower: [item_id, category, text features] → MLP → item_embedding (256-dim)
Score: dot product (or cosine similarity)
Training: sampled softmax or in-batch negatives
Serving: FAISS ANN search over pre-computed item embeddings

### 4.2 Neural Collaborative Filtering (NCF)

Combines Generalized Matrix Factorization (GMF, dot product) and MLP in parallel:
GMF: element-wise product of user and item embeddings
MLP: concatenate user+item embeddings, pass through deep MLP
Output: sigmoid(W * concat(GMF_output, MLP_output))
Directly predicts click probability (binary classification)

### 4.3 Wide & Deep

Wide part: linear model on raw + crossed features (e.g., user_country × item_category)
Deep part: MLP on dense embeddings of all features
Training: jointly optimized end-to-end
Serving: Google Play, over 10M apps scored per second at peak (14 ms multithreaded)

### 4.4 DeepFM

Factorization Machine layer: models all pairwise feature interactions via inner products of embeddings
Deep layer: MLP on concatenated embeddings
Advantage over Wide & Deep: no manual feature cross engineering; FM handles all pairwise crosses automatically

### 4.5 Sequential Models

GRU4Rec: GRU over item sequence, session-based (no persistent user profile)
SASRec: Transformer decoder (causal self-attention) over item sequence (N=50 typical)
BERT4Rec: Bidirectional Transformer (Cloze task — mask random items and predict them)

### 4.6 DLRM (Facebook/Meta)

Bottom MLP: processes dense features
Embedding tables: sparse feature lookup (user_id, item_id, category)
Feature interaction: dot product between all pairs of embedding vectors (upper triangle)
Top MLP: scores interaction output
Optimized for commodity hardware with massive embedding table sharding

### 4.7 Generative Retrieval / Semantic ID Recommenders

Every model in Sections 4.1-4.6 gives each item a **learned atomic ID** -- a row in an
`nn.Embedding(n_items, dim)` table, an arbitrary integer with no relationship to any other item's ID,
so a new item needs a freshly-initialized untrained row and starts with zero signal. Generative
recommenders replace that with a **semantic ID**: a short tuple of codebook indices produced by an
RQ-VAE over the item's content embedding, e.g. `(214, 87, 3)`. Because residual quantization is
coarse-to-fine, semantically similar items **share an ID prefix**, which is the entire cold-start
mechanism -- a brand-new item is retrievable the moment its content embedding exists. Retrieval then
stops being an ANN search and becomes **autoregressive decoding**: a sequence model conditioned on the
user's history generates the target item's tokens, with beam search over the semantic-ID tree
returning a ranked top-K without a separate ranking pass.

The mechanism in full -- RQ-VAE versus plain VQ-VAE, HSTU's target-aware attention and generative
objective, scaling laws for recommendation, a runnable tokenizer with beam-search decoding, the
memory arithmetic, and the migration path -- is in
**[Generative Recommenders](generative_recommenders.md)**.

### 4.8 DCN-V2 (Deep & Cross Network V2, Google)

Explicit, bounded-degree feature crosses learned without manual cross engineering. Wang et al.,
WWW 2021, deployed across Google's web-scale ranking systems.
Cross layer: `x_{l+1} = x_0 * (W_l x_l + b_l) + x_l`, with `*` the element-wise product and `W_l`
a full `d x d` matrix. Layer `l` models crosses up to polynomial degree `l + 1`.
DCN (V1, 2017) used a vector `w_l` in place of `W_l`, so each layer only rescales `x_0` by one
scalar; V2's matrix gives every output dimension its own weighted mix of `x_l`.
Low-rank variant: `W_l = U_l V_l^T` with rank `r`, cutting a layer from `d^2` to `2dr` parameters.
DCN-Mix routes over several low-rank experts with a gate, the same idea as MoE.
Structures: **stacked** (cross net feeds the deep net) or **parallel** (both read `x_0`, outputs
concatenated before the head).

### 4.9 DIN and DIEN (Target Attention over User Behaviour, Alibaba)

**DIN** (Zhou et al., KDD 2018): pooling the last N behaviours into one fixed user vector throws away
which part of the history matters for *this* ad. DIN scores each behaviour against the candidate
with a small MLP over `[e_i, e_t, e_i - e_t, e_i * e_t]` and sums the behaviours with those weights,
so the user vector changes per candidate. The weights are deliberately **not** softmax-normalized,
so the magnitude keeps the intensity of the interest. Also introduced Dice activation and
mini-batch aware L2 regularization (only the embedding rows present in the batch are penalized).
**DIEN** (Zhou et al., AAAI 2019): a GRU interest extractor with an auxiliary next-behaviour loss,
then an interest-evolving layer, AUGRU, in which the target-attention score scales the GRU update
gate so irrelevant behaviours barely move the hidden state.

<!-- clip same-history-new-user-vector-for-each-ad -->

### 4.10 Lifelong Sequences: SIM and TWIN (Two-Stage Search)

Target attention over every behaviour costs `O(K * L * d)` per request for `K` candidates and
history length `L`, which caps DIN-style models near `L = 10^2` to `10^3`.
**SIM** (Pi et al., CIKM 2020, Alibaba): a **General Search Unit (GSU)** cuts the lifelong history
to the behaviours relevant to the candidate (hard search by category, or soft search by embedding
inner product), then an **Exact Search Unit (ESU)** runs full target attention on that short list.
Sequences up to 54,000 behaviours. **TWIN** (Chang et al., KDD 2023, Kuaishou) fixes SIM's main
weakness: GSU and ESU used different relevance functions, so the GSU dropped behaviours the ESU
would have weighted highly. TWIN's GSU runs the same multi-head target attention as the ESU, made
affordable by splitting features into item-only ones (projections precomputed and cached per item)
and user-item cross features (folded into a cheap per-head bias). It handles `10^4` to `10^5`
behaviours; TWIN V2 (CIKM 2024) clusters the history hierarchically offline to reach about `10^6`.
How these models sit in an ads ranking stack is covered in
**[ML System Design Interview, ch. 8: Ad Click Prediction](../../book/machine_learning_system_design_interview/08_ad_click_prediction_on_social_platforms/08_ad_click_prediction_on_social_platforms.md)**.

---

## 5. Architecture Diagrams

### 5.1 Two-Tower Architecture

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    uf(["User features\nuser_id, age, last_10_items, device"]) --> ue["Embed layer"]
    ue --> umlp["User MLP\n512 -> 256 -> 256"]
    umlp --> uv(["user_vec (256)\nL2-normalized"])
    itf(["Item features\nitem_id, category, price, title_emb"]) --> ie["Embed layer"]
    ie --> imlp["Item MLP\n512 -> 256 -> 256"]
    imlp --> iv(["item_vec (256)\nL2-normalized"])
    uv --> dot(("dot"))
    iv --> dot
    dot --> score(["score\nin-batch softmax (train)\nANN search (serve)"])

    class uf,itf,uv,iv,score io
    class ue,ie,umlp,imlp train
    class dot mathOp
```

The single `dot` node is the entire interaction between the two towers, and it is worth reading
the arithmetic it stands for:

```
  score(u, i) = user_vec . item_vec = sum over d of  user_vec[d] x item_vec[d]

  because both towers end in F.normalize(out, dim=-1):
      ||user_vec|| = ||item_vec|| = 1
      =>  score(u, i) = cosine(user_vec, item_vec)  in [-1, +1]
```

**In plain terms.** "Point the user at a direction in 256-dimensional space, point every item at a
direction too, and the recommendation is whichever items point most nearly the same way."

| Symbol | What it is |
|--------|------------|
| `user_vec` | The user tower's output, one 256-number direction summarising everything known about them |
| `item_vec` | The item tower's output, same space, same 256 dimensions. Precomputed offline |
| `.` (dot product) | Multiply the two vectors element by element and add it all up. One number |
| L2 norm `= 1` | What `F.normalize` enforces — every vector is pushed onto the unit sphere, keeping only its direction |
| `cosine` | The dot product of two unit vectors. `+1` = identical direction, `0` = unrelated, `-1` = opposite |

**Walk one example.** A 4-dimensional toy to show what normalization removes:

```
  raw user vector       u = [ 3.0,  4.0,  0.0,  0.0 ]     ||u|| = sqrt(9+16) = 5.0
  raw item vector A     a = [ 6.0,  8.0,  0.0,  0.0 ]     ||a|| = sqrt(36+64) = 10.0
  raw item vector B     b = [ 0.0,  0.0,  1.0,  0.0 ]     ||b|| = 1.0

  raw dot products      u . a = 3x6 + 4x8 = 50.0
                        u . b = 0.0

  after normalizing     u_n = [0.6, 0.8, 0, 0]   a_n = [0.6, 0.8, 0, 0]   b_n = [0, 0, 1, 0]
  cosine scores         u_n . a_n = 0.36 + 0.64 = 1.0000   (same direction, perfect match)
                        u_n . b_n = 0.0000                 (orthogonal, unrelated)
```

Item A's raw dot product of `50.0` is inflated purely because its vector is twice as long, not
because it matches the user twice as well — `a` is literally `2 x u`, the same direction. Without
normalization the model can cheat by growing the embeddings of popular items until they win every
dot product regardless of direction, which is the "embedding magnitude domination" that Best
Practice 1 warns about. Normalizing throws magnitude away and keeps only the angle.

**Why this cheap interaction is the whole design.** Because the score is a plain dot product of
two independently computed vectors, `item_vec` never depends on the user — so all `N` item vectors
can be computed once in a nightly batch job and loaded into a FAISS index, and a request only pays
for one user-tower forward pass plus an ANN lookup. Any richer interaction (concatenate the two
and run an MLP, cross-attend between them) would make the item vector user-dependent and force you
to re-score all 2M items per request. That tradeoff is the subject of the last question in
Section 12.

### 5.2 Wide & Deep Architecture

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    sf(["Sparse features\nuser, item IDs"]) --> cross["Cross features\nuser_country × item_category"]
    cross --> wide["Wide linear\nFTRL, lr=0.01\nmemorizes rare crosses"]
    sf --> emb["Embedding layer"]
    df(["Dense features\nprice, age, click rate"]) --> emb
    emb --> deep["Deep MLP\n1024 -> 512 -> 256\nAdam, lr=0.001"]
    wide --> sum(("+"))
    deep --> sum
    sum --> sig["Sigmoid"]
    sig --> ctr(["CTR probability"])

    class sf,df,ctr io
    class emb,wide,deep train
    class cross,sum,sig mathOp
```

### 5.3 SASRec Sequential Model

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    seq(["Item sequence\nitem_1 .. item_N (N=50, padded)"]) --> emb["Item embeddings\n+ positional encoding"]
    emb --> attn["Causal self-attention\nmulti-head (h=2)\nposition i attends 1..i"]
    attn --> ffn["Feed-forward\nd -> 4d -> d"]
    ffn --> outp(["Output at position N\npredicts item N+1"])
    outp --> dot(("dot"))
    ie(["All item embeddings"]) --> dot
    dot --> topk(["Softmax / Top-K"])

    class seq,outp,ie,topk io
    class emb,attn,ffn train
    class dot mathOp
```

### 5.4 DLRM Feature Interaction

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    df(["Dense features\nprice, age, click rate"]) --> bmlp["Bottom MLP"]
    sf(["Sparse features\nuser_id, item_id, category"]) --> emb["Embedding tables\n(sharded across GPUs)"]
    bmlp --> inter["Pairwise dot interaction\nupper triangle of all vector pairs"]
    emb --> inter
    inter --> concat(("concat"))
    bmlp --> concat
    concat --> tmlp["Top MLP"]
    tmlp --> ctr(["CTR probability"])

    class df,sf,ctr io
    class bmlp,emb,tmlp train
    class inter,concat mathOp
```

DLRM keeps dense features in a bottom MLP and sparse IDs in sharded embedding
tables, then computes explicit pairwise dot products between every vector pair —
a more interpretable, hardware-friendly interaction than the learned crosses in DeepFM.

### 5.5 Classical Funnel vs Generative Retrieval

The side-by-side flow of the classical two-stage funnel against the generative one -- and what the
generative path buys in index simplicity versus what it spends in decode latency -- is diagrammed in
**[Generative Recommenders](generative_recommenders.md)**, Section 5.

### 5.6 Lifelong Behaviour Modeling: GSU then ESU

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    hist(["Lifelong history<br/>10^4 to 10^5 behaviours"]) --> gsu["GSU search<br/>SIM or TWIN"]
    cand(["Candidate item"]) --> gsu
    gsu --> topk(["top-k relevant behaviours"])
    topk --> esu["ESU<br/>multi-head target attention"]
    cand --> esu
    short(["Short-term sequence<br/>last 50 behaviours"]) --> din["DIN-style target attention"]
    cand --> din
    esu --> cat(("concat"))
    din --> cat
    cat --> rank["Ranking MLP / DCN-V2 head"]
    rank --> out(["pCTR / pWatch"])

    class hist,cand,short,topk,out io
    class esu,din,rank train
    class gsu base
    class cat mathOp
```

The GSU decides which behaviours the ESU ever sees, so any behaviour the GSU drops is lost no matter
how good the ESU is. That is why TWIN makes the GSU score relevance with the ESU's own attention.

---

## 6. How It Works — Detailed Mechanics

```python
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F
from dataclasses import dataclass
from typing import Optional
import numpy as np


# ─────────────────────────────────────────────────────────────────────────────
# Two-Tower Model
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class TwoTowerConfig:
    n_users: int = 1_000_000
    n_items: int = 500_000
    n_categories: int = 1000
    user_embed_dim: int = 64
    item_embed_dim: int = 64
    category_embed_dim: int = 32
    dense_user_dim: int = 8      # age, days_since_signup, etc.
    dense_item_dim: int = 4      # price, avg_rating, etc.
    output_dim: int = 256
    dropout: float = 0.1
    temperature: float = 0.07    # for in-batch contrastive loss


class UserTower(nn.Module):
    def __init__(self, cfg: TwoTowerConfig) -> None:
        super().__init__()
        self.user_embed = nn.Embedding(cfg.n_users, cfg.user_embed_dim)
        self.category_embed = nn.Embedding(cfg.n_categories, cfg.category_embed_dim)
        in_dim = cfg.user_embed_dim + cfg.category_embed_dim + cfg.dense_user_dim
        self.mlp = nn.Sequential(
            nn.Linear(in_dim, 512),
            nn.ReLU(),
            nn.Dropout(cfg.dropout),
            nn.Linear(512, 256),
            nn.ReLU(),
            nn.Dropout(cfg.dropout),
            nn.Linear(256, cfg.output_dim),
        )

    def forward(
        self,
        user_ids: torch.Tensor,          # (B,)
        fav_category_ids: torch.Tensor,  # (B,)
        dense_features: torch.Tensor,    # (B, dense_user_dim)
    ) -> torch.Tensor:
        u_emb = self.user_embed(user_ids)        # (B, user_embed_dim)
        c_emb = self.category_embed(fav_category_ids)  # (B, category_embed_dim)
        x = torch.cat([u_emb, c_emb, dense_features], dim=-1)
        out = self.mlp(x)
        return F.normalize(out, dim=-1)           # L2-normalize for cosine sim


class ItemTower(nn.Module):
    def __init__(self, cfg: TwoTowerConfig) -> None:
        super().__init__()
        self.item_embed = nn.Embedding(cfg.n_items, cfg.item_embed_dim)
        self.category_embed = nn.Embedding(cfg.n_categories, cfg.category_embed_dim)
        in_dim = cfg.item_embed_dim + cfg.category_embed_dim + cfg.dense_item_dim
        self.mlp = nn.Sequential(
            nn.Linear(in_dim, 512),
            nn.ReLU(),
            nn.Dropout(cfg.dropout),
            nn.Linear(512, 256),
            nn.ReLU(),
            nn.Dropout(cfg.dropout),
            nn.Linear(256, cfg.output_dim),
        )

    def forward(
        self,
        item_ids: torch.Tensor,         # (B,)
        category_ids: torch.Tensor,     # (B,)
        dense_features: torch.Tensor,   # (B, dense_item_dim)
    ) -> torch.Tensor:
        i_emb = self.item_embed(item_ids)
        c_emb = self.category_embed(category_ids)
        x = torch.cat([i_emb, c_emb, dense_features], dim=-1)
        out = self.mlp(x)
        return F.normalize(out, dim=-1)


class TwoTowerModel(nn.Module):
    def __init__(self, cfg: TwoTowerConfig) -> None:
        super().__init__()
        self.user_tower = UserTower(cfg)
        self.item_tower = ItemTower(cfg)
        self.temperature = cfg.temperature

    def forward(
        self,
        user_ids: torch.Tensor,
        user_cat_ids: torch.Tensor,
        user_dense: torch.Tensor,
        item_ids: torch.Tensor,
        item_cat_ids: torch.Tensor,
        item_dense: torch.Tensor,
    ) -> torch.Tensor:
        user_vecs = self.user_tower(user_ids, user_cat_ids, user_dense)  # (B, D)
        item_vecs = self.item_tower(item_ids, item_cat_ids, item_dense)  # (B, D)
        # In-batch contrastive: user i should match item i, not items j != i
        # Similarity matrix: (B, B)
        logits = (user_vecs @ item_vecs.T) / self.temperature
        return logits

    def in_batch_loss(self, logits: torch.Tensor) -> torch.Tensor:
        """Diagonal of the similarity matrix should be maximized (positive pairs)."""
        batch_size = logits.shape[0]
        labels = torch.arange(batch_size, device=logits.device)
        # Symmetric cross-entropy loss
        loss_user = F.cross_entropy(logits, labels)
        loss_item = F.cross_entropy(logits.T, labels)
        return (loss_user + loss_item) / 2


# ─────────────────────────────────────────────────────────────────────────────
# SASRec: Self-Attentive Sequential Recommendation
# ─────────────────────────────────────────────────────────────────────────────

class SASRec(nn.Module):
    """Simplified SASRec (Kang & McAuley, 2018).

    Predicts the next item given a sequence of N past items.
    Uses causal (masked) self-attention so position i only sees positions 1..i.
    """

    def __init__(
        self,
        n_items: int,
        embed_dim: int = 64,
        n_heads: int = 2,
        n_layers: int = 2,
        max_seq_len: int = 50,
        dropout: float = 0.2,
    ) -> None:
        super().__init__()
        self.item_embed = nn.Embedding(n_items + 1, embed_dim, padding_idx=0)
        self.pos_embed = nn.Embedding(max_seq_len, embed_dim)
        self.max_seq_len = max_seq_len

        encoder_layer = nn.TransformerEncoderLayer(
            d_model=embed_dim,
            nhead=n_heads,
            dim_feedforward=embed_dim * 4,
            dropout=dropout,
            batch_first=True,
        )
        self.transformer = nn.TransformerEncoder(encoder_layer, num_layers=n_layers)
        self.layer_norm = nn.LayerNorm(embed_dim)
        self.dropout = nn.Dropout(dropout)
        self.output_proj = nn.Linear(embed_dim, n_items)

    def _causal_mask(self, seq_len: int, device: torch.device) -> torch.Tensor:
        """Upper triangular mask: position i cannot attend to i+1, i+2, ..."""
        mask = torch.triu(torch.ones(seq_len, seq_len, device=device), diagonal=1)
        return mask.bool()  # True = ignore

    def forward(
        self,
        item_seq: torch.Tensor,    # (B, N) padded item ID sequences
    ) -> torch.Tensor:
        B, N = item_seq.shape
        positions = torch.arange(N, device=item_seq.device).unsqueeze(0)  # (1, N)

        x = self.item_embed(item_seq) + self.pos_embed(positions)  # (B, N, D)
        x = self.dropout(self.layer_norm(x))

        causal_mask = self._causal_mask(N, item_seq.device)  # (N, N)
        x = self.transformer(x, mask=causal_mask)            # (B, N, D)

        # Use the output at the last position to predict next item
        logits = self.output_proj(x[:, -1, :])               # (B, n_items)
        return logits

    def recommend(
        self,
        item_seq: torch.Tensor,   # (1, N) single user sequence
        top_k: int = 10,
    ) -> list[int]:
        self.eval()
        with torch.no_grad():
            logits = self.forward(item_seq)  # (1, n_items)
            scores = logits[0]
            # Mask already interacted items
            for item_id in item_seq[0]:
                if item_id.item() != 0:
                    scores[item_id] = float("-inf")
            top_items = torch.topk(scores, k=top_k).indices.tolist()
        return top_items


# ─────────────────────────────────────────────────────────────────────────────
# Wide & Deep
# ─────────────────────────────────────────────────────────────────────────────

class WideAndDeep(nn.Module):
    """Wide & Deep for click-through rate prediction.

    Wide part: linear model on raw + crossed sparse features
    Deep part: MLP on concatenated embeddings of sparse + dense features
    """

    def __init__(
        self,
        n_users: int,
        n_items: int,
        n_wide_features: int,    # number of wide (raw + cross) binary features
        embed_dim: int = 32,
        dense_feature_dim: int = 10,
        deep_hidden: tuple[int, ...] = (1024, 512, 256),
    ) -> None:
        super().__init__()
        # Wide part
        self.wide = nn.Linear(n_wide_features, 1, bias=True)

        # Deep part
        self.user_embed = nn.Embedding(n_users, embed_dim)
        self.item_embed = nn.Embedding(n_items, embed_dim)
        deep_input_dim = embed_dim * 2 + dense_feature_dim
        layers: list[nn.Module] = []
        in_dim = deep_input_dim
        for h in deep_hidden:
            layers += [nn.Linear(in_dim, h), nn.ReLU(), nn.Dropout(0.1)]
            in_dim = h
        self.deep = nn.Sequential(*layers)
        self.deep_output = nn.Linear(in_dim, 1)

        # Combined output
        self.output = nn.Sigmoid()

    def forward(
        self,
        wide_features: torch.Tensor,    # (B, n_wide_features) binary sparse features
        user_ids: torch.Tensor,          # (B,)
        item_ids: torch.Tensor,          # (B,)
        dense_features: torch.Tensor,   # (B, dense_feature_dim)
    ) -> torch.Tensor:
        wide_out = self.wide(wide_features)                      # (B, 1)
        u_emb = self.user_embed(user_ids)                        # (B, embed_dim)
        i_emb = self.item_embed(item_ids)                        # (B, embed_dim)
        deep_in = torch.cat([u_emb, i_emb, dense_features], dim=-1)
        deep_out = self.deep_output(self.deep(deep_in))         # (B, 1)
        logit = wide_out + deep_out
        return self.output(logit).squeeze(-1)                    # (B,) CTR probability


# ─────────────────────────────────────────────────────────────────────────────
# Hard Negative Mining for Two-Tower Training
# ─────────────────────────────────────────────────────────────────────────────

def mine_hard_negatives(
    user_vecs: np.ndarray,    # (B, D) current user embeddings
    item_vecs: np.ndarray,    # (N_items, D) all item embeddings
    positive_item_ids: list[int],
    n_hard_negatives: int = 4,
    n_easy_negatives: int = 4,
) -> list[int]:
    """Select hard negatives: items with high similarity to user but not interacted.

    Hard negatives improve model discrimination at the boundary.
    Mixing hard and easy negatives prevents training collapse.
    """
    # Compute similarity to all items
    similarities = user_vecs @ item_vecs.T       # (B, N_items)
    positive_set = set(positive_item_ids)

    hard_negs: list[int] = []
    for b in range(len(user_vecs)):
        sims = similarities[b].copy()
        # Zero out positives
        for pos in positive_set:
            sims[pos] = -np.inf
        # Top similar non-positive items = hard negatives
        top_hard = np.argpartition(sims, -n_hard_negatives)[-n_hard_negatives:]
        hard_negs.extend(top_hard.tolist())

    # Easy negatives: random items not in positives
    all_items = set(range(len(item_vecs)))
    available = list(all_items - positive_set)
    easy_negs = np.random.choice(available, size=n_easy_negatives, replace=False).tolist()

    return hard_negs + easy_negs
```

### Decoding the In-Batch Contrastive Loss

`TwoTowerModel.forward` and `in_batch_loss` together are two lines of arithmetic:

```
  logits = (user_vecs @ item_vecs.T) / temperature        # (B, B) similarity matrix
  loss   = cross_entropy(logits, labels=[0, 1, 2, ..., B-1])
```

**What this actually says.** "Build the full grid of every user in the batch against every item in
the batch, then ask each user to pick their own item out of the lineup."

The `labels = arange(B)` is doing quiet work: it declares that user `0`'s correct answer is item
`0`, user `1`'s is item `1`, and so on — the diagonal of the matrix is the positives and
everything off-diagonal is a negative that arrived for free.

| Symbol | What it is |
|--------|------------|
| `user_vecs @ item_vecs.T` | The `(B, B)` grid. Entry `[i][j]` is the cosine score of user `i` against item `j` |
| diagonal `[i][i]` | The true pair — user `i` and the item they actually interacted with |
| off-diagonal `[i][j]` | A free negative: item `j` belongs to a different user in this batch |
| `temperature` | Divisor that sharpens or flattens the scores before softmax. `0.07` here |
| `cross_entropy` | Softmax over each row, then `-log` of the probability on the diagonal |
| symmetric `(loss_user + loss_item) / 2` | Also run it column-wise so items must find their user too |

**Walk one example.** One row of the grid, `B = 4`, cosines already computed by the towers. Watch
what `temperature` does to the identical raw scores:

```
                              item 1     item 2     item 3     item 4
  cosine similarity            0.8000     0.6000     0.3000     0.1000
                              (positive)

  T = 1.00   logits            0.8000     0.6000     0.3000     0.1000
             softmax           0.3422     0.2802     0.2076     0.1700
             loss = -log(p1) = 1.0722         <- barely distinguishes the positive

  T = 0.07   logits           11.4286     8.5714     4.2857     1.4286
             softmax           0.9449     0.0543     0.0007     0.0000
             loss = -log(p1) = 0.0566         <- positive clearly wins
```

Dividing by `0.07` multiplies every score by `14.3`, so a `0.20` cosine gap becomes a `2.86` logit
gap and softmax turns it into a `0.94` vs `0.05` verdict. At `T = 1.0` the positive gets only
`34%` of the mass and the gradient is dominated by "make everything a bit more separable"; at
`T = 0.07` the gradient concentrates on the few negatives that were nearly confused with the
positive. Cosine is bounded in `[-1, +1]`, so without a small temperature the logits can never
spread far enough for softmax to be decisive — that boundedness is the real reason L2-normalized
towers need a temperature and unnormalized ones often do not.

**Why the free negatives are such a good deal.** At `B = 1024` each user is scored against `1023`
negatives at the cost of a single `(1024, 1024)` matrix multiply — `1,048,576` scored pairs from
`2048` tower forward passes. Explicit negative sampling would need 1023 extra item-tower
evaluations per user. This is the same superlinear payoff that makes contrastive learning cheap,
and it is why batch size is a *quality* hyperparameter here, not just a throughput one: halving
the batch halves the number of negatives each user must beat.

### Decoding the logQ Sampling-Bias Correction

The free negatives are not free of bias, and the fix is one subtraction:

```
  corrected_logit(u, i) = (user_vec . item_vec) / T  -  log Q(i)

  where Q(i) = probability item i appears in a batch, proportional to its training frequency
```

**Read it like this.** "An item that shows up as a negative constantly is being punished for being
popular, not for being wrong. Hand back exactly the amount of punishment that popularity alone
explains."

| Symbol | What it is |
|--------|------------|
| `Q(i)` | Sampling probability of item `i` — how often it lands in a random batch. Popular items: high |
| `log Q(i)` | Always negative (Q is a probability), so subtracting it *raises* the logit |
| `- log Q(i)` | The credit returned to item `i`. Small for popular items, large for rare ones |
| corrected logit | What actually goes into the softmax. A popular item now weighs less as a negative than a rare one with the same score |

**Walk one example.** A blockbuster that appears in 2% of batches versus a niche item in 0.01%:

```
                        Q(i)       log Q(i)    - log Q(i)    raw logit    corrected logit
  blockbuster item     0.0200      -3.9120       3.9120        11.4286        15.3406
  niche item           0.0001      -9.2103       9.2103         1.4286        10.6389
```

The blockbuster gets back `3.91` and the niche item gets back `9.21`. Read the direction carefully,
because it is the part interviewers probe: the *rare* item is lifted more, because the one time it
was sampled it stands in for all the times it was not — so its share of the softmax denominator
grows and the blockbuster's share shrinks, which is exactly the push-away gradient the blockbuster
was over-paying. Uncorrected, the blockbuster appears as a negative in nearly every batch and accumulates
thousands of small "push away" gradients per epoch while the niche item accumulates a handful —
so the model learns to systematically underrank exactly the items most users would enjoy. That is
the Pitfall 1 failure, and the correction is cheap: one precomputed frequency table, one
subtraction per logit.

<!-- clip popular-item-is-pushed-away-in-every-batch -->

### Decoding Embedding-Table Sizing

The arithmetic behind Pitfall 2 and the Section 14 index budget is the same three-factor product:

```
  table bytes = n_rows  x  embed_dim  x  bytes_per_float

  where bytes_per_float = 4 for float32, 2 for float16, 1 for int8
```

**Put simply.** "Every distinct ID you give a private vector costs one row, and every row costs
`dim x 4` bytes — the bill is set at design time by how many IDs you admit and how wide you make
them."

| Symbol | What it is |
|--------|------------|
| `n_rows` | Vocabulary size — how many distinct IDs get their own embedding |
| `embed_dim` | Width of each vector. The single most expensive knob, because it multiplies everything |
| `bytes_per_float` | `4` for float32. Halved by fp16, quartered by int8 quantization |
| result | Pure parameter memory, before optimizer state. Adam adds 2 more copies on top |

**Walk one example.** The Pitfall 2 model, and the two fixes it lists:

```
  configuration                                rows        dim   bytes    total
  ------------------------------------------------------------------------------
  50M users + 10M items, dim 128           60,000,000      128     4     30.72 GB
  hash users into 5M buckets               15,000,000      128     4      7.68 GB
  keep all rows, halve dim to 64           60,000,000       64     4     15.36 GB

  Section 14 serving index:  2M items x 256-dim x 4 bytes  =  2.048 GB
```

`30.72 GB` of parameters will not fit an 80 GB A100 once Adam's momentum and variance buffers
triple it to roughly `92 GB` — which is why the pitfall reports an out-of-memory failure. Note
that hashing to 5M buckets saves `23.04 GB` while halving the dimension saves only `15.36 GB`:
attacking `n_rows` beats attacking `embed_dim` here because the user vocabulary is what is
oversized, not the vector width. The Section 14 index is a different question again — `2.048 GB`
of item vectors is a serving-side RAM number with no optimizer state behind it, which is why a
256-dim index over 2M items is unremarkable while a 128-dim table over 60M IDs is fatal.

### Decoding the DLRM Pairwise Interaction

The `inter` node in Section 5.4 — "upper triangle of all vector pairs" — is a count:

```
  n vectors  =  1 (bottom MLP output)  +  number of sparse embedding tables

  explicit interactions = n(n - 1) / 2      # every unordered pair, dot-producted
```

**What it means.** "Take every vector the model has produced, dot every one against every other
one exactly once, and feed that list of numbers to the top MLP."

| Symbol | What it is |
|--------|------------|
| `n` | Total vectors entering the interaction layer. All must share one dimension for the dots to work |
| `n(n-1)/2` | Number of unordered pairs — the upper triangle of the `n x n` dot-product matrix |
| upper triangle | Skips the diagonal (`v . v` is just the squared norm) and the mirror half (`a.b` = `b.a`) |
| each entry | A scalar measuring how aligned two feature representations are for this example |

**Walk one example.** The Section 5.4 configuration against the full Criteo-scale one:

```
  sparse tables            n vectors    n(n-1)/2 dot products
  -----------------------------------------------------------
  user_id, item_id,
  category  (3 tables)         4                 6
  Criteo benchmark
  (26 categorical tables)     27               351
```

The `n(n-1)/2` growth is the handshake count again — quadratic in the number of feature tables,
which is why DLRM's interaction layer is the part that stops scaling first. At 26 tables you emit
`351` scalars into the top MLP; at 60 tables (61 vectors) it would be `1,830`. This is the concrete difference
from DeepFM: FM also models all pairwise crosses, but folds them into a single sum via an algebraic
shortcut, whereas DLRM keeps all `351` numbers separate and lets the top MLP decide what each one
is worth. Keeping them separate is more expressive and far more hardware-friendly — it is one
batched matrix multiply — but it is also why the interaction output width, and therefore the top
MLP's first layer, grows quadratically with the feature count.

### DCN-V2 Cross Layer and DIN Target Attention

```python
from __future__ import annotations

import torch
import torch.nn as nn


class CrossLayerV2(nn.Module):
    """x_{l+1} = x0 * (W x_l + b) + x_l. With rank set, W = U V^T."""

    def __init__(self, dim: int, rank: int | None = None) -> None:
        super().__init__()
        if rank is None:
            self.proj: nn.Module = nn.Linear(dim, dim)
        else:
            self.proj = nn.Sequential(nn.Linear(dim, rank, bias=False), nn.Linear(rank, dim))

    def forward(self, x0: torch.Tensor, xl: torch.Tensor) -> torch.Tensor:
        return x0 * self.proj(xl) + xl


class DCNv2(nn.Module):
    """Parallel structure: cross net and deep net both read x0."""

    def __init__(self, dim: int, n_cross: int = 3, rank: int | None = None) -> None:
        super().__init__()
        self.cross = nn.ModuleList(CrossLayerV2(dim, rank) for _ in range(n_cross))
        self.deep = nn.Sequential(nn.Linear(dim, 512), nn.ReLU(), nn.Linear(512, 256), nn.ReLU())
        self.head = nn.Linear(dim + 256, 1)

    def forward(self, x0: torch.Tensor) -> torch.Tensor:
        xl = x0
        for layer in self.cross:
            xl = layer(x0, xl)
        return self.head(torch.cat([xl, self.deep(x0)], dim=-1)).squeeze(-1)


class TargetAttention(nn.Module):
    """DIN local activation unit: per-candidate weights over the behaviour sequence."""

    def __init__(self, dim: int, hidden: int = 64) -> None:
        super().__init__()
        self.mlp = nn.Sequential(nn.Linear(4 * dim, hidden), nn.PReLU(), nn.Linear(hidden, 1))

    def forward(
        self, hist: torch.Tensor, target: torch.Tensor, mask: torch.Tensor
    ) -> torch.Tensor:
        # hist (B, L, d), target (B, d), mask (B, L) with True for real behaviours
        t = target.unsqueeze(1).expand_as(hist)
        w = self.mlp(torch.cat([hist, t, hist - t, hist * t], dim=-1)).squeeze(-1)
        w = w.masked_fill(~mask, 0.0)  # no softmax: weight magnitude carries interest strength
        return (w.unsqueeze(-1) * hist).sum(dim=1)  # (B, d), differs for every candidate
```

**Decoding the cross-layer parameter cost.** Take 26 sparse features with 32-dim embeddings, so
`d = 832`:

```
DCN V1 cross layer   w, b vectors          2 * 832           =       1,664 params
DCN-V2 full rank     W (832 x 832) + b     832^2 + 832       =     693,056 params
DCN-V2 rank r = 208  U, V (832 x 208) + b  2 * 832 * 208 + 832 =   346,944 params
3 full-rank layers                         3 * 693,056       =   2,079,168 params
```

Three full-rank layers add about 2.1M parameters, small next to embedding tables measured in
billions, but the `d^2` matmul runs once per candidate. At 1,000 candidates per request that is
`1000 * 692,224 = 0.69` billion multiply-adds per layer, which is why the low-rank form exists:
`r = d/4` halves both parameters and compute.

**Decoding why lifelong sequences need a GSU.** Target attention costs `K * L * d` multiply-adds
for `K` candidates, history length `L`, width `d`:

```
full attention   K = 1,000   L = 54,000   d = 64   ->  1000 * 54000 * 64 = 3.46e9 per request
GSU + ESU        K = 1,000   L =    200   d = 64   ->  1000 *   200 * 64 = 1.28e7 per request
                                                       ratio = 270x less ESU work
```

The GSU is cheap only if its relevance score is cheap. SIM's hard search reads a precomputed
per-user, per-category index, so it costs a key lookup. TWIN keeps GSU cost down by caching the
item-side key projections offline, so the online part of the GSU is one query projection and a dot
product per behaviour.

### Generative Retrieval: RQ-VAE Tokenizer and Beam-Search Decoding

A runnable RQ-VAE tokenizer (straight-through estimator, commitment loss, residual chain) and the
beam-search decoder that walks the semantic-ID tree -- plus the arithmetic showing why `3 x 256`
codebook rows address 16.7M items where an atomic-ID table for 50M items costs 1.6B floats -- are in
**[Generative Recommenders](generative_recommenders.md)**, Section 6.

---

## 7. Real-World Examples

**YouTube Deep Candidate Generation (2016)**: Google's "Deep Neural Networks for YouTube Recommendations" paper described a candidate generation network that replaced the previous CF system. Inputs: watch history (average of video embeddings), search history, demographic features, geographic features, device, time. It is a single network, not a dual encoder: the video vectors used for serving are the output-layer embeddings of an extreme multiclass softmax over ~1M video classes, retrieved by ANN at request time. The key challenge was training scale: models with roughly a billion parameters trained on hundreds of billions of examples. Solution: candidate sampling — several thousand sampled negatives per example with importance weighting, over 100x faster than a full softmax.

**Google Play Wide & Deep (2016)**: Deployed for Google Play app recommendations. Wide component: feature crosses between app and user features (e.g., "user_installed_app=X AND query=Y"). Deep component: 32-dimensional embeddings for every categorical feature, concatenated into a ~1200-dimensional dense input, trained on over 500 billion examples. Served to over 1 billion active users, with the ranker scoring over 10 million apps per second at peak (14 ms serving latency after multithreading, versus 31 ms single-threaded). Key insight: the wide component was essential for memorizing specific user-app combinations that the deep component could not generalize from (too rare in training data); Wide & Deep gained +3.9% app acquisitions over wide-only in an online A/B test.

**Pinterest PinSage (2018)**: Graph convolutional network for pin recommendation. Treats the pin-board bipartite structure as a graph; pin embeddings are computed by aggregating neighborhood pin features via GCN. Scales to 3 billion nodes and 18 billion edges. Key innovation: importance-based neighborhood sampling (not all neighbors equally — sample proportional to random walk visit count) makes GCN tractable at Pinterest's scale.

**Sequential Modeling for Session Context**: Streaming services use sequential models to capture "session context" — the series you are currently watching matters more than your 5-year watch history. A self-attention model over the last N watched items improves same-session next-episode recommendations compared to static user embeddings; the specific window and gain are internal numbers that platforms rarely publish, so tune N on your own data.

**Alibaba DIN, DIEN and SIM (2018-2020)**: DIN serves the main traffic of Alibaba's display
advertising system and reported up to +10.0% CTR and +3.8% RPM online. DIEN, deployed in Taobao
display advertising, reported +20.7% CTR. SIM has run in the same system since 2019, modelling
behaviour sequences up to 54,000 long, with +7.1% CTR and +4.4% RPM online.

**Kuaishou TWIN (2023) and TWIN V2 (2024)**: Kuaishou's short-video ranking uses TWIN to put
`10^4` to `10^5` lifelong behaviours through a GSU that shares the ESU's attention. TWIN V2 compresses
life-cycle histories of about `10^6` items by offline hierarchical clustering and serves the primary
traffic for hundreds of millions of daily active users.

**Google DCN-V2 (2021)**: deployed in many of Google's web-scale learning-to-rank systems, trained on
billions of examples; the paper's practical lessons (low-rank cross matrices, mixture of low-rank
experts) came from those deployments.

**Generative recommenders in production**: Meta's HSTU, Shopify's 2026 commerce engine, Google's
TIGER and Snapchat's semantic-ID design are covered with their published numbers and sources in
**[Generative Recommenders](generative_recommenders.md)**, Section 7.

---

## 8. Tradeoffs

| Model | Training Cost | Serving Latency | Feature Support | Cold Start | Interpretability |
|-------|--------------|----------------|----------------|------------|-----------------|
| Two-Tower | High | Very Low (ANN) | All feature types | OK with features | Low |
| NCF | Medium | Medium | ID features only | Poor | Low |
| Wide & Deep | High | Low | All feature types | OK | Medium (wide part) |
| DeepFM | High | Low | All feature types | OK | Low |
| SASRec | High | Medium | Sequential | OK (content init) | Low |
| DLRM | Very High | High | All + interaction | OK | Very Low |
| DCN-V2 | High | Low to Medium (`d^2` per cross layer per candidate) | All + explicit bounded-degree crosses | OK | Low (cross weights inspectable) |
| DIN / DIEN | High | Medium (attention over `L` per candidate) | Sequences + target item | OK | Medium (attention weights per behaviour) |
| SIM / TWIN | Very High | Medium (GSU index + ESU on top-k) | Lifelong sequences `10^4`+ | OK | Medium |

| Design Choice | Benefit | Cost |
|--------------|---------|------|
| In-batch negatives | No extra sampling, efficient | Popularity bias in negatives |
| Hard negative mining | Better discrimination | More complex pipeline, risk of false negatives |
| Temperature scaling | Controls confidence of dot product | Requires tuning |
| L2 normalization of tower outputs | Cosine similarity instead of dot product | May lose magnitude signal |

Classical two-tower + ANN against generative semantic-ID retrieval -- on embedding-table memory,
cold start, serving cost, interpretability, scaling behaviour and migration cost -- is tabulated in
**[Generative Recommenders](generative_recommenders.md)**, Section 8.

---

## 9. When to Use / When NOT to Use

**Use two-tower when:**
- Catalog > 1M items (ANN retrieval required)
- You have rich user and item features beyond IDs
- Retrieval recall@100 > 95% is the primary goal
- Infrastructure supports FAISS or equivalent ANN

**Use Wide & Deep / DeepFM when:**
- You have both sparse (categorical) and dense (numerical) features
- Feature crosses are important (e.g., location × category)
- You are building a ranking model (not retrieval) — scoring 100s of candidates

**Use DCN-V2 when:**
- The ranker's input is a wide concatenation of embeddings and dense features, and DeepFM's
  pairwise-only crosses underfit
- You want explicit crosses of known maximum degree (number of cross layers + 1) without hand-written
  crosses; use the low-rank form when `d` is above a few hundred

**Use DIN-style target attention when:**
- Users have diverse interests and the candidate decides which part of the history matters
  (e-commerce, ads, short video)
- You rank hundreds to low thousands of candidates per request; the attention runs once per candidate

**Use SIM / TWIN (two-stage search) when:**
- Histories run to `10^4` behaviours or more and long-term interests carry signal the last 50
  behaviours miss
- You can maintain an offline per-user behaviour index (SIM) or a per-item projection cache (TWIN)

**Use SASRec when:**
- User interaction sequence is informative (e-commerce, video streaming, music)
- Session context matters (last N actions predict next action)
- You can tolerate O(N^2) attention complexity for sequence length N

**Do NOT use deep models when:**
- Training data is sparse (<100K interactions) — simpler MF will outperform
- Serving latency budget is <5ms — two-tower ANN is fine, but deep rankers are not
- Team lacks ML infrastructure to train, serve, and monitor neural models

**Do NOT use BERT4Rec for very long sequences:**
Bidirectional attention is O(N^2) in sequence length. For sequences longer than 200 items, SASRec (causal attention) or hierarchical approaches are preferred.

**Generative retrieval** is worth it when the catalogue is huge and cold-start-heavy, you can afford
sequential decode latency instead of a sub-5ms ANN lookup, and you have good content embeddings to
tokenize. It is the wrong move against a small, stable catalogue with a mature ranker, or before the
team can operate the tokenizer as its own versioned artifact. Full lists in
**[Generative Recommenders](generative_recommenders.md)**, Section 9.

---

## 10. Common Pitfalls

**Pitfall 1 — Sampling bias in in-batch negatives**: A two-tower model trained with in-batch negatives systematically underranked the head of the catalog — blockbusters that most users enjoy stopped appearing in retrieval. Root cause: negatives arrive in proportion to popularity, so a popular item shows up as a negative in nearly every batch and absorbs thousands of small push-away gradients per epoch while a tail item absorbs a handful. The raw batch softmax is therefore a biased estimator of the full softmax. Fix: apply the logQ correction — subtract log Q(i), the item's batch-sampling probability, from each logit so every sampled negative is reweighted back to its full-softmax contribution.

**Pitfall 2 — Embedding table size explosion**: A Wide & Deep model was built with embedding_dim=128 for 50M user IDs and 10M item IDs. Embedding tables alone: (50M + 10M) * 128 * 4 bytes = 30GB. Exceeded GPU memory. Fix: use feature hashing (hash user_id to a bucket of size 5M), reduce embedding dim for high-cardinality features, or use embedding pruning for rare IDs.

**Pitfall 3 — Gradient mismatch between wide and deep in Wide & Deep**: The wide part (linear, few parameters) received enormous gradients because it must learn quickly; the deep part (millions of parameters) received small gradients. Training was unstable — the wide part learned to near-zero all deep outputs, becoming the sole predictor. Fix: use different learning rates for wide (0.01 via FTRL) and deep (0.001 via Adam); this is exactly what the original Wide & Deep paper specifies and many re-implementations miss.

**Pitfall 4 — Not sharing category embeddings between user and item towers**: A team used independent category embedding tables for the user tower and item tower. The user's "favorite category = Electronics" and the item's "category = Electronics" got different representations. The model could not align them in the shared embedding space. Fix: use a shared category embedding table across both towers — the same category ID maps to the same vector.

**Pitfall 5 - Right-padding makes the model predict from a padding token**: SASRec was deployed with right-padding (padding tokens at the end of sequences). The causal mask kept the real items clean, because no position reads a later one, but the model predicts from the last position (`x[:, -1, :]`), and for each history shorter than N that position is a padding token. The prediction then comes from a padding slot and not from the last real item, so users with short histories got poor recommendations. Fix: use left-padding for causal sequence models (padding at the beginning, real items at the end), and apply attention masking to ignore padding tokens.

**Pitfall 6 - Softmax-normalizing DIN attention weights**: A team re-implemented DIN with a softmax
over behaviour scores, as in a Transformer. A user with one relevant behaviour among 300 and a user
with 40 relevant behaviours produced user vectors of similar magnitude, so the ranker lost the
strength-of-interest signal and heavy category buyers ranked no higher than casual browsers. Fix:
keep the raw MLP scores as weights (the DIN paper drops softmax for this reason), and mask padding
to zero rather than to `-inf`.

**Pitfall 7 - GSU and ESU disagree on relevance**: A SIM-style two-stage model used category hard
search in the GSU. Users who watched cooking videos tagged under "lifestyle" never had those
behaviours retrieved for a "food" candidate, so the ESU never saw the strongest evidence. Offline AUC
improved only marginally as history length grew from `10^3` to `10^4`. Fix: score GSU relevance with
the ESU's own attention (TWIN), or at least a soft embedding search trained jointly, and on a sample of requests
run full attention offline to check how many of its highest-weight behaviours the GSU retrieved.

**Pitfalls specific to generative retrieval** -- tokenizer collapse when codebooks are undersized,
tokenizer drift after the content-embedding model is retrained, and offline recall wins that do not
survive an A/B test because the downstream ranker was trained on the old candidate distribution --
are written up with their incidents and fixes in
**[Generative Recommenders](generative_recommenders.md)**, Section 10.

**Pitfall 1 as code: in-batch negatives without sampling-bias correction.**

```python
# BROKEN: popular items appear as negatives far more often than their share of the catalogue
import torch
import torch.nn.functional as F

logits = user_emb @ item_emb.T / tau                          # [B, B]
loss = F.cross_entropy(logits, torch.arange(logits.size(0), device=logits.device))
```

```python
# FIX: logQ correction -- subtract each in-batch item's log sampling probability
log_q = torch.log(item_freq[item_ids] / item_freq.sum())       # streaming estimate in production
logits = user_emb @ item_emb.T / tau - log_q[None, :]
loss = F.cross_entropy(logits, torch.arange(logits.size(0), device=logits.device))
```

An item that appears in 1% of batches is used as a negative for every other user in those batches, so the model learns to push popular items down. Recall on head items drops and nothing in the loss explains it. The logQ correction (Yi et al., RecSys 2019) removes the sampling probability from the logits, so the softmax approximates the full-catalogue one again.

---

## 11. Technologies & Tools

| Tool | Use Case |
|------|----------|
| PyTorch | Two-tower, SASRec, NCF — custom deep models |
| TensorFlow Recommenders (TFRS) | Two-tower with built-in retrieval tasks, Google's framework |
| RecBole | Benchmark 100+ models including NCF, BERT4Rec, SASRec |
| FAISS | ANN index for two-tower retrieval |
| PyTorch Geometric | Graph-based models (PinSage) |
| Merlin (NVIDIA) | GPU-accelerated recommendation training (DLRM at scale) |
| TorchRec (PyTorch) | Sharded embedding tables; `CrossNet`, `LowRankCrossNet`, `LowRankMixtureCrossNet` in `torchrec.modules.crossnet` for DCN-V2 |
| `tfrs.layers.dcn.Cross` | DCN-V2 cross layer; `projection_dim` sets the low-rank size (docs note `d/4` kept accuracy) |
| Triton Inference Server | Serving deep models at low latency |
| Feast / Tecton | Feature stores for user and item dense features |
| Weights & Biases | Experiment tracking for hyperparameter search |

---

## 12. Interview Questions with Answers

**Q: How does a two-tower model work for recommendation retrieval?**
**Short:** A two-tower model scores users and items via separate networks whose output vectors combine by dot product.

A two-tower model has a user tower and an item tower, each a separate neural network. The user tower takes user features (user ID, demographics, interaction history) and outputs a dense vector. The item tower takes item features (item ID, category, metadata) and outputs a dense vector of the same dimension. During training, the score for a (user, item) pair is their dot product, and training maximizes the score for observed (user, item) interactions using in-batch negatives or sampled softmax. At serving time, all item vectors are pre-computed and stored in a FAISS index; only the user vector is computed per request, and ANN search returns the top candidates in milliseconds.

**Q: What are in-batch negatives and why are they used in two-tower training?**
**Short:** In-batch negatives reuse other users' positive items in the batch as free negative examples for training.

In-batch negatives use all other items in the training batch as negative examples for each user. If batch size is 1024, each user sees 1023 negative items (the positive items of other users in the batch). This is efficient because no extra negative sampling is needed — the batch naturally provides negatives. The loss is cross-entropy: the model must identify the one true positive item among all items in the batch. The caveat: popular items appear as negatives more often than rare items, creating a biased estimator. Correction: logQ correction (subtract log(Q(item)) from the score, where Q is the sampling probability proportional to item frequency).

**Q: What is the difference between DeepFM and Wide & Deep?**
**Short:** DeepFM replaces Wide & Deep's manual feature crosses with an automatically learned Factorization Machine component.

Both combine a component for feature interactions with a deep MLP. Wide & Deep uses a manually crafted linear model for the "wide" part, requiring feature engineering (explicitly defining feature crosses). DeepFM replaces the wide linear model with a Factorization Machine that automatically models all pairwise feature interactions via learned embeddings — no manual cross feature specification. DeepFM is generally preferred when the team cannot enumerate all relevant feature crosses manually. Wide & Deep is preferred when domain knowledge can specify a small set of high-impact crosses.

**Q: Why does DIN not softmax-normalize its attention weights over user behaviours?**
**Short:** Softmax forces weights to sum to 1, which erases how strongly a user is interested; DIN keeps raw scores so many relevant behaviours give a larger vector.

DIN keeps the raw scores from its local activation unit so the pooled vector's magnitude reflects interest intensity. With softmax, a user with one relevant behaviour among 300 and a user with 40 relevant behaviours both get weights summing to 1, so the pooled vectors look alike and the ranker cannot tell a heavy buyer of the category from a casual one. The unit is a small MLP over `[e_i, e_t, e_i - e_t, e_i * e_t]` for behaviour `e_i` and target `e_t`, so the same history yields a different user vector for every candidate. Practical note: padding must be masked to weight 0, not `-inf`, because there is no softmax to absorb it.

**Q: What does a DCN-V2 cross layer compute, and how does it differ from DCN V1 and DeepFM?**
**Short:** It computes x_{l+1} = x0 * (W x_l + b) + x_l with a full matrix W, giving explicit crosses whose degree grows by one per layer; V1 used a vector, DeepFM only pairwise.

The DCN-V2 layer is `x_{l+1} = x_0 * (W_l x_l + b_l) + x_l`, element-wise product with the input, plus a residual. Stacking `L` layers gives explicit polynomial crosses up to degree `L + 1`. DCN V1 used a vector `w_l`, so `x_l^T w_l` is a single scalar and each layer only rescales `x_0`, which is a rank-1 cross and too weak in practice. DeepFM's FM part models only degree-2 crosses through embedding inner products. A full `W` costs `d^2` per layer, about 692K parameters at `d = 832`, and the same multiply-adds per candidate, so production uses the low-rank form `W = U V^T` (`2dr` parameters) or the mixture of low-rank experts. Pick the number of cross layers from the crossing degree you need, typically 2 to 4.

**Q: How do SIM and TWIN model user histories of tens of thousands of behaviours?**
**Short:** A General Search Unit cuts the lifelong history to the top-k behaviours relevant to the candidate, then an Exact Search Unit runs full target attention on that short list.

Full target attention over `L` behaviours for `K` candidates costs `K * L * d`, about 3.5e9 multiply-adds at `K = 1,000`, `L = 54,000`, `d = 64`, so it cannot run online. SIM (Alibaba, CIKM 2020) splits it: the GSU retrieves behaviours by category (hard search) or embedding similarity (soft search), and the ESU applies DIN-style attention to the few hundred that survive, a 270x cut at `k = 200`. The weakness is that the GSU and ESU use different relevance functions, so the GSU can drop behaviours the ESU would weight highly. TWIN (Kuaishou, KDD 2023) makes the GSU use the ESU's own multi-head target attention, kept cheap by caching item-side projections offline and folding user-item cross features into a per-head bias. To measure the consistency gap, run full attention offline on a sample of requests and check what fraction of its top-weighted behaviours the GSU retrieved.

**Q: How does SASRec differ from BERT4Rec for sequential recommendation?**
**Short:** SASRec uses causal attention for fast single-pass next-item inference; BERT4Rec uses bidirectional masked prediction.

SASRec uses a Transformer decoder with causal (left-to-right) self-attention: each position can only attend to past positions. It is trained to predict the next item given all previous items. BERT4Rec uses bidirectional self-attention (like BERT) with a masked item prediction objective: random items in the sequence are masked and the model predicts them from both past and future context. SASRec is better for online inference (only one forward pass to predict the next item), while BERT4Rec can capture bidirectional context but requires masking at serving time (mask the last item and predict it).

**Q: Explain the temperature parameter in contrastive learning for two-tower models.**
**Short:** A small softmax temperature sharpens the similarity distribution, forcing the positive pair's score to stand out.

The temperature parameter T scales the dot product similarity before softmax: logits = dot(user_vec, item_vec) / T. Small T (e.g., 0.07) sharpens the distribution — the model has high confidence that one item is clearly positive and all others are negative. Large T softens the distribution. In practice, a small temperature (0.05–0.1) works best for retrieval models because it forces the model to maximize the similarity for the positive pair relative to negatives. Annealing temperature during training (starting high, decreasing) can help avoid local minima early in training.

**Q: How would you handle the embedding table memory problem for a 1B user recommendation model?**
**Short:** Feature hashing, frequency-based pruning, and table sharding keep billion-user embedding tables within memory budgets.

Strategy 1: Feature hashing — hash user IDs into a smaller bucket space (e.g., 10M buckets for 1B users). Hash collisions mean some users share embeddings, but the loss is small for high-cardinality features. Strategy 2: Frequency-based pruning — only maintain separate embeddings for users with more than K interactions; hash rare users into shared buckets. Strategy 3: Embedding compression — reduce dimension for high-cardinality features and use higher dimensions for low-cardinality features with higher predictive power. Strategy 4: Model parallelism — shard embedding tables across GPUs; each GPU holds a subset of the embedding table, and embeddings are gathered from remote GPUs during forward pass (DLRM approach).

**Q: What is hard negative mining and when is it beneficial?**
**Short:** Hard negative mining trains on near-miss items to teach the model finer distinctions than random negatives allow.

Hard negatives are items that are similar to the user's preferred items but are not actually positive (the user did not interact with them). Training with only random negatives means the model easily distinguishes the positive from completely irrelevant items. Hard negatives force the model to learn fine-grained distinctions. Mining: after a training epoch, compute user-item similarities; for each user, the top-K most similar non-positive items are hard negatives for the next epoch. Benefit: improves recall@K for similar items (the "hard" region of the embedding space). Risk: false hard negatives — items the user would actually like but has not yet seen — can harm training. Mitigation: mix 50% hard and 50% random negatives.

**Q: How does Wide & Deep handle the memorization-generalization tradeoff?**
**Short:** Wide & Deep's linear part memorizes rare feature crosses while its deep part generalizes across unseen combinations.

The wide linear part memorizes rare but reliable feature crosses while the deep part generalizes across them, and joint training keeps both contributing. The wide part memorizes specific feature combinations by directly modeling raw and crossed features — e.g., "if user installed Word AND searched for Excel, show Excel App." These combinations are rare but highly predictive. A deep neural network would rarely see this exact combination in training and cannot generalize to it reliably. The deep part generalizes across features it has not seen together by learning dense representations — e.g., "productivity apps" cluster together in embedding space. Joint training ensures both components complement each other rather than one dominating.

**Q: How do you evaluate a two-tower retrieval model?**
**Short:** Two-tower retrieval is evaluated primarily with Recall@K against a temporal train/test split.

Primary metric: Recall@K — what fraction of the true positive items appear in the top-K retrieved candidates. Target: Recall@100 > 95% (so the ranking stage has enough good candidates). Also measure: Hit@1 (fraction of users for whom the true positive item is ranked #1, useful for next-item prediction tasks), and catalog coverage. Use temporal evaluation: train on interactions before date T, evaluate on interactions at T+1 to T+7. Compare against an ALS baseline — two-tower with features should outperform ALS significantly when item content features are informative.

**Q: What causes the "representation collapse" problem in two-tower models?**
**Short:** Representation collapse is when user and item embeddings converge to one point, making similarity scores uniform.

Representation collapse occurs when user and item embeddings all converge to nearly the same vector, making similarity scores uniform. Root cause: the in-batch contrastive loss can be minimized by collapsing all representations to a single point because every pair (user, item) becomes equally similar. Prevention: L2 normalization forces representations onto the unit hypersphere, preventing magnitude collapse; temperature scaling with small T prevents uniform similarity; batch normalization of intermediate layers. Symptoms: if the standard deviation of pairwise similarities approaches zero during training, collapse is occurring.

**Q: How would you incorporate real-time user signals (last 3 clicks) into a two-tower model?**
**Short:** Recent clicks feed the user tower via pooled or attention-weighted embeddings of the last few interacted items.

The user tower input should include a "recent interaction sequence" feature. Two approaches: (1) average pooling — compute the mean of the item embeddings for the last 3 clicked items and concatenate with the static user embedding. This is cheap and effective. (2) Attention pooling — learn an attention weight over the recent items conditioned on the user's static embedding, allowing the model to weight recent clicks differently. At serving time, the last 3 item IDs are fetched from a real-time store (Redis, with TTL 1 hour), their embeddings looked up, pooled, and fed into the user tower. The user vector is computed per request — not pre-cached — which adds ~3ms to latency.

**Q: What is the role of the output dimension in a two-tower model?**
**Short:** The output dimension trades embedding expressiveness against FAISS index size and ANN search latency.

The output dimension D determines the resolution of the embedding space. Larger D allows the model to encode more user/item attributes but increases memory (FAISS index size = N_items * D * bytes) and ANN search time. Smaller D compresses information but may lose fine-grained distinctions. Typical values: 64–512 dimensions. In practice, 256 is a common default. Important: both towers must output the same dimension for dot product computation. The output layer is L2-normalized so the dot product equals cosine similarity, which is scale-invariant.

**Q: How does DLRM (Facebook) handle the interaction between sparse and dense features?**
**Short:** DLRM computes explicit pairwise dot products between dense and sparse embeddings before a final top MLP.

DLRM first processes dense features through a "bottom MLP" producing a dense vector. Sparse features (user ID, item ID, category) are looked up in embedding tables to produce vectors of the same dimension as the bottom MLP output. Then explicit feature interactions are computed: the dot product of all pairs of these vectors (bottom MLP output + all sparse embeddings), forming the upper triangle of the interaction matrix. This explicit interaction layer is then fed into a "top MLP" that produces the final prediction. The explicit interaction design is more interpretable than learned interactions in DeepFM and is highly optimized for commodity CPU/GPU hardware.

**Q: How do you prevent overfitting in embedding tables for rare items?**
**Short:** Regularization, dropout, and content-based initialization prevent rare item embeddings from overfitting.

Rare items have very few training examples, so their embedding vectors can overfit to those few interactions. Strategies: (1) L2 regularization on embedding weights — penalize large embedding magnitudes; (2) dropout on embeddings — randomly zero out embedding dimensions during training; (3) frequency-based initialization — initialize rare item embeddings as the average of their content features or their category embedding, giving a better starting point; (4) embedding sharing — items in the same category share part of their embedding representation via a shared category embedding; (5) minimum frequency threshold — items with fewer than K interactions use a special "unknown" embedding rather than a dedicated entry.

**Q: Describe the serving architecture for a two-tower model in production.**
**Short:** Two-tower serving precomputes item vectors offline and computes only the user vector at request time via ANN search.

Offline: item tower runs as a batch job (nightly or streaming) over the full item catalog, computing and storing item_vectors (N_items x D) in a FAISS IVF index (sharded across machines for large catalogs). Online: (1) fetch user features from feature store (<1ms); (2) run user tower inference (GPU, ~3ms); (3) ANN search in FAISS (CPU cluster, ~5ms, returns top 500); (4) filter already-interacted items (Redis set lookup, ~1ms); pass candidates to ranking stage. Total retrieval latency: ~10ms. Item FAISS index rebuild triggered by: new items added, existing items metadata changed, or daily refresh. FAISS IVF with nprobe=64 achieves ~95% recall@100 at ~5ms latency on 10M vectors.

**Q: What is the sampling bias problem in two-tower training with in-batch negatives?**
**Short:** In-batch negatives underrank popular items since they appear disproportionately as negatives; logQ correction fixes it.

When using in-batch negatives, popular items appear as negatives for many users in the batch (because they frequently appear as positives for other users). The model is trained to push popular items away from most user vectors, even though popular items are often actually relevant to many users. This causes the trained model to systematically underrank popular items at serving time. Fix: logQ correction — subtract log(Q_i) from the dot product score during training, where Q_i is the item's sampling probability (proportional to its training frequency). This removes the popularity bias from the gradient signal.

**Q: How would you design a two-tower model to handle new items (item cold start)?**
**Short:** Content-only item towers let new items get vectors immediately, refined later once interactions accumulate.

Design the item tower to operate purely on content features — no item ID embedding (or use it only as a residual when available). The item tower takes: category embedding, text embedding (from pre-trained language model), numerical features (price, rating). At serving time, new items can immediately receive a vector from the content-only item tower without needing interaction history. As interactions accumulate, a fine-tuning step or online update adds the item ID embedding as a correction term. This is the "content-based initialization → collaborative refinement" pattern used at platforms with high item turnover (news, e-commerce).

**Q: Why does a two-tower model cap accuracy compared to a single-tower cross-attention ranker?**
**Short:** Two towers never interact before the dot product, so they cannot learn fine-grained cross-feature interactions.

The two towers never interact until the final dot product, so the model cannot learn fine-grained user-item feature crosses that a cross-attention ranker captures. This "late interaction" is exactly the property that makes item vectors precomputable and ANN-searchable, but it forfeits expressiveness — the score is just a dot product of two independently computed vectors. That is why production stacks use two-tower for cheap high-recall retrieval (top-500) and then a heavier cross-feature ranker (Wide & Deep, DLRM) to re-score those candidates for the final ordering.


---

## 13. Best Practices

1. L2-normalize user and item tower outputs — this converts dot product to cosine similarity and prevents embedding magnitude domination.
2. Use separate learning rates for embedding tables and MLP layers — embeddings need smaller LR than dense weights.
3. Apply logQ correction when using in-batch negatives — prevents popularity bias from contaminating gradients.
4. Mix hard negatives (50%) and easy negatives (50%) — pure hard negatives cause training instability.
5. Share category/brand embedding tables between user and item towers — ensures semantically aligned representations.
6. Start with a simpler two-tower architecture before adding complexity (DeepFM, attention pooling) — diminishing returns kick in fast.
7. Monitor cosine similarity distribution during training — if std of similarities collapses, representation collapse is occurring.
8. Cache item vectors with TTL matching catalog update frequency — stale item vectors cause silent recommendation quality degradation.
9. Evaluate recall@100 (retrieval quality) separately from NDCG@10 (ranking quality) — they require different optimizations.
10. For sequences, left-pad rather than right-pad — causal attention models should have real items at the rightmost positions.
11. Ship generative retrieval (semantic IDs) as an *additional* candidate source merged alongside the incumbent two-tower, never as a day-one replacement; this is the migration that actually works, because it lets the ranker and the online metrics adapt to the new candidate distribution ([Generative Recommenders](generative_recommenders.md) Pitfall 3) before the incumbent is retired.
12. Version the item tokenizer as its own artifact tied to the content-embedding model that feeds it, and re-tokenize the catalogue whenever either changes; an untracked tokenizer drifts silently ([Generative Recommenders](generative_recommenders.md) Pitfall 2).

---

## 14. Case Study

**Problem**: A video streaming service (50M users, 2M videos, 500M watch events/month) wants to replace its ALS-based homepage recommendations with a neural two-tower model to incorporate rich content features (genres, director, cast, plot embeddings) and improve cold-start handling for new video releases (500 new titles/week).

**Architecture**:

```mermaid
%%{init: {'flowchart': {'curve': 'basis', 'nodeSpacing': 45, 'rankSpacing': 55}}}%%
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    uf(["User tower inputs<br/>user_id (64), age group (16)<br/>country (16), device (8)<br/>recent_10_videos avg pool (64)<br/>dense: watch_rate, days_since_signup, n_watches_log"]) --> umlp["User MLP<br/>171 -> 256 -> 256"]
    umlp --> un["L2-normalize"]
    itf(["Item tower inputs<br/>video_id (64), genre (32)<br/>director (16), BERT text embed (128, frozen)<br/>release_year (1, normalized)<br/>dense: avg_rating, n_views_log"]) --> imlp["Item MLP<br/>243 -> 256 -> 256"]
    imlp --> inz["L2-normalize"]
    un --> dot(("dot product"))
    inz --> dot
    dot --> loss(["in-batch loss<br/>T = 0.07"])

    class uf,itf,loss io
    class umlp,imlp train
    class un,inz,dot mathOp
```

**Training**: 500M watch events, 90-day window, 30 negative samples per positive (20 in-batch + 10 hard). Trained on 8xA100 for 48 hours.

**Serving**: Item FAISS IVFFlat index (nprobe=32), 2M vectors x 256-dim = 2GB RAM on index servers. User vector computed per request in ~4ms.

**Results vs ALS baseline**:
- Recall@100: 93.5% (two-tower) vs 87% (ALS) — new items now appear in candidates
- NDCG@10 (ranking stage): +11% improvement
- New video cold-start CTR: +34% — content features allow immediate representation
- Latency p99: 18ms end-to-end (within 20ms budget)

**BROKEN → FIX: in-batch negatives with no popularity correction.** The 20 in-batch negatives per positive are not a uniform sample of the catalog: a video appears in a batch in proportion to how often it is watched.

```python
import torch
import torch.nn.functional as F


# BROKEN: plain in-batch softmax
def inbatch_loss(u: torch.Tensor, v: torch.Tensor, temperature: float = 0.07) -> torch.Tensor:
    """u, v: (B, 256), already L2-normalised; row i of v is the positive for row i of u."""
    logits = (u @ v.T) / temperature
    labels = torch.arange(u.size(0), device=u.device)
    return F.cross_entropy(logits, labels)
# popular videos show up as negatives in many rows of every batch, niche ones almost never,
# so the model learns to push popular items down for everyone
```

```python
# FIX: logQ correction, subtract the log probability that each item was sampled
def inbatch_loss_logq(u: torch.Tensor, v: torch.Tensor, item_log_q: torch.Tensor,
                      temperature: float = 0.07) -> torch.Tensor:
    """item_log_q[j]: log of item j's share of training events (its in-batch sampling probability)."""
    logits = (u @ v.T) / temperature - item_log_q[None, :]
    labels = torch.arange(u.size(0), device=u.device)
    return F.cross_entropy(logits, labels)
```

This is the sampling-bias correction of Yi et al., "Sampling-Bias-Corrected Neural Modeling for Large Corpus Item Recommendations" (RecSys 2019): with the log-frequency term removed from each column, the softmax approximates a full-catalog softmax instead of one tilted against the head. Apply it only in training; at serving the ANN index scores raw `u @ v`. Estimate the frequencies from the same 90-day event window the batches are drawn from, or with a streaming counter if the catalog turns over quickly.
