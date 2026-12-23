# ML Design Interview Framework — 6-Step Deep Dive
## 1. Concept Overview

The 6-step ML design interview framework is a structured methodology for scoping, designing, and communicating machine learning systems in a 45-60 minute interview. Each step corresponds to a distinct phase of real ML system development. The framework prevents the most common interview failure mode: jumping to model architecture before understanding requirements, data, or business context.

The six steps are:
1. Clarify requirements — business and technical constraints
2. Problem formulation — translate business problem to ML task
3. Data and features — sources, engineering, and storage
4. Model selection and training — architecture, training strategy, validation
5. Serving and inference — latency budget, serving pattern, caching
6. Monitoring and iteration — drift detection, retraining, experimentation

This document walks through the framework using a concrete running example: "Design a content recommendation system for a video platform with 100 million users."

---

## 2. Intuition

One-line analogy: the 6-step framework is a funnel — you start wide (business context) and progressively narrow to specific technical decisions, ensuring every decision is justified by an upstream constraint.

Mental model: think of each step as answering one key question:
1. What problem are we actually solving and how will we measure success?
2. How do we frame this as an ML task?
3. What raw material (data) do we have, and how do we shape it into features?
4. What model fits our data size, latency budget, and quality requirement?
5. How does the model get from training to serving predictions in real-time?
6. How do we know if the model is still working next week?

Key insight: interviewers are not just evaluating your knowledge of ML algorithms — they are evaluating whether you think like a senior engineer who ships systems. A candidate who asks "what is our latency requirement?" before drawing a neural network architecture signals production awareness.

---

## 3. Core Principles

**Requirements before architecture.** Every architectural decision must trace back to a stated requirement. Never choose a model, store or serving pattern before naming the constraint it addresses. In a 45-minute interview, spend the first 5-8 minutes on requirements and scale; a design that answers an unstated question reads as a guess.

**Explicit metric hierarchy.** Write down three layers: the business metric (weekly active users, revenue per session), the ML metric that is supposed to move it (NDCG@10, PR-AUC), and the guardrails (P99 latency under 100 ms, policy-violation rate under 0.01%). Optimizing the ML metric must never degrade a guardrail, and the link from ML metric to business metric is itself a hypothesis that an online test has to confirm.

**Data availability drives model choice.** The right model for 10,000 labelled examples (logistic regression, or a GBDT on strong features) is not the right model for 10 billion (deep models with learned embeddings). State data size, label source and label delay before proposing a model; label delay in particular (chargebacks, churn windows) bounds how fresh any model can be.

**Start with a baseline and a non-ML fallback.** A heuristic such as popularity, recency or a rule gives the number every model must beat, and it is what the system serves when the model or feature store is down. If a model cannot beat the heuristic by a margin worth its cost, ship the heuristic.

**Serve the simplest model that meets requirements.** A logistic regression that meets the latency and accuracy targets beats a transformer that barely fits the budget; complexity costs debugging time, retraining time and on-call load. Add complexity only when a measured gap justifies it.

**Design the offline-online loop together.** Training data comes from what serving logs, so decide at design time which features and impressions are logged, how labels are joined (point in time), and how an online test will confirm an offline gain. A design that cannot be evaluated online cannot be improved.

**Monitoring is part of the design.** Plan input drift, prediction drift, delayed-label quality and business guardrails from the start, each with an owner and a threshold. A model without monitoring fails silently.

**Name the weakest point and the trade.** Every design has one: cold start, a feedback loop, label leakage, a latency tail. Saying which one you accepted, and why, is what separates a senior answer from a list of components.

---

## 4. Types / Architectures / Strategies

### Step 1 — Requirements Taxonomy

| Category | Questions to Ask | Example Answers |
|----------|-----------------|-----------------|
| Business metrics | What KPI does this system optimize? | CTR, watch time, revenue, DAU retention |
| Scale | QPS, DAU, catalog size | 10K QPS, 100M users, 10M videos |
| Latency | P99, P50 budget | P99 < 100ms, P50 < 30ms |
| Accuracy | Minimum acceptable metric | AUC > 0.78, NDCG@10 > 0.65 |
| Data | Size, freshness, label quality | 1TB/day, labels delayed 1 hour |
| Infrastructure | Existing ML platform, budget | Kubernetes cluster, $50K/month GPU budget |

### Step 2 — Problem Formulation Taxonomy

| ML Task | Framing | Label | Metric |
|---------|---------|-------|--------|
| Ranking | Given user + context, rank N items | Clicks, watch time (continuous or binary) | NDCG@K, MAP |
| CTR prediction | Given (user, item, context), predict click probability | Binary click | AUC-ROC, log loss |
| Multi-task | Predict multiple objectives jointly | Multiple label types | Weighted average of per-task metrics |
| Retrieval | Given user, retrieve top-K relevant items from large corpus | Engagement | Recall@K |

### Step 3 — Feature Taxonomy

| Feature Type | Examples | Freshness Requirement | Storage |
|-------------|----------|----------------------|---------|
| User static | Demographics, account age | Daily | Redis / DynamoDB |
| User behavioral | 7d watch history, genre preferences | Hourly | Redis |
| User real-time | Views in last 5 minutes, current session | Seconds | Redis (Flink-computed) |
| Item static | Title, description, category, duration | At upload time | Redis |
| Item aggregate | Total views, average rating | Hourly | Redis |
| Interaction | Co-watch rates, collaborative signals | Daily | Offline only (training) |
| Context | Time of day, device type, location | Per-request | Computed at serving time |

### Step 4 — Model Selection Decision Tree

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    root(["Design choices"]) --> d1{"Catalog over 1M items?"}
    d1 -->|yes| d1y["Two-stage:\nretrieval (two-tower ANN) + ranking"]
    d1 -->|no| d1n["Single-stage ranking model"]
    root --> d2{"Training data over 10M examples?"}
    d2 -->|yes| d2y["Deep model (DNN, transformer)"]
    d2 -->|no| d2n["Gradient-boosted trees (LightGBM/XGBoost)"]
    root --> d3{"Latency budget under 20ms?"}
    d3 -->|yes| d3y["Logistic regression or shallow GBT"]
    d3 -->|no| d3n["Deeper model acceptable"]
    root --> d4{"Multiple objectives?"}
    d4 -->|yes| d4y["Multi-task: shared backbone + task heads"]
    d4 -->|no| d4n["Single-objective model"]

    class root req
    class d1,d2,d3,d4 mathOp
    class d1y,d2y,d3y,d4y train
    class d1n,d2n,d3n,d4n base
