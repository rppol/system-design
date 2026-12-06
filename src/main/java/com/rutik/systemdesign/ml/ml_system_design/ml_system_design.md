# ML System Design

## Deep Dive Files

| File | Topic | Q&As |
|------|-------|------|
| [design_framework.md](design_framework.md) | 6-Step ML Design Interview Framework | 15+ |
| [feature_store_design.md](feature_store_design.md) | Feature Store Design | 15+ |
| [training_pipeline_design.md](training_pipeline_design.md) | ML Training Pipeline Design | 15+ |
| [ab_testing_for_ml.md](ab_testing_for_ml.md) | A/B Testing for ML Models | 15+ |
| [latency_and_throughput_optimization.md](latency_and_throughput_optimization.md) | ML Inference Latency and Throughput Optimization | 15+ |
| [classical_ml_vs_llm.md](classical_ml_vs_llm.md) | Classical ML vs LLM — the build-decision framework | 15+ |

---

## 1. Concept Overview

ML system design is the discipline of architecting end-to-end machine learning systems that are reliable, scalable, and maintainable in production. Unlike academic ML, production ML systems must handle data pipelines, feature engineering, model training orchestration, low-latency serving, and continuous monitoring simultaneously.

A complete ML system is not just a trained model — it is a sociotechnical system composed of data infrastructure, training pipelines, serving infrastructure, and monitoring loops. The model itself is typically the smallest component by code volume; the surrounding infrastructure dwarfs it.

The 6-step ML design interview framework provides a structured approach to scoping, designing, and communicating ML systems:

1. Clarify requirements — scale, latency, accuracy targets, data availability
2. Problem formulation — ML task type, objective function, evaluation metrics
3. Data collection and feature engineering — sources, feature computation, storage
4. Model selection and training — architecture choice, training strategy, validation
5. Serving and inference architecture — online/offline inference, latency budget
6. Monitoring and iteration — data drift, model degradation, retraining triggers

The lifecycle that runs the system after launch, versioning, release, serving and monitoring, is covered in [MLOps Foundations and the AI Lifecycle](../../mlops/mlops_foundations_and_the_ai_lifecycle/mlops_foundations_and_the_ai_lifecycle.md).

---

## 2. Intuition

One-line analogy: an ML system is like a factory assembly line — raw materials (data) enter one end, pass through specialized stations (feature engineering, training, validation), and finished products (predictions) exit the other end, with quality control (monitoring) at every stage.

Mental model: think of the ML system as three coupled loops:
- The data loop: raw events -> feature computation -> feature store
- The training loop: features -> model training -> model registry -> serving
- The feedback loop: serving -> outcome labels -> retraining triggers

Why it matters: models fail to reach or survive production far more often because of infrastructure gaps — training-serving skew, missing monitoring, inability to retrain quickly when the data distribution shifts — than because of model quality. (The widely quoted "85% of ML projects fail" figure is a misreading of a Gartner forecast that 85% of AI projects through 2022 would deliver *erroneous outcomes* due to data bias and governance gaps; it was never a measured project-failure rate, so do not cite it as one.)

Key insight: the most important design decision is often not the model architecture but the feedback loop latency — how quickly can the system incorporate new signal to update predictions?

---

## 3. Core Principles

**Reproducibility.** Every training run must be reproducible from a data snapshot, a code version and a config: version the data (a snapshot or table version), pin the environment, record the seeds, and store all three with the model. Without it, a regression cannot be bisected.

**One feature definition for training and serving.** Training and serving must produce identical feature values for identical inputs. Enforce it with a shared feature library or a feature store plus a parity test, because training-serving skew is among the most common production failures and it is silent.

**Point-in-time training data.** Training rows join features as they were at the label's timestamp, never as they are today. Leakage from the future is the most common reason offline metrics beat online ones.

**Fail-safe defaults.** When a model, feature store or dependency is unavailable, fall back to a simpler strategy (popularity ranking, rules, the previous model) inside the latency budget instead of failing the request. Decide the fallback at design time and test it.

**Decoupled iteration velocity.** Data engineers, ML engineers and serving engineers should be able to ship independently. Feature stores and model registries are the contracts between them, and a versioned model artifact is the unit of deployment.

**Observability by default.** Log every prediction with its input features, model version and latency, and join outcomes later. Without these logs you can neither debug an incident nor build the next training set.

**Safe rollout.** Every new model goes through shadow mode, a canary and an A/B test with guardrails, and rollback is one registry change. An offline win is a hypothesis until an online test confirms it.

**Proportional accuracy investment.** A 2% AUC gain rarely justifies doubling serving cost or latency. Make the accuracy-cost-latency trade explicit, in money where possible.

---

## 4. Types / Architectures / Strategies

### ML Task Types

| Task Type | Examples | Primary Metric | Typical Model |
|-----------|----------|---------------|---------------|
| Binary classification | CTR prediction, fraud detection | AUC-ROC, F1 | LR, GBT, DNN |
| Multi-class classification | Content categorization, intent detection | Accuracy, macro-F1 | Transformer, GBT |
| Ranking / LTR | Search ranking, recommendation | NDCG, MAP | LambdaRank, LightGBM |
| Regression | Bid price prediction, ETA estimation | RMSE, MAPE | GBT, DNN |
| Retrieval (ANN) | Item recall, semantic search | Recall@K | Two-tower, DPR |
| Sequence modeling | NLP, user journey prediction | Perplexity, BLEU | Transformer, LSTM |
| Anomaly detection | Fraud, infrastructure anomalies | Precision@K, AUC | Isolation Forest, Autoencoder |

### System Patterns

**Two-Stage Retrieval + Ranking** (most recommendation / search systems):
- Stage 1 (Retrieval): cheap model retrieves top-K candidates (K=100-1000) from millions of items using ANN search. Optimize for recall.
- Stage 2 (Ranking): expensive model scores and re-orders the K candidates. Optimize for precision.

**Multi-Task Learning**:
- Single model predicts multiple objectives (CTR, CVR, dwell time) sharing a backbone.
- Prevents optimizing one metric at the expense of others.

**Online Learning**:
- Model weights updated continuously from streaming events (e.g., Vowpal Wabbit, FTRL).
- Useful when distribution shifts rapidly (financial markets, breaking news).

