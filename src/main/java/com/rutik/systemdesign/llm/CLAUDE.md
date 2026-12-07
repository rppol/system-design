# LLM Section — CLAUDE.md

Section root: `src/main/java/com/rutik/systemdesign/llm/`
Global conventions (formatting, templates, Q&A rules): see root `CLAUDE.md`.

---

## Module List: 58 Modules

| Module Directory | Topic | Sub-files |
|-----------------|-------|-----------|
| `foundations_and_architecture/` | Transformers, self-attention, scaling laws, GPT vs BERT | attention_mechanisms, positional_encoding, training_dynamics, state_space_models_and_linear_attention |
| `tokenization_and_embeddings/` | BPE, WordPiece, SentencePiece, vocabulary design | byte_level_and_tokenizer_free |
| `embeddings_and_similarity_search/` | Sentence embeddings, HNSW, IVF, Matryoshka, FAISS | — |
| `faiss_deep_dive/` | The FAISS library itself — index factory grammar, coarse quantizers, encodings/transforms/refinement, training, GPU limits, mmap and on-disk lists, `remove_ids` renumbering, filtered search, why it is not a database | — |
| `pre_training/` | CLM, MLM, data curation, training dynamics, compute | — |
| `training_infrastructure/` | Distributed training, tensor/pipeline parallelism, ZeRO, FSDP | — |
| `synthetic_data_generation/` | Self-Instruct, Evol-Instruct, quality filtering, LIMA | — |
| `fine_tuning/` | LoRA, QLoRA, PEFT, instruction tuning, domain adaptation | lora, qlora, peft_methods, instruction_tuning, domain_adaptation |
| `alignment_and_rlhf/` | RLHF, DPO, Constitutional AI, ORPO, KTO, reward models | grpo_and_rlvr, rl_environments_and_agentic_rl |
| `prompt_engineering/` | CoT, few-shot, ReAct, structured outputs, system prompts | — |
| `rag_fundamentals/` | Chunking, vector DBs, retrieval, reranking, hybrid search | chunking_strategies, embedding_models, retrieval_methods, reranking |
| `advanced_rag/` | Agentic RAG, Graph RAG, multimodal RAG, evaluation | agentic_rag, corrective_rag, graph_rag, multimodal_rag, query_transformation, self_rag |
| `reasoning_models/` | o1/o3, test-time compute, MCTS, DeepSeek-R1, PRM/ORM | latent_and_looped_reasoning |
| `code_generation/` | FIM, CodeLLaMA, Copilot architecture, SWE-bench, code agents | — |
| `agents_and_tool_use/` | Function calling, ReAct, plan-and-execute, memory, sub-agents, sandboxes, cost | function_calling_and_tool_design, react_and_reasoning_patterns, plan_and_execute, agent_memory, computer_use_and_browser_agents, agent_evaluation_and_benchmarking, agent_reliability, reflexion_and_self_correction, tree_of_thoughts_for_agents, tool_selection_at_scale, sandboxed_code_execution, subagents_and_delegation, agent_ux_patterns, generative_ui_and_agent_ui_protocols, durable_long_running_agents, agent_cost_and_token_budget, agent_skills_and_progressive_disclosure, reasoning_models_vs_scaffolds |
| `agentic_frameworks/` | LangChain, LangGraph, LlamaIndex, CrewAI, AutoGen, SK, Haystack, DSPy, OpenAI Agents SDK, Anthropic API, PydanticAI, Smolagents, Strands, Mastra, LiteLLM, Google ADK, Microsoft Agent Framework | langchain_and_lcel, langgraph, llamaindex, crewai, autogen, semantic_kernel, haystack, dspy, framework_observability, structured_outputs_and_instructor, openai_agents_sdk, claude_agent_sdk, pydantic_ai, smolagents, strands_aws, mastra_typescript, litellm_routing, google_adk, microsoft_agent_framework |
| `multi_agent_systems/` | Orchestrator, debate, ChatDev, MetaGPT, Swarm, Magentic-One, A2A | orchestrator_worker_pattern, agent_debate_and_consensus, chatdev_and_software_simulation, openai_swarm_and_handoffs, magentic_one_and_autogen_v04, agent_to_agent_protocols, agentic_commerce_and_payments, multi_agent_security |
| `agentic_workflow_patterns/` | Anthropic taxonomy — chaining, routing, parallelization, orchestrator-workers, evaluator-optimizer | — |
| `personal_and_ambient_agents/` | Always-on personal agents: event and schedule triggers, long-lived memory, trust labels and tiered consent, local vs cloud execution, OpenClaw/Hermes-style gateways, cost per wake-up. Counterpart case study: `design_personal_ai_agent` | — |
| `coding_agents/` | SWE-agent, OpenHands, Aider, Devin, Cursor, Claude Code, SWE-bench | — |
| `agent_harness_engineering/` | Agent = Model + Harness: map-style AGENTS.md, docs as system of record, guides and sensors, lints with remediation messages, per-worktree environments, long-running-agent progress files, entropy control. Org-scale counterpart: `design_agent_first_software_factory` | — |
| `voice_agents/` | Realtime API, Gemini Live, STT→LLM→TTS, VAD, barge-in, telephony | — |
| `browser_agents_deep_dive/` | Browser Use, Stagehand, Playwright MCP, DOM vs vision, WebArena | — |
| `inference_and_decoding/` | Sampling, KV cache, speculative decoding, continuous batching | constrained_decoding_and_structured_outputs, speculative_decoding, sampling_and_decoding_strategies, kv_cache_optimization |
| `inference_engines/` | vLLM, TensorRT-LLM, llama.cpp, SGLang, Ollama, TGI | — |
| `optimization_and_quantization/` | GPTQ, AWQ, Flash Attention, MoE, pruning, distillation | gpu_architecture_and_roofline |
| `deployment_and_mlops/` | Serving, GPU cost, monitoring, routing, edge deployment | — |
| `guardrails_and_content_safety/` | NeMo Guardrails, Llama Guard, input/output filters | guardrail_evaluation_and_operations |
| `safety_and_alignment/` | Jailbreaking, prompt injection, hallucination, bias, red teaming | automated_jailbreak_algorithms |
| `mechanistic_interpretability/` | Superposition, sparse autoencoders (SAEs), activation patching, circuit analysis, activation steering, model editing (ROME/MEMIT) | — |
| `evaluation_and_benchmarks/` | MMLU, HumanEval, LLM-as-judge, Chatbot Arena, RAGAs | — |
| `error_analysis_and_eval_design/` | Trace sampling, open/axial coding, failure taxonomies, assertion-first eval ladder, annotation guidelines, inter-rater agreement, LLM-judge alignment and drift, slice coverage, eval-set maintenance | — |
| `multimodal_models/` | VLMs, vision encoders, diffusion, speech, video | — |
| `context_windows_and_long_context/` | RoPE, ALiBi, YaRN, long context vs RAG | — |
| `ai_applications/` | Healthcare, legal, finance, education, customer support | — |
| `applied_ai_product_decisions/` | Use-case portfolio ranking, AI feasibility spikes, vendor product vs model API, IP indemnity terms, adoption funnel, autonomy promotion per action class | - |
| `llm_ecosystem_and_landscape/` | Model families, licensing, cost analysis, timeline | — |
| `vllm_deep_dive/` | PagedAttention, continuous batching, prefix caching, TP/PP | — |
| `mcp_model_context_protocol/` | MCP protocol, servers/clients, resources/tools/prompts, JSON-RPC, transports, security, registries | mcp_server_building, mcp_client_patterns, mcp_transports_and_jsonrpc, mcp_security, mcp_registries_and_ecosystem |
| `small_language_models_and_edge_ai/` | Phones, embedded and OS-provided models; distillation; quantization for mobile | — |
| `local_ai/` | Local AI on owned hardware: unified-memory desktops, bandwidth sizing, local runtimes, FP4 and speculative decoding locally, local agents, hybrid routing | local_ai_hardware_and_sizing, local_agents_and_hybrid_routing |
| `mixture_of_experts/` | MoE routing, Mixtral 8x7B, DeepSeek-V3, load balancing, sparse activation | — |
| `llm_routing_and_model_selection/` | Multi-model routing, cascade patterns, confidence thresholds, cost optimization | — |
| `token_economics_and_cost_optimization/` | Per-token pricing, prompt caching, batch APIs, self-hosting break-even | — |
| `data_flywheels_and_continuous_learning/` | Production feedback loops, active learning, drift detection, A/B testing, continual learning and test-time memory | continual_learning_and_test_time_memory |
| `llm_testing_strategies/` | Golden datasets, LLM-as-judge, regression eval, flakiness detection, CI/CD integration | — |
| `knowledge_distillation_and_model_merging/` | Teacher-student distillation, SLERP/TIES/DARE merging, structured pruning, SparseGPT | — |
| `llm_observability_and_monitoring/` | Tracing, quality monitoring, cost attribution, alerting, Langfuse, Arize Phoenix | — |
| `llm_security/` | Prompt injection, data extraction, model theft, supply chain, adversarial robustness, red teaming | privacy_and_data_governance, agent_identity_and_authorization |
| `prompt_management_and_promptops/` | Prompt versioning, registries, aliases, eval-gated CI, A/B testing, injection-safe templates | — |
| `context_engineering/` | Context budget allocation, "lost in the middle", KV-cache-aware ordering, compaction, retrieval vs long-context decision matrix | — |
| `llm_caching/` | Exact-match, semantic cache, provider prompt caching, vLLM APC, embedding cache, threshold tuning, invalidation | — |
| `ai_regulations_and_compliance/` | EU AI Act risk tiers, GDPR Art. 22, NIST AI RMF, model cards, bias auditing, DPIA, right to explanation | — |
| `llm_ops_platforms/` | MLflow, W&B, LangSmith, LangFuse, Braintrust, DeepEval, Ragas — experiment tracking, LLM observability, eval CI/CD | — |
| `vision_language_models/` | CLIP dual encoder, LLaVA adapter architecture, BLIP-2 Q-Former, visual grounding, Grounding DINO, VQA benchmarks | — |
| `constitutional_ai/` | SL-CAI critique-revision pipeline, RL-CAI/RLAIF, constitution design, RLAIF vs RLHF, Llama Guard | — |
| `vla_and_robotics_foundation_models/` | Vision-Language-Action models — RT-1/RT-2, OpenVLA, pi-0/pi-0.5, Octo, Gemini Robotics, GR00T, action tokenization, flow-matching action experts, world models | world_models |
| `diffusion_language_models/` | Non-autoregressive text generation — LLaDA, Mercury, SEDD, D3PM, masked/discrete diffusion, block diffusion | — |

