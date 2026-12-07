# Backend Engineering — Senior Engineer & Interview Prep Guide

A comprehensive, production-focused reference for **backend engineering** — networking internals, API design, performance engineering, database deep dives, resilience patterns, security, testing, event-driven architecture, and microservices. Primary language is Java 25 (LTS) with Spring Boot 4.1. Emphasis: interview Q&As, production war stories, tradeoff matrices, and design decisions.

---

## Why This Section Exists

The Java and Spring sections cover language and framework mechanics. This section covers the **engineering discipline**: how to design, optimize, secure, observe, and operate backend systems at scale. It answers the questions senior engineers face in system design interviews and on-call rotations — not "how does @Transactional work?" but "how do I prevent a thundering herd from destroying my cache layer at 3 AM?"

---

## 9-Phase Learning Path

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a

    subgraph P1["Phase 1 - Networking Fundamentals"]
        p1_osi(["OSI Model"]) --> p1_tcp(["TCP/IP Deep Dive"]) --> p1_udp(["UDP & QUIC"]) --> p1_http(["HTTP Protocols"])
    end
    subgraph P2["Phase 2 - API Design & Protocols"]
        p2_rest(["REST Design"]) --> p2_grpc(["gRPC/Protobuf"]) --> p2_graphql(["GraphQL"]) --> p2_contracts(["API Contracts"]) --> p2_ws(["WS & SSE"]) --> p2_upload(["File Uploads"])
    end
    subgraph P3["Phase 3 - Performance Engineering"]
        p3_method(["Perf Method"]) --> p3_budget(["Latency Budgets"]) --> p3_tail(["Tail Latency"]) --> p3_queue(["Queueing Theory"]) --> p3_bench(["Benchmarking"]) --> p3_prof(["Profiling"])
        p3_prof --> p3_offcpu(["Off-CPU & eBPF"]) --> p3_os(["OS & I/O"]) --> p3_pool(["Connection Pooling"]) --> p3_cache(["Caching Deep Dive"]) --> p3_async(["Async Patterns"]) --> p3_ai(["Serving AI"])
    end

    subgraph P4["Phase 4 - Database Engineering"]
        p4_dbint(["DB Internals"]) --> p4_query(["Query Opt."]) --> p4_migr(["Migrations"]) --> p4_dtx(["Dist. Transactions"]) --> p4_dbtypes(["DB Types Deep Dive"]) --> p4_search(["Search Integration"])
    end
    subgraph P5["Phase 5 - Resilience & Reliability"]
        p5_cb(["Circuit Breaker"]) --> p5_rl(["Rate Limiting"]) --> p5_tenant(["Multi-Tenancy"]) --> p5_obs(["Observability"])
    end
    subgraph P6["Phase 6 - Security"]
        p6_owasp(["OWASP Top 10"]) --> p6_auth(["Auth & AuthZ"]) --> p6_priv(["Privacy Engineering"])
    end

    subgraph P7["Phase 7 - Testing & Quality"]
        p7_test(["Testing Strategy"]) --> p7_load(["Load Testing"]) --> p7_model(["Load Modelling"]) --> p7_regr(["Regression Detection"]) --> p7_incident(["Incident Playbook"]) --> p7_chaos(["Chaos Engineering"])
    end
    subgraph P8["Phase 8 - Event-Driven Architecture"]
        p8_eda(["EDA Fundamentals"]) --> p8_kafka(["Kafka Deep Dive"]) --> p8_rabbit(["RabbitMQ Deep Dive"]) --> p8_es(["Event Sourcing"]) --> p8_durable(["Durable Execution"]) --> p8_batch(["Batch & Scheduling"]) --> p8_msg(["Messaging Patterns"])
        p8_msg --> p8_hooks(["Webhooks"]) --> p8_mail(["Email Delivery"])
    end
    subgraph P9["Phase 9 - Microservices Architecture"]
        p9_ms(["MS Fundamentals"]) --> p9_modmono(["Modular Monolith"]) --> p9_container(["Container Patterns"]) --> p9_gw(["API Gateway"]) --> p9_mesh(["Service Mesh"]) --> p9_ops(["Operational Patterns"])
    end

    cs(["Case Studies"])

    P1 --> P4 --> P7 --> cs
    P2 --> P5 --> P8 --> cs
    P3 --> P6 --> P9 --> cs

    class p1_osi,p1_tcp,p1_udp,p1_http,p2_rest,p2_grpc,p2_graphql,p2_contracts,p2_ws,p2_upload io
    class p3_method,p3_budget,p3_tail,p3_queue,p3_bench,p3_prof,p3_offcpu,p3_os,p3_pool,p3_cache,p3_async,p3_ai io
    class p4_dbint,p4_query,p4_migr,p4_dtx,p4_dbtypes,p4_search,p5_cb,p5_rl,p5_tenant,p5_obs,p6_owasp,p6_auth,p6_priv train
    class p7_test,p7_load,p7_model,p7_regr,p7_incident,p7_chaos,p8_eda,p8_kafka,p8_rabbit,p8_es,p8_durable,p8_batch,p8_msg,p8_hooks,p8_mail mathOp
    class p9_ms,p9_modmono,p9_container,p9_gw,p9_mesh,p9_ops mathOp
    class cs req
