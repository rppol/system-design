# Design an Ads Click-Through Rate (CTR) Prediction System
## Intuition

> CTR prediction is the exchange rate of an ad auction. Bids are in dollars per click, inventory is sold per impression, and the predicted click-through rate converts one into the other a million times a second. If the exchange rate is wrong for one ad, that ad is ranked and priced wrong.

**Key insight:** in ads, calibration is a revenue property, not a nicety. A generalized second-price auction ranks by bid x pCTR and charges the winner the runner-up's score divided by the winner's own pCTR, so a winner whose pCTR is twice too high pays half the price. An error that all ads share cancels in this formula; an error of one ad against the others does not. That is why the metrics of record are Normalized Entropy and the calibration ratio, not AUC, and why any change to negative sampling must change the calibration correction with it (§9 Failure 2).

Mental model: three layers. Sparse IDs are hashed into embedding tables held in Redis. A DeepFM network on GPU scores about 20 candidate ads per auction. A calibration layer (the negative-sampling correction, then Platt scaling) turns scores into the probabilities the auction prices with.

Why this system exists: 86.4B served impressions a day at about 1% CTR is about 864M clicks a day. If the winner's pCTR is 1% too high against the ads it is priced against, each of its clicks is sold 1% too cheap.

---

## 1. Requirements Clarification


Design a CTR prediction system for online advertising. For every ad auction (1 million per second), predict P(click | user, ad, context) within 10ms. Training data consists of roughly 1-2 billion labelled impressions per day after negative subsampling (the capacity model in §10 derives ~1.72B from the served-impression rate, which is the number to size against). The model must be well-calibrated — predicted CTR should closely match actual observed CTR at the same predicted score level (a predicted CTR of 5% should correspond to a 5% actual click rate in aggregate). Miscalibration directly distorts auction mechanics: in a generalized second-price auction ads are *ranked* by bid × predicted CTR, and the winner is *charged* the runner-up's rank score divided by the winner's own predicted CTR — so a 2x error on the winner alone halves or doubles what the platform collects for that click. A factor that all scores share cancels, except against a score from elsewhere, such as a CPM bid or a reserve price.

**Functional requirements:**
- Score about 20 candidate ads per auction and return a calibrated pCTR for each.
- Train daily and fine-tune hourly; a campaign launched today gets a usable prediction today.
- Report calibration ratio and NE per advertiser and per score bucket.

**Non-functional requirements:**
- 1M QPS, <10ms P99 end-to-end latency
- ~1-2B training examples per day after subsampling (sparse: 0.1-2% click rate)
- Billions of unique user/ad/publisher IDs — sparse ID features dominate
- Model must be calibrated. Brier score is only meaningful against its own base rate: at a 1% CTR a constant predictor already scores r(1-r) = 0.0099, so the target is Brier below ~0.0095 with the reliability diagram near the diagonal — a "Brier < 0.08" style target is trivially met and measures nothing
- Daily retraining minimum; hourly preferred (fresh data = higher accuracy on new campaigns)
- Model size: embedding tables can be hundreds of GB — too large for GPU serving

**Out of scope:**
- The auction and pricing logic itself, and budget pacing.
- Conversion prediction (an extension, discussed in §11).
- Creative generation and ad review.

---

## 2. Scale Estimation

| Quantity | Derivation | Result |
|---|---|---|
| Auctions per day | 1M/s x 86,400 s | 86.4B |
| Model scoring calls | ~20 candidates per auction | 20M scores/s, 1.73T/day (sizes the GPU fleet) |
| Served impressions | 1 per auction | 86.4B/day (sizes storage and training) |
| Clicks | ~1% of impressions | ~864M/day |
| Training rows after sampling | all positives + 1% of negatives | ~1.72B/day |
| Embedding table per field | 2^24 buckets x 16 dims x 4 bytes | 1 GB, 10 GB for 10 fields |

The second and third rows differ by 20x, and conflating them is the most common sizing error in this design: scoring calls size the GPUs, served impressions size the logs and the training set.

### Data Volume Projections

```
An impression is an ad that was SERVED, not an ad that was scored. One auction scores
~20 candidates and serves 1. Conflating the two inflates every downstream number 20x.

Year 0 (current):
  1M auctions/sec x 86400 sec        = 86.4B auctions/day
  20 candidates scored per auction   = 1.73T scoring calls/day  (sizes the GPU fleet)
  1 ad served per auction            = 86.4B impressions/day    (sizes storage/training)
  Click rate ~1%                     = 864M clicks/day
  Log size per impression: ~500 bytes (hashed features + metadata)
  Daily log: 86.4B x 500B = 43.2TB/day (Kafka + Parquet)
  After negative subsampling (keep ALL 864M positives + 1% of 85.5B negatives = 855M):
    ~1.72B examples/day, ~0.86TB/day training data
    Note this is ~2% of the raw log, not 1% — the positives are never dropped.
  Model artifact (embedding tables): 10 fields x 1GB = 10GB per model version

Year 1 (30% traffic growth):
  1.3M auctions/sec, 112B auctions/day, 112B impressions/day
  Training data (subsampled): ~1.1TB/day, ~2.2B examples/day
  Embedding tables: 10GB (unchanged — bucket sizes fixed)

Year 3 (3x traffic growth):
  3M auctions/sec, 259B auctions/day, 259B impressions/day
  Kafka throughput: 3M impressions/sec x 500B = 1.5GB/sec -> 30-partition cluster
  Training data (subsampled): ~2.6TB/day, ~5.2B examples/day
  Full log: 259B x 500B = 130TB/day; S3 30-day retention = 3.9PB
  Compressed (10:1 Parquet compression): ~390TB for the 30-day window
```

---

## 3. High-Level Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph FE["Feature Engineering - Spark, offline"]
        LOG(["Impression logs\nKafka to S3"]) --> JOIN["Click join\n30-min attribution"]
        JOIN --> HASH["Feature hashing\nuser/ad 2^24, cross 2^20"]
        HASH --> SAMP["Keep 1% of negatives\nstore the rate q"]
        SAMP --> TD[("Training data\n1.7B/day")]
    end
    subgraph TR["DeepFM Training - daily/hourly"]
        EMB["Embedding lookup\ndim 16"] --> FM["FM 2nd-order\nO(k×d)"]
        EMB --> DEEP["Deep MLP\n400-400-400-1"]
        FM --> SUM((" + "))
        DEEP --> SUM
        SUM --> SIG["sigmoid to CTR"]
    end
    subgraph CAL["Calibration"]
        PLATT["Platt scaling\nsigmoid(a*s + b)"] --> REL["Reliability + Brier + ECE"]
    end
    subgraph SV["Serving - P99 under 10ms"]
        REQ(["Auction: user + 10-100 ads"]) --> FS["Feature server\nGo / C++"]
        FS --> RED
        RED@{ icon: "logos:redis", form: "square", label: "Redis Cluster<br/>10GB emb, sized by QPS", pos: "b", h: 44 }
        RED --> INF["ONNX + TensorRT GPU\nbatch up to 100"]
        INF --> CALS["Apply q-correction\nthen Platt"]
        CALS --> RANK(["rank score = bid × CTR"])
    end
    subgraph MON["Monitoring"]
        MO["Pred vs actual CTR\nratio 0.95-1.05 + NE"]
    end
    TD --> EMB
    SIG --> PLATT
    SIG -->|"model"| INF
    REL -->|"a, b"| CALS
    RANK --> MO

    class LOG,REQ,RANK io
    class JOIN,HASH,SAMP,FS,CALS,SUM mathOp
    class TD base
    class EMB,FM,DEEP,SIG,PLATT train
    class REL,MO mathOp
    class INF frozen