---

## Template conformance (owner-set 2026-07-28)

Every module page (`<module>/<module>.md`) and deep-dive sub-file follows the **14-section template** in root
`CLAUDE.md`, with one recorded exception:

- **`vllm_deep_dive/vllm_deep_dive.md` is EXEMPT** — it uses a bespoke 23-section layout and stays
  that way (owner-ruled 2026-07-28). Do not normalize it. This exception was previously
  undocumented, which is why an audit kept re-flagging it.

**The "known divergences" list is CLOSED — every file on it is conformant. Do not re-open it.**
The 2026-07-28 survey recorded three shared deviations (unnumbered `## Intuition`, an absent
`## 4. Types / Architectures / Strategies`, and `How It Works` / `Architecture Diagrams` in the
opposite order) across 15 files in `fine_tuning/`, `advanced_rag/` and `agents_and_tool_use/`,
plus a separate topic-named-headings case in
`optimization_and_quantization/optimization_and_quantization.md`. **All of that work was done.**
Re-measured 2026-08-25 across all 16 files plus `advanced_rag/advanced_rag.md`: every one runs
`## 1. Concept Overview` through `## 14. Case Study` in template order, and
`optimization_and_quantization` now numbers 1-14 with `## 6. How It Works — Detailed Mechanics`
and `## 13. Best Practices` both present.

