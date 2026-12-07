# Backend Section — CLAUDE.md

Section root: `src/main/java/com/rutik/systemdesign/backend/`
Global conventions (formatting, templates, Q&A rules): see root `CLAUDE.md`.

---

## Why This Section Exists

Java and Spring cover language/framework mechanics. This section covers the **engineering discipline**: how to design, optimize, secure, observe, and operate backend systems at scale. It answers the questions senior engineers face in system design interviews and on-call rotations.

---

## Module List — 56 modules (9 Phases)

The **Q&As** column is the **module total**: the module page plus every deep-dive sub-file
the module owns. Counts here must match `<section>/README.md`'s `<!-- study-paths -->`
inventory and `STUDY_ORDER.backend` — all three list the same 56 modules.

### Phase 1 — Networking Fundamentals

| Module | Topic | Q&As |
|--------|-------|------|
| `osi_model_and_networking/` | 7 layers, TCP/IP mapping, packet encapsulation, ARP, NAT, MTU | 19 |
| `tcp_ip_deep_dive/` | 3-way handshake, congestion control, TIME_WAIT, socket tuning | 19 |
| `udp_and_quic/` | UDP characteristics, QUIC 0-RTT, HTTP/3, DTLS | 18 |
| `http_protocols/` | HTTP/1.1 vs /2 vs /3, TLS 1.3, ALPN, SNI, HSTS; `transport_security_frontier.md` (post-quantum TLS, ECH, QUIC multipath, cert-lifetime compression) | 34 |

### Phase 2 — API Design & Protocols

| Module | Topic | Q&As |
|--------|-------|------|
| `rest_api_design/` | REST constraints, versioning, idempotency, pagination, ETag, RFC 9457 | 19 |
| `grpc_and_protobuf/` | Protobuf wire format, 4 RPC modes, interceptors, deadlines; `connect_and_browser_rpc.md` | 31 |
| `graphql/` | Schema design, DataLoader N+1, subscriptions, depth limiting | 19 |
| `api_contracts_and_schema_governance/` | OpenAPI 3.2, AsyncAPI 3.1, Spectral/oasdiff/buf gates, compatibility modes, Deprecation/Sunset | 18 |
| `websockets_and_sse/` | WS upgrade, frame structure, SSE, long polling, scaling WS | 19 |
| `file_upload_and_media_handling/` | Presigned and multipart uploads, resumable protocols, content sniffing, malware scanning, quarantine-then-promote, quotas, orphan cleanup | 20 |

### Phase 3 — Performance Engineering

| Module | Topic | Q&As |
|--------|-------|------|
| `performance_engineering_method/` | Method taxonomy, USE/RED, hypothesis discipline, the 20-minute triage, when to descend to hardware | 23 |
| `latency_budgets_and_slo_math/` | Serial vs parallel composition, the speed-of-light floor, per-hop allocation, deadline propagation | 22 |
| `tail_latency_and_fan_out/` | Tail amplification `1-(1-p)^n`, hedged and tied requests, non-load tail sources, mergeable histograms | 20 |
| `queueing_theory_for_capacity/` | The response-time curve, the knee as utilization nears 1, Kingman's VUT, pooled vs split queues | 19 |
| `benchmarking_methodology/` | The A/A test, run-to-run variance, confidence intervals, steady state, benchmarks that lie | 20 |
| `performance_profiling/` | async-profiler, JFR, flamegraphs, heap/thread dumps, GC analysis | 19 |
| `off_cpu_and_ebpf_analysis/` | Blocked-time profiling, run-queue latency, eBPF attach points, bpftrace recipes, USDT probes | 18 |
| `os_and_io_performance/` | Latency numbers, syscall and context-switch cost, page cache, fsync, CFS throttling, Nagle + delayed ACK | 22 |
| `connection_pooling_deep_dive/` | HikariCP internals, pool sizing formula, leak detection, PgBouncer | 16 |
| `caching_strategies_deep_dive/` | Cache-aside/read-through/write-behind, stampede, Redis structures | 17 |
| `async_and_concurrency_patterns/` | Thread pool sizing, CompletableFuture pitfalls, virtual threads, bulkhead | 15 |
| `serving_ai_workloads/` | Streaming transport, admission control, cancellation, per-tenant token budgets, GPU queueing | 22 |