```

Offline Spark builds hashed, negatively-downsampled training data; DeepFM sums a Factorization-Machine interaction term and a deep MLP into a sigmoid CTR; Platt scaling calibrates it, and the serving path scores every auction from Redis-resident embeddings in under 10ms.

```mermaid
sankey-beta
Daily impressions,Non-clicks,99
Daily impressions,Clicks,1
Non-clicks,Discarded,98
Non-clicks,Training set (all clicks + 1% sample),1
Clicks,Training set (all clicks + 1% sample),1
```

At ~1% CTR, 99% of examples are negatives; subsampling keeps just 1-in-100 of them. Note the two halves do not shrink equally: every positive is kept, so the surviving set is roughly half positives and half sampled negatives, and the training corpus is about 2% of the raw log — not 1%. A q-correction on the model output at inference (§4.6) then restores the calibration the skew would otherwise destroy.

```mermaid
xychart-beta
    title "Serving latency budget - ~5ms P50 within the 10ms SLA"
    x-axis ["Network+LB", "Feature hash", "Redis GET", "GPU infer", "Platt", "Serialize"]
    y-axis "Milliseconds" 0 --> 3.5
    bar [1, 0.1, 2, 3, 0.1, 0.5]
```

Redis embedding fetch (2ms) and GPU inference (3ms) dominate while feature hashing and Platt calibration are sub-millisecond, summing to ~5ms P50 and ~8ms P99 under the 10ms budget.

---

## 4. Component Deep Dives

Hourly fine-tuning trains on impressions whose features were logged at serve time; joining labels to features recomputed later would leak post-impression signal. The rule is in [Feature Store and Point-in-Time Correctness](./cross_cutting/feature_store_and_point_in_time_correctness.md).


### 4.1 Feature Hashing

```python
import hashlib
import struct
import numpy as np
from typing import Any


def stable_hash_32(key: str, seed: int = 42) -> int:
    """
    Stable 32-bit feature hash: first 4 bytes of a seeded MD5.

    This is NOT MurmurHash3 — it is a stand-in with the one property that matters here,
    stability across processes and machines (Python's built-in hash() is salted per
    process and would silently produce train/serve skew). The C++ serving binary uses
    real MurmurHash3; if you mix the two, the same ID hashes to different buckets on the
    two sides of the pipeline. Pick one algorithm and use it everywhere.
    """
    h = hashlib.md5(f"{seed}:{key}".encode()).digest()
    return struct.unpack("<I", h[:4])[0]


def feature_hash(value: Any, num_buckets: int = 2**24) -> int:
    """Hash any feature value to a bucket index."""
    key = str(value)
    return stable_hash_32(key) % num_buckets


def hash_cross_feature(
    feature_a: Any,
    feature_b: Any,
    num_buckets: int = 2**20,
) -> int:
    """Hash the cross product of two features."""
    combined = f"{feature_a}|{feature_b}"
    return feature_hash(combined, num_buckets)


class FeatureHasher:
    """
    Convert raw auction features to hashed sparse indices.
    Mirrors the training-time feature engineering exactly to prevent skew.
    """

    FEATURE_CONFIGS = {
        "user_id":          {"buckets": 2**24, "field_id": 0},
        "ad_id":            {"buckets": 2**24, "field_id": 1},
        "publisher_id":     {"buckets": 2**20, "field_id": 2},
        "user_age_bucket":  {"buckets": 10,    "field_id": 3},   # 0-9
        "ad_category":      {"buckets": 500,   "field_id": 4},
        "hour_of_day":      {"buckets": 24,    "field_id": 5},
        "device_type":      {"buckets": 4,     "field_id": 6},   # mobile/tablet/desktop/other
    }

    CROSS_FEATURES = [
        ("user_age_bucket", "ad_category", 2**20, 10),
        ("device_type", "ad_category",     2**18, 11),
    ]

    def hash_example(self, raw_features: dict[str, Any]) -> dict[str, list[int]]:
        """Return field_ids and hashed indices for one example."""
        field_ids = []
        indices = []

        for feature_name, config in self.FEATURE_CONFIGS.items():
            value = raw_features.get(feature_name, "MISSING")
            hashed = feature_hash(value, config["buckets"])
            field_ids.append(config["field_id"])
            indices.append(hashed)

        # Cross features
        for feat_a, feat_b, buckets, field_id in self.CROSS_FEATURES:
            hashed = hash_cross_feature(
                raw_features.get(feat_a, "MISSING"),
                raw_features.get(feat_b, "MISSING"),
                buckets,
            )
            field_ids.append(field_id)
            indices.append(hashed)

        return {"field_ids": field_ids, "indices": indices}
```

### 4.2 DeepFM Architecture (PyTorch)

```python
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import Dataset, DataLoader


class FMLayer(nn.Module):
    """FM 2nd-order interaction in O(num_fields * embed_dim), not O(num_fields^2)."""

    def forward(self, embeddings: torch.Tensor) -> torch.Tensor:
        """
        embeddings: (batch, num_fields, embed_dim)
        Returns FM output: (batch, 1)

        Formula: 0.5 * (||sum(v_i)||^2 - sum(||v_i||^2))
        """
        # Sum of embeddings, then square
        sum_of_embeds = embeddings.sum(dim=1)               # (B, D)
        square_of_sum = sum_of_embeds.pow(2)                # (B, D)

        # Square of each embedding, then sum
        sum_of_squares = embeddings.pow(2).sum(dim=1)       # (B, D)

        # FM interaction term
        fm_term = 0.5 * (square_of_sum - sum_of_squares)   # (B, D)
        return fm_term.sum(dim=1, keepdim=True)             # (B, 1)


class DeepFM(nn.Module):
    """
    DeepFM for CTR prediction.

    Architecture:
    - Sparse fields: embedding lookup → (num_fields, embed_dim)
    - FM component: 2nd-order interactions of embeddings → scalar
    - Deep component: flatten embeddings + dense → MLP → scalar
    - Output: sigmoid(fm_out + deep_out)
    """

    def __init__(
        self,
        field_dims: list[int],   # number of buckets per field
        embed_dim: int = 16,
        mlp_dims: list[int] = [400, 400, 400],
        num_dense_features: int = 8,
        dropout: float = 0.2,
    ) -> None:
        super().__init__()
        self.num_fields = len(field_dims)
        self.embed_dim = embed_dim

        # One embedding table per field (different bucket sizes)
        self.embeddings = nn.ModuleList([
            nn.EmbeddingBag(dim, embed_dim, mode="sum", sparse=True)
            for dim in field_dims
        ])

        self.fm = FMLayer()

        # Deep component: concat(all embeddings, dense) → MLP
        deep_input_dim = self.num_fields * embed_dim + num_dense_features
        layers: list[nn.Module] = []
        for out_dim in mlp_dims:
            layers += [
                nn.Linear(deep_input_dim, out_dim),
                nn.BatchNorm1d(out_dim),
                nn.ReLU(),
                nn.Dropout(dropout),
            ]
            deep_input_dim = out_dim
        layers.append(nn.Linear(deep_input_dim, 1))
        self.deep = nn.Sequential(*layers)

        self._init_weights()

    def _init_weights(self) -> None:
        for emb in self.embeddings:
            nn.init.normal_(emb.weight, std=0.01)
        for module in self.deep.modules():
            if isinstance(module, nn.Linear):
                nn.init.xavier_uniform_(module.weight)
                nn.init.zeros_(module.bias)

    def forward(
        self,
        sparse_indices: list[torch.Tensor],  # list of (B,) per field
        dense_features: torch.Tensor,         # (B, num_dense_features)
    ) -> torch.Tensor:                         # (B,) CTR probabilities
        # Embed each field
        field_embeddings = []
        for i, (emb_layer, indices) in enumerate(zip(self.embeddings, sparse_indices)):
            # EmbeddingBag expects (B, 1) for single-index-per-example
            emb = emb_layer(indices.unsqueeze(1))  # (B, embed_dim)
            field_embeddings.append(emb)

        stacked = torch.stack(field_embeddings, dim=1)  # (B, num_fields, embed_dim)

        # FM term
        fm_out = self.fm(stacked)  # (B, 1)

        # Deep term
        flat = stacked.view(stacked.size(0), -1)           # (B, num_fields * embed_dim)
        deep_input = torch.cat([flat, dense_features], dim=1)
        deep_out = self.deep(deep_input)                    # (B, 1)

        logit = fm_out + deep_out                          # (B, 1)
        return torch.sigmoid(logit).squeeze(1)             # (B,)


