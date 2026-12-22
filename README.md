# System Design Master Repository

A comprehensive, one-stop repository for learning **Low-Level Design (LLD)**, **High-Level Design (HLD)**, **Large Language Models (LLM)**, **Machine Learning (ML)**, **MLOps & ML Infra**, **Java**, **Spring**, **Python**, **FastAPI**, **Go**, **Rust**, **TypeScript**, **Frontend Platform**, **React**, **Backend Engineering**, **Database Engineering**, **Fintech (Payments, Ledgers & Trading)**, **DevOps / Cloud / Platform Engineering**, **Technologies (per-tool deep dives)**, **CS Fundamentals**, and **Soft Skills & Leadership** — with practical examples, real-world scenarios, and interview preparation material.

---

## Learn it daily — LORA, the `game/` section

Reading over a thousand files is not the hard part; showing up every day is. **LORA: Learn Often, Recall Always** (by Rutik; the **[Daily Learning Game](https://rppol.github.io/system-design/src/main/java/com/rutik/systemdesign/game)**) turns this repo's interview Q&As, over 22,000 of them (every module page and its deep-dive sub-files; case studies feed only a separate reader quiz), into a one-click, 5-minute multiple-choice blitz with streaks, XP, and per-section mastery. Pick the coach's suggested topic or choose a section and drill specific sub-topics; skip hard questions to have them taught back at the end. An in-app coach picks the day's topic, and spaced-repetition reviews protect what you already learned. It also ships as a fully-offline sideloadable Android APK: every push to `main` triggers a signed CI build, newest push wins; one tap below downloads the latest build directly (see [`android/README.md`](android/README.md) for install notes).

[![Download the Android APK](https://img.shields.io/badge/Download-Android%20APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/rppol/system-design/releases/latest/download/systemdesign-daily.apk) [![Latest build](https://img.shields.io/github/v/release/rppol/system-design?style=for-the-badge&label=Latest&color=1f6feb)](https://github.com/rppol/system-design/releases/latest)

```bash
bash scripts/build_banks.sh        # generate the question banks and graphs (python3 stdlib only)
python3 -m http.server 8901        # from the repo ROOT
# open http://localhost:8901/src/main/java/com/rutik/systemdesign/game/index.html
```

See [`game/README.md`](src/main/java/com/rutik/systemdesign/game/README.md) for the architecture, feature inventory, and authoring contract.

---

## Repository Structure

### LLD (Low-Level Design) - Design Patterns

#### Creational Patterns
Patterns that deal with object creation mechanisms, trying to create objects in a manner suitable to the situation.

| Pattern | Description | Complexity |
|---------|-------------|------------|
| [Singleton](src/main/java/com/rutik/systemdesign/lld/creational/singleton/singleton.md) | Ensures a class has only one instance | Simple |
| [Factory Method](src/main/java/com/rutik/systemdesign/lld/creational/factory_method/factory_method.md) | Defines an interface for creating objects, letting subclasses decide | Medium |
| [Abstract Factory](src/main/java/com/rutik/systemdesign/lld/creational/abstract_factory/abstract_factory.md) | Creates families of related objects without specifying concrete classes | Complex |
| [Builder](src/main/java/com/rutik/systemdesign/lld/creational/builder/builder.md) | Constructs complex objects step by step | Medium |
| [Prototype](src/main/java/com/rutik/systemdesign/lld/creational/prototype/prototype.md) | Creates new objects by cloning existing ones | Medium |

#### Structural Patterns
Patterns that deal with object composition, creating relationships between objects to form larger structures.

| Pattern | Description | Complexity |
|---------|-------------|------------|
| [Adapter](src/main/java/com/rutik/systemdesign/lld/structural/adapter/adapter.md) | Allows incompatible interfaces to work together | Simple |
| [Bridge](src/main/java/com/rutik/systemdesign/lld/structural/bridge/bridge.md) | Separates abstraction from implementation | Complex |
| [Composite](src/main/java/com/rutik/systemdesign/lld/structural/composite/composite.md) | Composes objects into tree structures | Medium |
| [Decorator](src/main/java/com/rutik/systemdesign/lld/structural/decorator/decorator.md) | Adds behavior to objects dynamically | Medium |
| [Facade](src/main/java/com/rutik/systemdesign/lld/structural/facade/facade.md) | Provides a simplified interface to a complex subsystem | Simple |
| [Flyweight](src/main/java/com/rutik/systemdesign/lld/structural/flyweight/flyweight.md) | Shares common state between multiple objects | Complex |
| [Proxy](src/main/java/com/rutik/systemdesign/lld/structural/proxy/proxy.md) | Provides a surrogate or placeholder for another object | Medium |

#### Behavioral Patterns
Patterns that deal with communication between objects, defining how objects interact and distribute responsibility.

| Pattern | Description | Complexity |
|---------|-------------|------------|
| [Chain of Responsibility](src/main/java/com/rutik/systemdesign/lld/behavioral/chain_of_responsibility/chain_of_responsibility.md) | Passes requests along a chain of handlers | Medium |
| [Command](src/main/java/com/rutik/systemdesign/lld/behavioral/command/command.md) | Encapsulates a request as an object | Medium |
| [Iterator](src/main/java/com/rutik/systemdesign/lld/behavioral/iterator/iterator.md) | Provides sequential access to collection elements | Simple |
| [Mediator](src/main/java/com/rutik/systemdesign/lld/behavioral/mediator/mediator.md) | Reduces chaotic dependencies between objects | Complex |
| [Memento](src/main/java/com/rutik/systemdesign/lld/behavioral/memento/memento.md) | Captures and restores an object's state | Medium |
| [Observer](src/main/java/com/rutik/systemdesign/lld/behavioral/observer/observer.md) | Defines a subscription mechanism to notify objects | Medium |
| [State](src/main/java/com/rutik/systemdesign/lld/behavioral/state/state.md) | Alters object behavior when its state changes | Complex |
| [Strategy](src/main/java/com/rutik/systemdesign/lld/behavioral/strategy/strategy.md) | Defines a family of interchangeable algorithms | Simple |
| [Template Method](src/main/java/com/rutik/systemdesign/lld/behavioral/template_method/template_method.md) | Defines the skeleton of an algorithm | Medium |
| [Visitor](src/main/java/com/rutik/systemdesign/lld/behavioral/visitor/visitor.md) | Separates algorithms from object structures | Complex |
| [Interpreter](src/main/java/com/rutik/systemdesign/lld/behavioral/interpreter/interpreter.md) | Defines a grammar and interprets sentences | Complex |

#### Extras
| Section | Description |
|---------|-------------|
| [SOLID Principles](src/main/java/com/rutik/systemdesign/lld/solid_principles/solid_principles.md) | The 5 foundational principles of OOP |
| [Dependency Injection and Testability](src/main/java/com/rutik/systemdesign/lld/dependency_injection_and_testability/dependency_injection_and_testability.md) | Constructor injection, seams, test doubles, and designing for substitution without a framework |
| [Anti-Patterns](src/main/java/com/rutik/systemdesign/lld/anti_patterns/anti_patterns.md) | Common design mistakes and how to avoid them |
| [Refactoring](src/main/java/com/rutik/systemdesign/lld/refactoring/refactoring.md) | Code smells, the refactoring catalogue, and changing a design safely under test |
| [Pattern Comparisons](src/main/java/com/rutik/systemdesign/lld/pattern_comparisons/pattern_comparisons.md) | Head-to-head comparisons of similar patterns |
| [Design Principles](src/main/java/com/rutik/systemdesign/lld/design_principles/design_principles.md) | DRY, KISS, YAGNI, Law of Demeter, Composition over Inheritance, Program to Interface, GRASP, principles beyond SOLID (Tell-Don't-Ask, CQS, Fail-Fast, Parse Don't Validate) |
| [OOP and UML Foundations](src/main/java/com/rutik/systemdesign/lld/oop_and_uml_foundations/oop_and_uml_foundations.md) | Encapsulation, composition vs inheritance, and reading/writing the UML an interview actually uses |
| [Architecture Patterns](src/main/java/com/rutik/systemdesign/lld/architecture_patterns/architecture_patterns.md) | Layered, hexagonal (ports and adapters), clean and onion architecture, and the dependency rule |
| [Concurrency Patterns](src/main/java/com/rutik/systemdesign/lld/concurrency_patterns/concurrency_patterns.md) | Thread-Safe Singleton, Producer-Consumer, Read-Write Lock, Thread Pool, coordination patterns, concurrency interview problems (blocking queue, TTL cache, ordering puzzles) |
| [System Design Problems](src/main/java/com/rutik/systemdesign/lld/system_design_problems/system_design_problems.md) | 30 problems, including Parking Lot, Elevator, Library, Chess, Vending Machine, ATM, Online Booking, Ride Sharing, LRU Cache, Cache Manager, Rate Limiter, Tic-Tac-Toe, Connect Four, Splitwise, Payment Processor, URL Shortener, Car Rental, Online Auction, Feed Generator, Online Stock Brokerage |

---

### HLD (High-Level Design) - System Design Concepts

| Concept | Description |
|---------|-------------|
| [Scalability](src/main/java/com/rutik/systemdesign/hld/scalability/scalability.md) | Horizontal vs Vertical scaling strategies |
| [Capacity Estimation and Back-of-the-Envelope Math](src/main/java/com/rutik/systemdesign/hld/capacity_estimation/capacity_estimation.md) | Back-of-the-envelope math: QPS, storage, bandwidth, connections — derived from DAU and per-user behaviour |
| [Load Balancing](src/main/java/com/rutik/systemdesign/hld/load_balancing/load_balancing.md) | Distributing traffic across servers |
| [Caching](src/main/java/com/rutik/systemdesign/hld/caching/caching.md) | Caching strategies and cache invalidation |
| [Database Design](src/main/java/com/rutik/systemdesign/hld/database_design/database_design.md) | SQL vs NoSQL, replication, indexing |
| [Message Queues](src/main/java/com/rutik/systemdesign/hld/message_queues/message_queues.md) | Async communication with Kafka, RabbitMQ |
| [Microservices](src/main/java/com/rutik/systemdesign/hld/microservices/microservices.md) | Microservices architecture and patterns |
| [API Design](src/main/java/com/rutik/systemdesign/hld/api_design/api_design.md) | REST, GraphQL, gRPC best practices |
| [Pushing Realtime Updates](src/main/java/com/rutik/systemdesign/hld/realtime_updates/realtime_updates.md) | Polling vs SSE vs WebSockets, connection budgets, fan-out cost, gap-fill and resume |
| [CAP Theorem](src/main/java/com/rutik/systemdesign/hld/cap_theorem/cap_theorem.md) | Consistency, Availability, Partition Tolerance |
| [Consistent Hashing](src/main/java/com/rutik/systemdesign/hld/consistent_hashing/consistent_hashing.md) | Distributed hash ring for load distribution |
| [Rate Limiting](src/main/java/com/rutik/systemdesign/hld/rate_limiting/rate_limiting.md) | Throttling strategies and algorithms |
| [CDN](src/main/java/com/rutik/systemdesign/hld/cdn/cdn.md) | Content Delivery Network architecture |
| [Database Sharding](src/main/java/com/rutik/systemdesign/hld/database_sharding/database_sharding.md) | Partitioning data across databases |
| [Geospatial Indexing](src/main/java/com/rutik/systemdesign/hld/geospatial_indexing/geospatial_indexing.md) | Geohash, S2, H3, quadtrees; proximity search, k-nearest, and the cell-boundary problem |
| [Consensus Algorithms](src/main/java/com/rutik/systemdesign/hld/consensus_algorithms/consensus_algorithms.md) | Raft, Paxos, PBFT, etcd/ZooKeeper, split-brain prevention, quorum math |
| [Multi-Region Architecture and Data Residency](src/main/java/com/rutik/systemdesign/hld/multi_region_and_data_residency/multi_region_and_data_residency.md) | Active-active vs active-passive, write locality, consensus latency, GDPR residency constraints |
| [Global Traffic Management](src/main/java/com/rutik/systemdesign/hld/global_traffic_management/global_traffic_management.md) | DNS, anycast and global proxy steering, failover time arithmetic, capacity-aware spill, regional evacuation, residency routing |
| [Event Sourcing & CQRS](src/main/java/com/rutik/systemdesign/hld/event_sourcing_cqrs/event_sourcing_cqrs.md) | Event sourcing, CQRS read/write separation, projections, Saga pattern, snapshots |
| [Stream Processing](src/main/java/com/rutik/systemdesign/hld/stream_processing/stream_processing.md) | Watermarks, windowing, exactly-once, state backends, and rescaling a stateful job |
| [Distributed Transactions](src/main/java/com/rutik/systemdesign/hld/distributed_transactions/distributed_transactions.md) | 2PC, 3PC, Saga, TCC, outbox pattern, idempotency keys |
| [Coordination and Contention](src/main/java/com/rutik/systemdesign/hld/coordination_and_contention/coordination_and_contention.md) | Distributed locks, leases, fencing tokens, hot keys, and when coordination is the bottleneck |
| [Observability](src/main/java/com/rutik/systemdesign/hld/observability/observability.md) | Metrics, logs, traces, SLI/SLO/error budgets, distributed tracing |
| [Security and Authentication/Authorization](src/main/java/com/rutik/systemdesign/hld/security_and_auth/security_and_auth.md) | AuthN vs AuthZ, OAuth2/OIDC, JWT, mTLS, RBAC vs ABAC, encryption |
| [Resilience Patterns](src/main/java/com/rutik/systemdesign/hld/resilience_patterns/resilience_patterns.md) | Circuit breaker, bulkhead, retries with backoff + jitter, graceful degradation, failover |
| [Availability Engineering](src/main/java/com/rutik/systemdesign/hld/availability_engineering/availability_engineering.md) | Series and parallel composition, correlated failure, static stability, dependency tiers, budget as a design input, cost per nine |
| [Cell-Based Architecture](src/main/java/com/rutik/systemdesign/hld/cell_based_architecture/cell_based_architecture.md) | Cells as blast-radius containment, cell routing, poison-pill isolation, and per-cell capacity |
| [System Migrations](src/main/java/com/rutik/systemdesign/hld/system_migrations/system_migrations.md) | Strangler fig, change capture and backfill, shadow reads, fenced cutover, reverse sync and rollback |
| [Large Blobs and Media Pipelines](src/main/java/com/rutik/systemdesign/hld/large_blobs_and_media_pipelines/large_blobs_and_media_pipelines.md) | Presigned, multipart and resumable uploads, chunking and dedup, download strategies, media processing pipelines |
| [Scaling Reads and Writes](src/main/java/com/rutik/systemdesign/hld/scaling_reads_and_writes/scaling_reads_and_writes.md) | The read and write ladders: which rung to climb next and what each costs, plus hot-key handling |
| [Cost-Aware Architecture](src/main/java/com/rutik/systemdesign/hld/cost_aware_architecture/cost_aware_architecture.md) | Cost per request, egress and zone-crossing charges, storage-tier payback, cache vs replica vs shard cost |
| [Fan-Out and Feeds](src/main/java/com/rutik/systemdesign/hld/fan_out_and_feeds/fan_out_and_feeds.md) | Push, pull and hybrid fan-out, post-weighted write amplification, inbox trimming and floor, follow and unfollow races, cursors, ranking hand-off |
| [Search Systems](src/main/java/com/rutik/systemdesign/hld/search_systems/search_systems.md) | Indexing pipeline and freshness, index partitioning, query fan-out, ranking stages |
| [Long-Running Tasks and Workflows](src/main/java/com/rutik/systemdesign/hld/long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) | Async jobs, job tables, result delivery, orchestration vs choreography, workflow engines |
| [Time, Clocks and Ordering](src/main/java/com/rutik/systemdesign/hld/time_clocks_and_ordering/time_clocks_and_ordering.md) | Clock skew, Lamport and vector clocks, hybrid logical clocks, TrueTime-style bounds, last-writer-wins |
| [Sync and Conflict Resolution](src/main/java/com/rutik/systemdesign/hld/sync_and_conflict_resolution/sync_and_conflict_resolution.md) | Change feeds and cursors, idempotent upload, tombstones and horizons, LWW vs OT vs CRDT vs three-way merge, device lifecycle |
| [Failure Detection and Membership](src/main/java/com/rutik/systemdesign/hld/failure_detection_and_membership/failure_detection_and_membership.md) | Heartbeats, gossip, phi accrual, SWIM, membership views, anti-entropy |
| [Data Platform Architecture](src/main/java/com/rutik/systemdesign/hld/data_platform_architecture/data_platform_architecture.md) | Batch vs stream, Lambda vs Kappa, warehouse vs lake vs lakehouse, medallion layering |

HLD also ships 39 end-to-end case studies; see the [HLD case-study index](src/main/java/com/rutik/systemdesign/hld/case_studies/case_studies.md).

---

### LLM (Large Language Models) - AI Systems Guide

A distilled, one-stop reference for everything LLM — from transformer fundamentals to production deployment, agents, safety, and real-world system design.

#### Foundations
| Topic | Key Concepts |
|-------|-------------|
| [Foundations & Architecture](src/main/java/com/rutik/systemdesign/llm/foundations_and_architecture/foundations_and_architecture.md) | Transformers, self-attention, MoE, scaling laws, GPT/LLaMA/DeepSeek — with 4 deep-dive sub-files (Flash Attention, RoPE, training dynamics, state-space/linear-attention alternatives) |
| [Tokenization & Embeddings](src/main/java/com/rutik/systemdesign/llm/tokenization_and_embeddings/tokenization_and_embeddings.md) | BPE, WordPiece, SentencePiece, tiktoken, vocabulary design |
| [Embeddings & Similarity Search](src/main/java/com/rutik/systemdesign/llm/embeddings_and_similarity_search/embeddings_and_similarity_search.md) | Sentence embeddings, contrastive learning, HNSW, FAISS, Matryoshka |
| [FAISS Deep Dive](src/main/java/com/rutik/systemdesign/llm/faiss_deep_dive/faiss_deep_dive.md) | Index-factory grammar, coarse quantizers, PQ/SQ/RaBitQ encodings, training, GPU limits, mmap and on-disk lists, filtered search |

#### Training
| Topic | Key Concepts |
|-------|-------------|
| [Pre-Training](src/main/java/com/rutik/systemdesign/llm/pre_training/pre_training.md) | CLM/MLM/FIM objectives, data curation, Chinchilla scaling laws |
| [Training Infrastructure](src/main/java/com/rutik/systemdesign/llm/training_infrastructure/training_infrastructure.md) | Tensor/pipeline/data parallelism, ZeRO, FSDP, mixed precision |
| [Synthetic Data Generation](src/main/java/com/rutik/systemdesign/llm/synthetic_data_generation/synthetic_data_generation.md) | Self-Instruct, Evol-Instruct, LIMA insight, quality filtering |
| [Fine-Tuning](src/main/java/com/rutik/systemdesign/llm/fine_tuning/fine_tuning.md) | LoRA, QLoRA, PEFT, instruction tuning, domain adaptation |
| [Alignment & RLHF](src/main/java/com/rutik/systemdesign/llm/alignment_and_rlhf/alignment_and_rlhf.md) | RLHF, DPO, Constitutional AI, ORPO, reward hacking |

#### Using LLMs
| Topic | Key Concepts |
|-------|-------------|
| [Prompt Engineering](src/main/java/com/rutik/systemdesign/llm/prompt_engineering/prompt_engineering.md) | CoT, few-shot, ReAct, self-consistency, structured outputs |
| [RAG Fundamentals](src/main/java/com/rutik/systemdesign/llm/rag_fundamentals/rag_fundamentals.md) | Chunking, hybrid retrieval, reranking, RAGAS evaluation |
| [Advanced RAG](src/main/java/com/rutik/systemdesign/llm/advanced_rag/advanced_rag.md) | Graph RAG, Agentic RAG, HyDE, Self-RAG, multi-query expansion |
| [Context Engineering](src/main/java/com/rutik/systemdesign/llm/context_engineering/context_engineering.md) | Context budget allocation, "lost in the middle" fix, KV-cache-aware ordering, compaction, retrieval vs long-context decision matrix |
| [Reasoning Models](src/main/java/com/rutik/systemdesign/llm/reasoning_models/reasoning_models.md) | o1/o3, DeepSeek-R1, test-time compute, PRM/ORM, MCTS — with 1 deep-dive sub-file (latent and looped reasoning) |
| [Code Generation](src/main/java/com/rutik/systemdesign/llm/code_generation/code_generation.md) | FIM, Copilot architecture, HumanEval, SWE-bench, StarCoder |

#### Agents & Frameworks
| Topic | Key Concepts |
|-------|-------------|
| [Agents & Tool Use](src/main/java/com/rutik/systemdesign/llm/agents_and_tool_use/agents_and_tool_use.md) | Function calling, ReAct, plan-and-execute, memory systems, generative UI and agent UI protocols — with 18 deep-dive sub-files |
| [Agentic Frameworks](src/main/java/com/rutik/systemdesign/llm/agentic_frameworks/agentic_frameworks.md) | LangChain, LangGraph, LlamaIndex, CrewAI, AutoGen, Haystack |
| [Multi-Agent Systems](src/main/java/com/rutik/systemdesign/llm/multi_agent_systems/multi_agent_systems.md) | Orchestrator, debate, hierarchical, ChatDev, MetaGPT, Swarm |

#### Production
| Topic | Key Concepts |
|-------|-------------|
| [Inference & Decoding](src/main/java/com/rutik/systemdesign/llm/inference_and_decoding/inference_and_decoding.md) | KV cache, PagedAttention, speculative decoding, continuous batching — with 4 deep-dive sub-files (constrained decoding, speculative decoding, sampling & decoding strategies, KV cache optimization) |
| [Inference Engines](src/main/java/com/rutik/systemdesign/llm/inference_engines/inference_engines.md) | vLLM, TensorRT-LLM, llama.cpp, SGLang, Ollama, TGI |
| [vLLM Deep Dive](src/main/java/com/rutik/systemdesign/llm/vllm_deep_dive/vllm_deep_dive.md) | PagedAttention, continuous batching, prefix caching, speculative decoding, quantization, TP/PP, LoRA, structured output |
| [Optimization & Quantization](src/main/java/com/rutik/systemdesign/llm/optimization_and_quantization/optimization_and_quantization.md) | GPTQ, AWQ, Flash Attention, MoE, pruning, distillation |
| [Deployment & MLOps](src/main/java/com/rutik/systemdesign/llm/deployment_and_mlops/deployment_and_mlops.md) | LLM gateway, model routing, semantic caching, observability |
| [Token Economics & Cost Optimization](src/main/java/com/rutik/systemdesign/llm/token_economics_and_cost_optimization/token_economics_and_cost_optimization.md) | Per-token pricing, prompt caching, batch APIs, self-hosting break-even |
| [LLM Routing & Model Selection](src/main/java/com/rutik/systemdesign/llm/llm_routing_and_model_selection/llm_routing_and_model_selection.md) | Multi-model routing, cascade patterns, confidence thresholds |
| [Knowledge Distillation & Model Merging](src/main/java/com/rutik/systemdesign/llm/knowledge_distillation_and_model_merging/knowledge_distillation_and_model_merging.md) | Teacher-student distillation, SLERP/TIES/DARE merging, structured pruning |
| [LLM Observability & Monitoring](src/main/java/com/rutik/systemdesign/llm/llm_observability_and_monitoring/llm_observability_and_monitoring.md) | Tracing, quality monitoring, cost attribution, alerting, Langfuse |
| [LLM Caching](src/main/java/com/rutik/systemdesign/llm/llm_caching/llm_caching.md) | Exact-match, semantic cache, Anthropic/OpenAI prompt caching, vLLM APC, threshold tuning, invalidation |
| [Prompt Management & PromptOps](src/main/java/com/rutik/systemdesign/llm/prompt_management_and_promptops/prompt_management_and_promptops.md) | Prompt versioning, registries, eval-gated CI, A/B testing, aliases, injection-safe templates |

#### Safety & Evaluation
| Topic | Key Concepts |
|-------|-------------|
| [Guardrails & Content Safety](src/main/java/com/rutik/systemdesign/llm/guardrails_and_content_safety/guardrails_and_content_safety.md) | NeMo Guardrails, Llama Guard, PII detection, HIPAA compliance |
| [Safety & Alignment](src/main/java/com/rutik/systemdesign/llm/safety_and_alignment/safety_and_alignment.md) | Jailbreaking, hallucination, bias, prompt injection, red teaming |
| [Mechanistic Interpretability](src/main/java/com/rutik/systemdesign/llm/mechanistic_interpretability/mechanistic_interpretability.md) | Superposition, sparse autoencoders, activation patching, circuit analysis, activation steering, model editing |
| [LLM Security](src/main/java/com/rutik/systemdesign/llm/llm_security/llm_security.md) | Prompt injection, data extraction, model theft, supply chain, adversarial robustness |
| [Evaluation & Benchmarks](src/main/java/com/rutik/systemdesign/llm/evaluation_and_benchmarks/evaluation_and_benchmarks.md) | MMLU, HumanEval, RAGAS, LLM-as-judge, Chatbot Arena |
| [Error Analysis & Eval Design](src/main/java/com/rutik/systemdesign/llm/error_analysis_and_eval_design/error_analysis_and_eval_design.md) | Trace sampling, open/axial coding, failure taxonomies, assertion-first eval design, annotator agreement, judge alignment, slice coverage |

#### Advanced & Landscape
| Topic | Key Concepts |
|-------|-------------|
| [Multimodal Models](src/main/java/com/rutik/systemdesign/llm/multimodal_models/multimodal_models.md) | VLMs, CLIP, LLaVA, diffusion models, Whisper, video models |
| [Context Windows & Long Context](src/main/java/com/rutik/systemdesign/llm/context_windows_and_long_context/context_windows_and_long_context.md) | RoPE, YaRN, ALiBi, "lost in the middle", long context vs RAG |
| [AI Applications](src/main/java/com/rutik/systemdesign/llm/ai_applications/ai_applications.md) | Healthcare, legal, finance, education, customer support, ROI |
| [Applied AI Product Decisions](src/main/java/com/rutik/systemdesign/llm/applied_ai_product_decisions/applied_ai_product_decisions.md) | Use-case portfolio ranking, AI feasibility spikes, vendor product vs model API, IP indemnity terms, adoption funnel, autonomy promotion |
| [LLM Ecosystem & Landscape](src/main/java/com/rutik/systemdesign/llm/llm_ecosystem_and_landscape/llm_ecosystem_and_landscape.md) | Model families, licensing, cost analysis, timeline 2017-2025 |
| [Small Language Models & Edge AI](src/main/java/com/rutik/systemdesign/llm/small_language_models_and_edge_ai/small_language_models_and_edge_ai.md) | Phi-3/4, Gemma, on-device inference, quantization for mobile |
| [Local AI](src/main/java/com/rutik/systemdesign/llm/local_ai/local_ai.md) | Unified-memory desktops, bandwidth sizing, llama.cpp/Ollama/LM Studio/MLX, FP4 and speculative decoding locally, local agents, hybrid routing |
| [Mixture of Experts](src/main/java/com/rutik/systemdesign/llm/mixture_of_experts/mixture_of_experts.md) | MoE routing, Mixtral, DeepSeek-V3, load balancing, sparse activation |
| [MCP (Model Context Protocol)](src/main/java/com/rutik/systemdesign/llm/mcp_model_context_protocol/mcp_model_context_protocol.md) | Universal LLM-tool protocol, servers/clients, JSON-RPC, A2A |
| [Data Flywheels & Continuous Learning](src/main/java/com/rutik/systemdesign/llm/data_flywheels_and_continuous_learning/data_flywheels_and_continuous_learning.md) | Production feedback loops, active learning, drift detection, A/B testing — with 1 deep-dive sub-file (continual learning and test-time memory) |
| [LLM Testing Strategies](src/main/java/com/rutik/systemdesign/llm/llm_testing_strategies/llm_testing_strategies.md) | Golden datasets, LLM-as-judge, regression eval, flakiness detection, CI/CD integration |
| [AI Regulations & Compliance](src/main/java/com/rutik/systemdesign/llm/ai_regulations_and_compliance/ai_regulations_and_compliance.md) | EU AI Act risk tiers, GDPR Art. 22, NIST AI RMF, model cards, bias auditing, DPIA |
| [LLMOps Platforms](src/main/java/com/rutik/systemdesign/llm/llm_ops_platforms/llm_ops_platforms.md) | MLflow, W&B, LangSmith, LangFuse, Braintrust, DeepEval — experiment tracking, observability, eval CI/CD |
| [Vision-Language Models](src/main/java/com/rutik/systemdesign/llm/vision_language_models/vision_language_models.md) | CLIP dual encoder, LLaVA adapter, BLIP-2 Q-Former, visual grounding, Grounding DINO, VQA |
| [VLA & Robotics Foundation Models](src/main/java/com/rutik/systemdesign/llm/vla_and_robotics_foundation_models/vla_and_robotics_foundation_models.md) | Vision-Language-Action models — RT-1/RT-2, OpenVLA, pi-0/pi-0.5, Octo, Gemini Robotics, GR00T, flow-matching action experts — with 1 deep-dive sub-file (world models) |
| [Diffusion Language Models](src/main/java/com/rutik/systemdesign/llm/diffusion_language_models/diffusion_language_models.md) | Non-autoregressive text generation — LLaDA, Mercury, SEDD, D3PM, masked/discrete diffusion, block diffusion |
| [Constitutional AI](src/main/java/com/rutik/systemdesign/llm/constitutional_ai/constitutional_ai.md) | SL-CAI critique-revision, RL-CAI/RLAIF, constitution design, RLAIF vs RLHF tradeoffs |
| [Agentic Workflow Patterns](src/main/java/com/rutik/systemdesign/llm/agentic_workflow_patterns/agentic_workflow_patterns.md) | Anthropic taxonomy — chaining, routing, parallelization, orchestrator-workers, evaluator-optimizer |
| [Coding Agents](src/main/java/com/rutik/systemdesign/llm/coding_agents/coding_agents.md) | SWE-agent ACI, OpenHands, Aider, Devin, Cursor Composer, Claude Code, SWE-bench |
| [Personal & Ambient Agents](src/main/java/com/rutik/systemdesign/llm/personal_and_ambient_agents/personal_and_ambient_agents.md) | Always-on agents: event and schedule triggers, long-lived memory, trust labels, tiered consent, local vs cloud execution, cost per wake-up |
| [Agent Harness Engineering](src/main/java/com/rutik/systemdesign/llm/agent_harness_engineering/agent_harness_engineering.md) | Agent = Model + Harness: map-style AGENTS.md, guides and sensors, lints with remediation messages, per-worktree environments, entropy control |
| [Voice Agents](src/main/java/com/rutik/systemdesign/llm/voice_agents/voice_agents.md) | OpenAI Realtime, Gemini Live, STT→LLM→TTS pipelines, VAD, barge-in, telephony |
| [Browser Agents Deep Dive](src/main/java/com/rutik/systemdesign/llm/browser_agents_deep_dive/browser_agents_deep_dive.md) | Browser Use, Stagehand, Playwright MCP, DOM vs vision, WebArena |

#### LLM Case Studies
| Case Study | What It Covers |
|------------|---------------|
| [Design ChatGPT](src/main/java/com/rutik/systemdesign/llm/case_studies/design_chatgpt.md) | Streaming, context management, PagedAttention, tool use, safety |
| [Design GitHub Copilot](src/main/java/com/rutik/systemdesign/llm/case_studies/design_copilot.md) | FIM completions, repo RAG, speculative decoding, license filter |
| [Design RAG Pipeline](src/main/java/com/rutik/systemdesign/llm/case_studies/design_rag_pipeline.md) | Chunking, hybrid retrieval, reranking, multi-tenant, RAGAS |
| [Design AI Search Engine](src/main/java/com/rutik/systemdesign/llm/case_studies/design_ai_search_engine.md) | Web fetch, source ranking, synthesis, caching, freshness |
| [Design LLM Gateway](src/main/java/com/rutik/systemdesign/llm/case_studies/design_llm_gateway.md) | Routing, semantic cache, circuit breaker, budget enforcement |
| [Design AI Coding Assistant](src/main/java/com/rutik/systemdesign/llm/case_studies/design_ai_coding_assistant.md) | Completions, agent loops, sandboxed execution, privacy |
| [Design Customer Support Bot](src/main/java/com/rutik/systemdesign/llm/case_studies/design_customer_support_bot.md) | Intent routing, escalation, tool use, multilingual, CSAT |
| [Design AI Content Moderation](src/main/java/com/rutik/systemdesign/llm/case_studies/design_ai_content_moderation.md) | Multi-tier filtering, toxicity classification, appeals workflow |
| [Design LLM Fine-Tuning Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_llm_fine_tuning_platform.md) | Self-serve fine-tuning, data pipeline, distributed training |
| [Design Notion AI](src/main/java/com/rutik/systemdesign/llm/case_studies/design_notion_ai.md) | Permission-aware RAG, workspace search, multi-tenant isolation |
| [Design AI Data Analyst](src/main/java/com/rutik/systemdesign/llm/case_studies/design_ai_data_analyst.md) | File upload, NL-to-SQL, code sandbox, visualization |
| [Design AI Code Review](src/main/java/com/rutik/systemdesign/llm/case_studies/design_ai_code_review.md) | PR diff analysis, security detection, CI/CD gate |
| [Design Real-Time Translation](src/main/java/com/rutik/systemdesign/llm/case_studies/design_real_time_translation.md) | Sub-1s latency, context preservation, streaming translations |
| [Design GPU Inference Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_gpu_inference_platform.md) | Multi-tenant GPU serving, LoRA multiplexing, MFU/MBU, spot blending |
| [Design Autonomous SWE Agent](src/main/java/com/rutik/systemdesign/llm/case_studies/design_autonomous_swe_agent.md) | Durable agent execution, SWE-bench, sandboxed code, self-correction loop |
| [Design Computer Use Agent](src/main/java/com/rutik/systemdesign/llm/case_studies/design_computer_use_agent.md) | VLM grounding, action confirmation, VM sandboxing, audit trail |
| [Design Deep Research Agent](src/main/java/com/rutik/systemdesign/llm/case_studies/design_browser_research_agent.md) | Parallel web crawl, citation grounding, gap detection, iterative deepening |
| [Design Legal AI Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_legal_ai_platform.md) | Citation-grade RAG, matter isolation, privilege classification, conflict check |
| [Design Video Generation Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_video_generation_platform.md) | DiT inference, temporal consistency, async queuing, per-second GPU economics |
| [Design Image Generation Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_image_generation_platform.md) | LoRA hot-swap, CFG batching, safety pipeline, resolution-tier routing |
| [Design LLM Eval Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_llm_eval_platform.md) | Golden-set CI, LLM-as-judge, Welch t-test regression detection, eval-gated deploys |
| [Design Voice Cloning & TTS Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_voice_cloning_tts_platform.md) | Streaming TTS <200ms TTFB, speaker encoder, C2PA watermark, consent token |
| [Design Medical AI Scribe](src/main/java/com/rutik/systemdesign/llm/case_studies/design_medical_ai_scribe.md) | HIPAA-compliant STT in VPC, PHI boundary, SOAP extraction, FHIR write-back |
| [Design Sales AI Agent](src/main/java/com/rutik/systemdesign/llm/case_studies/design_sales_ai_agent.md) | Multi-week durable sequences, TCPA compliance, deliverability management, CRM sync |
| [Design AI Companion Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_ai_companion_platform.md) | Prefix-cache economics at 1B msg/day, episodic memory, minor protection gate |
| [Design AI Meeting Assistant](src/main/java/com/rutik/systemdesign/llm/case_studies/design_ai_meeting_assistant.md) | Bot-in-meeting vs local-process, sliding-window Whisper, diarization, GDPR consent |
| [Design Financial Research Agent](src/main/java/com/rutik/systemdesign/llm/case_studies/design_financial_research_agent.md) | XBRL-first extraction, citation verification, per-matter isolation, fiscal alignment |
| [Design Synthetic Data Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_synthetic_data_platform.md) | Diversity sampling, best-of-N DPO pairs, quality filter pipeline, dataset lineage |
| [Design Avatar Video Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_avatar_video_platform.md) | TTS→lip-sync pipeline pipelining, tier economics, deepfake consent, C2PA signing |
| [Design an Agent Platform](src/main/java/com/rutik/systemdesign/llm/case_studies/design_agent_platform.md) | Multi-tenant agent execution, tenant isolation at the execution boundary, durable resumption across tool calls, per-tenant token accounting |
| [Design a Local-First Coding Agent](src/main/java/com/rutik/systemdesign/llm/case_studies/design_local_first_coding_agent.md) | Code never leaves company hardware: laptop MoE models, owned team pods, prefix-stable harness, redaction gateway |
| [Design an Agent-First Software Factory](src/main/java/com/rutik/systemdesign/llm/case_studies/design_agent_first_software_factory.md) | Org where agents write all the code: risk-tiered review, path leases and merge queue, throughput and quality metrics, cost |
| [Design a Personal AI Agent](src/main/java/com/rutik/systemdesign/llm/case_studies/design_personal_ai_agent.md) | Always-on email, calendar and chat agent for 1M users: leased per-user actors, push leases, budget governor, memory erasure by key destruction, tiered consent |

See the [LLM Master Index](src/main/java/com/rutik/systemdesign/llm/README.md) for the full 6-phase learning path and system design interview framework.

---

### Java (Pure Java) - Senior Engineer & Interview Prep Guide

A comprehensive, one-stop reference for mastering **pure Java** — language internals, JVM mechanics, concurrency, collections, performance tuning, and interview patterns. No frameworks, no Spring — core Java only.

#### Phase 1 — Language Core
| Module | Key Concepts |
|--------|-------------|
| [Core Language](src/main/java/com/rutik/systemdesign/java/core_language/core_language.md) | OOP, equals/hashCode contract, inner classes, polymorphism, Object methods |
| [Strings and Text](src/main/java/com/rutik/systemdesign/java/strings_and_text/strings_and_text.md) | String immutability, constant pool, Compact Strings (JEP 254), invokedynamic concat, text blocks |
| [Structured Concurrency & Loom](src/main/java/com/rutik/systemdesign/java/structured_concurrency_and_loom/structured_concurrency_and_loom.md) | Virtual threads, carrier threads, pinning, StructuredTaskScope, ScopedValue — Java 21 GA |
| [Foreign Function & Memory API](src/main/java/com/rutik/systemdesign/java/foreign_function_and_memory_api/foreign_function_and_memory_api.md) | Arena, MemorySegment, Linker downcall/upcall, jextract, replacing Unsafe/JNI — Java 22 GA |
| [Reactive Programming](src/main/java/com/rutik/systemdesign/java/reactive_programming/reactive_programming.md) | Reactor Flux/Mono, cold vs hot, flatMap/concatMap, backpressure, Schedulers, Reactor Context, RxJava 3, StepVerifier |
| [Microservices Patterns](src/main/java/com/rutik/systemdesign/java/microservices_patterns/microservices_patterns.md) | Saga (choreography + orchestration), transactional outbox, idempotency keys, tracing context propagation, strangler fig, bulkhead |
| [gRPC & Protocol Buffers](src/main/java/com/rutik/systemdesign/java/grpc_protobuf/grpc_protobuf.md) | Protobuf wire format + schema evolution, 4 RPC modes, generated stubs, interceptors, deadlines/cancellation, Status model, HTTP/2 |
| [Annotation Processing](src/main/java/com/rutik/systemdesign/java/annotation_processing/annotation_processing.md) | JSR 269 rounds, AbstractProcessor, Filer/Messager, JavaPoet codegen, Lombok AST mutation, MapStruct, compile-time vs runtime |
| [Generics & Type System](src/main/java/com/rutik/systemdesign/java/generics_and_type_system/generics_and_type_system.md) | PECS, type erasure, bridge methods, wildcards, dynamic proxies |
| [Exceptions & I/O](src/main/java/com/rutik/systemdesign/java/exceptions_and_io/exceptions_and_io.md) | Checked/unchecked, try-with-resources, NIO.2, serialization security |
| [JSON Processing with Jackson](src/main/java/com/rutik/systemdesign/java/json_processing_jackson/json_processing_jackson.md) | ObjectMapper thread-safety + reuse, streaming/tree/databind, records, TypeReference, polymorphic-typing CVEs, JavaTimeModule |

#### Phase 2 — Modern Java
| Module | Key Concepts |
|--------|-------------|
| [Java 8 Features](src/main/java/com/rutik/systemdesign/java/java8_features/java8_features.md) | Lambdas, Streams overview, Optional, Collectors, Date/Time API |
| [Java Date/Time (java.time)](src/main/java/com/rutik/systemdesign/java/java_time_datetime/java_time_datetime.md) | Instant vs LocalDateTime, ZoneId/offsets, Duration vs Period, TemporalAdjuster, Clock (testable time), DST gaps/overlaps |
| [Java Streams — Deep Dive](src/main/java/com/rutik/systemdesign/java/java_streams/java_streams.md) | All 20+ ops, lazy eval, flatMap, reduce, Spliterator, parallel rules |
| [Functional Programming](src/main/java/com/rutik/systemdesign/java/functional_programming/functional_programming.md) | Function composition, custom Collectors, parallel streams, immutability |
| [Java 9–21 Features](src/main/java/com/rutik/systemdesign/java/java9_to_21_features/java9_to_21_features.md) | Records, Sealed classes, Virtual threads, Pattern matching, JPMS |
| [Java 22–26 Features](src/main/java/com/rutik/systemdesign/java/java22_to_26_features/java22_to_26_features.md) | Module imports, compact source files, flexible constructors, Gatherers, Class-File API, compact object headers |
| [JPMS — Java Platform Module System](src/main/java/com/rutik/systemdesign/java/java_platform_module_system/java_platform_module_system.md) | module-info, requires/exports/opens, requires transitive, automatic modules, split packages, services (ServiceLoader), jlink |

#### Phase 3 — JVM Internals
| Module | Key Concepts |
|--------|-------------|
| [JVM Internals](src/main/java/com/rutik/systemdesign/java/jvm_internals/jvm_internals.md) | G1/ZGC algorithms, JIT tiers, Java Memory Model, class loading, object layout |
| [Reference Types & Cleaners](src/main/java/com/rutik/systemdesign/java/reference_types_and_cleaners/reference_types_and_cleaners.md) | Strong/Soft/Weak/Phantom, ReferenceQueue, WeakHashMap, Cleaner vs finalize, ThreadLocal/ClassLoader leaks |
| [AOT Startup & Class Data Sharing](src/main/java/com/rutik/systemdesign/java/aot_startup_and_class_data_sharing/aot_startup_and_class_data_sharing.md) | CDS/AppCDS/dynamic archives, the AOT cache, training runs, and silent fallback |
| [Bytecode & Class-File Format](src/main/java/com/rutik/systemdesign/java/bytecode_and_classfile/bytecode_and_classfile.md) | .class structure, constant pool, opcode families, invokedynamic, javap, ASM/Byte Buddy, java agents & Instrumentation |
| [GraalVM Native Image](src/main/java/com/rutik/systemdesign/java/graalvm_native_image/graalvm_native_image.md) | AOT native-image, closed-world reachability, reflection/resource metadata, build-time vs runtime init, startup vs throughput |
| [Java Memory Model](src/main/java/com/rutik/systemdesign/java/java_memory_model/java_memory_model.md) | Happens-before rules, memory barriers, volatile semantics, safe publication, double-checked locking without volatile |

#### Phase 4 — Concurrency + Collections (Most Tested)
| Module | Key Concepts |
|--------|-------------|
| [Concurrency](src/main/java/com/rutik/systemdesign/java/concurrency/concurrency.md) | synchronized, volatile, ThreadPoolExecutor, CompletableFuture, CAS, virtual threads |
| [Collections Internals](src/main/java/com/rutik/systemdesign/java/collections_internals/collections_internals.md) | HashMap treeification, ArrayList growth, fail-fast, ConcurrentHashMap |

#### Phase 5 — Performance & Integration
| Module | Key Concepts |
|--------|-------------|
| [Performance & Tuning](src/main/java/com/rutik/systemdesign/java/performance_and_tuning/performance_and_tuning.md) | GC tuning, JMH, heap/thread dumps, false sharing, async-profiler |
| [Networking & HTTP Client](src/main/java/com/rutik/systemdesign/java/networking_and_http_client/networking_and_http_client.md) | HttpClient (Java 11+), NIO Selector, Reactor pattern, HTTP/2, connection pooling |
| [JDBC & Database](src/main/java/com/rutik/systemdesign/java/jdbc_and_database/jdbc_and_database.md) | PreparedStatement, HikariCP, transaction isolation, batch inserts, ResultSet streaming |
| [Security & Cryptography](src/main/java/com/rutik/systemdesign/java/security_and_cryptography/security_and_cryptography.md) | JCA/JCE, MessageDigest/Cipher/KeyStore/SecureRandom, AES-GCM, TLS/SSLEngine handshake, password hashing, JAAS |

#### Phase 6 — Interview Consolidation
| Module | Key Concepts |
|--------|-------------|
| [Java Interview Patterns](src/main/java/com/rutik/systemdesign/java/java_interview_patterns/java_interview_patterns.md) | Immutable class, Builder, equals contract, Integer cache, enum singleton |
| [Design Patterns in Java](src/main/java/com/rutik/systemdesign/java/design_patterns_in_java/design_patterns_in_java.md) | GoF patterns with Java idioms, concurrency patterns, anti-patterns, Effective Java references |
| [Testing with JUnit & Mockito](src/main/java/com/rutik/systemdesign/java/testing_junit_mockito/testing_junit_mockito.md) | JUnit 5 lifecycle, Mockito argument matchers, test doubles, AAA pattern, parameterized tests |
| [Logging](src/main/java/com/rutik/systemdesign/java/logging/logging.md) | SLF4J facade, Logback/Log4j2, parameterized logging, MDC across threads/virtual-threads, async appenders, Log4Shell |
| [Build Tools — Maven & Gradle](src/main/java/com/rutik/systemdesign/java/build_tools_maven_gradle/build_tools_maven_gradle.md) | Maven lifecycle/dependency mediation/BOM/shade, Gradle task graph/build cache/version catalogs, dependency hell |

#### Java Case Studies
| Case Study | Core Concepts |
|------------|--------------|
| [Design Connection Pool](src/main/java/com/rutik/systemdesign/java/case_studies/design_connection_pool.md) | BlockingQueue, AtomicInteger, timeouts, health checks |
| [Design Rate Limiter](src/main/java/com/rutik/systemdesign/java/case_studies/design_rate_limiter_java.md) | AtomicLong, CAS, token bucket, ScheduledExecutor |
| [Design Event Bus](src/main/java/com/rutik/systemdesign/java/case_studies/design_event_bus.md) | WeakReference, CopyOnWriteArrayList, CompletableFuture, generics |
| [Design LRU Cache](src/main/java/com/rutik/systemdesign/java/case_studies/design_lru_cache_java.md) | LinkedHashMap, ConcurrentHashMap, SoftReference, ReentrantLock |
| [Design Thread Pool](src/main/java/com/rutik/systemdesign/java/case_studies/design_thread_pool_java.md) | ThreadPoolExecutor internals, ctl AtomicInteger, Worker extends AQS, queue growth model |
| [Design DI Container](src/main/java/com/rutik/systemdesign/java/case_studies/design_di_container_java.md) | Reflection, Binding record, LinkedHashSet cycle detection, @Inject/@PostConstruct |
| [Design Circuit Breaker](src/main/java/com/rutik/systemdesign/java/case_studies/design_circuit_breaker_java.md) | CountBasedSlidingWindow, CAS state machine, HALF_OPEN probes, transitionTo() |
| [Design Snowflake ID Generator](src/main/java/com/rutik/systemdesign/java/case_studies/design_snowflake_id_generator_java.md) | 41+10+12 bit packing, custom epoch, clock-skew wait, virtual thread pinning |
| [Design a Low-Latency Market Data Feed Handler](src/main/java/com/rutik/systemdesign/java/case_studies/design_low_latency_market_data_handler.md) | GC-free hot path, SPSC ring buffer, false sharing, busy-spin handoff |
| [Design a Fan-Out Aggregator with Structured Concurrency](src/main/java/com/rutik/systemdesign/java/case_studies/design_structured_concurrency_aggregator.md) | StructuredTaskScope, cancellation, deadlines |

See the [Java Master Index](src/main/java/com/rutik/systemdesign/java/README.md) for the full 6-phase learning path, Java version matrix, and cross-reference map.

---

### Spring Framework — Senior Engineer & Interview Prep Guide

A comprehensive guide to mastering **Spring Framework internals**, Spring Boot, Spring Security, Spring Data, Spring Cloud, and production patterns — targeting senior engineers and interview preparation.

#### Phase 1 — Core Container
| Module | Key Concepts |
|--------|-------------|
| [IoC Container](src/main/java/com/rutik/systemdesign/spring/ioc_container/ioc_container.md) | BeanFactory vs. ApplicationContext, bean scopes, component scan, BeanPostProcessor |
| [Bean Lifecycle](src/main/java/com/rutik/systemdesign/spring/bean_lifecycle/bean_lifecycle.md) | Instantiation, populate properties, BeanPostProcessor, init/destroy, @PostConstruct/@PreDestroy |
| [Dependency Injection](src/main/java/com/rutik/systemdesign/spring/dependency_injection/dependency_injection.md) | Constructor vs. field vs. setter injection, circular deps, @Qualifier, @Primary |
| [Spring Configuration](src/main/java/com/rutik/systemdesign/spring/spring_configuration/spring_configuration.md) | @Configuration, @Bean, @ComponentScan, @PropertySource, @Profile, @Conditional |

#### Phase 2 — Proxies & AOP
| Module | Key Concepts |
|--------|-------------|
| [Spring Proxies](src/main/java/com/rutik/systemdesign/spring/spring_proxies/spring_proxies.md) | JDK dynamic proxy, CGLIB, proxyTargetClass, self-invocation bypass, proxy ordering |
| [Spring AOP](src/main/java/com/rutik/systemdesign/spring/spring_aop/spring_aop.md) | Pointcut expressions, advice types (@Around, @Before, @After), AspectJ weaving, proxy limits |

#### Phase 3 — Spring Boot
| Module | Key Concepts |
|--------|-------------|
| [Spring Boot Auto-Configuration](src/main/java/com/rutik/systemdesign/spring/spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) | @EnableAutoConfiguration, AutoConfiguration.imports, @Conditional*, custom starters |
| [Spring Boot Configuration](src/main/java/com/rutik/systemdesign/spring/spring_boot_configuration/spring_boot_configuration.md) | @ConfigurationProperties, relaxed binding, config server integration, secrets management |
| [Spring Boot Actuator](src/main/java/com/rutik/systemdesign/spring/spring_boot_actuator/spring_boot_actuator.md) | Health indicators, Micrometer metrics, custom endpoints, Prometheus integration |

#### Phase 4 — Spring Web
| Module | Key Concepts |
|--------|-------------|
| [Spring MVC Architecture](src/main/java/com/rutik/systemdesign/spring/spring_mvc_architecture/spring_mvc_architecture.md) | DispatcherServlet, HandlerMapping, HandlerAdapter, ViewResolver, message converters |
| [Request Handling](src/main/java/com/rutik/systemdesign/spring/request_handling/request_handling.md) | @RequestMapping, argument resolvers, @ControllerAdvice, exception handling, content negotiation |
| [Validation & Error Handling](src/main/java/com/rutik/systemdesign/spring/validation_and_error_handling/validation_and_error_handling.md) | Bean Validation (JSR-380), @Valid/@Validated, validation groups, custom ConstraintValidator, ProblemDetail (RFC 9457) |
| [Filters & Interceptors](src/main/java/com/rutik/systemdesign/spring/filters_and_interceptors/filters_and_interceptors.md) | Servlet Filter vs. HandlerInterceptor, filter order, OncePerRequestFilter |
| [Spring WebFlux](src/main/java/com/rutik/systemdesign/spring/spring_webflux/spring_webflux.md) | Project Reactor, Mono/Flux, Netty event loop, RouterFunction, backpressure, WebClient |
| [Spring HTTP Clients](src/main/java/com/rutik/systemdesign/spring/spring_http_clients/spring_http_clients.md) | RestClient, WebClient and @HttpExchange (RestTemplate is deprecated for removal since Framework 7.1), connection pooling, timeouts, error handling, MockRestServiceServer |
| [Spring HATEOAS & REST Maturity](src/main/java/com/rutik/systemdesign/spring/spring_hateoas_rest_maturity/spring_hateoas_rest_maturity.md) | Richardson Maturity Model L0-L3, Spring HATEOAS (EntityModel/Link/assemblers), HAL/HAL-FORMS, @HttpExchange/RestClient, ProblemDetail |
| [Spring for GraphQL](src/main/java/com/rutik/systemdesign/spring/spring_graphql/spring_graphql.md) | Schema-first @QueryMapping/@SchemaMapping, @BatchMapping/DataLoader (N+1), subscriptions, cursor pagination, error handling |
| [Spring gRPC](src/main/java/com/rutik/systemdesign/spring/spring_grpc/spring_grpc.md) | @GrpcService beans, server/channel autoconfig, Server/ClientInterceptor, Status-exception mapping, deadlines, streaming, security + tracing |

#### Phase 5 — Spring Data & Transactions
| Module | Key Concepts |
|--------|-------------|
| [Spring Data JPA](src/main/java/com/rutik/systemdesign/spring/spring_data_jpa/spring_data_jpa.md) | JpaRepository, query derivation, JPQL, native queries, projections, N+1 problem |
| [Spring Data JDBC and JdbcClient](src/main/java/com/rutik/systemdesign/spring/spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) | JdbcClient, JdbcTemplate, aggregates, AggregateReference, save() semantics, upsert, when to drop JPA |
| [Spring Data NoSQL](src/main/java/com/rutik/systemdesign/spring/spring_data_nosql/spring_data_nosql.md) | Spring Data MongoDB (MongoTemplate, aggregation, transactions) + Redis (RedisTemplate, @RedisHash, pub/sub) + reactive repositories |
| [Database Migrations](src/main/java/com/rutik/systemdesign/spring/database_migrations/database_migrations.md) | Flyway (versioned/repeatable, checksums) + Liquibase (changesets, rollback), expand-contract zero-downtime, Boot integration, Testcontainers |
| [Spring Transactions](src/main/java/com/rutik/systemdesign/spring/spring_transactions/spring_transactions.md) | Propagation types, isolation levels, @Transactional internals, proxy limits, distributed TX |
| [Spring Caching](src/main/java/com/rutik/systemdesign/spring/spring_caching/spring_caching.md) | @Cacheable, @CacheEvict, @CachePut, CacheManager, Redis integration, cache stampede |

#### Phase 6 — Spring Security
| Module | Key Concepts |
|--------|-------------|
| [Spring Security Architecture](src/main/java/com/rutik/systemdesign/spring/spring_security_architecture/spring_security_architecture.md) | SecurityFilterChain, AuthenticationManager, SecurityContext, CSRF, CORS, method security |
| [Spring Security JWT & OAuth2](src/main/java/com/rutik/systemdesign/spring/spring_security_jwt_oauth/spring_security_jwt_oauth.md) | JWT validation, OAuth2 resource server, PKCE, Spring Authorization Server, token introspection |
| [Spring Session](src/main/java/com/rutik/systemdesign/spring/spring_session/spring_session.md) | SessionRepositoryFilter, Redis and JDBC backends, session fixation, concurrent-session control, WebSession, JWT vs stateful tradeoff |

#### Phase 7 — Spring Cloud & Messaging
| Module | Key Concepts |
|--------|-------------|
| [Spring Events & Scheduling](src/main/java/com/rutik/systemdesign/spring/spring_events_and_scheduling/spring_events_and_scheduling.md) | ApplicationEventPublisher, @EventListener, @TransactionalEventListener, @Scheduled, ShedLock |
| [Spring Concurrency and Context Propagation](src/main/java/com/rutik/systemdesign/spring/spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md) | TaskExecutor, @Async resolution, virtual threads and HikariCP, @ConcurrencyLimit, SecurityContext, MDC and Observation propagation |
| [Spring Cloud Config](src/main/java/com/rutik/systemdesign/spring/spring_cloud_config/spring_cloud_config.md) | Config Server, spring.config.import, @RefreshScope, Spring Cloud Bus, Vault integration, config encryption |
| [Spring Cloud Patterns](src/main/java/com/rutik/systemdesign/spring/spring_cloud_patterns/spring_cloud_patterns.md) | Spring Cloud Gateway, Resilience4j, OpenFeign, Eureka, load balancer, Framework 7 core @Retryable/@ConcurrencyLimit |
| [Spring Messaging](src/main/java/com/rutik/systemdesign/spring/spring_messaging/spring_messaging.md) | @KafkaListener, @RabbitListener, message converters, dead-letter queues, idempotency |
| [Spring WebSocket & STOMP](src/main/java/com/rutik/systemdesign/spring/spring_websocket_stomp/spring_websocket_stomp.md) | WebSocket handshake, STOMP over WebSocket, simple vs external broker relay, SockJS, per-user destinations, scaling |
| [Spring Batch](src/main/java/com/rutik/systemdesign/spring/spring_batch/spring_batch.md) | Job/Step/chunk model, ItemReader/Processor/Writer, JobRepository, @StepScope, partitioning, skip/retry |
| [Spring Integration](src/main/java/com/rutik/systemdesign/spring/spring_integration/spring_integration.md) | EIP: channels, adapters/gateways, router/splitter/aggregator/transformer, Java DSL; contrast with spring_messaging |
| [Spring Modulith](src/main/java/com/rutik/systemdesign/spring/spring_modulith/spring_modulith.md) | Modular monolith: @ApplicationModule, ArchUnit verification, @ApplicationModuleListener, event publication registry, module tests, docs |
| [Spring AI](src/main/java/com/rutik/systemdesign/spring/spring_ai/spring_ai.md) | ChatClient fluent API, prompt templates, structured output, VectorStore + RAG advisors, @Tool function calling, MCP server and client (Spring AI 2.1) |

#### Phase 8 — Testing & Production
| Module | Key Concepts |
|--------|-------------|
| [Spring Testing](src/main/java/com/rutik/systemdesign/spring/spring_testing/spring_testing.md) | @SpringBootTest, test slices, MockMvc, RestTestClient, @MockitoBean, @ServiceConnection, Testcontainers |
| [Spring Performance](src/main/java/com/rutik/systemdesign/spring/spring_performance/spring_performance.md) | HikariCP tuning, lazy init, CDS, JDK AOT cache, CRaC, GraalVM native, virtual threads |
| [Observability & Tracing](src/main/java/com/rutik/systemdesign/spring/observability_and_tracing/observability_and_tracing.md) | Micrometer Observation API, Micrometer Tracing + OTLP, W3C traceparent, structured logging |
| [Spring Native & GraalVM](src/main/java/com/rutik/systemdesign/spring/spring_native_graalvm/spring_native_graalvm.md) | AOT processing, reachability metadata/hints, build-time vs runtime init, tracing agent, startup/memory vs peak-throughput tradeoff |
| [Spring Boot in Containers and on Kubernetes](src/main/java/com/rutik/systemdesign/spring/spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md) | Layered jars, build-image, AOT cache in the image, heap in a container, graceful shutdown, Spring Cloud Kubernetes |
| [Spring Boot 4 Migration](src/main/java/com/rutik/systemdesign/spring/spring_boot_4_migration/spring_boot_4_migration.md) | Boot 3.5 to 4.x: modular starters, package relocations, Jackson 3, JSpecify, `@MockitoBean`, OpenRewrite |

#### Spring Case Studies
| Case Study | Core Concepts |
|------------|--------------|
| [Design a Multi-Tenant SaaS API](src/main/java/com/rutik/systemdesign/spring/case_studies/design_multitenant_api.md) | Request-scoped beans, per-tenant data sources, dynamic routing, security context propagation |
| [Design an Event-Driven Microservice](src/main/java/com/rutik/systemdesign/spring/case_studies/design_event_driven_microservice.md) | Spring Kafka, transactional outbox, idempotent consumers, Saga choreography |
| [Design a Reactive API Gateway](src/main/java/com/rutik/systemdesign/spring/case_studies/design_api_gateway.md) | Spring Cloud Gateway, WebFlux, global filters, Resilience4j circuit breaker, JWT relay |
| [Design a Spring Batch Pipeline](src/main/java/com/rutik/systemdesign/spring/case_studies/design_batch_pipeline.md) | Job/Step/chunk model, partitioning, skip/retry, JobRepository, remote chunking |
| [Design a Distributed Cache](src/main/java/com/rutik/systemdesign/spring/case_studies/design_distributed_caching.md) | Two-level cache, Redis Pub/Sub invalidation, stampede prevention, @Cacheable |
| [Design a Distributed Rate Limiter](src/main/java/com/rutik/systemdesign/spring/case_studies/design_distributed_rate_limiter_spring.md) | Redis token bucket Lua script, OncePerRequestFilter, fail-open fallback |
| [Design an OAuth2 Authorization Server](src/main/java/com/rutik/systemdesign/spring/case_studies/design_oauth2_authorization_server.md) | Spring Authorization Server, PKCE, refresh token rotation, JWKS key rollover |
| [Design an Idempotent Payment API](src/main/java/com/rutik/systemdesign/spring/case_studies/design_idempotent_payment_api.md) | Idempotency keys, outbox pattern, pg_advisory_xact_lock, exactly-once semantics |
| [Design a Real-Time Notification Service](src/main/java/com/rutik/systemdesign/spring/case_studies/design_realtime_notification_service.md) | WebSocket + SSE, Redis Pub/Sub fan-out, virtual threads, Redis ZSET history |
| [Design an MCP Tool Platform](src/main/java/com/rutik/systemdesign/spring/case_studies/design_mcp_tool_platform.md) | Spring AI MCP server, `@McpTool` on ordinary beans, scope-filtered `tools/list`, RFC 8693 token exchange |
| [Extract a Module from a Modulith](src/main/java/com/rutik/systemdesign/spring/case_studies/design_modulith_to_microservices_extraction.md) | Event publication registry to Kafka, weighted strangler routes, logical replication, PostgreSQL write fence, rollback |
| [Design a Multi-Tenant RAG Service](src/main/java/com/rutik/systemdesign/spring/case_studies/design_rag_service_spring_ai.md) | Spring AI advisors, pgvector with row-level security, model routing, token budget, provider fallback |
| [Upgrade a Fleet from Boot 3.5 to 4.2](src/main/java/com/rutik/systemdesign/spring/case_studies/design_boot4_fleet_upgrade.md) | Platform BOM, pinned OpenRewrite recipes, Jackson 3 wire compatibility, canary waves |

See the [Spring Master Index](src/main/java/com/rutik/systemdesign/spring/README.md) for the full 8-phase learning path, version matrix, and cross-reference map.

---

### Python — Senior Engineer & Interview Prep Guide

A comprehensive, one-stop reference for mastering **pure Python** — from language internals and CPython mechanics (reference counting, generational GC, the GIL, metaclasses) through asyncio and structured concurrency, the type system, performance profiling, testing, and packaging. Everything a senior Python software engineer is expected to know in technical interviews. For the FastAPI/ASGI web stack, see the **FastAPI** section below.

#### Phase 1 — Language Core & Data Model
| Module | Key Concepts |
|--------|-------------|
| [Data Model & Objects](src/main/java/com/rutik/systemdesign/python/data_model_and_objects/data_model_and_objects.md) | Dunder methods, `__slots__`, MRO/C3 linearization, operator overloading, hashing/equality contract |
| [Core Language Idioms](src/main/java/com/rutik/systemdesign/python/core_language_idioms/core_language_idioms.md) | Mutability vs identity, EAFP vs LBYL, comprehensions, walrus `:=`, `match`/`case` (3.10) |
| [The Import System](src/main/java/com/rutik/systemdesign/python/the_import_system/the_import_system.md) | Finders, loaders, `sys.path`, packages vs namespace packages, circular imports, import-time side effects |
| [Iterators & Generators](src/main/java/com/rutik/systemdesign/python/iterators_and_generators/iterators_and_generators.md) | Iterator protocol, `yield`/`yield from`, lazy pipelines, `itertools`, generator coroutines |
| [Decorators & Closures](src/main/java/com/rutik/systemdesign/python/decorators_and_closures/decorators_and_closures.md) | Closures, function/class/parametrized decorators, `functools.wraps/lru_cache/cached_property` |
| [Context Managers & Exceptions](src/main/java/com/rutik/systemdesign/python/context_managers_and_exceptions/context_managers_and_exceptions.md) | `contextlib`, `ExitStack`, async CMs, `ExceptionGroup`/`except*` (3.11), traceback manipulation |
| [Collections & Data Structures](src/main/java/com/rutik/systemdesign/python/collections_and_data_structures/collections_and_data_structures.md) | `list`/`dict`/`set` internals, `collections` module, `heapq`, `bisect`, Big-O |
| [Dataclasses, Enums & Data Modeling](src/main/java/com/rutik/systemdesign/python/dataclasses_enums_and_data_modeling/dataclasses_enums_and_data_modeling.md) | `dataclass` fields and defaults, `slots`, frozen instances, `Enum`/`StrEnum`, and when to reach for Pydantic |
| [Strings, Bytes, Encoding & Regex](src/main/java/com/rutik/systemdesign/python/strings_bytes_encoding_and_regex/strings_bytes_encoding_and_regex.md) | `str` vs `bytes`, Unicode/codecs, `re` engine, catastrophic backtracking |
| [File I/O & Serialization](src/main/java/com/rutik/systemdesign/python/file_io_and_serialization/file_io_and_serialization.md) | `pathlib`, text/binary I/O, `json`/`csv`, `pickle` security |

#### Phase 2 — CPython Internals & Type System
| Module | Key Concepts |
|--------|-------------|
| [CPython Memory Model](src/main/java/com/rutik/systemdesign/python/cpython_memory_model/cpython_memory_model.md) | Reference counting, generational GC, `PyObject` header, arenas/pools/blocks, interning |
| [GIL & Free-Threading](src/main/java/com/rutik/systemdesign/python/the_gil_and_free_threading/the_gil_and_free_threading.md) | GIL mechanics, GIL release points, contention profiling, PEP 703 (3.13), sub-interpreters |
| [Metaclasses & Metaprogramming](src/main/java/com/rutik/systemdesign/python/metaclasses_and_metaprogramming/metaclasses_and_metaprogramming.md) | `type()`, metaclasses, `__init_subclass__`, descriptors (non-data/data), `__getattr__` |
| [Type System & Typing](src/main/java/com/rutik/systemdesign/python/the_type_system_and_typing/the_type_system_and_typing.md) | Type hints, generics, `Protocol`, `TypeVar`/`ParamSpec`, variance, PEP 695 (3.12), mypy/pyright |
| [Performance & Profiling](src/main/java/com/rutik/systemdesign/python/performance_and_profiling/performance_and_profiling.md) | `cProfile`/`dis`, CPython 3.11+ speedups, Cython/mypyc/C extensions, common slow patterns |
| [C Extensions and Native Interop](src/main/java/com/rutik/systemdesign/python/c_extensions_and_native_interop/c_extensions_and_native_interop.md) | CPython C API, `ctypes`/`cffi`, Cython, PyO3, the GIL boundary, and packaging native wheels |
| [Functional Programming](src/main/java/com/rutik/systemdesign/python/functional_programming/functional_programming.md) | `map`/`filter`/`reduce`, `functools`, immutability, currying/partial, comprehension vs generator perf |

#### Phase 3 — Concurrency, Async & Quality
| Module | Key Concepts |
|--------|-------------|
| [Threading & Multiprocessing](src/main/java/com/rutik/systemdesign/python/threading_and_multiprocessing/threading_and_multiprocessing.md) | `threading`, GIL impact, `multiprocessing`, `concurrent.futures`, shared memory, pickling |
| [asyncio & Event Loop](src/main/java/com/rutik/systemdesign/python/asyncio_and_event_loop/asyncio_and_event_loop.md) | Coroutines, event-loop internals, `gather`/`wait`, `TaskGroup` (3.11), structured concurrency |
| [Async Patterns & Pitfalls](src/main/java/com/rutik/systemdesign/python/async_patterns_and_pitfalls/async_patterns_and_pitfalls.md) | Blocking-in-async detection, `run_in_executor`, backpressure, async generators, retries |
| [Design Patterns in Python](src/main/java/com/rutik/systemdesign/python/design_patterns_in_python/design_patterns_in_python.md) | Pythonic GoF, singleton via module, strategy via callables, anti-patterns |
| [stdlib: datetime & Logging](src/main/java/com/rutik/systemdesign/python/stdlib_datetime_and_logging/stdlib_datetime_and_logging.md) | `datetime`/`zoneinfo`/tz pitfalls, structured logging, `argparse`, `subprocess` |
| [Testing with pytest](src/main/java/com/rutik/systemdesign/python/testing_with_pytest/testing_with_pytest.md) | pytest, fixtures/scopes, `parametrize`, `monkeypatch`, `hypothesis`, `pytest-asyncio` |
| [Packaging & Project Tooling](src/main/java/com/rutik/systemdesign/python/packaging_and_project_tooling/packaging_and_project_tooling.md) | `pyproject.toml`, `uv`/poetry/pip, `ruff`/mypy, wheels/sdist, dependency resolution |
| [Debugging & Introspection](src/main/java/com/rutik/systemdesign/python/debugging_and_introspection/debugging_and_introspection.md) | `pdb`/`breakpoint()`, `faulthandler`, `inspect`, `sys.monitoring`, attaching to a live process (`sys.remote_exec`, py-spy) |

Python also ships 6 pure-Python case studies; see the [Python case-study index](src/main/java/com/rutik/systemdesign/python/case_studies/case_studies.md).

See the [Python Master Index](src/main/java/com/rutik/systemdesign/python/README.md) for the full learning path, version matrix, build tracker, and cross-reference map.

---

### FastAPI — Senior Engineer & Interview Prep Guide

A comprehensive, one-stop reference for mastering **FastAPI** and the **ASGI** production stack — from Starlette/Uvicorn fundamentals and Pydantic v2 through routing, dependency injection, and middleware, to production concerns (async SQLAlchemy, JWT/OAuth2, WebSockets/streaming, task queues, observability, K8s deployment, and OWASP hardening). Everything a senior backend engineer building Python APIs is expected to know in technical interviews.

#### Phase 1 — FastAPI Core & ASGI
| Module | Key Concepts |
|--------|-------------|
| [FastAPI Fundamentals & ASGI](src/main/java/com/rutik/systemdesign/fastapi/fastapi_fundamentals_asgi/fastapi_fundamentals_asgi.md) | ASGI vs WSGI, Starlette, Uvicorn, `lifespan`, ASGI 3 scope/receive/send, auto OpenAPI/Swagger |
| [Python API Framework Landscape](src/main/java/com/rutik/systemdesign/fastapi/python_api_framework_landscape/python_api_framework_landscape.md) | FastAPI vs Django/DRF vs Flask vs Litestar vs Starlette — ASGI vs WSGI and how to justify a choice |
| [Pydantic v2 — Deep Dive](src/main/java/com/rutik/systemdesign/fastapi/pydantic_v2_deep_dive/pydantic_v2_deep_dive.md) | Validation/serialization, `@field_validator`, `pydantic-core` Rust, v1→v2 migration, `BaseSettings` |
| [Routing & Request Handling](src/main/java/com/rutik/systemdesign/fastapi/routing_and_request_handling/routing_and_request_handling.md) | Path operations, `APIRouter`, response models, status codes, content negotiation |
| [Dependency Injection in FastAPI](src/main/java/com/rutik/systemdesign/fastapi/dependency_injection_in_fastapi/dependency_injection_in_fastapi.md) | `Depends`, sub-dependencies, `yield` deps, caching/scopes, `dependency_overrides` for tests |
| [Middleware & Lifecycle](src/main/java/com/rutik/systemdesign/fastapi/middleware_and_lifecycle/middleware_and_lifecycle.md) | Middleware stack, `BackgroundTasks`, CORS/GZip, custom middleware, exception handler ordering |
| [Configuration & Settings](src/main/java/com/rutik/systemdesign/fastapi/configuration_and_settings_management/configuration_and_settings_management.md) | `pydantic-settings`, 12-factor config, env vars/secrets, layered settings, per-env overrides |

#### Phase 2 — FastAPI Production Concerns
| Module | Key Concepts |
|--------|-------------|
| [Async Database & SQLAlchemy](src/main/java/com/rutik/systemdesign/fastapi/async_database_sqlalchemy/async_database_sqlalchemy.md) | SQLAlchemy 2.0 async, `AsyncSession`, Alembic, SQLModel, session-per-request via `Depends`, N+1 |
| [Authentication & Security](src/main/java/com/rutik/systemdesign/fastapi/authentication_and_security/authentication_and_security.md) | OAuth2 password flow, JWT, scopes, passlib/bcrypt/argon2, OIDC, security deps, CSRF/CORS |
| [Error Handling & Validation](src/main/java/com/rutik/systemdesign/fastapi/error_handling_and_validation/error_handling_and_validation.md) | `HTTPException`, custom handlers, `RequestValidationError`, RFC 7807 Problem Details |
| [Testing FastAPI](src/main/java/com/rutik/systemdesign/fastapi/testing_fastapi/testing_fastapi.md) | `TestClient`, `httpx.AsyncClient`, `pytest-asyncio`, `dependency_overrides`, transactional rollback |
| [WebSockets, SSE & Streaming](src/main/java/com/rutik/systemdesign/fastapi/websockets_sse_and_streaming/websockets_sse_and_streaming.md) | WebSockets, SSE, `StreamingResponse`, Redis pub/sub fan-out, connection registry, backpressure |
| [Serving LLM and AI Workloads](src/main/java/com/rutik/systemdesign/fastapi/serving_llm_and_ai_workloads/serving_llm_and_ai_workloads.md) | Streaming completions, backpressure, cancellation, token budgets, and MCP servers from FastAPI |
| [Background Jobs & Task Queues](src/main/java/com/rutik/systemdesign/fastapi/background_jobs_and_task_queues/background_jobs_and_task_queues.md) | `BackgroundTasks` vs Celery vs ARQ vs Dramatiq, idempotency, retries, dead-letter queues |
| [HTTP Clients & External APIs](src/main/java/com/rutik/systemdesign/fastapi/http_clients_and_external_apis/http_clients_and_external_apis.md) | `httpx`/`aiohttp` async clients, connection pooling, retries/backoff, circuit breakers |
| [Message Queues & Event-Driven](src/main/java/com/rutik/systemdesign/fastapi/message_queues_and_event_driven/message_queues_and_event_driven.md) | `aiokafka`/`aio-pika`, outbox pattern, consumer groups, idempotent consumers |

#### Phase 3 — Deployment, Observability & Scale
| Module | Key Concepts |
|--------|-------------|
| [Production Deployment & Scaling](src/main/java/com/rutik/systemdesign/fastapi/production_deployment_and_scaling/production_deployment_and_scaling.md) | Gunicorn+Uvicorn workers, worker tuning, container/K8s, graceful shutdown, ASGI scaling |
| [Observability & Monitoring](src/main/java/com/rutik/systemdesign/fastapi/observability_and_monitoring/observability_and_monitoring.md) | Structured logging, OpenTelemetry tracing, Prometheus metrics, health/readiness probes |
| [Caching & Performance](src/main/java/com/rutik/systemdesign/fastapi/caching_and_performance/caching_and_performance.md) | Redis caching, response/in-process caching, connection pooling, async perf pitfalls |
| [API Design & Versioning](src/main/java/com/rutik/systemdesign/fastapi/api_design_and_versioning/api_design_and_versioning.md) | REST best practices, versioning, cursor pagination, rate limiting in FastAPI, idempotency keys |
| [Security Hardening & OWASP](src/main/java/com/rutik/systemdesign/fastapi/security_hardening_and_owasp/security_hardening_and_owasp.md) | OWASP API Top 10 in FastAPI, injection/SSRF, secrets handling, pip-audit, input validation |

#### FastAPI Case Studies
| Case Study | Core Concepts |
|------------|--------------|
| [Design a Rate-Limited API with FastAPI](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_rate_limited_api_fastapi.md) | Token-bucket via Redis Lua, `Depends`-injected limiter, async middleware, 429 error handling |
| [Design a Multi-Tenant SaaS API](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_multi_tenant_saas_api.md) | Async SQLAlchemy tenant isolation, JWT/RBAC, `Depends` scoping, schema-per-tenant |
| [Design a Real-Time Chat System](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_realtime_chat_fastapi.md) | WebSockets, Redis pub/sub fan-out, connection registry, backpressure |
| [Design an Async Task Queue System](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_async_task_queue.md) | ARQ/Celery, idempotency, retries with exponential backoff, dead-letter queues |
| [Design an Async Web Scraper](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_async_web_scraper.md) | asyncio + aiohttp, `Semaphore`, producer/consumer, politeness/crawl budget |
| [Design an ML Inference API (FastAPI)](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_ml_inference_api_fastapi.md) | Async model serving, micro-batching, async cache, `lifespan` model loading, streaming responses |
| [Design an LLM Gateway](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_llm_gateway_fastapi.md) | Virtual keys, per-tenant token budgets, provider routing and failover, streaming cancellation |
| [Design a File Upload and Media API](src/main/java/com/rutik/systemdesign/fastapi/case_studies/design_file_upload_and_media_api.md) | `UploadFile` spill threshold, presigned S3 PUT, multipart and resumable uploads, virus scanning before promotion |

See the [FastAPI Master Index](src/main/java/com/rutik/systemdesign/fastapi/README.md) for the full learning path, version matrix, and cross-reference map.

---

### Go — Senior Engineer & Interview Prep Guide

A guide to **pure Go** — the language nearly every system in the DevOps and Technologies sections is written in (Kubernetes, Docker, Terraform, Prometheus, etcd, Consul, Vault, Cilium). Covers the language core, the GMP scheduler and the memory model, the runtime and its concurrent garbage collector, escape analysis and profiling, and the production-grade standard library that makes a Go service a single static binary. Targets **Go 1.27** (released 2026-08-19).

#### Phase 1 — Language Core
| Module | Key Concepts |
|--------|-------------|
| [Go Fundamentals & Idioms](src/main/java/com/rutik/systemdesign/go/go_fundamentals_and_idioms/go_fundamentals_and_idioms.md) | Zero values, `:=` shadowing, `defer` LIFO and argument evaluation at defer time, value semantics, `iota` |
| [Data Structures & Memory Layout](src/main/java/com/rutik/systemdesign/go/data_structures_and_memory_layout/data_structures_and_memory_layout.md) | Slice header (ptr/len/cap), `append` aliasing, Swiss-table maps, string vs `[]byte` vs `rune`, struct padding |
| [Interfaces, Methods & Embedding](src/main/java/com/rutik/systemdesign/go/interfaces_methods_and_embedding/interfaces_methods_and_embedding.md) | Method sets, pointer vs value receivers, the typed-nil trap, `itab`, embedding, `io.Reader`/`io.Writer` |
| [Errors & Panics](src/main/java/com/rutik/systemdesign/go/errors_and_panics/errors_and_panics.md) | Errors as values, `%w` wrapping, `errors.Is`/`As`/`Join`/`AsType`, panic/recover boundary discipline |
| [Generics & Type Parameters](src/main/java/com/rutik/systemdesign/go/generics_and_type_parameters/generics_and_type_parameters.md) | Type parameters, `~` approximation, inference limits, `comparable`, generic methods, when NOT to use them |
| [Packages, Modules & Tooling](src/main/java/com/rutik/systemdesign/go/packages_modules_and_tooling/packages_modules_and_tooling.md) | `go.mod`, minimal version selection, checksum DB, workspaces, build tags, `go fix` modernizers |

#### Phase 2 — Concurrency
| Module | Key Concepts |
|--------|-------------|
| [Goroutines & the Scheduler](src/main/java/com/rutik/systemdesign/go/goroutines_and_the_scheduler/goroutines_and_the_scheduler.md) | GMP model, run queues and work stealing, `sysmon`, async preemption, 2 KB stacks, container-aware `GOMAXPROCS` |
| [Channels & `select`](src/main/java/com/rutik/systemdesign/go/channels_and_select/channels_and_select.md) | `hchan` internals, buffered vs unbuffered handoff, close semantics, nil-channel disabling, directional types |
| [Sync Primitives & the Memory Model](src/main/java/com/rutik/systemdesign/go/sync_primitives_and_memory_model/sync_primitives_and_memory_model.md) | `Mutex` starvation mode, `RWMutex` writer starvation, typed atomics, `sync.Map`, `sync.Pool`, `-race` |
| [Context & Cancellation](src/main/java/com/rutik/systemdesign/go/context_and_cancellation/context_and_cancellation.md) | The context tree, `WithTimeout`/`WithCancelCause`, deadline propagation across RPCs, the `Value` abuse rule |
| [Concurrency Patterns & Pitfalls](src/main/java/com/rutik/systemdesign/go/concurrency_patterns_and_pitfalls/concurrency_patterns_and_pitfalls.md) | Pipelines, bounded worker pools, `errgroup`, goroutine leaks and the `goroutineleak` profile, graceful shutdown |

#### Phase 3 — Runtime & Performance
| Module | Key Concepts |
|--------|-------------|
| [The Runtime & Garbage Collector](src/main/java/com/rutik/systemdesign/go/the_runtime_and_garbage_collector/the_runtime_and_garbage_collector.md) | Tricolor mark-sweep, hybrid write barrier, the pacer, `GOGC` vs `GOMEMLIMIT`, Green Tea GC |
| [Escape Analysis & Performance](src/main/java/com/rutik/systemdesign/go/escape_analysis_and_performance/escape_analysis_and_performance.md) | `-gcflags=-m`, stack vs heap, interface boxing, PGO, inlining budget, bounds-check elimination |
| [Profiling & Tracing](src/main/java/com/rutik/systemdesign/go/profiling_and_tracing/profiling_and_tracing.md) | `net/http/pprof`, CPU/heap/block/mutex/goroutine profiles, pprof labels, `benchstat`, continuous profiling |
| [Testing, Benchmarking & Fuzzing](src/main/java/com/rutik/systemdesign/go/testing_benchmarking_and_fuzzing/testing_benchmarking_and_fuzzing.md) | Table-driven tests, `t.Cleanup`, `httptest`, `testing/synctest`, native fuzzing, `b.Loop`, golden files |

#### Phase 4 — Standard Library & Services
| Module | Key Concepts |
|--------|-------------|
| [`net/http` Server](src/main/java/com/rutik/systemdesign/go/net_http_server/net_http_server.md) | `ServeMux` method and wildcard patterns, middleware as closures, all four `Server` timeouts, `Shutdown`, HTTP/2 |
| [HTTP Clients & Resilience](src/main/java/com/rutik/systemdesign/go/http_clients_and_resilience/http_clients_and_resilience.md) | `Transport` pooling and the `MaxIdleConnsPerHost = 2` default, the unclosed-body fd leak, retries, `httptrace` |
| [JSON & Serialization](src/main/java/com/rutik/systemdesign/go/json_and_serialization/json_and_serialization.md) | Reflection cost, struct tags, `omitempty` vs `omitzero`, streaming `Decoder`, `encoding/json/v2` and `jsontext` |
| [`database/sql` & Data Access](src/main/java/com/rutik/systemdesign/go/database_sql_and_data_access/database_sql_and_data_access.md) | The pool that is not a driver: conn limits and lifetimes, the `rows.Close()` leak, pgbouncer, `pgx`/`sqlc`/GORM |
| [gRPC & Protobuf in Go](src/main/java/com/rutik/systemdesign/go/grpc_and_protobuf_in_go/grpc_and_protobuf_in_go.md) | `protoc-gen-go`, the four RPC modes, unary and stream interceptors, `status`/`codes`, deadlines, `connect-go`, buf |
| [Observability & OpenTelemetry](src/main/java/com/rutik/systemdesign/go/observability_and_opentelemetry/observability_and_opentelemetry.md) | `log/slog` handlers and context attrs, OTel Go SDK, propagation through `context`, `runtime/metrics`, cardinality |

#### Phase 5 — Interop, Judgment & Production
| Module | Key Concepts |
|--------|-------------|
| [Time, I/O & Stdlib Essentials](src/main/java/com/rutik/systemdesign/go/time_io_and_stdlib_essentials/time_io_and_stdlib_essentials.md) | Monotonic vs wall clock, `Timer`/`Ticker` leaks, the `io` interface algebra, `bufio`, `signal.NotifyContext`, `embed` |
| [Reflection & `unsafe`](src/main/java/com/rutik/systemdesign/go/reflection_and_unsafe/reflection_and_unsafe.md) | `reflect.Type`/`Value`, settability, the three laws of reflect, `unsafe.Pointer`'s valid patterns, `go:linkname` |
| [cgo & FFI](src/main/java/com/rutik/systemdesign/go/cgo_and_ffi/cgo_and_ffi.md) | The cgo calling convention and its per-call cost, pointer-passing rules, `CGO_ENABLED=0`, `purego`, WASM/`wasip1` |
| [Idiomatic API & Package Design](src/main/java/com/rutik/systemdesign/go/idiomatic_api_and_package_design/idiomatic_api_and_package_design.md) | Accept interfaces return structs, consumer-defined interfaces, functional options, `internal/`, DI without a framework |
| [Build, Deployment & Supply Chain](src/main/java/com/rutik/systemdesign/go/build_deployment_and_supply_chain/build_deployment_and_supply_chain.md) | Static builds, distroless images (~10-20 MB), `-ldflags`/`-trimpath`, cross-compilation, `govulncheck`, SBOM |
| [Go vs Java vs Python](src/main/java/com/rutik/systemdesign/go/go_vs_java_and_python/go_vs_java_and_python.md) | CSP vs virtual threads vs asyncio, concurrent GC vs G1/ZGC vs refcounting, error values vs exceptions, which to pick |

#### Go Case Studies
| Case Study | Focus |
|-----------|-------|
| [Design a High-Throughput Ingest Service](src/main/java/com/rutik/systemdesign/go/case_studies/design_a_high_throughput_ingest_service.md) | 500k events/s in one binary: zero-allocation hot path, bounded workers, sharded batching, `GOMEMLIMIT`, backpressure |
| [Design a Kubernetes Controller](src/main/java/com/rutik/systemdesign/go/case_studies/design_a_kubernetes_controller.md) | `controller-runtime` reconcile loop, informers, workqueue, CRDs, leader election, idempotent reconcile, finalizers |
| [Design a Realtime WebSocket Fan-out](src/main/java/com/rutik/systemdesign/go/case_studies/design_a_realtime_websocket_fanout.md) | 1M connections in one process: goroutine cost arithmetic, sharded hub, write-buffer pooling, slow-consumer eviction |
| [Design a Cross-Platform CLI Tool](src/main/java/com/rutik/systemdesign/go/case_studies/design_a_cross_platform_cli_tool.md) | Single-binary CLI: command tree, config precedence, TTY detection, `signal.NotifyContext`, release matrix |
| [Design a gRPC Edge Proxy](src/main/java/com/rutik/systemdesign/go/case_studies/design_a_grpc_edge_proxy.md) | L7 Go proxy: dynamic config, per-RPC interceptors, hot reload, `SO_REUSEPORT` zero-downtime restart, p99 under GC |
| [Design an Embedded KV Store](src/main/java/com/rutik/systemdesign/go/case_studies/design_an_embedded_kv_store.md) | LSM/WAL in Go: mmap vs `read`, why millions of live pointers wreck GC scan time, off-heap value logs, crash recovery |

See the [Go Master Index](src/main/java/com/rutik/systemdesign/go/README.md) for the full learning path, the Senior/Principal tiers, and the cross-reference map.

---

### Rust - Senior Engineer & Interview Prep Guide

A guide to **Rust the language and its runtime ecosystem**: ownership and lifetimes, traits and generics, unsafe code and FFI, `Send`/`Sync` and atomics, futures and Tokio, performance and verification with Miri, the axum, tonic and sqlx service stack, `no_std` and WebAssembly, and the cargo supply chain. 30 modules across 6 phases, 4 deep-dive sub-files, 7 case studies and 2 cross-cutting files. Link-only: it links to `cs_fundamentals/` for theory, `python/` for the Python side of PyO3, and `go/` and `backend/` for the shared concepts, and does not teach them again. Targets **Rust 1.99.1** on edition 2024. Versions are pinned in the section's CLAUDE.md, fetched 2026-11-06.

| Phase | Modules |
|-------|---------|
| 1 - Ownership and the Type System | [Ownership, Borrowing and RAII](src/main/java/com/rutik/systemdesign/rust/ownership_borrowing_and_raii/ownership_borrowing_and_raii.md), [Lifetimes and the Borrow Checker](src/main/java/com/rutik/systemdesign/rust/lifetimes_and_the_borrow_checker/lifetimes_and_the_borrow_checker.md), [Traits, Generics and Trait Objects](src/main/java/com/rutik/systemdesign/rust/traits_generics_and_trait_objects/traits_generics_and_trait_objects.md), [Enums, Pattern Matching and Type-Driven Design](src/main/java/com/rutik/systemdesign/rust/enums_pattern_matching_and_type_driven_design/enums_pattern_matching_and_type_driven_design.md), [Error Handling and Panics](src/main/java/com/rutik/systemdesign/rust/error_handling_and_panics/error_handling_and_panics.md), [Collections and Strings](src/main/java/com/rutik/systemdesign/rust/collections_and_strings/collections_and_strings.md), [Closures and Iterators](src/main/java/com/rutik/systemdesign/rust/closures_and_iterators/closures_and_iterators.md), [Smart Pointers and Interior Mutability](src/main/java/com/rutik/systemdesign/rust/smart_pointers_and_interior_mutability/smart_pointers_and_interior_mutability.md), [Modules, Crates and Cargo](src/main/java/com/rutik/systemdesign/rust/modules_crates_and_cargo/modules_crates_and_cargo.md) |
| 2 - Metaprogramming, Unsafe and Interop | [Macros: Declarative and Procedural](src/main/java/com/rutik/systemdesign/rust/macros_declarative_and_procedural/macros_declarative_and_procedural.md), [Unsafe Rust and Undefined Behavior](src/main/java/com/rutik/systemdesign/rust/unsafe_rust_and_undefined_behavior/unsafe_rust_and_undefined_behavior.md), [FFI and Language Interop](src/main/java/com/rutik/systemdesign/rust/ffi_and_language_interop/ffi_and_language_interop.md) |
| 3 - Concurrency and Async | [Threads, Send/Sync and Locks](src/main/java/com/rutik/systemdesign/rust/threads_send_sync_and_locks/threads_send_sync_and_locks.md), [Channels, Atomics and Shared State](src/main/java/com/rutik/systemdesign/rust/channels_atomics_and_shared_state/channels_atomics_and_shared_state.md), [Async, Futures and Pinning](src/main/java/com/rutik/systemdesign/rust/async_futures_and_pinning/async_futures_and_pinning.md), [Async Runtimes and Executors](src/main/java/com/rutik/systemdesign/rust/async_runtimes_and_executors/async_runtimes_and_executors.md), [Async Cancellation and Pitfalls](src/main/java/com/rutik/systemdesign/rust/async_cancellation_and_pitfalls/async_cancellation_and_pitfalls.md) |
| 4 - Performance and Verification | [Performance and Zero-Cost Abstractions](src/main/java/com/rutik/systemdesign/rust/performance_and_zero_cost_abstractions/performance_and_zero_cost_abstractions.md), [Profiling and Benchmarking](src/main/java/com/rutik/systemdesign/rust/profiling_and_benchmarking/profiling_and_benchmarking.md), [Testing, Fuzzing and Miri](src/main/java/com/rutik/systemdesign/rust/testing_fuzzing_and_miri/testing_fuzzing_and_miri.md) |
| 5 - Services and Ecosystem | [Web Services: axum, tower and hyper](src/main/java/com/rutik/systemdesign/rust/web_services_axum_tower_and_hyper/web_services_axum_tower_and_hyper.md), [Serde and Serialization](src/main/java/com/rutik/systemdesign/rust/serde_and_serialization/serde_and_serialization.md), [Databases: sqlx and diesel](src/main/java/com/rutik/systemdesign/rust/databases_sqlx_and_diesel/databases_sqlx_and_diesel.md), [gRPC with tonic](src/main/java/com/rutik/systemdesign/rust/grpc_with_tonic/grpc_with_tonic.md), [Observability: tracing and OpenTelemetry](src/main/java/com/rutik/systemdesign/rust/observability_tracing_and_opentelemetry/observability_tracing_and_opentelemetry.md) |
| 6 - Platforms, Judgment and Production | [Embedded Rust and Bare Metal](src/main/java/com/rutik/systemdesign/rust/embedded_rust_and_bare_metal/embedded_rust_and_bare_metal.md), [WebAssembly and WASI](src/main/java/com/rutik/systemdesign/rust/webassembly_and_wasi/webassembly_and_wasi.md), [Library API Design and Semver](src/main/java/com/rutik/systemdesign/rust/library_api_design_and_semver/library_api_design_and_semver.md), [Rust Build, Deployment and Supply Chain](src/main/java/com/rutik/systemdesign/rust/build_deployment_and_supply_chain/build_deployment_and_supply_chain.md), [Rust vs C++, Go, Java and Python](src/main/java/com/rutik/systemdesign/rust/rust_vs_cpp_go_java_and_python/rust_vs_cpp_go_java_and_python.md) |

Sub-files: [monomorphization_vtables_and_dispatch_cost](src/main/java/com/rutik/systemdesign/rust/traits_generics_and_trait_objects/monomorphization_vtables_and_dispatch_cost.md), [error_design_for_libraries_and_applications](src/main/java/com/rutik/systemdesign/rust/error_handling_and_panics/error_design_for_libraries_and_applications.md), [editions_toolchains_and_msrv](src/main/java/com/rutik/systemdesign/rust/modules_crates_and_cargo/editions_toolchains_and_msrv.md), [tokio_deep_dive](src/main/java/com/rutik/systemdesign/rust/async_runtimes_and_executors/tokio_deep_dive.md).

#### Rust Case Studies
| Case Study | Focus |
|-----------|-------|
| [Design a High-Performance L7 Proxy](src/main/java/com/rutik/systemdesign/rust/case_studies/design_a_high_performance_l7_proxy.md) | About 1M req/s on 32 cores and 200k connections at under 2 ms added p99: work stealing vs thread-per-core, a hyper and tower stack, `Bytes` zero-copy, arc-swap config reload, cancel-safe forwarding |
| [Design an Async Event Ingest Pipeline](src/main/java/com/rutik/systemdesign/rust/case_studies/design_an_async_event_ingest_pipeline.md) | About 500k events/s into object storage: bounded mpsc backpressure, size-or-time batching, `spawn_blocking` for compression, cancel-safe offset commit, `TaskTracker` shutdown |
| [Design a PyO3 Python Extension](src/main/java/com/rutik/systemdesign/rust/case_studies/design_a_pyo3_python_extension.md) | A native extension with about 10M monthly installs: the wheel matrix, abi3 vs per-version wheels, free-threaded wheels, release engineering, honest benchmarking. Builds on `python/c_extensions_and_native_interop` |
| [Design a Fast Developer Tool](src/main/java/com/rutik/systemdesign/rust/case_studies/design_a_fast_developer_tool.md) | A linter over 5M lines in under 1 s: parallel directory walk, mmap vs read, arena ASTs, interning, rayon, a content-hash cache, incremental recompute |
| [Design a Zero-Copy Storage Engine](src/main/java/com/rutik/systemdesign/rust/case_studies/design_a_zero_copy_storage_engine.md) | A redb/fjall-shaped KV store: lifetimes tied to read transactions, mmap soundness, io_uring with owned buffers, copy-on-write B-tree MVCC, crash consistency, Miri and loom |
| [Design an Incremental Rust Migration](src/main/java/com/rutik/systemdesign/rust/case_studies/design_an_incremental_rust_migration.md) | Moving a hot path to Rust in a 40-engineer org: a candidate scorecard, FFI seam vs service seam, review capacity, CI compile cost, unsafe policy, success metrics, rollback |
| [Design a Sensor Node Firmware](src/main/java/com/rutik/systemdesign/rust/case_studies/design_a_sensor_node_firmware.md) | `no_std` and Embassy on an MCU with 256 KB RAM: a microamp sleep budget, A/B OTA with embassy-boot, defmt and probe-rs, host-side tests, hardware-in-the-loop CI |

See the [Rust Master Index](src/main/java/com/rutik/systemdesign/rust/README.md) for the Full/Senior/Principal paths, the Decision Map and the case-study learning path.

---

### TypeScript — Senior Engineer & Interview Prep Guide

The language half of the front-end track. Covers **TypeScript as a language** — structural
typing and assignability, narrowing, generics and variance, conditional and mapped types,
the runtime boundary where types stop existing, and the compiler that checks them. Targets
**TypeScript 7.1** (2026-12-17), on the native Go compiler that 7.0 introduced.
JavaScript language semantics and the JS toolchain deliberately live in
[Frontend Platform](#frontend-platform--senior-engineer--interview-prep-guide) so they are
taught once rather than three times.

#### Phase 1 — The Type System Core
| Module | Key Concepts |
|--------|-------------|
| [TypeScript Fundamentals & tsconfig](src/main/java/com/rutik/systemdesign/typescript/typescript_fundamentals_and_tsconfig/typescript_fundamentals_and_tsconfig.md) | Erasure vs emit, `tsconfig` anatomy, the TS 6.0 strict defaults, `strict` flag-by-flag |
| [Structural Typing & Assignability](src/main/java/com/rutik/systemdesign/typescript/structural_typing_and_assignability/structural_typing_and_assignability.md) | Structural vs nominal, excess property checks and freshness, literal widening, `satisfies` |
| [Unions, Narrowing & Exhaustiveness](src/main/java/com/rutik/systemdesign/typescript/unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md) | Discriminated unions, control-flow analysis, type predicates, `unknown` vs `any` vs `never` |
| [Generics & Type Parameters](src/main/java/com/rutik/systemdesign/typescript/generics_and_type_parameters/generics_and_type_parameters.md) | Constraints, inference sites, `const` type params, `NoInfer`, overloads, variance |
| [Conditional & Mapped Types](src/main/java/com/rutik/systemdesign/typescript/conditional_and_mapped_types/conditional_and_mapped_types.md) | `infer`, distributive conditionals, key remapping, the utility types, recursion depth limits |
| [Template Literal Types & Type-Level Programming](src/main/java/com/rutik/systemdesign/typescript/template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md) | Template literal types, tuple manipulation, type-level arithmetic, and when to stop |

#### Phase 2 — The Runtime Boundary
| Module | Key Concepts |
|--------|-------------|
| [Classes, Decorators & Resource Management](src/main/java/com/rutik/systemdesign/typescript/classes_decorators_and_resource_management/classes_decorators_and_resource_management.md) | Class typing, `this` types, Stage-3-shaped decorators vs `experimentalDecorators`, `using` |
| [Asynchrony in the Type System](src/main/java/com/rutik/systemdesign/typescript/asynchrony_in_the_type_system/asynchrony_in_the_type_system.md) | `Promise<T>` variance, `Awaited` vs `PromiseLike`, `all`/`allSettled` inference, typed `AbortSignal`, `AsyncGenerator`, `await using` order |
| [Modules, Resolution & Package Exports](src/main/java/com/rutik/systemdesign/typescript/modules_resolution_and_package_exports/modules_resolution_and_package_exports.md) | ESM vs CJS, `moduleResolution`, `exports` maps, the dual-package hazard, `verbatimModuleSyntax` |
| [Declaration Files & Library Authoring](src/main/java/com/rutik/systemdesign/typescript/declaration_files_and_library_authoring/declaration_files_and_library_authoring.md) | `.d.ts` authoring, declaration merging, module augmentation, `isolatedDeclarations` |
| [Runtime Validation & Parse, Don't Validate](src/main/java/com/rutik/systemdesign/typescript/runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md) | The type/runtime gap, Zod v4, Standard Schema v1, branded types, trust boundaries |
| [TypeScript at Runtime — Node, Deno, Bun](src/main/java/com/rutik/systemdesign/typescript/typescript_at_runtime_node_deno_bun/typescript_at_runtime_node_deno_bun.md) | Node type stripping, `--erasableSyntaxOnly` and what it forbids, Deno's type-check, Bun |

#### Phase 3 — Compiler, Scale & the Server
| Module | Key Concepts |
|--------|-------------|
| [The TypeScript Compiler & Type Performance](src/main/java/com/rutik/systemdesign/typescript/the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md) | The pipeline, the TS 7 Go port, `--checkers`, union blowup, `skipLibCheck`, `--generateTrace` |
| [TypeScript for Node & Backend Services](src/main/java/com/rutik/systemdesign/typescript/typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md) | Typed HTTP servers, end-to-end contracts with tRPC and OpenAPI codegen, typed env, error types |
| [TypeScript in Large Codebases](src/main/java/com/rutik/systemdesign/typescript/typescript_in_large_codebases/typescript_in_large_codebases.md) | Project references, composite builds, enforced module boundaries, incremental CI, JS to TS migration |
| [Typed JavaScript & JSDoc](src/main/java/com/rutik/systemdesign/typescript/typed_javascript_and_jsdoc/typed_javascript_and_jsdoc.md) | `checkJs` and JSDoc syntax, `@import`, `@satisfies`/`@overload`, declaration emit from JS, JSDoc forms 7.0 dropped |
| [Compiler API & Codemods](src/main/java/com/rutik/systemdesign/typescript/compiler_api_and_codemods/compiler_api_and_codemods.md) | AST vs symbol vs type, ts-morph vs raw API vs jscodeshift, rename-safe transforms, `tsc6` and the 7.1 API |

#### Phase 4 — Practice & Judgment
| Module | Key Concepts |
|--------|-------------|
| [Testing Typed Code](src/main/java/com/rutik/systemdesign/typescript/testing_typed_code/testing_typed_code.md) | `expectTypeOf`, `tsd`, `@ts-expect-error` as an assertion, typing mocks, testing inference |
| [TypeScript Patterns & Antipatterns](src/main/java/com/rutik/systemdesign/typescript/typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md) | Branded types over `as`, containing `any`, HKT workarounds, over-abstraction, when to stop |

#### TypeScript Case Studies
| Case Study | Focus |
|-----------|-------|
| [Design a Typed SDK for a Public API](src/main/java/com/rutik/systemdesign/typescript/case_studies/design_a_typed_sdk_for_a_public_api.md) | Declaration emit, `exports` conditions, `attw`/`publint`/`tsd`, semver of types across three releases |
| [Migrate a 400k-Line JavaScript Monorepo](src/main/java/com/rutik/systemdesign/typescript/case_studies/migrate_a_400k_line_javascript_monorepo.md) | Conversion, strict flags and project references in conflict; one program first, references earned per package |
| [Design the Type Layer for a Schema-Driven Form Engine](src/main/java/com/rutik/systemdesign/typescript/case_studies/design_the_type_layer_for_a_schema_driven_form_engine.md) | Type-level inference hits the instantiation cap on one form in 420, then codegen |
| [Diagnose a Fourteen-Minute Type Check](src/main/java/com/rutik/systemdesign/typescript/case_studies/diagnose_a_fourteen_minute_type_check.md) | Three compounding causes plus a red herring, ranked by removal, proved with `--generateTrace` |
| [Design an End-to-End Contract for Three Consumers](src/main/java/com/rutik/systemdesign/typescript/case_studies/design_an_end_to_end_contract_for_three_consumers.md) | Zod single source, OpenAPI 3.1 plus 3.0 projection, `oasdiff` against 15 client snapshots |
| [Design a Typed Plugin Host](src/main/java/com/rutik/systemdesign/typescript/case_studies/design_a_typed_plugin_host.md) | Negative result: `tsc` caught 0 of 40 injected plugin bugs, load-time checks caught 36 |

See the [TypeScript Master Index](src/main/java/com/rutik/systemdesign/typescript/README.md) for the full learning path, the Senior/Principal tiers, and the cross-reference map, and the [case-study learning path](src/main/java/com/rutik/systemdesign/typescript/case_studies/case_studies.md).

---

### Frontend Platform — Senior Engineer & Interview Prep Guide

The platform half of the front-end track: **the browser, the network seen from the client,
the runtimes, the build pipeline, and the quality gates**. This section exists because the
rest of this repository already teaches the *server* half of every front-end concern and
none of the client half — CORS as server config but never preflight from the browser,
WebSocket framing but never the reconnect client, CDN caching but never the post-deploy
chunk 404. Nothing here is React-specific.

#### Phase 1 — The Browser
| Module | Key Concepts |
|--------|-------------|
| [JavaScript Language Semantics](src/main/java/com/rutik/systemdesign/frontend_platform/javascript_language_semantics/javascript_language_semantics.md) | Prototypes, closures, `this` binding, coercion, `Proxy`/`Reflect`/`Symbol`/`WeakRef`, ESM live bindings |
| [Browser Architecture & the Rendering Pipeline](src/main/java/com/rutik/systemdesign/frontend_platform/browser_architecture_and_the_rendering_pipeline/browser_architecture_and_the_rendering_pipeline.md) | Multi-process, site isolation, parse to style to layout to paint to composite, forced synchronous layout |
| [The DOM & Web APIs](src/main/java/com/rutik/systemdesign/frontend_platform/the_dom_and_web_apis/the_dom_and_web_apis.md) | Capture/bubble/delegation, passive listeners, the three observers, custom elements, shadow DOM |
| [CSS Layout & the Cascade](src/main/java/com/rutik/systemdesign/frontend_platform/css_layout_and_the_cascade/css_layout_and_the_cascade.md) | Box model, flexbox vs grid, cascade layers, container queries, logical properties and RTL |
| [Internationalization & Intl](src/main/java/com/rutik/systemdesign/frontend_platform/internationalization_and_intl/internationalization_and_intl.md) | Locale negotiation, the `Intl` formatters, ICU MessageFormat and MF2, per-locale bundles, bidi isolation, hreflang, Temporal |
| [CSS Animation & Motion](src/main/java/com/rutik/systemdesign/frontend_platform/css_animation_and_motion/css_animation_and_motion.md) | Compositor-only properties, FLIP, View Transitions API, scroll-driven animation, `prefers-reduced-motion` |
| [The Event Loop & Scheduling](src/main/java/com/rutik/systemdesign/frontend_platform/the_event_loop_and_scheduling/the_event_loop_and_scheduling.md) | Tasks vs microtasks, `requestAnimationFrame`, long tasks, `scheduler.yield`, Web Workers |
| [Web Workers & Client Threading](src/main/java/com/rutik/systemdesign/frontend_platform/web_workers_and_client_threading/web_workers_and_client_threading.md) | Structured clone vs transfer, SharedArrayBuffer and Atomics under COOP/COEP, worker pools, OffscreenCanvas, Web Locks |

#### Phase 2 — The Network from the Client
| Module | Key Concepts |
|--------|-------------|
| [HTTP in the Browser & fetch](src/main/java/com/rutik/systemdesign/frontend_platform/http_in_the_browser_and_fetch/http_in_the_browser_and_fetch.md) | `fetch`, streams, `AbortController`, the browser HTTP cache, ETag, HTTP/2 and /3 request strategy |
| [CORS, Cookies & the Same-Origin Model](src/main/java/com/rutik/systemdesign/frontend_platform/cors_cookies_and_the_same_origin_model/cors_cookies_and_the_same_origin_model.md) | Preflight from the browser side, `credentials`, opaque responses, `SameSite`, partitioned cookies |
| [Browser Security & the Client Threat Model](src/main/java/com/rutik/systemdesign/frontend_platform/browser_security_and_the_client_threat_model/browser_security_and_the_client_threat_model.md) | XSS sinks, CSP and nonces, Trusted Types, SRI, prototype pollution, build-time env leaks |
| [Auth in the Browser](src/main/java/com/rutik/systemdesign/frontend_platform/auth_in_the_browser/auth_in_the_browser.md) | Token storage tradeoffs, OAuth 2.1 with PKCE, silent refresh, passkeys and WebAuthn |
| [Realtime in the Browser](src/main/java/com/rutik/systemdesign/frontend_platform/realtime_in_the_browser/realtime_in_the_browser.md) | `WebSocket` and `EventSource` clients, reconnect with backoff and jitter, heartbeats, ordering |

#### Phase 3 — Runtimes, Build & Toolchain
| Module | Key Concepts |
|--------|-------------|
| [Client Memory & Performance Debugging](src/main/java/com/rutik/systemdesign/frontend_platform/client_memory_and_performance_debugging/client_memory_and_performance_debugging.md) | Heap snapshots, detached DOM and listener retention, GC-hostile shapes, the WASM boundary |
| [The Node & Edge Runtimes](src/main/java/com/rutik/systemdesign/frontend_platform/the_node_and_edge_runtimes/the_node_and_edge_runtimes.md) | libuv event-loop phases, streams and backpressure, worker threads, edge runtime constraints |
| [Modules, Bundling & the Build Pipeline](src/main/java/com/rutik/systemdesign/frontend_platform/modules_bundling_and_the_build_pipeline/modules_bundling_and_the_build_pipeline.md) | Tree-shaking and what defeats it, code splitting, Vite 8 on Rolldown, Turbopack, source maps |
| [Package Management & Supply Chain](src/main/java/com/rutik/systemdesign/frontend_platform/package_management_and_supply_chain/package_management_and_supply_chain.md) | npm/pnpm/yarn resolution, lockfiles, workspaces, peer deps and duplicate React, provenance |
| [Linting, Formatting & Code Quality](src/main/java/com/rutik/systemdesign/frontend_platform/linting_formatting_and_code_quality/linting_formatting_and_code_quality.md) | ESLint 10 flat config, typescript-eslint type-aware rules and their cost, Biome, oxlint |
| [Front-End Testing & CI](src/main/java/com/rutik/systemdesign/frontend_platform/frontend_testing_and_ci/frontend_testing_and_ci.md) | jsdom vs a real browser, Vitest 5 browser mode, MSW 3, Playwright traces and sharding, flake quarantine |

#### Phase 4 — Quality & Delivery
| Module | Key Concepts |
|--------|-------------|
| [Web Performance & Core Web Vitals](src/main/java/com/rutik/systemdesign/frontend_platform/web_performance_and_core_web_vitals/web_performance_and_core_web_vitals.md) | LCP, INP and CLS at p75 via CrUX, lab vs field, resource hints, images and fonts, budgets |
| [Images, Media & Fonts](src/main/java/com/rutik/systemdesign/frontend_platform/images_media_and_fonts/images_media_and_fonts.md) | `srcset`/`sizes` arithmetic, AVIF/WebP/JPEG XL byte math, `fetchpriority`, variable fonts, `unicode-range`, media CLS |
| [Accessibility & WCAG](src/main/java/com/rutik/systemdesign/frontend_platform/accessibility_and_wcag/accessibility_and_wcag.md) | WCAG 2.2 AA, the accessibility tree, semantic HTML first, keyboard and focus, axe in CI |
| [PWA, Service Workers & Offline](src/main/java/com/rutik/systemdesign/frontend_platform/pwa_service_workers_and_offline/pwa_service_workers_and_offline.md) | Storage APIs and quotas, SW lifecycle and scope traps, caching strategies, background sync |
| [Client Storage & IndexedDB](src/main/java/com/rutik/systemdesign/frontend_platform/client_storage_and_indexeddb/client_storage_and_indexeddb.md) | localStorage vs IndexedDB vs Cache API vs OPFS, quota and eviction, `persist()`, schema migration across releases |
| [Frontend Delivery & Observability](src/main/java/com/rutik/systemdesign/frontend_platform/frontend_delivery_and_observability/frontend_delivery_and_observability.md) | Immutable hashed assets, the post-deploy chunk 404, RUM, source-map upload, client OpenTelemetry |

#### Frontend Platform Case Studies
| Case Study | Focus |
|-----------|-------|
| [Hold a Core Web Vitals Win Across Four Teams](src/main/java/com/rutik/systemdesign/frontend_platform/case_studies/hold_a_core_web_vitals_win_across_four_teams.md) | CrUX vs lab adjudication, per-team budgets, Lighthouse CI ratchet, LoAF tag attribution, p75 vs p50 |
| [Govern the Third-Party Scripts on a Commercial Site](src/main/java/com/rutik/systemdesign/frontend_platform/case_studies/govern_the_third_party_scripts_on_a_commercial_site.md) | Tag registry, per-tag INP and byte attribution, facades, Partytown, generated CSP `connect-src`, consent gate |
| [Design a Client Observability and RUM Pipeline](src/main/java/com/rutik/systemdesign/frontend_platform/case_studies/design_a_client_observability_and_rum_pipeline.md) | Session and flow sampling, PII scrubbing, source maps keyed to releases, same-origin trace propagation, cardinality control |
| [Migrate a 40-Package Monorepo to Vite 8](src/main/java/com/rutik/systemdesign/frontend_platform/case_studies/migrate_a_40_package_monorepo_to_vite_8.md) | Strangler dual builds, inventory parity and hash stability, Turborepo cache keys, rollback triggers |
| [Remediate to WCAG 2.2 AA Under a Legal Deadline](src/main/java/com/rutik/systemdesign/frontend_platform/case_studies/remediate_to_wcag_2_2_aa_under_a_legal_deadline.md) | 41 findings into 13 root causes, the six criteria new in 2.2, axe ratchet, screen-reader protocol, VPAT 2.5Rev ACR |

See the [Frontend Platform Master Index](src/main/java/com/rutik/systemdesign/frontend_platform/README.md) for the full learning path, the Senior/Principal tiers, and the cross-reference map.

---

### React — Senior Engineer & Interview Prep Guide

The library half of the front-end track. Covers **React 19.2** — the component and render
model, the fiber architecture and concurrent rendering, the **React Compiler** that has
replaced hand memoization, **Server Components** and the client/server boundary, and the
application concerns a senior React engineer owns. Meta-frameworks (Next.js 16, React
Router v8, TanStack Start, Astro 7) are covered here rather than split out, because in 2026
you cannot teach Server Components honestly without the framework that implements them.

#### Phase 1 — The Component Model
| Module | Key Concepts |
|--------|-------------|
| [React Fundamentals & the Render Model](src/main/java/com/rutik/systemdesign/react/react_fundamentals_and_the_render_model/react_fundamentals_and_the_render_model.md) | Elements vs components, the JSX transform, why re-renders happen, `useReducer`, keys and the index-as-key bug |
| [Hooks Rules & the Hook Model](src/main/java/com/rutik/systemdesign/react/hooks_rules_and_the_hook_model/hooks_rules_and_the_hook_model.md) | The hook dispatcher and its linked list, closure capture, dependency arrays, custom hooks |
| [Typing React Components](src/main/java/com/rutik/systemdesign/react/typing_react_components/typing_react_components.md) | `ReactNode` vs `ReactElement`, generic components, discriminated prop unions, polymorphic `as`, typing refs |
| [Effects & Synchronization](src/main/java/com/rutik/systemdesign/react/effects_and_synchronization/effects_and_synchronization.md) | Effects as synchronization not lifecycle, StrictMode double-invoke, `useEffectEvent`, you-might-not-need-an-effect |
| [Refs & Focus Management](src/main/java/com/rutik/systemdesign/react/refs_and_focus_management/refs_and_focus_management.md) | `useRef` vs state, ref as a prop, `useImperativeHandle`, portals, focus across routes and Suspense |
| [Context & Component Communication](src/main/java/com/rutik/systemdesign/react/context_and_component_communication/context_and_component_communication.md) | `<Context>` as provider, context re-render cost, tearing, `useSyncExternalStore` |

#### Phase 2 — Internals, Concurrency & Performance
| Module | Key Concepts |
|--------|-------------|
| [Fiber & Reconciliation](src/main/java/com/rutik/systemdesign/react/fiber_and_reconciliation/fiber_and_reconciliation.md) | The fiber node, current/workInProgress double buffering, the work loop, render vs commit, lanes |
| [Concurrent Rendering & Transitions](src/main/java/com/rutik/systemdesign/react/concurrent_rendering_and_transitions/concurrent_rendering_and_transitions.md) | Interruptible rendering, `startTransition`, `useDeferredValue`, priority lanes, effect timing |
| [Suspense & Error Boundaries](src/main/java/com/rutik/systemdesign/react/suspense_and_error_boundaries/suspense_and_error_boundaries.md) | Boundary placement, the `use()` hook, streaming SSR, request waterfalls, what boundaries miss |
| [View Transitions & Animation](src/main/java/com/rutik/systemdesign/react/view_transitions_and_animation/view_transitions_and_animation.md) | `<ViewTransition>` and `addTransitionType`, exit animations vs unmount, FLIP in a reconciled tree, list motion under concurrency, `prefers-reduced-motion` |
| [React Performance & Profiling](src/main/java/com/rutik/systemdesign/react/react_performance_and_profiling/react_performance_and_profiling.md) | Profiler API, React Performance Tracks, `<Activity>`, virtualization, `React.lazy`, measuring first |
| [The React Compiler](src/main/java/com/rutik/systemdesign/react/the_react_compiler/the_react_compiler.md) | Compiler 1.0, Babel AST to HIR, mutability analysis, conditional memoization, the directives |

#### Phase 3 — Data, Forms & Accessible Components
| Module | Key Concepts |
|--------|-------------|
| [Server State & Data Fetching](src/main/java/com/rutik/systemdesign/react/server_state_and_data_fetching/server_state_and_data_fetching.md) | Server vs client state, TanStack Query v5, GraphQL normalized caches, tRPC, codegen, contract drift |
| [Client State Management](src/main/java/com/rutik/systemdesign/react/client_state_management/client_state_management.md) | Zustand v5, Jotai, Valtio, Redux Toolkit and when it is still right, XState, URL as state |
| [Forms & Validation](src/main/java/com/rutik/systemdesign/react/forms_and_validation/forms_and_validation.md) | Controlled vs uncontrolled, validation timing, field arrays, error summaries and focus-to-first-error |
| [Accessible Component Patterns](src/main/java/com/rutik/systemdesign/react/accessible_component_patterns/accessible_component_patterns.md) | Headless primitive a11y contracts, live regions, focus trap, roving tabindex, combobox and dialog |

#### Phase 4 — Server React & Frameworks
| Module | Key Concepts |
|--------|-------------|
| [Server Components & Server Functions](src/main/java/com/rutik/systemdesign/react/server_components_and_server_functions/server_components_and_server_functions.md) | RSC payload, `"use client"` and `"use server"`, serialization rules, `useActionState`, CSRF |
| [Rendering Strategies, Hydration & SEO](src/main/java/com/rutik/systemdesign/react/rendering_strategies_hydration_and_seo/rendering_strategies_hydration_and_seo.md) | CSR/SSR/SSG/ISR/PPR on numbers, client hydration and mismatches, Cache Components, SEO and metadata |
| [Meta-Frameworks & Routing](src/main/java/com/rutik/systemdesign/react/meta_frameworks_and_routing/meta_frameworks_and_routing.md) | Next.js 16 App Router, React Router v8, TanStack Start, Astro 7, nested layouts, i18n routing |

#### Phase 5 — Application Engineering
| Module | Key Concepts |
|--------|-------------|
| [Styling & Design Systems](src/main/java/com/rutik/systemdesign/react/styling_and_design_systems/styling_and_design_systems.md) | Tailwind v4, CSS Modules, vanilla-extract, why runtime CSS-in-JS struggles with RSC, shadcn and Base UI |
| [Testing & Frontend CI](src/main/java/com/rutik/systemdesign/react/testing_and_frontend_ci/testing_and_frontend_ci.md) | RTL, role queries, `act()`, Vitest browser mode, Playwright, MSW v2, Storybook 10, visual regression |
| [React Architecture & Antipatterns](src/main/java/com/rutik/systemdesign/react/react_architecture_and_antipatterns/react_architecture_and_antipatterns.md) | Feature-sliced structure, the client/server seam, micro-frontends and Module Federation, migration |

#### React Case Studies
| Case Study | Focus |
|-----------|-------|
| [Design a News Feed with Infinite Scroll](src/main/java/com/rutik/systemdesign/react/case_studies/design_a_news_feed_with_infinite_scroll.md) | Cursor pagination, virtualization plus scroll restoration on back-navigation, optimistic likes, memory growth over a long session |
| [Design a Checkout & Payment Flow](src/main/java/com/rutik/systemdesign/react/case_studies/design_a_checkout_and_payment_flow.md) | Multi-step form state, client-supplied idempotency keys, 3DS redirect, the cross-origin card iframe and PCI scope |
| [Design a Search & Typeahead Experience](src/main/java/com/rutik/systemdesign/react/case_studies/design_a_search_and_typeahead_experience.md) | Debounce vs throttle, out-of-order response races, `AbortController`, ARIA combobox and keyboard interaction |
| [Design a Realtime Collaborative Editor](src/main/java/com/rutik/systemdesign/react/case_studies/design_a_realtime_collaborative_editor.md) | CRDT vs OT, optimistic local state, presence, reconnect and backoff, conflict UI |
| [Design a Dashboard with Server Components](src/main/java/com/rutik/systemdesign/react/case_studies/design_a_dashboard_with_server_components.md) | The client/server boundary in a real app, streaming a slow widget, per-widget Suspense, `"use cache"` lifetimes |
| [Design a Micro-Frontend Platform](src/main/java/com/rutik/systemdesign/react/case_studies/design_a_micro_frontend_platform.md) | Module Federation vs Multi-Zones vs iframes, shared-dependency versioning, independent deploys |
| [Design an AI Chat Streaming UI](src/main/java/com/rutik/systemdesign/react/case_studies/design_an_ai_chat_streaming_ui.md) | Token streaming over SSE, backpressure into the DOM, cancel and regenerate, markdown-safe rendering |
| [Design a Data Grid and Spreadsheet at 100k Cells](src/main/java/com/rutik/systemdesign/react/case_studies/design_a_data_grid_and_spreadsheet.md) | Two-axis virtualization, a `useSyncExternalStore` cell store, focus that survives unmount, Excel clipboard paste, undo for bulk edits |

See the [React Master Index](src/main/java/com/rutik/systemdesign/react/README.md) for the full learning path, the Senior/Principal tiers, and the cross-reference map.

---

### Backend Engineering — Senior Engineer & Interview Prep Guide

A deep-dive guide to building, optimizing, inspecting, and testing production backend systems. Primary focus is Java/Spring. Covers networking fundamentals, API design, performance engineering, database internals, resilience patterns, security, testing, event-driven architecture, and microservices — with production war stories, concrete numbers, and broken-code-then-fix examples throughout.

#### Phase 1 — Networking Fundamentals
| Module | Key Concepts |
|--------|-------------|
| [OSI Model & Networking](src/main/java/com/rutik/systemdesign/backend/osi_model_and_networking/osi_model_and_networking.md) | 7 OSI layers, TCP/IP 4-layer mapping, ARP, NAT, MTU/fragmentation, ICMP, subnetting |
| [TCP/IP Deep Dive](src/main/java/com/rutik/systemdesign/backend/tcp_ip_deep_dive/tcp_ip_deep_dive.md) | 3-way handshake, congestion control (CUBIC/BBR), TIME_WAIT, Nagle's algorithm, socket tuning |
| [UDP and QUIC](src/main/java/com/rutik/systemdesign/backend/udp_and_quic/udp_and_quic.md) | UDP stateless model, QUIC 0-RTT/connection migration/HoL-blocking elimination, HTTP/3 |
| [HTTP Protocols](src/main/java/com/rutik/systemdesign/backend/http_protocols/http_protocols.md) | HTTP/1.1 vs 2 vs 3, TLS 1.2 vs 1.3, HPACK, ALPN, SNI, HSTS, ETag, Cache-Control |

#### Phase 2 — API Design & Protocols
| Module | Key Concepts |
|--------|-------------|
| [REST API Design](src/main/java/com/rutik/systemdesign/backend/rest_api_design/rest_api_design.md) | REST constraints, resource modeling, versioning, idempotency, cursor pagination, RFC 9457 |
| [gRPC and Protobuf](src/main/java/com/rutik/systemdesign/backend/grpc_and_protobuf/grpc_and_protobuf.md) | Protobuf wire format, 4 RPC modes, interceptors, deadlines, health checking, gRPC-Web |
| [GraphQL](src/main/java/com/rutik/systemdesign/backend/graphql/graphql.md) | Schema-first design, DataLoader N+1 fix, persisted queries, complexity limiting, federation |
| [API Contracts & Schema Governance](src/main/java/com/rutik/systemdesign/backend/api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) | OpenAPI 3.2, AsyncAPI 3.1, Spectral/oasdiff/buf gates, compatibility modes, Deprecation/Sunset |
| [WebSockets and SSE](src/main/java/com/rutik/systemdesign/backend/websockets_and_sse/websockets_and_sse.md) | WebSocket upgrade, frame structure, SSE reconnection, STOMP, Redis pub/sub fan-out |
| [File Upload & Media Handling](src/main/java/com/rutik/systemdesign/backend/file_upload_and_media_handling/file_upload_and_media_handling.md) | Presigned and multipart uploads, resumable protocols, content sniffing, malware scanning, quarantine-then-promote, quotas |

#### Phase 3 — Performance Engineering
| Module | Key Concepts |
|--------|-------------|
| [Performance Engineering Method](src/main/java/com/rutik/systemdesign/backend/performance_engineering_method/performance_engineering_method.md) | Method taxonomy, USE/RED, hypothesis discipline, the 20-minute triage, when to descend to hardware |
| [Latency Budgets and SLO Math](src/main/java/com/rutik/systemdesign/backend/latency_budgets_and_slo_math/latency_budgets_and_slo_math.md) | Serial vs parallel composition, the speed-of-light floor, per-hop allocation, deadline propagation |
| [Tail Latency and Fan-Out](src/main/java/com/rutik/systemdesign/backend/tail_latency_and_fan_out/tail_latency_and_fan_out.md) | Tail amplification `1-(1-p)^n`, hedged and tied requests, non-load tail sources, mergeable histograms |
| [Queueing Theory for Capacity](src/main/java/com/rutik/systemdesign/backend/queueing_theory_for_capacity/queueing_theory_for_capacity.md) | The response-time curve, the knee as utilization nears 1, Kingman's VUT, pooled vs split queues |
| [Benchmarking Methodology](src/main/java/com/rutik/systemdesign/backend/benchmarking_methodology/benchmarking_methodology.md) | The A/A test, run-to-run variance, confidence intervals, steady state, benchmarks that lie |
| [Performance Profiling](src/main/java/com/rutik/systemdesign/backend/performance_profiling/performance_profiling.md) | async-profiler, JFR, flamegraph reading, heap/thread dump analysis, GC log parsing |
| [Off-CPU Analysis and eBPF](src/main/java/com/rutik/systemdesign/backend/off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md) | Blocked-time profiling, run-queue latency, eBPF attach points, bpftrace recipes, USDT probes |
| [OS and I/O Performance](src/main/java/com/rutik/systemdesign/backend/os_and_io_performance/os_and_io_performance.md) | Latency numbers, syscall and context-switch cost, page cache, fsync, CFS throttling, Nagle + delayed ACK |
| [Connection Pooling Deep Dive](src/main/java/com/rutik/systemdesign/backend/connection_pooling_deep_dive/connection_pooling_deep_dive.md) | HikariCP ConcurrentBag internals, pool sizing formula, leak detection, PgBouncer |
| [Caching Strategies Deep Dive](src/main/java/com/rutik/systemdesign/backend/caching_strategies_deep_dive/caching_strategies_deep_dive.md) | Cache-aside/write-through/write-behind, Redis data structures, XFetch stampede prevention |
| [Async and Concurrency Patterns](src/main/java/com/rutik/systemdesign/backend/async_and_concurrency_patterns/async_and_concurrency_patterns.md) | Thread pool sizing, CompletableFuture pitfalls, virtual thread pinning, reactive backpressure |
| [Serving AI Workloads](src/main/java/com/rutik/systemdesign/backend/serving_ai_workloads/serving_ai_workloads.md) | Streaming transport, admission control, cancellation, per-tenant token budgets, GPU queueing |

#### Phase 4 — Database Engineering
| Module | Key Concepts |
|--------|-------------|
| [Database Internals and Indexing](src/main/java/com/rutik/systemdesign/backend/database_internals_and_indexing/database_internals_and_indexing.md) | B+tree, WAL mechanics, MVCC, index types (B-tree/GIN/BRIN), covering indexes, VACUUM |
| [Query Optimization](src/main/java/com/rutik/systemdesign/backend/query_optimization/query_optimization.md) | EXPLAIN ANALYZE, N+1 detection and fixes, keyset pagination, JDBC batch inserts |
| [Database Migrations](src/main/java/com/rutik/systemdesign/backend/database_migrations/database_migrations.md) | Flyway vs Liquibase, expand-contract pattern, CREATE INDEX CONCURRENTLY, gh-ost |
| [Distributed Transactions and Consistency](src/main/java/com/rutik/systemdesign/backend/distributed_transactions_and_consistency/distributed_transactions_and_consistency.md) | 2PC failure modes, Saga (choreography vs orchestration), outbox pattern, idempotency keys |
| [Database Types Deep Dive](src/main/java/com/rutik/systemdesign/backend/database_types_deep_dive/database_types_deep_dive.md) | Relational/Document/Key-Value/Wide-Column/Time-Series/Search/Graph/NewSQL — internals, tradeoffs, when to use |
| [Search Integration Patterns](src/main/java/com/rutik/systemdesign/backend/search_integration_patterns/search_integration_patterns.md) | Dual write vs outbox vs CDC into a search index, version-gated indexing, alias-swap reindex, freshness UX, ranking feedback |

#### Phase 5 — Resilience & Reliability
| Module | Key Concepts |
|--------|-------------|
| [Fault Tolerance Patterns](src/main/java/com/rutik/systemdesign/backend/fault_tolerance_patterns/fault_tolerance_patterns.md) | Circuit breaker (Resilience4j), retry with jitter, bulkhead, timeout hierarchy, fallback |
| [Rate Limiting In Depth](src/main/java/com/rutik/systemdesign/backend/rate_limiting_in_depth/rate_limiting_in_depth.md) | Token bucket, leaky bucket, sliding window, Redis Lua atomic scripts, adaptive throttling |
| [Multi-Tenancy and Isolation](src/main/java/com/rutik/systemdesign/backend/multi_tenancy_and_isolation/multi_tenancy_and_isolation.md) | Pooled vs bridge vs silo, tenant routing, noisy-neighbour containment, shuffle sharding, per-tenant SLOs |
| [Observability and Monitoring](src/main/java/com/rutik/systemdesign/backend/observability_and_monitoring/observability_and_monitoring.md) | Metrics/logs/traces, Micrometer, MDC correlation, OpenTelemetry, SLO/SLI/error budget |

#### Phase 6 — Security
| Module | Key Concepts |
|--------|-------------|
| [Backend Security (OWASP)](src/main/java/com/rutik/systemdesign/backend/backend_security_owasp/backend_security_owasp.md) | OWASP Top 10 2021, SQL injection fix, CSRF/XSS/SSRF, secret management, security headers |
| [Auth and Authorization Systems](src/main/java/com/rutik/systemdesign/backend/auth_and_authorization_systems/auth_and_authorization_systems.md) | JWT internals, OAuth2 flows + PKCE, OIDC, opaque vs JWT, refresh rotation, RBAC vs ABAC |
| [Privacy Engineering & Data Lifecycle](src/main/java/com/rutik/systemdesign/backend/privacy_engineering_and_data_lifecycle/privacy_engineering_and_data_lifecycle.md) | PII inventory, GDPR/DPDP/CCPA rights pipelines, erasure across stores, crypto-shredding, retention as code, consent, audit |

#### Phase 7 — Testing & Quality
| Module | Key Concepts |
|--------|-------------|
| [Backend Testing Strategies](src/main/java/com/rutik/systemdesign/backend/backend_testing_strategies/backend_testing_strategies.md) | Testing pyramid, test doubles taxonomy, Pact contracts, PIT mutation testing, Testcontainers |
| [Load and Performance Testing](src/main/java/com/rutik/systemdesign/backend/load_and_performance_testing/load_and_performance_testing.md) | k6/Gatling scripting, coordinated omission, percentile analysis, capacity planning |
| [Workload Characterization and Load Modelling](src/main/java/com/rutik/systemdesign/backend/workload_characterization_and_load_modelling/workload_characterization_and_load_modelling.md) | Traffic-mix extraction, Zipfian key skew, arrival burstiness, shadow traffic, proving the model |
| [Performance Regression Detection](src/main/java/com/rutik/systemdesign/backend/performance_regression_detection/performance_regression_detection.md) | Change-point detection, benchmark result stores, noise reduction, statistical bisect, canary analysis |
| [Performance Incident Playbook](src/main/java/com/rutik/systemdesign/backend/performance_incident_playbook/performance_incident_playbook.md) | The first ten minutes, mitigate before diagnose, the USE triage tree, the performance postmortem |
| [Chaos Engineering](src/main/java/com/rutik/systemdesign/backend/chaos_engineering/chaos_engineering.md) | Steady-state hypothesis, fault injection taxonomy, blast radius, GameDay runbook, AWS FIS |

#### Phase 8 — Event-Driven Architecture
| Module | Key Concepts |
|--------|-------------|
| [Event-Driven Fundamentals](src/main/java/com/rutik/systemdesign/backend/event_driven_fundamentals/event_driven_fundamentals.md) | Events vs commands vs queries, event taxonomy, choreography vs orchestration, event storming |
| [Kafka Deep Dive](src/main/java/com/rutik/systemdesign/backend/kafka_deep_dive/kafka_deep_dive.md) | Producer internals (acks/batching/idempotence), consumer rebalancing, EOS, Kafka Streams, Schema Registry |
| [RabbitMQ Deep Dive](src/main/java/com/rutik/systemdesign/backend/rabbitmq_deep_dive/rabbitmq_deep_dive.md) | AMQP 0-9-1 object model, exchange/binding matching, confirms vs transactions, quorum queues (Raft), streams and replay, prefetch, DLX, Khepri |
| [Event Sourcing and CQRS](src/main/java/com/rutik/systemdesign/backend/event_sourcing_and_cqrs/event_sourcing_and_cqrs.md) | Events as source of truth, aggregate design, snapshots, projections, event upcasting, Axon Framework |
| [Durable Execution and Workflows](src/main/java/com/rutik/systemdesign/backend/durable_execution_and_workflows/durable_execution_and_workflows.md) | Deterministic replay, event-history workflows, Temporal/Restate, activity retries, versioning a running workflow |
| [Batch Processing & Scheduling](src/main/java/com/rutik/systemdesign/backend/batch_processing_and_scheduling/batch_processing_and_scheduling.md) | Cron traps, single-runner guarantees, run identity, idempotent output, chunking, backfills, cron vs Airflow vs Temporal |
| [Messaging Patterns](src/main/java/com/rutik/systemdesign/backend/messaging_patterns/messaging_patterns.md) | Outbox pattern (polling + Debezium CDC), transactional inbox, DLQ handling, Avro schema evolution |
| [Webhooks & Event Delivery](src/main/java/com/rutik/systemdesign/backend/webhooks_and_event_delivery/webhooks_and_event_delivery.md) | Outbox dispatch, HMAC signing and rotation, retry ladders, per-endpoint isolation, SSRF defence |
| [Email & Notification Delivery](src/main/java/com/rutik/systemdesign/backend/email_and_notification_delivery/email_and_notification_delivery.md) | SPF/DKIM/DMARC, bulk-sender rules, send-pipeline idempotency, bounce and complaint suppression, provider failover, one-click unsubscribe |

#### Phase 9 — Microservices Architecture
| Module | Key Concepts |
|--------|-------------|
| [Microservices Fundamentals](src/main/java/com/rutik/systemdesign/backend/microservices_fundamentals/microservices_fundamentals.md) | When NOT to decompose, DDD bounded contexts, strangler fig, data ownership, distributed monolith |
| [Modular Monolith & Service Boundaries](src/main/java/com/rutik/systemdesign/backend/modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md) | Boundary vs deployment unit, enforced module boundaries, data ownership, API composition, when and how to extract a service |
| [Container and Deployment Patterns](src/main/java/com/rutik/systemdesign/backend/container_and_deployment_patterns/container_and_deployment_patterns.md) | Docker multi-stage builds, K8s rolling/blue-green/canary, probe design, resource limits, HPA/KEDA |
| [API Gateway Patterns](src/main/java/com/rutik/systemdesign/backend/api_gateway_patterns/api_gateway_patterns.md) | Gateway responsibilities, BFF pattern, API composition, Spring Cloud Gateway, Kong, AWS API GW |
| [Service Mesh and Service Discovery](src/main/java/com/rutik/systemdesign/backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) | Istio/Envoy, mTLS zero-trust, xDS protocol, Eureka vs DNS vs mesh discovery, probe design |
| [Distributed System Operational Patterns](src/main/java/com/rutik/systemdesign/backend/distributed_system_operational_patterns/distributed_system_operational_patterns.md) | Bulkhead, sidecar, ACL, strangler fig steps, correlation ID, distributed config, graceful shutdown |

#### Backend Case Studies
| Case Study | Core Concepts |
|------------|--------------|
| [Design Booking System](src/main/java/com/rutik/systemdesign/backend/case_studies/design_booking_system/design_booking_system.md) | Optimistic locking, idempotency key, Redis distributed lock, race condition prevention |
| [Design Feed Service](src/main/java/com/rutik/systemdesign/backend/case_studies/design_feed_service/design_feed_service.md) | Fan-out-on-write vs fan-out-on-read, Redis sorted sets, cursor pagination, cache warming |
| [Design Payment Processor](src/main/java/com/rutik/systemdesign/backend/case_studies/design_payment_processor/design_payment_processor.md) | Saga orchestration, outbox pattern, idempotency table, audit log, compensating transactions |
| [Design Event-Driven Order System](src/main/java/com/rutik/systemdesign/backend/case_studies/design_event_driven_order_system/design_event_driven_order_system.md) | Kafka choreography, CQRS read model, Avro schema evolution, DLQ handling, exactly-once |
| [Design Microservices Migration](src/main/java/com/rutik/systemdesign/backend/case_studies/design_microservices_migration/design_microservices_migration.md) | Strangler fig steps, Spring Cloud Gateway routing, Debezium CDC, feature flag cutover |
| [Design an LLM Serving API](src/main/java/com/rutik/systemdesign/backend/case_studies/design_llm_serving_api/design_llm_serving_api.md) | Continuous batching, GPU capacity from Little's Law, streaming transport, token budgets |
| [Design a Webhook Delivery Service](src/main/java/com/rutik/systemdesign/backend/case_studies/design_webhook_delivery_service/design_webhook_delivery_service.md) | Per-endpoint isolation, retry ladders, HMAC signing, SSRF defence, Little's Law fleet sizing |
| [Design a Rate Limiter Service](src/main/java/com/rutik/systemdesign/backend/case_studies/design_rate_limiter_service/design_rate_limiter_service.md) | Distributed token bucket, Redis Lua atomicity, cell-local vs global counters |
| [Design a Multi-Tenant SaaS Backend](src/main/java/com/rutik/systemdesign/backend/case_studies/design_multi_tenant_saas_backend/design_multi_tenant_saas_backend.md) | Pooled/bridge/silo tiers, shuffle sharding, per-tenant quotas, tenant offboarding |
| [Design a Continuous Performance Platform](src/main/java/com/rutik/systemdesign/backend/case_studies/design_continuous_performance_platform/design_continuous_performance_platform.md) | Benchmark result stores, change-point detection, statistical bisect, canary analysis |
| [Design a Media Upload API](src/main/java/com/rutik/systemdesign/backend/case_studies/design_media_upload_api/design_media_upload_api.md) | Upload sessions, direct-to-store multipart, server-driven file state machine, sniff-then-scan, quota reservation, orphan reconciler |
| [Design a Search-Backed Catalog API](src/main/java/com/rutik/systemdesign/backend/case_studies/design_search_backed_catalog_api/design_search_backed_catalog_api.md) | Outbox to an ordered indexer, version-gated writes, alias-swap reindex, seller read-your-writes, click feedback |
| [Design a GDPR Erasure Pipeline](src/main/java/com/rutik/systemdesign/backend/case_studies/design_gdpr_erasure_pipeline/design_gdpr_erasure_pipeline.md) | Data map as code, identity resolution, durable erasure orchestration, crypto-shredding, suppression, evidence |

See the [Backend Master Index](src/main/java/com/rutik/systemdesign/backend/README.md) for the full 9-phase learning path, version matrix (Java 25, Spring Boot 4.1, Kafka 4.4), and cross-reference map.

---

### Database Engineering — Principal Engineer & Interview Prep Guide

A laser-focused, principal-engineer-level reference for database internals, selection strategies, production operations, distributed systems, and real-world case studies. 40 modules across 7 phases plus 14 case studies, covering relational, NoSQL, emerging, and distributed database concepts.

#### Phase 1 — Foundations
| Module | Key Concepts |
|--------|-------------|
| [Database Fundamentals](src/main/java/com/rutik/systemdesign/database/database_fundamentals/database_fundamentals.md) | ACID, BASE, CAP, PACELC, isolation levels, MVCC |
| [Storage Engines Internals](src/main/java/com/rutik/systemdesign/database/storage_engines_internals/storage_engines_internals.md) | B+tree, LSM-tree, WAL, buffer pool, row vs columnar storage |
| [Indexing Deep Dive](src/main/java/com/rutik/systemdesign/database/indexing_deep_dive/indexing_deep_dive.md) | B+tree, GIN, BRIN, covering indexes, partial, composite, index bloat |
| [Concurrency Control & Locking](src/main/java/com/rutik/systemdesign/database/concurrency_control_and_locking/concurrency_control_and_locking.md) | MVCC, deadlocks, gap locks, SELECT FOR UPDATE SKIP LOCKED, advisory locks |
| [Logging, Recovery & Checkpointing](src/main/java/com/rutik/systemdesign/database/logging_recovery_and_checkpointing/logging_recovery_and_checkpointing.md) | The two WAL rules, STEAL/NO-FORCE, LSNs, ARIES analysis/redo/undo and CLRs, checkpoints, group commit, torn pages, fsync failure |

#### Phase 2 — Relational Databases
| Module | Key Concepts |
|--------|-------------|
| [PostgreSQL Internals](src/main/java/com/rutik/systemdesign/database/postgresql_internals/postgresql_internals.md) | VACUUM, autovacuum, EXPLAIN ANALYZE, TOAST, replication slots, partitioning |
| [MySQL InnoDB Internals](src/main/java/com/rutik/systemdesign/database/mysql_innodb_internals/mysql_innodb_internals.md) | Clustered index, redo/undo log, binary log, online DDL, GTID |
| [Query Execution & Join Algorithms](src/main/java/com/rutik/systemdesign/database/query_execution_and_join_algorithms/query_execution_and_join_algorithms.md) | Volcano vs vectorized vs compiled execution, nested-loop/sort-merge/Grace hash joins, external sort, memory grants and spills, adaptive joins |
| [SQL Query Optimization](src/main/java/com/rutik/systemdesign/database/sql_query_optimization/sql_query_optimization.md) | Join algorithms, CBO statistics, keyset pagination, N+1, window functions |
| [Schema Design & Normalization](src/main/java/com/rutik/systemdesign/database/schema_design_and_normalization/schema_design_and_normalization.md) | Normal forms, temporal data, audit trails, multi-tenancy, JSONB |
| [Temporal & Bitemporal Data](src/main/java/com/rutik/systemdesign/database/temporal_and_bitemporal_data/temporal_and_bitemporal_data.md) | Valid vs transaction time, SQL:2011 periods, `WITHOUT OVERLAPS` and temporal FKs, `FOR PORTION OF`, system versioning, as-of queries |
| [Database Migrations (Zero Downtime)](src/main/java/com/rutik/systemdesign/database/database_migrations_zero_downtime/database_migrations_zero_downtime.md) | Flyway, Liquibase, expand-contract, gh-ost, CREATE INDEX CONCURRENTLY |

#### Phase 3 — NoSQL Databases
| Module | Key Concepts |
|--------|-------------|
| [Document Databases](src/main/java/com/rutik/systemdesign/database/document_databases/document_databases.md) | MongoDB WiredTiger, embedding vs referencing, aggregation pipeline, sharding |
| [MongoDB Internals](src/main/java/com/rutik/systemdesign/database/mongodb_internals/mongodb_internals.md) | WiredTiger cache and history store, journal and checkpoints, oplog, elections and rollback, write/read concern, chunk migration and resharding, plan cache |
| [Key-Value Stores](src/main/java/com/rutik/systemdesign/database/key_value_stores/key_value_stores.md) | Redis data structures, persistence (RDB/AOF), Cluster, Streams, Redlock |
| [Redis Internals](src/main/java/com/rutik/systemdesign/database/redis_internals/redis_internals.md) | SDS/listpack/dict encodings, event loop and io-threads, eviction (LRU/LFU), fork + copy-on-write, multi-part AOF, PSYNC and resharding, locks and fencing, Redis 8 vs Valkey 9 |
| [DynamoDB Deep Dive](src/main/java/com/rutik/systemdesign/database/dynamodb_deep_dive/dynamodb_deep_dive.md) | Partitions and replication groups, RCU/WCU arithmetic, per-partition ceilings, adaptive capacity, single-table design, GSI vs LSI, Global Tables, cost model |
| [Wide-Column Databases](src/main/java/com/rutik/systemdesign/database/wide_column_databases/wide_column_databases.md) | Cassandra ring, partition key, compaction strategies, consistency levels |
| [Search Engines](src/main/java/com/rutik/systemdesign/database/search_engines/search_engines.md) | Inverted index, BM25, Elasticsearch ILM, aggregations, deep pagination |
| [Elasticsearch Internals](src/main/java/com/rutik/systemdesign/database/elasticsearch_internals/elasticsearch_internals.md) | Lucene segment files, refresh/flush/merge, translog durability, block-tree term index, inlined skip data, doc values vs stored vs `_source`, BM25 one-byte norms, per-shard IDF and `dfs_query_then_fetch`, PIT + `search_after`, routing factor and `_split`, seq_no/primary-term checkpoints, voting configuration, `doc_count_error`, logsdb/TSDS, frozen tier, `dense_vector` BBQ |
| [Graph Databases](src/main/java/com/rutik/systemdesign/database/graph_databases/graph_databases.md) | Property graph, Neo4j index-free adjacency, Cypher, fraud detection patterns |
| [Time-Series Databases](src/main/java/com/rutik/systemdesign/database/time_series_databases/time_series_databases.md) | TimescaleDB, InfluxDB, ClickHouse, Prometheus, Gorilla XOR compression |
| [Analytical Databases and OLAP](src/main/java/com/rutik/systemdesign/database/analytical_databases_and_olap/analytical_databases_and_olap.md) | Columnar storage, vectorized execution, MergeTree parts, sort keys vs indexes, ClickHouse/Druid/Pinot/DuckDB |
| [Data Warehouse Modeling](src/main/java/com/rutik/systemdesign/database/data_warehouse_modeling/data_warehouse_modeling.md) | Kimball grain and star schemas, fact table types, conformed dimensions, SCD types 0-7, Data Vault 2.0, medallion layers, data contracts |

#### Phase 4 — Emerging Databases
| Module | Key Concepts |
|--------|-------------|
| [Vector Databases](src/main/java/com/rutik/systemdesign/database/vector_databases/vector_databases.md) | HNSW, IVF, PQ, pgvector, hybrid search, multi-tenancy, RAG integration |
| [In-Memory Databases](src/main/java/com/rutik/systemdesign/database/in_memory_databases/in_memory_databases.md) | Redis vs Memcached, VoltDB, Ignite, eviction policies, durability modes |
| [Embedded & Edge Databases](src/main/java/com/rutik/systemdesign/database/embedded_and_edge_databases/embedded_and_edge_databases.md) | SQLite, DuckDB, RocksDB, LMDB, litestream, local-first sync |
| [Lakehouse and Table Formats](src/main/java/com/rutik/systemdesign/database/lakehouse_and_table_formats/lakehouse_and_table_formats.md) | ACID on object storage, snapshot isolation, time travel, Iceberg vs Delta vs Hudi, CoW vs MoR, compaction |

#### Phase 5 — Distributed Database Concepts
| Module | Key Concepts |
|--------|-------------|
| [Replication & High Availability](src/main/java/com/rutik/systemdesign/database/replication_and_high_availability/replication_and_high_availability.md) | Sync vs async, Patroni, split-brain prevention, replication slots, multi-region |
| [Sharding & Partitioning](src/main/java/com/rutik/systemdesign/database/sharding_and_partitioning/sharding_and_partitioning.md) | Consistent hashing, shard key selection, Vitess, celebrity shard, resharding |
| [Distributed Transactions](src/main/java/com/rutik/systemdesign/database/distributed_transactions/distributed_transactions.md) | 2PC, Saga (choreography vs orchestration), outbox pattern, idempotency keys |
| [Consistency Models & Consensus](src/main/java/com/rutik/systemdesign/database/consistency_models_and_consensus/consistency_models_and_consensus.md) | Linearizability, Raft, Paxos, CRDTs, vector clocks, fencing tokens |
| [NewSQL & Distributed SQL](src/main/java/com/rutik/systemdesign/database/newsql_and_distributed_sql/newsql_and_distributed_sql.md) | Spanner TrueTime, CockroachDB Raft, TiDB HTAP, YugabyteDB, global ACID |
| [Database Caching Patterns](src/main/java/com/rutik/systemdesign/database/database_caching_patterns/database_caching_patterns.md) | Cache-aside, write-through, write-behind, stampede prevention, hot key |

#### Phase 6 — Production Operations
| Module | Key Concepts |
|--------|-------------|
| [Connection Pool Management](src/main/java/com/rutik/systemdesign/database/connection_pool_management/connection_pool_management.md) | HikariCP internals, pool sizing formula, PgBouncer transaction mode, K8s storm |
| [Database Performance Tuning](src/main/java/com/rutik/systemdesign/database/database_performance_tuning/database_performance_tuning.md) | shared_buffers, work_mem, checkpoint tuning, autovacuum, slow query analysis |
| [Backup, Recovery & Disaster Recovery](src/main/java/com/rutik/systemdesign/database/backup_recovery_and_disaster_recovery/backup_recovery_and_disaster_recovery.md) | PITR, WAL-G, pgBackRest, RPO/RTO measurement, restore drills |
| [Database Security & Compliance](src/main/java/com/rutik/systemdesign/database/database_security_and_compliance/database_security_and_compliance.md) | RLS, scram-sha-256, pgAudit, HashiCorp Vault, GDPR erasure, TDE |

#### Phase 7 — Architecture & Selection
| Module | Key Concepts |
|--------|-------------|
| [Database Selection Framework](src/main/java/com/rutik/systemdesign/database/database_selection_framework/database_selection_framework.md) | Selection matrix, benchmark traps, TCO analysis, scorecard methodology |
| [Polyglot Persistence Patterns](src/main/java/com/rutik/systemdesign/database/polyglot_persistence_patterns/polyglot_persistence_patterns.md) | CQRS, CDC (Debezium), dual-write failure modes, event sourcing, data mesh |

#### Database Case Studies
| Case Study | Key Databases | Core Concepts | Level |
|------------|--------------|---------------|-------|
| [Banking Ledger](src/main/java/com/rutik/systemdesign/database/case_studies/design_banking_ledger/design_banking_ledger.md) | PostgreSQL, Redis | Double-entry bookkeeping, SERIALIZABLE isolation, idempotency, RPO=0 | Expert |
| [E-Commerce Catalog](src/main/java/com/rutik/systemdesign/database/case_studies/design_ecommerce_catalog/design_ecommerce_catalog.md) | PostgreSQL, Elasticsearch, Redis | Polyglot persistence, CDC sync, inventory counters, full-text search | Advanced |
| [Social Media Feed Storage](src/main/java/com/rutik/systemdesign/database/case_studies/design_social_media_feed_storage/design_social_media_feed_storage.md) | Cassandra, Redis, PostgreSQL | Fan-out on write vs read, celebrity problem, TWCS, trending leaderboards | Advanced |
| [Real-Time Analytics Platform](src/main/java/com/rutik/systemdesign/database/case_studies/design_realtime_analytics_platform/design_realtime_analytics_platform.md) | ClickHouse, Kafka, Redis | Columnar storage, materialized views, HyperLogLog, tenant isolation | Expert |
| [Multi-Tenant SaaS Database](src/main/java/com/rutik/systemdesign/database/case_studies/design_multitenant_saas_database/design_multitenant_saas_database.md) | PostgreSQL (RLS/schema/DB), PgBouncer | Three-tier isolation, RLS, schema-per-tenant, connection pooling at scale | Expert |
| [Monolith to Polyglot Migration](src/main/java/com/rutik/systemdesign/database/case_studies/design_monolith_to_polyglot_migration/design_monolith_to_polyglot_migration.md) | MySQL, PostgreSQL, Elasticsearch, ClickHouse | Strangler fig, CDC, dual-write, validation, zero-downtime migration | Expert |
| [Global Multi-Region OLTP](src/main/java/com/rutik/systemdesign/database/case_studies/design_global_multiregion_oltp/design_global_multiregion_oltp.md) | CockroachDB, Spanner | Sub-10ms regional writes under global ACID, EU data residency | Expert |
| [Vector Search Platform](src/main/java/com/rutik/systemdesign/database/case_studies/design_vector_search_platform/design_vector_search_platform.md) | pgvector, Qdrant, Elasticsearch | 500M embeddings, filtered ANN, hybrid BM25 + dense retrieval | Expert |
| [Chat Message Store](src/main/java/com/rutik/systemdesign/database/case_studies/design_chat_message_store/design_chat_message_store.md) | Cassandra, PostgreSQL, Redis | Clustering key, cursor pagination, read receipts | Advanced |
| [Job Queue on PostgreSQL](src/main/java/com/rutik/systemdesign/database/case_studies/design_job_queue_on_postgres/design_job_queue_on_postgres.md) | PostgreSQL | `SKIP LOCKED` work queue before reaching for a broker | Advanced |
| [10TB Table Migration](src/main/java/com/rutik/systemdesign/database/case_studies/design_10tb_table_migration/design_10tb_table_migration.md) | PostgreSQL, gh-ost, pg_repack | Change a 10TB table's type or schema with no downtime | Expert |
| [Metrics Platform](src/main/java/com/rutik/systemdesign/database/case_studies/design_metrics_platform/design_metrics_platform.md) | Grafana Mimir (Prometheus TSDB blocks), S3, Memcached | Head block + WAL, chunk codec, postings index, compaction, series budget at 150M active series | Expert |
| [Data Warehouse & Semantic Layer](src/main/java/com/rutik/systemdesign/database/case_studies/design_data_warehouse_and_semantic_layer/design_data_warehouse_and_semantic_layer.md) | Snowflake, Apache Iceberg, dbt, MetricFlow | Fact grain, SCD type 2 dimensions, governed metric definitions, ledger reconciliation | Expert |
| [DynamoDB Single-Table Order Service](src/main/java/com/rutik/systemdesign/database/case_studies/design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md) | DynamoDB | Access-pattern-first keys, hot partition keys, idempotent order placement | Advanced |

See the [Database Engineering Master Index](src/main/java/com/rutik/systemdesign/database/README.md) for the full 7-phase learning path, version matrix, and cross-reference map.

---

### Fintech - Payments, Ledgers & Trading Systems Guide

A guide to **the systems that move, record, police and trade money**: money types and rounding, double-entry ledgers, card and bank rails, idempotent money movement, SCA and PCI scope, fraud, KYC and AML, disputes, reconciliation, payouts, billing, treasury, market microstructure, matching engines, exchange architecture, FIX, market data, low-latency engineering, clearing, margin and liquidation, crypto custody, and regulatory reporting. 28 modules across 6 phases, 2 deep-dive sub-files, 6 case studies and 2 cross-cutting files. Link-only: the payment, wallet, ledger and exchange case studies stay in `hld/`, `database/`, `backend/` and `lld/`, and this section teaches the domain those studies assume. Code targets Java 25 and PostgreSQL 18. Every date, threshold and fee comes from the fact pins in the section's CLAUDE.md, fetched 2026-11-06.

| Phase | Modules |
|-------|---------|
| 1 - Money and the Ledger | [Money Representation and Currency](src/main/java/com/rutik/systemdesign/fintech/money_representation_and_currency/money_representation_and_currency.md), [Double-Entry Ledger Design](src/main/java/com/rutik/systemdesign/fintech/double_entry_ledger_design/double_entry_ledger_design.md), [Idempotency and Exactly-Once Money Movement](src/main/java/com/rutik/systemdesign/fintech/idempotency_and_exactly_once_money_movement/idempotency_and_exactly_once_money_movement.md) |
| 2 - Payment Rails and the Ecosystem | [PSPs, Acquirers, Issuers and Networks](src/main/java/com/rutik/systemdesign/fintech/psps_acquirers_issuers_and_networks/psps_acquirers_issuers_and_networks.md), [Card Payments Lifecycle](src/main/java/com/rutik/systemdesign/fintech/card_payments_lifecycle/card_payments_lifecycle.md), [Bank Rails: ACH, SEPA and Wires](src/main/java/com/rutik/systemdesign/fintech/bank_rails_ach_sepa_and_wires/bank_rails_ach_sepa_and_wires.md), [Real-Time Payments and Open Banking](src/main/java/com/rutik/systemdesign/fintech/real_time_payments_and_open_banking/real_time_payments_and_open_banking.md) |
| 3 - Risk, Security and Compliance | [Strong Customer Authentication and 3DS](src/main/java/com/rutik/systemdesign/fintech/strong_customer_authentication_and_3ds/strong_customer_authentication_and_3ds.md), [PCI DSS Scope and Tokenization](src/main/java/com/rutik/systemdesign/fintech/pci_dss_scope_and_tokenization/pci_dss_scope_and_tokenization.md), [Fraud and Risk Scoring](src/main/java/com/rutik/systemdesign/fintech/fraud_and_risk_scoring/fraud_and_risk_scoring.md), [KYC, AML and Sanctions Screening](src/main/java/com/rutik/systemdesign/fintech/kyc_aml_and_sanctions_screening/kyc_aml_and_sanctions_screening.md), [Disputes, Chargebacks and Refunds](src/main/java/com/rutik/systemdesign/fintech/disputes_chargebacks_and_refunds/disputes_chargebacks_and_refunds.md) |
| 4 - Money Operations | [Reconciliation and Settlement Files](src/main/java/com/rutik/systemdesign/fintech/reconciliation_and_settlement_files/reconciliation_and_settlement_files.md), [Wallets, Stored Value and Payouts](src/main/java/com/rutik/systemdesign/fintech/wallets_stored_value_and_payouts/wallets_stored_value_and_payouts.md), [Subscriptions, Billing and Invoicing](src/main/java/com/rutik/systemdesign/fintech/subscriptions_billing_and_invoicing/subscriptions_billing_and_invoicing.md), [Tax for Payment Engineers](src/main/java/com/rutik/systemdesign/fintech/tax_for_payment_engineers/tax_for_payment_engineers.md), [Treasury, Liquidity and FX Operations](src/main/java/com/rutik/systemdesign/fintech/treasury_liquidity_and_fx_operations/treasury_liquidity_and_fx_operations.md) |
| 5 - Markets and Trading Systems | [Market Microstructure and Order Types](src/main/java/com/rutik/systemdesign/fintech/market_microstructure_and_order_types/market_microstructure_and_order_types.md), [Order Books and Matching Engines](src/main/java/com/rutik/systemdesign/fintech/order_books_and_matching_engines/order_books_and_matching_engines.md), [Exchange Architecture and Determinism](src/main/java/com/rutik/systemdesign/fintech/exchange_architecture_and_determinism/exchange_architecture_and_determinism.md), [Market Data Feeds and Multicast](src/main/java/com/rutik/systemdesign/fintech/market_data_feeds_and_multicast/market_data_feeds_and_multicast.md), [FIX Protocol and Order Entry](src/main/java/com/rutik/systemdesign/fintech/fix_protocol_and_order_entry/fix_protocol_and_order_entry.md), [Low-Latency Trading Systems](src/main/java/com/rutik/systemdesign/fintech/low_latency_trading_systems/low_latency_trading_systems.md) |
| 6 - Post-Trade, Digital Assets and Regulation | [CCP Clearing and Settlement](src/main/java/com/rutik/systemdesign/fintech/ccp_clearing_and_settlement/ccp_clearing_and_settlement.md), [Margin, Liquidation and Derivatives Risk](src/main/java/com/rutik/systemdesign/fintech/margin_liquidation_and_derivatives_risk/margin_liquidation_and_derivatives_risk.md), [Crypto Custody and On-Chain Operations](src/main/java/com/rutik/systemdesign/fintech/crypto_custody_and_onchain_operations/crypto_custody_and_onchain_operations.md), [Regulatory Reporting and Audit Trails](src/main/java/com/rutik/systemdesign/fintech/regulatory_reporting_and_audit_trails/regulatory_reporting_and_audit_trails.md), [Build vs Buy and Licensing Strategy](src/main/java/com/rutik/systemdesign/fintech/build_vs_buy_and_licensing_strategy/build_vs_buy_and_licensing_strategy.md) |

Sub-files: [hot_accounts_and_ledger_scaling](src/main/java/com/rutik/systemdesign/fintech/double_entry_ledger_design/hot_accounts_and_ledger_scaling.md), [interchange_and_payment_economics](src/main/java/com/rutik/systemdesign/fintech/card_payments_lifecycle/interchange_and_payment_economics.md). Cross-cutting: [money_movement_invariants](src/main/java/com/rutik/systemdesign/fintech/case_studies/cross_cutting/money_movement_invariants.md), [business_days_cutoffs_and_value_dates](src/main/java/com/rutik/systemdesign/fintech/case_studies/cross_cutting/business_days_cutoffs_and_value_dates.md).

#### Fintech Case Studies
| Case Study | Focus |
|-----------|-------|
| [Design a Payment Reconciliation Platform](src/main/java/com/rutik/systemdesign/fintech/case_studies/design_a_payment_reconciliation_platform.md) | Three-way match across PSPs, acquirers and bank accounts, fee netting, break taxonomy and aging, suspense accounts, provisional vs final match, the ops case UI. Assumed scale: 40M ledger transfers a day, 6 PSPs and acquirers, 14 bank accounts in 5 currencies |
| [Design a Payment Orchestration Layer](src/main/java/com/rutik/systemdesign/fintech/case_studies/design_a_payment_orchestration_layer.md) | Routing on BIN, cost, approval rate and PSP health, soft-decline cascades with idempotency across PSPs, a PCI vault with network tokens, 3DS orchestration, failover, per-PSP recon hand-off. Assumed scale: $20B a year across 4 PSPs and acquirers in 30 countries |
| [Design a Subscription Billing Engine](src/main/java/com/rutik/systemdesign/fintech/case_studies/design_a_subscription_billing_engine.md) | Idempotent metering, rating, anchor-date invoicing, proration, credits, the tax call, dunning, revenue-schedule export, immutable invoices and credit notes. Assumed scale: 3M subscriptions and 2B usage events a day |
| [Design a Card Issuing Platform](src/main/java/com/rutik/systemdesign/fintech/case_studies/design_a_card_issuing_platform.md) | The issuer-side authorization decision inside the network time budget, JIT funding, spend controls, holds and incremental auths, clearing-to-auth matching, issuer-side disputes, stand-in. Assumed scale: 5M cards through a BIN sponsor |
| [Design a Broker Order Management System](src/main/java/com/rutik/systemdesign/fintech/case_studies/design_a_broker_order_management_system.md) | The order state machine, buying-power checks, smart order routing to venues and wholesalers over FIX, fractional shares, drop-copy recon, T+1 through a clearing firm, best-execution reports. Assumed scale: 5M accounts and 20k orders/s at the open |
| [Design a Perpetual Futures Risk Engine](src/main/java/com/rutik/systemdesign/fintech/case_studies/design_a_perpetual_futures_risk_engine.md) | Mark price, funding each interval, the liquidation engine, the insurance fund, ADL ranking, deterministic replay beside the sequencer. Assumed scale: 500 markets and 2M open positions |

See the [Fintech Master Index](src/main/java/com/rutik/systemdesign/fintech/README.md) for the Full/Senior/Principal paths, the Decision Map and the case-study learning path.

---

### Machine Learning (ML) — Senior ML/AI Engineer & Interview Prep Guide

A comprehensive, senior-engineer-level guide to Machine Learning, from mathematical foundations through production MLOps. Covers classical algorithms, deep learning, ML system design, domain specializations (CV, RecSys, NLP, RL, time series), trust-and-safety topics (adversarial ML and robustness, uncertainty quantification and conformal prediction, active learning and weak supervision), a dedicated algorithm-selection module (#33), interpretability and explainability, privacy-preserving ML, multi-task and multi-objective learning, anomaly detection, imbalanced data and leakage traps, JAX and XLA, continual learning, and 30 end-to-end case studies (all on the principal 11-section template, plus 5 cross-cutting shared-primitive files). 50 modules across 8 phases. Deliberately scoped to not overlap with the LLM section (which handles transformers, fine-tuning, RAG, and agents).

#### Phase 1 — Mathematical Foundations
| Module | Key Concepts |
|--------|-------------|
| [Linear Algebra and Calculus](src/main/java/com/rutik/systemdesign/ml/linear_algebra_and_calculus/linear_algebra_and_calculus.md) | Vectors, matrices, eigendecomposition, SVD, gradients, Jacobians, Hessians, chain rule |
| [Probability and Statistics](src/main/java/com/rutik/systemdesign/ml/probability_and_statistics/probability_and_statistics.md) | Distributions, Bayes theorem, MLE, MAP, hypothesis testing, confidence intervals, CLT |
| [Optimization Theory](src/main/java/com/rutik/systemdesign/ml/optimization_theory/optimization_theory.md) | SGD, momentum, Adam, AdamW, LR schedules, convexity, saddle points, second-order methods |
| [Information Theory](src/main/java/com/rutik/systemdesign/ml/information_theory/information_theory.md) | Entropy, cross-entropy loss derivation, KL divergence, mutual information, information gain |

#### Phase 2 — Classical ML (Most Interview-Tested)
| Module | Key Concepts |
|--------|-------------|
| [Supervised Learning](src/main/java/com/rutik/systemdesign/ml/supervised_learning/supervised_learning.md) | Linear/logistic regression, SVM, decision trees, KNN, Naive Bayes — with 4 deep-dive sub-files |
| [Ensemble Methods](src/main/java/com/rutik/systemdesign/ml/ensemble_methods/ensemble_methods.md) | Random Forest, XGBoost, LightGBM, CatBoost, stacking, blending — with 4 deep-dive sub-files |
| [Unsupervised Learning](src/main/java/com/rutik/systemdesign/ml/unsupervised_learning/unsupervised_learning.md) | k-means, DBSCAN, hierarchical clustering, PCA, t-SNE, UMAP |
| [Feature Engineering](src/main/java/com/rutik/systemdesign/ml/feature_engineering/feature_engineering.md) | Encoding, scaling, imputation, target encoding, feature selection, Pipeline patterns |
| [Model Evaluation and Selection](src/main/java/com/rutik/systemdesign/ml/model_evaluation_and_selection/model_evaluation_and_selection.md) | Cross-validation, AUC-ROC/AUC-PR, calibration, bias-variance, Optuna hyperparameter search |
| [Imbalanced Data and Leakage Traps](src/main/java/com/rutik/systemdesign/ml/imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) | SMOTE/class weights/focal loss, PR-AUC vs ROC under imbalance, target/temporal/group leakage, fit-inside-fold discipline |

#### Phase 3 — Deep Learning Foundations
| Module | Key Concepts |
|--------|-------------|
| [Neural Network Fundamentals](src/main/java/com/rutik/systemdesign/ml/neural_network_fundamentals/neural_network_fundamentals.md) | MLPs, backpropagation, activations, weight initialization, batch norm, dropout |
| [Convolutional Neural Networks](src/main/java/com/rutik/systemdesign/ml/convolutional_neural_networks/convolutional_neural_networks.md) | Conv2D, pooling, ResNet skip connections, EfficientNet compound scaling, transfer learning |
| [Recurrent Neural Networks](src/main/java/com/rutik/systemdesign/ml/recurrent_neural_networks/recurrent_neural_networks.md) | LSTM, GRU, vanishing gradients, bidirectional, seq2seq, teacher forcing, CTC loss |
| [Training Deep Networks](src/main/java/com/rutik/systemdesign/ml/training_deep_networks/training_deep_networks.md) | LR warmup, gradient clipping, mixed precision, data augmentation, gradient accumulation |
| [PyTorch Deep Dive](src/main/java/com/rutik/systemdesign/ml/pytorch_deep_dive/pytorch_deep_dive.md) | Storage/strides/views, autograd tape, caching allocator and OOM debugging, torch.compile guards and recompilation, autocast policy, DataLoader workers, torch.export |
| [Generative Models](src/main/java/com/rutik/systemdesign/ml/generative_models/generative_models.md) | VAEs, GANs, Diffusion (DDPM), mode collapse, FID score, classifier-free guidance |

#### Phase 4 — Domain Specializations
| Module | Key Concepts |
|--------|-------------|
| [Computer Vision](src/main/java/com/rutik/systemdesign/ml/computer_vision/computer_vision.md) | Object detection, segmentation, ViT, CLIP, self-supervised vision — with deep-dive sub-files |
| [Natural Language Processing](src/main/java/com/rutik/systemdesign/ml/natural_language_processing/natural_language_processing.md) | Word2Vec, GloVe, TF-IDF, text classification, NER (BIO tagging), CRF, topic modeling — with deep-dive sub-files |
| [Recommender Systems](src/main/java/com/rutik/systemdesign/ml/recommender_systems/recommender_systems.md) | Two-tower retrieval, collaborative filtering, LTR ranking, bandits — with deep-dive sub-files |
| [Time Series Forecasting](src/main/java/com/rutik/systemdesign/ml/time_series_forecasting/time_series_forecasting.md) | ARIMA, Prophet, DeepAR, Temporal Fusion Transformer, walk-forward validation |
| [Reinforcement Learning](src/main/java/com/rutik/systemdesign/ml/reinforcement_learning/reinforcement_learning.md) | MDP, Q-learning, DQN, PPO, actor-critic, reward shaping, RLHF connection |
| [Multi-Task and Multi-Objective Learning](src/main/java/com/rutik/systemdesign/ml/multi_task_and_multi_objective_learning/multi_task_and_multi_objective_learning.md) | Shared-bottom, MMoE, PLE, uncertainty weighting, PCGrad, Pareto optimization, multi-objective ranking |
| [Anomaly Detection](src/main/java/com/rutik/systemdesign/ml/anomaly_detection/anomaly_detection.md) | Isolation Forest, One-Class SVM, LOF, autoencoders, EVT thresholds, streaming detection, PR-AUC evaluation |
| [Information Retrieval and Search](src/main/java/com/rutik/systemdesign/ml/information_retrieval_and_search/information_retrieval_and_search.md) | Inverted index, BM25, dense/hybrid retrieval (HNSW, RRF), cross-encoder reranking, learning-to-rank (LambdaMART), NDCG/MRR/MAP |
| [Speech and Audio ML](src/main/java/com/rutik/systemdesign/ml/speech_and_audio_ml/speech_and_audio_ml.md) | Spectrograms/MFCC, ASR (CTC, RNN-T, Whisper, wav2vec2), speaker ID/diarization, TTS, WER, SpecAugment |

#### Phase 5 — ML Systems and Infrastructure
| Module | Key Concepts |
|--------|-------------|
| [ML System Design](src/main/java/com/rutik/systemdesign/ml/ml_system_design/ml_system_design.md) | 6-step design framework, feature stores, A/B testing, latency budgets — with deep-dive sub-files |
| [Data Pipelines and Processing](src/main/java/com/rutik/systemdesign/ml/data_pipelines_and_processing/data_pipelines_and_processing.md) | PySpark, Great Expectations, DVC, schema evolution, data validation, Lambda vs Kappa |
| [Distributed Training](src/main/java/com/rutik/systemdesign/ml/distributed_training/distributed_training.md) | PyTorch DDP, FSDP, DeepSpeed ZeRO stages, gradient accumulation, mixed precision BF16 |
| [Experiment Tracking and Versioning](src/main/java/com/rutik/systemdesign/ml/experiment_tracking_and_versioning/experiment_tracking_and_versioning.md) | MLflow, W&B, Optuna TPE, DVC, reproducibility checklist, hyperparameter sweeps |
| [MLflow Deep Dive](src/main/java/com/rutik/systemdesign/ml/mlflow_deep_dive/mlflow_deep_dive.md) | Tracking server and schema, `MLmodel` format, signatures, registry aliases vs stages, autolog gaps, MLflow 3 migration, tracing and prompt registry |
| [GPU and Hardware Optimization](src/main/java/com/rutik/systemdesign/ml/gpu_and_hardware_optimization/gpu_and_hardware_optimization.md) | CUDA, tensor cores, memory hierarchy, profiling, gradient checkpointing, DataLoader tuning |
| [JAX and XLA](src/main/java/com/rutik/systemdesign/ml/jax_and_xla/jax_and_xla.md) | Tracing and jaxprs, jit/grad/vmap, pytrees, jax.sharding and shard_map, XLA HLO and fusion, Pallas, recompilation pitfalls |
| [Active Learning and Weak Supervision](src/main/java/com/rutik/systemdesign/ml/active_learning_and_weak_supervision/active_learning_and_weak_supervision.md) | Uncertainty/diversity sampling, query-by-committee, BALD, Snorkel labeling functions, label model, pseudo-labeling, data-centric AI |

#### Phase 6 — Production ML Engineering
| Module | Key Concepts |
|--------|-------------|
| [Model Serving and Inference](src/main/java/com/rutik/systemdesign/ml/model_serving_and_inference/model_serving_and_inference.md) | TorchServe, ONNX, gRPC, dynamic batching, A/B testing, canary, shadow mode |
| [Model Compression and Efficiency](src/main/java/com/rutik/systemdesign/ml/model_compression_and_efficiency/model_compression_and_efficiency.md) | PTQ, QAT, pruning, knowledge distillation, TensorRT, low-rank factorization |
| [Monitoring and Drift Detection](src/main/java/com/rutik/systemdesign/ml/monitoring_and_drift_detection/monitoring_and_drift_detection.md) | Data drift, concept drift, PSI, KS test, SHAP attribution drift, delayed label handling |
| [MLOps and CI/CD](src/main/java/com/rutik/systemdesign/ml/mlops_and_ci_cd/mlops_and_ci_cd.md) | MLflow Registry, Kubeflow Pipelines, Vertex AI, canary deployment, rollback, data validation gates |

#### Phase 7 — Advanced Topics
| Module | Key Concepts |
|--------|-------------|
| [Graph Neural Networks](src/main/java/com/rutik/systemdesign/ml/graph_neural_networks/graph_neural_networks.md) | GCN, GraphSAGE, GAT, GIN, message passing, oversmoothing, PyTorch Geometric |
| [Self-Supervised and Contrastive Learning](src/main/java/com/rutik/systemdesign/ml/self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md) | NT-Xent, InfoNCE, BYOL, ELECTRA, graph SSL, tabular SSL (SCARF) |
| [Causal Inference and ML](src/main/java/com/rutik/systemdesign/ml/causal_inference_and_ml/causal_inference_and_ml.md) | Potential outcomes, propensity scores, uplift modeling, CausalForest, Double ML |
| [Adversarial ML and Robustness](src/main/java/com/rutik/systemdesign/ml/adversarial_ml_and_robustness/adversarial_ml_and_robustness.md) | FGSM/PGD/C&W evasion, data poisoning, backdoors, model extraction, membership inference, adversarial training, randomized smoothing |
| [Uncertainty Quantification and Conformal Prediction](src/main/java/com/rutik/systemdesign/ml/uncertainty_quantification_and_conformal_prediction/uncertainty_quantification_and_conformal_prediction.md) | Aleatoric vs epistemic, MC dropout, deep ensembles, ECE/temperature scaling, conformal prediction sets/intervals, CQR |
| [Interpretability and Explainability](src/main/java/com/rutik/systemdesign/ml/interpretability_and_explainability/interpretability_and_explainability.md) | SHAP (KernelSHAP/TreeSHAP), LIME, integrated gradients, Grad-CAM, permutation importance, PDP/ICE, counterfactuals |
| [Privacy-Preserving ML](src/main/java/com/rutik/systemdesign/ml/privacy_preserving_ml/privacy_preserving_ml.md) | Differential privacy, DP-SGD, federated learning (FedAvg), secure aggregation, PATE, membership inference |
| [Meta-Learning and Few-Shot](src/main/java/com/rutik/systemdesign/ml/meta_learning_and_few_shot/meta_learning_and_few_shot.md) | N-way K-shot, Prototypical Networks, MAML/Reptile, episodic training, metric vs optimization-based |
| [Transfer Learning and Domain Adaptation](src/main/java/com/rutik/systemdesign/ml/transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) | Pretrain-then-adapt ladder, covariate/label/concept shift, importance weighting, domain-adversarial training, MMD, test-time adaptation, self-training, negative transfer |
| [Continual Learning](src/main/java/com/rutik/systemdesign/ml/continual_learning/continual_learning.md) | Stability-plasticity, task/domain/class-incremental, EWC/SI, LwF, replay (ER, DER++, iCaRL), A-GEM, forgetting metrics, loss of plasticity |
| [Fairness and Responsible AI](src/main/java/com/rutik/systemdesign/ml/fairness_and_responsible_ai/fairness_and_responsible_ai.md) | Fairness definitions + impossibility, disparate impact, pre/in/post-processing mitigation, proxies, model cards, EU AI Act |

#### Phase 8 — Interview Consolidation
| Module | Key Concepts |
|--------|-------------|
| [ML Interview Patterns](src/main/java/com/rutik/systemdesign/ml/ml_interview_patterns/ml_interview_patterns.md) | 6-step design framework, debug checklist, system design templates, tradeoff tables |

#### Cross-Cutting Reference (Module #33)
| Module | Key Concepts |
|--------|-------------|
| [Model Selection and Algorithm Choice](src/main/java/com/rutik/systemdesign/ml/model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md) | Algorithm decision matrix, problem-type → algorithm mapping, constraint-driven elimination (latency, interpretability, regulatory), baseline discipline |

#### ML Case Studies
| Case Study | Core ML Concepts |
|------------|-----------------|
| [Design Recommendation Engine](src/main/java/com/rutik/systemdesign/ml/case_studies/design_recommendation_engine.md) | Two-tower retrieval, LightGBM ranking, FAISS ANN, MMR diversity, cold start |
| [Design Fraud Detection](src/main/java/com/rutik/systemdesign/ml/case_studies/design_fraud_detection.md) | Imbalanced classification, SMOTE, Flink streaming features, threshold optimization |
| [Design Search Ranking](src/main/java/com/rutik/systemdesign/ml/case_studies/design_search_ranking.md) | LambdaMART, BM25 + dense hybrid, RRF, IPW position bias, LTR |
| [Design Image Classification Pipeline](src/main/java/com/rutik/systemdesign/ml/case_studies/design_image_classification_pipeline.md) | EfficientNet, DDP training, ONNX, TorchServe batching, drift detection |
| [Design Ads CTR Prediction](src/main/java/com/rutik/systemdesign/ml/case_studies/design_ads_click_prediction.md) | DeepFM, feature hashing, Platt calibration, real-time serving, online learning |
| [Design Anomaly Detection](src/main/java/com/rutik/systemdesign/ml/case_studies/design_anomaly_detection.md) | Isolation Forest, Autoencoder, STL decomposition, CUSUM, alert correlation |
| [Design Demand Forecasting](src/main/java/com/rutik/systemdesign/ml/case_studies/design_demand_forecasting.md) | Global LightGBM, lag features, MinT reconciliation, cold start, walk-forward CV |
| [Design Content Feed Ranking](src/main/java/com/rutik/systemdesign/ml/case_studies/design_content_feed_ranking.md) | MMOE multi-task, DPP diversity, position bias IPW, feedback loop handling |
| [Design Autonomous Driving Perception](src/main/java/com/rutik/systemdesign/ml/case_studies/design_autonomous_driving_perception.md) | Sensor fusion, Kalman filter, Hungarian tracking, 3D detection, safety margins |
| [Design ML Platform](src/main/java/com/rutik/systemdesign/ml/case_studies/design_ml_platform.md) | Feature store, Kubeflow, MLflow registry, A/B routing, GPU cost tracking |
| [Design Churn Prediction](src/main/java/com/rutik/systemdesign/ml/case_studies/design_churn_prediction.md) | Temporal CV, GBDT vs survival vs uplift, T-learner, calibration for budgeting, SHAP |
| [Design Credit Risk Scoring](src/main/java/com/rutik/systemdesign/ml/case_studies/design_credit_risk_scoring.md) | WOE/scorecard, monotonic constraints, reject inference, ECOA/FCRA, fairness audit |
| [Design ETA Prediction](src/main/java/com/rutik/systemdesign/ml/case_studies/design_eta_prediction.md) | Quantile regression, cyclic geo features, real-time Flink pipeline, p90 coverage SLO |
| [Design Marketplace Matching](src/main/java/com/rutik/systemdesign/ml/case_studies/design_marketplace_matching.md) | Demand/supply forecasting, LambdaRank scoring, Hungarian assignment, switchback A/B |
| [Design Customer LTV Prediction](src/main/java/com/rutik/systemdesign/ml/case_studies/design_customer_ltv_prediction.md) | BG/NBD vs LightGBM Cox survival, censoring correction, cohort CV, bid optimization |
| [Design Multi-Touch Attribution](src/main/java/com/rutik/systemdesign/ml/case_studies/design_multi_touch_attribution.md) | Markov removal effects, Shapley Monte Carlo, SUTVA violations, geo holdout |
| [Design Dynamic Pricing](src/main/java/com/rutik/systemdesign/ml/case_studies/design_dynamic_pricing.md) | Demand elasticity, constrained price optimizer, contextual bandits, price war dampening |
| [Design NLP Classification Pipeline](src/main/java/com/rutik/systemdesign/ml/case_studies/design_nlp_classification_pipeline.md) | TF-IDF+LR → DistilBERT cascade, active learning, knowledge distillation |
| [Design Real-Time Personalization](src/main/java/com/rutik/systemdesign/ml/case_studies/design_real_time_personalization.md) | Session encoder GRU, two-tower + FAISS 50k req/s, exploration, cold-start |
| [Design Semantic Search Engine](src/main/java/com/rutik/systemdesign/ml/case_studies/design_semantic_search_engine.md) | Bi-encoder SBERT, FAISS IVF, RRF hybrid, cross-encoder reranking, hard negative mining |
| [Design NER Pipeline](src/main/java/com/rutik/systemdesign/ml/case_studies/design_ner_pipeline.md) | BERT-CRF, BIO tagging, span extraction, subword alignment, active learning for annotation |
| [Design Question Answering System](src/main/java/com/rutik/systemdesign/ml/case_studies/design_question_answering_system.md) | DPR dual-encoder, BERT-large reader, SQuAD 2.0 null score, multi-hop, hybrid RRF |
| [Design a Video Recommendation System](src/main/java/com/rutik/systemdesign/ml/case_studies/design_video_recommendation.md) | Two-tower candidate generation, watch-time-weighted logistic ranking, MMoE multitask, position/selection-bias tower, freshness |
| [Design a Harmful Content Detection System](src/main/java/com/rutik/systemdesign/ml/case_studies/design_harmful_content_detection.md) | Policy taxonomy, classifier cascade, per-policy thresholds, human review queue, adversarial evasion |
| [Design a Document AI Extraction Service](src/main/java/com/rutik/systemdesign/ml/case_studies/design_document_ai_extraction.md) | Layout-aware invoice extraction, per-vendor memory, LLM vs fine-tuned extractor |
| [Design a Company-Wide Experimentation Platform](src/main/java/com/rutik/systemdesign/ml/case_studies/design_experimentation_platform.md) | Concurrent tests on shared traffic, assignment, guardrail metrics, cross-test interference |
| [Design an LLM + Classical Hybrid Support-Ticket Triage System](src/main/java/com/rutik/systemdesign/ml/case_studies/design_llm_hybrid_support_triage.md) | Distilled classifier for head categories, LLM for the long tail, routing between them |
| [Design a Notification Ranking System](src/main/java/com/rutik/systemdesign/ml/case_studies/design_notification_ranking.md) | Uplift-based send decisions, dual-variable harm price, per-user volume budgets, fatigue features, long-horizon holdouts |
| [Design People You May Know](src/main/java/com/rutik/systemdesign/ml/case_studies/design_people_you_may_know.md) | Friends-of-friends, Adamic-Adar, personalized PageRank, GraphSAGE retrieval, reciprocity ranking, privacy gate |
| [Design a Visual Search System](src/main/java/com/rutik/systemdesign/ml/case_studies/design_visual_search.md) | Query crop, metric-learning embeddings, IVF-PQ with filters, product grouping, re-embedding migration |

See the [ML Master Index](src/main/java/com/rutik/systemdesign/ml/README.md) for the full 8-phase learning path, sub-files index, and LLM/ML non-overlap boundary.

---

### MLOps & ML Infra - Senior Engineer & Interview Prep Guide

The lifecycle and platform layer for AI systems. Every artifact an AI feature ships (weights, adapters, prompts, tool and MCP servers, vector indexes, eval sets, decision schemas) is treated as a versioned, gated, rolled-out and rolled-back release input, joined in one release bundle. The section also covers the serving, compute and operations platform that runs them: KServe and the serving platforms, disaggregated inference, multi-LoRA serving, cold start, autoscaling, GPU scheduling and quotas, AI gateways, agent sandbox fleets, decision models, quality monitoring, AI incident response, governance, supply chain security and unit economics. 33 modules across 6 phases, 4 deep-dive sub-files, 10 case studies and 1 cross-cutting file. Link-only: it links to `ml/`, `llm/` and `devops/` for technique and substrate and does not re-teach them. Versions are pinned in the section's CLAUDE.md, fetched 2026-11-25.

| Phase | Modules |
|-------|---------|
| 1 - Lifecycle and artifacts | [mlops_foundations_and_the_ai_lifecycle](src/main/java/com/rutik/systemdesign/mlops/mlops_foundations_and_the_ai_lifecycle/mlops_foundations_and_the_ai_lifecycle.md), [artifact_versioning_and_lineage](src/main/java/com/rutik/systemdesign/mlops/artifact_versioning_and_lineage/artifact_versioning_and_lineage.md), [dataset_and_label_versioning](src/main/java/com/rutik/systemdesign/mlops/dataset_and_label_versioning/dataset_and_label_versioning.md), [prompt_lifecycle_and_versioning](src/main/java/com/rutik/systemdesign/mlops/prompt_lifecycle_and_versioning/prompt_lifecycle_and_versioning.md), [model_registry_and_packaging](src/main/java/com/rutik/systemdesign/mlops/model_registry_and_packaging/model_registry_and_packaging.md), [rag_and_vector_index_lifecycle](src/main/java/com/rutik/systemdesign/mlops/rag_and_vector_index_lifecycle/rag_and_vector_index_lifecycle.md), [agent_tool_and_mcp_server_lifecycle](src/main/java/com/rutik/systemdesign/mlops/agent_tool_and_mcp_server_lifecycle/agent_tool_and_mcp_server_lifecycle.md) |
| 2 - Pipelines, gates and release | [ml_pipelines_and_orchestration](src/main/java/com/rutik/systemdesign/mlops/ml_pipelines_and_orchestration/ml_pipelines_and_orchestration.md), [evaluation_gates_and_eval_sets](src/main/java/com/rutik/systemdesign/mlops/evaluation_gates_and_eval_sets/evaluation_gates_and_eval_sets.md), [continuous_training_and_refresh_policy](src/main/java/com/rutik/systemdesign/mlops/continuous_training_and_refresh_policy/continuous_training_and_refresh_policy.md), [ai_release_engineering](src/main/java/com/rutik/systemdesign/mlops/ai_release_engineering/ai_release_engineering.md) |
| 3 - Serving infrastructure | [deployment_targets_and_serving_patterns](src/main/java/com/rutik/systemdesign/mlops/deployment_targets_and_serving_patterns/deployment_targets_and_serving_patterns.md), [model_serving_platforms](src/main/java/com/rutik/systemdesign/mlops/model_serving_platforms/model_serving_platforms.md), [inference_engine_operations_and_benchmarking](src/main/java/com/rutik/systemdesign/mlops/inference_engine_operations_and_benchmarking/inference_engine_operations_and_benchmarking.md), [distributed_inference_and_disaggregation](src/main/java/com/rutik/systemdesign/mlops/distributed_inference_and_disaggregation/distributed_inference_and_disaggregation.md), [lora_adapter_serving_and_lifecycle](src/main/java/com/rutik/systemdesign/mlops/lora_adapter_serving_and_lifecycle/lora_adapter_serving_and_lifecycle.md), [model_storage_loading_and_cold_start](src/main/java/com/rutik/systemdesign/mlops/model_storage_loading_and_cold_start/model_storage_loading_and_cold_start.md), [inference_autoscaling_and_capacity_planning](src/main/java/com/rutik/systemdesign/mlops/inference_autoscaling_and_capacity_planning/inference_autoscaling_and_capacity_planning.md), [progressive_delivery_for_model_servers](src/main/java/com/rutik/systemdesign/mlops/progressive_delivery_for_model_servers/progressive_delivery_for_model_servers.md), [edge_and_on_device_deployment](src/main/java/com/rutik/systemdesign/mlops/edge_and_on_device_deployment/edge_and_on_device_deployment.md) |
| 4 - Compute platform and training infrastructure | [gpu_cluster_scheduling_and_quotas](src/main/java/com/rutik/systemdesign/mlops/gpu_cluster_scheduling_and_quotas/gpu_cluster_scheduling_and_quotas.md), [ai_networking_and_storage_fabric](src/main/java/com/rutik/systemdesign/mlops/ai_networking_and_storage_fabric/ai_networking_and_storage_fabric.md), [training_infrastructure_operations](src/main/java/com/rutik/systemdesign/mlops/training_infrastructure_operations/training_infrastructure_operations.md), [gpu_observability_and_fleet_health](src/main/java/com/rutik/systemdesign/mlops/gpu_observability_and_fleet_health/gpu_observability_and_fleet_health.md) |
| 5 - Running AI in production | [ai_gateway_operations](src/main/java/com/rutik/systemdesign/mlops/ai_gateway_operations/ai_gateway_operations.md), [agent_runtime_and_sandbox_fleet_operations](src/main/java/com/rutik/systemdesign/mlops/agent_runtime_and_sandbox_fleet_operations/agent_runtime_and_sandbox_fleet_operations.md), [decision_models](src/main/java/com/rutik/systemdesign/mlops/decision_models/decision_models.md), [production_quality_monitoring_and_drift](src/main/java/com/rutik/systemdesign/mlops/production_quality_monitoring_and_drift/production_quality_monitoring_and_drift.md), [ai_incident_response_and_reliability](src/main/java/com/rutik/systemdesign/mlops/ai_incident_response_and_reliability/ai_incident_response_and_reliability.md) |
| 6 - Governance, security, cost and platform strategy | [ai_governance_and_model_risk_operations](src/main/java/com/rutik/systemdesign/mlops/ai_governance_and_model_risk_operations/ai_governance_and_model_risk_operations.md), [ml_supply_chain_security](src/main/java/com/rutik/systemdesign/mlops/ml_supply_chain_security/ml_supply_chain_security.md), [ai_cost_engineering_and_unit_economics](src/main/java/com/rutik/systemdesign/mlops/ai_cost_engineering_and_unit_economics/ai_cost_engineering_and_unit_economics.md), [ml_platform_architecture_and_build_vs_buy](src/main/java/com/rutik/systemdesign/mlops/ml_platform_architecture_and_build_vs_buy/ml_platform_architecture_and_build_vs_buy.md) |

Sub-files: [statistics_of_release_gates](src/main/java/com/rutik/systemdesign/mlops/evaluation_gates_and_eval_sets/statistics_of_release_gates.md), [experimentation_for_generative_features](src/main/java/com/rutik/systemdesign/mlops/ai_release_engineering/experimentation_for_generative_features.md), [multi_region_and_multi_tenant_serving](src/main/java/com/rutik/systemdesign/mlops/deployment_targets_and_serving_patterns/multi_region_and_multi_tenant_serving.md), [kserve_deep_dive](src/main/java/com/rutik/systemdesign/mlops/model_serving_platforms/kserve_deep_dive.md).

#### Case Studies
| Case Study | Focus |
|-----------|-------|
| [Design an AI Release Pipeline](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_an_ai_release_pipeline.md) | 40 AI features, about 300 bundle releases a week through gates, shadow, canary and A/B, rollback under 5 minutes |
| [Design an Embedding Model Migration](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_an_embedding_model_migration.md) | 2B chunks to a new embedding model with zero downtime: dual index, re-embed cost, shadow recall, cutover |
| [Design a Multi-Tenant LoRA Serving Platform](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_a_multi_tenant_lora_serving_platform.md) | 5,000 customer adapters over 3 base models: registry, affinity routing, base-upgrade campaign |
| [Design a Model Weight Distribution System](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_a_model_weight_distribution_system.md) | 0 to 64 nodes of a frontier MoE in under 3 minutes: OCI artifacts, P2P, NVMe cache, streaming load |
| [Design a GPU Fleet Driver and Engine Upgrade Campaign](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_a_gpu_fleet_driver_and_engine_upgrade_campaign.md) | 10,240-GPU fleet driver, GPU Operator, vLLM and NCCL upgrade: compatibility matrix, canary waves, burn-in, numeric-drift replay, rollback limits |
| [Design an Agent Sandbox Fleet](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_an_agent_sandbox_fleet.md) | 100k concurrent coding-agent sandboxes, p99 start under 1 s: warm pools, cells, park by artifact, egress and credential broker, cost per session |
| [Design an On-Device Model Delivery System](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_an_on_device_model_delivery_system.md) | A 3B model plus adapters to 50M phones: OTA deltas, cohort rollout, device matrix, hybrid fallback |
| [Design a Continuous Training and Champion-Challenger System](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_a_continuous_training_and_champion_challenger_system.md) | CT under a 30-day label delay: challenger shadowing, promotion rules, decision-policy versioning |
| [Design an AI Quality Incident Response Program](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_an_ai_quality_incident_response_program.md) | A silent provider model update cuts task success by 8%: quality SLOs, detection, kill switch, re-qualification |
| [Design an AI Governance and Model Inventory Platform](src/main/java/com/rutik/systemdesign/mlops/case_studies/design_an_ai_governance_and_model_inventory_platform.md) | 1,200 models and 300 GenAI use cases at a bank: inventory, risk tiers, approvals, audit evidence from lineage |

See the [MLOps Master Index](src/main/java/com/rutik/systemdesign/mlops/README.md) for the Full/Senior/Principal paths, the Tool Map and the case-study learning path.

---

### DevOps, Cloud & Platform Engineering — Senior Engineer & Interview Prep Guide

A comprehensive, senior-engineer-level guide to **DevOps, SRE, Cloud, and Platform Engineering**, from Linux/OS internals and container runtimes through the full Kubernetes stack, CI/CD and GitOps, Infrastructure as Code, cloud platforms (AWS-primary, GCP/Azure compared), the observability stack, SRE practice, DevSecOps supply-chain security, and specialized platforms (ML/GPU infrastructure, event-streaming operations, performance/load testing). 47 modules across 8 phases + 16 principal case studies + 12 deep-dive sub-files. Deliberately scoped to cross-reference (not duplicate) the `backend/` and `database/` sections.

#### Phase 1 — Foundations
| Module | Key Concepts |
|--------|-------------|
| [Linux & OS Fundamentals](src/main/java/com/rutik/systemdesign/devops/linux_and_os_fundamentals/linux_and_os_fundamentals.md) | Processes, signals, file descriptors, cgroups v2, namespaces, systemd, /proc, ulimits, OOM killer |
| [Shell Scripting & Automation](src/main/java/com/rutik/systemdesign/devops/shell_scripting_and_automation/shell_scripting_and_automation.md) | Bash, `sed`/`awk`/`jq`, Python for ops, idempotent scripts, `set -euo pipefail` |
| [Networking for DevOps](src/main/java/com/rutik/systemdesign/devops/networking_for_devops/networking_for_devops.md) | DNS, CIDR/subnetting, NAT, firewalls, L4/L7 load balancing, TLS/mTLS/certs, Nginx/Envoy |
| [Version Control & Git Workflows](src/main/java/com/rutik/systemdesign/devops/version_control_and_git_workflows/version_control_and_git_workflows.md) | Git internals, trunk-based vs GitFlow, monorepo vs polyrepo, hooks, release tagging |

#### Phase 2 — Containers & Kubernetes
| Module | Key Concepts |
|--------|-------------|
| [Containers & Docker](src/main/java/com/rutik/systemdesign/devops/containers_and_docker/containers_and_docker.md) | Namespaces/cgroups, image layers, multi-stage builds, distroless, BuildKit, registries |
| [Container Runtimes & OCI](src/main/java/com/rutik/systemdesign/devops/container_runtimes_and_oci/container_runtimes_and_oci.md) | containerd, runc, CRI-O, OCI image/runtime spec, gVisor/Kata isolation |
| [Kubernetes Architecture](src/main/java/com/rutik/systemdesign/devops/kubernetes_architecture/kubernetes_architecture.md) | API server, etcd, scheduler, controller-manager, kubelet, kube-proxy, reconciliation loop |
| [Kubernetes Workloads & Objects](src/main/java/com/rutik/systemdesign/devops/kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md) | Pods, Deployments, StatefulSets, DaemonSets, Jobs/CronJobs, Services, Ingress, ConfigMap/Secret |
| [Kubernetes Networking](src/main/java/com/rutik/systemdesign/devops/kubernetes_networking/kubernetes_networking.md) | CNI (Calico/Cilium/eBPF), kube-proxy modes, Ingress, Gateway API, NetworkPolicy, CoreDNS |
| [Kubernetes Storage & State](src/main/java/com/rutik/systemdesign/devops/kubernetes_storage_and_state/kubernetes_storage_and_state.md) | PV/PVC, StorageClass, CSI, StatefulSet storage, volume snapshots |
| [Kubernetes Scheduling & Autoscaling](src/main/java/com/rutik/systemdesign/devops/kubernetes_scheduling_and_autoscaling/kubernetes_scheduling_and_autoscaling.md) | Affinity/taints/tolerations, requests/limits, QoS, HPA/VPA/KEDA, Cluster Autoscaler/Karpenter, PDB |
| [Capacity & Quota Management](src/main/java/com/rutik/systemdesign/devops/capacity_and_quota_management/capacity_and_quota_management.md) | ResourceQuota, LimitRange, PriorityClass and preemption ordering, cloud service quotas, quota exhaustion as an incident class, headroom math |
| [Kubernetes Security](src/main/java/com/rutik/systemdesign/devops/kubernetes_security/kubernetes_security.md) | RBAC, ServiceAccounts, Pod Security Standards, admission control, secrets-at-rest, image policy |
| [Runtime Security & eBPF Observability](src/main/java/com/rutik/systemdesign/devops/runtime_security_and_ebpf_observability/runtime_security_and_ebpf_observability.md) | Falco, Tetragon, seccomp, AppArmor, eBPF-for-security, runtime detection and enforcement |
| [Helm & Package Management](src/main/java/com/rutik/systemdesign/devops/helm_and_package_management/helm_and_package_management.md) | Helm charts/templating/releases, Kustomize overlays, repositories |
| [Kubernetes Operators & CRDs](src/main/java/com/rutik/systemdesign/devops/kubernetes_operators_and_crds/kubernetes_operators_and_crds.md) | CRDs, custom controllers, operator pattern, Operator SDK, reconcile loop |
| [Multi-Cluster & Fleet Management](src/main/java/com/rutik/systemdesign/devops/multi_cluster_and_fleet_management/multi_cluster_and_fleet_management.md) | Cluster API, Karmada, Open Cluster Management, placement policy, fleet-wide GitOps, blast-radius control |

#### Phase 3 — CI/CD & GitOps
| Module | Key Concepts |
|--------|-------------|
| [CI/CD Fundamentals](src/main/java/com/rutik/systemdesign/devops/ci_cd_fundamentals/ci_cd_fundamentals.md) | Pipeline anatomy, stages, artifacts, caching, parallelism, ephemeral runners |
| [CI/CD Platforms](src/main/java/com/rutik/systemdesign/devops/ci_cd_platforms/ci_cd_platforms.md) | GitHub Actions, GitLab CI, Jenkins, Argo Workflows/Tekton, CircleCI |
| [Deployment Strategies](src/main/java/com/rutik/systemdesign/devops/deployment_strategies/deployment_strategies.md) | Rolling/blue-green/canary, feature flags, progressive delivery (Argo Rollouts/Flagger) |
| [GitOps (ArgoCD & Flux)](src/main/java/com/rutik/systemdesign/devops/gitops_argocd_flux/gitops_argocd_flux.md) | Declarative delivery, ArgoCD, Flux, drift detection, app-of-apps, sync waves |
| [Artifact & Registry Management](src/main/java/com/rutik/systemdesign/devops/artifact_and_registry_management/artifact_and_registry_management.md) | Container/artifact registries, Artifactory/Nexus, SemVer, promotion across envs |

#### Phase 4 — Infrastructure as Code & Config
| Module | Key Concepts |
|--------|-------------|
| [Infrastructure as Code (Terraform)](src/main/java/com/rutik/systemdesign/devops/infrastructure_as_code_terraform/infrastructure_as_code_terraform.md) | Core, state, modules, providers, workspaces, drift, import, remote backends, locking |
| [Terraform Advanced & Alternatives](src/main/java/com/rutik/systemdesign/devops/terraform_advanced_and_alternatives/terraform_advanced_and_alternatives.md) | Terragrunt, Pulumi, CloudFormation/CDK, OpenTofu, Terratest, policy (Sentinel/OPA) |
| [Configuration Management](src/main/java/com/rutik/systemdesign/devops/configuration_management/configuration_management.md) | Ansible/Chef/Puppet/Salt, idempotency, push vs pull, immutable infra, Packer |
| [Secrets Management](src/main/java/com/rutik/systemdesign/devops/secrets_management/secrets_management.md) | HashiCorp Vault, dynamic secrets, AWS/GCP secret managers, External Secrets Operator, SOPS, rotation |
| [Certificate & PKI Lifecycle](src/main/java/com/rutik/systemdesign/devops/certificate_and_pki_lifecycle/certificate_and_pki_lifecycle.md) | cert-manager, ACME and DNS-01, private CA hierarchy, mTLS rotation at fleet scale, certificate expiry as an incident class |

#### Phase 5 — Cloud Platforms (AWS-primary)
| Module | Key Concepts |
|--------|-------------|
| [Cloud Fundamentals & AWS](src/main/java/com/rutik/systemdesign/devops/cloud_fundamentals_and_aws/cloud_fundamentals_and_aws.md) | IAM, VPC, EC2, S3/EBS, ELB/ALB, Route53, RDS, EKS, Well-Architected Framework |
| [GCP & Azure Essentials](src/main/java/com/rutik/systemdesign/devops/gcp_and_azure_essentials/gcp_and_azure_essentials.md) | GKE/GCS/Cloud Run/IAM, AKS/Blob/Entra ID; AWS↔GCP↔Azure mapping |
| [Serverless & FaaS](src/main/java/com/rutik/systemdesign/devops/serverless_and_faas/serverless_and_faas.md) | Lambda/Cloud Functions/Knative, cold starts, event-driven, API Gateway, Step Functions |
| [Cloud Networking & CDN](src/main/java/com/rutik/systemdesign/devops/cloud_networking_and_cdn/cloud_networking_and_cdn.md) | VPC peering, Transit Gateway, PrivateLink, CloudFront/Cloudflare CDN, global LB, DNS |
| [Cloud Cost Optimization (FinOps)](src/main/java/com/rutik/systemdesign/devops/cloud_cost_optimization_finops/cloud_cost_optimization_finops.md) | Tagging, rightsizing, spot/reserved/savings plans, FinOps practice, cost allocation |

#### Phase 6 — Observability & SRE
| Module | Key Concepts |
|--------|-------------|
| [Observability: Metrics & Prometheus](src/main/java/com/rutik/systemdesign/devops/observability_metrics_prometheus/observability_metrics_prometheus.md) | Prometheus architecture, PromQL, exporters, recording/alerting rules, Thanos/Mimir, cardinality |
| [Observability: Logging](src/main/java/com/rutik/systemdesign/devops/observability_logging/observability_logging.md) | Aggregation, EFK/ELK, Loki, structured logging, retention/sampling, parsing pipelines |
| [Observability: Tracing & OTel](src/main/java/com/rutik/systemdesign/devops/observability_tracing_and_otel/observability_tracing_and_otel.md) | OpenTelemetry collector pipelines, Jaeger/Tempo, sampling, span propagation |
| [Continuous Profiling](src/main/java/com/rutik/systemdesign/devops/continuous_profiling/continuous_profiling.md) | Pyroscope v2, Parca, eBPF agents, pprof scrape, span profiles, OTel Profiles (alpha), symbolization, overhead and storage math |
| [Visualization & Alerting](src/main/java/com/rutik/systemdesign/devops/visualization_and_alerting/visualization_and_alerting.md) | Grafana dashboards, Alertmanager routing, PagerDuty/OpsGenie, SLO burn-rate alerts |
| [SRE Principles & SLOs](src/main/java/com/rutik/systemdesign/devops/sre_principles_and_slos/sre_principles_and_slos.md) | SLI/SLO/SLA, error budgets, toil, capacity planning, Google SRE practices |
| [Incident Management & On-Call](src/main/java/com/rutik/systemdesign/devops/incident_management_and_oncall/incident_management_and_oncall.md) | Incident command, severity levels, on-call rotations, blameless postmortems, MTTR/MTTD |

#### Phase 7 — DevSecOps & Reliability
| Module | Key Concepts |
|--------|-------------|
| [DevSecOps & Supply Chain Security](src/main/java/com/rutik/systemdesign/devops/devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) | SAST/DAST/SCA, image scanning (Trivy/Grype), SBOM, Sigstore/cosign, SLSA levels |
| [Policy as Code & Compliance](src/main/java/com/rutik/systemdesign/devops/policy_as_code_and_compliance/policy_as_code_and_compliance.md) | OPA/Rego, Gatekeeper, Kyverno, CIS benchmarks, SOC2/PCI/HIPAA controls, admission control |
| [Disaster Recovery & Resilience](src/main/java/com/rutik/systemdesign/devops/disaster_recovery_and_resilience/disaster_recovery_and_resilience.md) | RTO/RPO, multi-region DR (active-active/passive), failover, restore drills |
| [Platform Engineering & IDP](src/main/java/com/rutik/systemdesign/devops/platform_engineering_and_idp/platform_engineering_and_idp.md) | Internal developer platforms, Backstage, golden paths, self-service, Crossplane |
| [Developer Experience Metrics](src/main/java/com/rutik/systemdesign/devops/developer_experience_metrics/developer_experience_metrics.md) | DORA five as event model and SQL, SPACE, DevEx, DX Core 4, DORA 2025 profiles, small-sample statistics, AI-tool measurement |

#### Phase 8 — Specialized Platforms & Performance
| Module | Key Concepts |
|--------|-------------|
| [ML Platform & GPU Infrastructure](src/main/java/com/rutik/systemdesign/devops/ml_platform_and_gpu_infrastructure/ml_platform_and_gpu_infrastructure.md) | NVIDIA GPU Operator, device plugin, MIG/time-slicing, Karpenter GPU NodePools, Kubeflow/Ray on K8s, training vs serving infra, multi-tenant GPU scheduling |
| [Event Streaming Operations](src/main/java/com/rutik/systemdesign/devops/event_streaming_operations/event_streaming_operations.md) | Strimzi/Kafka operator, partition & disk sizing, consumer-lag monitoring, rebalancing, rack awareness, KRaft, tiered storage |
| [Performance & Load Testing](src/main/java/com/rutik/systemdesign/devops/performance_and_load_testing/performance_and_load_testing.md) | k6, Locust, distributed load generation, soak/spike/capacity tests, percentile latency, coordinated omission, CI performance gates |

#### DevOps Case Studies
| Case Study | Core Concepts |
|------------|--------------|
| [Design a CI/CD Platform](src/main/java/com/rutik/systemdesign/devops/case_studies/design_ci_cd_platform.md) | Multi-tenant CI/CD at scale, ephemeral runners, distributed artifact caching, pipeline isolation |
| [Design a Kubernetes Platform](src/main/java/com/rutik/systemdesign/devops/case_studies/design_kubernetes_platform.md) | Multi-cluster, multi-tenant K8s platform, control-plane scaling, admission policy, Karpenter |
| [Design a Kubernetes Fleet Upgrade Program](src/main/java/com/rutik/systemdesign/devops/case_studies/design_kubernetes_fleet_upgrade_program.md) | Quarterly upgrades for 200 clusters across EKS, GKE, AKS and Cluster API: gates, waves, version skew, add-on matrix, node-pool strategy, rollback limits, SLOs |
| [Design an Observability Platform](src/main/java/com/rutik/systemdesign/devops/case_studies/design_observability_platform.md) | Metrics+logs+traces at scale (Prometheus/Thanos + Loki + Tempo), cardinality, retention tiers |
| [Design a GitOps Delivery Pipeline](src/main/java/com/rutik/systemdesign/devops/case_studies/design_gitops_delivery_pipeline.md) | ArgoCD app-of-apps, canary via Argo Rollouts, metric-gated promotion, automated rollback |
| [Design a Secrets Management Platform](src/main/java/com/rutik/systemdesign/devops/case_studies/design_secrets_management_platform.md) | Vault dynamic secrets, External Secrets Operator, rotation, lease/revocation, audit |
| [Design Multi-Region DR](src/main/java/com/rutik/systemdesign/devops/case_studies/design_multi_region_dr_architecture.md) | RTO/RPO targets, active-active vs active-passive, failover automation, restore drills |
| [Design an Autoscaling Platform](src/main/java/com/rutik/systemdesign/devops/case_studies/design_autoscaling_platform.md) | HPA/VPA/KEDA, Karpenter consolidation, scale-to-zero, cost-aware elasticity |
| [Design a Log Aggregation Pipeline](src/main/java/com/rutik/systemdesign/devops/case_studies/design_log_aggregation_pipeline.md) | High-volume ingestion, backpressure, parsing pipelines, hot/warm/cold retention |
| [Design an Internal Developer Platform](src/main/java/com/rutik/systemdesign/devops/case_studies/design_internal_developer_platform.md) | Backstage golden paths, Crossplane infra abstraction, paved-road self-service |
| [Design an Incident Response System](src/main/java/com/rutik/systemdesign/devops/case_studies/design_incident_response_system.md) | Alert routing, on-call escalation, SLO burn-rate alerting, postmortem workflow |
| [Design a Container Registry](src/main/java/com/rutik/systemdesign/devops/case_studies/design_container_registry.md) | Image scanning, cosign signing, promotion across environments, admission enforcement |
| [Design a Zero-Downtime Infra Migration](src/main/java/com/rutik/systemdesign/devops/case_studies/design_zero_downtime_infra_migration.md) | Strangler-fig infra migration, dual-run, traffic shifting, rollback safety |
| [Design an ML Platform Infrastructure](src/main/java/com/rutik/systemdesign/devops/case_studies/design_ml_platform_infrastructure.md) | Multi-tenant GPU scheduling (Kueue gang/quota/borrowing), MIG vs time-slicing, Karpenter Spot/On-Demand pools, KServe scale-to-zero, 22%→65% utilization |
| [Design a Multi-Tenant Platform](src/main/java/com/rutik/systemdesign/devops/case_studies/design_multi_tenant_platform.md) | Namespace / node-pool / vCluster / cluster-per-tenant isolation ladder, NetworkPolicy, Pod Security Admission, gVisor and Kata |
| [Design a GPU Training and Inference Cluster](src/main/java/com/rutik/systemdesign/devops/case_studies/design_gpu_training_and_inference_cluster.md) | DRA allocation, gang scheduling with Kueue/Volcano, NCCL topology, Spot plus checkpointing, vLLM/KServe serving |

See the [DevOps Master Index](src/main/java/com/rutik/systemdesign/devops/README.md) for the full 8-phase learning path, AWS↔GCP↔Azure mapping, cross-reference map, non-overlap boundary, and the build-status tracker.

---

### GPGPU Programming — CUDA, ROCm, Metal, Vulkan

A comprehensive, senior-engineer-level guide to **general-purpose GPU programming**, from the **kernel author's** viewpoint: NVIDIA CUDA as the core path (the SIMT execution model and GPU hardware architecture, the core CUDA programming model, the performance-engineering discipline that dominates senior GPU interviews, advanced execution, the library and Tensor-Core ecosystem, profiling and debugging), then AMD ROCm/HIP, Apple Silicon and Metal, and Vulkan compute at the same altitude, joined by a cross-vendor concept map and portability survey. 39 modules across 11 phases + 13 principal case studies + 5 deep-dive sub-files + 6 cross-cutting files. Code is CUDA C++ + Python (CuPy/Numba/Triton/PyTorch) in Phases 1-6, HIP C++ in Phase 8, MSL + Swift/MLX in Phase 9, GLSL/Slang in Phase 10. Deliberately scoped to cross-reference (not duplicate) the GPU material in `ml/`, `llm/`, `mlops/` and `devops/`.

#### Phase 1 — GPU Foundations
| Module | Key Concepts |
|--------|-------------|
| [GPU Computing Foundations](src/main/java/com/rutik/systemdesign/cuda/gpu_computing_foundations/gpu_computing_foundations.md) | Throughput vs latency, SIMT vs SIMD, Amdahl/Gustafson, host/device model, PCIe vs NVLink, when the GPU wins |
| [GPU Hardware Architecture](src/main/java/com/rutik/systemdesign/cuda/gpu_hardware_architecture/gpu_hardware_architecture.md) | SM anatomy, CUDA cores, warp schedulers, register file, L1/L2/HBM, generations (Volta→Blackwell), compute capability, Tensor Cores |
| [CUDA Toolkit & Compilation](src/main/java/com/rutik/systemdesign/cuda/cuda_toolkit_and_compilation/cuda_toolkit_and_compilation.md) | nvcc pipeline, PTX vs SASS, fatbin/JIT, `compute_XX`/`sm_XX`, `__CUDA_ARCH__`, driver vs runtime API, nvrtc |

#### Phase 2 — Core CUDA Programming
| Module | Key Concepts |
|--------|-------------|
| [CUDA Programming Model & Kernels](src/main/java/com/rutik/systemdesign/cuda/cuda_programming_model_and_kernels/cuda_programming_model_and_kernels.md) | `<<<grid,block>>>`, thread hierarchy, `threadIdx`/`blockIdx`, 1D/2D/3D indexing, grid-stride loops, function qualifiers |
| [Warps & SIMT Execution](src/main/java/com/rutik/systemdesign/cuda/warps_and_simt_execution/warps_and_simt_execution.md) | warp=32, lockstep, warp scheduling, divergence + predication, `__syncwarp`, active mask, independent thread scheduling |
| [CUDA Memory Model & Hierarchy](src/main/java/com/rutik/systemdesign/cuda/cuda_memory_model_and_hierarchy/cuda_memory_model_and_hierarchy.md) | global/shared/local/constant/texture/register, scope + lifetime, unified virtual addressing, L1/L2/HBM, `__restrict__` |
| [Memory Management & Data Transfer](src/main/java/com/rutik/systemdesign/cuda/memory_management_and_data_transfer/memory_management_and_data_transfer.md) | `cudaMalloc`/`cudaMemcpy`, pinned vs pageable, unified memory (prefetch/advise), zero-copy, async copy, error checking |

#### Phase 3 — Performance Engineering (the interview core)
| Module | Key Concepts |
|--------|-------------|
| [Memory Coalescing & Access Patterns](src/main/java/com/rutik/systemdesign/cuda/memory_coalescing_and_access_patterns/memory_coalescing_and_access_patterns.md) | Coalesced vs strided, 128-byte transactions, alignment, AoS vs SoA, vectorized loads (`float4`), the transpose problem |
| [Shared Memory & Bank Conflicts](src/main/java/com/rutik/systemdesign/cuda/shared_memory_and_bank_conflicts/shared_memory_and_bank_conflicts.md) | Tiling, 32 banks, conflicts + padding, broadcast, dynamic shared memory, shared-mem GEMM tile |
| [Occupancy & Launch Configuration](src/main/java/com/rutik/systemdesign/cuda/occupancy_and_launch_configuration/occupancy_and_launch_configuration.md) | Occupancy, register/shared-mem limits, occupancy calculator, block-size tuning, latency hiding, `__launch_bounds__` |
| [Synchronization & Atomics](src/main/java/com/rutik/systemdesign/cuda/synchronization_and_atomics/synchronization_and_atomics.md) | `__syncthreads`, races, `atomicAdd`/CAS, memory fences, atomic contention, `cuda::atomic`, cooperative groups |
| [Parallel Patterns: Reduction, Scan, Histogram](src/main/java/com/rutik/systemdesign/cuda/parallel_patterns_reduction_scan_histogram/parallel_patterns_reduction_scan_histogram.md) | Reduction ladder, scan/prefix-sum, histogram, the canonical optimization walkthroughs |
| [Warp-Level Primitives & Cooperative Groups](src/main/java/com/rutik/systemdesign/cuda/warp_level_primitives_and_cooperative_groups/warp_level_primitives_and_cooperative_groups.md) | `__shfl_*_sync`, vote/ballot, warp-aggregated atomics, cooperative groups, grid sync, warp reduction |
| [GPU Algorithms: Sort, Sparse, Graph and Search](src/main/java/com/rutik/systemdesign/cuda/gpu_algorithms_sort_sparse_graph_and_search/gpu_algorithms_sort_sparse_graph_and_search.md) | Onesweep radix sort, segmented sort, top-k, CSR/ELL/SELL SpMV and SpMM, frontier BFS, GPU hash tables, CAGRA and IVF-PQ |

#### Phase 4 — Advanced Execution & Multi-GPU
| Module | Key Concepts |
|--------|-------------|
| [Streams, Events & Concurrency](src/main/java/com/rutik/systemdesign/cuda/streams_events_and_concurrency/streams_events_and_concurrency.md) | Streams, async, events/timing, overlap compute+transfer, default vs per-thread-default stream, priorities, callbacks |
| [CUDA Graphs](src/main/java/com/rutik/systemdesign/cuda/cuda_graphs/cuda_graphs.md) | Graph capture, instantiate, launch-overhead reduction, graph update, when it wins |
| [Multi-GPU Programming & NCCL](src/main/java/com/rutik/systemdesign/cuda/multi_gpu_programming_and_nccl/multi_gpu_programming_and_nccl.md) | P2P, NVLink/NVSwitch, GPUDirect, device selection, NCCL collectives, data/model decomposition |
| [Dynamic Parallelism & Advanced Kernels](src/main/java/com/rutik/systemdesign/cuda/dynamic_parallelism_and_advanced_kernels/dynamic_parallelism_and_advanced_kernels.md) | Device-side launch, nested parallelism, persistent kernels, producer-consumer, when it helps vs hurts |

#### Phase 5 — Libraries, Tensor Cores & Ecosystem
| Module | Key Concepts |
|--------|-------------|
| [Tensor Cores & Mixed Precision](src/main/java/com/rutik/systemdesign/cuda/tensor_cores_and_mixed_precision/tensor_cores_and_mixed_precision.md) | WMMA/`mma`, FP16/BF16/TF32/FP8, matrix fragments, loss scaling, cuBLAS/cuDNN TC paths, when TC engages |
| [Async Data Movement & Warp Specialization](src/main/java/com/rutik/systemdesign/cuda/async_data_movement_and_warp_specialization/async_data_movement_and_warp_specialization.md) | cp.async, TMA and multicast, mbarrier phase/parity, `cuda::pipeline`, producer/consumer warp specialization, warpgroups and `wgmma`, clusters and DSMEM, PDL, `tcgen05` and Tensor Memory |
| [CuTe Layout Algebra](src/main/java/com/rutik/systemdesign/cuda/cute_layout_algebra/cute_layout_algebra.md) | Layouts (shape:stride), composition, complement, logical divide/product, `local_tile`/partition, swizzles, TiledCopy and TiledMMA, CuTe DSL |
| [CUDA Math & DNN Libraries](src/main/java/com/rutik/systemdesign/cuda/cuda_math_and_dnn_libraries/cuda_math_and_dnn_libraries.md) | cuBLAS, cuDNN, CUTLASS, cuFFT, cuSPARSE, cuRAND, Thrust; library-vs-custom-kernel; CUTLASS templating |
| [Python GPU Ecosystem](src/main/java/com/rutik/systemdesign/cuda/python_gpu_ecosystem/python_gpu_ecosystem.md) | CuPy, Numba CUDA, PyCUDA, PyTorch custom CUDA/C++ extensions, `torch.compile`/Inductor, DLPack |
| [Triton & Kernel DSLs](src/main/java/com/rutik/systemdesign/cuda/triton_and_kernel_dsls/triton_and_kernel_dsls.md) | Triton programming model, block-level abstraction, autotuning, Triton vs CUDA C++, where Triton wins/loses |

#### Phase 6 — Profiling & Correctness
| Module | Key Concepts |
|--------|-------------|
| [Profiling & Performance Analysis](src/main/java/com/rutik/systemdesign/cuda/profiling_and_performance_analysis/profiling_and_performance_analysis.md) | Nsight Systems vs Compute, roofline, achieved occupancy, DRAM throughput, warp-stall reasons, guided analysis |
| [Debugging, Correctness & Numerics](src/main/java/com/rutik/systemdesign/cuda/debugging_correctness_and_numerics/debugging_correctness_and_numerics.md) | cuda-gdb, compute-sanitizer (memcheck/racecheck/synccheck/initcheck), error macros, FP/FMA, determinism, fast-math |

#### Phase 7 — Cross-Vendor Map
| Module | Key Concepts |
|--------|-------------|
| [Cross-Vendor GPU Concept Map](src/main/java/com/rutik/systemdesign/cuda/cross_vendor_gpu_concept_map/cross_vendor_gpu_concept_map.md) | warp / wavefront / SIMD-group / subgroup; shared / LDS / threadgroup / workgroup memory; matrix units; queues; scopes |

#### Phase 8 — AMD ROCm & HIP
| Module | Key Concepts |
|--------|-------------|
| [AMD GPU Architecture: CDNA and RDNA](src/main/java/com/rutik/systemdesign/cuda/amd_gpu_architecture_cdna_and_rdna/amd_gpu_architecture_cdna_and_rdna.md) | MI300X/MI325X/MI355X, RDNA 4, XCD chiplets, wave64 vs wave32, CU/SIMD layout, LDS, MFMA, Infinity Cache, `gfx` targets |
| [HIP Programming and Porting](src/main/java/com/rutik/systemdesign/cuda/hip_programming_and_porting/hip_programming_and_porting.md) | HIP runtime API, `amdclang++`/hipcc, hipify-clang vs hipify-perl, `warpSize`-64 traps, 64-bit ballots, `--offload-arch`, HIP on NVIDIA |
| [ROCm Libraries and Kernel DSLs](src/main/java/com/rutik/systemdesign/cuda/rocm_libraries_and_kernel_dsls/rocm_libraries_and_kernel_dsls.md) | hipBLASLt, rocBLAS, MIOpen, rocPRIM/hipCUB, rocWMMA, Composable Kernel, AITER, Triton on AMD, PyTorch on ROCm |
| [ROCm Profiling and Debugging](src/main/java/com/rutik/systemdesign/cuda/rocm_profiling_and_debugging/rocm_profiling_and_debugging.md) | rocprofv3, rocprof-compute roofline, ROCm Systems Profiler, rocgdb, amd-smi, counters vs Nsight |
| [Multi-GPU on AMD: RCCL and xGMI](src/main/java/com/rutik/systemdesign/cuda/multi_gpu_on_amd_rccl_and_xgmi/multi_gpu_on_amd_rccl_and_xgmi.md) | RCCL, xGMI full mesh, per-direction link bandwidth, rocSHMEM, peer access, partition modes |

#### Phase 9 — Apple Silicon & Metal
| Module | Key Concepts |
|--------|-------------|
| [Apple Silicon GPU Architecture](src/main/java/com/rutik/systemdesign/cuda/apple_silicon_gpu_architecture/apple_silicon_gpu_architecture.md) | Unified memory, TBDR, 32-wide SIMD-groups, threadgroup memory, Dynamic Caching, GPU vs Neural Engine |
| [Metal Compute Programming](src/main/java/com/rutik/systemdesign/cuda/metal_compute_programming/metal_compute_programming.md) | MSL, command queues/buffers/encoders, pipelines, SIMD-group functions, `simdgroup_matrix`, Metal 4 tensors, storage modes |
| [Metal Performance Shaders, MLX and PyTorch MPS](src/main/java/com/rutik/systemdesign/cuda/metal_performance_shaders_mlx_and_pytorch_mps/metal_performance_shaders_mlx_and_pytorch_mps.md) | MPS, MPSGraph, MLX and `mx.fast.metal_kernel`, PyTorch MPS backend, Core ML hand-off |
| [Metal Profiling and Debugging](src/main/java/com/rutik/systemdesign/cuda/metal_profiling_and_debugging/metal_profiling_and_debugging.md) | Xcode GPU capture, Metal System Trace, shader profiler and cost graph, API and shader validation |

#### Phase 10 — Vulkan Compute
| Module | Key Concepts |
|--------|-------------|
| [Vulkan Compute Fundamentals](src/main/java/com/rutik/systemdesign/cuda/vulkan_compute_fundamentals/vulkan_compute_fundamentals.md) | Devices and queues, compute pipelines, descriptor sets, push constants, memory types, barriers, timeline semaphores, SPIR-V |
| [Vulkan Compute Advanced and Ecosystem](src/main/java/com/rutik/systemdesign/cuda/vulkan_compute_advanced_and_ecosystem/vulkan_compute_advanced_and_ecosystem.md) | Subgroups, cooperative matrix, integer dot product, buffer device address, MoltenVK, llama.cpp/IREE/ncnn, RenderDoc |

#### Phase 11 — Portability Strategy
| Module | Key Concepts |
|--------|-------------|
| [GPU Portability: HIP, SYCL & Beyond](src/main/java/com/rutik/systemdesign/cuda/gpu_portability_hip_sycl_and_beyond/gpu_portability_hip_sycl_and_beyond.md) | Portability survey: SYCL/oneAPI, OpenCL, WebGPU, ZLUDA/SCALE/chipStar, `hipify`, portability-vs-peak-performance tradeoff |

#### CUDA Case Studies
| Case Study | What It Covers |
|------------|----------------|
| [Optimize a Matrix Multiplication Kernel](src/main/java/com/rutik/systemdesign/cuda/case_studies/optimize_matrix_multiplication_kernel.md) | The full GEMM ladder: naive → coalesced → shared-mem tiled → register-blocked → Tensor Core, with roofline at each rung |
| [Implement a High-Performance Reduction](src/main/java/com/rutik/systemdesign/cuda/case_studies/implement_high_performance_reduction.md) | The 7-rung reduction ladder from divergent addressing to warp-shuffle and cooperative-groups grid reduction |
| [Build a Flash Attention Kernel](src/main/java/com/rutik/systemdesign/cuda/case_studies/build_a_flash_attention_kernel.md) | Fused softmax-attention, online softmax, shared-memory tiling — the "why fuse to avoid HBM round-trips" argument |
| [Accelerate 2D Convolution & Stencil](src/main/java/com/rutik/systemdesign/cuda/case_studies/accelerate_2d_convolution_and_stencil.md) | Shared-memory tiling with halo regions, separable filters, constant memory |
| [Port a CPU Pipeline to GPU](src/main/java/com/rutik/systemdesign/cuda/case_studies/port_a_cpu_pipeline_to_gpu.md) | End-to-end methodology: profile → Amdahl budget → incremental port → transfer overlap → verify numerics |
| [Optimize LLM Inference Kernels](src/main/java/com/rutik/systemdesign/cuda/case_studies/optimize_llm_inference_kernels.md) | GEMV/attention/KV-cache kernels, INT8/FP8 matmul, fusion — the kernel-level twin of the LLM inference platform |
| [Write a Blackwell GEMM with the CuTe DSL](src/main/java/com/rutik/systemdesign/cuda/case_studies/write_a_blackwell_gemm_with_cute_dsl.md) | TMA descriptors, `tcgen05` and TMEM, the producer/consumer warp split, why a naive Hopper port leaves the machine idle |
| [Optimize MoE Expert-Parallel Dispatch](src/main/java/com/rutik/systemdesign/cuda/case_studies/optimize_moe_expert_parallel_dispatch.md) | All-to-all as the bottleneck under dynamic routing, token permutation kernels, capacity-factor padding, overlapping dispatch with expert compute |
| [Port an LLM Kernel to AMD MI300X](src/main/java/com/rutik/systemdesign/cuda/case_studies/port_an_llm_kernel_to_amd_mi300.md) | hipify, the wave64 retune, the 64 KB LDS budget, MFMA via Composable Kernel or Triton, the rocprof-compute loop |
| [Run LLM Inference on Apple Silicon](src/main/java/com/rutik/systemdesign/cuda/case_studies/run_llm_inference_on_apple_silicon.md) | MLX and a custom Metal kernel on M-series: the unified-memory budget, 4-bit quantized matmul, the SIMD-group matrix path |
| [Ship One Kernel Across NVIDIA, AMD and Apple](src/main/java/com/rutik/systemdesign/cuda/case_studies/ship_one_kernel_across_nvidia_amd_and_apple.md) | One fused kernel via Triton, HIP and MSL; a per-vendor correctness and performance matrix; multi-vendor CI |
| [Implement GPU Radix Sort and Top-K](src/main/java/com/rutik/systemdesign/cuda/case_studies/implement_gpu_radix_sort_and_top_k.md) | LSD radix sort with stable warp-match ranking, Onesweep decoupled look-back, float key transform, radix select versus warp select for top-k |
| [Build a GPU ANN Search Kernel](src/main/java/com/rutik/systemdesign/cuda/case_studies/build_a_gpu_ann_search_kernel.md) | CAGRA-style graph walk with a shared-memory visited hash, IVF-PQ scan with the LUT in shared memory, refine with k0 = 4k, single-CTA versus multi-CTA |

See the [GPGPU Master Index](src/main/java/com/rutik/systemdesign/cuda/README.md) for the full 11-phase learning path, the nested Full / Senior / Principal paths, the GPU architecture & compute-capability reference, the cross-reference map, and the build-status tracker.

---

### CS Fundamentals — Senior Engineer & Interview Prep Guide

The language-agnostic computer-science spine: 31 modules across 5 phases + 6 interview-problem walkthrough case studies + the DSA pattern playbooks topic (32 Study topics in the game). Teaches DS&A, operating systems, computer architecture, systems foundations, and cryptography at the CS-theory level, with explicit crosslinks to the deep applied treatments in `java/`, `python/`, `backend/`, `database/`, and `devops/`.

#### Phase 1 — Complexity & Computation

| Module | Key Concepts |
|--------|-------------|
| [complexity_analysis_and_big_o](src/main/java/com/rutik/systemdesign/cs_fundamentals/complexity_analysis_and_big_o/complexity_analysis_and_big_o.md) | Big-O/Θ/Ω, amortized analysis, Master theorem, recurrences |
| [number_systems_and_bit_manipulation](src/main/java/com/rutik/systemdesign/cs_fundamentals/number_systems_and_bit_manipulation/number_systems_and_bit_manipulation.md) | Binary/hex, two's complement, IEEE-754, bitwise ops and tricks, endianness |
| [recursion_and_problem_solving_patterns](src/main/java/com/rutik/systemdesign/cs_fundamentals/recursion_and_problem_solving_patterns/recursion_and_problem_solving_patterns.md) | Call stack, backtracking, two-pointer, sliding window, divide-and-conquer framing |
| [discrete_math_for_engineers](src/main/java/com/rutik/systemdesign/cs_fundamentals/discrete_math_for_engineers/discrete_math_for_engineers.md) | Propositional/predicate logic, sets/relations/functions, induction, combinatorics, recurrences (Master Theorem), probability, modular arithmetic |

#### Phase 2 — Data Structures

| Module | Key Concepts |
|--------|-------------|
| [arrays_strings_and_hashing](src/main/java/com/rutik/systemdesign/cs_fundamentals/arrays_strings_and_hashing/arrays_strings_and_hashing.md) | Dynamic arrays (1.5–2× growth), hash tables (chaining/open addressing, load factor 0.75), sets |
| [linked_lists_stacks_and_queues](src/main/java/com/rutik/systemdesign/cs_fundamentals/linked_lists_stacks_and_queues/linked_lists_stacks_and_queues.md) | Singly/doubly lists, stacks, queues, deques, monotonic stack/queue, circular buffers |
| [trees_and_binary_search_trees](src/main/java/com/rutik/systemdesign/cs_fundamentals/trees_and_binary_search_trees/trees_and_binary_search_trees.md) | Binary tree traversals, BST, AVL/red-black (concept), B/B+ trees (concept), trie |
| [heaps_and_priority_queues](src/main/java/com/rutik/systemdesign/cs_fundamentals/heaps_and_priority_queues/heaps_and_priority_queues.md) | Binary heap, heapify O(n), d-ary heaps, extract-min O(log n), k-way merge |
| [graphs_tries_and_advanced_structures](src/main/java/com/rutik/systemdesign/cs_fundamentals/graphs_tries_and_advanced_structures/graphs_tries_and_advanced_structures.md) | Graph representations, trie, union-find/DSU (path compression + union by rank), segment tree, Fenwick tree, Bloom filter |
| [spatial_and_persistent_data_structures](src/main/java/com/rutik/systemdesign/cs_fundamentals/spatial_and_persistent_data_structures/spatial_and_persistent_data_structures.md) | k-d trees, quadtrees, R-trees, Z-order/Hilbert curves, geohash, S2/H3, path copying, HAMTs, ropes, B^epsilon-trees |
| [Probabilistic and Streaming Data Structures](src/main/java/com/rutik/systemdesign/cs_fundamentals/probabilistic_and_streaming_structures/probabilistic_and_streaming_structures.md) | Bloom/cuckoo filters, Count-Min, HyperLogLog, MinHash/LSH, t-digest, reservoir sampling, consistent hashing |

#### Phase 3 — Algorithms

| Module | Key Concepts |
|--------|-------------|
| [sorting_and_searching](src/main/java/com/rutik/systemdesign/cs_fundamentals/sorting_and_searching/sorting_and_searching.md) | Merge/quick/heap sort, counting/radix sort, binary search variants |
| [dynamic_programming](src/main/java/com/rutik/systemdesign/cs_fundamentals/dynamic_programming/dynamic_programming.md) | Memoisation vs tabulation, knapsack, LCS, edit distance, coin change |
| [greedy_and_divide_and_conquer](src/main/java/com/rutik/systemdesign/cs_fundamentals/greedy_and_divide_and_conquer/greedy_and_divide_and_conquer.md) | Exchange argument, interval scheduling, Huffman coding, D&C recurrences |
| [graph_and_string_algorithms](src/main/java/com/rutik/systemdesign/cs_fundamentals/graph_and_string_algorithms/graph_and_string_algorithms.md) | BFS/DFS, Dijkstra, Bellman-Ford, Kruskal/Prim, KMP, Rabin-Karp, Z-algorithm |

#### Phase 4 — Operating Systems

| Module | Key Concepts |
|--------|-------------|
| [processes_threads_and_context_switching](src/main/java/com/rutik/systemdesign/cs_fundamentals/processes_threads_and_context_switching/processes_threads_and_context_switching.md) | Process vs thread, address spaces, user/kernel mode, context switch cost ~1–10 µs |
| [cpu_scheduling_algorithms](src/main/java/com/rutik/systemdesign/cs_fundamentals/cpu_scheduling_algorithms/cpu_scheduling_algorithms.md) | FCFS, SJF, Round-Robin, MLFQ, preemption, starvation, CFS concept |
| [memory_management_and_virtual_memory](src/main/java/com/rutik/systemdesign/cs_fundamentals/memory_management_and_virtual_memory/memory_management_and_virtual_memory.md) | Paging (4 KB pages), TLB, page faults, page-replacement (OPT/LRU/Clock) |
| [file_systems_and_persistent_storage](src/main/java/com/rutik/systemdesign/cs_fundamentals/file_systems_and_persistent_storage/file_systems_and_persistent_storage.md) | Inodes, page cache, journaling vs copy-on-write, fsync semantics, durable rename, SSD write amplification, RAID and erasure coding |
| [deadlocks_and_synchronization](src/main/java/com/rutik/systemdesign/cs_fundamentals/deadlocks_and_synchronization/deadlocks_and_synchronization.md) | Mutex/semaphore/monitor, Coffman conditions, prevention/avoidance/detection, dining philosophers |
| [Memory Models and Concurrency Theory](src/main/java/com/rutik/systemdesign/cs_fundamentals/memory_models_and_concurrency_theory/memory_models_and_concurrency_theory.md) | happens-before, DRF-SC, SC/TSO/weak, acquire-release, linearizability vs serializability, ABA |
| [virtualization_and_containers_from_first_principles](src/main/java/com/rutik/systemdesign/cs_fundamentals/virtualization_and_containers_from_first_principles/virtualization_and_containers_from_first_principles.md) | Popek-Goldberg, trap-and-emulate, VT-x, EPT/NPT, virtio, namespaces, cgroups v2, seccomp, gVisor/Firecracker/Kata |

#### Phase 5 — Systems & Security Foundations

| Module | Key Concepts |
|--------|-------------|
| [computer_architecture_and_memory_hierarchy](src/main/java/com/rutik/systemdesign/cs_fundamentals/computer_architecture_and_memory_hierarchy/computer_architecture_and_memory_hierarchy.md) | CPU pipeline, branch prediction, L1/L2/L3 cache (64 B line), false sharing, NUMA |
| [networking_fundamentals](src/main/java/com/rutik/systemdesign/cs_fundamentals/networking_fundamentals/networking_fundamentals.md) | OSI/TCP-IP primer, TCP vs UDP, DNS resolution, TLS handshake concept |
| [distributed_systems_theory](src/main/java/com/rutik/systemdesign/cs_fundamentals/distributed_systems_theory/distributed_systems_theory.md) | System and failure models, FLP, 2f+1 and 3f+1 bounds, Lamport/vector/hybrid logical clocks, TrueTime, linearizability vs sequential consistency |
| [database_and_storage_fundamentals](src/main/java/com/rutik/systemdesign/cs_fundamentals/database_and_storage_fundamentals/database_and_storage_fundamentals.md) | ACID, isolation levels, indexing concept, storage hierarchy (SSD vs HDD latency) |
| [cryptography_fundamentals](src/main/java/com/rutik/systemdesign/cs_fundamentals/cryptography_fundamentals/cryptography_fundamentals.md) | Hash functions, symmetric/asymmetric encryption, HMAC, digital signatures, Diffie-Hellman, salting |
| [character_encoding_deep_dive](src/main/java/com/rutik/systemdesign/cs_fundamentals/character_encoding_deep_dive/character_encoding_deep_dive.md) | Unicode code points/planes, UTF-8/16/32, surrogate pairs, BOM, normalization (NFC/NFD/NFKC/NFKD), grapheme clusters, mojibake |
| [theory_of_computation](src/main/java/com/rutik/systemdesign/cs_fundamentals/theory_of_computation/theory_of_computation.md) | DFA/NFA, regular languages & pumping lemma, CFG/PDA, Turing machines, halting problem, P vs NP, NP-completeness |
| [Information Theory and Compression](src/main/java/com/rutik/systemdesign/cs_fundamentals/information_theory_and_compression/information_theory_and_compression.md) | Entropy, source and channel coding, KL/cross-entropy, Kolmogorov complexity, entropy/dictionary/lossy coding |
| [how_code_runs_compilers_and_interpreters](src/main/java/com/rutik/systemdesign/cs_fundamentals/how_code_runs_compilers_and_interpreters/how_code_runs_compilers_and_interpreters.md) | Lexer/parser/AST, symbol tables, IR & optimization, codegen, compiler vs interpreter, JIT vs AOT, linker/loader, ELF |

#### CS Fundamentals Case Studies (interview-problem walkthroughs)

| Case Study | Core Concepts |
|-----------|--------------|
| [design_lru_cache.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/case_studies/design_lru_cache.md) | HashMap + doubly-linked list, O(1) get/put, eviction policy spectrum |
| [top_k_and_streaming_problems.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/case_studies/top_k_and_streaming_problems.md) | Min-heap top-K, quickselect O(n), count-min sketch, streaming median with two heaps |
| [dynamic_programming_patterns.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/case_studies/dynamic_programming_patterns.md) | Four DP families, memoisation vs tabulation, space optimisation |
| [graph_traversal_and_shortest_path.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/case_studies/graph_traversal_and_shortest_path.md) | BFS/DFS/Dijkstra/topo sort/union-find on canonical interview problems |
| [autocomplete_and_string_search.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/case_studies/autocomplete_and_string_search.md) | Trie + KMP/Rabin-Karp, search-engine and IDE autocomplete |
| [interval_and_scheduling_problems.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/case_studies/interval_and_scheduling_problems.md) | Greedy + sorting + heap: merge intervals, meeting rooms, task scheduler |

#### DSA Pattern Playbooks — L5 Interview Pattern-Recognition Layer

> **New:** After completing Phases 1–3, use [dsa_patterns/](src/main/java/com/rutik/systemdesign/cs_fundamentals/dsa_patterns/dsa_patterns.md) to develop the "fairly certain guess" skill — recognizing which pattern to apply to an unseen problem.

| File | Purpose |
|------|---------|
| [dsa_patterns/dsa_patterns.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/dsa_patterns/dsa_patterns.md) | Recognition engine: UMPIRE method, constraints→complexity table, cue→pattern lookup, decision tree, 26-pattern index |
| [dsa_patterns/interview_execution_playbook.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/dsa_patterns/interview_execution_playbook.md) | L5 rubric, 5-minute opening ritual, communication scripts, "what to say when stuck" |
| [dsa_patterns/study_plans.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/dsa_patterns/study_plans.md) | Blind 75 + NeetCode 150 mapped to patterns with LeetCode links |
| [dsa_patterns/ai_assisted_round_playbook.md](src/main/java/com/rutik/systemdesign/cs_fundamentals/dsa_patterns/ai_assisted_round_playbook.md) | The AI-assisted coding round: format, driving the assistant, verifying its output |
| 26 pattern playbooks | Two pointers, sliding window, fast/slow, prefix sum, hashing, cyclic sort, monotonic stack, LL reversal, merge intervals, binary search, top-K, k-way merge, two heaps, tree BFS/DFS, graph traversal, topo sort, union-find, trie, shortest path, backtracking, DP, greedy, bit manipulation, matrix traversal, sweep line |

See the [CS Fundamentals Master Index](src/main/java/com/rutik/systemdesign/cs_fundamentals/README.md) for the full 5-phase learning path, scope & non-overlap boundary, cross-reference map, and build-status tracker.

---

### Technologies — Per-Technology Deep Dives

A canonical, senior-engineer-level module per major infrastructure technology — architecture, internals with real configs, operations, and when NOT to reach for it — cross-linked back into the concept sections (`backend/`, `llm/`, `ml/`, `devops/`, `cuda/`) that use each technology as a worked example. A technology earns a module here only when no existing section already owns it (Kafka stays in `backend/kafka_deep_dive`; vLLM stays in `llm/vllm_deep_dive`).

| Module | Category | Key Topics |
|--------|----------|-----------|
| [apache_airflow](src/main/java/com/rutik/systemdesign/technologies/apache_airflow/apache_airflow.md) | Workflow Orchestration | Scheduler loop, executors (Local/Celery/Kubernetes), DAGs, deferrable operators, backfills, HA scheduler |
| [temporal_durable_execution](src/main/java/com/rutik/systemdesign/technologies/temporal_durable_execution/temporal_durable_execution.md) | Durable Execution | Event history + replay determinism, the four activity timeouts, signals/queries/updates, Continue-As-New, patching vs Pinned Worker Deployments, immutable `numHistoryShards` |
| [ray_distributed_computing](src/main/java/com/rutik/systemdesign/technologies/ray_distributed_computing/ray_distributed_computing.md) | Distributed Python Compute / AI Runtime | Tasks/actors/objects and ownership, GCS fault tolerance, object store and spilling, placement groups, KubeRay, Ray Data/Train/Serve/LLM, autoscaler, token auth |
| [nvidia_triton_inference_server](src/main/java/com/rutik/systemdesign/technologies/nvidia_triton_inference_server/nvidia_triton_inference_server.md) | GPU Model Serving | Model repository + `config.pbtxt`, backends, dynamic batching, ensembles/BLS, `perf_analyzer` |
| [intel_openvino](src/main/java/com/rutik/systemdesign/technologies/intel_openvino/intel_openvino.md) | CPU/Edge Inference & Optimization | IR + `ovc`/`convert_model`, device plugins (CPU/GPU/NPU), AUTO/HETERO + performance hints, async infer requests, NNCF INT8/INT4, model caching, OVMS, `openvino-genai` |
| [envoy_proxy](src/main/java/com/rutik/systemdesign/technologies/envoy_proxy/envoy_proxy.md) | L7 Proxy & Service-Mesh Data Plane | Listener/filter-chain/route/cluster/endpoint model, xDS + ADS ordering, LB policies and locality/priority/panic mode, the `enforcing_*` outlier trap, circuit breaking as five ceilings, retry budgets, the seven-layer timeout stack, `%RESPONSE_FLAGS%`, Wasm/Lua/ext_authz/ext_proc |
| [cilium](src/main/java/com/rutik/systemdesign/technologies/cilium/cilium.md) | eBPF Networking | eBPF datapath, kube-proxy replacement, network policy, Hubble |
| [hashicorp_vault](src/main/java/com/rutik/systemdesign/technologies/hashicorp_vault/hashicorp_vault.md) | Secrets Management | Barrier + four-layer key hierarchy, seal/unseal and why recovery keys cannot unseal, Integrated Storage, every secrets engine, the KV v2 `data/` policy trap, leases and the lease-count arithmetic, secret-zero and auth methods, `bound_claims` vs `claim_mappings`, policies + identity, response wrapping, audit refusal, Agent/VSO/CSI, quotas, rekey vs rotate, the OpenBao delta |
| [keycloak_identity_and_access_management](src/main/java/com/rutik/systemdesign/technologies/keycloak_identity_and_access_management/keycloak_identity_and_access_management.md) | Identity and Access Management | Realms and clients, SSO vs client sessions, token timeouts and revocation latency, persistent sessions and caches, flows, key rotation, token exchange V2 vs V1, Organizations, federated client auth, JWT grant, agent delegation, Operator update strategies, sizing, multi-cluster v2 |
| [debezium_change_data_capture](src/main/java/com/rutik/systemdesign/technologies/debezium_change_data_capture/debezium_change_data_capture.md) | Change Data Capture | Logical decoding and output plugins, what a replication slot pins (`restart_lsn`, `confirmed_flush_lsn`, `catalog_xmin`), `flush.lsn.source` and the idle-captured-table heartbeat trap, `REPLICA IDENTITY` and `before: null`, TOAST and `__debezium_unavailable_value`, snapshot modes and their removals, the incremental-snapshot watermark algorithm, the four-quadrant position-loss recovery table, the never-compact schema-history topic, ordering per key / per table / never across tables, the five tombstone modes, the `EventRouter` defaults, why `tasks.max` is ignored |
| [Apache Iceberg](src/main/java/com/rutik/systemdesign/technologies/apache_iceberg/apache_iceberg.md) | Spec versions, catalogs, metadata layout, maintenance procedures, and engine integrations |
| [apache_flink](src/main/java/com/rutik/systemdesign/technologies/apache_flink/apache_flink.md) | Stream Processing | Watermarks, keyed state, checkpoints, exactly-once |
| [apache_spark](src/main/java/com/rutik/systemdesign/technologies/apache_spark/apache_spark.md) | Distributed Batch and Streaming Engine | Driver/executor runtime, Catalyst, AQE defaults, join strategies, sort-based shuffle and its protections, memory model arithmetic, partition sizing, ANSI mode in 4.0, Spark Connect, Real-Time Mode sizing, Declarative Pipelines, native accelerators |
| [trino](src/main/java/com/rutik/systemdesign/technologies/trino/trino.md) | Distributed SQL Query Engine | Coordinator/worker MPP, connectors |

See the [Technologies Master Index](src/main/java/com/rutik/systemdesign/technologies/README.md) for the learning path, Knowledge-Question Map, and Study Plan.

---

### Soft Skills & Leadership — Senior to Principal Engineer Guide

The half of the job the other content sections do not cover: getting the design approved, getting the other team to adopt it, getting the headcount, and surviving the behavioural loop. Written to the same evidence bar as everything else — named companies, named books, real numbers, verbatim scripts, and a `Weak version -> Strong version` pair in every module in place of the repo's usual broken-code-then-fix.

| Phase | Modules |
|-------|---------|
| 1 — What Seniority Actually Means | [engineering_career_ladders](src/main/java/com/rutik/systemdesign/soft_skills/engineering_career_ladders/engineering_career_ladders.md), [scope_impact_and_ownership](src/main/java/com/rutik/systemdesign/soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md), [staff_plus_archetypes](src/main/java/com/rutik/systemdesign/soft_skills/staff_plus_archetypes/staff_plus_archetypes.md) |
| 2 — Vocabulary & Precision | [precise_technical_vocabulary](src/main/java/com/rutik/systemdesign/soft_skills/precise_technical_vocabulary/precise_technical_vocabulary.md), [business_and_finance_vocabulary](src/main/java/com/rutik/systemdesign/soft_skills/business_and_finance_vocabulary/business_and_finance_vocabulary.md), [leadership_and_org_vocabulary](src/main/java/com/rutik/systemdesign/soft_skills/leadership_and_org_vocabulary/leadership_and_org_vocabulary.md), [hedging_commitment_and_disagreement](src/main/java/com/rutik/systemdesign/soft_skills/hedging_commitment_and_disagreement/hedging_commitment_and_disagreement.md) |
| 3 — Writing That Travels | [technical_writing_for_engineers](src/main/java/com/rutik/systemdesign/soft_skills/technical_writing_for_engineers/technical_writing_for_engineers.md), [design_docs_rfcs_and_adrs](src/main/java/com/rutik/systemdesign/soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md), [executive_communication](src/main/java/com/rutik/systemdesign/soft_skills/executive_communication/executive_communication.md), [upward_and_async_communication](src/main/java/com/rutik/systemdesign/soft_skills/upward_and_async_communication/upward_and_async_communication.md), [incident_communication_and_postmortems](src/main/java/com/rutik/systemdesign/soft_skills/incident_communication_and_postmortems/incident_communication_and_postmortems.md) |
| 4 — Influence, Conflict, Negotiation | [influence_without_authority](src/main/java/com/rutik/systemdesign/soft_skills/influence_without_authority/influence_without_authority.md), [giving_and_receiving_feedback](src/main/java/com/rutik/systemdesign/soft_skills/giving_and_receiving_feedback/giving_and_receiving_feedback.md), [difficult_conversations_and_conflict](src/main/java/com/rutik/systemdesign/soft_skills/difficult_conversations_and_conflict/difficult_conversations_and_conflict.md), [negotiation_for_engineers](src/main/java/com/rutik/systemdesign/soft_skills/negotiation_for_engineers/negotiation_for_engineers.md), [scope_prioritization_and_saying_no](src/main/java/com/rutik/systemdesign/soft_skills/scope_prioritization_and_saying_no/scope_prioritization_and_saying_no.md) |
| 5 — Leading People and Teams | [mentorship_and_sponsorship](src/main/java/com/rutik/systemdesign/soft_skills/mentorship_and_sponsorship/mentorship_and_sponsorship.md), [technical_leadership_and_execution](src/main/java/com/rutik/systemdesign/soft_skills/technical_leadership_and_execution/technical_leadership_and_execution.md), [technical_strategy_and_vision](src/main/java/com/rutik/systemdesign/soft_skills/technical_strategy_and_vision/technical_strategy_and_vision.md), [cross_functional_collaboration](src/main/java/com/rutik/systemdesign/soft_skills/cross_functional_collaboration/cross_functional_collaboration.md), [team_health_and_sustainable_pace](src/main/java/com/rutik/systemdesign/soft_skills/team_health_and_sustainable_pace/team_health_and_sustainable_pace.md) |
| 6 — Interviews & Career Operations | [behavioral_interview_systems](src/main/java/com/rutik/systemdesign/soft_skills/behavioral_interview_systems/behavioral_interview_systems.md), [story_portfolio_and_star_frameworks](src/main/java/com/rutik/systemdesign/soft_skills/story_portfolio_and_star_frameworks/story_portfolio_and_star_frameworks.md), [interviewing_as_the_interviewer](src/main/java/com/rutik/systemdesign/soft_skills/interviewing_as_the_interviewer/interviewing_as_the_interviewer.md), [performance_reviews_and_promotions](src/main/java/com/rutik/systemdesign/soft_skills/performance_reviews_and_promotions/performance_reviews_and_promotions.md) |
| 7 — 2026 | [ai_era_engineering_leadership](src/main/java/com/rutik/systemdesign/soft_skills/ai_era_engineering_leadership/ai_era_engineering_leadership.md) |

Plus 8 case studies — a full Amazon behavioural loop, getting a migration approved, saying no to a VP, a SEV1 and its blameless postmortem, an underperforming teammate, a staff promotion packet, a design disagreement re-run correctly, and translating a platform bet to the CFO. See the [Soft Skills Master Index](src/main/java/com/rutik/systemdesign/soft_skills/README.md) for the Full/Senior/Principal paths, the Knowledge-Question Map, and the 6-week Study Plan.

---

### Book Summaries — Read the Section, Skip the Book

In-depth, chapter-by-chapter summaries of foundational engineering books, written so that reading the section is as close as possible to reading the book — then cross-linked back into the topic deep dives (`database/`, `hld/`, `backend/`). Organized by book (one folder per book; one sub-folder per chapter), using a book-faithful chapter template that mirrors each chapter's own section order so nothing is dropped.

| Book | Author | Chapters | Folder |
|------|--------|----------|--------|
| [Designing Data-Intensive Applications](src/main/java/com/rutik/systemdesign/book/designing_data_intensive_applications/designing_data_intensive_applications.md) | Martin Kleppmann | 12 (+ preface) | `book/designing_data_intensive_applications/` |
| [Designing Data-Intensive Applications (2nd ed.)](src/main/java/com/rutik/systemdesign/book/ddia_2e/ddia_2e.md) | Martin Kleppmann & Chris Riccomini | 14 | `book/ddia_2e/` |
| [System Design Interview — Vol 1](src/main/java/com/rutik/systemdesign/book/system_design_interview_vol_1/system_design_interview_vol_1.md) | Alex Xu | 16 | `book/system_design_interview_vol_1/` |
| [System Design Interview — Vol 2](src/main/java/com/rutik/systemdesign/book/system_design_interview_vol_2/system_design_interview_vol_2.md) | Alex Xu & Sahn Lam | 13 | `book/system_design_interview_vol_2/` |
| [Machine Learning System Design Interview](src/main/java/com/rutik/systemdesign/book/machine_learning_system_design_interview/machine_learning_system_design_interview.md) | Ali Aminian & Alex Xu | 11 | `book/machine_learning_system_design_interview/` |
| [Designing Machine Learning Systems](src/main/java/com/rutik/systemdesign/book/designing_machine_learning_systems/designing_machine_learning_systems.md) | Chip Huyen | 11 | `book/designing_machine_learning_systems/` |
| [Understanding Distributed Systems](src/main/java/com/rutik/systemdesign/book/understanding_distributed_systems/understanding_distributed_systems.md) | Roberto Vitillo | 33 (as 5 parts) | `book/understanding_distributed_systems/` |

Each chapter covers the book's sections in depth with Mermaid/ASCII diagrams, a key-concept glossary, tradeoff tables, production pitfalls, and 15+ interview Q&As. See the [Book Section Index](src/main/java/com/rutik/systemdesign/book/README.md) for the per-book master indexes (part maps, chapter tables, and recommended reading paths).

---

## How to Use This Repository

### By role

To go from your level to the next one, start with the [career path](src/main/java/com/rutik/systemdesign/career/README.md). It gives you one task at a time, from no code to staff engineer. The table below gives reading orders.

| You are... | Start here |
|------------|-----------|
| **Java/Spring backend engineer** | `java/` phases 1-4 → `spring/` phases 1-5 → `hld/` case studies |
| **Python/FastAPI engineer** | `python/` phases 1-3 (language + async) → `fastapi/` phases 1-3 (ASGI stack) → FastAPI case studies |
| **ML engineer** | `ml/` phases 1-3 (math + classical) → phase 5 (ML systems) → ML case studies |
| **Go backend / platform engineer** | `go/` phases 1-3 (language → concurrency → runtime) → phase 4 (stdlib services) → Go case studies → `devops/` for the platform layer |
| **Rust systems / backend engineer** | `rust/` phases 1-3 (ownership, types, concurrency and async) → phase 5 (services) → Rust case studies; `cs_fundamentals/memory_models_and_concurrency_theory` for the theory under atomics |
| **Frontend / full-stack engineer** | `frontend_platform/` phase 1 (browser + DOM + CSS) → `typescript/` phases 1-2 (language) → `react/` phases 1-4 → React case studies → `frontend_platform/` phase 4 for Web Vitals and a11y |
| **Frontend system-design interview (2 weeks)** | `react/` phases 1-2 → `frontend_platform/web_performance_and_core_web_vitals` and `accessibility_and_wcag` → all 8 React case studies |
| **Performance engineer** | `backend/performance_engineering_method/` → `backend/tail_latency_and_fan_out/` → `backend/queueing_theory_for_capacity/` → `backend/off_cpu_and_ebpf_analysis/` → `backend/performance_incident_playbook/` |
| **MLOps / ML platform engineer** | `mlops/` phases 1-2 (artifacts, gates, release) → phase 3 (serving infrastructure) → phase 5 (running AI in production) → MLOps case studies; `devops/` for the Kubernetes and GPU substrate |
| **LLM/AI engineer** | `llm/foundations_and_architecture/` → `llm/rag_fundamentals/` → `llm/agents_and_tool_use/` → LLM case studies |
| **System design interview** | `hld/` core concepts → `lld/` design patterns → section-specific case studies |
| **Payments / fintech backend engineer** | `fintech/` phases 1-4 → reconciliation, orchestration and billing case studies; `hld/case_studies/design_payment_system.md` and `database/case_studies/design_banking_ledger` for the end-to-end designs |
| **Trading systems engineer** | `fintech/` phase 5 → exchange architecture and low latency → broker OMS and perpetual risk case studies; `hld/case_studies/design_stock_exchange.md`; `java/case_studies/design_low_latency_market_data_handler.md` |
| **Database/backend infra** | `database/` phases 1-3 → `backend/` phases 1-4 → respective case studies |
| **DevOps / SRE / Platform engineer** | `devops/` phase 1-2 (Linux → containers → Kubernetes) → phase 3-4 (CI/CD, IaC) → phase 6 (Observability, SRE) → DevOps case studies |
| **Algorithm / coding interview prep** | `cs_fundamentals/` phase 1 (Big-O) → phase 2 (data structures) → phase 3 (algorithms) → `cs_fundamentals/case_studies/` for walkthroughs |
| **Behavioural / leadership interview prep** | `soft_skills/` phase 1 (ladders + scope) → phase 2 (vocabulary) → phase 6 (behavioural systems + story portfolio) → `soft_skills/case_studies/the_amazon_loop.md` |
| **Senior engineer going for Staff** | `soft_skills/` phases 1-5 in order, principal tier → `soft_skills/case_studies/writing_the_promotion_packet.md` |
| **Senior AI + Java engineer** | `java/` phases 1-4 → `spring/spring_ai/` → `llm/foundations_and_architecture/` → `llm/agents_and_tool_use/` → `llm/` case studies; cross-reference `hld/consensus_algorithms/` + `ml/neural_network_fundamentals/` |

### Navigation

- Every section has a **master index** (`README.md`) with a phase diagram and cross-reference map
- Every section has a **`CLAUDE.md`** with its module list, planned additions, cross-reference map, and section-specific authoring rules — used by Claude Code when editing that section
- Every `case_studies/` directory has a **learning path** (`case_studies/case_studies.md`) showing reading order
- All modules follow the **14-section template**: §2 Intuition, §6 Mechanics, §12 Interview Q&As — same structure everywhere
- **Cross-links** connect related concepts across sections (e.g., SQLAlchemy pooling → `database/connection_pool_management`, FastAPI WebSockets → `backend/websockets_and_sse`)

### Content format

Each module README contains: concept overview, intuition analogy, core principles, architecture diagrams (ASCII), detailed mechanics with real code, real-world examples, tradeoff tables, pitfalls with BROKEN→FIX examples, 10+ interview Q&As, best practices, and a capstone case study.

## Quick Reference: Pattern Selection Flowchart

```
Need to create objects?
  |-> Need exactly one instance? -> Singleton
  |-> Need to create families of related objects? -> Abstract Factory
  |-> Need to create one of several related objects? -> Factory Method
  |-> Need to construct complex objects step by step? -> Builder
  |-> Need to copy existing objects? -> Prototype

Need to compose objects?
  |-> Need to make incompatible things work together? -> Adapter
  |-> Need to separate abstraction from implementation? -> Bridge
  |-> Need tree structures? -> Composite
  |-> Need to add responsibilities dynamically? -> Decorator
  |-> Need a simple interface to a complex system? -> Facade
  |-> Need to share objects to save memory? -> Flyweight
  |-> Need to control access to an object? -> Proxy

Need to manage communication?
  |-> Need to pass requests through a pipeline? -> Chain of Responsibility
  |-> Need to parameterize/queue/undo operations? -> Command
  |-> Need to traverse a collection? -> Iterator
  |-> Need to reduce coupling between components? -> Mediator
  |-> Need to save/restore state? -> Memento
  |-> Need to notify objects about events? -> Observer
  |-> Need to change behavior based on state? -> State
  |-> Need to swap algorithms at runtime? -> Strategy
  |-> Need to define algorithm skeleton, defer steps? -> Template Method
  |-> Need to add operations to object structures? -> Visitor
  |-> Need to evaluate language/expressions? -> Interpreter
```

## Contributing

Feel free to add more patterns, examples, or improve existing documentation. Ensure each addition follows the established format.