### Phase 4 — Database Engineering (overview; `database/` has the deep-dives)

| Module | Topic | Q&As |
|--------|-------|------|
| `database_internals_and_indexing/` | B+tree, WAL, MVCC, index types, VACUUM, query planner | 16 |
| `query_optimization/` | EXPLAIN ANALYZE, N+1 detection, pagination, batch inserts | 18 |
| `database_migrations/` | Flyway vs Liquibase, zero-downtime patterns, expand-contract | 19 |
| `distributed_transactions_and_consistency/` | 2PC problems, Saga, outbox pattern, idempotency keys | 15 |
| `database_types_deep_dive/` | Relational, Document, Key-Value, Wide-Column, Time-Series, Search, Graph, NewSQL | 15 |
| `search_integration_patterns/` | Dual write vs outbox vs CDC into a search index, version-gated indexing, alias-swap reindex, freshness UX, ranking feedback | 18 |

> For deeper coverage: see [`../database/README.md`](../database/README.md) - 7 phases, principal-engineer level.

### Phase 5 — Resilience & Reliability

| Module | Topic | Q&As |
|--------|-------|------|
| `fault_tolerance_patterns/` | Circuit breaker states, Resilience4j, retry with jitter, bulkhead | 15 |
| `rate_limiting_in_depth/` | Token bucket, sliding window, Redis Lua, adaptive throttling | 17 |
| `multi_tenancy_and_isolation/` | Pooled vs bridge vs silo, tenant routing, noisy-neighbour containment, shuffle sharding, per-tenant SLOs | 17 |
| `observability_and_monitoring/` | Metrics/logs/traces, Micrometer, MDC, OpenTelemetry, SLO/SLI; `modern_otel_stack.md` | 33 |

### Phase 6 — Security

| Module | Topic | Q&As |
|--------|-------|------|
| `backend_security_owasp/` | OWASP Top 10:2025, SQL injection, CSRF, SSRF, secret management | 15 |
| `auth_and_authorization_systems/` | JWT internals, OAuth2 flows, OIDC, RBAC vs ABAC, token revocation; `authorization_frontier.md` (PAR, RAR, token exchange, CIBA, SD-JWT, SCIM, agent auth) | 46 |
| `privacy_engineering_and_data_lifecycle/` | PII inventory, GDPR/DPDP/CCPA rights pipelines, erasure across stores, crypto-shredding, retention as code, consent, audit | 21 |

### Phase 7 — Testing & Quality

| Module | Topic | Q&As |
|--------|-------|------|
| `backend_testing_strategies/` | Testing pyramid, test doubles, contract testing, mutation testing | 16 |
| `load_and_performance_testing/` | k6, Gatling, JMeter, percentile analysis, coordinated omission | 16 |
| `workload_characterization_and_load_modelling/` | Traffic-mix extraction, Zipfian key skew, arrival burstiness, shadow traffic, proving the model | 20 |
| `performance_regression_detection/` | Change-point detection, benchmark result stores, noise reduction, statistical bisect, canary analysis | 20 |
| `performance_incident_playbook/` | The first ten minutes, mitigate before diagnose, the USE triage tree, the performance postmortem | 20 |
| `chaos_engineering/` | Steady-state hypothesis, fault injection, blast radius, GameDay | 16 |

### Phase 8 — Event-Driven Architecture