def train_deepfm(
    model: DeepFM,
    train_loader: DataLoader,
    val_loader: DataLoader,
    epochs: int = 5,
) -> None:
    """
    Training loop with separate Adagrad (sparse) and AdamW (dense) optimizers.

    This MUST be two optimizers, not one with two param groups. The embedding tables are
    EmbeddingBag(..., sparse=True), so their .grad is a sparse tensor, and AdamW/Adam
    raise `RuntimeError: AdamW does not support sparse gradients`. Only SGD, Adagrad and
    SparseAdam accept them, so the embeddings go to Adagrad (which is also the right
    behaviour for rare IDs) and everything else to AdamW.
    """
    embedding_params = list(model.embeddings.parameters())
    dense_params = [p for n, p in model.named_parameters()
                    if not n.startswith("embeddings")]

    sparse_opt = torch.optim.Adagrad(embedding_params, lr=0.01, eps=1e-10)
    dense_opt = torch.optim.AdamW(dense_params, lr=0.001, eps=1e-8)

    # Binary cross-entropy; reduction='none' to apply sample weights
    criterion = nn.BCELoss(reduction="none")

    device = next(model.parameters()).device
    model.train()

    for epoch in range(epochs):
        total_loss = 0.0
        for batch in train_loader:
            sparse = [t.to(device) for t in batch["sparse_indices"]]
            dense = batch["dense"].to(device)
            labels = batch["label"].float().to(device)
            weights = batch.get("weight", torch.ones_like(labels)).to(device)

            sparse_opt.zero_grad()
            dense_opt.zero_grad()
            preds = model(sparse, dense)
            loss = (criterion(preds, labels) * weights).mean()
            loss.backward()
            # Clip only dense gradients: clip_grad_norm_ does not handle sparse .grad
            torch.nn.utils.clip_grad_norm_(dense_params, 5.0)
            sparse_opt.step()
            dense_opt.step()
            total_loss += loss.item()

        print(f"Epoch {epoch+1}: loss={total_loss/len(train_loader):.5f}")
```

### 4.3 Calibration with Platt Scaling

```python
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.calibration import calibration_curve
from sklearn.metrics import brier_score_loss
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt


class PlattScaler:
    """
    Calibrate model outputs using Platt scaling.
    Fits sigmoid(a * logit(p) + b) to minimize log-loss on calibration set.

    Accounts for negative downsampling during training:
    Before calibration, correct for subsampling rate q:
      corrected = raw / (raw + (1 - raw) / q)
    Then apply Platt scaling on the log-odds of the corrected scores.
    """

    def __init__(self, negative_subsample_rate: float = 1.0) -> None:
        self.q = negative_subsample_rate  # 1.0 = no subsampling
        self.lr = LogisticRegression(C=1.0, max_iter=1000, solver="lbfgs")
        self.fitted = False

    def _correct_for_subsampling(self, raw_scores: np.ndarray) -> np.ndarray:
        """Correct probability estimates for negative downsampling."""
        if self.q >= 1.0:
            return raw_scores
        # P(click | all) = raw / (raw + (1-raw)/q)
        return raw_scores / (raw_scores + (1 - raw_scores) / self.q)

    def _log_odds(self, raw_scores: np.ndarray) -> np.ndarray:
        p = np.clip(self._correct_for_subsampling(raw_scores), 1e-9, 1 - 1e-9)
        return np.log(p / (1 - p)).reshape(-1, 1)

    def fit(self, raw_scores: np.ndarray, labels: np.ndarray) -> "PlattScaler":
        self.lr.fit(self._log_odds(raw_scores), labels)
        self.fitted = True

        calibrated = self.predict(raw_scores)
        brier = brier_score_loss(labels, calibrated)
        print(f"Platt scaling: a={self.lr.coef_[0][0]:.4f}, "
              f"b={self.lr.intercept_[0]:.4f}, Brier={brier:.5f}")
        return self

    def predict(self, raw_scores: np.ndarray) -> np.ndarray:
        if not self.fitted:
            raise RuntimeError("PlattScaler not fitted")
        return self.lr.predict_proba(self._log_odds(raw_scores))[:, 1]

    def evaluate_calibration(
        self,
        raw_scores: np.ndarray,
        labels: np.ndarray,
        n_bins: int = 20,
    ) -> dict[str, float]:
        calibrated = self.predict(raw_scores)

        # Expected Calibration Error (ECE)
        fraction_of_positives, mean_predicted = calibration_curve(
            labels, calibrated, n_bins=n_bins
        )
        ece = float(np.abs(fraction_of_positives - mean_predicted).mean())

        # Brier score
        brier = float(brier_score_loss(labels, calibrated))

        # Normalized Entropy (NE) vs always predicting the average CTR
        base_ctr = labels.mean()
        base_logloss = -base_ctr * np.log(base_ctr) - (1-base_ctr) * np.log(1-base_ctr)
        model_logloss = float(-np.mean(
            labels * np.log(calibrated + 1e-10) +
            (1 - labels) * np.log(1 - calibrated + 1e-10)
        ))
        ne = model_logloss / base_logloss  # <1 is good; 0.85 means 15% improvement

        return {"ece": ece, "brier": brier, "normalized_entropy": ne}


def evaluate_calibration_by_score_bucket(
    predicted_ctrs: np.ndarray,
    actual_labels: np.ndarray,
    n_buckets: int = 20,
) -> None:
    """Print calibration ratio (predicted / actual) per score bucket."""
    thresholds = np.percentile(predicted_ctrs, np.linspace(0, 100, n_buckets + 1))
    print(f"{'Bucket':>10} {'Pred CTR':>10} {'Actual CTR':>12} {'Ratio':>8}")
    print("-" * 45)
    for i in range(n_buckets):
        mask = (predicted_ctrs >= thresholds[i]) & (predicted_ctrs < thresholds[i+1])
        if mask.sum() == 0:
            continue
        pred_mean = predicted_ctrs[mask].mean()
        actual_mean = actual_labels[mask].mean()
        ratio = pred_mean / (actual_mean + 1e-10)
        status = " OK" if 0.95 <= ratio <= 1.05 else " ALERT"
        print(f"{i+1:>10} {pred_mean:>10.4f} {actual_mean:>12.4f} {ratio:>8.3f}{status}")
```

### 4.4 Online Serving (Embedding Lookup from Redis)

```python
import redis
import numpy as np
import struct
from typing import NamedTuple


class AuctionFeatures(NamedTuple):
    user_id: str
    ad_ids: list[str]
    publisher_id: str
    hour_of_day: int
    device_type: str