**Lambda Architecture**:
- Batch layer computes complete features from historical data.
- Speed layer computes real-time features from recent events.
- Serving layer merges both for predictions.

**Model Cascade**:
- Cheap model (LR) handles 80% of requests with high confidence.
- Expensive model (DNN) handles remaining 20% where cheap model is uncertain.
- At the Section 8 prices ($0.001 LR, $0.01 DNN), blended cost is `0.8*0.001 + 0.2*0.01 = $0.0028` per request versus `$0.01` for DNN-on-everything — about 3.6x cheaper, or 3.3x if the cheap model's cost is also paid on escalated requests.

---

## 5. Architecture Diagrams

### Complete ML System Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ev([Event stream]) --> kafka@{ icon: "logos:kafka", form: "square", label: "Kafka", pos: "b", h: 44 }
    kafka --> stream@{ icon: "simple-icons:apacheflink", form: "square", label: "Stream Processor<br/>Flink", pos: "b", h: 44 }
    db([DB snapshots]) --> batch@{ icon: "logos:apache-spark", form: "square", label: "Batch Processor<br/>Spark / Hive", pos: "b", h: 44 }
    logs([Logs]) --> batch
    stream --> fs["Feature store\nonline Redis (2-10ms)\noffline S3 / Hive (batch)"]
    batch --> fs
    fs --> tp["Training pipeline\nvalidate, join, train, gate"]
    fs --> serve["Serving layer\nfetch, infer, post-process, cache"]
    tp --> reg["Model registry — MLflow\nversions, lineage, artifacts"]
    reg --> serve
    serve --> mon["Monitoring\ndrift, perf metrics, alerting"]
    mon -.->|"retrain trigger"| tp

    class ev,db,logs io
    class fs base
    class tp train
    class serve req
    class reg frozen
    class mon lossN
```

The trained model is the smallest box in the system: raw events fan into a streaming and a batch path, both land in the feature store, and that single store feeds training and serving so the two paths compute identical features.

### Two-Stage Retrieval + Ranking

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    rq([User request\nuser_id, item_id, context]) --> ret["Retrieval — Stage 1\ntwo-tower + FAISS ANN\nlatency ~10ms"]
    ret -->|"top-1000 candidates"| rank["Ranking — Stage 2\nLightGBM / DNN, rich features\nlatency ~20ms"]
    rank -->|"scored top-50"| biz["Business logic\ndiversity, price floors, policy\nlatency ~5ms"]
    biz --> resp([Final response])

    class rq req
    class ret base
    class rank train
    class biz mathOp
    class resp io
```

Retrieval casts a cheap wide net over millions of items (optimize recall); ranking spends an expensive model on only ~1000 survivors (optimize precision). Splitting the work is what keeps the whole path inside a sub-40ms budget.

### Model Cascade Pattern

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    rq([Request]) --> cheap["Cheap model — LR / GBT\ncost 0.001/req, 2ms"]
    cheap --> dec{"Confidence over 0.95?"}
    dec -->|"yes — 80% of traffic"| out1([Serve cheap result])
    dec -->|"no — 20% of traffic"| exp["Expensive model — DNN\nfull feature set, 0.01/req, 50ms"]
    exp --> out2([Serve expensive result])

    class rq io
    class cheap base
    class dec mathOp
    class exp train
    class out1,out2 io
```

Only the uncertain ~20% of traffic pays for the expensive model, so at the prices shown a cascade cuts serving cost roughly 3.3-3.6x versus running the DNN on everything — provided the confidence gate is well calibrated. The multiple is set entirely by the escalation rate and the price ratio, so recompute it for your own numbers rather than quoting a rule of thumb.

### The 6-Step Design Framework as a Funnel

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    s1["1. Clarify requirements\nscale, latency, accuracy, data"] --> s2["2. Problem formulation\ntask type, objective, metric"]
    s2 --> s3["3. Data & features\nsources, computation, feature store"]
    s3 --> s4["4. Model selection & training\narchitecture, validation gate"]
    s4 --> s5["5. Serving & inference\nonline/offline, caching, latency budget"]
    s5 --> s6["6. Monitoring & iteration\ndrift, degradation, retrain triggers"]
    s6 -.->|"new signal / drift"| s3

    class s1 req
    class s2 base
    class s3 io
    class s4 train
    class s5 mathOp
    class s6 lossN
```

Every step is justified by the one above it: you never pick a model (step 4) before the latency budget and data size are known (steps 1 and 3). The dotted edge is the feedback loop — monitoring feeds fresh signal back into features and retraining.

### Training-Serving Skew — How It Happens

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    hist([Historical table]) --> tf@{ icon: "logos:apache-spark", form: "square", label: "Training Feature<br/>Spark SQL window", pos: "b", h: 44 }
    live([Live event data]) --> sf["Serving feature\nPython function"]
    tf -.->|"subtly different logic"| sf
    tf --> model["Model trained on\ntraining-time values"]
    sf --> pred["Model served on\nserving-time values"]
    model --> skew["Train-serve skew\noffline AUC stays high\nprod CTR drops ~15%"]
    pred --> skew

    class hist,live io
    class sf mathOp
    class model train
    class pred req
    class skew lossN
```

One logical feature is computed by two code paths that drift apart over time; the model looks healthy offline yet degrades in production. The fix is a single shared feature definition (a library or feature store) materialized identically to both paths.

---

## 6. How It Works — Detailed Mechanics

### The 6-Step Framework in Code

```python
from dataclasses import dataclass
from enum import Enum
from typing import Optional


class MLTaskType(Enum):
    BINARY_CLASSIFICATION = "binary_classification"
    RANKING = "ranking"
    REGRESSION = "regression"
    RETRIEVAL = "retrieval"
    MULTI_LABEL_CLASSIFICATION = "multi_label_classification"


@dataclass
class MLSystemRequirements:
    # Scale
    qps: int                          # queries per second, e.g. 100_000
    daily_active_users: int           # e.g. 50_000_000
    catalog_size: int                 # e.g. 1_000_000 items

    # Latency
    p99_latency_ms: int               # e.g. 100
    p50_latency_ms: int               # e.g. 30

    # Accuracy
    primary_metric: str               # e.g. "AUC-ROC", "NDCG@10", "CTR"
    minimum_acceptable_metric: float  # e.g. 0.75 AUC

    # Data
    training_data_size_gb: int        # e.g. 500
    label_availability: str           # "real-time", "delayed-24h", "batch-weekly"
    label_noise_level: str            # "low", "medium", "high"

    # Business
    online_offline_inference: str     # "online", "offline", "hybrid"
    retraining_frequency: str         # "daily", "weekly", "continuous"