| Module | Topic | Q&As |
|--------|-------|------|
| `event_driven_fundamentals/` | Events vs commands, choreography vs orchestration, event storming | 17 |
| `kafka_deep_dive/` | Producer/consumer internals, EOS, Kafka Streams, Schema Registry | 20 |
| `rabbitmq_deep_dive/` | AMQP object model, confirms vs transactions, quorum queues (Raft), streams, prefetch, DLX, Khepri; `rabbitmq_operations.md` | 42 |
| `event_sourcing_and_cqrs/` | Event store, aggregates, snapshots, CQRS read models, Axon | 17 |
| `durable_execution_and_workflows/` | Deterministic replay, event-history workflows, Temporal/Restate, activity retries, versioning a running workflow | 21 |
| `batch_processing_and_scheduling/` | Cron traps, single-runner guarantees, run identity, idempotent output, chunking, backfills, cron vs Airflow vs Temporal | 18 |
| `messaging_patterns/` | Outbox, inbox, DLQ, poison pill, schema evolution, RabbitMQ vs Kafka | 19 |
| `webhooks_and_event_delivery/` | Outbox dispatch, HMAC signing and rotation, retry ladders, per-endpoint isolation, SSRF defence | 20 |
| `email_and_notification_delivery/` | SPF/DKIM/DMARC, bulk-sender rules, send-pipeline idempotency, bounce and complaint suppression, provider failover, one-click unsubscribe, preference center | 18 |

### Phase 9 — Microservices Architecture

| Module | Topic | Q&As |
|--------|-------|------|
| `microservices_fundamentals/` | Decomposition, bounded contexts, data ownership, strangler fig | 15 |
| `modular_monolith_and_service_boundaries/` | Boundary vs deployment unit, enforced module boundaries, data ownership, API composition, when and how to extract a service | 18 |
| `container_and_deployment_patterns/` | 12-factor, Docker multi-stage, Kubernetes strategies, health probes, HPA, PDB | 20 |
| `api_gateway_patterns/` | Gateway responsibilities, BFF, Spring Cloud Gateway, Kong; `gateway_api_and_modern_proxies.md` | 31 |
| `service_mesh_and_service_discovery/` | Istio/Envoy, mTLS, service discovery mechanisms, health probes; `ambient_mesh_and_workload_identity.md` | 33 |
| `distributed_system_operational_patterns/` | Bulkhead, sidecar, ACL, correlation ID, feature flags, graceful shutdown | 19 |

---

## Learning Paths (Full + Senior + Principal)

`README.md` documents the **Full Path** (all 56 modules = the "9-Phase Learning Path")
plus two curated tiers: **Senior** (47 modules) and **Principal** (all 56; it adds the judgment modules to Senior). The tiers nest
(owner rule, 2026-12-07): senior is the craft (build it, debug it at 3am), and principal
is every senior file plus the judgment material (which approach at what cost, what you
tell a team *not* to do). So every file tagged `senior` in the block also carries
`principal`. Membership is declared ONCE per file, in the `<!-- study-paths -->` block in this
section's `README.md` — the single source of truth for the section's file inventory AND
its tier membership (see the HARD RULE at the bottom of this file). Each module line is
followed by its indented files, each tagged with the tiers that file joins; `-` means Full
path only, and the module page must carry every tier the module is in. **A module page or
deep-dive sub-file carries no structural metadata at all.** Order is never declared — it
comes from `STUDY_ORDER.backend` in `game/app.js`, so a tier is an ordered subset by
construction. **There is no path array in `app.js` to edit**: `extract.py` walks the
markers and emits the gitignored `questions/paths.json`, which the game fetches at boot.
The tier tables in `README.md` sit between `<!-- study-path-table <tier> -->` markers and
are **generated** — regenerate with `python3 game/extract.py --write-paths`; a
hand-edited or stale block fails `extract.py --strict` and the Pages deploy. Case studies
are tiered the same way, from the same block in `README.md` under the `case_studies`
entry (8 senior / 13 principal, nested the same way) — `case_studies/case_studies.md` has no block of its own;
it is the learning-path index only. The tiers drive the Level filter on the game's Case
Studies tab. The README also
carries a Knowledge-Question Map and a 5-week Study Plan (prose; no path impact).

