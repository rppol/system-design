# Machine Learning — Complete Educational Guide

This section provides a structured, senior-engineer-level guide to Machine Learning — from mathematical foundations through production MLOps. It covers classical algorithms, deep learning architectures, ML system design, and everything needed to pass ML design interviews at top-tier companies. The content is deliberately scoped to core ML concepts and infrastructure; it does not overlap with the LLM section, which handles transformer architecture, fine-tuning, RAG, agents, and LLM-specific deployment. Together the two sections form a complete AI/ML reference.

---

## Intuition

Machine Learning is the discipline of building systems that improve from experience — the way a fraud analyst gets better at spotting scams after reviewing thousands of transactions, ML systems improve by fitting patterns in data rather than following hand-written rules.

Mental model: **data + objective + optimization = a model**. Every ML algorithm is a specific instantiation of that triplet. Understanding which triplet to pick — and why — is the core ML engineering skill.

Why it matters: nearly every production software system built today has at least one ML component, whether it is a search ranker, a recommendation engine, a fraud filter, or an anomaly detector. Engineers who understand ML from math through deployment build more reliable, cost-effective systems.

Key insight: the majority of ML failures are not algorithm failures — they are data pipeline failures, feature distribution failures, or evaluation methodology failures. System thinking matters as much as model knowledge.

---

## What This Section Covers

