# ML Case Studies — Learning Path

Thirty end-to-end case studies covering the full spectrum of senior ML engineer and senior data scientist interview scenarios. All thirty use the 11-section principal template (requirements → scale → architecture → deep dives → design decisions → real world → tools → playbook → pitfalls → capacity → interview); the ten oldest moved to it from a 12-section layout on 2026-11-25. Five cross-cutting shared-primitive files in `cross_cutting/` cover infrastructure patterns referenced by multiple case studies.

---

## Quick Start

If you have time for three case studies before an interview, read these:

1. **[Recommendation Engine](design_recommendation_engine.md)** — covers two-tower retrieval, ANN search, feature store, ranking, and A/B testing: the canonical ML system design question at all top companies.
2. **[Churn Prediction](design_churn_prediction.md)** — covers the full DS lifecycle: feature engineering, temporal CV, calibration, uplift modeling, SHAP explainability; the most common senior DS case study question.
3. **[ML Platform](design_ml_platform.md)** — covers feature stores, training orchestration, model registry, serving infra, and experiment tracking; asked at Uber, Google, Meta for MLE infra roles.

---

## Full Learning Path

Studies are grouped by primary engineering concern, not product category.

### Group 1: Supervised Learning Fundamentals

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Churn Prediction](design_churn_prediction.md) | Classification, calibration, uplift | Temporal CV, class imbalance, isotonic calibration, T-learner uplift, SHAP adverse-action |
| [Credit Risk Scoring](design_credit_risk_scoring.md) | Regulated ML, interpretability | WOE/scorecard, monotonic constraints, reject inference, ECOA/FCRA adverse-action, fairness audit |
| [Customer LTV Prediction](design_customer_ltv_prediction.md) | Survival analysis, censored regression | BG/NBD vs LightGBM Cox, censoring correction, cohort CV, P25/P75 confidence intervals, LTV-to-bid mapping |
| [Image Classification Pipeline](design_image_classification_pipeline.md) | Deep learning production | CNN + transfer learning, distributed training, model registry, serving pipeline |

### Group 2: Ranking and Retrieval

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Search Ranking](design_search_ranking.md) | LTR, query understanding | BM25 + ML blend, LambdaMART, query features, online evaluation via interleaving |
| [Recommendation Engine](design_recommendation_engine.md) | Two-tower + ranking | Retrieval at scale (FAISS/ScaNN), candidate ranking, feature store, A/B experiment design |
| [Real-Time Personalization](design_real_time_personalization.md) | Session context + online serving | Two-tower with session encoder, GRU session model, FAISS at 50k req/s, epsilon-greedy exploration, cold-start |
| [Content Feed Ranking](design_content_feed_ranking.md) | Multi-objective ranking | Engagement prediction, exploration-exploitation, position bias correction, OEC design |
| [Ads Click Prediction](design_ads_click_prediction.md) | Sparse features, low-latency | Logistic regression, GBDT, DLRM, embedding tables, calibration at 1ms SLO |
| [Video Recommendation](design_video_recommendation.md) | Watch-time objective, multitask ranking | Two-tower candidate generation, watch-time-weighted logistic regression, MMoE, position/selection-bias tower, freshness/cold-start |
| [Notification Ranking](design_notification_ranking.md) | Send volume, uplift, fatigue | Rank by uplift instead of open rate, one dual variable prices the harm of a send, per-user volume budgets from randomized cells, fatigue features, long-horizon holdouts |
| [People You May Know](design_people_you_may_know.md) | Graph candidate generation, reciprocity | Friends-of-friends with a fan-out cap and Adamic-Adar, personalized PageRank, GraphSAGE retrieval and cold start, P(send) x P(accept) ranking, privacy gate, network effects in A/B tests |
| [Visual Search](design_visual_search.md) | Image embedding retrieval, product matching | Detect and crop the query, metric learning across the catalog-photo gap, IVF-PQ with filters in the scan, one slot per product, re-embedding migration, cold start |