The note survived the fix and kept re-surfacing in audits as open work — which is the cost of a
stale exception record. If a future survey finds a real divergence, name the file and the
deviation; do not restore this list. The only live template exception in this section is
`vllm_deep_dive` above.

**Four `agentic_frameworks/` sub-files are SHORT BY DESIGN — do not "expand" them.**
`smolagents.md` (~437 lines), `pydantic_ai.md` (~455), `strands_aws.md` (~467) and
`mastra_typescript.md` (~485) are the shortest files in the section and each carries the 15-Q&A
floor exactly. That is correct: they are vendor surveys in a catalogue module, not topic deep
dives, and a reader needs enough to choose the framework, not to master it. Keep them current;
do not pad them to the section's ~1,150-line module average.

**The `A: ` answer prefix is NOT a divergence — do not "fix" it.** Root `CLAUDE.md` says
"bold the question, plain text the answer" and mandates no prefix. Measured across `llm`:
**1,876 Q&As have no prefix, 634 do, and 21 files mix both.** The prefix-less files are the
majority and the conforming ones; `extract.py` strips a leading `A:` either way, so this is
cosmetic in the reader only.

## Learning Paths (Full + Senior + Principal)

`README.md` documents the **Full Path** (all 58 modules = "Recommended Learning Order")
plus two curated tiers: **Senior** (38 modules) and **Principal** (34). They are
different cuts, not nested depths — senior is the craft (ship the pipeline, debug the
eval that lies), principal is the judgment (which architecture at what token cost, what
failure domains, what you tell a team *not* to do), so the two lists overlap only partly
and much of principal is material senior never sees. Membership is declared ONCE per section, the `<!-- study-paths -->` block in this section's `README.md`, naming every module, every file it owns, and the tiers each file
each tier takes — which is also the only way to curate the section's module-level
**deep-dive sub-files**, since a sub-file has no `STUDY_ORDER` entry of its own and would otherwise be
dragged in wholesale by its parent. Listing a tier joins it, omitting the tier opts out,
and the module page (`<module>.md`) must always be listed. Order is never declared — it comes from
`STUDY_ORDER.llm` in `game/app.js`, so a tier is an ordered subset by construction.
**There is no path array in `app.js` to edit**: `extract.py` walks the markers and emits
the gitignored `questions/paths.json`, which the game fetches at boot. The tier tables in
`README.md` sit between `<!-- study-path-table <tier> -->` markers and are **generated** —
regenerate with `python3 game/extract.py --write-paths`; a hand-edited or stale block
fails `extract.py --strict` and the Pages deploy. Case studies are tiered the same way
from the `case_studies` entry of the same `README.md` block, driving the
Level filter on the game's Case Studies tab. The README also carries a Knowledge-Question
Map and an 8-week Study Plan (prose; no path impact).