---

## Case Studies — 13 Total

`case_studies/` directory. Learning-path index: `case_studies/case_studies.md` (mandatory; update with every new case study).

| Case Study | Key Concepts |
|------------|-------------|
| `design_booking_system/` | Optimistic locking, distributed lock, idempotency |
| `design_feed_service/` | Fan-out strategies, Redis sorted sets, cursor pagination |
| `design_payment_processor/` | Saga orchestration, outbox pattern, idempotency keys |
| `design_event_driven_order_system/` | CQRS, Kafka EOS, transactional outbox, DLQ handling |
| `design_microservices_migration/` | Strangler fig, shared DB migration, traffic cutover |
| `design_llm_serving_api/` | Continuous batching, GPU capacity from Little's Law, streaming transport, token budgets |
| `design_webhook_delivery_service/` | Per-endpoint isolation, retry ladders, HMAC signing, SSRF defence, Little's Law fleet sizing |
| `design_rate_limiter_service/` | Distributed token bucket, Redis Lua atomicity, cell-local vs global counters |
| `design_multi_tenant_saas_backend/` | Pooled/bridge/silo tiers, shuffle sharding, per-tenant quotas, tenant offboarding |
| `design_continuous_performance_platform/` | Benchmark result stores, change-point detection, statistical bisect, canary analysis |
| `design_media_upload_api/` | Upload sessions, direct-to-store multipart, server-driven file state machine, sniff-then-scan, quota reservation, orphan reconciler |
| `design_search_backed_catalog_api/` | Outbox to an ordered indexer, version-gated writes, alias-swap reindex, seller read-your-writes, click feedback |
| `design_gdpr_erasure_pipeline/` | Data map as code, identity resolution, durable erasure orchestration, crypto-shredding, suppression, evidence |

---

## Cross-Reference Map