```

The four axes are independent: each maps one stated requirement (catalog size, data size, latency, number of objectives) to a modeling choice, which is exactly why requirements (steps 1 and 3) must be gathered before a model is selected.

---

## 5. Architecture Diagrams

### Complete Framework Applied to Video Recommendation

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    s1["Step 1 — Requirements\n100M DAU, 10K QPS, 10M videos\nP99 under 100ms\nNDCG@10 over 0.65 (baseline 0.52)"] --> s2["Step 2 — Problem formulation\ntwo-stage ranking\nlabel: watch time over 30s = positive\ncorrect position bias with IPW"]
    s2 --> s3["Step 3 — Data & features\nuser + video embeddings (512d)\ncontext computed live\nsession views via Flink (~30s)\nRedis online, S3 offline"]
    s3 --> s4["Step 4 — Model\nretrieval: two-tower + FAISS IVF\nrecall@500 over 0.85\nranking: LightGBM, 500 trees"]
    s4 --> s5["Step 5 — Serving\nFAISS ~10ms, Redis ~5ms\nranking ~15ms, post-proc ~3ms\ntotal ~70ms P99 (budget 100ms)"]
    s5 --> s6["Step 6 — Monitoring\nPSI hourly on top-20 features\nscore-distribution drift daily\nwatch time real-time\ndaily + drift-triggered retrain"]
    s6 -.->|"drift / new signal"| s3

    class s1 req
    class s2 base
    class s3 io
    class s4 train
    class s5 mathOp
    class s6 mathOp
```

The six steps form a funnel: each box is constrained by the ones above it, and the dotted edge closes the loop — monitoring feeds drift and fresh labels back into features and retraining.

### Latency Budget Decomposition

```mermaid
xychart-beta
    title "P99 latency budget: 100ms (63ms modeled, 37ms headroom)"
    x-axis ["Network", "Gateway", "Feat fetch", "Retrieval", "Ranking", "Post-proc", "Serialize", "Headroom"]
    y-axis "Milliseconds" 0 --> 40
    bar [10, 3, 8, 12, 18, 4, 8, 37]
```

Ranking (18ms) and retrieval (12ms) dominate the modeled spend; the deliberately large 37ms headroom absorbs GC pauses and tail effects so the P99 stays inside 100ms. State this decomposition before choosing a model — a model that does not fit its slice is not a valid option.

### Offline vs Online Evaluation

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    model(["Candidate model"]) --> off["Offline evaluation\nheld-out test, temporal split\nNDCG@10, AUC, Recall@K\nno user impact"]
    model --> shadow["Shadow mode\nreal traffic, predictions logged\nnot shown to users\ncatches skew + latency"]
    shadow --> onl["Online A/B test\n5% traffic, real users\nCTR, watch time, revenue\np under 0.05 to ship"]
    off -.->|"may not correlate:\ndrift, position bias"| onl

    class model io
    class off base
    class shadow mathOp
    class onl req
```

Offline metrics gate cheaply but can mislead — training-data distribution shift and position bias break the offline-to-online correlation. Shadow mode bridges the two by validating scores, latency, and skew on real traffic before any user sees the new model.

---

## 6. How It Works — Detailed Mechanics

### Step 1: Requirements Gathering — Code Pattern

```python
from dataclasses import dataclass, field
from typing import Optional


@dataclass
class BusinessRequirements:
    """Step 1: Capture what the business cares about."""
    # Business outcome
    primary_business_metric: str        # "weekly_watch_time_hours"
    secondary_business_metrics: list[str] = field(default_factory=list)
    guardrail_metrics: list[str] = field(default_factory=list)

    # Scale
    daily_active_users: int = 0         # 100_000_000
    peak_qps: int = 0                   # 10_000
    catalog_size: int = 0               # 10_000_000

    # Latency
    p99_latency_ms: int = 200
    p50_latency_ms: int = 50

    # Data
    daily_events_volume: int = 0        # 5_000_000_000
    label_delay_hours: float = 1.0      # labels available 1h after event
    label_noise_estimate: float = 0.05  # 5% mislabeled

    # Infrastructure
    existing_platform: str = "kubernetes"
    monthly_gpu_budget_usd: int = 50_000


@dataclass
class ProblemFormulation:
    """Step 2: ML task definition."""
    task_type: str                      # "ranking", "classification", "retrieval"
    label_definition: str              # "watch_time > 30s = positive"
    objective_function: str            # "binary_cross_entropy"
    primary_offline_metric: str        # "ndcg@10"
    primary_online_metric: str         # "watch_time_per_session"
    known_biases: list[str] = field(default_factory=list)   # ["position_bias"]
    bias_corrections: list[str] = field(default_factory=list)  # ["ipw"]
```

### Step 2: Position Bias Correction (a concrete formulation detail)

```python
import numpy as np
from numpy.typing import NDArray


def compute_inverse_propensity_weights(
    positions: NDArray[np.int32],
    eta: float = 1.0,
) -> NDArray[np.float64]:
    """
    Compute position-based inverse propensity weights.

    Assumption: P(click | shown at position k) proportional to 1/k^eta
    Weight = 1 / propensity = k^eta

    Args:
        positions: array of positions (1-indexed) at which items were shown
        eta: position bias strength parameter (1.0 = strong, 0 = no bias)
    Returns:
        sample weights to pass to model training
    """
    propensity = 1.0 / (positions.astype(np.float64) ** eta)
    raw_weights = 1.0 / propensity            # == positions ** eta
    # Normalize so weights sum to n (to preserve gradient scale)
    weights = raw_weights / raw_weights.mean()
    return weights


# Usage during training data preparation
positions = np.array([1, 1, 2, 3, 5, 10, 1, 4])   # positions where items were shown
labels    = np.array([1, 0, 1, 0, 0,  0, 1, 1])    # click labels
weights   = compute_inverse_propensity_weights(positions, eta=0.8)

# Pass weights to model:
# lgb.train(..., weight=weights)
# XGBClassifier(...).fit(X, y, sample_weight=weights)
```

**Stated plainly.** `P(click | position k) proportional to 1/k^eta`, so `weight = 1/propensity = k^eta` says: "a click at the bottom of the page is rarer *because it is at the bottom*, not because the item is worse — so count it for more."

| Symbol | What it is |
|--------|------------|
| `k` | The 1-indexed slot the item was shown in. Rank 1 is the top of the page |
| `eta` | Bias strength. `0` = position does not matter at all; `1.0` = strong position bias |
| `1/k^eta` | Propensity — the chance the user even *examined* that slot |
| `k^eta` | The inverse-propensity weight. Rises with depth, undoing the exposure penalty |
| division by the mean | Renormalization so the weights average `1.0` and the gradient scale is unchanged |

**Walk one example.** The eight logged impressions above, at `eta = 0.8`:

```
  position k    k^0.8     weight = k^0.8 / mean      label
  ------------------------------------------------------------
      1         1.000            0.398                 1
      1         1.000            0.398                 0
      2         1.741            0.692                 1
      3         2.408            0.958                 0
      5         3.624            1.441                 0
     10         6.310            2.509                 0
      1         1.000            0.398                 1
      4         3.031            1.206                 1
  ------------------------------------------------------------
  mean(k^0.8) = 2.5143            mean(weight) = 1.000

  rank 10 vs rank 1 :  10^0.8 / 1^0.8 = 6.31x