---

## Planned / Missing Topics (not yet created)

The following are gaps for senior AI engineer coverage, identified by the 2026-06-14 full-section gap audit. This is a roadmap, not a queue — pursue only on explicit user request. The 2026-06-14 audit's other 9 items (2 new modules, 4 sub-file slots covering 5 sub-files, 3 content expansions) were built on 2026-06-15; this single row — explicitly out of scope for that build — was the only remaining gap, and it closed on 2026-07-07. No open gaps remain.

### New Sub-Files (within existing topics)

| Parent Module | Sub-File Topic | Priority | Status |
|---------------|-----------------|---------|--------|
| `tokenization_and_embeddings/` | Byte-level / tokenizer-free models — BLT, MEGABYTE | Low | DONE (2026-07-07) — built as `byte_level_and_tokenizer_free.md` |

---

## Case Studies — 33 Total

`case_studies/` directory. The 11-section principal template is the standard for every case study,
but it is **not yet met by all 33**: the 2026-11-25 audit found 14 off-template (of the 31 then on disk) — all 13 Wave-1
studies plus `design_gpu_inference_platform` (7 numbered sections, no Real-World Implementations,
Technologies & Tools or Common Pitfalls, 8 interview Q&As). Re-templating them is tracked work; do
not describe the set as conformant until it is done.

Reference: `case_studies/design_gpu_inference_platform.md` is the named reference, but until it is
re-templated it does not itself follow the 11-section layout. Copy the section structure from a
conforming study instead — `case_studies/design_agent_platform.md` or
`case_studies/design_llm_eval_platform.md`.
Learning-path index: `case_studies/case_studies.md` (mandatory; update with every new case study)

**Wave 1 (original 13):** design_chatgpt, design_copilot, design_rag_pipeline, design_ai_search_engine, design_llm_gateway, design_ai_coding_assistant, design_customer_support_bot, design_ai_content_moderation, design_llm_fine_tuning_platform, design_notion_ai, design_ai_data_analyst, design_ai_code_review, design_real_time_translation