### Group 3: Regression and Forecasting

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [ETA Prediction](design_eta_prediction.md) | Real-time regression, quantile loss | GBDT + quantile regression, cyclic features, real-time traffic pipeline, p90 coverage SLO |
| [Demand Forecasting](design_demand_forecasting.md) | Time series at scale | ARIMA vs LightGBM vs TFT, hierarchical forecasting, uncertainty quantification |
| [Marketplace Matching](design_marketplace_matching.md) | Multi-model composition | Demand/supply forecasting + LambdaRank + combinatorial optimization, switchback experiments |

### Group 4: Anomaly Detection, Fraud, and Integrity

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Fraud Detection](design_fraud_detection.md) | Imbalanced classification, streaming | Real-time inference, class imbalance, concept drift, graph features, velocity counters |
| [Anomaly Detection](design_anomaly_detection.md) | Unsupervised + hybrid | Isolation forest, autoencoders, streaming detection, alert calibration |
| [Harmful Content Detection](design_harmful_content_detection.md) | Trust & Safety, rare-positive, adversarial | Policy taxonomy, classifier cascade, per-policy cost-and-capacity thresholds, human-in-the-loop review queue, adversarial evasion, prevalence audits |

### Group 5: Computer Vision and Perception

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Image Classification Pipeline](design_image_classification_pipeline.md) | End-to-end CV | ResNet/EfficientNet, transfer learning, data augmentation, multi-GPU training |
| [Autonomous Driving Perception](design_autonomous_driving_perception.md) | Safety-critical ML | Multi-sensor fusion, object detection, BEV representation, latency budget under safety constraints |

### Group 6: NLP Engineering

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [NLP Classification Pipeline](design_nlp_classification_pipeline.md) | Text classification at scale | TF-IDF+LR baseline → DistilBERT cascade, active learning, knowledge distillation, serving BERT at < 25ms |
| [Semantic Search Engine](design_semantic_search_engine.md) | Dense retrieval + hybrid reranking | Bi-encoder (SBERT), FAISS IVF, RRF hybrid merge, cross-encoder reranking, hard negative mining, Matryoshka embeddings |
| [NER Pipeline](design_ner_pipeline.md) | BERT token classification | BIO tagging, BERT-CRF, span extraction, nested NER, active learning for annotation, streaming document processing |
| [Question Answering System](design_question_answering_system.md) | Extractive + open-domain QA | Span prediction (BERT), DPR retriever + reader, multi-hop QA, answer confidence calibration, latency/accuracy tradeoffs |
| [Document AI Extraction](design_document_ai_extraction.md) | Structured extraction from documents | Born-digital text layer vs OCR, fine-tuned layout-aware encoder for known vendors, schema-constrained VLM for unfamiliar layouts, per-vendor memory, field-level accuracy, calibrated auto-post thresholds |
| [LLM + Classical Hybrid Support Triage](design_llm_hybrid_support_triage.md) | Paradigm choice per traffic slice | Head/tail split, LLM label distillation, temperature-scaled confidence router, conformal abstention, async correction off the SLO path, prompt-drift eval harness, category graduation, cost-per-ticket economics. |

### Group 7: Product Data Science (DS Analytics)

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Multi-Touch Attribution](design_multi_touch_attribution.md) | Causal channel credit | Markov chains, Shapley values (Monte Carlo), SUTVA violations in attribution, geo-holdout validation |
| [Dynamic Pricing](design_dynamic_pricing.md) | Demand optimization | Demand elasticity estimation, constrained price optimizer, contextual bandits, price war prevention |

### Group 8: ML Infrastructure

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [ML Platform](design_ml_platform.md) | Feature stores, training, serving | End-to-end MLOps: feature store design, Kubeflow, model registry, A/B infra |
| [Experimentation Platform](design_experimentation_platform.md) | Company-wide A/B testing infrastructure | Assignment, event and analysis layers, layers and domains for concurrent tests, SRM detection, CUPED/CUPAC, sequential testing, SUTVA violations |

---

## Cross-Cutting Shared Primitives

Five infrastructure patterns appear across multiple studies. Read a cross-cutting file just-in-time when you encounter its reference in a case study.