@dataclass
class MLSystemDesign:
    requirements: MLSystemRequirements
    task_type: MLTaskType
    retrieval_model: Optional[str]    # e.g. "two-tower"
    ranking_model: Optional[str]      # e.g. "lightgbm"
    feature_store_type: str           # "online+offline", "offline-only"
    serving_pattern: str              # "two-stage", "single-model", "cascade"
    monitoring_strategy: str          # "drift-based", "scheduled", "performance-triggered"


def design_ml_system(problem: str, requirements: MLSystemRequirements) -> MLSystemDesign:
    """
    Walk through the 6-step framework to produce a system design.
    """
    # Step 1: requirements already captured in MLSystemRequirements

    # Step 2: Problem formulation
    task_type = _formulate_task(requirements)

    # Step 3: Feature strategy
    feature_store = _choose_feature_store(requirements)

    # Step 4: Model selection
    retrieval_model, ranking_model = _select_models(task_type, requirements)

    # Step 5: Serving pattern
    serving_pattern = _choose_serving_pattern(requirements)

    # Step 6: Monitoring strategy
    monitoring = _choose_monitoring(requirements)

    return MLSystemDesign(
        requirements=requirements,
        task_type=task_type,
        retrieval_model=retrieval_model,
        ranking_model=ranking_model,
        feature_store_type=feature_store,
        serving_pattern=serving_pattern,
        monitoring_strategy=monitoring,
    )


def _formulate_task(req: MLSystemRequirements) -> MLTaskType:
    if req.catalog_size > 10_000 and req.primary_metric.startswith("NDCG"):
        return MLTaskType.RANKING
    if req.catalog_size > 100_000:
        return MLTaskType.RETRIEVAL
    if req.primary_metric in ("AUC-ROC", "F1", "precision", "recall"):
        return MLTaskType.BINARY_CLASSIFICATION
    return MLTaskType.REGRESSION


def _choose_feature_store(req: MLSystemRequirements) -> str:
    if req.online_offline_inference == "online" and req.p99_latency_ms <= 100:
        return "online+offline"   # Redis online + S3 offline
    return "offline-only"


def _select_models(task: MLTaskType, req: MLSystemRequirements) -> tuple[Optional[str], Optional[str]]:
    if task == MLTaskType.RANKING and req.catalog_size > 100_000:
        return "two-tower-ann", "lightgbm-ltr"
    if task == MLTaskType.BINARY_CLASSIFICATION:
        return None, "lightgbm"
    return None, "logistic-regression"


def _choose_serving_pattern(req: MLSystemRequirements) -> str:
    if req.qps > 10_000 and req.catalog_size > 100_000:
        return "two-stage"
    if req.p99_latency_ms < 50:
        return "cascade"
    return "single-model"


def _choose_monitoring(req: MLSystemRequirements) -> str:
    if req.label_availability == "real-time":
        return "performance-triggered"
    if req.retraining_frequency == "continuous":
        return "drift-based"
    return "scheduled"
```

---

## 7. Real-World Examples

**YouTube Recommendations** uses a two-stage architecture: a deep candidate generation network (retrieval) followed by a deep ranking network. The retrieval model uses user embeddings and video embeddings in a two-tower setup, producing 100-500 candidates from a corpus of millions. The ranking model uses hundreds of features and is optimized for watch time rather than clicks.

**Uber ETA prediction** uses a hybrid online/offline system. Offline features (road network, historical trip data) are precomputed and stored in a feature store. Online features (real-time traffic, weather) are fetched at request time. The model serves predictions in <50ms P99.

**LinkedIn feed ranking** uses a multi-task learning approach that jointly optimizes for likes, comments, shares, and long-form engagement. A single model backbone predicts all objectives, and a utility function combines them into a final ranking score.

**Airbnb search ranking** uses a two-stage pipeline where retrieval uses approximate nearest neighbor search on listing embeddings, and ranking uses a neural network with listing features, user features, and query features. They famously wrote about position bias — listings shown higher get more clicks regardless of quality — and use inverse propensity weighting to correct for it.

**Stripe Radar fraud detection** scores every transaction synchronously inside the payment authorization path, with the whole decision — feature collection plus inference — budgeted under 100ms. Stripe has published that Radar moved off a Wide-and-Deep architecture (XGBoost combined with a DNN) to a pure DNN in mid-2022, and that it assesses more than 1,000 characteristics per transaction. Note it is a *single* model applied uniformly, not a cascade: the interesting engineering constraint is that a hard real-time budget forces feature computation, not inference, to be the thing you optimize.

---

## 8. Tradeoffs

### Accuracy vs Latency

| Approach | Accuracy | P99 Latency | Cost |
|----------|----------|-------------|------|
| Simple LR | Low | 2ms | $0.001/req |
| GBT (100 trees) | Medium | 10ms | $0.003/req |
| DNN (100M params) | High | 50ms | $0.01/req |
| Ensemble | Highest | 100ms | $0.03/req |

### Online vs Offline Inference

| Dimension | Online Inference | Offline Inference |
|-----------|-----------------|-------------------|
| Freshness | Real-time | Hours to days stale |
| Latency | Must be fast (<100ms P99) | No latency constraint |
| Personalization | Full (current context) | Snapshot of user state |
| Cost | High (GPU/CPU on hot path) | Low (batch, spot instances) |
| Use cases | Fraud detection, ads | Email recommendations, reporting |

### Feature Store: Online vs Offline

| Dimension | Online Store (Redis) | Offline Store (S3/Hive) |
|-----------|---------------------|------------------------|
| Read latency | <10ms P99 | Minutes |
| Write throughput | High (real-time) | High (batch) |
| Storage cost | High ($) | Low ($) |
| Data freshness | Seconds | Hours to days |
| Use case | Serving | Training |

---

## 9. When to Use / When NOT to Use

### When to use a full ML system (retrieval + ranking + feature store + monitoring):
- Catalog has more than 10,000 items and personalization is required
- QPS exceeds 1,000 and P99 latency budget is under 200ms
- Retraining is needed more frequently than manually feasible (weekly or more often)
- Business outcome is directly tied to model quality (ads revenue, marketplace GMV)

### When NOT to build a complex ML system:
- Problem can be solved with heuristics or rule-based logic (business rules, popularity ranking)
- Training data is less than 10,000 labeled examples — simple models will generalize better
- Team lacks ML infrastructure expertise — a simple scikit-learn model deployed via Flask beats a complex system that never ships
- Latency requirement is under 5ms P99 — rule-based systems are faster and more predictable

### Signs a simpler approach is correct:
- Label quality is poor (noise rate >30%) — model will memorize noise
- Distribution shift is so frequent that models go stale within hours — consider online learning or rules
- Feature computation cost exceeds model benefit

---

## 10. Common Pitfalls

**Training-serving skew**: the most common production failure. The training pipeline computes features using a Spark job over a historical table. The serving pipeline computes the same features using a Python function over live data. Six months later, a schema change in the upstream table silently changes how age is computed. Training AUC stays high; production CTR drops 15%. Fix: compute features using a single shared library in both training and serving, with integration tests comparing feature values.

**Label leakage**: the model is trained on features that were not available at prediction time. Example: a fraud model includes "account_closed_within_7_days" as a feature. At training time this is known; at serving time it is unknown. The model achieves 99% AUC in offline evaluation and 55% in production. Fix: enforce point-in-time correctness in the feature store — features must be fetched as of the label event timestamp, not as of training time.

**Missing monitoring**: a model is deployed with no drift detection. Three months later, a product change shifts user behavior. The model continues serving stale predictions. Revenue drops 8% before anyone notices. Fix: monitor feature distribution (KL divergence, PSI), output distribution, and business metrics with automated alerting.

**Premature optimization**: spending six weeks building a two-tower deep retrieval system when a matrix factorization model would achieve 95% of the quality. Start simple, establish a baseline, then justify complexity with measured improvements.

**Ignoring cold start**: a collaborative filtering model cannot recommend items with fewer than 10 interactions or users with fewer than 3 interactions. These are served random popular items, which produces a terrible experience for 30% of users. Fix: have an explicit cold-start strategy — content-based features for new items, demographic-based for new users.

**Label leakage as code: a feature that is only known after the decision.**

```python
# BROKEN: chargeback_flag is written weeks after the authorization it is used to predict
X = txns[["amount", "merchant_risk", "chargeback_flag"]]
```

```python
# FIX: every feature declares when it becomes known; drop any known after the decision
import logging

