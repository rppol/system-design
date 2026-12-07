# DevOps Section — CLAUDE.md

Section root: `src/main/java/com/rutik/systemdesign/devops/`
Global conventions (formatting, templates, Q&A rules): see root `CLAUDE.md`.
Build manifest / status tracker: `README.md` §8 — per-file status table. The build is complete through Chunk 12 and no NEXT UP pointer remains.

## Scope — unparked 2026-08-04; the factual audit is COMPLETE

Parked 2026-07-29, re-opened 2026-08-04, and audited the same day.

| Work | State |
|------|-------|
| Factual audit | **DONE — all 41 original modules** (the four modules added 2026-11-25 — `capacity_and_quota_management`, `runtime_security_and_ebpf_observability`, `multi_cluster_and_fleet_management`, `certificate_and_pki_lifecycle` — carry dated version anchors and were not part of it), ~1,560 claims verified against upstream docs, ~215 corrections. Commits `7f98bf4`, `9462731`, `ecd9414` |
| `**Short:**` MCQ summaries | **DONE — 650 of 650**, run after the audit as the ordering below requires. Commit `6ce35a6` |
| Case studies | **AUDITED.** All 20 files — first pass in `863f8f71`, `7980271c`, `bf10f92d`, `250c05b6`, `e44fbe3b`; re-audited 2026-08-05, which still found the Terraform DynamoDB lock documented under the wrong key (`-md5` is the CHECKSUM item, not the lock), Kyverno field shapes deprecated in 1.13, GCR named as a live registry after its 2025 shutdown, and a log-pipeline cost line 3x its own stated rate |

**Why the Short migration comes second here.** A `**Short:**` line written against an
answer the audit later corrects becomes a wrong answer shipping as the CORRECT MCQ option,
and no check catches it. See root `CLAUDE.md` -> "ORDER: audit a version-sensitive section
BEFORE migrating its Shorts". This section is the most version-sensitive in the repo, so
the ordering mattered most here.

### What the audit found, for whoever writes the next module

Three classes, and only the first is what people expect an audit to be:

1. **Currency** — IPVS deprecated (v1.35, nftables is the recommended mode), ingress-nginx
   retired March 2026, Helm 4, CDKTF archived, Crossplane v2 removed Claims, Strimzi
   requires KafkaNodePool, SLSA has no Build-track L4, OPA v1 Rego, DORA is five metrics,
   and a long list of dead products (Opsgenie, Grafana OnCall OSS, Kaniko, Drone, Jeli,
   Lightstep, Deployment Manager, tfsec, Promtail, Bitnami charts).
2. **Wrong numbers in modules nobody suspected** — an etcd quota given as 8 GB default in
   six places (it is 2 GiB), a Prometheus `scrape_interval` default of 15s in five places
   (it is 1m), NAT exhaustion modelled per 5-tuple instead of per destination, a GPU
   module whose monthly cost was 4x wrong on top of a per-GPU decimal slip that fed five
   downstream tables, three wrong CIS control IDs.
3. **Code examples that cannot run** — 15 invalid one-line HCL blocks across two syntaxes
   (`;` and `,`), a Tekton YAML collapsing into a single string, a removed OTel exporter,
   `set -o pipefail` documented as returning the FIRST non-zero exit, `--force-with-lease`
   advice that was exactly inverted, a Rego rule matching a field the resource no longer
   has, and a "build once, promote the same artifact" fix passing a digest through
   `$GITHUB_ENV`, which is job-scoped.

**The lesson for authors: class 2 and 3 outnumbered class 1 and are invisible to a
"is this still current" reading.** Recompute the arithmetic and parse the code.

### Deliberately left unverified

Do not "fix" these by substituting a plausible number — each was checked and could not be
sourced: DORA's benchmark bands (dora.dev no longer publishes them; the stale 15% was
removed, not replaced), Salesforce/Hyperforce's claimed 4-hour RTO, Karpenter's 30-50%
savings, Trivy's DB size, Loki/ELK compression ratios, and Kafka's ~4,000
partitions-per-broker ceiling.

Two NEGATIVE results worth keeping, because both look stale and are not: **Docker Hub's
100 pulls / 6h is still correct** (the announced 10/hour change was reverted), and **Argo
CD 3.x has not removed ApplicationSet fasttemplate** (`goTemplate: true` remains opt-in).