class EmbeddingStore:
    """Redis-backed embedding store for CTR model serving."""

    EMBED_DIM = 16
    DTYPE = np.float32
    BYTES_PER_EMBED = 16 * 4  # 64 bytes per embedding

    def __init__(self, redis_cluster: redis.RedisCluster) -> None:
        self.redis = redis_cluster

    def _embed_key(self, field: str, index: int) -> str:
        return f"emb:{field}:{index}"

    def batch_get_embeddings(
        self, field: str, indices: list[int]
    ) -> np.ndarray:
        """Batch fetch embeddings. Returns (len(indices), EMBED_DIM) array."""
        keys = [self._embed_key(field, idx) for idx in indices]
        pipe = self.redis.pipeline(transaction=False)
        for key in keys:
            pipe.get(key)
        results = pipe.execute()

        embeddings = np.zeros((len(indices), self.EMBED_DIM), dtype=self.DTYPE)
        for i, raw in enumerate(results):
            if raw is not None:
                embeddings[i] = np.frombuffer(raw, dtype=self.DTYPE)
            # Missing embedding (new user/ad) stays as zeros — handled gracefully
        return embeddings

    def score_auction(
        self,
        features: AuctionFeatures,
        model_session: "ort.InferenceSession",
        platt_scaler: PlattScaler,
    ) -> list[float]:
        """Score all ads in an auction. Returns calibrated CTR per ad."""
        n_ads = len(features.ad_ids)

        # Batch embedding lookup for all ads at once (single Redis round trip)
        from hasher import FeatureHasher
        hasher = FeatureHasher()

        user_idx = feature_hash(features.user_id, 2**24)
        pub_idx = feature_hash(features.publisher_id, 2**20)
        ad_indices = [feature_hash(ad_id, 2**24) for ad_id in features.ad_ids]

        # Fetch user embedding once
        user_emb = self.batch_get_embeddings("user_id", [user_idx])[0]  # (D,)
        pub_emb = self.batch_get_embeddings("publisher_id", [pub_idx])[0]
        ad_embs = self.batch_get_embeddings("ad_id", ad_indices)         # (n_ads, D)

        # Build dense features (same for all ads in auction)
        hour_norm = features.hour_of_day / 23.0
        device_enc = {"mobile": 0, "tablet": 1, "desktop": 2}.get(features.device_type, 3)
        dense_base = np.array([hour_norm, device_enc / 3.0], dtype=np.float32)

        # Build input batch: one row per ad
        all_embeddings = np.zeros((n_ads, 3 * self.EMBED_DIM), dtype=np.float32)
        all_embeddings[:, :self.EMBED_DIM] = user_emb    # broadcast
        all_embeddings[:, self.EMBED_DIM:2*self.EMBED_DIM] = pub_emb
        all_embeddings[:, 2*self.EMBED_DIM:] = ad_embs

        dense_batch = np.tile(dense_base, (n_ads, 1))

        # ONNX inference: MLP + FM on GPU
        model_inputs = {
            "embeddings": all_embeddings,
            "dense": dense_batch,
        }
        logits = model_session.run(["ctr_logit"], model_inputs)[0].reshape(-1)

        # Calibrate: the scaler takes probabilities, not logits
        calibrated = platt_scaler.predict(1.0 / (1.0 + np.exp(-logits)))
        return calibrated.tolist()
```

### 4.5 Field-Namespaced Hashing — Broken Then Fixed

```python
# BROKEN: Feature hashing without field namespacing
# user_id=12345 and ad_id=12345 hash to the same bucket
# Their embeddings are summed/averaged, causing cross-field contamination

def feature_hash_broken(field_name: str, value: str, num_buckets: int) -> int:
    # BUG: only hashes the value, not the field name
    # user_id="grocery_ads" and ad_id="grocery_ads" -> same bucket!
    import hashlib
    return int(hashlib.md5(value.encode()).hexdigest(), 16) % num_buckets


# FIX: Always include field name in hash key to prevent cross-field collision

def feature_hash_correct(field_name: str, value: str, num_buckets: int) -> int:
    """
    Include field_name in hash key to prevent cross-field collision.
    user_id:grocery_ads -> different bucket from ad_id:grocery_ads
    """
    import hashlib
    key = f"{field_name}:{value}"
    return int(hashlib.md5(key.encode()).hexdigest(), 16) % num_buckets


def verify_no_crossfield_collision(
    field_names: list[str],
    test_values: list[str],
    num_buckets: int,
) -> bool:
    """Verify that same value in different fields hashes to different buckets."""
    for value in test_values:
        buckets = {
            field: feature_hash_correct(field, value, num_buckets)
            for field in field_names
        }
        unique_buckets = len(set(buckets.values()))
        if unique_buckets < len(field_names):
            print(f"Cross-field collision for value='{value}': {buckets}")
            return False
    return True
```

### 4.6 Negative Downsampling Correction — Broken Then Fixed

```python
# BROKEN: Trained on 1% negative sample but serving without calibration correction
# Model trained on P(click | sampled_data) where negatives are 100x underrepresented
# The model's odds come out 100x too high: a true 1% reads as about 50%

import numpy as np


def train_with_sampling_broken(
    features: np.ndarray,
    labels: np.ndarray,
    negative_sample_rate: float = 0.01,
) -> "LogisticRegression":
    """BUG: Sample negatives, train model, deploy without correction."""
    from sklearn.linear_model import LogisticRegression

    positive_mask = labels == 1
    negative_mask = labels == 0
    neg_sample = np.random.choice(
        np.where(negative_mask)[0],
        size=int(negative_mask.sum() * negative_sample_rate),
        replace=False,
    )
    sampled_idx = np.concatenate([np.where(positive_mask)[0], neg_sample])

    X_sampled = features[sampled_idx]
    y_sampled = labels[sampled_idx]

    model = LogisticRegression()
    model.fit(X_sampled, y_sampled)
    # The odds from model.predict_proba are ~100x too high
    return model


# FIX: Apply calibration correction at inference time
# If negative_sample_rate=q, apply: p_corrected = p / (p + (1 - p) / q)

def calibrate_for_sampling(
    raw_proba: np.ndarray,
    negative_sample_rate: float = 0.01,
) -> np.ndarray:
    """
    Correct for negative downsampling bias.
    Derivation: P(click|all) = P(click|sampled) / (P(click|sampled) + (1-P(click|sampled))/q)
    where q = negative_sample_rate.

    At raw_proba=0.50, q=0.01: corrected = 0.5 / (0.5 + 0.5/0.01) = 0.5 / 50.5 ≈ 0.0099 (≈ 1%)
    This correctly converts the overestimated 50% to a realistic ~1%.
    """
    p = raw_proba
    q = negative_sample_rate
    return p / (p + (1.0 - p) / q)