AVAILABLE_AT = {"amount": "auth_ts", "merchant_risk": "auth_ts", "chargeback_flag": "chargeback_ts"}
leaky = [f for f, ts in AVAILABLE_AT.items() if (txns[ts] > txns["auth_ts"]).any()]
X = txns[[f for f in AVAILABLE_AT if f not in leaky]]
logging.warning("dropped post-decision features: %s", leaky)
```

The broken model scores a near-perfect offline AUC because the feature almost is the label. In production the value is always empty at decision time, so the model degrades badly. Declaring an availability timestamp for every feature turns "was this known then?" into a check the pipeline runs, rather than a question a reviewer has to remember to ask.

---

## 11. Technologies & Tools

| Category | Options | Notes |
|----------|---------|-------|
| Feature Store | Feast, Databricks-Tecton, Agent Platform Feature Store, Hopsworks | Feast (open-source, self-hosted) / Databricks-Tecton (managed, real-time) / Hopsworks / cloud-native (Agent Platform Feature Store on GCP, formerly Vertex AI Feature Store; SageMaker Feature Store) |
| Training Orchestration | Kubeflow Pipelines, Airflow, Prefect, Metaflow | Kubeflow tightly integrated with K8s |
| Experiment Tracking | MLflow, Weights & Biases, Comet ML | MLflow is open-source standard |
| Model Serving | TF Serving, NVIDIA Triton, BentoML, Ray Serve | NVIDIA Triton best for multi-framework GPU serving |
| ANN Search | FAISS, ScaNN, Milvus, Weaviate, Pinecone | FAISS for self-hosted; Pinecone managed |
| Stream Processing | Apache Flink, Kafka Streams, Spark Structured Streaming | Flink lowest latency |
| Batch Processing | Apache Spark, Dask, BigQuery | Spark most widely used |
| Data Validation | Great Expectations, deequ, TFDV | Great Expectations most mature |
| Model Registry | MLflow Model Registry, Agent Platform Model Registry (formerly Vertex AI), SageMaker Model Registry | |
| Monitoring | Evidently AI, Arize Phoenix, Fiddler | Evidently is open-source |

---

## 12. Interview Questions with Answers

**Q: Walk me through the 6-step ML design interview framework.**
**Short:** The framework runs requirements, problem formulation, data/features, model selection, serving, then monitoring, in that order.
A structured approach: (1) Clarify requirements — scale (QPS, users), latency (P99 budget), accuracy targets, data availability. (2) Problem formulation — choose ML task type, define objective function and evaluation metrics. (3) Data and features — identify data sources, feature types, feature computation strategy, feature store architecture. (4) Model selection — match model complexity to data size and latency budget, choose retrieval vs ranking vs single-stage. (5) Serving architecture — online vs offline inference, caching strategy, latency budget decomposition. (6) Monitoring — data drift detection, model performance tracking, retraining triggers. Always clarify requirements before jumping to model selection.

**Q: Why is a two-stage retrieval + ranking architecture commonly used for recommendation systems?**
**Short:** A cheap model scores millions of items for recall while an expensive model ranks only the surviving hundred for precision.
A two-stage design is used because it allows different accuracy/cost tradeoffs at each stage. Retrieval must score millions of items quickly, so it uses a simple embedding similarity model with ANN search, achieving recall@100 in <10ms. Ranking scores only 100-1000 candidates with a rich, expensive model, achieving high precision in <20ms. A single expensive model scoring all items would require either seconds of latency or a simpler model that achieves neither good recall nor good precision.

**Q: Offline AUC is 0.85 but the same model scores 0.78 online, and the input distributions have not drifted. How do you find out whether training-serving skew is the cause?**
**Short:** Log the features the model saw at serving time, rebuild the same rows with the training pipeline as of the request time, and diff them feature by feature; any mismatch is skew.
Training-serving skew is a mismatch between the feature values computed for training and those computed at serving time for the same logical input, and it is one of the most common causes of an offline/online gap. Diagnose it directly: (1) sample logged serving requests together with the feature vectors the model actually received; (2) regenerate those rows through the offline training pipeline as of each request's timestamp; (3) compare feature by feature, exact match for categoricals and a tolerance for floats, and rank features by mismatch rate weighted by importance. The usual culprits are separate code paths for training and serving, an upstream schema change, and different join or window logic (time zones, a 7-day window offline against a daily-reset counter online). Prevent it with one shared feature definition or a feature store ([Feature Store Design](feature_store_design.md)), an integration test that runs this comparison in CI, and continuous logging of serving features.

**Q: How do you handle the cold start problem in recommendation systems?**
**Short:** New users get demographic or exploration-based fallbacks, and new items get content-based features until interactions accumulate.
Cold start affects new users (no interaction history) and new items (no engagement data). For new users: fall back to demographic-based or context-based recommendations (location, time of day, device type); use exploration strategies (epsilon-greedy) to gather signal quickly. For new items: use content-based features (title, description, category, image embeddings) until sufficient interaction data accumulates (typically 10-50 interactions); promote new items with a freshness boost to accelerate data collection.

**Q: How do you decide between online and offline inference?**
**Short:** Use online inference when predictions must reflect current context or a fast-changing item set, offline otherwise.
Online inference is required when predictions must reflect the user's current context (real-time fraud detection, live search ranking) or when the item set changes rapidly. Offline inference is appropriate when predictions can be precomputed (email campaign targeting, weekly report dashboards) or when the cost of online inference is prohibitive. Hybrid: precompute retrieval candidates offline and run ranking online. The decision driver is label availability and freshness requirements — if a user's state changes frequently and stale predictions cause business harm, use online inference.

**Q: What metrics do you monitor after a model is deployed?**
**Short:** Monitor data quality, model performance, and business metrics as three distinct layers after deployment.
Three layers: (1) Data quality — feature distribution drift (PSI, KL divergence), null rates, schema violations; alert if PSI > 0.2. (2) Model performance — if labels are available quickly, track AUC/CTR/RMSE daily; use proxy metrics (click-through, conversion) if direct labels are delayed. (3) Business metrics — revenue, engagement, user satisfaction (NPS) — these are the ultimate success signal. Also monitor serving infrastructure: P99 latency, error rate, feature fetch failure rate.

**Q: How do you design a retraining pipeline?**
**Short:** Retraining triggers on a schedule, on feature drift past a PSI threshold, or on a business-metric performance drop.
Three trigger types: (1) Scheduled — retrain weekly or daily regardless of performance, appropriate for stable distributions. (2) Drift-triggered — monitor feature distributions; if Population Stability Index exceeds 0.2 for key features, trigger retraining. (3) Performance-triggered — if online business metric (CTR, conversion) drops more than 5% from baseline, trigger retraining. The pipeline itself: validate new data -> compute features -> train model -> validate offline metrics (must exceed threshold) -> validate latency SLA -> shadow deploy -> gradual rollout.

**Q: What is position bias in recommendation and ranking, and how do you address it?**
**Short:** It is users clicking higher-ranked items regardless of quality, corrected with inverse propensity weighting or randomization.
Position bias is the tendency for users to click on items shown in higher positions regardless of their actual quality. A model trained on click data will learn to recommend items that were shown prominently, creating a self-reinforcing loop. Corrections: (1) Inverse propensity weighting — downweight clicks at high positions by the probability of being shown there. (2) Position-aware features — include the position as a feature during training and set it to a fixed value (e.g., position=1) at serving time. (3) Randomization — occasionally shuffle results to collect unbiased click data. (4) Counterfactual evaluation — estimate what CTR would be if all items were shown at the same position.

**Q: How do you design a model serving system that handles 100,000 QPS with P99 < 100ms?**
**Short:** Combine a two-stage architecture, aggressive feature caching, request batching, and autoscaling so only a cheap model absorbs full traffic.
Scale horizontally with a two-stage architecture, aggressive feature caching, request batching, and autoscaling so only the cheap model sees full QPS. Key components: (1) Load-balanced prediction servers behind an API gateway, auto-scaling based on CPU utilization; (2) Feature cache (Redis) to avoid recomputing static features on every request — cache user features with 60-second TTL; (3) Model server with batching enabled (max_batch=32, max_wait=5ms) to amortize GPU cost; (4) Two-stage architecture so only a cheap retrieval model handles full QPS and the expensive ranking model handles fewer requests; (5) Circuit breakers to fall back to a simpler model when latency spikes; (6) Canary deployments to catch latency regressions before they affect all traffic.

**Q: A fraud feature, card transactions in the last 10 minutes, comes from a nightly batch job. What breaks, and how do you decide which features need a streaming path?**
**Short:** A nightly value can be a day stale, so the feature is blind to a fast attack; move a feature to streaming only when it changes faster than the batch interval and that change moves predictions.
A 10-minute velocity feature computed nightly describes yesterday, so during an attack it reads as normal; the model cannot see the burst it was designed to catch. Batch features are computed over historical data with Spark or Hive, written to the offline store and synced to the online store (Redis) hourly or daily; they suit slow signals such as a user's 30-day average purchase value. Streaming features are computed from events with Flink or Kafka Streams and written straight to the online store with sub-minute freshness; they suit signals such as page views in the last 5 minutes. The decision rule: stream a feature only if its value changes meaningfully within the batch interval and a backtest shows that fresher values change predictions; streaming costs a second pipeline, state management and a backfill path for training. Serving latency is dominated by the online-store read (under 10 ms for Redis), not by how the feature was computed.

**Q: How do you evaluate a recommendation model before deploying it?**
**Short:** Evaluate offline with ranking metrics, then shadow-deploy, then run a statistically significant A/B test before full rollout.
Offline evaluation: compute ranking metrics (NDCG@10, MAP, Recall@K) on a held-out test set with temporal splitting (train on days 1-28, test on days 29-30). Validate that the model beats the baseline by a statistically significant margin. Check for feature leakage by examining feature importance and removing suspicious features. Latency evaluation: benchmark P50/P99 serving latency on production-representative hardware and traffic patterns. Shadow evaluation: deploy the model in shadow mode (receiving traffic but not affecting users) and compare its rankings against the production model without affecting users. A/B test: run a controlled experiment with 5% of traffic, measure primary business metric (CTR, revenue), and require statistical significance (p < 0.05) before full rollout.

**Q: What is label leakage, and how is it different from training-serving skew?**
**Short:** Leakage trains on a feature unavailable at prediction time, while skew is a value mismatch for a feature that is available.
Label leakage is training on a feature that would not be available at prediction time, inflating offline metrics while production collapses. Skew is a value mismatch for a feature that IS available at serving; leakage is using a feature that is simply not knowable yet. Classic example: a fraud model with "account_closed_within_7_days" scores 99% AUC offline and 55% in production. Fix: enforce point-in-time correctness and audit every feature for whether it is actually observable at inference time.

**Q: When does a model cascade reduce cost, and what is the main risk?**
**Short:** A cascade escalates only low-confidence requests to an expensive model, but a miscalibrated confidence gate silently hides quality loss.
A cascade runs a cheap model on all traffic and escalates only low-confidence cases to an expensive model. That cuts cost by roughly the price ratio weighted by the escalation rate — about 3.5x at an 80/20 split with a 10x price gap. It works when the cheap model is confidently correct on the easy majority (typically ~80% of requests) so the DNN only sees the hard ~20%. The main risk is a miscalibrated confidence gate: if the cheap model is overconfident on hard cases, those never escalate and quality drops silently. Calibrate the threshold on held-out data and monitor the escalation rate.

**Q: Why use multi-task learning in a recommender, and what is negative transfer?**
**Short:** Sharing one backbone across objectives improves data efficiency, but conflicting task gradients can degrade every task at once.
Multi-task learning trains one shared backbone to predict several objectives (CTR, CVR, dwell time) at once, improving data efficiency and preventing over-optimizing one metric. Auxiliary tasks let data-poor objectives borrow signal from related ones. Negative transfer is the failure mode where conflicting task gradients degrade the shared representation so no task is served well. Mitigate with task-specific heads, uncertainty-based task weighting, or gradient surgery.

**Q: Your ranking service starts missing its 100 ms P99 after a new feature group is added. How do you find which stage to cut?**
**Short:** Trace every request, compare each stage's measured P99 with its slice of the budget, and start with the new feature fetch; stage percentiles do not add, so check the end-to-end P99 as well.
Start from the budget: give each stage a slice and keep headroom for tail effects. For a 100 ms P99 a typical split is 10 ms network, 3 ms gateway, 8 ms feature fetch, 12 ms retrieval, 18 ms ranking, 4 ms post-processing and 8 ms serialization, 63 ms modelled, leaving about 37 ms for GC pauses and other tail effects. With per-stage tracing, compare each stage's measured P99 against its slice; a new feature group usually lands in the feature-fetch stage as an extra sequential read. The fixes, in order of cost: fetch the new group in parallel with the existing one, cache it or precompute it, then drop its least valuable features. Percentiles do not add, so a stage-by-stage check is a diagnostic; confirm the fix on the end-to-end P99.

**Q: What should an ML system do when the model or feature store is unavailable?**
**Short:** Fall back to a simpler strategy like popularity ranking or cached features instead of failing the request outright.
Fall back to a simpler strategy — popularity ranking, cached features, or a rule-based default — rather than failing the request. Wrap the hot path in bounded-timeout calls and circuit breakers; serve cached or default feature values when the store is slow. A slightly worse prediction is almost always better than a hard failure on the serving path, so design graceful degradation at every layer from the design phase.

**Q: What is the Lambda architecture for feature computation, and when do you need a speed layer?**
**Short:** It pairs an accurate batch layer with a real-time speed layer, and you need the speed layer only when recent events change predictions materially.
Lambda architecture pairs a batch layer that recomputes complete features from history with a speed layer that adds fresh real-time features, merged at serving time. The batch layer (Spark/Hive) is accurate but stale; the speed layer (Flink/Kafka Streams) provides sub-minute freshness for signals like "page views in the last 5 minutes." You need the speed layer when recent events materially change predictions — breaking news, live sessions, fast-moving fraud — and can skip it when hourly or daily freshness is enough.

---

## 13. Best Practices

Start with a simple baseline and measure before adding complexity. A logistic regression with well-engineered features often achieves 90% of the quality of a deep neural network at 1% of the serving cost.

Separate feature computation from model training. Features should be reusable across multiple models. Invest in a feature store early — the cost of feature recomputation across 10 models is enormous.

Enforce point-in-time correctness in training data joins. Every feature value in the training set must be the value that would have been available at prediction time, not the current value.

Version everything — data, features, models, serving code. Every deployed model should have a lineage record: which data version, feature version, and code version produced it.

Design for graceful degradation. When the primary model is unavailable, serve from a simpler fallback. When the feature store is slow, use cached or default feature values.

Log predictions with full context. Store input features, model version, prediction score, and eventual outcome for every production prediction. This data is invaluable for debugging and future training.

Use shadow deployments before A/B tests. Shadow mode lets you validate correctness and latency without user impact. Only promote to A/B test when shadow evaluation passes.

Automate model validation gates. No model should reach production without passing AUC threshold, latency SLA, and fairness checks automatically. Remove human approval from the critical path.

---

## 14. Case Study

**Scenario: Real-time ad click-through-rate (CTR) prediction.** An ad exchange serves 5M ad impressions/hour. For each impression it must predict p(click) to rank ads and set bids, with a hard 10ms model-latency budget inside the bidding pipeline. We apply the 6-step ML system design framework end to end.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    ad(["Ad serving"]) --> kafka@{ icon: "logos:kafka", form: "square", label: "Kafka<br/>impression + click events", pos: "b", h: 44 }
    kafka --> flink@{ icon: "simple-icons:apacheflink", form: "square", label: "Flink streaming job<br/>join within attribution window", pos: "b", h: 44 }
    flink --> fs["Feature Store — Feast<br/>online Redis 2ms<br/>offline warehouse"]
    fs --> model["Step 3 — LightGBM<br/>AUC 0.78"]
    model --> serve["Step 4 — ONNX Runtime<br/>2ms p99"]
    serve --> mon["Step 5 — Monitoring<br/>PSI, online AUC"]
    mon --> retrain["Step 6 — Retraining<br/>daily full + hourly delta"]

    class ad io
    class fs base
    class model train
    class serve req
    class mon mathOp
    class retrain lossN
```