| File | Topic | Recommended read timing |
|---|---|---|
| [Feature Store and PIT Correctness](cross_cutting/feature_store_and_point_in_time_correctness.md) | Online/offline stores, PIT joins, training-serving skew | Before Churn, Credit Risk, Customer LTV, Dynamic Pricing, ETA, Marketplace, QA System, Real-Time Personalization, Video Recommendation |
| [Model Calibration and Thresholding](cross_cutting/model_calibration_and_thresholding.md) | Platt/isotonic, ECE, cost-sensitive threshold, calibration monitoring | Before Churn, Credit Risk, Fraud, Ads, Video Recommendation, Harmful Content |
| [Responsible AI, Fairness, and Explainability](cross_cutting/responsible_ai_fairness_and_explainability.md) | Demographic parity, equalized odds, SHAP, GDPR | Before Credit Risk, Churn, Marketplace, Harmful Content |
| [Experimentation and Online Evaluation](cross_cutting/experimentation_and_online_evaluation.md) | OEC/metric design, A/B testing, CUPED, switchback | Before any study with an A/B component (incl. Video Recommendation) |
| [Drift Monitoring and Retraining](cross_cutting/drift_monitoring_and_retraining.md) | PSI, KS test, champion/challenger, label latency | Before Fraud, Churn, ETA, Marketplace, Video Recommendation, Harmful Content |

---

## Dependency Map

Studies that build on patterns from others — read prerequisites first.

```
[linear algebra + probability]
        |
        v
[Supervised Learning fundamentals]
 (churn_prediction → calibration, uplift)
 (credit_risk_scoring → WOE, monotonic, fairness)
        |
   +----+----+
   |         |
   v         v
[Ranking &  [Anomaly, Fraud
 Retrieval]  & Integrity]
 search_ranking         fraud_detection
 recommendation_engine  anomaly_detection
 content_feed_ranking   harmful_content_detection
 ads_click_prediction
 video_recommendation
   |
   v
[Ranking & Retrieval extensions]
 content_feed_ranking ──────────> notification_ranking
 recommendation_engine ─────────> people_you_may_know
 semantic_search_engine ────────> visual_search
 image_classification_pipeline ─> visual_search
   |
   v
[Multi-model Composition]
 eta_prediction ──────────────> marketplace_matching
 demand_forecasting ───────────> marketplace_matching

[Computer Vision]
 image_classification_pipeline
         |
         v
 autonomous_driving_perception

[Infrastructure anchor]
 ml_platform ──── referenced by all studies
                  (feature store, experiment tracking, registry)
```

**The first four principal-template studies and their cross-cutting dependencies** (the other principal studies reuse the same primitives):
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    FS(["feature_store_and<br/>_pit_correctness"]) --> CHURN(["design_churn<br/>_prediction"])
    MC(["model_calibration<br/>_and_thresholding"]) --> CHURN
    MC --> CREDIT(["design_credit_risk<br/>_scoring"])
    RAI(["responsible_ai<br/>_fairness"]) --> CREDIT
    EXP(["experimentation<br/>_and_online_eval"]) --> CHURN
    EXP --> ETA(["design_eta<br/>_prediction"])
    EXP --> MKT(["design_marketplace<br/>_matching"])
    DRIFT(["drift_monitoring<br/>_and_retraining"]) --> ALL4(["All 4 principal-template<br/>studies"])
    MSEL(["model_selection_and<br/>_algorithm_choice"]) --> ALL4

    class FS,MC,RAI,EXP,DRIFT,MSEL req
    class CHURN,CREDIT,ETA,MKT,ALL4 base