```

A click at rank 10 counts **6.31 times** a click at rank 1. Without that correction the model learns "items shown at the top get clicked", which is a fact about the old ranker's layout rather than about relevance — and retraining on it locks the current ordering in place, a feedback loop that never surfaces a good item the previous model happened to bury.

**Why `eta` is tuned rather than fixed at 1.0.** `eta = 1.0` assumes examination probability falls exactly as `1/k`, which over-corrects on interfaces where users scan the whole page; `eta = 0` disables the correction entirely. It is normally estimated from result-randomization or swap experiments. Two directions to check when weights look wrong: an over-large `eta` makes deep-position clicks dominate the loss and blows up gradient variance, and a weight column that *falls* with depth means the propensity was normalized in place of its inverse — the correction is then running backwards, amplifying exactly the bias it was meant to remove. That inversion is the single easiest mistake to ship here, which is why the code above computes `raw_weights = 1.0 / propensity` explicitly instead of normalizing `propensity` directly. Assert it: `weights[positions.argmax()] > weights[positions.argmin()]` must hold.

### Step 3: Point-in-Time Feature Join (the critical data correctness step)

```python
import pandas as pd
from datetime import timedelta


def point_in_time_join(
    label_events: pd.DataFrame,    # columns: user_id, item_id, event_time, label
    feature_snapshots: pd.DataFrame,  # columns: user_id, feature_time, feature_value
    feature_name: str,
    max_age_hours: int = 24,
) -> pd.DataFrame:
    """
    Join features to labels using the most recent feature snapshot
    that was available BEFORE the label event time.

    This prevents data leakage where future feature values are used to
    predict past labels.

    Args:
        label_events: training labels with timestamps
        feature_snapshots: historical feature values with computation timestamps
        feature_name: name of feature being joined
        max_age_hours: maximum age of feature snapshot to use; older snapshots
                       are treated as missing to avoid staleness

    Returns:
        label_events with feature column added
    """
    result_rows = []

    for _, event in label_events.iterrows():
        event_time = event["event_time"]
        user_id = event["user_id"]
        cutoff = event_time - timedelta(hours=max_age_hours)

        # Find the most recent feature snapshot for this user
        # that was computed BEFORE the event (point-in-time correct)
        user_features = feature_snapshots[
            (feature_snapshots["user_id"] == user_id)
            & (feature_snapshots["feature_time"] < event_time)
            & (feature_snapshots["feature_time"] >= cutoff)
        ]

        if user_features.empty:
            feature_value = None   # handle missing in model
        else:
            feature_value = user_features.sort_values("feature_time").iloc[-1]["feature_value"]

        row = event.to_dict()
        row[feature_name] = feature_value
        result_rows.append(row)

    return pd.DataFrame(result_rows)


# BROKEN pattern — future leakage:
# training_data = label_events.merge(features, on="user_id")
# This joins the CURRENT feature value, which may have been computed
# using information that post-dates the label event.

# CORRECT pattern:
# training_data = point_in_time_join(label_events, feature_snapshots, "7d_watch_count")
```

### Step 4: Model Selection and Training

```python
import lightgbm as lgb
from sklearn.model_selection import TimeSeriesSplit
import optuna


def train_ranking_model(
    X_train: pd.DataFrame,
    y_train: pd.Series,
    groups_train: pd.Series,     # number of items per query (for LTR)
    sample_weights: NDArray[np.float64],
) -> lgb.Booster:
    """
    Train a LambdaRank model for learning-to-rank.
    Uses temporal cross-validation to prevent leakage.
    """

    def objective(trial: optuna.Trial) -> float:
        params = {
            "objective": "lambdarank",
            "metric": "ndcg",
            "ndcg_eval_at": [10],
            "num_leaves": trial.suggest_int("num_leaves", 31, 255),
            "learning_rate": trial.suggest_float("learning_rate", 0.01, 0.3, log=True),
            "n_estimators": trial.suggest_int("n_estimators", 100, 1000),
            "min_child_samples": trial.suggest_int("min_child_samples", 5, 100),
            "subsample": trial.suggest_float("subsample", 0.6, 1.0),
            "colsample_bytree": trial.suggest_float("colsample_bytree", 0.6, 1.0),
            "verbose": -1,
        }

        # Temporal split: train on days 1-21, validate on days 22-28
        # Never use random split for time-series ML data
        split_idx = int(len(X_train) * 0.75)
        X_tr, X_val = X_train.iloc[:split_idx], X_train.iloc[split_idx:]
        y_tr, y_val = y_train.iloc[:split_idx], y_train.iloc[split_idx:]
        g_tr = groups_train.iloc[:split_idx]
        g_val = groups_train.iloc[split_idx:]
        w_tr = sample_weights[:split_idx]

        model = lgb.LGBMRanker(**params)
        model.fit(
            X_tr, y_tr,
            group=g_tr,
            sample_weight=w_tr,
            eval_set=[(X_val, y_val)],
            eval_group=[g_val],
            callbacks=[lgb.early_stopping(50, verbose=False)],
        )
        return model.best_score_["valid_0"]["ndcg@10"]

    study = optuna.create_study(direction="maximize")
    study.optimize(objective, n_trials=50, timeout=3600)

    # Final model with best params
    best_model = lgb.LGBMRanker(**study.best_params)
    best_model.fit(X_train, y_train, group=groups_train, sample_weight=sample_weights)
    return best_model.booster_
```

### Step 5: Serving Architecture

```python
import time
import redis
import faiss
import numpy as np
from typing import Any