```

<!-- clip sampled-negatives-inflate-scores -->

---

## 5. Design Decisions & Tradeoffs


**Feature hashing over explicit vocabulary**: With billions of unique user IDs and ad IDs, maintaining a lookup vocabulary table is costly (memory, update latency). Feature hashing maps any ID to a fixed-size bucket via MurmurHash(field:id) % bucket_count. No vocabulary management is needed — new users and ads are handled automatically on day 1. Collisions are the price, and they are not negligible: with n distinct IDs into m buckets the share of IDs sharing a bucket with at least one other is about 1 - e^(-n/m). At m = 2^24 (16.8M) that is ~6% for 1M ad IDs but effectively 100% for a billion user IDs — every user bucket is then a blend of ~60 users. That is an accepted design choice for user_id (the embedding degrades to a coarse behavioural cluster, and per-user signal is carried by other features), not evidence that collisions are rare. Size the ad and publisher tables so their occupancy stays low; do not assume the same holds for user_id.

**DeepFM over Wide & Deep**: Both are standard architectures for CTR. DeepFM replaces the "wide" linear component of Wide & Deep with a Factorization Machine (FM) component that captures all pairwise embedding interactions. The FM is parameter-efficient: it does not learn a separate weight per pair (which would be O(d^2) parameters) but instead uses the dot product of embedding vectors, sharing parameters across pairs. This is crucial when there are 100+ feature fields.

**Adagrad for sparse features**: Sparse ID features (user_id, ad_id) get gradient updates only when they appear in a batch. SGD with uniform LR over-adjusts frequent features (appearing in every batch) and under-adjusts rare features. Adagrad maintains per-parameter accumulated squared gradient, effectively giving rare features a higher learning rate — exactly the right behavior. The dense MLP layers use Adam (adaptive but without sparsity concern).

**Negative downsampling with calibration correction**: At 1% CTR, 99% of training examples are negatives. Training on all negatives is wasteful (85.5B non-click examples/day). Subsample negatives at rate q = 1% (keep 1 in 100 non-clicks). This changes the training distribution. To restore calibration, apply correction at inference: calibrated_ctr = raw_ctr / (raw_ctr + (1 - raw_ctr) / q). On log-odds the correction is a constant shift of log(q), so a Platt fit on the original (unsampled) distribution can also learn it in its intercept. §4.3 applies the formula first, so that Platt has only the rest to correct.

**Embedding table in Redis, not GPU**: At embedding dimension 16 and 2^24 buckets per feature, each feature table is 16 * 16M * 4 bytes = 1GB. With 10 feature fields, total is 10GB per table set. Multiple versions during A/B testing mean 20-40GB of embedding tables. That does not literally exceed an 80GB A100's HBM, and the honest reason for keeping it off the GPU is different: HBM is the scarcest resource in the serving fleet, and spending half of it on a static lookup table means every inference GPU must also carry a full replica, so the table cost scales with GPU count instead of being shared. An external store also lets embeddings be updated by the hourly training job without redeploying the inference fleet. Redis Cluster serves the lookups in 0.5-1ms using pipelined batch GETs; the cluster is sized by read throughput, not by the 10GB of data.

**Per-advertiser calibration**: Global calibration may hide per-advertiser miscalibration. A new advertiser with no historical data gets the global calibration factor, which may be wrong for their ad creative. Monitor calibration ratio (predicted/actual) per advertiser daily; apply a per-advertiser scalar correction factor if ratio deviates >10%.

**Tradeoff summary:**

| Decision | Chosen | Alternative | Reasoning |
|----------|--------|-------------|-----------|
| Model | DeepFM | Wide & Deep, DLRM | DeepFM: FM component more parameter-efficient than wide linear; comparable to DLRM |
| Feature representation | Feature hashing | Vocabulary lookup table | Hashing: no vocabulary maintenance, handles new IDs day-zero; ~6% of 1M ad IDs share a bucket at 2^24, accepted in exchange for zero vocabulary state |
| Calibration | Platt scaling | Isotonic regression, temperature scaling | Platt: monotonic, low variance, 2 parameters; isotonic is also monotone but step-shaped and needs more calibration data |
| Embedding storage | Redis Cluster | GPU HBM, in-process memory | Redis: one shared copy instead of a full replica in every inference GPU's HBM, and refreshable without redeploying the fleet |
| Negative sampling | Subsample 99% negatives | Full dataset | Keeps every positive plus 1-in-100 negatives: ~2% of the raw log, ~50x less training data, with the q-correction restoring calibration |
| Retraining frequency | Daily full + hourly fine-tune | Daily only | Hourly fine-tune on latest 3h data captures new campaign launches same day |

---

## 6. Real-World Implementations

**Google (FTRL-Proximal at production scale):** McMahan et al., "Ad Click Prediction: a View from the Trenches" (KDD 2013), describe a deployed CTR system trained online with the FTRL-Proximal algorithm, chosen for its sparsity and convergence properties, with per-coordinate learning rates. They also cover memory-saving tricks, confidence estimates for predicted probabilities, calibration methods and automated feature management, and list ideas that did not pay off. Per-coordinate learning rates are the same idea as the Adagrad choice in §5: rare features need larger steps than frequent ones.

**Facebook (trees plus logistic regression, and freshness):** He et al., "Practical Lessons from Predicting Clicks on Ads at Facebook" (ADKDD 2014), working at over 750 million daily active users and over 1 million active advertisers, combined decision trees with logistic regression and beat either method alone by over 3%. Their ranking of what matters carries over directly: the right features (historical information about the user or ad) dominate; data freshness, the learning-rate schedule and sampling improve the model only slightly by comparison. The paper also popularised Normalized Entropy as the headline CTR metric (§11).

**Huawei (DeepFM):** Guo et al., "DeepFM: A Factorization-Machine based Neural Network for CTR Prediction" (IJCAI 2017, arXiv:1703.04247), introduced the architecture in §4.2. Unlike Google's Wide & Deep, its wide (FM) part and deep part share one input, so it needs no hand-built cross features; the paper evaluates it on benchmark and commercial data.

**What transfers and what does not:** all three treat freshness and calibration as first-class concerns. None publishes a latency budget or a cost model, so §2 and §10 are this design's assumptions.

---

## 7. Technologies & Tools

| Component | Technology | Role |
|-----------|-----------|------|
| Feature Hashing | MurmurHash3 mod bucket_count | Sparse ID → fixed embedding index |
| Model Architecture | DeepFM (FM + MLP) | 2nd-order + higher-order feature interactions |
| Optimizer (sparse) | Adagrad (lr=0.01) | Adaptive LR for sparse embedding updates |
| Optimizer (dense) | AdamW (lr=0.001) | MLP and BatchNorm parameters; a *separate* optimizer object from the sparse one, since AdamW rejects sparse gradients |
| Calibration | Platt Scaling (logistic regression) | Predicted CTR ≈ actual CTR |
| Calibration Metric | ECE, Brier score, reliability diagram | Calibration quality measurement |
| Evaluation | Normalized Entropy (NE) | Log loss relative to always predicting the average CTR |
| Embedding Store | Redis Cluster (sharded; node count set by read throughput, ~60 nodes) | Sub-1ms pipelined embedding lookup for serving |
| Inference Runtime | ONNX Runtime + TensorRT | C++ serving, GPU acceleration |
| Training Data | Parquet on S3 + PyTorch DataLoader | ~1.7B examples/day after negative subsampling |
| Experiment Platform | MLflow + shadow deployment | Safe model rollout |

---

## 8. Operational Playbook

Calibration is the primary production signal here; the bucketed ratio and ECE code below follow [Model Calibration and Thresholding](./cross_cutting/model_calibration_and_thresholding.md). Feature drift and retraining triggers follow [Drift Monitoring and Retraining](./cross_cutting/drift_monitoring_and_retraining.md), and model promotion uses shadow traffic then an A/B test as in [Experimentation and Online Evaluation](./cross_cutting/experimentation_and_online_evaluation.md).

### Features That Drift Fastest

| Feature | Drift rate | Reason |
|---------|-----------|--------|
| ad_id embedding (new campaigns) | Very high | New campaigns launch daily; old ones end |
| hour_of_day CTR baseline | High | DST changes; seasonal shopping hours |
| user interest signal (ad_category) | High | User interests shift; ad content changes |
| publisher_id (new publishers) | Medium | New app/web inventory enters network |
| user_age_bucket distribution | Very low | Changes only with data pipeline refresh |
| device_type distribution | Low | Gradual mobile-to-desktop-back shifts |

### Calibration Monitoring (Primary Signal)

```python
from dataclasses import dataclass
import numpy as np


@dataclass
class CalibrationBucket:
    predicted_ctr_min: float
    predicted_ctr_max: float
    num_impressions: int
    actual_clicks: int
    mean_predicted_ctr: float  # mean of the predictions in the bucket, not its midpoint

    @property
    def actual_ctr(self) -> float:
        return self.actual_clicks / max(self.num_impressions, 1)

    @property
    def calibration_ratio(self) -> float:
        """Should be ~1.0. >1.05 = overestimating CTR. <0.95 = underestimating."""
        return self.mean_predicted_ctr / max(self.actual_ctr, 1e-6)


def compute_ece(buckets: list[CalibrationBucket]) -> float:
    """Expected Calibration Error: weighted average |predicted - actual| per bucket."""
    total_impressions = sum(b.num_impressions for b in buckets)
    ece = sum(
        (b.num_impressions / total_impressions) * abs(b.mean_predicted_ctr - b.actual_ctr)
        for b in buckets
    )
    return ece