**Read it like this.** "The daily full run is the safety net; the hourly delta is the freshness lever. What the cadence actually buys is a bound on how old the model scoring a live impression is allowed to be."

| Symbol | What it is |
|--------|------------|
| `T` | Refresh interval — how often a newly trained model replaces the serving one |
| max staleness | `T`. The age of the model just before the next swap, i.e. the worst case |
| mean staleness | `T / 2`, assuming impressions arrive uniformly across the interval |
| `8760 / T` | Retrains per year at interval `T` hours. The cost side of the trade |
| attribution window | The ~1h before a click label exists. A hard floor under any useful `T` |

**Walk one example.** The two cadences above, side by side:

```
  T = 24h (daily full)    : max staleness 24h, mean 12h,     365 retrains/yr
  T =  1h (hourly delta)  : max staleness  1h, mean  0.5h,  8,760 retrains/yr

  The hourly delta cuts worst-case staleness 24x -- for 24x the training runs.
  That is only affordable because a delta warm-starts from the daily model
  rather than rebuilding it from scratch.
```

**Where the floor comes from, and why it is not arbitrary.** Labels arrive roughly an hour late because the click attribution window has to close first. So even at `T = 1h` the serving model was trained on data that is itself about an hour old, and pushing `T` to 15 minutes buys nothing — there is no fresher label to train on. The refresh cadence is bounded below by label latency, not by compute. This is the general shape of the tradeoff: shorten `T` until it hits the label-availability floor, then stop, and spend the remaining effort on shrinking that floor instead.