class VideoRecommendationServer:
    """
    Serves video recommendations using two-stage retrieval + ranking.
    Latency budget: P99 < 100ms
    """

    def __init__(
        self,
        faiss_index: faiss.Index,
        ranking_model: lgb.Booster,
        redis_client: redis.Redis,
        retrieval_k: int = 500,
        final_k: int = 50,
    ) -> None:
        self.faiss_index = faiss_index
        self.ranking_model = ranking_model
        self.redis_client = redis_client
        self.retrieval_k = retrieval_k
        self.final_k = final_k

    def recommend(self, user_id: str, context: dict[str, Any]) -> list[str]:
        t_start = time.perf_counter()

        # Stage 0: Fetch user embedding from Redis (target: <5ms)
        user_embedding = self._fetch_user_embedding(user_id)
        t_after_embed = time.perf_counter()

        # Stage 1: ANN retrieval (target: <12ms)
        candidate_ids, candidate_embeddings = self._retrieve_candidates(user_embedding)
        t_after_retrieval = time.perf_counter()

        # Stage 2: Fetch item features from Redis (target: <8ms)
        item_features = self._fetch_item_features(candidate_ids)
        t_after_features = time.perf_counter()

        # Stage 3: Ranking model inference (target: <18ms)
        scores = self._rank_candidates(user_id, candidate_ids, item_features, context)
        t_after_ranking = time.perf_counter()

        # Stage 4: Post-processing (diversity, policy) (target: <3ms)
        final_ids = self._post_process(candidate_ids, scores)
        t_end = time.perf_counter()

        # Emit latency breakdown to metrics system
        self._emit_latency_metrics({
            "embed_ms": (t_after_embed - t_start) * 1000,
            "retrieval_ms": (t_after_retrieval - t_after_embed) * 1000,
            "feature_ms": (t_after_features - t_after_retrieval) * 1000,
            "ranking_ms": (t_after_ranking - t_after_features) * 1000,
            "postproc_ms": (t_end - t_after_ranking) * 1000,
            "total_ms": (t_end - t_start) * 1000,
        })

        return final_ids

    def _fetch_user_embedding(self, user_id: str) -> np.ndarray:
        raw = self.redis_client.get(f"user_emb:{user_id}")
        if raw is None:
            return np.zeros(512, dtype=np.float32)  # cold start fallback
        return np.frombuffer(raw, dtype=np.float32)

    def _retrieve_candidates(
        self, user_embedding: np.ndarray
    ) -> tuple[list[str], np.ndarray]:
        query = user_embedding.reshape(1, -1)
        _, indices = self.faiss_index.search(query, self.retrieval_k)
        candidate_ids = [str(i) for i in indices[0] if i >= 0]
        return candidate_ids, indices

    def _fetch_item_features(self, item_ids: list[str]) -> dict[str, dict]:
        # Batch fetch — single round trip to Redis
        pipeline = self.redis_client.pipeline()
        for item_id in item_ids:
            pipeline.hgetall(f"item_feat:{item_id}")
        results = pipeline.execute()
        return {item_id: result for item_id, result in zip(item_ids, results)}

    def _rank_candidates(
        self,
        user_id: str,
        candidate_ids: list[str],
        item_features: dict[str, dict],
        context: dict[str, Any],
    ) -> np.ndarray:
        feature_matrix = self._build_feature_matrix(user_id, candidate_ids, item_features, context)
        return self.ranking_model.predict(feature_matrix)

    def _build_feature_matrix(self, user_id, candidate_ids, item_features, context) -> np.ndarray:
        # Build feature matrix for LightGBM inference
        # (actual feature engineering omitted for brevity)
        return np.random.rand(len(candidate_ids), 200).astype(np.float32)

    def _post_process(self, candidate_ids: list[str], scores: np.ndarray) -> list[str]:
        ranked_indices = np.argsort(scores)[::-1]
        return [candidate_ids[i] for i in ranked_indices[:self.final_k]]

    def _emit_latency_metrics(self, metrics: dict[str, float]) -> None:
        pass  # emit to Prometheus / DataDog
```

### Step 6: Monitoring

```python
import numpy as np
from scipy.stats import ks_2samp


def compute_population_stability_index(
    baseline: np.ndarray,
    current: np.ndarray,
    n_bins: int = 10,
    epsilon: float = 1e-8,
) -> float:
    """
    Compute Population Stability Index (PSI) to detect feature drift.

    PSI < 0.1: no significant change
    PSI 0.1-0.2: moderate change, investigate
    PSI > 0.2: significant shift, trigger retraining

    Args:
        baseline: feature values from training data distribution
        current: feature values from recent serving data
        n_bins: number of bins for histogram
    Returns:
        PSI value
    """
    bins = np.percentile(baseline, np.linspace(0, 100, n_bins + 1))
    bins[0] = -np.inf
    bins[-1] = np.inf

    baseline_freq = np.histogram(baseline, bins=bins)[0] / len(baseline)
    current_freq = np.histogram(current, bins=bins)[0] / len(current)

    # Clip to avoid log(0)
    baseline_freq = np.clip(baseline_freq, epsilon, None)
    current_freq = np.clip(current_freq, epsilon, None)

    psi = np.sum((current_freq - baseline_freq) * np.log(current_freq / baseline_freq))
    return float(psi)


def should_retrain(
    feature_psi_scores: dict[str, float],
    business_metric_change: float,   # fractional change from baseline, e.g. -0.03
    psi_threshold: float = 0.2,
    metric_drop_threshold: float = -0.05,
) -> tuple[bool, str]:
    """
    Determine whether to trigger model retraining.
    Returns (should_retrain, reason).
    """
    # Check feature drift
    drifted_features = [f for f, psi in feature_psi_scores.items() if psi > psi_threshold]
    if drifted_features:
        return True, f"Feature drift detected: {drifted_features}"

    # Check business metric degradation
    if business_metric_change < metric_drop_threshold:
        pct = business_metric_change * 100
        return True, f"Business metric dropped {pct:.1f}% below baseline"

    return False, "No retraining needed"