---

## Module List: 47 Modules (8 Phases)

AWS is the default cloud in worked examples; GCP/Azure appear in comparison tables. This section deliberately **cross-references** `backend/`, `database/`, and `hld/` instead of duplicating them — see the non-overlap boundary in `README.md` §2.

| Phase | Modules |
|-------|---------|
| 1 - Foundations | linux_and_os_fundamentals, shell_scripting_and_automation, networking_for_devops, version_control_and_git_workflows |
| 2 - Containers & Kubernetes | containers_and_docker, container_runtimes_and_oci, kubernetes_architecture, kubernetes_workloads_and_objects, kubernetes_networking, kubernetes_storage_and_state, kubernetes_scheduling_and_autoscaling, capacity_and_quota_management, kubernetes_security, runtime_security_and_ebpf_observability, helm_and_package_management, kubernetes_operators_and_crds, multi_cluster_and_fleet_management |
| 3 - CI/CD & GitOps | ci_cd_fundamentals, ci_cd_platforms, deployment_strategies, gitops_argocd_flux, artifact_and_registry_management |
| 4 - IaC & Config | infrastructure_as_code_terraform, terraform_advanced_and_alternatives, configuration_management, secrets_management, certificate_and_pki_lifecycle |
| 5 - Cloud (AWS-primary) | cloud_fundamentals_and_aws, gcp_and_azure_essentials, serverless_and_faas, cloud_networking_and_cdn, cloud_cost_optimization_finops |
| 6 - Observability & SRE | observability_metrics_prometheus, observability_logging, observability_tracing_and_otel, continuous_profiling, visualization_and_alerting, sre_principles_and_slos, incident_management_and_oncall |
| 7 - DevSecOps & Reliability | devsecops_and_supply_chain_security, policy_as_code_and_compliance, disaster_recovery_and_resilience, platform_engineering_and_idp, developer_experience_metrics |
| 8 - Specialized Platforms & Performance | ml_platform_and_gpu_infrastructure, event_streaming_operations, performance_and_load_testing |

**Deep-dive sub-files — 12.** None has a `STUDY_ORDER` entry — a sub-file groups under its
parent via `splitModulePath()` — and each is wired into its tiers through the parent
module's line in the `<!-- study-paths -->` block in `README.md`, which lists all twelve.

| Sub-file | Parent module |
|----------|---------------|
| `cluster_lifecycle_and_fleet_upgrades.md` | `kubernetes_architecture` |
| `oci_image_formats_and_lazy_pulling.md` | `container_runtimes_and_oci` |
| `cilium_and_ebpf_dataplane.md` | `kubernetes_networking` |
| `ipv6_and_dual_stack.md` | `kubernetes_networking` |
| `device_scheduling_and_dra.md` | `kubernetes_scheduling_and_autoscaling` |
| `workload_identity_and_federation.md` | `kubernetes_security` |
| `environment_promotion.md` | `gitops_argocd_flux` |
| `opentelemetry_deep_dive.md` | `observability_tracing_and_otel` |
| `regulated_supply_chain.md` | `devsecops_and_supply_chain_security` |
| `ai_workloads_and_agent_operations.md` | `platform_engineering_and_idp` |
| `gpu_and_ai_finops.md` | `cloud_cost_optimization_finops` |
| `gpu_scheduling_and_inference_ops.md` | `ml_platform_and_gpu_infrastructure` |

`opentelemetry_deep_dive.md` (2,043 lines, 36 Q&As) is the largest: the OTel project-level
mechanism — the spec / API-SDK / Collector three-layer split, per-signal data models, W3C
context-propagation byte layout, consistent probability sampling (`ot=th` / `rv`), OTLP wire
behaviour, Collector internals, semantic-convention migration, and cost arithmetic.

**Q&A floor:** 15 per module (root CLAUDE.md hard floor). Deep modules aim higher (18+): kubernetes_architecture, kubernetes_networking, kubernetes_security, infrastructure_as_code_terraform, observability_metrics_prometheus, sre_principles_and_slos, ml_platform_and_gpu_infrastructure

Backfill status (2026-07-16): the floor backlog is fully cleared — every module repo-wide now meets the 15-question floor (all former 11-14 modules raised to 16 across backend, database, devops, fastapi, hld, and python).