```

---

## Interview Prep Shortcuts

Map from common "design X" interview question to the best case study.

| "Design a..." question | Best case study | Key topics covered |
|---|---|---|
| Recommendation system | [Recommendation Engine](design_recommendation_engine.md) | Two-tower, FAISS, ranking, feature store |
| Fraud detection system | [Fraud Detection](design_fraud_detection.md) | Imbalance, streaming, velocity features, drift |
| Search ranking system | [Search Ranking](design_search_ranking.md) | LTR, BM25+ML, interleaving, query understanding |
| Churn prediction model | [Churn Prediction](design_churn_prediction.md) | Calibration, uplift, SHAP, temporal CV |
| Credit scoring model | [Credit Risk Scoring](design_credit_risk_scoring.md) | WOE, monotonic, fairness, adverse-action |
| Ads CTR prediction | [Ads Click Prediction](design_ads_click_prediction.md) | Logistic, GBDT, DLRM, sparse features, calibration |
| ETA prediction | [ETA Prediction](design_eta_prediction.md) | Quantile regression, real-time traffic, cold-start |
| Marketplace matching | [Marketplace Matching](design_marketplace_matching.md) | Multi-model composition, combinatorial opt, switchback |
| Demand forecasting | [Demand Forecasting](design_demand_forecasting.md) | ARIMA, LightGBM, hierarchical, uncertainty |
| Anomaly detection | [Anomaly Detection](design_anomaly_detection.md) | Isolation forest, autoencoders, streaming, alerting |
| Content feed ranking | [Content Feed Ranking](design_content_feed_ranking.md) | Multi-objective, explore-exploit, position bias |
| Video recommendation (YouTube/Reels) | [Video Recommendation](design_video_recommendation.md) | Two-tower candidate generation, watch-time-weighted logistic, MMoE multitask, position-bias tower |
| Content moderation / Trust & Safety | [Harmful Content Detection](design_harmful_content_detection.md) | Policy taxonomy, classifier cascade, cost-and-capacity thresholds, human-in-the-loop, adversarial evasion |
| Image classifier pipeline | [Image Classification Pipeline](design_image_classification_pipeline.md) | Transfer learning, distributed training, serving |
| Self-driving perception | [Autonomous Driving Perception](design_autonomous_driving_perception.md) | Sensor fusion, object detection, safety constraints |
| ML platform | [ML Platform](design_ml_platform.md) | Feature store, training DAG, model registry, A/B infra |
| Customer LTV prediction | [Customer LTV Prediction](design_customer_ltv_prediction.md) | BG/NBD vs Cox survival, censoring, cohort CV, bid optimization |
| Multi-touch attribution | [Multi-Touch Attribution](design_multi_touch_attribution.md) | Markov removal effects, Shapley Monte Carlo, geo holdout |
| Dynamic pricing system | [Dynamic Pricing](design_dynamic_pricing.md) | Demand elasticity, price optimizer, contextual bandits |
| Text classification pipeline | [NLP Classification Pipeline](design_nlp_classification_pipeline.md) | TF-IDF+LR → DistilBERT cascade, active learning, distillation |
| Real-time personalization | [Real-Time Personalization](design_real_time_personalization.md) | Session context, two-tower + GRU, FAISS at 50k req/s, exploration |
| Semantic search engine | [Semantic Search Engine](design_semantic_search_engine.md) | Bi-encoder FAISS IVF, RRF hybrid, cross-encoder reranking, hard negatives |
| Named entity recognition | [NER Pipeline](design_ner_pipeline.md) | BERT-CRF token classification, BIO tagging, span extraction, active learning |
| Question answering system | [Question Answering System](design_question_answering_system.md) | BERT extractive QA, DPR open-domain, retriever + reader, multi-hop |
| Support ticket triage / when to use an LLM vs a classical model | [LLM + Classical Hybrid Support Triage](design_llm_hybrid_support_triage.md) | Head/tail split, LLM label distillation, confidence router, conformal abstention, cost per ticket |
| Experimentation / A/B testing platform | [Experimentation Platform](design_experimentation_platform.md) | Assignment layer, layers and domains, SRM, CUPED, sequential testing, interference |
| Push notifications / notification volume | [Notification Ranking](design_notification_ranking.md) | Uplift objective, dual-variable send rule, volume budgets, fatigue, holdouts |
| Friend suggestions / LinkedIn PYMK | [People You May Know](design_people_you_may_know.md) | Friends-of-friends, personalized PageRank, GraphSAGE, reciprocity ranking, privacy gate |
| Visual search / Shop the Look / camera search | [Visual Search](design_visual_search.md) | Query crop, metric-learning embeddings, IVF-PQ with filters, product grouping, re-embedding migration |
| Invoice / document extraction | [Document AI Extraction](design_document_ai_extraction.md) | Layout-aware encoder vs schema-constrained VLM, per-vendor memory, field-level accuracy, calibrated auto-post |

---

## Build Manifest (Principal-Template Studies)

Track completion status across sessions.

| File | Status | Notes |
|---|---|---|
| `cross_cutting/feature_store_and_point_in_time_correctness.md` | done | 14-section, 15+ Q&As |
| `cross_cutting/model_calibration_and_thresholding.md` | done | 14-section, 15+ Q&As |
| `cross_cutting/responsible_ai_fairness_and_explainability.md` | done | 14-section, 15 Q&As |
| `cross_cutting/experimentation_and_online_evaluation.md` | done | 14-section, 13 Q&As |
| `cross_cutting/drift_monitoring_and_retraining.md` | done | 14-section, 12 Q&As |
| `cross_cutting/cross_cutting.md` | done | Index table |
| `design_churn_prediction.md` | done | 11-section principal template, 17 Q&As |
| `design_credit_risk_scoring.md` | done | 11-section principal template, 17 Q&As |
| `design_eta_prediction.md` | done | 11-section principal template, 18 Q&As |
| `design_marketplace_matching.md` | done | 11-section principal template, 16 Q&As |
| `ml/model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md` | done | 14-section module, 19 Q&As |
| `design_customer_ltv_prediction.md` | done | 11-section principal template, 15 Q&As |
| `design_multi_touch_attribution.md` | done | 11-section principal template, 14 Q&As |
| `design_dynamic_pricing.md` | done | 11-section principal template, 12 Q&As |
| `design_nlp_classification_pipeline.md` | done | 11-section principal template, 13 Q&As |
| `design_real_time_personalization.md` | done | 11-section principal template, 14 Q&As |
| `design_semantic_search_engine.md` | done | 11-section principal template, 14 Q&As |
| `design_ner_pipeline.md` | done | 11-section principal template, 14 Q&As |
| `design_question_answering_system.md` | done | 11-section principal template, 14 Q&As |
| `design_video_recommendation.md` | done | 11-section principal template, 19 Q&As |
| `design_harmful_content_detection.md` | done | 11-section principal template, 20 Q&As |
| `design_llm_hybrid_support_triage.md` | done | 11-section principal template, 15 Q&As |
| `design_experimentation_platform.md` | done | 11-section principal template, 24 Q&As |
| `design_document_ai_extraction.md` | done | 11-section principal template, 13 Q&As |
| `design_recommendation_engine.md` | done | 11-section principal template (migrated 2026-11-25), 11 Q&As |
| `design_fraud_detection.md` | done | 11-section principal template (migrated 2026-11-25), 11 Q&As |
| `design_search_ranking.md` | done | 11-section principal template (migrated 2026-11-25), 11 Q&As |
| `design_image_classification_pipeline.md` | done | 11-section principal template (migrated 2026-11-25), 10 Q&As |
| `design_ads_click_prediction.md` | done | 11-section principal template (migrated 2026-11-25), 11 Q&As |
| `design_anomaly_detection.md` | done | 11-section principal template (migrated 2026-11-25), 11 Q&As |
| `design_demand_forecasting.md` | done | 11-section principal template (migrated 2026-11-25), 11 Q&As |
| `design_content_feed_ranking.md` | done | 11-section principal template (migrated 2026-11-25), 10 Q&As |
| `design_autonomous_driving_perception.md` | done | 11-section principal template (migrated 2026-11-25), 10 Q&As |
| `design_ml_platform.md` | done | 11-section principal template (migrated 2026-11-25), 10 Q&As |
| `design_notification_ranking.md` | done | 11-section principal template, 19 Q&As |
| `design_people_you_may_know.md` | done | 11-section principal template, 14 Q&As |
| `design_visual_search.md` | done | 11-section principal template, 19 Q&As |