# Alert thresholds
CALIBRATION_THRESHOLDS = {
    "global_ratio_alert": (0.95, 1.05),     # per-5-min window alert
    "per_bucket_ratio_alert": (0.85, 1.15), # per-score-decile alert
    "ece_threshold": 0.02,                  # 2% ECE threshold for retraining
    "brier_score_degradation": 0.005,       # relative to previous model
}
```

### Retraining Triggers and Cadence

| Cadence | Trigger | Action |
|---------|---------|--------|
| Daily | Scheduled (2 AM UTC) | Full DeepFM retrain + Platt recalibration |
| Hourly | Scheduled | Incremental fine-tune on last 3h impressions |
| Every 5min | Calibration ratio outside (0.95, 1.05) | Alert on-call; apply scalar correction factor |
| Triggered | ECE > 0.02 | Emergency recalibration (Platt refit) |
| Triggered | NE improvement < 0.5% vs baseline LR | Model may have degraded; investigate |
| Triggered | Any Redis shard null-rate > 2% | Embedding fallback activated; alert |
| Triggered | New major advertiser onboarding | Add advertiser prior CTR to fallback table |
| Weekly | Scheduled | Feature importance audit; hash collision rate check |
| Monthly | Scheduled | Full calibration audit per advertiser segment |

### Incident runbooks

**Runbook 1 — Calibration ratio outside 0.95-1.05 in a 5-minute window:**
Mitigation: apply the scalar correction factor (1 / ratio) in serving immediately; it is one config value and is reversible.
Diagnosis: check that the serving path's sampling rate q and Platt parameters come from the same training run as the model (§9 Failure 2), then check for a traffic-mix change (new publisher, new geography).
Resolution: refit Platt on fresh unsampled data and remove the scalar.

**Runbook 2 — Redis shard null rate above 2%:**
Mitigation: the circuit breaker switches affected auctions to the advertiser-prior CTR (§9 Failure 1); confirm it fired.
Resolution: confirm the cluster client refreshed its slot map; never let a null embedding fall through as a zero vector.

**Runbook 3 — NE improvement over the baseline below 0.5%:**
Diagnosis: compare the latest hourly fine-tune with the last daily model on the same hour of traffic.
Mitigation: if the fine-tune is worse, pin serving to the daily model and pause hourly updates.

**Runbook 4 — Effective learning rate of a top-50 field below 1e-6:**
Resolution: schedule the Adagrad accumulator reset (§9 Failure 3) at the next daily retrain and watch that field's gradient norm recover.

---

## 9. Common Pitfalls & War Stories

### Failure 1: Embedding Table Desynchronization During Redis Cluster Failover

*The scenarios in this section are illustrative composites built to exercise the design, not reports of a specific public incident; the dollar figures are worked examples from the stated inputs.*

**What failed:** A Redis primary failed at 2:47 AM. Redis Cluster handles its own failover — there is no Sentinel in a cluster deployment; the replicas gossip, mark the primary as failed after the node-timeout, and one replica is promoted, here within 15 seconds. During those 15 seconds every key on that shard's hash-slot range returned null. The serving code defaulted null embeddings to zero vectors, silently producing almost the same low CTR for every ad (about 0.3%, from the bias terms and the dense features alone, against a true 1%), so the bids alone set the auction order within that slice. Worked example of the loss at the affected slice's rate of 14K auctions/sec: 14,000 × $0.22 average auction value × 15 s × 30% quality degradation ≈ $14K of direct revenue, plus unquantified advertiser-trust cost. Do not carry the $0.22 anywhere — substitute your own realized revenue per auction.

**Detection:** Calibration monitoring alert: predicted/actual CTR ratio jumped to 0.31 (should be 1.0 ± 0.05). Alert fired within 90 seconds. Time-to-detect: 90 seconds (calibration ratio monitoring was 60-second rolling window).

**Recovery steps:**
1. Redis Cluster's own failover completed in 15 seconds; the serving layer's cluster client refreshed the slot map and reconnected automatically.
2. Changed null embedding handling from zero-vector fallback to advertiser-prior CTR fallback (use the advertiser's last known CTR from a separate PostgreSQL table, queried at startup and cached in-process).
3. Added circuit breaker in serving layer: if >5% of embedding lookups return null in a 10-second window, switch all auctions to prior-based CTR, alert on-call.
4. Increased Redis Cluster replication factor from 1 replica to 2, with geographically distributed replicas.

**Prevention:** Chaos engineering: simulate Redis primary failure monthly in staging environment. Verify fallback behavior within 5 seconds.

---

### Failure 2: Platt Scaling Calibration Drift From Negative Sampling Ratio Change

**What failed:** The data engineering team tightened negative downsampling, keeping 0.2% of negatives instead of 1% (5x fewer negatives, about 1.04B rows a day instead of 1.72B, to speed up the nightly job). Keeping *fewer* negatives raises the click rate of the training set, so the odds of the raw model output rose by the ratio of the two sampling rates, 5x. The serving path still applied the q-correction and Platt parameters fitted for q = 0.01, which under-shrinks the new, more-inflated raw scores. Measured result: calibrated CTR predictions ran 4.8x too high against a nominal 5x. Between two ads that this model scored, the shared factor cancels: the order and the price per click hardly move. It does not cancel where the runner-up score comes from elsewhere, such as a CPM bid, a reserve price or an ad on the advertiser-prior CTR. There the winner's price is divided by a pCTR that is 4.8x too high, so the advertiser pays about 4.8x too little, and it also wins auctions that a CPM bid should have won. The direction makes this dangerous: the error looks like a demand surge (rank scores inflate, delivery rises) rather than an outage.

**Detection:** Per-hour calibration monitoring: predicted CTR / actual CTR = 4.8 (should be 1.0 ± 0.05). Time-to-detect: 1 hour (monitoring was hourly, not minute-level); the bad model served roughly another 3 hours while the rollback was prepared and validated, so total exposure was ~4 hours. Size the revenue impact from your own realized revenue-per-impression over that window — it is not a number that transfers between platforms.

**Recovery steps:**
1. Emergency rollback: reverted the negative sampling rate to keeping 1% of negatives.
2. Applied calibration correction factor inline in serving: multiply all CTR predictions by 0.208 (1/4.8) until new Platt model was retrained.
3. Recalibrated Platt scaler on new-ratio data after full retraining.
4. Changed calibration monitoring from hourly to per-5-minute granularity.

**Prevention:** Any change to negative sampling ratio requires immediate recalibration of Platt scaler before deployment. Add to model deployment checklist: verify calibration ratio is 1.0 ± 0.05 on holdout set before enabling production traffic.

---

### Failure 3: Adagrad Learning Rate Accumulation Causing Training Stall

**What failed:** After 90 days of continuous daily incremental training (warm-starting from previous model), Adagrad's accumulated squared gradient (denominator) grew to very large values for high-frequency features (user_id buckets appearing in millions of auctions/day). The effective learning rate for these features dropped to 1e-8, making the model unable to update popular user embeddings. Users with high auction volume had stale embeddings not reflecting their recent behavior changes. Recommendation: a power user whose interests shifted from "sports" to "finance" continued to receive sports ad recommendations for 3 weeks.

**Detection:** Feature importance monitoring showed user_id embedding gradient norms declining week-over-week. Post-hoc identified via per-feature effective LR tracking. Time-to-detect: 3 weeks.

**Recovery steps:**
1. Reset the Adagrad accumulator on a schedule (every 30 days), and warm-start the reset value from a recent window rather than zero so the first post-reset steps are not oversized. This is the actual fix: `eps` does not help, because in PyTorch Adagrad the step is `lr / (sqrt(G) + eps)` — `eps` puts a *ceiling* on the effective learning rate to avoid division by zero, it cannot put a floor under it. Nothing bounds G from above, so the effective LR decays monotonically forever.
2. Considered a windowed second-moment optimizer (RMSProp/Adam-family), whose exponential moving average forgets old gradients instead of accumulating them, which removes the stall by construction. Note that Adam and AdamW cannot be applied to the sparse embedding gradients at all — they raise on sparse tensors — so the sparse-side options are Adagrad-with-reset, SGD, or SparseAdam; AdamW stays on the dense layers only.
3. Chose Adagrad-with-reset for the embeddings and kept AdamW (weight_decay=0.01) for the dense MLP.

**Prevention:** Monitor per-field effective learning rate weekly: effective_lr = initial_lr / (sqrt(accumulated_grad_sq) + eps). Alert if effective_lr for any top-50 field drops below 1e-6.

---

## 10. Capacity Planning

Data volume projections are in §2; this section sizes training and serving.

### Training Compute Requirements

```
p4d.24xlarge on-demand (us-east-1) is $21.958/hr, NOT the $32.77 that circulated
before AWS cut P4/P5 on-demand prices by up to 33-45% effective 1 June 2025.
Any cost model still anchored on $32.77 overstates GPU training spend by ~49%.