---

## Learning Paths (Full + Senior + Principal)

`README.md` documents the **Full Path** (all 47 modules = "8-Phase Learning Path") plus
two curated tiers: **Senior** (33 modules) and **Principal** (3 modules:
`cloud_cost_optimization_finops`, `platform_engineering_and_idp`,
`ml_platform_and_gpu_infrastructure`, each with its deep-dive sub-file, plus the
`design_gpu_training_and_inference_cluster` case study). The Principal cut is small on
purpose but it **does ship** — do not delete the tier or its generated table. Whether it
should be *wider* is an open owner decision, recorded under "Known Gaps & Planned Work"
in `README.md`. Membership is declared ONCE for the whole section, in the
`<!-- study-paths -->` block in THIS SECTION'S `README.md` — never in a module page; see the
HARD RULE at the bottom of this file. The block lists every module, every file that module
owns, and every case study, each tagged with the tiers it belongs to (`-` = Full path only);
listing a tier joins it, omitting the tier opts out, and the module page (`<module>.md`) must
carry every tier the module is in. Order is never declared — it comes from `STUDY_ORDER.devops` in `game/app.js`, so a tier is an ordered
subset by construction. **There is no path array in `app.js` to edit**: `extract.py` walks
the markers and emits the gitignored `questions/paths.json`, which the game fetches at
boot. The Senior and Principal tables in `README.md` sit between
`<!-- study-path-table senior -->` / `<!-- study-path-table principal -->` and their
closing `<!-- /study-path-table -->` markers, and are **generated** — regenerate with
`python3 game/extract.py --write-paths`; a hand-edited or stale block fails
`extract.py --strict` and the Pages deploy. Of the 16 case studies,
`design_gpu_training_and_inference_cluster` carries `senior, principal` and
`design_kubernetes_fleet_upgrade_program` carries `principal`;
the Case Studies tab shows all 16 (Level filter: the two marked ones only). The README also carries a
Knowledge-Question Map and a 6-week Study Plan (prose; no path impact).

---

## Case Studies — 16 Total

`case_studies/` — all use the 11-section principal template.
Reference: `../llm/case_studies/design_gpu_inference_platform.md`
Learning-path index: `case_studies/case_studies.md` (mandatory; update with every new case study).

design_ci_cd_platform, design_kubernetes_platform, design_observability_platform, design_gitops_delivery_pipeline, design_secrets_management_platform, design_multi_region_dr_architecture, design_autoscaling_platform, design_log_aggregation_pipeline, design_internal_developer_platform, design_incident_response_system, design_container_registry, design_zero_downtime_infra_migration, design_ml_platform_infrastructure, design_multi_tenant_platform, design_gpu_training_and_inference_cluster, design_kubernetes_fleet_upgrade_program

---

## Cross-Cutting Shared Primitives — 8 Files

`case_studies/cross_cutting/` — all use the 14-section template:

| File | When Relevant |
|------|--------------|
| `kubernetes_production_hardening.md` | Any case study deploying to Kubernetes |
| `terraform_state_at_scale.md` | Any case study using infrastructure as code |
| `prometheus_cardinality_and_scale.md` | Any observability case study |
| `slo_error_budget_math.md` | Any case study with SRE/reliability requirements |
| `supply_chain_security_pipeline.md` | Any CI/CD case study |
| `multi_cluster_networking.md` | Any multi-region or multi-cluster case study |
| `gpu_node_lifecycle.md` | Any ML platform or GPU infrastructure case study |
| `dra_and_device_plugins.md` | Any case study allocating GPUs, FPGAs or SmartNICs in Kubernetes |

---

## Cross-Reference Map