LightGBM offline AUC = 0.78, log-loss = 0.39, calibration error < 2%. Serving p99 = 2ms (ONNX, batch of 1); the arrival rate of 5M/hr is ~1,400 req/s in aggregate, which one single-threaded worker at 2ms cannot absorb alone — see the fleet sizing below. Online AUC tracked on labels that arrive ~1 hour after impression (click attribution window).

**What the formula is telling you.** "Convert the traffic to a per-second rate, divide by what one replica absorbs, then divide again by the utilization you are willing to run at — the last division is the one people skip."

| Symbol | What it is |
|--------|------------|
| `impressions/hour` | The stated arrival rate. Useless until converted to per-second |
| `QPS = impressions / 3600` | Hourly volume as a rate comparable to a latency budget |
| `1 / p99_model_seconds` | Predictions per second one serialized worker sustains |
| `ceil(QPS / per-worker QPS)` | Fleet size at 100% utilization — a floor, never the plan |
| utilization target | Fraction of peak you actually intend to run at. Divides into the fleet size |

**Walk one example.** Sizing the CTR service from the two stated numbers:

```
  5,000,000 impressions / 3,600 s = 1,389 req/s          <- the "~1400 req/s" above

  ONNX single-thread p99 = 2ms, so one worker sustains
      1 / 0.002 = 500 predictions/s

  workers at 100% util :  1,389 / 500          = 2.78  ->  3
  workers at  70% util :  1,389 / (500 x 0.70) = 3.97  ->  4

  Daily scored volume  :  5,000,000 x 24 = 120,000,000 impressions
```