```

---

## 7. Real-World Examples

**Netflix homepage construction**: the page is built in stages rather than as one ranked list — candidates are generated per row, a ranking model orders items inside each row, and a separate model orders the rows themselves, all under a page-level objective. This is how Netflix has described page construction in talks and blog posts, but no single publication states the three stages in these terms, so do not present the breakdown as a cited architecture. For a fully citable staged design, use YouTube instead (Covington et al., RecSys 2016 — candidate generation then ranking, with the objective and features spelled out). Either way the transferable lesson is the same: a "recommendation system" in production is several models with different objectives, each with its own training pipeline, serving infrastructure, and monitoring — not one.

**Twitter (X) timeline ranking**: the For You feed narrows roughly 500 million posts per day down to about 1,500 candidates per request, drawn from several candidate sources (in-network and out-of-network, using graph and embedding signals rather than a single retrieval model), then scores them with a ~48-million-parameter neural ranker that outputs ten engagement probabilities (like, reply, retweet, profile click, and others). A weighted utility function combines those ten into the final score. Described in their March 2023 open-source release and accompanying engineering blog post.

**Amazon product recommendations**: "Customers who bought X also bought Y" is item-to-item collaborative filtering (Linden, Smith and York, 2003), which precomputes an item-to-item similarity table offline so the online step is a cheap lookup against the user's recent items. The design point that still holds: pushing the expensive computation offline is what let the online path scale to the full catalog.

---

## 8. Tradeoffs

### Single-Stage vs Two-Stage

| Dimension | Single-Stage | Two-Stage (Retrieval + Ranking) |
|-----------|-------------|--------------------------------|
| Complexity | Low | High (two models, two serving stacks) |
| Catalog size limit | ~10,000 items (must score all) | Millions (ANN search for retrieval) |
| Quality | Potentially higher (no recall cap) | Bounded by retrieval recall |
| Latency | Predictable | Additive (retrieval + ranking) |
| Iteration speed | Faster | Slower (two systems to update) |

### Multi-Task vs Single-Task Models

| Dimension | Multi-Task | Single-Task |
|-----------|-----------|-------------|
| Training data efficiency | High (shared gradients) | Lower |
| Negative transfer risk | Yes (conflicting objectives) | No |
| Serving complexity | One model | One model per task |
| Metric optimization | Requires utility function | Directly optimizes target |
| Typical use | Recommendation, ads | Fraud detection, simple CTR |

---

## 9. When to Use / When NOT to Use

### Use the full 6-step framework when:
- The interview problem involves a large-scale user-facing ML system (search, recommendation, ads, fraud)
- The problem has multiple stakeholders with conflicting requirements
- The problem involves both retrieval at scale and personalization
- You need to justify architectural decisions with concrete constraints

### Skip or compress steps when:
- The problem is clearly scoped (e.g., "design a binary classifier for churn prediction" — no retrieval stage needed)
- The catalog is small (<10,000 items) — two-stage is over-engineering
- Offline inference is acceptable — serving complexity drops dramatically
- The interview emphasizes model design over system design

### Common interview time allocation (45 minutes):
- Step 1 (Requirements): 5 minutes
- Step 2 (Formulation): 5 minutes
- Step 3 (Features): 8 minutes
- Step 4 (Model): 10 minutes
- Step 5 (Serving): 10 minutes
- Step 6 (Monitoring): 5 minutes
- Buffer / deep-dive on interviewer interest: 2 minutes

---

## 10. Common Pitfalls

**Jumping to model architecture**: the most common interview mistake. Candidates immediately say "I'd use a transformer" without asking about data size, latency budget, or label availability. A transformer with 100M parameters cannot run in 5ms. Always ask requirements first.

**Ignoring position bias**: candidates design a ranking system trained on click logs and never mention that high-position items receive more clicks regardless of quality. A model trained naively on these labels learns to rank items high because they were shown high, creating a feedback loop. Mention IPW or position-as-feature during Step 2.

**Vague feature lists**: "I'd use user features and item features" without specifying which features, how they are computed, and what freshness they require. Interviewers probe feature specificity. Be concrete: "user's 7-day genre preference distribution, computed by a daily Spark job over the click log."

**Missing the cold start problem**: designing a collaborative filtering or embedding-based system without addressing what happens for new users (0 interactions) or new items (0 engagements). Cold start handling demonstrates production thinking.

**No monitoring plan**: designing a complete training and serving system and then stopping. Production ML systems degrade silently. A plan to detect and respond to degradation is expected in senior-level interviews.

**Training-serving skew in feature discussion**: proposing feature engineering in training (Spark join) without noting that serving must compute the same features in real-time (fast path). If you don't address this, experienced interviewers will ask "how do you ensure the features in training match what you compute at serving time?" — and if you haven't thought about it, the answer will show.

**BROKEN → FIX: training a ranker on raw clicks with no position signal.** The position-bias pitfall above, in code. Logged impressions carry the slot each item was shown in.

```python
import lightgbm as lgb
import pandas as pd

FEATURES: list[str] = ["user_genre_affinity", "item_ctr_7d", "item_age_days"]   # illustrative


# BROKEN: the model cannot tell "good item" from "item that sat in slot 1"
def train_broken(logs: pd.DataFrame) -> lgb.LGBMClassifier:
    return lgb.LGBMClassifier(n_estimators=500).fit(logs[FEATURES], logs["clicked"])
# a mediocre item that held slot 1 for a week inherits slot 1's click rate as "quality",
# gets ranked first again, and the feedback loop locks it in
```

```python
# FIX: position is a training feature, then held constant at serving
def train_fixed(logs: pd.DataFrame) -> lgb.LGBMClassifier:
    return lgb.LGBMClassifier(n_estimators=500).fit(logs[FEATURES + ["position"]], logs["clicked"])


def score_for_ranking(model: lgb.LGBMClassifier, candidates: pd.DataFrame) -> pd.Series:
    x = candidates[FEATURES].assign(position=1)   # every candidate scored as if shown in slot 1
    return pd.Series(model.predict_proba(x)[:, 1], index=candidates.index)