**Wave 2 (6):** design_gpu_inference_platform, design_autonomous_swe_agent, design_computer_use_agent, design_browser_research_agent, design_legal_ai_platform, design_video_generation_platform

**Wave 3 (5):** design_image_generation_platform, design_llm_eval_platform, design_voice_cloning_tts_platform, design_medical_ai_scribe, design_sales_ai_agent

**Wave 4 (5):** design_ai_companion_platform, design_ai_meeting_assistant, design_financial_research_agent, design_synthetic_data_platform, design_avatar_video_platform

**Wave 5 (1):** design_agent_platform

**Wave 6 (1):** design_local_first_coding_agent

**Wave 7 (2):** design_agent_first_software_factory, design_personal_ai_agent (both on the 11-section template)

---

## Cross-Cutting Sub-Files — 9 Files + Index

`case_studies/cross_cutting/` — 9 content files, all on the 14-section template, plus the
`cross_cutting.md` index (which is why root `CLAUDE.md` and `README.md` count "10 cross-cutting"):

llm_eval_harness_in_production, opentelemetry_for_llm_apps, multi_region_llm_topology, red_team_eval_harness, gpu_pool_economics, tenant_isolation_patterns, streaming_at_scale, agent_durability_patterns, training_loop_internals

Principal case studies must cross-reference at least 4 of these files via relative links.

---

## Cross-Reference Map

| LLM Module | See Also (other sections) |
|-----------|--------------------------|
| `foundations_and_architecture/` | `../../ml/neural_network_fundamentals/` — MLPs, backprop, activations; foundational math |
| `pre_training/` | `../../ml/data_pipelines_and_processing/` — data curation pipelines |
| `training_infrastructure/` | `../../ml/distributed_training/` — DDP, FSDP, ZeRO |
| `fine_tuning/` | `../../ml/supervised_learning/` — transfer learning theory |
| `multimodal_models/` | `../../ml/computer_vision/` — vision encoders; `../../ml/generative_models/` — diffusion |
| `evaluation_and_benchmarks/` | `../../ml/model_evaluation_and_selection/` — calibration, ROC/PR, cross-validation |
| `deployment_and_mlops/` | `../../devops/ml_platform_and_gpu_infrastructure/` — GPU infra; `../../ml/mlops_and_ci_cd/` |
| `embeddings_and_similarity_search/` | `../../database/vector_databases/` — pgvector, HNSW at DB level |
| `deployment_and_mlops/`, `prompt_management_and_promptops/`, `inference_engines/`, `llm_ops_platforms/` | `../../mlops/`: the release lifecycle for prompts, adapters, indexes and MCP servers, serving platforms (KServe, llm-d), engine benchmarking and upgrade qualification, AI gateway operations. This section keeps the technique; `mlops/` links here and does not re-teach it (see `../mlops/CLAUDE.md` "Non-overlap boundary") |
| `faiss_deep_dive/` | `../../database/vector_databases/` — the operated-product side of the same algorithms; `../../ml/natural_language_processing/text_representation_and_retrieval.md` — a worked `build_faiss_index()` inside a retrieval stack |
| `local_ai/` | `../../mlops/edge_and_on_device_deployment/` — getting models onto devices and operating the fleet; `../../cuda/apple_silicon_gpu_architecture/` — Apple GPU families and Metal kernels; `../../technologies/intel_openvino/` — Intel NPU path |

---

## Adding a New LLM Module

1. Create `<module_name>/<module_name>.md` — 14-section template; minimum 15 Q&As (root `CLAUDE.md` hard floor; 15+ for sub-files too)
2. All code in Python with type hints (3.10+ style); no pseudocode — real executable-shaped code
3. Update `README.md` (this section's master index): add row to module table, note sub-file count
4. Add the module dir to `STUDY_ORDER.llm` in `game/app.js` at its learning-path position — a
   module missing from it falls to the 9999 sort (dead-last in Study) and fails `--strict`
5. Add the module and EVERY file it owns to the `<!-- study-paths -->` block in
   this section's `README.md`, tagging each file with the tiers it belongs to (`-` for
   Full path only; the module page must carry every tier the module is in). Put the
   module stanza under its area header (`@id  Label`). **Do NOT put
   a block in the module page — content files hold only content.** Then run
   `python3 game/extract.py --write-paths` to regenerate the README's tier tables