Daily Full DeepFM Training:
  Dataset: ~0.86TB/day -> ~1.72B examples
  Hardware: 8x A100 40GB (1x p4d.24xlarge), PyTorch DDP
  Batch size: 4096; 1.72e9 / 4096 = ~420K steps
  Training time: ~4 hours (Adagrad on the sparse embeddings, AdamW on the dense MLP)
  Cost: $21.958/hr x 4hr = $87.83/day = ~$2,635/month

Hourly Fine-Tuning (incremental on last 3h data):
  Dataset: 3h = 10.8B impressions -> ~215M examples after subsampling
  Hardware: 1x p4d.24xlarge (only ~2 GPUs are needed; you still pay for the instance)
  Training time: 20 minutes
  Cost: $21.958/hr x 0.33hr x 24 runs = $174/day = ~$5,220/month

Platt Calibration Fitting:
  5M calibration examples, logistic regression (seconds on CPU)
  Negligible cost

Total monthly training cost: ~$7,855
```

### Serving Infrastructure

```
CTR Scoring Service (1M auctions/sec, <10ms P99):
  1M auctions/sec x 20 candidates = 20M ad scorings/sec (NOT 1M — every candidate
  is scored, and it is the candidate count that sizes the GPU fleet)

  Conservative floor, derived from the stated per-request latency:
    2ms per batch of 100 candidates -> 500 batches/sec -> 50K scorings/sec per A10G
    20M / 50K = 400 GPUs minimum -> 600 with 1.5x headroom
    600 x $1.006/hr x 24 x 30 = ~$434,600/month
  This is a CEILING, not an estimate. Throughput is not 1/latency: the 2-3ms is
  dominated by launch and transfer overhead, not by the ~0.7 MFLOP/row of a
  400-400-400 MLP, so dynamic batching across concurrent auctions raises per-GPU
  throughput well above 50K/sec. Measure sustained batched throughput on your own
  model before committing a fleet size; the real number is materially smaller and
  this line item dominates the bill either way.

Redis Cluster (embedding tables, 10 fields x 1GB each):
  Total embedding data: 10GB per model version — the cluster is sized by READ
  THROUGHPUT, not by capacity
  Key lookups: 1M auctions/sec x (1 user + 1 publisher + 20 ad embeddings)
    = 22M key lookups/sec, issued as ~1M pipelined batches/sec
  At a conservative 375K key-lookups/sec per node: 22M / 375K = ~59 nodes
    (Deliberately far below Redis's own published figure — `redis-benchmark -P 16`
     reaches ~1.8M GET/sec against a single instance in the Redis docs — because
     that is a loopback benchmark with no cluster hop, no cross-slot fan-out and
     no competing traffic. Re-run redis-benchmark at your real value size and
     pipeline depth before committing this node count.)
  Hardware: 60x r5.2xlarge (64GB RAM each), plus replicas for failover
  Lookup latency: 0.5-1ms per pipelined batch
  Cost: 60 x $0.504/hr x 24 x 30 = ~$21,770/month

Kafka Cluster:
  Ingest = impressions, not scorings: 1M impressions/sec x 500B = 500MB/sec at
  Year 0, 1.5GB/sec at Year 3
  Year 0: 8-broker cluster (kafka.m5.4xlarge)
  Cost: ~$1,200/month

Feature Hashing (in-process, no infrastructure):
  MurmurHash3 in C++ serving binary: < 1 microsecond per feature, negligible