```

During training the `position` column absorbs the share of clicks explained by the slot, so the other features are left to explain quality; at serving every candidate gets the same position, so the slot cannot reorder them. This is the cheap version: it assumes the position effect is mostly separable from the item features, which a tree model does not guarantee. The stronger fix is inverse-propensity weighting with propensities estimated from a small slice of randomised traffic, which is what the walkthrough's Step 2 names.

---

## 11. Technologies & Tools

| Step | Tools | Notes |
|------|-------|-------|
| Requirements | None | No tools needed at this stage |
| Problem formulation | LightGBM, PyTorch, sklearn | GBT for tabular; transformer for sequence |
| Feature engineering | Apache Spark, Flink, dbt | Spark for batch, Flink for streaming |
| Feature store | Feast, Tecton, Redis, S3 | Redis for online, S3/Hive for offline |
| Model training | PyTorch, LightGBM, Optuna, MLflow | MLflow for experiment tracking |
| ANN retrieval | FAISS, ScaNN, Pinecone | FAISS self-hosted, Pinecone managed |
| Model serving | Triton, BentoML, Ray Serve, TF Serving | Triton best for multi-framework GPU |
| Monitoring | Evidently AI, Arize | Evidently open-source, PSI for drift |
| Orchestration | Kubeflow Pipelines, Airflow | Airflow most widely deployed |

---

## 12. Interview Questions with Answers

**Q: How would you start an ML system design interview?**
**Short:** Ask requirements questions first, covering business metric, scale, latency budget, data, and minimum offline metric.
Start by asking requirements questions before drawing any diagram. Ask: (1) What business metric does this optimize? (2) What is the scale — QPS, users, catalog size? (3) What is the latency budget — P99? (4) What training data is available and how are labels generated? (5) What is the acceptable minimum offline metric? This signals production awareness and prevents designing a system that cannot meet the actual constraints.

**Q: How do you formulate a recommendation problem as an ML task?**
**Short:** Frame a large catalog as two-stage retrieval plus ranking, then define the label, objective, and known biases to correct.
First decide the task type: if the catalog is large (>10K items), frame it as two-stage — retrieval (find candidates) + ranking (score candidates). Define the label: clicks are noisy but abundant; dwell time is higher quality but delayed. Define the objective: binary cross-entropy for CTR; lambdarank loss for learning-to-rank with NDCG optimization. Identify biases: position bias (items shown at the top get more clicks), popularity bias (popular items dominate). Plan corrections: inverse propensity weighting for position bias, popularity debiasing for collaborative signals.

**Q: What is the difference between offline and online evaluation of ML models?**
**Short:** Offline evaluation uses held-out metrics with no user impact, while online evaluation runs a controlled A/B test with real users.
Offline evaluation measures model quality on a held-out test set without any user impact. Metrics include AUC-ROC, NDCG@K, precision@K, RMSE. Online evaluation runs a controlled experiment (A/B test) with real users, measuring business metrics (CTR, revenue, engagement). Offline metrics may not correlate with online metrics due to distribution shift between training data and current user behavior, position bias in click logs, or proxy metric misalignment. Always validate offline → online metric correlation before relying on offline metrics as proxies.

**Q: How do you handle a catalog of 100 million items for real-time recommendation?**
**Short:** A two-stage design retrieves top-1000 candidates via ANN search, then a richer model ranks only that shortlist.
A two-stage architecture is required. Stage 1 (retrieval): use a two-tower model to learn user and item embeddings, then build a FAISS or ScaNN index over all item embeddings. At serving time, embed the user and perform ANN search to retrieve top-1000 candidates in <15ms. Stage 2 (ranking): use a rich feature model (LightGBM or DNN) to score the 1,000 candidates with user features, item features, and contextual features in <25ms. This architecture reduces the expensive ranking computation from 100M items to 1,000.

**Q: How do you choose between LightGBM and a deep neural network for ranking?**
**Short:** LightGBM suits smaller tabular data with fast CPU serving, while a DNN suits huge datasets with sparse or unstructured features.
LightGBM is preferred when: training data is <100M examples; features are mostly tabular (counts, ratios, categorical); serving must be extremely fast (<5ms on CPU); interpretability is needed (feature importance). Deep neural networks are preferred when: training data exceeds 100M examples; raw features are sparse or unstructured (embeddings, text); interactions between features are complex and hard to engineer manually; GPU serving infrastructure is available. In practice, LightGBM often matches DNN quality on tabular data while being 10-100x cheaper to serve.

**Q: How do you detect and handle training-serving skew?**
**Short:** Prevent skew with a shared feature-computation library, and detect it by comparing serving and training feature distributions daily.
Prevention: implement feature computation using a shared library (Python package) imported by both the training pipeline and the serving pipeline. The same code path computes the same feature value. Detection: log serving-time features for a random sample (1%) of requests; run statistical tests comparing the serving feature distribution to the training feature distribution daily; alert if KS test p-value < 0.01 or if PSI > 0.1 for any key feature. Response: investigate the root cause (schema change, different preprocessing, missing data handling difference), fix the discrepancy, and retrain.

**Q: What is multi-task learning and when do you use it for recommendation?**
**Short:** Multi-task learning shares one backbone across several objectives, risking negative transfer if the task gradients conflict.
Multi-task learning (MTL) trains a single model to predict multiple objectives simultaneously, sharing a feature backbone. Use it when: (1) you need to optimize multiple business metrics (CTR, CVR, dwell time) without training separate models; (2) some tasks have limited training data and can borrow signal from related tasks (auxiliary tasks). The risk is negative transfer — if task gradients conflict, the shared representation may not optimize any task well. Mitigation: use task-specific learning rate scaling, gradient surgery, or uncertainty-based task weighting. MTL is used in YouTube, Twitter, and TikTok for recommendation.

**Q: How do you handle label delay in a recommendation system?**
**Short:** Use a faster proxy label, enforce a temporal cutoff, or share a backbone between a fast and a slow label in a multi-task model.
Label delay means the outcome (e.g., purchase 24 hours after recommendation) is not available at the time of training. Strategies: (1) use a proxy label with lower delay (click available in minutes vs purchase in hours); (2) train on delayed labels with a temporal cutoff — exclude examples whose outcome window has not yet closed; (3) use a multi-task model where the fast proxy label (click) is task 1 and the slow business label (purchase) is task 2, sharing the backbone. The most dangerous error is including future labels in training — always enforce a temporal gap between training cutoff and label observation window.

**Q: How do you prioritize features for a ranking model?**
**Short:** Start from domain-known high-signal features, then keep only those whose measured NDCG gain justifies their serving cost.
Start with the highest-signal features known from domain knowledge: for recommendation, user interest embeddings and item embeddings are typically the strongest. Use SHAP values or LightGBM feature importance on an initial model to identify the top 20 features by contribution. Measure the marginal gain of adding features: retrain with feature subsets and compare NDCG. Remove features that do not improve NDCG by > 0.1% — they add serving latency and fragility without benefit. Special attention to features that are expensive to compute at serving time: if a feature requires a database join and adds 5ms of latency for 0.05% NDCG gain, drop it.

**Q: What is shadow mode deployment and why is it important?**
**Short:** Shadow mode runs a new model on live traffic without serving its predictions, validating it before an A/B test.
Shadow mode (also called shadow deployment or dark launch) runs a new model on production traffic, receiving the same requests as the production model, but without serving its predictions to users. The shadow model's predictions are logged and compared to the production model's predictions. Benefits: (1) validates that the new model produces sensible scores for real traffic (not just test set); (2) measures serving latency under real traffic load; (3) catches training-serving skew before users are affected; (4) enables offline comparison of model outputs without running an A/B test. Run shadow mode for 2-4 hours before promoting to A/B test.

**Q: How do you design the monitoring strategy for a recommendation model?**
**Short:** Monitor data quality, model health, and business metrics as three layers, each with its own alert threshold.
Three layers of monitoring: (1) Data quality — schema validation on every feature pipeline run; distribution drift (PSI) measured daily on top-20 features; alert threshold PSI > 0.2. (2) Model health — prediction score distribution monitored daily; alert if mean score drifts > 2 standard deviations from baseline; if online labels are available quickly, monitor AUC daily. (3) Business metrics — track primary metric (CTR, engagement) in real-time dashboards with automated rollback if the metric drops > 5% below baseline for > 30 minutes. Monitoring SLA: an alert must fire within 1 hour of a detectable degradation.

**Q: Which validation-gate failures should block a routine retrain automatically, and which should go to a human?**
**Short:** Block automatically on a metric below threshold, a non-significant gain, latency over SLA, a fairness gap or shadow disagreement; send architecture changes and repeated failures to a human.
A routine retrain should pass or fail without a person, so every check that can be written as a number blocks automatically: (1) the offline metric is above threshold (for example NDCG@10 > 0.65); (2) the improvement over production is statistically significant (paired test, p < 0.05 on the test set); (3) P99 inference latency is within SLA (for example under 20 ms for a ranking model); (4) the performance gap across demographic groups is under 10% relative; (5) shadow-mode output correlates with production above 0.7 as a sanity check. Any failure halts the pipeline and alerts the owner. Human review is for decisions a threshold cannot make: a new architecture or feature set, a change to the gate thresholds themselves, and a model that has failed the gate several retrains in a row, which usually means the data, not the model, has changed.

**Q: How do you handle cold start for new users in a recommendation system?**
**Short:** Cold start progresses from demographic-only signals to a content-collaborative blend as interaction history accumulates.
Cold start for new users (0 historical interactions) is handled in stages. Day 0 (account creation): use demographic features (age, location, device) and context (time, onboarding survey responses) with a content-based model that does not require interaction history. Day 1-3 (sparse history): use a hybrid model that blends content-based signals (high weight) with collaborative filtering (low weight). Week 1+ (sufficient history): transition fully to collaborative / embedding-based model. The transition should be smooth (weight interpolation based on interaction count). A common threshold: collaborative filtering starts dominating after 10 interactions. Track cold-start users separately in monitoring — they often have different engagement patterns.

**Q: What questions should you ask to clarify the data availability for an ML problem?**
**Short:** Clarify label volume, feedback type, label noise and delay, feature availability at serving time, and any class imbalance.
Key questions: (1) How many labeled training examples exist? (10K vs 100M changes model choice dramatically.) (2) How are labels generated — explicit feedback (ratings) or implicit feedback (clicks, dwell time)? (3) What is the label noise rate — are clicks reliable proxies for quality? (4) What is the label delay — how long after a recommendation is made do you know the outcome? (5) Are features available at training time and at serving time? Which features are unavailable at serving time? (6) What is the data retention policy — how far back does historical data go? (7) Is there a significant class imbalance — for fraud detection, 0.1% fraud rate requires careful sampling strategy.

**Q: How do you avoid data leakage in ML training pipelines?**
**Short:** Guard against temporal, feature, preprocessing, and group leakage, with temporal splitting as the single most important safeguard.
Data leakage occurs when information from the future (relative to the prediction time) contaminates training examples. Common sources: (1) temporal leakage — using features computed after the label event (fix: point-in-time correct feature joins); (2) feature leakage — including features that are derived from or highly correlated with the label (fix: audit features for logical impossibility at prediction time); (3) test set contamination — preprocessing statistics (mean, std, vocabulary) computed on the full dataset including the test set (fix: fit preprocessors only on training fold); (4) group leakage — users or items appear in both train and test sets, inflating apparent generalization (fix: group-based train-test split). Temporal splitting is the most important safeguard: always train on earlier data and test on later data.

**Q: Why does the retrieval stage optimize recall while the ranking stage optimizes precision?**
**Short:** Retrieval must not drop relevant items before ranking sees them, since a missed item can never be recovered downstream.
Retrieval must not drop relevant items before ranking ever sees them, so it maximizes recall@K; ranking then reorders that small set for precision. Retrieval recall is a hard ceiling on the whole system — an item missed at retrieval can never be recovered by ranking downstream. In practice you set an explicit target (recall@500 > 0.90) and monitor retrieval recall separately from end-to-end NDCG, because a ranking gain is worthless if retrieval already threw the best item away.

**Q: When is a single-stage ranking model the right choice over a two-stage retrieval + ranking design?**
**Short:** A single stage works when the catalog is small enough to score every item, avoiding the recall ceiling two-stage designs impose.
Use a single stage when the catalog is small enough to score every item — roughly under 10,000 — so you avoid a retrieval recall ceiling entirely. Two-stage adds a second model and serving stack and caps quality at retrieval recall, but it is unavoidable once the catalog reaches millions because you cannot score them all in the latency budget. Single-stage is simpler, has no recall cap, and iterates faster, so reach for two-stage only when catalog size forces ANN retrieval.

---

## 13. Best Practices

Always state the latency budget before choosing a model architecture. A model that cannot meet the latency SLA is not a valid option, regardless of its offline AUC.

Use temporal splitting for all time-series ML problems. Random splitting inflates offline metrics by allowing the model to see future data during validation.

Establish a simple baseline before proposing complex architectures. For ranking, a popularity-based ranker (most watched in the user's country in the last 7 days) is a valid baseline. Measure NDCG@10 of the baseline before claiming a complex model is needed.

Separate concerns: feature computation, model training, and model serving should be independent, versioned, and testable systems. Tight coupling between these phases makes debugging production issues nearly impossible.

Document the label definition precisely. "Click" can mean first frame loaded, intentional click with > 1 second dwell, or any tap. The label definition determines what behavior the model learns to predict. An imprecise label definition is a production incident waiting to happen.

Plan for graceful degradation at every layer: if the feature store is slow (circuit break to cached features), if the retrieval model is unavailable (fall back to popularity-based retrieval), if the ranking model times out (fall back to retrieval model scores directly).

---

## 14. Case Study

### Design a Content Recommendation System (Full 6-Step Walkthrough)

**Problem**: Design the recommendation system for a video streaming platform with 100M users and 10M videos. Optimize for watch time. QPS: 10,000. P99 latency: 100ms.

**Step 1 — Requirements**:
- Business metric: total weekly watch time (primary), subscriber retention (guardrail)
- Scale: 100M DAU, 10K QPS, 10M videos, 2B interaction events/day
- Latency: P99 < 100ms total, P50 < 35ms
- Accuracy: NDCG@10 > 0.65 (current heuristic baseline: 0.48)
- Data: click logs (available immediately), watch time (available after video ends, median 4 minutes delay)
- Infrastructure: Kubernetes on GCP, $40K/month GPU budget

```
requests_per_day = QPS x 86400
per_user_per_day = requests_per_day / DAU
```

**In plain terms.** A scale line like "100M DAU, 10K QPS, 2B events/day, 1TB/day" is four numbers that must agree with each other. Read it as: "divide the daily totals by 86,400 seconds, and check that the per-second and per-day views describe the same system."

| Symbol | What it is |
|--------|------------|
| `DAU` | Distinct users in a day. The population, not a rate |
| `86,400` | Seconds in a day. The only conversion factor in the whole estimate |
| `QPS` | Requests per second the serving path must absorb |
| `QPS x 86,400` | Requests per day — the bridge from the serving view to the user view |
| peak multiplier | Ratio of busy-hour QPS to daily average. Decides whether `10K` is the average or the ceiling |
| `bytes/day / events/day` | Average bytes per event. The cross-check that ties storage to traffic |

**Walk one example.** Turn each stated number into the others and see whether they close:

```
  requests per day    :  10,000 QPS x 86,400 s        =    864,000,000 req/day
  per user per day    :  864M / 100M DAU              =           8.64 req/user
    ...if 10K QPS is the daily average

  ...if 10K QPS is instead the busy-hour peak at 2x average:
  average QPS         :  10,000 / 2                   =          5,000 QPS
  requests per day    :  5,000 x 86,400               =    432,000,000 req/day
  per user per day    :  432M / 100M DAU              =           4.32 req/user

  event volume        :  2,000,000,000 events/day
  average event rate  :  2e9 / 86,400                 =         23,148 events/s
  events per request  :  2e9 / 864,000,000            =           2.31 events/req

  storage cross-check :  1 TB/day / 2e9 events        =      500 bytes/event
  annual raw volume   :  1 TB/day x 365               =         365 TB/year