6. Update root `README.md` LLM phase table
7. Update root `CLAUDE.md` LLM module table (Sub-files column)

## Adding a New LLM Sub-File (deep-dive within an existing topic)

1. Create `<topic>/<subtopic>.md` — 14-section template; minimum 15 Q&As
2. Update the topic's own module page (`<module>/<module>.md`) — add "Deep Dive Files" table at top linking to the new file
3. Add the filename to whichever tier lines in the PARENT module's `<!-- study-paths -->`
   block should carry it — and to neither if it is Full-path depth, which is a legitimate
   and common choice. No `STUDY_ORDER` entry; the sub-file groups under its parent.
   Re-run `python3 game/extract.py --write-paths` (the tier tables count files per module)
4. Update `README.md` — note sub-file count in table row; add file to Sub-Files Index section
5. Update root `CLAUDE.md` LLM module table (Sub-files column)

## Adding a New LLM Case Study

1. Write `case_studies/<name>/<name>.md` or `case_studies/<name>.md` — 11-section principal template
2. Quality bar: 900–1100 lines; 4+ cross_cutting/ references; executable Python in §4; concrete numbers; broken→fix example; named companies in §6; quantified impact in §9; 10+ Q&As in §11
3. Update `case_studies/case_studies.md` learning path — add to correct phase, update dependency map, add interview prep row
4. If it belongs in a tier, add its path to that tier's line in the `<!-- study-paths -->`
   `case_studies` entry in this section's `README.md` block — that entry drives the Level filter
5. Update `README.md` case study count and list
6. Update root `CLAUDE.md` case study list and memory/MEMORY.md if significant

---

## Principal Case Study Quality Bar

- 900–1100 lines per file
- Minimum 4 cross-references to `cross_cutting/` sub-files via relative links
- Real executable-shaped Python code in Section 4 (not pseudocode or prose)
- Concrete numbers in every quantitative claim (no "a few", "some", "significant")
- At least one "show broken code, then fix" example in Section 4
- Section 6 must name actual companies with specific technical details
- Section 9 must have quantified impact ($ lost, users affected, SLA violated)
- Section 11: minimum 10 Q&As (not 8)

---

## Visual Intuition Diagrams

Section 5 (Architecture Diagrams) and any hard-to-picture concept should use an
**ASCII visual intuition diagram** that makes an abstract relationship visible
(constraint grid, before/after-with-delta, stacked flow, routing fan-out, bar
chart, or curve/sketch). Generate and validate them with the
`/visual-intuition-diagrams` skill. The full archetype catalog, conventions
(ASCII only, no tabs, no emojis, widest line <= 100 cols, caption every diagram),
and the `diagram_tools.py` validator live in root `CLAUDE.md` -> "Visual Intuition
Diagrams".

---

## HARD RULE — structure lives in `README.md`, content files hold only content

**The section `README.md` is the single source of truth for this section's file inventory
and study-tier membership.** Its `<!-- study-paths -->` block lists EVERY module, EVERY
file that module owns (the module page AND every deep-dive sub-file), and EVERY case
study, each tagged with the tiers it belongs to — `-` means Full path only. Reading that
one block tells you every file in the section and which paths it is on.

**A content file carries NO structural metadata.** A module page or a deep-dive sub-file
holds the content of its topic and nothing else — no `<!-- study-paths -->` block, no tier
declaration, no path membership. That metadata used to live in each module page; it was
moved here so there is one place to look and one place to change.

**Adding a file? Add its line to the section README's block in the same commit.** A file on
disk that is missing from the block — or listed there and absent from disk — FAILS
`python3 game/extract.py --strict` and takes the Pages deploy red. That check exists
because the old failure was silent: a new sub-file was invisible to the curated paths, or
silently dragged into every tier its parent was in, with a green build either way.

Order is never declared in the block: it comes from `STUDY_ORDER` in `game/app.js`. The
tier TABLES further down the README are GENERATED from the block by
`python3 game/extract.py --write-paths` — never hand-edit them.