Fifty modules organized across eight learning phases take you from linear algebra through production MLOps. Thirteen topics contain deep-dive sub-files (45 sub-files total), and `case_studies/cross_cutting/` contains five shared-primitive files, all following the same 14-section template used throughout this repository. Thirty end-to-end case studies, each covering a real-world ML system, demonstrate how individual concepts combine into full system designs. A dedicated algorithm-selection module (#34) consolidates the "which algorithm, when and why" rationale referenced by every case study. The section is structured so it can be read sequentially as a learning curriculum or used as a reference when preparing for a specific interview topic.

---

## All Topics (50 Modules)

| # | Topic | Key Concepts | Phase | Difficulty |
|---|-------|-------------|-------|------------|
| 1 | [Linear Algebra and Calculus](linear_algebra_and_calculus/linear_algebra_and_calculus.md) | Vectors, matrices, eigendecomposition, gradients, chain rule, Jacobians, Hessians | 1 — Mathematical Foundations | Beginner |
| 2 | [Probability and Statistics](probability_and_statistics/probability_and_statistics.md) | Distributions, Bayes theorem, MLE, MAP, hypothesis testing, confidence intervals | 1 — Mathematical Foundations | Beginner |
| 3 | [Optimization Theory](optimization_theory/optimization_theory.md) | Gradient descent, SGD, Adam, convexity, saddle points, learning rate schedules | 1 — Mathematical Foundations | Intermediate |
| 4 | [Information Theory](information_theory/information_theory.md) | Entropy, KL divergence, mutual information, cross-entropy loss, compression | 1 — Mathematical Foundations | Intermediate |
| 5 | [Supervised Learning](supervised_learning/supervised_learning.md) | Linear/logistic regression, SVMs, decision trees, Naive Bayes, k-NN | 2 — Classical ML | Beginner |
| 6 | [Ensemble Methods](ensemble_methods/ensemble_methods.md) | Bagging, boosting, random forests, gradient boosting, XGBoost, LightGBM, stacking | 2 — Classical ML | Intermediate |
| 7 | [Unsupervised Learning](unsupervised_learning/unsupervised_learning.md) | k-means, DBSCAN, hierarchical clustering, PCA, t-SNE, UMAP, autoencoders | 2 — Classical ML | Intermediate |
| 8 | [Feature Engineering](feature_engineering/feature_engineering.md) | Encoding, scaling, imputation, feature selection, interaction terms, embeddings | 2 — Classical ML | Intermediate |
| 9 | [Model Evaluation and Selection](model_evaluation_and_selection/model_evaluation_and_selection.md) | Cross-validation, AUC-ROC, precision-recall, calibration, bias-variance, hyperparameter tuning | 2 — Classical ML | Intermediate |
| 10 | [Neural Network Fundamentals](neural_network_fundamentals/neural_network_fundamentals.md) | Perceptrons, activation functions, backpropagation, weight initialization, batch norm | 3 — Deep Learning Foundations | Beginner |
| 11 | [Convolutional Neural Networks](convolutional_neural_networks/convolutional_neural_networks.md) | Convolution, pooling, ResNet, EfficientNet, depthwise separable, feature maps | 3 — Deep Learning Foundations | Intermediate |
| 12 | [Recurrent Neural Networks](recurrent_neural_networks/recurrent_neural_networks.md) | RNN, LSTM, GRU, vanishing gradients, sequence modeling, CTC loss | 3 — Deep Learning Foundations | Intermediate |
| 13 | [Training Deep Networks](training_deep_networks/training_deep_networks.md) | Regularization, dropout, gradient clipping, mixed precision, distributed training basics | 3 — Deep Learning Foundations | Intermediate |
| 14 | [PyTorch Deep Dive](pytorch_deep_dive/pytorch_deep_dive.md) | Storage vs view and strides, autograd tape and hooks, caching allocator and OOM debugging, async execution and CUDA graphs, torch.compile / Dynamo / Inductor guards and recompilation, autocast and GradScaler, DataLoader workers, nn.Module internals, torch.export | 3 — Deep Learning Foundations | Advanced |
| 15 | [Generative Models](generative_models/generative_models.md) | VAEs, GANs, normalizing flows, diffusion models, mode collapse, FID score | 3 — Deep Learning Foundations | Advanced |
| 16 | [Computer Vision](computer_vision/computer_vision.md) | Object detection, segmentation, vision transformers, self-supervised vision | 4 — Domain Specializations | Intermediate |
| 17 | [Natural Language Processing](natural_language_processing/natural_language_processing.md) | Text preprocessing, word2vec, GloVe, sentiment analysis, NER, classical NLP pipelines — 11 sub-files: BERT, attention/seq2seq, retrieval, evaluation, tokenization, word embeddings, sequence labeling/CRF, text classification, topic modeling, language modeling, syntactic parsing | 4 — Domain Specializations | Intermediate |
| 18 | [Recommender Systems](recommender_systems/recommender_systems.md) | Collaborative filtering, content-based, matrix factorization, deep recommenders, ranking | 4 — Domain Specializations | Intermediate |
| 19 | [Time Series Forecasting](time_series_forecasting/time_series_forecasting.md) | ARIMA, Prophet, temporal CNNs, LSTMs for time series, anomaly detection in streams | 4 — Domain Specializations | Intermediate |
| 20 | [Reinforcement Learning](reinforcement_learning/reinforcement_learning.md) | MDP, Q-learning, policy gradients, PPO, actor-critic, reward shaping, exploration | 4 — Domain Specializations | Advanced |
| 21 | [ML System Design](ml_system_design/ml_system_design.md) | Design framework, feature stores, training pipelines, A/B testing, latency optimization | 5 — ML Systems & Infrastructure | Advanced |
| 22 | [Data Pipelines and Processing](data_pipelines_and_processing/data_pipelines_and_processing.md) | Spark, Flink, Kafka, feature computation, data validation, schema evolution | 5 — ML Systems & Infrastructure | Intermediate |
| 23 | [Distributed Training](distributed_training/distributed_training.md) | Data parallelism, model parallelism, AllReduce, Horovod, PyTorch DDP, FSDP | 5 — ML Systems & Infrastructure | Advanced |
| 24 | [Experiment Tracking and Versioning](experiment_tracking_and_versioning/experiment_tracking_and_versioning.md) | MLflow, DVC, model registry, artifact lineage, reproducibility, metadata stores | 5 — ML Systems & Infrastructure | Intermediate |
| 25 | [GPU and Hardware Optimization](gpu_and_hardware_optimization/gpu_and_hardware_optimization.md) | CUDA, memory bandwidth, tensor cores, multi-GPU topology, TPUs, cost modeling | 5 — ML Systems & Infrastructure | Advanced |
| 26 | [Model Serving and Inference](model_serving_and_inference/model_serving_and_inference.md) | REST vs gRPC, batching, Triton, BentoML, latency SLOs, shadow mode | 6 — Production ML | Intermediate |
| 27 | [Model Compression and Efficiency](model_compression_and_efficiency/model_compression_and_efficiency.md) | Pruning, quantization (INT8/FP16), knowledge distillation, ONNX export, TensorRT | 6 — Production ML | Advanced |
| 28 | [Monitoring and Drift Detection](monitoring_and_drift_detection/monitoring_and_drift_detection.md) | Data drift, concept drift, PSI, KL divergence monitoring, alerting, retraining triggers | 6 — Production ML | Intermediate |
| 29 | [MLOps and CI/CD](mlops_and_ci_cd/mlops_and_ci_cd.md) | Model pipelines, automated retraining, canary deployments, rollback, governance | 6 — Production ML | Intermediate |
| 30 | [Graph Neural Networks](graph_neural_networks/graph_neural_networks.md) | GCN, GAT, GraphSAGE, message passing, link prediction, node classification | 7 — Advanced Topics | Advanced |
| 31 | [Self-Supervised and Contrastive Learning](self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md) | SimCLR, MoCo, BYOL, masked autoencoders, representation learning, downstream tasks | 7 — Advanced Topics | Advanced |
| 32 | [Causal Inference and ML](causal_inference_and_ml/causal_inference_and_ml.md) | Potential outcomes, DAGs, propensity scores, uplift modeling, A/B test analysis | 7 — Advanced Topics | Advanced |
| 33 | [ML Interview Patterns](ml_interview_patterns/ml_interview_patterns.md) | End-to-end design framework, common question archetypes, anti-patterns, cheat sheets | 8 — Interview Consolidation | Intermediate |
| 34 | [Model Selection and Algorithm Choice](model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md) | Algorithm decision matrix, problem-type → algorithm mapping, data-size vs complexity regimes, constraint-driven elimination (latency, interpretability, regulatory), baseline discipline | Cross-Cutting Reference | Advanced |
| 35 | [Active Learning and Weak Supervision](active_learning_and_weak_supervision/active_learning_and_weak_supervision.md) | Uncertainty/diversity sampling, query-by-committee, BALD, Snorkel labeling functions, label model, weak supervision, data-centric AI | 5 — ML Systems & Infrastructure | Advanced |
| 36 | [Adversarial ML and Robustness](adversarial_ml_and_robustness/adversarial_ml_and_robustness.md) | Evasion (FGSM/PGD/C&W), data poisoning, backdoors, model extraction, membership inference, adversarial training, randomized smoothing | 7 — Advanced Topics | Advanced |
| 37 | [Uncertainty Quantification and Conformal Prediction](uncertainty_quantification_and_conformal_prediction/uncertainty_quantification_and_conformal_prediction.md) | Aleatoric vs epistemic uncertainty, MC dropout, deep ensembles, calibration (ECE), conformal prediction sets/intervals, CQR | 7 — Advanced Topics | Advanced |
| 38 | [Interpretability and Explainability](interpretability_and_explainability/interpretability_and_explainability.md) | SHAP (KernelSHAP/TreeSHAP), LIME, integrated gradients, Grad-CAM, permutation importance, PDP/ICE, counterfactuals | 7 — Advanced Topics | Advanced |
| 39 | [Privacy-Preserving ML](privacy_preserving_ml/privacy_preserving_ml.md) | Differential privacy, DP-SGD, federated learning (FedAvg), secure aggregation, PATE, membership inference | 7 — Advanced Topics | Advanced |
| 40 | [Multi-Task and Multi-Objective Learning](multi_task_and_multi_objective_learning/multi_task_and_multi_objective_learning.md) | Shared-bottom, MMoE, PLE, uncertainty weighting, PCGrad, Pareto optimization, multi-objective ranking | 4 — Domain Specializations | Advanced |
| 41 | [Anomaly Detection](anomaly_detection/anomaly_detection.md) | Isolation Forest, One-Class SVM, LOF, autoencoders, EVT thresholds, streaming detection, PR-AUC evaluation | 4 — Domain Specializations | Intermediate |
| 42 | [Imbalanced Data and Leakage Traps](imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) | Class imbalance (SMOTE, class weights, focal loss), PR-AUC vs ROC-AUC, threshold moving; data leakage (target/temporal/group), leaky CV, fit-inside-fold discipline | 2 — Classical ML | Intermediate |
| 43 | [Information Retrieval and Search](information_retrieval_and_search/information_retrieval_and_search.md) | Inverted index, BM25, dense/hybrid retrieval (HNSW, RRF), cross-encoder reranking, learning-to-rank (LambdaMART), NDCG/MRR/MAP | 4 — Domain Specializations | Advanced |
| 44 | [Speech and Audio ML](speech_and_audio_ml/speech_and_audio_ml.md) | Spectrograms/MFCC, ASR (CTC, RNN-T, Whisper, wav2vec2), speaker ID/diarization, TTS, WER, SpecAugment | 4 — Domain Specializations | Advanced |
| 45 | [Meta-Learning and Few-Shot](meta_learning_and_few_shot/meta_learning_and_few_shot.md) | N-way K-shot, Prototypical Networks, MAML/Reptile, episodic training, metric vs optimization-based | 7 — Advanced Topics | Advanced |
| 46 | [Fairness and Responsible AI](fairness_and_responsible_ai/fairness_and_responsible_ai.md) | Fairness definitions + impossibility, disparate impact, pre/in/post-processing mitigation, proxies, model cards, EU AI Act | 7 — Advanced Topics | Advanced |
| 47 | [MLflow Deep Dive](mlflow_deep_dive/mlflow_deep_dive.md) | Tracking server and backend schema, artifact access modes, the `MLmodel` format, signatures and enforcement, registry aliases vs stages, autolog gaps, MLflow 3 migration, tracing and prompt registry | 5 — ML Systems & Infrastructure | Advanced |
| 48 | [Transfer Learning and Domain Adaptation](transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) | Pretrain-then-adapt ladder (feature extraction, fine-tuning, discriminative LRs), covariate/label/concept shift, importance weighting, domain-adversarial training, MMD, BatchNorm adaptation, test-time adaptation, self-training, negative transfer | 7 — Advanced Topics | Advanced |
| 49 | [JAX and XLA](jax_and_xla/jax_and_xla.md) | Tracing and jaxprs, jit/grad/vmap, pytrees, jax.sharding (Explicit/Auto) and shard_map, XLA HLO and fusion, Pallas, recompilation pitfalls | 5 - ML Systems & Infrastructure | Advanced |
| 50 | [Continual Learning](continual_learning/continual_learning.md) | Stability-plasticity, task/domain/class-incremental, EWC/SI, LwF, replay (ER, DER++, iCaRL), A-GEM, class-IL bias correction, ACC/BWT/FWT and forgetting metrics, loss of plasticity | 7 - Advanced Topics | Advanced |

---

## Sub-Files Index

Forty-five deep-dive sub-files provide topic-level detail beyond what a single README can cover. Each follows the full 14-section template with a minimum of 15 interview Q&As.

### supervised_learning/ (4 sub-files)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [linear_models.md](supervised_learning/linear_models.md) | Linear and Logistic Regression | OLS, ridge, lasso, elastic net, logistic loss, sigmoid, softmax, multicollinearity |
| [support_vector_machines.md](supervised_learning/support_vector_machines.md) | SVMs and Kernel Methods | Margin maximization, kernel trick, RBF, polynomial, SVC vs SVR, soft margin |
| [decision_trees.md](supervised_learning/decision_trees.md) | Decision Trees | Gini impurity, information gain, pruning, CART, ID3, C4.5, overfitting |
| [bayesian_methods.md](supervised_learning/bayesian_methods.md) | Bayesian Methods | Naive Bayes, Bayesian networks, MAP estimation, conjugate priors, Gaussian processes |

### ensemble_methods/ (4 sub-files)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [random_forests.md](ensemble_methods/random_forests.md) | Random Forests | Bagging, feature subsampling, out-of-bag error, feature importance, bias-variance |
| [gradient_boosting.md](ensemble_methods/gradient_boosting.md) | Gradient Boosting Machines | Additive trees, MART, shrinkage, tree depth, loss functions, pseudo-residuals |
| [xgboost_lightgbm.md](ensemble_methods/xgboost_lightgbm.md) | XGBoost and LightGBM | Second-order gradients, GOSS, EFB, histogram-based splits, GPU training, hyperparameters |
| [stacking_and_blending.md](ensemble_methods/stacking_and_blending.md) | Stacking and Blending | Meta-learners, cross-val stacking, blending, model diversity, leakage prevention |

### computer_vision/ (7 sub-files)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [object_detection.md](computer_vision/object_detection.md) | Object Detection | YOLO, Faster R-CNN, SSD, anchor boxes, NMS, mAP, two-stage vs one-stage |
| [image_segmentation.md](computer_vision/image_segmentation.md) | Image Segmentation | Semantic vs instance vs panoptic, U-Net, Mask R-CNN, DeepLab, SAM |
| [vision_transformers.md](computer_vision/vision_transformers.md) | Vision Transformers | ViT, DeiT, Swin Transformer, patch embeddings, positional encodings, attention maps |
| [self_supervised_vision.md](computer_vision/self_supervised_vision.md) | Self-Supervised Vision | MAE, DINO, SimCLR for vision, contrastive pretraining, linear probing, fine-tuning |
| [open_vocabulary_and_vision_foundation.md](computer_vision/open_vocabulary_and_vision_foundation.md) | Open-Vocabulary Detection and Vision Foundation Models | Grounding DINO, OWL-ViT/OWLv2, CLIP text queries, DINOv2/DINOv3 backbones, naming classes at inference time |
| [video_understanding.md](computer_vision/video_understanding.md) | Video Understanding | 3D CNN, two-stream, SlowFast, TimeSformer, VideoMAE, temporal action localization, frame sampling |
| [three_d_vision_and_neural_rendering.md](computer_vision/three_d_vision_and_neural_rendering.md) | 3D Vision and Neural Rendering | Depth, PointNet, PointPillars, BEV (LSS, BEVFormer), NeRF, 3D Gaussian Splatting |

### recommender_systems/ (6 sub-files)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [collaborative_filtering.md](recommender_systems/collaborative_filtering.md) | Collaborative Filtering | User-based, item-based, matrix factorization, SVD++, ALS, implicit feedback |
| [deep_learning_recommenders.md](recommender_systems/deep_learning_recommenders.md) | Deep Learning Recommenders | Wide & Deep, DeepFM, DLRM, two-tower models, embedding tables, feature crosses |
| [retrieval_and_ranking.md](recommender_systems/retrieval_and_ranking.md) | Retrieval and Ranking | ANN retrieval, FAISS, ScaNN, pointwise/pairwise/listwise ranking, LambdaRank, LambdaMART |
| [content_and_hybrid.md](recommender_systems/content_and_hybrid.md) | Content-Based and Hybrid | TF-IDF features, item embeddings, hybrid architectures, cold-start, exploration-exploitation |
| [online_learning_and_bandits.md](recommender_systems/online_learning_and_bandits.md) | Online Learning and Bandits | Multi-armed bandits, epsilon-greedy, UCB, Thompson sampling, contextual bandits, LinUCB |
| [generative_recommenders.md](recommender_systems/generative_recommenders.md) | Generative Recommenders | Semantic IDs from RQ-VAE, TIGER, HSTU, OneRec, generating the next item instead of scoring a catalogue |

### natural_language_processing/ (11 sub-files)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [bert_and_pretrained_models.md](natural_language_processing/bert_and_pretrained_models.md) | BERT and Pre-trained Models | MLM, NSP, WordPiece, fine-tuning, RoBERTa, DeBERTa, ALBERT, DistilBERT, ModernBERT |
| [attention_and_seq2seq.md](natural_language_processing/attention_and_seq2seq.md) | Attention and Seq2Seq | Bahdanau, Luong attention, encoder-decoder transformers, beam search, nucleus sampling |
| [text_representation_and_retrieval.md](natural_language_processing/text_representation_and_retrieval.md) | Text Representation and Retrieval | BM25 derivation, inverted index, Sentence-BERT, FAISS, ColBERT, RRF hybrid search |
| [nlp_evaluation_and_metrics.md](natural_language_processing/nlp_evaluation_and_metrics.md) | NLP Evaluation and Metrics | BLEU, ROUGE, METEOR, BERTScore, entity-level F1, ECE, text augmentation |
| [tokenization_deep_dive.md](natural_language_processing/tokenization_deep_dive.md) | Tokenization Deep Dive | BPE, WordPiece, Unigram LM, SentencePiece, byte-level BPE, vocabulary sizing, fertility, train/inference parity |
| [word_embeddings.md](natural_language_processing/word_embeddings.md) | Word Embeddings | word2vec (skip-gram/CBOW/negative sampling), GloVe, fastText subword, analogies, embedding bias |
| [sequence_labeling_and_crf.md](natural_language_processing/sequence_labeling_and_crf.md) | Sequence Labeling and CRFs | HMM, MEMM (label bias), linear-chain CRF, Viterbi, forward-backward, BiLSTM-CRF, BIO tagging |
| [text_classification.md](natural_language_processing/text_classification.md) | Text Classification | Naive Bayes, logistic regression, linear SVM, fastText, TextCNN, multi-label, class imbalance |
| [topic_modeling.md](natural_language_processing/topic_modeling.md) | Topic Modeling | LSA, pLSA, LDA (Gibbs/variational), NMF, coherence metrics, BERTopic |
| [language_modeling.md](natural_language_processing/language_modeling.md) | Language Modeling | n-gram LMs, Kneser-Ney smoothing, backoff/interpolation, perplexity, neural LMs, transformer bridge |
| [syntactic_parsing.md](natural_language_processing/syntactic_parsing.md) | Syntactic Parsing | CFG/PCFG, CKY, dependency parsing (transition- and graph-based), Eisner, UAS/LAS |

### ml_system_design/ (6 sub-files)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [design_framework.md](ml_system_design/design_framework.md) | ML Design Framework | Problem framing, metric selection, data strategy, training/serving split, iterative rollout |
| [feature_store_design.md](ml_system_design/feature_store_design.md) | Feature Store Design | Online vs offline stores, point-in-time correctness, Feast, Tecton, freshness SLOs |
| [training_pipeline_design.md](ml_system_design/training_pipeline_design.md) | Training Pipeline Design | DAG orchestration, Airflow, Kubeflow, data versioning, reproducibility, resource scheduling |
| [ab_testing_for_ml.md](ml_system_design/ab_testing_for_ml.md) | A/B Testing for ML | Treatment/control design, minimum detectable effect, p-values, Bonferroni, interleaving |
| [latency_and_throughput_optimization.md](ml_system_design/latency_and_throughput_optimization.md) | Latency and Throughput Optimization | Batching strategies, caching predictions, model cascades, p99 vs p50, SLO budgeting |
| [classical_ml_vs_llm.md](ml_system_design/classical_ml_vs_llm.md) | Classical ML vs LLM | The build decision: when a classifier or GBDT beats an LLM, and when the LLM wins |

### unsupervised_learning/ (1 sub-file)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [gaussian_mixtures_and_em.md](unsupervised_learning/gaussian_mixtures_and_em.md) | Gaussian Mixtures and EM | GMM latent-variable model, EM derivation (ELBO/Jensen), responsibilities, covariance types, BIC/AIC, k-means as hard-EM limit |

### model_evaluation_and_selection/ (1 sub-file)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [automl_and_nas.md](model_evaluation_and_selection/automl_and_nas.md) | AutoML and NAS | AutoML frameworks, multi-fidelity HPO (Successive Halving/ASHA/Hyperband/BOHB), NAS (DARTS/ENAS/one-shot), hardware-aware search |

### active_learning_and_weak_supervision/ (1 sub-file)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [semi_supervised_learning.md](active_learning_and_weak_supervision/semi_supervised_learning.md) | Semi-Supervised Learning | SSL assumptions, pseudo-labeling, consistency regularization, FixMatch/MixMatch, label propagation, co-training, UDA |

### recurrent_neural_networks/ (1 sub-file)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [state_space_models.md](recurrent_neural_networks/state_space_models.md) | State Space Models | S4, Mamba selective scan, xLSTM, hybrid models such as Jamba |

### time_series_forecasting/ (1 sub-file)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [time_series_foundation_models.md](time_series_forecasting/time_series_foundation_models.md) | Time-Series Foundation Models | Chronos, TimesFM, Moirai, TimeGPT, zero-shot forecasting |

### reinforcement_learning/ (1 sub-file)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [offline_rl.md](reinforcement_learning/offline_rl.md) | Offline Reinforcement Learning | Learning from logged data, BCQ, CQL, IQL, Decision Transformer, off-policy evaluation |

### ml_interview_patterns/ (1 sub-file)

| File | Topic | Key Concepts |
|------|-------|-------------|
| [ml_interview_formats_and_rounds.md](ml_interview_patterns/ml_interview_formats_and_rounds.md) | ML Interview Formats and Rounds | ML coding from scratch, breadth round, ML design round, project deep dive, what each round measures |

### case_studies/cross_cutting/ (5 shared-primitive files)

Infrastructure patterns referenced by multiple case studies. Read just-in-time when a case study references the topic.

| File | Topic | Key Concepts | Referenced by |
|------|-------|-------------|--------------|
| [feature_store_and_point_in_time_correctness.md](case_studies/cross_cutting/feature_store_and_point_in_time_correctness.md) | Feature Store and PIT Correctness | Online/offline stores, PIT joins, training-serving skew detection, Feast, PSI/KS skew alerts | Churn, Credit Risk, ETA, Marketplace, QA |
| [model_calibration_and_thresholding.md](case_studies/cross_cutting/model_calibration_and_thresholding.md) | Model Calibration and Thresholding | Platt scaling, isotonic regression, ECE, reliability diagrams, cost-sensitive threshold optimization | Churn, Credit Risk, Fraud, Ads, NER, QA |
| [responsible_ai_fairness_and_explainability.md](case_studies/cross_cutting/responsible_ai_fairness_and_explainability.md) | Responsible AI, Fairness, and Explainability | Demographic parity, equalized odds, SHAP TreeExplainer, LIME, DiCE counterfactuals, GDPR Art. 22 | Credit Risk, Churn, Marketplace |
| [experimentation_and_online_evaluation.md](case_studies/cross_cutting/experimentation_and_online_evaluation.md) | Experimentation and Online Evaluation | OEC, guardrail/counter-metrics, CUPED, sequential testing (mSPRT), SRM detection, switchback | Churn, ETA, Marketplace, QA |
| [drift_monitoring_and_retraining.md](case_studies/cross_cutting/drift_monitoring_and_retraining.md) | Drift Monitoring and Retraining | Data/concept drift, PSI thresholds, champion/challenger, label latency, retraining triggers | Fraud, Churn, ETA, Marketplace, Semantic Search, NER, QA |

See [`case_studies/cross_cutting/cross_cutting.md`](case_studies/cross_cutting/cross_cutting.md) for the full index.

---

## Case Studies (30)

All case studies are in `case_studies/`. All 30 use the 11-section principal template (same format as LLM case studies); studies #1 to #10 moved to it from the old 12-section layout on 2026-11-25. See [`case_studies/case_studies.md`](case_studies/case_studies.md) for the full learning-path index with dependency map and interview prep shortcuts.

| # | Case Study | Core ML Concepts | Template | Link |
|---|-----------|-----------------|----------|------|
| 1 | Design a Recommendation Engine | Two-tower retrieval, ANN, ranking, A/B testing, feature store | Principal | [design_recommendation_engine](case_studies/design_recommendation_engine.md) |
| 2 | Design a Fraud Detection System | Supervised learning, class imbalance, real-time inference, concept drift, graph features | Principal | [design_fraud_detection](case_studies/design_fraud_detection.md) |
| 3 | Design a Search Ranking System | Learning to rank, query understanding, feature engineering, online evaluation, BM25 + ML blend | Principal | [design_search_ranking](case_studies/design_search_ranking.md) |
| 4 | Design an Image Classification Pipeline | CNN, transfer learning, data augmentation, distributed training, model registry, serving | Principal | [design_image_classification_pipeline](case_studies/design_image_classification_pipeline.md) |
| 5 | Design an Ads Click Prediction System | Logistic regression, GBDT, DLRM, sparse embeddings, calibration, low-latency serving | Principal | [design_ads_click_prediction](case_studies/design_ads_click_prediction.md) |
| 6 | Design an Anomaly Detection System | Unsupervised baselines, isolation forest, autoencoders, streaming detection, alerting | Principal | [design_anomaly_detection](case_studies/design_anomaly_detection.md) |
| 7 | Design a Demand Forecasting System | Time series, ARIMA, Prophet, LightGBM, hierarchical forecasting, uncertainty quantification | Principal | [design_demand_forecasting](case_studies/design_demand_forecasting.md) |
| 8 | Design a Content Feed Ranking System | Engagement prediction, multi-objective ranking, explore-exploit, position bias correction | Principal | [design_content_feed_ranking](case_studies/design_content_feed_ranking.md) |
| 9 | Design Autonomous Driving Perception | Multi-sensor fusion, object detection, BEV representation, safety constraints, latency budget | Principal | [design_autonomous_driving_perception](case_studies/design_autonomous_driving_perception.md) |
| 10 | Design an ML Platform | Feature store, training orchestration, model registry, serving infrastructure, experiment tracking | Principal | [design_ml_platform](case_studies/design_ml_platform.md) |
| 11 | Design a Churn Prediction System | Temporal CV, GBDT vs survival vs uplift, T-learner, calibration for budgeting, SHAP adverse-action | Principal | [design_churn_prediction](case_studies/design_churn_prediction.md) |
| 12 | Design a Credit Risk Scoring System | WOE/scorecard, monotonic constraints, reject inference, ECOA/FCRA adverse-action, fairness audit | Principal | [design_credit_risk_scoring](case_studies/design_credit_risk_scoring.md) |
| 13 | Design an ETA Prediction System | Quantile regression, cyclic geo features, real-time traffic pipeline, p90 coverage SLO | Principal | [design_eta_prediction](case_studies/design_eta_prediction.md) |
| 14 | Design a Marketplace Matching System | Demand/supply forecasting, LambdaRank scoring, Hungarian assignment, switchback experiments | Principal | [design_marketplace_matching](case_studies/design_marketplace_matching.md) |
| 15 | Design a Customer LTV Prediction System | BG/NBD vs LightGBM Cox, censored survival labels, cohort CV, P25/P75 intervals, bid optimization | Principal | [design_customer_ltv_prediction](case_studies/design_customer_ltv_prediction.md) |
| 16 | Design a Multi-Touch Attribution System | Markov removal effects, Shapley Monte Carlo, SUTVA violations, geo-holdout incrementality | Principal | [design_multi_touch_attribution](case_studies/design_multi_touch_attribution.md) |
| 17 | Design a Dynamic Pricing System | Demand elasticity estimation, constrained optimizer, contextual bandits, price war prevention | Principal | [design_dynamic_pricing](case_studies/design_dynamic_pricing.md) |
| 18 | Design an NLP Classification Pipeline | TF-IDF+LR → DistilBERT cascade, active learning, knowledge distillation, class imbalance | Principal | [design_nlp_classification_pipeline](case_studies/design_nlp_classification_pipeline.md) |
| 19 | Design a Real-Time Personalization System | Session encoder (GRU), two-tower + FAISS at 50k req/s, exploration/exploitation, cold-start | Principal | [design_real_time_personalization](case_studies/design_real_time_personalization.md) |
| 20 | Design a Semantic Search Engine | Bi-encoder (SBERT), FAISS IVF, RRF hybrid merge, cross-encoder reranking, hard negative mining, Matryoshka | Principal | [design_semantic_search_engine](case_studies/design_semantic_search_engine.md) |
| 21 | Design a Named Entity Recognition Pipeline | BERT-CRF, BIO tagging, span extraction, subword alignment, domain fine-tuning, active learning | Principal | [design_ner_pipeline](case_studies/design_ner_pipeline.md) |
| 22 | Design a Question Answering System | DPR dual-encoder, BERT-large extractive reader, SQuAD 2.0 null-score, multi-hop retrieval, hybrid RRF | Principal | [design_question_answering_system](case_studies/design_question_answering_system.md) |
| 23 | Design a Video Recommendation System | Two-tower candidate generation, watch-time-weighted logistic ranking, MMoE multitask, position/selection-bias tower, freshness | Principal | [design_video_recommendation](case_studies/design_video_recommendation.md) |
| 24 | Design a Harmful Content Detection System | Policy taxonomy, classifier cascade, per-policy cost-and-capacity thresholds, human-in-the-loop review queue, adversarial evasion | Principal | [design_harmful_content_detection](case_studies/design_harmful_content_detection.md) |
| 25 | Design a Document AI Extraction Service | Layout-aware extraction for accounts-payable invoices, per-vendor memory, LLM vs fine-tuned extractor | Principal | [design_document_ai_extraction](case_studies/design_document_ai_extraction.md) |
| 26 | Design a Company-Wide Experimentation Platform | Concurrent tests on shared traffic, assignment, guardrail metrics, cross-test interference | Principal | [design_experimentation_platform](case_studies/design_experimentation_platform.md) |
| 27 | Design an LLM + Classical Hybrid Support-Ticket Triage System | Distilled classifier for head categories, LLM for the long tail, routing between them | Principal | [design_llm_hybrid_support_triage](case_studies/design_llm_hybrid_support_triage.md) |
| 28 | Design a Notification Ranking System | Uplift-based send decisions, one dual variable for the harm price, per-user volume budgets, fatigue features, long-horizon holdouts | Principal | [design_notification_ranking](case_studies/design_notification_ranking.md) |
| 29 | Design People You May Know | Friends-of-friends with Adamic-Adar, personalized PageRank, GraphSAGE retrieval, reciprocity ranking P(send) x P(accept), privacy gate, network effects in A/B tests | Principal | [design_people_you_may_know](case_studies/design_people_you_may_know.md) |
| 30 | Design a Visual Search System | Detect and crop the query, metric learning across the catalog-photo gap, IVF-PQ with filters in the scan, one slot per product, re-embedding migration | Principal | [design_visual_search](case_studies/design_visual_search.md) |

---

## Recommended Learning Order

```
Phase 1 — Mathematical Foundations
  linear_algebra_and_calculus
  probability_and_statistics
  optimization_theory
  information_theory
        |
        v
Phase 2 — Classical ML
  supervised_learning  -->  [sub-files: linear_models, svms, decision_trees, bayesian_methods]
  ensemble_methods     -->  [sub-files: random_forests, gradient_boosting, xgboost_lightgbm, stacking]
  unsupervised_learning  -->  [sub-file: gaussian_mixtures_and_em]
  feature_engineering
  model_evaluation_and_selection  -->  [sub-file: automl_and_nas]
  imbalanced_data_and_leakage_traps
        |
        v
Phase 3 — Deep Learning Foundations
  neural_network_fundamentals
  convolutional_neural_networks
  recurrent_neural_networks  -->  [sub-file: state_space_models]
  training_deep_networks
  pytorch_deep_dive
  generative_models
        |
        v
Phase 4 — Domain Specializations
  computer_vision      -->  [sub-files: object_detection, image_segmentation, vision_transformers,
                             self_supervised_vision, open_vocabulary_and_vision_foundation,
                             video_understanding, three_d_vision_and_neural_rendering]
  natural_language_processing  -->  [sub-files: bert_and_pretrained_models, attention_and_seq2seq,
                               text_representation_and_retrieval, nlp_evaluation_and_metrics,
                               tokenization_deep_dive, word_embeddings, sequence_labeling_and_crf,
                               text_classification, topic_modeling, language_modeling, syntactic_parsing]
  recommender_systems  -->  [sub-files: collaborative_filtering, deep_learning_recommenders,
                             retrieval_and_ranking, content_and_hybrid, online_learning_and_bandits,
                             generative_recommenders]
  information_retrieval_and_search
  speech_and_audio_ml
  multi_task_and_multi_objective_learning
  time_series_forecasting  -->  [sub-file: time_series_foundation_models]
  anomaly_detection
  reinforcement_learning  -->  [sub-file: offline_rl]
        |
        v
Phase 5 — ML Systems & Infrastructure
  ml_system_design     -->  [sub-files: design_framework, feature_store_design, training_pipeline_design,
                             ab_testing_for_ml, latency_and_throughput_optimization, classical_ml_vs_llm]
  data_pipelines_and_processing
  distributed_training
  experiment_tracking_and_versioning
  mlflow_deep_dive
  gpu_and_hardware_optimization
  jax_and_xla
  active_learning_and_weak_supervision  -->  [sub-file: semi_supervised_learning]
        |
        v
Phase 6 — Production ML
  model_serving_and_inference
  model_compression_and_efficiency
  monitoring_and_drift_detection
  mlops_and_ci_cd
        |
        v
Phase 7 — Advanced Topics
  graph_neural_networks
  self_supervised_and_contrastive_learning
  meta_learning_and_few_shot
  transfer_learning_and_domain_adaptation
  continual_learning
  causal_inference_and_ml
  adversarial_ml_and_robustness
  privacy_preserving_ml
  interpretability_and_explainability
  fairness_and_responsible_ai
  uncertainty_quantification_and_conformal_prediction
        |
        v
Phase 8 — Interview Consolidation
  ml_interview_patterns  -->  [sub-file: ml_interview_formats_and_rounds]

[Cross-Cutting Reference — consult any phase]
  model_selection_and_algorithm_choice  ← "which algorithm, when & why"
  case_studies/cross_cutting/           ← feature store, calibration, fairness,
                                           experimentation, drift (read just-in-time)
```

For interview preparation specifically, the curated subset in the next section is what actually gets probed.

---

<!-- study-paths
     THE source of truth for this section's file inventory and study-tier membership.
     Every module, every file it owns (module page AND deep-dive sub-files), and every
     case study is listed here with the tiers it belongs to; `-` means Full path only.
     Content files carry NO structural metadata -- a deep dive holds its topic, nothing
     else. Order is never declared here: it comes from STUDY_ORDER in game/app.js.
     The tier TABLES lower in this file are generated from this block by
     `python3 game/extract.py --write-paths`. A file on disk that is missing from this
     block, or listed here and absent from disk, FAILS `extract.py --strict`.
     A column-0 `@id  Label` line starts an area. Each module below it is in that area.
     A case study line can end with `@id` or `@id1,id2`. A case study with no tag is in every area.
@math  Math foundations
linear_algebra_and_calculus
  linear_algebra_and_calculus.md  -
probability_and_statistics
  probability_and_statistics.md  senior
optimization_theory
  optimization_theory.md  senior
information_theory
  information_theory.md  senior
@classical  Classical ML
supervised_learning
  supervised_learning.md      senior
  linear_models.md            senior
  decision_trees.md           senior
  bayesian_methods.md         -
  support_vector_machines.md  -
ensemble_methods
  ensemble_methods.md       senior
  random_forests.md         senior
  gradient_boosting.md      senior
  xgboost_lightgbm.md       senior
  stacking_and_blending.md  -
unsupervised_learning
  unsupervised_learning.md     senior
  gaussian_mixtures_and_em.md  -
feature_engineering
  feature_engineering.md  senior
model_evaluation_and_selection
  model_evaluation_and_selection.md  senior
  automl_and_nas.md                  -
imbalanced_data_and_leakage_traps
  imbalanced_data_and_leakage_traps.md  senior, principal
@deep  Deep learning
neural_network_fundamentals
  neural_network_fundamentals.md  senior
convolutional_neural_networks
  convolutional_neural_networks.md  senior
recurrent_neural_networks
  recurrent_neural_networks.md  -
  state_space_models.md  -
training_deep_networks
  training_deep_networks.md  senior
pytorch_deep_dive
  pytorch_deep_dive.md  senior, principal
generative_models
  generative_models.md  -
@domains  Domain specializations
computer_vision
  computer_vision.md         -
  image_segmentation.md      -
  object_detection.md        -
  self_supervised_vision.md  -
  vision_transformers.md     -
  open_vocabulary_and_vision_foundation.md  -
  video_understanding.md  -
  three_d_vision_and_neural_rendering.md  -
natural_language_processing
  natural_language_processing.md        senior
  text_classification.md                senior
  bert_and_pretrained_models.md         senior
  attention_and_seq2seq.md              -
  language_modeling.md                  -
  nlp_evaluation_and_metrics.md         -
  sequence_labeling_and_crf.md          -
  syntactic_parsing.md                  -
  text_representation_and_retrieval.md  -
  tokenization_deep_dive.md             -
  topic_modeling.md                     -
  word_embeddings.md                    -
recommender_systems
  recommender_systems.md          senior, principal
  collaborative_filtering.md      senior
  retrieval_and_ranking.md        senior, principal
  deep_learning_recommenders.md   senior
  online_learning_and_bandits.md  principal
  content_and_hybrid.md           -
  generative_recommenders.md  senior
information_retrieval_and_search
  information_retrieval_and_search.md  senior
speech_and_audio_ml
  speech_and_audio_ml.md  -
multi_task_and_multi_objective_learning
  multi_task_and_multi_objective_learning.md  principal
time_series_forecasting
  time_series_forecasting.md  senior
  time_series_foundation_models.md  senior
anomaly_detection
  anomaly_detection.md  -
reinforcement_learning
  reinforcement_learning.md  -
  offline_rl.md  -
@systems  ML systems
ml_system_design
  ml_system_design.md                     senior, principal
  design_framework.md                     senior, principal
  feature_store_design.md                 senior, principal
  training_pipeline_design.md             senior
  ab_testing_for_ml.md                    senior, principal
  latency_and_throughput_optimization.md  senior
  classical_ml_vs_llm.md                  principal
data_pipelines_and_processing
  data_pipelines_and_processing.md  senior
distributed_training
  distributed_training.md  senior
experiment_tracking_and_versioning
  experiment_tracking_and_versioning.md  senior
mlflow_deep_dive
  mlflow_deep_dive.md  senior
gpu_and_hardware_optimization
  gpu_and_hardware_optimization.md  -
jax_and_xla
  jax_and_xla.md  senior
active_learning_and_weak_supervision
  active_learning_and_weak_supervision.md  principal
  semi_supervised_learning.md              -
@production  Production ML
model_serving_and_inference
  model_serving_and_inference.md  senior
model_compression_and_efficiency
  model_compression_and_efficiency.md  senior
monitoring_and_drift_detection
  monitoring_and_drift_detection.md  senior, principal
mlops_and_ci_cd
  mlops_and_ci_cd.md  senior, principal
@advanced  Advanced topics
graph_neural_networks
  graph_neural_networks.md  -
self_supervised_and_contrastive_learning
  self_supervised_and_contrastive_learning.md  -
meta_learning_and_few_shot
  meta_learning_and_few_shot.md  -
transfer_learning_and_domain_adaptation
  transfer_learning_and_domain_adaptation.md  senior, principal
continual_learning
  continual_learning.md  senior, principal
causal_inference_and_ml
  causal_inference_and_ml.md  principal
adversarial_ml_and_robustness
  adversarial_ml_and_robustness.md  principal
privacy_preserving_ml
  privacy_preserving_ml.md  principal
interpretability_and_explainability
  interpretability_and_explainability.md  senior, principal
fairness_and_responsible_ai
  fairness_and_responsible_ai.md  principal
uncertainty_quantification_and_conformal_prediction
  uncertainty_quantification_and_conformal_prediction.md  principal
@interview  Interview prep
ml_interview_patterns
  ml_interview_patterns.md  senior, principal
  ml_interview_formats_and_rounds.md  senior, principal
model_selection_and_algorithm_choice
  model_selection_and_algorithm_choice.md  principal
case_studies
  design_churn_prediction.md               senior @classical
  design_image_classification_pipeline.md  senior @domains
  design_search_ranking.md                 senior @domains
  design_recommendation_engine.md          senior @domains
  design_real_time_personalization.md      senior @domains
  design_ads_click_prediction.md           senior
  design_eta_prediction.md                 senior
  design_demand_forecasting.md             senior @domains
  design_fraud_detection.md                senior
  design_nlp_classification_pipeline.md    senior @domains
  design_semantic_search_engine.md         senior @domains
  design_ml_platform.md                    senior, principal @systems
  design_credit_risk_scoring.md            principal @classical
  design_customer_ltv_prediction.md        principal
  design_content_feed_ranking.md           principal @domains
  design_video_recommendation.md           principal @domains
  design_marketplace_matching.md           principal
  design_harmful_content_detection.md      principal
  design_autonomous_driving_perception.md  principal @domains
  design_multi_touch_attribution.md        principal
  design_dynamic_pricing.md                principal
  design_anomaly_detection.md              - @domains
  design_ner_pipeline.md                   - @domains
  design_question_answering_system.md      - @domains
  design_llm_hybrid_support_triage.md  principal
  design_experimentation_platform.md  principal
  design_document_ai_extraction.md  senior, principal
  design_notification_ranking.md  principal
  design_people_you_may_know.md  principal
  design_visual_search.md  senior @domains
-->
## Learning Paths

This section is exhaustive by design: 50 modules from the math spine to production ML and the research frontier. That is the right depth for a reference and the wrong shape for someone two weeks from an interview. So there are **two ways through it**; the browser learning game's **Study** view surfaces both as a **Full / Interview** toggle (Full is the default).

### Full Path (50 modules)

The complete curriculum in the order above — see [Recommended Learning Order](#recommended-learning-order). Use it for genuine mastery: the math foundations, every domain (CV, time series, RL, GNNs), the advanced-research row (causal, SSL, privacy, adversarial, conformal), and every infrastructure deep-dive. Nothing is dropped.

<!-- study-path-table senior -->
### Senior Path (31 modules)

| # | Module | Files |
|---|--------|-------|
| 2 | [probability_and_statistics](probability_and_statistics/probability_and_statistics.md) | module page only |
| 3 | [optimization_theory](optimization_theory/optimization_theory.md) | module page only |
| 4 | [information_theory](information_theory/information_theory.md) | module page only |
| 5 | [supervised_learning](supervised_learning/supervised_learning.md) | 3 files |
| 6 | [ensemble_methods](ensemble_methods/ensemble_methods.md) | 4 files |
| 7 | [unsupervised_learning](unsupervised_learning/unsupervised_learning.md) | module page only |
| 8 | [feature_engineering](feature_engineering/feature_engineering.md) | module page only |
| 9 | [model_evaluation_and_selection](model_evaluation_and_selection/model_evaluation_and_selection.md) | module page only |
| 10 | [imbalanced_data_and_leakage_traps](imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) | module page only |
| 11 | [neural_network_fundamentals](neural_network_fundamentals/neural_network_fundamentals.md) | module page only |
| 12 | [convolutional_neural_networks](convolutional_neural_networks/convolutional_neural_networks.md) | module page only |
| 14 | [training_deep_networks](training_deep_networks/training_deep_networks.md) | module page only |
| 15 | [pytorch_deep_dive](pytorch_deep_dive/pytorch_deep_dive.md) | module page only |
| 18 | [natural_language_processing](natural_language_processing/natural_language_processing.md) | 3 files |
| 19 | [recommender_systems](recommender_systems/recommender_systems.md) | 5 files |
| 20 | [information_retrieval_and_search](information_retrieval_and_search/information_retrieval_and_search.md) | module page only |
| 23 | [time_series_forecasting](time_series_forecasting/time_series_forecasting.md) | 2 files |
| 26 | [ml_system_design](ml_system_design/ml_system_design.md) | 6 files |
| 27 | [data_pipelines_and_processing](data_pipelines_and_processing/data_pipelines_and_processing.md) | module page only |
| 28 | [distributed_training](distributed_training/distributed_training.md) | module page only |
| 29 | [experiment_tracking_and_versioning](experiment_tracking_and_versioning/experiment_tracking_and_versioning.md) | module page only |
| 30 | [mlflow_deep_dive](mlflow_deep_dive/mlflow_deep_dive.md) | module page only |
| 32 | [jax_and_xla](jax_and_xla/jax_and_xla.md) | module page only |
| 34 | [model_serving_and_inference](model_serving_and_inference/model_serving_and_inference.md) | module page only |
| 35 | [model_compression_and_efficiency](model_compression_and_efficiency/model_compression_and_efficiency.md) | module page only |
| 36 | [monitoring_and_drift_detection](monitoring_and_drift_detection/monitoring_and_drift_detection.md) | module page only |
| 37 | [mlops_and_ci_cd](mlops_and_ci_cd/mlops_and_ci_cd.md) | module page only |
| 41 | [transfer_learning_and_domain_adaptation](transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) | module page only |
| 42 | [continual_learning](continual_learning/continual_learning.md) | module page only |
| 46 | [interpretability_and_explainability](interpretability_and_explainability/interpretability_and_explainability.md) | module page only |
| 49 | [ml_interview_patterns](ml_interview_patterns/ml_interview_patterns.md) | 2 files |

**Not in this path** (19 of 50): `linear_algebra_and_calculus`, `recurrent_neural_networks`, `generative_models`, `computer_vision`, `speech_and_audio_ml`, `multi_task_and_multi_objective_learning`, `anomaly_detection`, `reinforcement_learning`, `gpu_and_hardware_optimization`, `active_learning_and_weak_supervision`, `graph_neural_networks`, `self_supervised_and_contrastive_learning`, `meta_learning_and_few_shot`, `causal_inference_and_ml`, `adversarial_ml_and_robustness`, `privacy_preserving_ml`, `fairness_and_responsible_ai`, `uncertainty_quantification_and_conformal_prediction`, `model_selection_and_algorithm_choice`
<!-- /study-path-table -->

A ruthless cut to what a **senior ML / MLE interview** actually probes, anchored on the phases this section already flags as highest-yield (classical ML, ML system design, production ML, interview consolidation). Same learning order, a strict subset of the Full Path. Each group below says why it earns senior time.

| Phase | Why it's tested |
|-------|-----------------|
| Foundations | Bias-variance, MLE/MAP, "derive gradient descent", cross-entropy/KL — the math you actually reason about aloud |
| Classical ML | XGBoost, regularization, PCA/k-means, ROC-vs-PR, and the leakage/imbalance gotchas in almost every screen |
| Deep Learning | Backprop by hand, conv arithmetic, LSTM gating, dropout/batch-norm/vanishing-gradient fixes |
| Applied | Classical NLP + embeddings and recsys/ranking — the two most common "design an ML feature" prompts |
| ML Systems | The dominant senior format: the 6-step design framework, feature/training pipelines, reproducibility |
| Production | Latency/batching, quantization/distillation, drift + retraining triggers — what separates senior from mid |
| Explainability | SHAP/LIME and "why did the model predict this" — near-universal at senior and in regulated domains |
| Consolidation | The design framework, anti-patterns, and the "which algorithm, when & why" matrix — final review |

<!-- study-path-table principal -->
### Principal Path (18 modules)

| # | Module | Files |
|---|--------|-------|
| 10 | [imbalanced_data_and_leakage_traps](imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) | module page only |
| 15 | [pytorch_deep_dive](pytorch_deep_dive/pytorch_deep_dive.md) | module page only |
| 19 | [recommender_systems](recommender_systems/recommender_systems.md) | 3 files |
| 22 | [multi_task_and_multi_objective_learning](multi_task_and_multi_objective_learning/multi_task_and_multi_objective_learning.md) | module page only |
| 26 | [ml_system_design](ml_system_design/ml_system_design.md) | 5 files |
| 33 | [active_learning_and_weak_supervision](active_learning_and_weak_supervision/active_learning_and_weak_supervision.md) | module page only |
| 36 | [monitoring_and_drift_detection](monitoring_and_drift_detection/monitoring_and_drift_detection.md) | module page only |
| 37 | [mlops_and_ci_cd](mlops_and_ci_cd/mlops_and_ci_cd.md) | module page only |
| 41 | [transfer_learning_and_domain_adaptation](transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) | module page only |
| 42 | [continual_learning](continual_learning/continual_learning.md) | module page only |
| 43 | [causal_inference_and_ml](causal_inference_and_ml/causal_inference_and_ml.md) | module page only |
| 44 | [adversarial_ml_and_robustness](adversarial_ml_and_robustness/adversarial_ml_and_robustness.md) | module page only |
| 45 | [privacy_preserving_ml](privacy_preserving_ml/privacy_preserving_ml.md) | module page only |
| 46 | [interpretability_and_explainability](interpretability_and_explainability/interpretability_and_explainability.md) | module page only |
| 47 | [fairness_and_responsible_ai](fairness_and_responsible_ai/fairness_and_responsible_ai.md) | module page only |
| 48 | [uncertainty_quantification_and_conformal_prediction](uncertainty_quantification_and_conformal_prediction/uncertainty_quantification_and_conformal_prediction.md) | module page only |
| 49 | [ml_interview_patterns](ml_interview_patterns/ml_interview_patterns.md) | 2 files |
| 50 | [model_selection_and_algorithm_choice](model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md) | module page only |

**Not in this path** (32 of 50): `linear_algebra_and_calculus`, `probability_and_statistics`, `optimization_theory`, `information_theory`, `supervised_learning`, `ensemble_methods`, `unsupervised_learning`, `feature_engineering`, `model_evaluation_and_selection`, `neural_network_fundamentals`, `convolutional_neural_networks`, `recurrent_neural_networks`, `training_deep_networks`, `generative_models`, `computer_vision`, `natural_language_processing`, `information_retrieval_and_search`, `speech_and_audio_ml`, `time_series_forecasting`, `anomaly_detection`, `reinforcement_learning`, `data_pipelines_and_processing`, `distributed_training`, `experiment_tracking_and_versioning`, `mlflow_deep_dive`, `gpu_and_hardware_optimization`, `jax_and_xla`, `model_serving_and_inference`, `model_compression_and_efficiency`, `graph_neural_networks`, `self_supervised_and_contrastive_learning`, `meta_learning_and_few_shot`
<!-- /study-path-table -->

A different cut, not senior-plus-extras. The Principal Path probes what a staff ML engineer is accountable for beyond a model: problem framing, measurement that survives contact with a business, and the consequences of shipping a wrong prediction. Roughly half of it is material the Senior Path never covers, and it is usually the smaller list -- depth of judgment, not depth of syllabus.

---

## Knowledge-Question Map

The highest-frequency ML *knowledge* questions mapped to the file that answers them. For *system design* ("design X") questions, use the interview-prep shortcuts in [case_studies/case_studies.md](case_studies/case_studies.md).

| Interview question | Where the answer lives |
|--------------------|------------------------|
| Explain the bias-variance tradeoff and how it guides model choice. | [Model Evaluation & Selection](model_evaluation_and_selection/model_evaluation_and_selection.md) |
| Why can 99% accuracy be useless? PR-AUC vs ROC-AUC under imbalance? | [Imbalanced Data & Leakage Traps](imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) |
| What is data leakage and how do you prevent it (target/temporal/group)? | [Imbalanced Data & Leakage Traps](imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) |
| Derive gradient descent. SGD vs Adam vs AdamW — when each? | [Optimization Theory](optimization_theory/optimization_theory.md) |
| L1 vs L2 regularization — what does each do geometrically? | [Supervised Learning](supervised_learning/supervised_learning.md) |
| How does gradient boosting work? Bagging vs boosting. | [Ensemble Methods](ensemble_methods/ensemble_methods.md) |
| Walk through backpropagation for a 2-layer network. | [Neural Network Fundamentals](neural_network_fundamentals/neural_network_fundamentals.md) |
| Why convolutions and pooling? Parameter sharing intuition. | [Convolutional Neural Networks](convolutional_neural_networks/convolutional_neural_networks.md) |
| What causes vanishing gradients, and how do LSTM/GRU gates fix it? | [Recurrent Neural Networks](recurrent_neural_networks/recurrent_neural_networks.md) |
| What do dropout and batch norm actually do, and why? | [Training Deep Networks](training_deep_networks/training_deep_networks.md) |
| Define cross-entropy and KL divergence; how are they related? | [Information Theory](information_theory/information_theory.md) |
| Precision/recall/F1 — which to optimize for which problem? | [Model Evaluation & Selection](model_evaluation_and_selection/model_evaluation_and_selection.md) |
| k-fold vs time-series vs group CV — when does each matter? | [Model Evaluation & Selection](model_evaluation_and_selection/model_evaluation_and_selection.md), [Imbalanced Data & Leakage Traps](imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) |
| How does target encoding leak, and how do you do it safely? | [Feature Engineering](feature_engineering/feature_engineering.md) |
| Collaborative vs content-based filtering; the cold-start problem. | [Recommender Systems](recommender_systems/recommender_systems.md) |
| Design a retrieval + ranking recommender (two-tower). | [Recommender Systems](recommender_systems/recommender_systems.md), [ML System Design](ml_system_design/ml_system_design.md) |
| Walk me through designing an ML system end to end. | [ML System Design](ml_system_design/ml_system_design.md), [ML Interview Patterns](ml_interview_patterns/ml_interview_patterns.md) |
| A/B testing for ML — offline vs online metrics, guardrails. | [ML System Design](ml_system_design/ml_system_design.md) |
| Data drift vs concept drift — how do you detect each (PSI/KS)? | [Monitoring & Drift Detection](monitoring_and_drift_detection/monitoring_and_drift_detection.md) |
| Fine-tune vs freeze a pretrained model; what do you do once the target domain shifts (covariate vs label vs concept shift)? | [Transfer Learning & Domain Adaptation](transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) |
| Quantization vs pruning vs distillation — tradeoffs. | [Model Compression & Efficiency](model_compression_and_efficiency/model_compression_and_efficiency.md) |
| SHAP vs LIME; global vs local explanations. | [Interpretability & Explainability](interpretability_and_explainability/interpretability_and_explainability.md) |
| Which algorithm would you pick for problem X, and why? | [Model Selection & Algorithm Choice](model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md) |

---

## Study Plan

A 6-week plan over the Senior Path. Each week pairs modules with one case study to rehearse the "design X" format.

| Week | Focus | Modules | Case study |
|------|-------|---------|------------|
| 1 | Math + Classical ML I | Probability & Statistics, Optimization Theory, Information Theory, Supervised Learning | skim [Churn Prediction](case_studies/design_churn_prediction.md) |
| 2 | Classical ML II + traps | Ensemble Methods, Unsupervised Learning, Feature Engineering, Model Evaluation & Selection, Imbalanced Data & Leakage Traps | [Fraud Detection](case_studies/design_fraud_detection.md) (imbalance + leakage) |
| 3 | Deep Learning | Neural Network Fundamentals, Convolutional Neural Networks, Recurrent Neural Networks, Training Deep Networks | [Image Classification Pipeline](case_studies/design_image_classification_pipeline.md) |
| 4 | Applied ML | Natural Language Processing, Recommender Systems | [Recommendation Engine](case_studies/design_recommendation_engine.md), [Search Ranking](case_studies/design_search_ranking.md) |
| 5 | ML Systems + Production | ML System Design, Data Pipelines & Processing, Experiment Tracking & Versioning, Model Serving & Inference, Model Compression & Efficiency, Monitoring & Drift Detection, MLOps & CI/CD | [ML Platform](case_studies/design_ml_platform.md) |
| 6 | Explainability + drills | Interpretability & Explainability, ML Interview Patterns, Model Selection & Algorithm Choice | 3-4 principal case studies via the [interview shortcuts](case_studies/case_studies.md) |

---

## Non-Overlap with LLM Section

The LLM section (`llm/`) covers a separate but complementary body of knowledge. The table below clarifies which section owns each overlapping area.

| Topic Area | ML Section Coverage | LLM Section Coverage |
|-----------|--------------------|--------------------|
| Neural networks | Fundamentals, backprop, CNNs, RNNs, training dynamics | Transformers, self-attention, scaling laws (see `llm/foundations_and_architecture/`) |
| Embeddings | Word2Vec, GloVe, learned embeddings for tabular/vision | Sentence embeddings, contextual embeddings, MTEB benchmarks (see `llm/embeddings_and_similarity_search/`) |
| Quantization | INT8/FP16/INT4 for classical and vision models, ONNX | GPTQ, AWQ, GGUF, LLM-specific quantization (see `llm/optimization_and_quantization/`) |
| Distributed training | Data parallelism, AllReduce, PyTorch DDP, Horovod | Tensor/pipeline parallelism, ZeRO, FSDP at LLM scale (see `llm/training_infrastructure/`) |
| Model serving | Triton, BentoML, REST/gRPC, latency budgets | vLLM, TensorRT-LLM, PagedAttention, KV cache (see `llm/inference_engines/`) |
| Monitoring | Data drift, PSI, concept drift, model degradation | Hallucination monitoring, output quality, LLM-specific observability (see `llm/llm_observability_and_monitoring/`) |
| Generative models | VAEs, GANs, diffusion model foundations | Stable Diffusion architecture, multimodal LLMs, image generation at scale (see `llm/multimodal_models/`) |
| Recommender systems | Full recommender system design (this section) | LLM-augmented recommendations, conversational recommenders — not covered separately in LLM section |
| NLP | Classical NLP pipelines, feature-based text ML | Modern LLM-based NLP, fine-tuning, RAG, agents (LLM section comprehensively) |
| Fine-tuning | Transfer learning principles, domain adaptation basics | LoRA, QLoRA, RLHF, instruction tuning, DPO (see `llm/fine_tuning/`, `llm/alignment_and_rlhf/`) |
| Reinforcement learning | RL fundamentals (MDP, Q-learning, PPO, policy gradients) | RLHF specifically for LLM alignment (see `llm/alignment_and_rlhf/`) |
| A/B testing | Statistical design, significance, interleaving for ML systems | Not covered separately in LLM section |
| Causal inference | Uplift modeling, propensity scores, DAGs | Not covered in LLM section |

---

## Cross-References

Key links to related LLM section modules where a concept is covered in greater depth for the LLM context:

- Transformer architecture and self-attention: [`llm/foundations_and_architecture/foundations_and_architecture.md`](../llm/foundations_and_architecture/foundations_and_architecture.md)
- Tokenization and vocabulary design: [`llm/tokenization_and_embeddings/tokenization_and_embeddings.md`](../llm/tokenization_and_embeddings/tokenization_and_embeddings.md)
- Sentence embeddings and ANN search: [`llm/embeddings_and_similarity_search/embeddings_and_similarity_search.md`](../llm/embeddings_and_similarity_search/embeddings_and_similarity_search.md)
- Fine-tuning (LoRA, QLoRA, PEFT): [`llm/fine_tuning/fine_tuning.md`](../llm/fine_tuning/fine_tuning.md)
- RLHF and alignment: [`llm/alignment_and_rlhf/alignment_and_rlhf.md`](../llm/alignment_and_rlhf/alignment_and_rlhf.md)
- RAG fundamentals: [`llm/rag_fundamentals/rag_fundamentals.md`](../llm/rag_fundamentals/rag_fundamentals.md)
- LLM inference engines: [`llm/inference_engines/inference_engines.md`](../llm/inference_engines/inference_engines.md)
- LLM-scale distributed training: [`llm/training_infrastructure/training_infrastructure.md`](../llm/training_infrastructure/training_infrastructure.md)
- LLM quantization and optimization: [`llm/optimization_and_quantization/optimization_and_quantization.md`](../llm/optimization_and_quantization/optimization_and_quantization.md)
- LLM observability and monitoring: [`llm/llm_observability_and_monitoring/llm_observability_and_monitoring.md`](../llm/llm_observability_and_monitoring/llm_observability_and_monitoring.md)
- Multimodal models and diffusion: [`llm/multimodal_models/multimodal_models.md`](../llm/multimodal_models/multimodal_models.md)
- Evaluation and benchmarks: [`llm/evaluation_and_benchmarks/evaluation_and_benchmarks.md`](../llm/evaluation_and_benchmarks/evaluation_and_benchmarks.md)