```

Both readings of the QPS number are plausible for a streaming product, and the design changes with the answer: **at 8.64 requests per user per day the 10K figure is already the ceiling; at 4.32 the peak is 20K and every capacity number above doubles.** "Is that average or peak?" is therefore a requirements question, not a nitpick — it is the difference between provisioning for 10K and for 20K.

The last two lines are the cheap sanity check most candidates skip. 500 bytes per interaction event is entirely believable for a row of ids, timestamps, and a few context fields, so the `1TB/day` and `2B events/day` claims are consistent rather than two unrelated guesses. Had it come out at 50KB per event, one of the two numbers would be wrong — and 365 TB/year is the figure that actually drives the retention policy and the offline store bill.

**Step 2 — Problem Formulation**:
- Task: two-stage (retrieval + ranking) — 10M videos requires ANN retrieval
- Label: watch_time_ratio = watched_seconds / video_duration; threshold 0.3 = positive
- Retrieval objective: recall@500 > 0.90 (top-500 must contain most relevant items)
- Ranking objective: lambdarank, optimize NDCG@10
- Known biases: position bias (correct with IPW), popularity bias (correct with popularity-debiased embeddings)

**Step 3 — Data and Features**:
- User embeddings (512d): trained by two-tower, updated daily, stored in Redis
- User behavioral: 7d genre history, 30d creator subscriptions — daily Spark job, Redis
- User real-time: videos watched in current session — Flink, <30 second latency, Redis
- Item embeddings (512d): trained at video upload time, stored in Redis + FAISS index
- Item aggregates: 7d average completion rate, creator subscriber count — daily, Redis
- Context: time of day, device type — computed at request time (no storage needed)

**Step 4 — Model**:
- Retrieval: two-tower (user encoder 512d, video encoder 512d), trained with in-batch negatives + hard negatives; FAISS IVF100 index for ANN search; retrain weekly
- Ranking: LightGBM LambdaRank, 300 features, 500 trees, depth 7; retrain daily
- Multi-task option (future): add "add to watchlist" as auxiliary task to improve embedding quality for long-tail videos

**Step 5 — Serving**:
- Retrieval server: 4 GPUs for embedding computation; FAISS index on 8 CPU servers; P99 < 12ms
- Feature server: Redis cluster, batch GET for 500 item features; P99 < 8ms
- Ranking server: LightGBM on CPU, 32 cores; P99 < 18ms
- Load balancer: round-robin with health checks
- Total: ~40ms P50, ~80ms P99 — within 100ms budget with 20ms headroom

```
unaccounted = end_to_end_P99 - sum(stage P99s)
headroom    = P99 budget - end_to_end_P99
```

**What it means.** The serving budget reads: "each stage owns a slice, the slices are P99s, and P99s do not add." The gap between the summed stage P99s and the reported total is where the uncomfortable truths of a distributed serving path live.

| Symbol | What it is |
|--------|------------|
| stage P99 | The 99th-percentile latency of one component measured in isolation |
| `P99 budget = 100ms` | The end-to-end promise. What the product actually committed to |
| headroom | Budget left unspent on purpose, absorbing GC, retries, and cold caches |
| tail amplification | Why summed stage P99s understate the total: a request need only be slow *somewhere* |

**Walk one example.** Sum the stated stage P99s and compare against the stated total:

```
  retrieval, FAISS ANN         12 ms
  feature server, Redis         8 ms
  ranking, LightGBM CPU        18 ms
  --------------------------------
  sum of stage P99s            38 ms

  reported end-to-end P99      80 ms
  unaccounted                  80 - 38 = 42 ms   <- more than the stages themselves

  budget                      100 ms
  headroom                    100 - 80 = 20 ms   (20% of budget)