```

The three columns run independently top-to-bottom (Phase 1/4/7, Phase 2/5/8, Phase 3/6/9) and converge on the case studies.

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
     A column-0 `@id  Label` line starts an area. The module stanzas below it are in that area.
     A case study line can end with `@id` or `@id1,id2`. An untagged case study shows in every area.
@networking  Networking
osi_model_and_networking
  osi_model_and_networking.md  senior, principal
tcp_ip_deep_dive
  tcp_ip_deep_dive.md  senior, principal
udp_and_quic
  udp_and_quic.md  senior, principal
http_protocols
  http_protocols.md  senior, principal
  transport_security_frontier.md  principal
@api  API design
rest_api_design
  rest_api_design.md  senior, principal
grpc_and_protobuf
  grpc_and_protobuf.md  senior, principal
  connect_and_browser_rpc.md  senior, principal
graphql
  graphql.md  principal
websockets_and_sse
  websockets_and_sse.md  senior, principal
api_contracts_and_schema_governance
  api_contracts_and_schema_governance.md  senior, principal
file_upload_and_media_handling
  file_upload_and_media_handling.md  senior, principal
@performance  Performance
performance_profiling
  performance_profiling.md  senior, principal
connection_pooling_deep_dive
  connection_pooling_deep_dive.md  senior, principal
caching_strategies_deep_dive
  caching_strategies_deep_dive.md  senior, principal
async_and_concurrency_patterns
  async_and_concurrency_patterns.md  senior, principal
serving_ai_workloads
  serving_ai_workloads.md  senior, principal
performance_engineering_method
  performance_engineering_method.md  senior, principal
latency_budgets_and_slo_math
  latency_budgets_and_slo_math.md  principal
tail_latency_and_fan_out
  tail_latency_and_fan_out.md  senior, principal
queueing_theory_for_capacity
  queueing_theory_for_capacity.md  senior, principal
benchmarking_methodology
  benchmarking_methodology.md  senior, principal
off_cpu_and_ebpf_analysis
  off_cpu_and_ebpf_analysis.md  senior, principal
os_and_io_performance
  os_and_io_performance.md  senior, principal
@data  Data access
database_internals_and_indexing
  database_internals_and_indexing.md  senior, principal
query_optimization
  query_optimization.md  senior, principal
database_migrations
  database_migrations.md  senior, principal
distributed_transactions_and_consistency
  distributed_transactions_and_consistency.md  senior, principal
database_types_deep_dive
  database_types_deep_dive.md  principal
search_integration_patterns
  search_integration_patterns.md  senior, principal
@resilience  Resilience
fault_tolerance_patterns
  fault_tolerance_patterns.md  senior, principal
rate_limiting_in_depth
  rate_limiting_in_depth.md  senior, principal
observability_and_monitoring
  observability_and_monitoring.md  senior, principal
  modern_otel_stack.md  senior, principal
multi_tenancy_and_isolation
  multi_tenancy_and_isolation.md  principal
@security  Security
backend_security_owasp
  backend_security_owasp.md  senior, principal
auth_and_authorization_systems
  auth_and_authorization_systems.md  senior, principal
  authorization_frontier.md  principal
privacy_engineering_and_data_lifecycle
  privacy_engineering_and_data_lifecycle.md  principal
@testing  Testing and quality
backend_testing_strategies
  backend_testing_strategies.md  senior, principal
load_and_performance_testing
  load_and_performance_testing.md  senior, principal
chaos_engineering
  chaos_engineering.md  principal
workload_characterization_and_load_modelling
  workload_characterization_and_load_modelling.md  senior, principal
performance_regression_detection
  performance_regression_detection.md  principal
performance_incident_playbook
  performance_incident_playbook.md  senior, principal
@events  Event-driven
event_driven_fundamentals
  event_driven_fundamentals.md  senior, principal
kafka_deep_dive
  kafka_deep_dive.md  senior, principal
rabbitmq_deep_dive
  rabbitmq_deep_dive.md  senior, principal
  rabbitmq_operations.md  senior, principal
event_sourcing_and_cqrs
  event_sourcing_and_cqrs.md  principal
messaging_patterns
  messaging_patterns.md  senior, principal
webhooks_and_event_delivery
  webhooks_and_event_delivery.md  senior, principal
email_and_notification_delivery
  email_and_notification_delivery.md  senior, principal
durable_execution_and_workflows
  durable_execution_and_workflows.md  senior, principal
batch_processing_and_scheduling
  batch_processing_and_scheduling.md  senior, principal
@services  Microservices
microservices_fundamentals
  microservices_fundamentals.md  senior, principal
modular_monolith_and_service_boundaries
  modular_monolith_and_service_boundaries.md  principal
api_gateway_patterns
  api_gateway_patterns.md  senior, principal
  gateway_api_and_modern_proxies.md  principal
service_mesh_and_service_discovery
  service_mesh_and_service_discovery.md  senior, principal
  ambient_mesh_and_workload_identity.md  principal
distributed_system_operational_patterns
  distributed_system_operational_patterns.md  senior, principal
container_and_deployment_patterns
  container_and_deployment_patterns.md  senior, principal
case_studies
  design_booking_system/design_booking_system.md                        senior, principal
  design_feed_service/design_feed_service.md                            senior, principal
  design_payment_processor/design_payment_processor.md                  senior, principal
  design_event_driven_order_system/design_event_driven_order_system.md  principal @events
  design_microservices_migration/design_microservices_migration.md      principal @services
  design_llm_serving_api/design_llm_serving_api.md  senior, principal @performance
  design_webhook_delivery_service/design_webhook_delivery_service.md  senior, principal @events
  design_rate_limiter_service/design_rate_limiter_service.md  senior, principal @resilience
  design_multi_tenant_saas_backend/design_multi_tenant_saas_backend.md  principal
  design_continuous_performance_platform/design_continuous_performance_platform.md  principal @performance,testing
  design_media_upload_api/design_media_upload_api.md  senior, principal @api
  design_search_backed_catalog_api/design_search_backed_catalog_api.md  senior, principal @data
  design_gdpr_erasure_pipeline/design_gdpr_erasure_pipeline.md  principal @security
-->
## Learning Paths

This section is exhaustive by design — 56 modules across 9 phases, from OSI-layer networking through performance engineering, microservices architecture and container orchestration. That is the right depth for a reference and the wrong shape for someone two weeks from an interview. So there are three ways through it: the Full path, plus two curated tiers, Senior and Principal. The browser learning game's **Study** view shows them as **Full**, **Senior** and **Principal** tabs. Full is the default.

### Full Path (56 modules)

The complete curriculum in the order above — see [9-Phase Learning Path](#9-phase-learning-path). Use it for genuine mastery: every networking layer (OSI, TCP/IP, UDP/QUIC), the full API surface (GraphQL, WebSockets/SSE, file uploads), the twelve-module performance-engineering cluster, database migrations, search integration and the full database-types survey, privacy engineering, the six testing and quality modules, event sourcing/CQRS, batch jobs, messaging patterns, webhooks and email delivery, modular monoliths, service mesh, and container/deployment patterns. Nothing is dropped.

<!-- study-path-table senior -->
### Senior Path (47 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [osi_model_and_networking](osi_model_and_networking/osi_model_and_networking.md) | module page only |
| 2 | [tcp_ip_deep_dive](tcp_ip_deep_dive/tcp_ip_deep_dive.md) | module page only |
| 3 | [udp_and_quic](udp_and_quic/udp_and_quic.md) | module page only |
| 4 | [http_protocols](http_protocols/http_protocols.md) | module page only |
| 5 | [rest_api_design](rest_api_design/rest_api_design.md) | module page only |
| 6 | [grpc_and_protobuf](grpc_and_protobuf/grpc_and_protobuf.md) | 2 files |
| 8 | [api_contracts_and_schema_governance](api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) | module page only |
| 9 | [websockets_and_sse](websockets_and_sse/websockets_and_sse.md) | module page only |
| 10 | [file_upload_and_media_handling](file_upload_and_media_handling/file_upload_and_media_handling.md) | module page only |
| 11 | [performance_engineering_method](performance_engineering_method/performance_engineering_method.md) | module page only |
| 13 | [tail_latency_and_fan_out](tail_latency_and_fan_out/tail_latency_and_fan_out.md) | module page only |
| 14 | [queueing_theory_for_capacity](queueing_theory_for_capacity/queueing_theory_for_capacity.md) | module page only |
| 15 | [benchmarking_methodology](benchmarking_methodology/benchmarking_methodology.md) | module page only |
| 16 | [performance_profiling](performance_profiling/performance_profiling.md) | module page only |
| 17 | [off_cpu_and_ebpf_analysis](off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md) | module page only |
| 18 | [os_and_io_performance](os_and_io_performance/os_and_io_performance.md) | module page only |
| 19 | [connection_pooling_deep_dive](connection_pooling_deep_dive/connection_pooling_deep_dive.md) | module page only |
| 20 | [caching_strategies_deep_dive](caching_strategies_deep_dive/caching_strategies_deep_dive.md) | module page only |
| 21 | [async_and_concurrency_patterns](async_and_concurrency_patterns/async_and_concurrency_patterns.md) | module page only |
| 22 | [serving_ai_workloads](serving_ai_workloads/serving_ai_workloads.md) | module page only |
| 23 | [database_internals_and_indexing](database_internals_and_indexing/database_internals_and_indexing.md) | module page only |
| 24 | [query_optimization](query_optimization/query_optimization.md) | module page only |
| 25 | [database_migrations](database_migrations/database_migrations.md) | module page only |
| 26 | [distributed_transactions_and_consistency](distributed_transactions_and_consistency/distributed_transactions_and_consistency.md) | module page only |
| 28 | [search_integration_patterns](search_integration_patterns/search_integration_patterns.md) | module page only |
| 29 | [fault_tolerance_patterns](fault_tolerance_patterns/fault_tolerance_patterns.md) | module page only |
| 30 | [rate_limiting_in_depth](rate_limiting_in_depth/rate_limiting_in_depth.md) | module page only |
| 32 | [observability_and_monitoring](observability_and_monitoring/observability_and_monitoring.md) | 2 files |
| 33 | [backend_security_owasp](backend_security_owasp/backend_security_owasp.md) | module page only |
| 34 | [auth_and_authorization_systems](auth_and_authorization_systems/auth_and_authorization_systems.md) | module page only |
| 36 | [backend_testing_strategies](backend_testing_strategies/backend_testing_strategies.md) | module page only |
| 37 | [load_and_performance_testing](load_and_performance_testing/load_and_performance_testing.md) | module page only |
| 38 | [workload_characterization_and_load_modelling](workload_characterization_and_load_modelling/workload_characterization_and_load_modelling.md) | module page only |
| 40 | [performance_incident_playbook](performance_incident_playbook/performance_incident_playbook.md) | module page only |
| 42 | [event_driven_fundamentals](event_driven_fundamentals/event_driven_fundamentals.md) | module page only |
| 43 | [kafka_deep_dive](kafka_deep_dive/kafka_deep_dive.md) | module page only |
| 44 | [rabbitmq_deep_dive](rabbitmq_deep_dive/rabbitmq_deep_dive.md) | 2 files |
| 46 | [durable_execution_and_workflows](durable_execution_and_workflows/durable_execution_and_workflows.md) | module page only |
| 47 | [batch_processing_and_scheduling](batch_processing_and_scheduling/batch_processing_and_scheduling.md) | module page only |
| 48 | [messaging_patterns](messaging_patterns/messaging_patterns.md) | module page only |
| 49 | [webhooks_and_event_delivery](webhooks_and_event_delivery/webhooks_and_event_delivery.md) | module page only |
| 50 | [email_and_notification_delivery](email_and_notification_delivery/email_and_notification_delivery.md) | module page only |
| 51 | [microservices_fundamentals](microservices_fundamentals/microservices_fundamentals.md) | module page only |
| 53 | [container_and_deployment_patterns](container_and_deployment_patterns/container_and_deployment_patterns.md) | module page only |
| 54 | [api_gateway_patterns](api_gateway_patterns/api_gateway_patterns.md) | module page only |
| 55 | [service_mesh_and_service_discovery](service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) | module page only |
| 56 | [distributed_system_operational_patterns](distributed_system_operational_patterns/distributed_system_operational_patterns.md) | module page only |

**Not in this path** (9 of 56): `graphql`, `latency_budgets_and_slo_math`, `database_types_deep_dive`, `multi_tenancy_and_isolation`, `privacy_engineering_and_data_lifecycle`, `performance_regression_detection`, `chaos_engineering`, `event_sourcing_and_cqrs`, `modular_monolith_and_service_boundaries`
<!-- /study-path-table -->

A ruthless cut to what a **senior backend engineering interview** actually probes — the protocols, performance levers, database internals, resilience patterns, security, and distributed-systems building blocks that come up in nearly every loop. Same learning order, a strict subset of the Full Path. Each group below says why it earns senior time.

| Group | Why it's tested |
|-------|-----------------|
| Networking, Protocols & API Design | MTU black holes, NAT port exhaustion, DNS TTLs, L4 vs L7 load balancers, HTTP/2 vs /3, TLS handshakes, idempotency, versioning, and REST-vs-RPC tradeoffs open almost every backend screen |
| Performance Engineering | Pool sizing formulas, cache stampede, thread-pool sizing, and why latency climbs fast past 80% utilization are the "why is prod slow at 3 AM" questions every senior candidate must answer |
| Database Engineering | B+tree/MVCC internals, N+1 detection, and 2PC-vs-Saga are the deepest, highest-frequency backend-specific probes |
| Resilience & Observability | Circuit breaker states, token bucket vs sliding window, and metrics/logs/traces separate "writes code" from "operates a system" |
| Security | OWASP Top 10, JWT/OAuth2 internals, and RBAC vs ABAC are near-universal, regardless of company or stack |
| Testing & Quality | Spring test slices, Testcontainers, contract tests, coordinated omission and performance-incident triage are the day-to-day test and on-call skills |
| Event-Driven Architecture | Events vs commands, schema compatibility modes, the outbox, DLQ replay, poison pills, Kafka EOS and rebalancing, and workflow determinism in a durable-execution engine are what break first in an async pipeline |
| Operating Services | Service decomposition basics, gateway and service discovery mechanics, graceful shutdown on Kubernetes, correlation IDs across async hops, feature-flag kill switches and rollout strategies are what you debug during a bad deploy |

<!-- study-path-table principal -->
### Principal Path (56 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [osi_model_and_networking](osi_model_and_networking/osi_model_and_networking.md) | module page only |
| 2 | [tcp_ip_deep_dive](tcp_ip_deep_dive/tcp_ip_deep_dive.md) | module page only |
| 3 | [udp_and_quic](udp_and_quic/udp_and_quic.md) | module page only |
| 4 | [http_protocols](http_protocols/http_protocols.md) | 2 files |
| 5 | [rest_api_design](rest_api_design/rest_api_design.md) | module page only |
| 6 | [grpc_and_protobuf](grpc_and_protobuf/grpc_and_protobuf.md) | 2 files |
| 7 | [graphql](graphql/graphql.md) | module page only |
| 8 | [api_contracts_and_schema_governance](api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) | module page only |
| 9 | [websockets_and_sse](websockets_and_sse/websockets_and_sse.md) | module page only |
| 10 | [file_upload_and_media_handling](file_upload_and_media_handling/file_upload_and_media_handling.md) | module page only |
| 11 | [performance_engineering_method](performance_engineering_method/performance_engineering_method.md) | module page only |
| 12 | [latency_budgets_and_slo_math](latency_budgets_and_slo_math/latency_budgets_and_slo_math.md) | module page only |
| 13 | [tail_latency_and_fan_out](tail_latency_and_fan_out/tail_latency_and_fan_out.md) | module page only |
| 14 | [queueing_theory_for_capacity](queueing_theory_for_capacity/queueing_theory_for_capacity.md) | module page only |
| 15 | [benchmarking_methodology](benchmarking_methodology/benchmarking_methodology.md) | module page only |
| 16 | [performance_profiling](performance_profiling/performance_profiling.md) | module page only |
| 17 | [off_cpu_and_ebpf_analysis](off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md) | module page only |
| 18 | [os_and_io_performance](os_and_io_performance/os_and_io_performance.md) | module page only |
| 19 | [connection_pooling_deep_dive](connection_pooling_deep_dive/connection_pooling_deep_dive.md) | module page only |
| 20 | [caching_strategies_deep_dive](caching_strategies_deep_dive/caching_strategies_deep_dive.md) | module page only |
| 21 | [async_and_concurrency_patterns](async_and_concurrency_patterns/async_and_concurrency_patterns.md) | module page only |
| 22 | [serving_ai_workloads](serving_ai_workloads/serving_ai_workloads.md) | module page only |
| 23 | [database_internals_and_indexing](database_internals_and_indexing/database_internals_and_indexing.md) | module page only |
| 24 | [query_optimization](query_optimization/query_optimization.md) | module page only |
| 25 | [database_migrations](database_migrations/database_migrations.md) | module page only |
| 26 | [distributed_transactions_and_consistency](distributed_transactions_and_consistency/distributed_transactions_and_consistency.md) | module page only |
| 27 | [database_types_deep_dive](database_types_deep_dive/database_types_deep_dive.md) | module page only |
| 28 | [search_integration_patterns](search_integration_patterns/search_integration_patterns.md) | module page only |
| 29 | [fault_tolerance_patterns](fault_tolerance_patterns/fault_tolerance_patterns.md) | module page only |
| 30 | [rate_limiting_in_depth](rate_limiting_in_depth/rate_limiting_in_depth.md) | module page only |
| 31 | [multi_tenancy_and_isolation](multi_tenancy_and_isolation/multi_tenancy_and_isolation.md) | module page only |
| 32 | [observability_and_monitoring](observability_and_monitoring/observability_and_monitoring.md) | 2 files |
| 33 | [backend_security_owasp](backend_security_owasp/backend_security_owasp.md) | module page only |
| 34 | [auth_and_authorization_systems](auth_and_authorization_systems/auth_and_authorization_systems.md) | 2 files |
| 35 | [privacy_engineering_and_data_lifecycle](privacy_engineering_and_data_lifecycle/privacy_engineering_and_data_lifecycle.md) | module page only |
| 36 | [backend_testing_strategies](backend_testing_strategies/backend_testing_strategies.md) | module page only |
| 37 | [load_and_performance_testing](load_and_performance_testing/load_and_performance_testing.md) | module page only |
| 38 | [workload_characterization_and_load_modelling](workload_characterization_and_load_modelling/workload_characterization_and_load_modelling.md) | module page only |
| 39 | [performance_regression_detection](performance_regression_detection/performance_regression_detection.md) | module page only |
| 40 | [performance_incident_playbook](performance_incident_playbook/performance_incident_playbook.md) | module page only |
| 41 | [chaos_engineering](chaos_engineering/chaos_engineering.md) | module page only |
| 42 | [event_driven_fundamentals](event_driven_fundamentals/event_driven_fundamentals.md) | module page only |
| 43 | [kafka_deep_dive](kafka_deep_dive/kafka_deep_dive.md) | module page only |
| 44 | [rabbitmq_deep_dive](rabbitmq_deep_dive/rabbitmq_deep_dive.md) | 2 files |
| 45 | [event_sourcing_and_cqrs](event_sourcing_and_cqrs/event_sourcing_and_cqrs.md) | module page only |
| 46 | [durable_execution_and_workflows](durable_execution_and_workflows/durable_execution_and_workflows.md) | module page only |
| 47 | [batch_processing_and_scheduling](batch_processing_and_scheduling/batch_processing_and_scheduling.md) | module page only |
| 48 | [messaging_patterns](messaging_patterns/messaging_patterns.md) | module page only |
| 49 | [webhooks_and_event_delivery](webhooks_and_event_delivery/webhooks_and_event_delivery.md) | module page only |
| 50 | [email_and_notification_delivery](email_and_notification_delivery/email_and_notification_delivery.md) | module page only |
| 51 | [microservices_fundamentals](microservices_fundamentals/microservices_fundamentals.md) | module page only |
| 52 | [modular_monolith_and_service_boundaries](modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md) | module page only |
| 53 | [container_and_deployment_patterns](container_and_deployment_patterns/container_and_deployment_patterns.md) | module page only |
| 54 | [api_gateway_patterns](api_gateway_patterns/api_gateway_patterns.md) | 2 files |
| 55 | [service_mesh_and_service_discovery](service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) | 2 files |
| 56 | [distributed_system_operational_patterns](distributed_system_operational_patterns/distributed_system_operational_patterns.md) | module page only |
<!-- /study-path-table -->

The Principal Path is the whole Senior Path plus the judgment calls a staff backend engineer owns: which protocol and consistency model a system can afford, how it degrades under partial failure, and what you tell a team **not** to build. It holds all 56 modules and every file in the section. The nine modules that Senior leaves out are judgment material: GraphQL against REST and gRPC, latency budgets, the database-types survey, multi-tenancy, privacy engineering, regression detection, chaos engineering, event sourcing and service boundaries.

---

## Knowledge-Question Map

The highest-frequency backend *knowledge* questions mapped to the module that answers them. For *system design* ("design X") questions, pair these with the interview-prep shortcuts in [case_studies/case_studies.md](case_studies/case_studies.md).

| Interview question | Where the answer lives |
|---------------------|------------------------|
| HTTP/1.1 vs HTTP/2 vs HTTP/3 — what specific problem does each generation solve, and how does TLS 1.3 cut handshake round trips? | [HTTP Protocols](http_protocols/http_protocols.md) |
| What makes an endpoint idempotent, and why do idempotency keys matter for POST/payment retries? | [REST API Design](rest_api_design/rest_api_design.md) |
| gRPC vs REST — when do you actually pick gRPC, and what are its four RPC modes? | [gRPC & Protobuf](grpc_and_protobuf/grpc_and_protobuf.md) |
| How do you size a database connection pool (the HikariCP formula), and what causes a pool leak in production? | [Connection Pooling Deep Dive](connection_pooling_deep_dive/connection_pooling_deep_dive.md) |
| Cache-aside vs write-through vs write-behind — what are the tradeoffs, and what is a cache stampede? | [Caching Strategies Deep Dive](caching_strategies_deep_dive/caching_strategies_deep_dive.md) |
| How do you correctly size a thread pool, and how do virtual threads change that math? | [Async & Concurrency Patterns](async_and_concurrency_patterns/async_and_concurrency_patterns.md) |
| How does a B+tree index work, and how does MVCC let readers avoid blocking on writers? | [Database Internals & Indexing](database_internals_and_indexing/database_internals_and_indexing.md) |
| How do you diagnose and fix an N+1 query problem using EXPLAIN ANALYZE? | [Query Optimization](query_optimization/query_optimization.md) |
| Why does two-phase commit fail to scale across services, and what problem does the outbox pattern solve? | [Distributed Transactions & Consistency](distributed_transactions_and_consistency/distributed_transactions_and_consistency.md) |
| Explain the circuit breaker's closed/open/half-open states, and why retry backoff always needs jitter. | [Fault Tolerance Patterns](fault_tolerance_patterns/fault_tolerance_patterns.md) |
| Token bucket vs sliding window rate limiting — which fits bursty traffic, and how do you enforce it across instances? | [Rate Limiting In Depth](rate_limiting_in_depth/rate_limiting_in_depth.md) |
| What's the difference between metrics, logs, and traces, and how do you define an SLO and error budget? | [Observability & Monitoring](observability_and_monitoring/observability_and_monitoring.md) |
| Walk through preventing SQL injection and SSRF beyond "use prepared statements." | [Backend Security & OWASP](backend_security_owasp/backend_security_owasp.md) |
| Explain the OAuth2 authorization code flow with PKCE, and how RBAC differs from ABAC. | [Auth & Authorization Systems](auth_and_authorization_systems/auth_and_authorization_systems.md) |
| Choreography vs orchestration — how do you choose for a multi-service workflow? | [Event-Driven Fundamentals](event_driven_fundamentals/event_driven_fundamentals.md) |
| How does Kafka guarantee exactly-once semantics, and what happens when a consumer group rebalances mid-batch? | [Kafka Deep Dive](kafka_deep_dive/kafka_deep_dive.md) |
| How do you decompose a monolith into microservices using bounded contexts, and what is the strangler fig pattern? | [Microservices Fundamentals](microservices_fundamentals/microservices_fundamentals.md) |
| What does an API gateway centralize that shouldn't live in every service, and what is a BFF? | [API Gateway Patterns](api_gateway_patterns/api_gateway_patterns.md) |
| Why should large uploads go directly to object storage, and why can't you trust the client's Content-Type? | [File Upload & Media Handling](file_upload_and_media_handling/file_upload_and_media_handling.md) |
| Why can a message pass SPF and DKIM yet still fail DMARC? | [Email & Notification Delivery](email_and_notification_delivery/email_and_notification_delivery.md) |
| Why is a dual write to the database and the search index a bad sync strategy, and how do you stop out-of-order updates? | [Search Integration Patterns](search_integration_patterns/search_integration_patterns.md) |
| Why is a `deleted_at` column not erasure, and when is crypto-shredding the right technique? | [Privacy Engineering & Data Lifecycle](privacy_engineering_and_data_lifecycle/privacy_engineering_and_data_lifecycle.md) |
| Why must a scheduled batch job be idempotent even when the scheduler forbids concurrent runs? | [Batch Processing & Scheduling](batch_processing_and_scheduling/batch_processing_and_scheduling.md) |
| What is a distributed monolith, and when should a module in a modular monolith become a separate service? | [Modular Monolith & Service Boundaries](modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md) |

---

## Study Plan

A 5-week plan over a subset of the Senior Path. Each week pairs Senior modules with one Senior case study to rehearse the "design X" format. For the principal capstones, add [Design a Microservices Migration](case_studies/design_microservices_migration/design_microservices_migration.md) and [Design an Event-Driven Order System](case_studies/design_event_driven_order_system/design_event_driven_order_system.md) after week 5.

| Week | Focus | Modules | Case study |
|------|-------|---------|------------|
| 1 | Protocols & API Design | HTTP Protocols, REST API Design, gRPC & Protobuf | [Design a Booking System](case_studies/design_booking_system/design_booking_system.md) (idempotency keys + optimistic concurrency) |
| 2 | Performance Engineering | Connection Pooling Deep Dive, Caching Strategies Deep Dive, Async & Concurrency Patterns | [Design a Feed Service](case_studies/design_feed_service/design_feed_service.md) (Redis caching + fan-out under concurrent load) |
| 3 | Database & Distributed Transactions | Database Internals & Indexing, Query Optimization, Distributed Transactions & Consistency | [Design a Payment Processor](case_studies/design_payment_processor/design_payment_processor.md) (Saga orchestration + outbox pattern) |
| 4 | Resilience, Observability & Security | Fault Tolerance Patterns, Rate Limiting In Depth, Observability & Monitoring, Backend Security & OWASP, Auth & Authorization Systems | [Design a Rate Limiter Service](case_studies/design_rate_limiter_service/design_rate_limiter_service.md) (Redis Lua token bucket, fail-open vs fail-closed per caller class, per-tenant tiers) |
| 5 | Event-Driven Architecture & Operating Services | Kafka Deep Dive, Messaging Patterns, Durable Execution & Workflows, Distributed System Operational Patterns | [Design a Webhook Delivery Service](case_studies/design_webhook_delivery_service/design_webhook_delivery_service.md) (outbox dispatch, retry ladders, dead letters, per-endpoint isolation) |

---

## Module Table — 56 Modules

The **Q&As** column is the module total: the module page plus every deep-dive sub-file it owns.

### Phase 1 — Networking Fundamentals (MAJOR DEEP DIVE)

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [OSI Model & Networking](osi_model_and_networking/osi_model_and_networking.md) | 7 layers, TCP/IP mapping, packet encapsulation, ARP, NAT, MTU | 19 | Intermediate |
| [TCP/IP Deep Dive](tcp_ip_deep_dive/tcp_ip_deep_dive.md) | 3-way handshake, congestion control, TIME_WAIT, socket tuning | 19 | Advanced |
| [UDP & QUIC](udp_and_quic/udp_and_quic.md) | UDP characteristics, QUIC 0-RTT, HTTP/3, DTLS | 18 | Intermediate |
| [HTTP Protocols](http_protocols/http_protocols.md) | HTTP/1.1 vs /2 vs /3, TLS 1.3, ALPN, SNI, HSTS; `transport_security_frontier.md` | 34 | Intermediate |

### Phase 2 — API Design & Protocols (DEEP DIVE)

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [REST API Design](rest_api_design/rest_api_design.md) | REST constraints, versioning, idempotency, pagination, ETag, RFC 9457 | 19 | Intermediate |
| [gRPC & Protobuf](grpc_and_protobuf/grpc_and_protobuf.md) | Protobuf wire format, 4 RPC modes, interceptors, deadlines; `connect_and_browser_rpc.md` | 31 | Advanced |
| [GraphQL](graphql/graphql.md) | Schema design, DataLoader N+1, subscriptions, depth limiting | 19 | Intermediate |
| [API Contracts & Schema Governance](api_contracts_and_schema_governance/api_contracts_and_schema_governance.md) | OpenAPI 3.2, AsyncAPI 3.1, Spectral/oasdiff/buf gates, compatibility modes, Deprecation/Sunset | 18 | Advanced |
| [WebSockets & SSE](websockets_and_sse/websockets_and_sse.md) | WS upgrade, frame structure, SSE, long polling, scaling WS | 19 | Intermediate |
| [File Upload & Media Handling](file_upload_and_media_handling/file_upload_and_media_handling.md) | Presigned and multipart uploads, resumable protocols (tus, IETF draft), content sniffing, malware scanning, quarantine-then-promote, quotas, orphan cleanup | 20 | Advanced |

### Phase 3 — Performance Engineering

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [Performance Engineering Method](performance_engineering_method/performance_engineering_method.md) | Method taxonomy, USE/RED, hypothesis discipline, the 20-minute triage, when to descend to hardware | 23 | Advanced |
| [Latency Budgets & SLO Math](latency_budgets_and_slo_math/latency_budgets_and_slo_math.md) | Serial vs parallel composition, the speed-of-light floor, per-hop allocation, deadline propagation | 22 | Advanced |
| [Tail Latency & Fan-Out](tail_latency_and_fan_out/tail_latency_and_fan_out.md) | Tail amplification `1-(1-p)^n`, hedged and tied requests, non-load tail sources, mergeable histograms | 20 | Advanced |
| [Queueing Theory for Capacity](queueing_theory_for_capacity/queueing_theory_for_capacity.md) | The response-time curve, the knee as utilization nears 1, Kingman's VUT, pooled vs split queues | 19 | Advanced |
| [Benchmarking Methodology](benchmarking_methodology/benchmarking_methodology.md) | The A/A test, run-to-run variance, confidence intervals, steady state, benchmarks that lie | 20 | Advanced |
| [Performance Profiling](performance_profiling/performance_profiling.md) | async-profiler, JFR, flamegraphs, heap/thread dumps, GC analysis | 19 | Advanced |
| [Off-CPU & eBPF Analysis](off_cpu_and_ebpf_analysis/off_cpu_and_ebpf_analysis.md) | Blocked-time profiling, run-queue latency, eBPF attach points, bpftrace recipes, USDT probes | 18 | Advanced |
| [OS & I/O Performance](os_and_io_performance/os_and_io_performance.md) | Latency numbers, syscall and context-switch cost, page cache, fsync, CFS throttling, Nagle + delayed ACK | 22 | Advanced |
| [Connection Pooling Deep Dive](connection_pooling_deep_dive/connection_pooling_deep_dive.md) | HikariCP internals, pool sizing formula, leak detection, PgBouncer | 16 | Advanced |
| [Caching Strategies Deep Dive](caching_strategies_deep_dive/caching_strategies_deep_dive.md) | Cache-aside/read-through/write-behind, stampede, Redis structures | 17 | Advanced |
| [Async & Concurrency Patterns](async_and_concurrency_patterns/async_and_concurrency_patterns.md) | Thread pool sizing, CompletableFuture pitfalls, virtual threads, bulkhead | 15 | Advanced |
| [Serving AI Workloads](serving_ai_workloads/serving_ai_workloads.md) | Streaming transport, admission control, cancellation, per-tenant token budgets, GPU queueing | 22 | Advanced |

### Phase 4 — Database Engineering

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [Database Internals & Indexing](database_internals_and_indexing/database_internals_and_indexing.md) | B+tree, WAL, MVCC, index types, VACUUM, query planner | 16 | Advanced |
| [Query Optimization](query_optimization/query_optimization.md) | EXPLAIN ANALYZE, N+1 detection, pagination, batch inserts | 18 | Advanced |
| [Database Migrations](database_migrations/database_migrations.md) | Flyway vs Liquibase, zero-downtime patterns, expand-contract | 19 | Intermediate |
| [Distributed Transactions & Consistency](distributed_transactions_and_consistency/distributed_transactions_and_consistency.md) | 2PC problems, Saga, outbox pattern, idempotency keys | 15 | Expert |
| [Database Types Deep Dive](database_types_deep_dive/database_types_deep_dive.md) | Relational, Document, Key-Value, Wide-Column, Time-Series, Search, Graph, NewSQL — internals, tradeoffs, selection criteria | 15 | Expert |
| [Search Integration Patterns](search_integration_patterns/search_integration_patterns.md) | Dual write vs outbox vs CDC into a search index, version-gated idempotent indexing, zero-downtime reindex with alias swap, freshness UX, ranking feedback | 18 | Advanced |

> For deeper coverage of every database topic above — storage engine internals, NoSQL deep dives, distributed consensus, polyglot persistence, production operations, and end-to-end case studies, see the [Database Engineering](../database/README.md) section (7 phases, principal-engineer level).

### Phase 5 — Resilience & Reliability

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [Fault Tolerance Patterns](fault_tolerance_patterns/fault_tolerance_patterns.md) | Circuit breaker states, Resilience4j, retry with jitter, bulkhead | 15 | Advanced |
| [Rate Limiting In Depth](rate_limiting_in_depth/rate_limiting_in_depth.md) | Token bucket, sliding window, Redis Lua, adaptive throttling | 17 | Advanced |
| [Multi-Tenancy & Isolation](multi_tenancy_and_isolation/multi_tenancy_and_isolation.md) | Pooled vs bridge vs silo, tenant routing, noisy-neighbour containment, shuffle sharding, per-tenant SLOs | 17 | Expert |
| [Observability & Monitoring](observability_and_monitoring/observability_and_monitoring.md) | Metrics/logs/traces, Micrometer, MDC, OpenTelemetry, SLO/SLI; `modern_otel_stack.md` | 33 | Advanced |

### Phase 6 — Security

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [Backend Security & OWASP](backend_security_owasp/backend_security_owasp.md) | OWASP Top 10:2025, SQL injection, CSRF, SSRF, secret management | 15 | Advanced |
| [Auth & Authorization Systems](auth_and_authorization_systems/auth_and_authorization_systems.md) | JWT internals, OAuth2 flows, OIDC, RBAC vs ABAC, token revocation; `authorization_frontier.md` | 46 | Advanced |
| [Privacy Engineering & Data Lifecycle](privacy_engineering_and_data_lifecycle/privacy_engineering_and_data_lifecycle.md) | PII inventory, GDPR/DPDP/CCPA rights pipelines, erasure across stores, crypto-shredding, retention as code, pseudonymisation, consent, audit | 21 | Expert |

### Phase 7 — Testing & Quality

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [Backend Testing Strategies](backend_testing_strategies/backend_testing_strategies.md) | Testing pyramid, test doubles, contract testing, mutation testing | 16 | Intermediate |
| [Load & Performance Testing](load_and_performance_testing/load_and_performance_testing.md) | k6, Gatling, JMeter, percentile analysis, coordinated omission | 16 | Intermediate |
| [Workload Characterization & Load Modelling](workload_characterization_and_load_modelling/workload_characterization_and_load_modelling.md) | Traffic-mix extraction, Zipfian key skew, arrival burstiness, shadow traffic, proving the model | 20 | Advanced |
| [Performance Regression Detection](performance_regression_detection/performance_regression_detection.md) | Change-point detection, benchmark result stores, noise reduction, statistical bisect, canary analysis | 20 | Advanced |
| [Performance Incident Playbook](performance_incident_playbook/performance_incident_playbook.md) | The first ten minutes, mitigate before diagnose, the USE triage tree, the performance postmortem | 20 | Advanced |
| [Chaos Engineering](chaos_engineering/chaos_engineering.md) | Steady-state hypothesis, fault injection, blast radius, GameDay | 16 | Advanced |

### Phase 8 — Event-Driven Architecture (MAJOR DEEP DIVE)

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [Event-Driven Fundamentals](event_driven_fundamentals/event_driven_fundamentals.md) | Events vs commands, choreography vs orchestration, event storming | 17 | Intermediate |
| [Kafka Deep Dive](kafka_deep_dive/kafka_deep_dive.md) | Producer/consumer internals, EOS, Kafka Streams, Schema Registry | 20 | Expert |
| [RabbitMQ Deep Dive](rabbitmq_deep_dive/rabbitmq_deep_dive.md) | AMQP object model, confirms vs transactions, quorum queues, streams, prefetch, DLX, Khepri; `rabbitmq_operations.md` | 42 | Expert |
| [Event Sourcing & CQRS](event_sourcing_and_cqrs/event_sourcing_and_cqrs.md) | Event store, aggregates, snapshots, CQRS read models, Axon | 17 | Expert |
| [Durable Execution & Workflows](durable_execution_and_workflows/durable_execution_and_workflows.md) | Deterministic replay, event-history workflows, Temporal/Restate, activity retries, versioning a running workflow | 21 | Expert |
| [Batch Processing & Scheduling](batch_processing_and_scheduling/batch_processing_and_scheduling.md) | Cron traps, single-runner guarantees, run identity, idempotent output, chunking and checkpoints, late data and backfills, cron vs Airflow vs Temporal | 18 | Advanced |
| [Messaging Patterns](messaging_patterns/messaging_patterns.md) | Outbox, inbox, DLQ, poison pill, schema evolution, RabbitMQ vs Kafka | 19 | Advanced |
| [Webhooks & Event Delivery](webhooks_and_event_delivery/webhooks_and_event_delivery.md) | Outbox dispatch, HMAC signing and rotation, retry ladders, per-endpoint isolation, SSRF defence | 20 | Advanced |
| [Email & Notification Delivery](email_and_notification_delivery/email_and_notification_delivery.md) | SPF/DKIM/DMARC, bulk-sender rules, send pipeline idempotency, bounce and complaint suppression, provider failover, one-click unsubscribe, preference center | 18 | Advanced |

### Phase 9 — Microservices Architecture (MAJOR DEEP DIVE)

| Module | Topic | Q&As | Difficulty |
|--------|-------|------|------------|
| [Microservices Fundamentals](microservices_fundamentals/microservices_fundamentals.md) | Decomposition, bounded contexts, data ownership, strangler fig | 15 | Intermediate |
| [Modular Monolith & Service Boundaries](modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md) | Boundary vs deployment unit, enforcing module boundaries, data ownership, API composition and BFF, co-change analysis, when and how to extract a service | 18 | Expert |
| [Container & Deployment Patterns](container_and_deployment_patterns/container_and_deployment_patterns.md) | 12-factor, Docker multi-stage, Kubernetes strategies, health probes, HPA, PDB | 20 | Advanced |
| [API Gateway Patterns](api_gateway_patterns/api_gateway_patterns.md) | Gateway responsibilities, BFF, Spring Cloud Gateway, Kong; `gateway_api_and_modern_proxies.md` | 31 | Advanced |
| [Service Mesh & Service Discovery](service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) | Istio/Envoy, mTLS, service discovery mechanisms, health probes; `ambient_mesh_and_workload_identity.md` | 33 | Advanced |
| [Distributed System Operational Patterns](distributed_system_operational_patterns/distributed_system_operational_patterns.md) | Bulkhead, sidecar, ACL, correlation ID, feature flags, graceful shutdown | 19 | Advanced |

---

## Case Studies — 13

| Case Study | Scenario | Key Concepts |
|------------|----------|-------------|
| [Design a Booking System](case_studies/design_booking_system/design_booking_system.md) | Seat reservation under concurrency | Optimistic locking, distributed lock, idempotency |
| [Design a Feed Service](case_studies/design_feed_service/design_feed_service.md) | Social feed at scale | Fan-out strategies, Redis sorted sets, cursor pagination |
| [Design a Payment Processor](case_studies/design_payment_processor/design_payment_processor.md) | Payment saga with rollback | Saga orchestration, outbox pattern, idempotency keys |
| [Design an Event-Driven Order System](case_studies/design_event_driven_order_system/design_event_driven_order_system.md) | Order lifecycle via Kafka | CQRS, Kafka EOS, transactional outbox, DLQ handling |
| [Design a Microservices Migration](case_studies/design_microservices_migration/design_microservices_migration.md) | Strangler fig from monolith | Decomposition steps, shared DB migration, traffic cutover |
| [Design an LLM Serving API](case_studies/design_llm_serving_api/design_llm_serving_api.md) | Token-streaming inference at scale | Continuous batching, GPU sizing from Little's Law, admission control |
| [Design a Webhook Delivery Service](case_studies/design_webhook_delivery_service/design_webhook_delivery_service.md) | At-least-once outbound delivery | Per-endpoint isolation, retry ladders, HMAC signing, SSRF defence |
| [Design a Rate Limiter Service](case_studies/design_rate_limiter_service/design_rate_limiter_service.md) | Shared limiter for many callers | Distributed token bucket, Redis Lua atomicity, cell-local vs global counters |
| [Design a Multi-Tenant SaaS Backend](case_studies/design_multi_tenant_saas_backend/design_multi_tenant_saas_backend.md) | Tenant isolation across tiers | Pooled/bridge/silo, shuffle sharding, per-tenant quotas and offboarding |
| [Design a Continuous Performance Platform](case_studies/design_continuous_performance_platform/design_continuous_performance_platform.md) | Regression detection in CI | Benchmark result stores, change-point detection, statistical bisect, canary analysis |
| [Design a Media Upload API](case_studies/design_media_upload_api/design_media_upload_api.md) | File attachments up to 5 GiB in a collaboration SaaS | Upload sessions, direct-to-store multipart, resume from store state, sniff-then-scan, quota reservation, orphan reconciliation |
| [Design a Search-Backed Catalog API](case_studies/design_search_backed_catalog_api/design_search_backed_catalog_api.md) | Marketplace listing search | Outbox to one ordered indexer, version-gated writes, alias-swap reindex, seller read-your-writes, click feedback |
| [Design a GDPR Erasure Pipeline](case_studies/design_gdpr_erasure_pipeline/design_gdpr_erasure_pipeline.md) | Erase one person across 12 data stores | Data map as code, identity resolution, durable orchestration, per-store strategies, crypto-shredding, evidence |

---

## Version Matrix

| Technology | Version | Key Changes |
|------------|---------|------------|
| Java | 25 (LTS) | Virtual threads unpinned under `synchronized` (JEP 491, JDK 24), scoped values final (JEP 506), compact source files |
| Spring Boot | 4.1+ | HTTP service client auto-configuration, API versioning properties, OpenTelemetry starter, Jackson 3 |
| Spring Framework | 7.0 | Jakarta EE 11 baseline, JSpecify null-safety, API versioning, `@Retryable`/`@ConcurrencyLimit` |
| Kafka | 4.4+ | KRaft-only (ZooKeeper removed in 4.0), KIP-848 consumer protocol, share groups (queues) GA, share-group dead-letter topic (KIP-1191) |
| RabbitMQ | 4.4+ | Khepri-only metadata store, quorum queues replace mirrored classic queues, `x-opt-delivery-time` delayed messages on quorum queues |
| Spring Cloud | 2025.1.x "Oakwood" | Built on Spring Framework 7 / Spring Boot 4; every project in the train is version 5.0.x |
| Resilience4j | 2.4+ | `resilience4j-spring-boot4` starter for the Boot 4 auto-configuration, virtual thread support |
| Micrometer | 1.17+ | Observation API, OTLP registry, exemplars |
| OpenTelemetry | 1.x | W3C TraceContext, OTLP protocol, Spring integration |

---

## Cross-Reference Map

| This Module | See Also |
|-------------|---------|
| Async & Concurrency Patterns | [java/concurrency](../java/concurrency/concurrency.md) |
| Connection Pooling Deep Dive | [java/jdbc_and_database](../java/jdbc_and_database/jdbc_and_database.md), [spring/spring_data_jpa](../spring/spring_data_jpa/spring_data_jpa.md) |
| Distributed Transactions | [spring/spring_transactions](../spring/spring_transactions/spring_transactions.md) |
| Kafka Deep Dive | [spring/spring_messaging](../spring/spring_messaging/spring_messaging.md) |
| Auth & Authorization Systems | [spring/spring_security_architecture](../spring/spring_security_architecture/spring_security_architecture.md), [spring/spring_security_jwt_oauth](../spring/spring_security_jwt_oauth/spring_security_jwt_oauth.md) |
| Caching Strategies Deep Dive | [spring/spring_caching](../spring/spring_caching/spring_caching.md) |
| Backend Testing Strategies | [spring/spring_testing](../spring/spring_testing/spring_testing.md) |
| Query Optimization | [spring/spring_data_jpa](../spring/spring_data_jpa/spring_data_jpa.md), [java/jdbc_and_database](../java/jdbc_and_database/jdbc_and_database.md) |
| Batch Processing & Scheduling | [spring/spring_batch](../spring/spring_batch/spring_batch.md), [spring/spring_events_and_scheduling](../spring/spring_events_and_scheduling/spring_events_and_scheduling.md) |
| Modular Monolith & Service Boundaries | [spring/spring_modulith](../spring/spring_modulith/spring_modulith.md) |
| Search Integration Patterns | [database/search_engines](../database/search_engines/search_engines.md), [database/elasticsearch_internals](../database/elasticsearch_internals/elasticsearch_internals.md) |
| Privacy Engineering & Data Lifecycle | [database/database_security_and_compliance](../database/database_security_and_compliance/database_security_and_compliance.md) |

---

## Key Production Numbers

Concrete numbers appear throughout modules. Quick reference:

| Topic | Number |
|-------|--------|
| TCP TIME_WAIT | 60s on Linux (hardcoded `TCP_TIMEWAIT_LEN`); 2*MSL = 240s per RFC 9293; tcp_tw_reuse=1 to recycle |
| HikariCP pool formula | (core_count * 2) + effective_spindle_count |
| Kafka linger.ms default | 5 ms; raise to 10-50 ms for throughput |
| Kafka batch.size default | 16384 bytes (16 KB) |
| Kafka max.poll.records | 500 |
| Kafka acks default | all, with idempotence on by default |
| Circuit breaker defaults | failureRateThreshold=50%, waitDurationInOpenState=60s, slidingWindowSize=100 |
| HTTP/2 max concurrent streams | No initial limit on SETTINGS_MAX_CONCURRENT_STREAMS; RFC 9113 recommends at least 100; nginx default 128 |
| gRPC max message size | 4 MB receive (default); unlimited send |
| Redis default max connections | 10,000 |
| k6 common API SLO | p99 < 200ms |
| Virtual thread stack | ~few KB vs platform thread ~1 MB |
| G1GC default pause target | 200ms |
| ZGC pause time | sub-1ms |
| BCrypt cost factor | 10–12 |
| HikariCP default pool size | 10 |
| Tomcat default threads | 200 |