The gap between 3 and 4 is the entire margin for a rolling deploy, a GC pause, or an evening traffic peak — and 1,389 req/s is an *average*, so the peak hour is already above it. Note also that 500 predictions/s per worker comes from a P99, not a mean: sizing on mean latency systematically under-provisions, because the requests that pile up in the queue are precisely the slow ones.

**Step 1 requirements as code (latency-aware feature budget):**

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class SLA:
    qps: int = 1400               # 5M/hour
    p99_latency_ms: float = 10.0
    model_latency_ms: float = 2.0
    feature_fetch_ms: float = 5.0  # leaves 3ms headroom
    min_auc: float = 0.75
    max_calibration_error: float = 0.02
```

**Put simply.** "The budget is a subtraction, not a target. Every millisecond one stage takes is a millisecond no other stage can ever have."

| Symbol | What it is |
|--------|------------|
| `p99_latency_ms` | The promise: 10ms at the 99th percentile — not the mean, not the median |
| `feature_fetch_ms` | Online store read, 5ms. Larger than inference here, which is typical |
| `model_latency_ms` | Inference share, 2ms. The stage everyone reaches for first |
| headroom | `p99 - sum(stages)`. Absorbs GC pauses, network jitter, and queueing |
| `min_auc` | Quality floor. The latency work is only valid if this still holds |

**Walk one example.** The budget in the dataclass, laid out as the subtraction it is:

```
    budget        10.0 ms
  - feature fetch  5.0        (Redis online read)
  - model          2.0        (ONNX Runtime, batch of 1)
  -----------------------
    headroom       3.0 ms     30% of the budget, deliberately unspent

  That 3ms is also where the timeout below comes from: the fallback fires at
  0.008s = 8ms, leaving 2ms to compute and return the historical CTR prior
  and still land inside 10ms.
```

**Two things this layout makes obvious.** First, feature fetch is 2.5x inference — so "optimize the model" is the wrong first instinct here, and profiling before optimizing is not generic advice but a direct reading of the budget. Second, the headroom is not slack to be reclaimed later. Spend it and the arithmetic still balances at the *mean*, while the P99 quietly breaks, because tail events land in exactly the reserve you gave away. A budget with zero headroom is a budget that only holds when nothing goes wrong.

**Step 3-4: training and ONNX export for low-latency serving:**

```python
import lightgbm as lgb
import numpy as np
from onnxmltools import convert_lightgbm
from onnxconverter_common import FloatTensorType

def train_ctr(X: np.ndarray, y: np.ndarray, n_features: int):
    model = lgb.LGBMClassifier(
        objective="binary", num_leaves=63, n_estimators=500,
        learning_rate=0.05, feature_fraction=0.8, metric="auc",
    )
    model.fit(X, y)
    onnx = convert_lightgbm(
        model, initial_types=[("input", FloatTensorType([None, n_features]))],
        zipmap=False,
    )
    return model, onnx
```

```python
import onnxruntime as ort
import numpy as np