```

**The unexplained 42ms is larger than every modelled stage combined**, and it is not a mistake in the design — it is network hops, serialization, queueing, load-balancer time, and the fact that a request lands in the tail if *any* stage is slow, not only if all of them are. Adding stage P99s gives an optimistic lower bound; the real number always sits above it.

**Why the 20ms headroom is not slack to be reclaimed.** It is the only budget left for a Redis failover, a JVM pause on the ranking server, or a FAISS index reload. Spending it on a richer model means the first bad minute breaches the SLO — which is precisely the argument for the earlier design principle of serving the simplest model that meets the requirement.

**Step 6 — Monitoring**:
- Feature drift: hourly PSI on user embedding distribution, 7d genre distribution; alert PSI > 0.2
- Model output: daily score distribution comparison; alert if shift > 2 std
- Business: real-time watch time per session on 5-minute rolling window; rollback trigger: -3% for 30 minutes
- Retraining: ranking model daily (scheduled); retrieval model weekly (scheduled) + triggered on PSI > 0.25

**BROKEN → FIX: LambdaRank groups computed from unsorted impressions.** Step 4's LightGBM LambdaRank model learns from per-request lists, and LightGBM finds those lists only by position.

```python
import lightgbm as lgb
import pandas as pd

FEATURES: list[str] = [f"f{i}" for i in range(300)]   # the 300 ranking features


# BROKEN: impressions in log (timestamp) order, group sizes from a sorted groupby
def fit_broken(df: pd.DataFrame) -> lgb.LGBMRanker:
    groups = df.groupby("request_id").size().to_numpy()   # sizes ordered by request_id...
    ranker = lgb.LGBMRanker(objective="lambdarank", n_estimators=500, max_depth=7)
    return ranker.fit(df[FEATURES], df["label"], group=groups)
    # ...but LightGBM cuts the ROWS into consecutive chunks of those sizes, so each "query"
    # mixes impressions from unrelated requests and the pairwise gradients compare strangers
```

```python
# FIX: rows contiguous per request, sizes in the same order, integer relevance labels
def fit_fixed(df: pd.DataFrame) -> lgb.LGBMRanker:
    df = df.sort_values(["request_id", "position"], kind="stable").reset_index(drop=True)
    groups = df.groupby("request_id", sort=False).size().to_numpy()
    assert groups.sum() == len(df)
    labels = (df["watch_time_ratio"] >= 0.3).astype(int)   # Step 2's positive threshold
    ranker = lgb.LGBMRanker(objective="lambdarank", n_estimators=500, max_depth=7)
    return ranker.fit(df[FEATURES], labels, group=groups)
```

Nothing errors in the broken version as long as the sizes sum to the row count, which they always do, so the only symptom is an NDCG@10 that never approaches the 0.65 target. LambdaRank also needs non-negative integer relevance grades, so the continuous `watch_time_ratio` is thresholded at the 0.3 from Step 2 (or bucketed into a few grades) before training.