Total monthly serving infrastructure: ~$457,600 at the conservative GPU ceiling
(GPU inference is ~95% of it, so the measured-throughput number above is the single
figure worth getting right).
```

---

## 11. Interview Discussion Points

**Q: Why is calibration critical for an ad CTR model and how do you achieve it?**
**Short:** GSP charges the winner the runner-up's score divided by the winner's own pCTR, so an error on one ad moves its price; train with log loss, Platt-scale on held-out data and monitor the ratio hourly.
Calibration is critical because the price charged is divided by the winner's predicted CTR, so an error on the winner goes straight into the price. Search ad auctions mostly use generalized second-price (GSP) pricing, as this design does. Facebook uses VCG, and display platforms such as Google Ad Manager and AdSense for Content use first-price auctions, where the winner pays its own bid. In GSP, ads are ranked by rank score = bid × pCTR, and the winner's price per click is the runner-up's rank score divided by the winner's own pCTR: CPC_1 = (bid_2 × pCTR_2) / pCTR_1. Because the winner's pCTR is in the denominator, over-predicting it lowers the price charged: predict 2% for the winner when the true rate is 1%, with the runner-up predicted right, and the platform collects half the correct price per click. Under-predict and advertisers are overcharged, cut bids, and fill rate falls. If every pCTR is off by the same factor, the factor cancels in the formula, so check calibration per ad, per advertiser and per score bucket and not only the global ratio. Calibration is achieved by (1) training with proper loss (log-loss directly optimizes calibration), (2) applying Platt scaling on a held-out set to correct systematic over/under-confidence, and (3) monitoring calibration ratio hourly — alert if predicted/actual deviates beyond 5% in any score bucket.

<!-- clip wrong-pctr-wrong-price -->

**Q: How does feature hashing work and what are its failure modes?**
**Short:** Hashing maps field-prefixed IDs into fixed buckets with no vocabulary; the cost is collisions, with about 1 - e^(-n/m) of IDs sharing a bucket, ~6% for 1M ads in 2^24 buckets.
Feature hashing maps a string feature value to an integer bucket via h = hash(field_name + str(value)) % bucket_count. Advantages: no vocabulary needed, handles arbitrary new values, constant memory regardless of cardinality. The failure mode is hash collisions: two different values mapping to the same bucket. The right statistic is not "does any collision exist" (at these scales, always yes) but what share of IDs land in a shared bucket, which is about 1 - e^(-n/m) for n IDs into m buckets. At m = 2^24 = 16.8M buckets with n = 1M unique ad IDs that is 1 - e^(-0.0596) ≈ 5.8%, acceptable because the embedding for a colliding pair is a noisy average of what the two individual embeddings would have been. The same formula shows the design's limit: at a billion user IDs the ratio n/m is ~60 and effectively every bucket is shared, so user_id embeddings are coarse clusters by construction. Using the field name in the hash key prevents cross-field collisions (user_id:123 ≠ ad_id:123).

**Q: How do you handle the latency requirement of 10ms at 1M QPS?**
**Short:** Batch every candidate of an auction into one Redis pipeline and one GPU call, co-locate an auction's keys with hash tags, and quantize the MLP; the stages total ~5 ms P50 and 8 ms P99.
The 10ms budget breaks down as: network + load balancing 1ms, feature hashing (in-memory, microseconds) <0.1ms, Redis embedding batch GET 1-2ms, ONNX GPU inference for batch of 100 ads 2-3ms, Platt calibration (scalar multiply, microseconds) <0.1ms, response serialization 0.5ms = ~5ms P50, 8ms P99. The critical optimizations are: (1) batch all ads in one auction together (one Redis call, one GPU kernel launch), (2) keep embeddings in Redis Cluster, which assigns each key to one of 16,384 hash slots by CRC16 (hash slots, not consistent hashing) so a key deterministically lands on one shard — use hash tags to co-locate the keys of a single auction and avoid cross-shard scatter-gather, (3) use ONNX INT8 quantization for the MLP — reduces inference from 3ms to 1.5ms with <0.1% NE degradation.

**Q: How do you handle model staleness as new ad campaigns launch throughout the day?**
**Short:** Fine-tune hourly on the last 3 hours of impressions, and blend predictions for ads with under 100 impressions with the advertiser's historical CTR as a Beta prior.
A campaign launched at 9 AM will not appear in training data until the nightly retrain, meaning predictions for its ads use only the hashed bucket embedding (which may collide with other ads). Strategy: (1) hourly fine-tuning on the latest 3 hours of impression data — new campaigns see their first gradient update within 1 hour. (2) Cold-start CTR: for ads with fewer than 100 impressions, blend the model prediction with the advertiser's historical average CTR (beta distribution conjugate prior), weighted by impression count. This provides a reasonable estimate for new campaigns before enough data exists to rely on the model.


**Q: How does the FM (Factorization Machine) component capture 2nd-order feature interactions efficiently?**
**Short:** FM gives each field a k-dim embedding and models a pair as their dot product, so it needs n x k parameters, and the sum over all pairs is computable in O(nk) with the square-of-sum identity.
A naive approach to 2nd-order interactions requires learning a weight for every pair of features: with 100 feature fields, that is 100×99/2 = 4,950 parameters — manageable for few features but explodes with hashing to millions of dimensions. FM replaces this with embedding vectors: each feature field i has an embedding v_i of dimension k (k=16 in practice). The interaction between fields i and j is approximated as v_i · v_j (dot product), requiring only n×k parameters (n features × k dims) instead of n^2. The computational trick: sum_over_pairs(v_i · v_j) = 0.5 × (||sum(v_i)||^2 - sum(||v_i||^2)), computable in O(n×k) time instead of O(n^2×k). This is the key efficiency of FM that makes it practical with 100+ feature fields and millions of sparse IDs.

**Q: How would you extend this system to support conversion prediction (P(purchase | click)) in addition to CTR?**
**Short:** Add a conversion head that shares embeddings with the CTR head, wait out the 7-day attribution window before labels are final, and score with bid x pCTR x pCVR.
Conversion prediction requires predicting a much sparser signal: purchases are ~1-5% of clicks, so only about 0.01-0.1% of impressions, against 1-2% for clicks. Architecture extensions: (1) Multi-task learning: add a conversion prediction head alongside the CTR head, sharing the lower-level embeddings and MLP layers but with task-specific output layers. The shared representation transfers click behavior knowledge to the sparser conversion signal. (2) Survival modeling: predict time-to-conversion (some purchases happen days after click) rather than binary next-click conversion. (3) Join time: conversion labels arrive with 7-day delay (attribution window); training data must be held for 7 days before conversion labels are final — this means the conversion model lags the CTR model by 7 days. The final auction score is then: effective_value = bid × P(click) × P(conversion | click), used for value-based bidding.

**Q: What is Normalized Entropy (NE) and why is it preferred over AUC for CTR model evaluation?**
**Short:** NE divides the model's log loss by the log loss of always predicting the average CTR; unlike AUC it penalizes miscalibration, which is what sets auction prices.
NE (Normalized Entropy) = cross-entropy of the model / cross-entropy of a baseline predictor (e.g., predicting the global average CTR for every impression). NE = 1.0 means the model is no better than predicting the mean; NE < 1.0 means the model improves on the baseline (lower cross-entropy = better calibration and ranking). AUC only measures ranking quality (which ad is more likely clicked) but ignores calibration — a miscalibrated model can have high AUC but NE close to 1.0 if its rankings are correct but predictions are systematically biased. For ad auction economics, calibration matters more than ranking; hence NE is the primary metric. NE was popularized as the headline CTR metric by He et al., "Practical Lessons from Predicting Clicks on Ads at Facebook" (ADKDD 2014). The often-repeated rule that a ~1% relative NE improvement is "significant" is a convention, not a published constant, and the revenue it maps to is entirely platform-specific — establish your own NE-to-revenue elasticity from A/B results before treating any threshold as meaningful.

**Q: How do you handle the exploration-exploitation tradeoff in a CTR prediction system serving a live auction?**
**Short:** Only winners generate labels, so reserve a small slice for exploration: epsilon-greedy, Thompson sampling on a per-ad Beta, or a UCB bonus that shrinks with impressions.
The serving system only observes outcomes for ads that win auctions — ads that are consistently outbid never accumulate data, creating a feedback loop where underexplored ads remain underexplored. Strategies: (1) epsilon-greedy exploration: for 2% of auctions, randomly select a winning ad independent of CTR prediction, observe the outcome, and use it as exploration data. (2) Thompson sampling: model CTR as a Beta distribution per ad, sample one CTR from the distribution, use the sample in the auction. Ads with fewer impressions have higher variance, giving them more exploration opportunity. (3) Upper Confidence Bound (UCB): boost predicted CTR by a term proportional to 1/sqrt(impressions), so new ads with high uncertainty get exploration chance. In practice, epsilon-greedy is simplest and lowest-risk; Thompson sampling provides better exploration efficiency but requires distributional modeling of CTR uncertainty.

**Q: How does the hourly incremental fine-tuning avoid catastrophic forgetting of long-term patterns?**
**Short:** Replay ~30% of examples from the 30-day archive into each hourly batch and fine-tune at a tenth of the base learning rate; EWC is rarely worth its extra complexity.
Hourly fine-tuning on only 3 hours of data risks the model forgetting longer-term user behavior patterns that are not represented in the short window (e.g., weekly cyclicality, long-term user interest evolution). Mitigations: (1) Experience replay: mix 30% of training examples from a random sample of the 30-day archive into each hourly fine-tuning batch — the model retains long-term knowledge. (2) Low learning rate for fine-tuning (lr = initial_lr × 0.1): large updates are more likely to destroy learned representations. (3) Elastic Weight Consolidation (EWC): penalize changes to parameters that were most important for previous tasks, measured by the Fisher information matrix. In practice, experience replay alone is sufficient and EWC adds implementation complexity without significant benefit for CTR prediction.

**Q: Facebook found trees plus logistic regression beat either alone. Why choose DeepFM here instead?**
**Short:** Trees learn crosses of dense features; with billions of hashed sparse IDs carrying the signal, DeepFM learns crosses through shared embeddings that trees cannot split on usefully.
In He et al. (ADKDD 2014) boosted trees act as a feature transformer: each tree's leaf index becomes a categorical input to a logistic regression, and the combination beat either model alone by over 3%. Trees split on dense, informative features such as historical CTR counters; a hashed `user_id` with a billion values gives them nothing to split on. DeepFM's FM part learns every pairwise cross between sparse fields as an embedding dot product and its MLP learns higher-order ones, from one shared input (Guo et al. 2017). Choose GBDT+LR when most signal sits in dense historical counters and CPU training cost matters; choose DeepFM when sparse ID crosses carry the signal. Both still need the calibration layer, because neither trains on the unsampled distribution.

**Q: How do you compute the negative-downsampling correction, and why must it change whenever the sampling rate changes?**
**Short:** With negatives kept at rate q, the true probability is p / (p + (1 - p) / q); the formula is tied to q, so a new sampling rate without recalibration makes every pCTR wrong by about the same factor.
Keeping only a fraction q of negatives multiplies the training odds of a click by 1/q, so the true odds are q times the model's odds, which gives `p_true = p / (p + (1 - p) / q)`. At a raw output of 0.5 and q = 0.01 the corrected value is about 0.0099, close to the 1% base rate. The correction is only right for the q the model was trained with. In §9 Failure 2 the pipeline moved to q = 0.002 while serving kept the q = 0.01 correction, and predictions ran 4.8x too high for about 4 hours. Winners priced against a CPM bid or a reserve price paid about 4.8x too little. Store q in the model artifact's metadata, have serving read it from there rather than from a separate config, and block deployment unless the holdout calibration ratio is 1.0 +/- 0.05.