class CTRService:
    def __init__(self, onnx_path: str, feature_store) -> None:
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1     # single request, minimize latency
        self.sess = ort.InferenceSession(onnx_path, opts)
        self.fs = feature_store

    def predict(self, impression: dict) -> float:
        feats = self.fs.get_online(impression["user_id"], impression["ad_id"])
        x = np.asarray(feats, dtype=np.float32).reshape(1, -1)
        proba = self.sess.run(None, {"input": x})[1]   # class-1 probability
        return float(proba[0][1])
```

**Pitfall 1 — Train/serve feature skew.** The training pipeline computes "user 7-day click rate" with a SQL window; the serving path computes it with a different aggregation. The model sees inconsistent inputs and online AUC collapses below offline AUC.

```python
# BROKEN: feature defined twice, in batch SQL and in online code
train_rate = sql("clicks_7d / impressions_7d")
serve_rate = redis.get("clicks") / redis.get("impressions")   # subtly different

# FIX: one feature definition in Feast, materialized to both stores from the
# same transformation, read identically offline and online.
rate = feature_store.get_online_features(["user.ctr_7d"], entity_rows=[ent])
```

**Pitfall 2 — Training on biased click logs.** Ads shown in the top slot get more clicks because of position, not relevance; a model trained on raw clicks learns position, not quality.

```python
# BROKEN: label = click, ignoring that position drove the click
y = clicked

# FIX: inverse-propensity weighting to debias by display position
w = 1.0 / position_propensity[position]    # P(examined | position)
model.fit(X, y, sample_weight=w)
```

**Pitfall 3 — Latency SLA breach under load.** A traffic spike makes synchronous prediction queue up and breaches the 10ms budget, stalling the auction.

```python
# BROKEN: synchronous predict blocks the bid; a GC pause spikes p99
score = service.predict(impression)   # no timeout, no fallback

# FIX: bounded-timeout async call with a fast fallback (historical CTR prior)
async def score_with_fallback(svc, imp, timeout_s: float = 0.008) -> float:
    try:
        return await asyncio.wait_for(svc.apredict(imp), timeout_s)
    except asyncio.TimeoutError:
        return historical_ctr_prior(imp["ad_id"])   # degrade gracefully
```

**Interview Q&A:**

**Why LightGBM rather than a deep model for CTR here?** Tabular features (categorical IDs, counts, ratios) with a hard 2ms latency budget favor gradient-boosted trees: they train fast, infer in microseconds via ONNX, and match deep models on tabular data without GPUs. Deep CTR models (DeepFM, DCN) win mainly when learning embeddings for very high-cardinality features or fusing raw multimodal inputs.

**Why is calibration as important as AUC for CTR?** The predicted probability feeds the bid (bid is proportional to predicted CTR times value). AUC only measures ranking; a model can rank perfectly yet output probabilities that are systematically too high, causing overbidding and budget loss. Calibration (reliability curve, isotonic/Platt scaling) ensures the predicted 0.02 actually clicks 2% of the time.

**How do you handle labels that arrive an hour late?** The click attribution window means a label is only known after a delay. Stream the impression immediately, then join the click within the window in Flink; for monitoring, compute online AUC on a sliding window of attributed labels, accepting that the freshest impressions are still "pending" and excluded from the metric.

**What is the retraining strategy and why both daily and hourly?** A daily full retrain captures broad distribution shifts and rebuilds feature stats; an hourly delta (incremental warm-start or fine-tune on fresh attributed labels) keeps the model responsive to fast-moving campaigns and trending ads. The daily run is the safety net; the hourly delta is the freshness lever.

**How do you detect that the model is degrading in production?** Track input PSI per feature (alert > 0.2), prediction-distribution drift (KS test on the score histogram), and the gold metric, online AUC/log-loss on attributed labels. Accuracy is not used; CTR is a low-positive-rate problem. A silent feature-pipeline bug usually shows up as PSI drift before AUC moves.

**Walk through the 6-step framework for this system.** (1) Requirements: 5M/hr, 10ms, AUC>0.75, calibrated. (2) Data: Kafka events, Flink impression-click join, Feast feature store. (3) Model: LightGBM, binary log-loss, calibrated. (4) Serving: ONNX Runtime single-thread, async with fallback. (5) Monitoring: PSI, online AUC on hour-old labels, latency p99. (6) Retraining: daily full + hourly delta, champion/challenger promotion.

**Pitfall — Training on all historical data without a time-aware split causes future data leakage.**

```python
# BROKEN: random train/test split on time-series data — test set includes
# events BEFORE some training events → model sees the "future" during training
from sklearn.model_selection import train_test_split
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2)
# X_test may include t=100; X_train may include t=110 → leakage!

# FIX: time-ordered split — training data must be strictly before test data
cutoff_date = pd.Timestamp("2024-09-01")
train_mask = df["timestamp"] < cutoff_date
X_train, y_train = X[train_mask], y[train_mask]
X_test,  y_test  = X[~train_mask], y[~train_mask]
# Also: use walk-forward validation (TimeSeriesSplit) for cross-validation
from sklearn.model_selection import TimeSeriesSplit
tscv = TimeSeriesSplit(n_splits=5)
```

**How do you apply the 6-step ML system design framework to a cold-start recommendation problem?** (1) Requirements: new user/item must receive useful recommendations within 1 request, no click history available. (2) Data: item metadata (category, price, description embeddings), demographics if available. (3) Model: content-based filtering using item embedding similarity for new users; collaborative filtering only activates after 10+ interactions. (4) Serving: two-stage — content-based retrieval for cold users, collaborative ranking for warm users; shared item embedding index. (5) Monitoring: track cold-start CTR separately from warm-user CTR; alert if cold-start CTR drops below 50% of warm-user CTR. (6) Retraining: content-based model retrained weekly (item catalog changes); collaborative model retrained daily.

**What is the difference between online learning and retraining, and when do you choose each?** Online learning updates model parameters incrementally as each new example arrives — no batch retraining required. Suitable for simple models (logistic regression, linear contextual bandits) where gradients are cheap to compute. Retraining replaces the model periodically with a fresh run on recent data — required for complex models (XGBoost, neural nets) where online updates are unstable or computationally prohibitive. Choose online learning when: label delay is short (< 1 hour), the model is simple, and distribution shifts are gradual. Choose retraining when: labels arrive in batches (daily chargebacks), the model is complex, or the distribution shift is large and non-stationary.