| DevOps Module | See Also (other sections) |
|--------------|--------------------------|
| `kubernetes_workloads_and_objects/` | `../../backend/container_and_deployment_patterns/` — 12-factor, K8s strategies |
| `observability_tracing_and_otel/` | `../../backend/observability_and_monitoring/` — Micrometer, MDC; `../../spring/observability_and_tracing/` |
| `event_streaming_operations/` | `../../backend/kafka_deep_dive/` — Kafka internals; `../../backend/event_driven_fundamentals/` |
| `ml_platform_and_gpu_infrastructure/` | `../../ml/gpu_and_hardware_optimization/` — CUDA profiling; `../../ml/mlops_and_ci_cd/` |
| `ml_platform_and_gpu_infrastructure/`, `kubernetes_scheduling_and_autoscaling/`, `capacity_and_quota_management/`, `deployment_strategies/` | `../../mlops/` owns **GPU schedulers and quota policy** (Kueue, Volcano, KAI Scheduler: selection, cohorts, borrowing, fair sharing, preemption) in `gpu_cluster_scheduling_and_quotas/`, **inference autoscaling** (which engine signal, thresholds, warm and scheduled floors, capacity planning) in `inference_autoscaling_and_capacity_planning/`, model-server progressive delivery, and GPU fleet health. This section keeps the device plugin, DRA, MIG, MPS and time-slicing **mechanism**, the gang-admission and topology **placement primitive** (one minimal Kueue `v1beta2` example is allowed to make it visible), **generic** HPA/VPA/KEDA/Karpenter autoscaling, and the generic deployment strategies. A devops page that needs scheduler policy or inference-autoscaling policy links the mlops page instead of teaching it (owner decision 2026-11-25) |
| `observability_tracing_and_otel/opentelemetry_deep_dive.md`, `devsecops_and_supply_chain_security/` | `../../rust/`: `observability_tracing_and_opentelemetry/` (the `tracing` crate and its OTel bridge), `build_deployment_and_supply_chain/` (cargo-deny, cargo-audit, cargo-vet, cargo-auditable). This section keeps the OTel concepts, OTLP, the collector, the per-language status, SLSA, Sigstore and SBOM formats |

---

## Content Rules (DevOps-specific)

- Code in realistic YAML / HCL / Dockerfile / Bash / PromQL / Rego / Go
- AWS-default with GCP/Azure in comparison tables
- Concrete numbers everywhere; at least 1 BROKEN→FIX block in §10 and §14. **Verify every
  number before writing it** — the audit's largest class was wrong numbers in modules nobody
  suspected, and they are invisible to a "is this still current" reading.
- Version-sensitive claims carry a **dated version anchor** blockquote under the H1. Pattern:
  `observability_tracing_and_otel/opentelemetry_deep_dive.md` line 3. This is the most
  version-exposed section in the repo; the anchor is what makes the next audit cheap.
- **Mermaid is the default diagram form** (repo appeal-first policy, owner-set 2026-07-02):
  One-Dark `classDef` on every node, `flowchart LR` default, rounded shapes, short labels
  wrapped with `<br/>`. Validate anything you touch with
  `node scripts/check_render.mjs <file>` — a fence that fails to parse exits
  `build_diagrams.mjs` with 1 and takes the Pages deploy red. ASCII remains only for
  constraint grids, alignment-critical layout maps, and vector geometry.
- No emojis (`✓`/`✗`, never `✅`/`❌`)

## Build Manifest

See `README.md` §8 for the authoritative per-file status table. Every file is `done`; there is no NEXT UP pointer.

On adding a module/sub-file/case study:
1. Add a row with status `done` in `README.md` §8
2. Add the file's line to the `<!-- study-paths -->` block in `README.md` **in the same commit**
3. Update `case_studies/case_studies.md` + root `README.md` + this CLAUDE.md if applicable

## Adding a New DevOps Module

1. Create `<module_name>/<module_name>.md` — 14-section template; 15 Q&As minimum (root CLAUDE.md hard floor; 18+ for deep modules listed above)
2. Follow DevOps-specific content rules above
3. Update `README.md` module table AND flip the file's status in the §8 build manifest
4. Add the module dir to `STUDY_ORDER.devops` in `game/app.js` at its phase position — a
   module missing from it falls to the 9999 sort (dead-last in Study) and fails `--strict`
5. Add the module and EVERY file it owns to the `<!-- study-paths -->` block in
   this section's `README.md`, tagging each file with the tiers it belongs to (`-` for
   Full path only; the module page must carry every tier the module is in). Put the
   module stanza under its area header (`@id  Label`). **Do NOT put
   a block in the module page — content files hold only content.** Then run
   `python3 game/extract.py --write-paths` to regenerate the README's tier tables
6. Update root `README.md` DevOps phase table
7. Update root `CLAUDE.md` DevOps module table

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