| This Module | See Also |
|-------------|---------|
| `async_and_concurrency_patterns/` | `../java/concurrency/` |
| `connection_pooling_deep_dive/` | `../java/jdbc_and_database/`, `../spring/spring_data_jpa/` |
| `distributed_transactions_and_consistency/` | `../spring/spring_transactions/`, `../database/distributed_transactions/` |
| `kafka_deep_dive/` | `../spring/spring_messaging/` |
| `rabbitmq_deep_dive/` | `../spring/spring_messaging/`, `kafka_deep_dive/`, `messaging_patterns/` |
| `auth_and_authorization_systems/` | `../spring/spring_security_architecture/`, `../spring/spring_security_jwt_oauth/` |
| `caching_strategies_deep_dive/` | `../spring/spring_caching/`, `../database/database_caching_patterns/` |
| `backend_testing_strategies/` | `../spring/spring_testing/` |
| `query_optimization/` | `../spring/spring_data_jpa/`, `../java/jdbc_and_database/`, `../database/sql_query_optimization/` |
| `microservices_fundamentals/` | `../hld/microservices/` — HLD-level overview |
| `api_gateway_patterns/` | `../hld/api_design/` — HLD-level overview |
| `service_mesh_and_service_discovery/` | `../hld/microservices/` |
| `event_sourcing_and_cqrs/` | `../hld/` — architectural overview |
| `benchmarking_methodology/`, `performance_profiling/`, `grpc_and_protobuf/`, `async_and_concurrency_patterns/` | `../rust/`: `profiling_and_benchmarking/`, `grpc_with_tonic/`, `async_cancellation_and_pitfalls/`. This section keeps the protocol, the pattern and the method; `rust/` owns the crates and the Rust-specific traps and links here |
| `distributed_transactions_and_consistency/`, `messaging_patterns/`, `webhooks_and_event_delivery/`, `case_studies/design_payment_processor/` | `../fintech/idempotency_and_exactly_once_money_movement/`, `../fintech/reconciliation_and_settlement_files/`. This section keeps the patterns. `fintech/` owns the rail semantics, the per-rail retry rules and the dated rule facts |
| `privacy_engineering_and_data_lifecycle/`, `case_studies/design_gdpr_erasure_pipeline/` | `../database/database_security_and_compliance/` (single-database erasure SQL, RLS, pgAudit), `../llm/llm_security/privacy_and_data_governance.md`, `../hld/multi_region_and_data_residency/`. The module owns the cross-store discipline (PII map, rights pipelines, crypto-shredding, retention as code); the case study owns the one-subject erasure pipeline. Pages elsewhere in this section that touch erasure point here rather than re-teaching it |
| `search_integration_patterns/`, `case_studies/design_search_backed_catalog_api/` | `../database/search_engines/`, `../database/elasticsearch_internals/`, `../hld/search_systems/`, `../ml/information_retrieval_and_search/`. This section owns the DB-to-index sync pipeline, reindex runbook and API contract; `database/` owns the engine, `hld/` the cluster architecture, `ml/` ranking |
| `file_upload_and_media_handling/`, `case_studies/design_media_upload_api/` | `../hld/large_blobs_and_media_pipelines/`, `../hld/case_studies/design_object_storage_s3.md`, `../fastapi/case_studies/design_file_upload_and_media_api.md`. This section owns the upload API contract, grants, scanning and the file state machine; `hld/` owns storage tiers, CDN and transcoding at architecture level |
| `batch_processing_and_scheduling/` | `durable_execution_and_workflows/` (workflow-engine model), `../spring/spring_batch/`, `../spring/spring_events_and_scheduling/`, `../technologies/apache_airflow/`, `../hld/stream_processing/` |
| `modular_monolith_and_service_boundaries/` | `microservices_fundamentals/` (decomposition basics, strangler fig), `../spring/spring_modulith/`, `../book/building_microservices/` |
| `email_and_notification_delivery/` | `webhooks_and_event_delivery/`, `../hld/case_studies/design_email_service.md` (the mailbox-provider side), `../hld/case_studies/design_notification_system.md` |

---

## Version Matrix

| Technology | Version |
|------------|---------|
| Java | 25 (LTS) |
| Spring Boot | 4.1.x |
| Spring Framework | 7.x |
| Spring Cloud | 2025.1.x "Oakwood" |
| Kafka | 4.4.x (KRaft-only; share groups production-ready since 4.2, share-group dead-letter topic since 4.4, tiered storage GA since 3.9) |
| RabbitMQ | 4.4.x (Khepri-only; Mnesia and mirrored classic queues both gone) |
| Resilience4j | 2.4+ (`resilience4j-spring-boot4`) |
| Micrometer | 1.17+ |
| OpenTelemetry | 1.x |

---

## Adding a New Backend Module

1. Create `<module_name>/<module_name>.md` — 14-section template
2. Code in Java 25 or relevant tech (YAML, Bash, etc.) — no pseudocode
3. Concrete numbers everywhere; at least 1 BROKEN→FIX block in §10 and §14
4. Update `README.md` module table
5. Add the module dir to `STUDY_ORDER.backend` in `game/app.js` at its phase position — a
   module missing from it falls to the 9999 sort (dead-last in Study) and fails `--strict`
6. Add the module and EVERY file it owns to the `<!-- study-paths -->` block in
   this section's `README.md`, tagging each file with the tiers it belongs to (`-` for
   Full path only; the module page must carry every tier the module is in). **Do NOT put
   a block in the module page — content files hold only content.** Then run
   `python3 game/extract.py --write-paths` to regenerate the README's tier tables.
   Put the module stanza under the `@id  Label` area header that fits its topic.
7. Update `case_studies/case_studies.md` cross-reference map if the module is a dependency for a case study
8. Update root `README.md` Backend phase table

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
