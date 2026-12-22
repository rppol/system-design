# Spring Section — CLAUDE.md

Section root: `src/main/java/com/rutik/systemdesign/spring/`
Global conventions (formatting, templates, Q&A rules): see root `CLAUDE.md`.

---

## Module List: 43 Modules

| Module Directory | Phase | Topic |
|-----------------|-------|-------|
| `ioc_container/` | 1 | BeanFactory vs ApplicationContext, refresh lifecycle, BeanDefinition, `BeanRegistrar` programmatic registration (Framework 7) |
| `bean_lifecycle/` | 1 | Full lifecycle sequence, scopes, BPP vs BFPP, prototype gotchas |
| `dependency_injection/` | 1 | Constructor/setter/field injection, @Primary, @Qualifier, ObjectProvider |
| `spring_configuration/` | 1 | @Configuration full vs lite mode, @Conditional, @Profile, @Import |
| `spring_proxies/` | 2 | JDK proxy vs CGLIB, self-invocation problem, proxyTargetClass, per-bean `@Proxyable` override (Framework 7) |
| `spring_aop/` | 2 | Pointcut expressions, advice types, @Around, AspectJ vs Spring AOP — sub-file: `pointcut_designators` |
| `spring_boot_autoconfiguration/` | 3 | @EnableAutoConfiguration, AutoConfiguration.imports, custom starters |
| `spring_boot_configuration/` | 3 | @ConfigurationProperties, relaxed binding, property source priority |
| `spring_boot_actuator/` | 3 | Health indicators, Micrometer, custom endpoints, K8s probes |
| `spring_mvc_architecture/` | 4 | DispatcherServlet pipeline, HandlerMapping, message converters |
| `request_handling/` | 4 | @RequestMapping, validation, @ControllerAdvice, ProblemDetail |
| `validation_and_error_handling/` | 4 | Bean Validation (JSR-380), @Valid/@Validated, validation groups, custom ConstraintValidator, ProblemDetail (RFC 9457) |
| `filters_and_interceptors/` | 4 | Filter vs HandlerInterceptor, OncePerRequestFilter, order |
| `spring_webflux/` | 4 | Mono/Flux, Netty event loop, backpressure, WebClient, R2DBC |
| `spring_http_clients/` | 4 | RestTemplate vs WebClient vs RestClient vs @HttpExchange, connection pooling, timeouts, error handling, MockRestServiceServer, `InetAddressFilter` SSRF guard (Boot 4.1) |
| `spring_hateoas_rest_maturity/` | 4 | Richardson Maturity Model L0-L3, Spring HATEOAS (EntityModel/CollectionModel/Link, WebMvcLinkBuilder, assemblers, affordances), HAL/HAL-FORMS, @HttpExchange/RestClient, ProblemDetail, API versioning |
| `spring_graphql/` | 4 | Schema-first @QueryMapping/@MutationMapping/@SubscriptionMapping/@SchemaMapping, @BatchMapping + DataLoader (N+1), subscriptions (WebSocket/SSE), cursor pagination, error handling |
| `spring_grpc/` | 4 | @GrpcService beans, server/channel autoconfig, Server/ClientInterceptor + ordering, @GrpcExceptionHandler Status mapping, deadlines/cancellation, 4 streaming modes, Security + Micrometer tracing, gRPC vs REST |
| `spring_data_jpa/` | 5 | JpaRepository, N+1, projections, locking, Specifications, sub-file: `hibernate_performance` |
| `spring_data_jdbc_and_jdbcclient/` | 5 | `JdbcClient`, `JdbcTemplate`, Spring Data JDBC aggregates, `AggregateReference`, `save()` semantics, upsert, when to drop JPA |
| `spring_data_nosql/` | 5 | Spring Data MongoDB (MongoTemplate, aggregation, transactions) + Redis (RedisTemplate, @RedisHash, pub/sub) + reactive repositories; NoSQL vs JPA |
| `database_migrations/` | 5 | Flyway (versioned/repeatable, checksums) + Liquibase (changesets, rollback), expand-contract zero-downtime, Boot integration, Testcontainers |
| `spring_transactions/` | 5 | Propagation, isolation, self-invocation, rollback rules |
| `spring_caching/` | 5 | @Cacheable, @CacheEvict, RedisCacheManager, stampede prevention |
| `spring_security_architecture/` | 6 | FilterChainProxy, AuthenticationManager, CSRF, method security, passkeys/WebAuthn, one-time-token login, factor-aware MFA, sub-file: `authorization_at_scale` |
| `spring_security_jwt_oauth/` | 6 | JWT, OAuth2 resource server, PKCE, refresh token rotation, DPoP sender-constrained tokens, OAuth 2.1 |
| `spring_session/` | 6 | SessionRepositoryFilter, Redis and JDBC backends (Boot 4.0 dropped Hazelcast and MongoDB support), serialization, session fixation (changeSessionId), concurrent-session control, cookie vs header id, WebSession, stateless-JWT vs stateful tradeoff |
| `spring_events_and_scheduling/` | 7 | ApplicationEventPublisher, @EventListener, @TransactionalEventListener, @Scheduled/@Async, ShedLock |
| `spring_concurrency_and_context_propagation/` | 7 | `TaskExecutor` types, `@Async` executor resolution, virtual threads against HikariCP limits, `@ConcurrencyLimit`, `SecurityContext`, MDC and Observation propagation |
| `spring_cloud_config/` | 7 | Config Server, @RefreshScope, Spring Cloud Bus, Vault |
| `spring_cloud_patterns/` | 7 | Gateway, Resilience4j, Feign, Eureka, Micrometer Tracing, Framework 7 core `@Retryable`/`@ConcurrencyLimit` — sub-file: `gateway_server_webmvc` |
| `spring_messaging/` | 7 | Kafka, RabbitMQ, Spring Cloud Stream, @Async, WebSocket, sub-file: `spring_kafka` |
| `spring_websocket_stomp/` | 7 | WebSocket handshake, STOMP over WebSocket, simple vs external broker relay, SockJS, per-user destinations, scaling/sticky sessions |
| `spring_batch/` | 7 | Job/Step/chunk model, ItemReader/Processor/Writer, @StepScope/@JobScope, JobOperator, JobRepository, ChunkOrientedStep, skip/retry, partitioning (Batch 6) |
| `spring_integration/` | 7 | EIP: message channels, channel adapters/gateways, router/splitter/aggregator/transformer/filter, Java DSL; contrast with spring_messaging (Kafka/Rabbit) |
| `spring_modulith/` | 7 | Modular monolith: @ApplicationModule, ArchUnit verification, @ApplicationModuleListener, event publication registry, @ApplicationModuleTest, Documenter, `@ModuleSlicing` (Modulith 2.1+) |
| `spring_ai/` | 7 | ChatClient fluent API, prompt templates, structured output, VectorStore + RAG advisors, @Tool function calling, model routing via beans; MCP server/client (since Spring AI 2.0) |
| `spring_testing/` | 8 | @SpringBootTest, test slices, MockMvc, @MockitoBean, @ServiceConnection, RestTestClient, Testcontainers |
| `spring_performance/` | 8 | HikariCP tuning, lazy init, CDS, JDK AOT cache (Leyden), CRaC, GraalVM native, virtual threads |
| `observability_and_tracing/` | 8 | Micrometer Observation API, Micrometer Tracing + OTLP, W3C traceparent, structured logging, exemplars |
| `spring_native_graalvm/` | 8 | AOT processing, reachability metadata (reflection/resource/proxy hints), build-time vs runtime init, tracing agent, startup/memory vs peak-throughput tradeoff; contrasted against the JDK AOT cache (Boot 4.1 / GraalVM for JDK 25) |
| `spring_boot_containers_and_kubernetes/` | 8 | Layered jars, `build-image`, AOT cache in the image, heap in a container, graceful shutdown, Spring Cloud Kubernetes, Eureka |
| `spring_boot_4_migration/` | 8 | Boot 3.5 to 4.x: modular starters, package relocations to `org.springframework.boot.<technology>`, Jackson 3, JSpecify null-safety, `@MockitoBean`, OpenRewrite recipes, the Spring Cloud compatibility question, sub-file: `support_timelines_and_cve_response` |

**Deep-dive sub-files: 8 total** (group under parent module's game topic; NO separate `STUDY_ORDER` entry):
- `spring_aop/pointcut_designators.md` — every pointcut designator, `javap`-backed proxy analysis, benchmarked matching cost.
- `spring_cloud_patterns/gateway_server_webmvc.md` — the servlet Gateway flavour: route DSL, filter signature, threading model with virtual threads.
- `spring_webflux/rsocket_reactive_messaging.md` — RSocket 4 interaction models, protocol-level backpressure (`REQUEST_N`), `@MessageMapping`/`RSocketRequester`, RSocket vs gRPC/WebSocket.
- `request_handling/i18n_and_localization.md` — `MessageSource`, `LocaleResolver`/`LocaleChangeInterceptor`, `LocaleContextHolder`, locale-aware validation + number/date formatting.
- `spring_data_jpa/hibernate_performance.md`: JDBC batching, persistence-context size, second-level cache, `open-in-view`, statement counting in tests.
- `spring_messaging/spring_kafka.md`: owns the Spring Kafka listener container. Concurrency, error handlers, transactions, batch listeners, share consumers.
- `spring_security_architecture/authorization_at_scale.md`: owns `AuthorizationManager` composition, method-security cost, ABAC and ReBAC through a policy engine.
- `spring_boot_4_migration/support_timelines_and_cve_response.md`: owns support end dates, the SBOM actuator endpoint and the CVE runbook.

---

## Learning Paths (Full + Senior + Principal)

`README.md` documents the **Full Path** (all 43 modules and 51 module files, the
"8-Phase Learning Path") plus two curated tiers. The tiers nest (owner rule, 2026-12-07).
**Senior** (31 modules, 34 files) is everything a senior engineer needs for interviews and
production: wire it, debug the proxy that did not proxy, find the slow call in a trace.
**Principal** (38 modules, 44 files) is every Senior file plus the judgment material: which
abstraction at what cost, what failure modes, what migration, what you tell a team *not* to
do. So every file tagged `senior` in the block also carries `principal`. Principal adds
`spring_modulith`, `spring_hateoas_rest_maturity`, `spring_session`, `spring_cloud_config`,
`spring_ai`, `spring_native_graalvm`, `spring_boot_4_migration` and the sub-files
`gateway_server_webmvc.md`, `authorization_at_scale.md` and
`support_timelines_and_cve_response.md`. Full alone adds `spring_graphql`,
`spring_grpc`, `spring_data_nosql`, `spring_websocket_stomp`,
`spring_integration` and the i18n and RSocket sub-files. Membership is declared ONCE per section, in the
`<!-- study-paths -->` block in this section's `README.md`, naming every module, every file it owns, and the tiers each file takes
— which is also the only way to curate **deep-dive sub-files**, since they have no
`STUDY_ORDER` entry of their own. Listing a tier joins it, omitting the tier opts out,
and the module page (`<module>.md`) must always be listed. Order is never declared — it comes from
`STUDY_ORDER.spring` in `game/app.js`, so a tier is an ordered subset by construction.
**There is no path array in `app.js` to edit**: `extract.py` walks the markers and emits
the gitignored `questions/paths.json`, which the game fetches at boot. The tier tables in
`README.md` sit between `<!-- study-path-table <tier> -->` markers and are **generated** —
regenerate with `python3 game/extract.py --write-paths`; a hand-edited or stale block
fails `extract.py --strict` and the Pages deploy. Case studies are tiered in the same README
block under `case_studies` (8 senior / 13 principal of the 13, nested the same way),
driving the Level filter on the game's Case Studies tab. The Case Studies track ORDER comes
from the link order of the "Full Learning Path" in `case_studies/case_studies.md`, which
runs in dependency order. A row there that links a later case study pulls that study up to
its own position, so link only to earlier rows. The README also carries a Knowledge-Question Map
and a 6-week Study Plan over the Senior Path (prose; no path impact).

---

## Planned / Missing Topics

No topic is open. The 2026-12-07 structure review found the gaps that the rows dated
2026-12-22 closed. Build a new item only on explicit request, and follow the adding guide
below.

| Topic | Priority | Note |
|-------|----------|------|
| `spring_data_jdbc_and_jdbcclient/` | DONE (2026-12-22) | Built as `spring_data_jdbc_and_jdbcclient/` |
| `spring_concurrency_and_context_propagation/` | DONE (2026-12-22) | Built as `spring_concurrency_and_context_propagation/` |
| Case study `design_modulith_to_microservices_extraction.md` | DONE (2026-12-22) | Built as `case_studies/design_modulith_to_microservices_extraction.md` |
| Case study `design_boot4_fleet_upgrade.md` | DONE (2026-12-22) | Built as `case_studies/design_boot4_fleet_upgrade.md` |
| `spring_messaging/spring_kafka.md` sub-file | DONE (2026-12-22) | Built as `spring_messaging/spring_kafka.md` |
| `spring_data_jpa/hibernate_performance.md` sub-file | DONE (2026-12-22) | Built as `spring_data_jpa/hibernate_performance.md` |
| `spring_boot_containers_and_kubernetes/` | DONE (2026-12-22) | Built as `spring_boot_containers_and_kubernetes/` |
| `spring_security_architecture/authorization_at_scale.md` sub-file | DONE (2026-12-22) | Built as `spring_security_architecture/authorization_at_scale.md` |
| Case study `design_rag_service_spring_ai.md` | DONE (2026-12-22) | Built as `case_studies/design_rag_service_spring_ai.md` |
| `spring_boot_4_migration/support_timelines_and_cve_response.md` sub-file | DONE (2026-12-22) | Built as `spring_boot_4_migration/support_timelines_and_cve_response.md` |
| Spring Data non-JPA (MongoDB/Redis/reactive repositories) | DONE (2026-07-07) | Built as `spring_data_nosql/` |
| Database migrations (Flyway/Liquibase) as a module | DONE (2026-07-07) | Built as `database_migrations/` |
| Spring WebSocket/STOMP as a module | DONE (2026-07-07) | Built as `spring_websocket_stomp/` |
| HTTP clients deep-dive (RestClient/WebClient/`@HttpExchange`) | DONE (2026-07-07) | Built as `spring_http_clients/` |

---

## Case Studies: 13 Total

`case_studies/` directory, flat `<name>.md` files. All use the 11-section principal template.

| File | Primary Pattern |
|------|----------------|
| `design_multitenant_api.md` | Schema-per-tenant, RLS, datasource routing |
| `design_event_driven_microservice.md` | Kafka + outbox + Saga orchestration |
| `design_api_gateway.md` | Spring Cloud Gateway, filter chain, rate limiting |
| `design_batch_pipeline.md` | Spring Batch, chunk model, partitioned steps |
| `design_distributed_caching.md` | Redis cluster, stampede prevention, L1/L2 |
| `design_distributed_rate_limiter_spring.md` | Redis Lua, sliding window, token bucket |
| `design_oauth2_authorization_server.md` | Spring Authorization Server, PKCE, token introspection |
| `design_idempotent_payment_api.md` | Idempotency keys, saga, outbox, exactly-once |
| `design_realtime_notification_service.md` | WebSocket, SSE, Redis pub/sub, fan-out |
| `design_mcp_tool_platform.md` | Spring AI MCP servers, tool catalogue design, tool authorization |
| `design_modulith_to_microservices_extraction.md` | Event registry to Kafka, strangler routes, logical replication, write fence |
| `design_rag_service_spring_ai.md` | Spring AI RAG service: pgvector + RLS, advisors, model routing, token budget, fallback |
| `design_boot4_fleet_upgrade.md` | Boot 3.5 to 4.2 across 180 services: BOM, OpenRewrite, Jackson 3 wire format, waves |

Learning-path index: `case_studies/case_studies.md` (mandatory; update with every new case study).

---

## Cross-Cutting Shared Primitives — 4 Files

`case_studies/cross_cutting/` — all use the 14-section template:

| File | When Relevant |
|------|--------------|
| `otel_observability_for_spring.md` | Any case study with observability requirements |
| `resilience4j_patterns.md` | Any case study with circuit breaker, retry, or bulkhead |
| `testcontainers_and_test_strategy.md` | Any case study with integration tests |
| `zero_downtime_deploys_and_config.md` | Any case study with deployment or config management |

---

## Cross-Reference Map

| Spring Module | See Also (other sections) |
|--------------|--------------------------|
| `spring_data_jpa/` | `../../database/sql_query_optimization/` — EXPLAIN ANALYZE, N+1 at DB level; `../../database/indexing_deep_dive/` — index selection |
| `spring_caching/` | `../../database/database_caching_patterns/` — cache-aside, stampede theory; `../../database/key_value_stores/` — Redis internals |
| `spring_transactions/` | `../../database/concurrency_control_and_locking/` — MVCC, gap locks; `../../database/consistency_models_and_consensus/` — distributed consistency |
| `spring_messaging/` | `../../backend/kafka_deep_dive/` — Kafka EOS, Schema Registry; `../../backend/event_driven_fundamentals/` — choreography vs orchestration |
| `spring_webflux/` | `../../java/reactive_programming/` — Project Reactor internals (Flux/Mono, Schedulers, backpressure); `../../java/structured_concurrency_and_loom/` — virtual-thread alternative to reactive |
| `spring_security_jwt_oauth/` | `../../backend/auth_and_authorization_systems/` — OAuth2 flows, OIDC, token revocation |
| `spring_events_and_scheduling/` | `../../lld/behavioral/observer/` — Observer pattern theory behind ApplicationEvent |
| `spring_proxies/` | `../../lld/structural/proxy/` — Proxy pattern theory (virtual/protection/remote) |
| `spring_batch/` | `../../lld/behavioral/template_method/` — Template Method pattern theory |
| `filters_and_interceptors/` | `../../lld/behavioral/chain_of_responsibility/` — Chain of Responsibility theory |
| `spring_aop/` | `../../lld/structural/proxy/` — AOP proxy mechanics rooted in Proxy pattern |
| `spring_ai/` | `../../llm/advanced_rag/` — RAG retrieval/rerank theory behind QuestionAnswerAdvisor; `../../llm/agentic_frameworks/` — tool/function calling and agent loops; `../../llm/embeddings_and_similarity_search/` — vector store internals |
| `spring_native_graalvm/` | `../../java/annotation_processing/` — compile-time codegen, the same build-time philosophy as AOT; `../../java/jvm_internals/` — JIT vs AOT tradeoffs |
| `spring_integration/` | `../../backend/event_driven_fundamentals/` — EIP and choreography vs orchestration; `../../java/microservices_patterns/` — outbox/saga durability theme shared with the aggregator |
| `spring_modulith/` | `../../lld/solid_principles/` — dependency inversion/separation Modulith enforces mechanically; `../../java/microservices_patterns/` — transactional-outbox mirrored by the event publication registry |
| `spring_graphql/` | `../../backend/graphql/` — GraphQL architecture (federation, schema design, query cost); `../../backend/rest_api_design/` — REST vs GraphQL tradeoffs |
| `dependency_injection/` | `../../lld/solid_principles/` — Dependency Inversion Principle; `../../lld/creational/factory_method/` — BeanFactory as Factory Method |
| `bean_lifecycle/` | `../../lld/creational/singleton/` — Singleton scope theory |
| `spring_hateoas_rest_maturity/` | `../../backend/rest_api_design/` — REST maturity, versioning; `../../hld/api_design/` — API design at scale; `request_handling/` — content negotiation |
| `spring_grpc/` | `../../java/grpc_protobuf/` — Protobuf wire format, stubs, RPC modes (pure-Java depth); `../../backend/grpc_and_protobuf/` — LB/mesh; `observability_and_tracing/` — trace propagation |
| `spring_session/` | `spring_security_architecture/` — filter chain, session fixation; `spring_security_jwt_oauth/` — stateless alternative; `../../backend/auth_and_authorization_systems/`; `../../database/key_value_stores/` — Redis backend |
| `spring_data_jdbc_and_jdbcclient/` | `../../java/jdbc_and_database/`: raw JDBC and driver batches; `../../database/sql_query_optimization/`: plans and keyset pagination |
| `spring_concurrency_and_context_propagation/` | `../../java/structured_concurrency_and_loom/`: carriers, pinning, scoped values; `../../database/connection_pool_management/`: pool sizing |
| `spring_boot_containers_and_kubernetes/` | `../../backend/container_and_deployment_patterns/`: Dockerfiles in general; `../../devops/kubernetes_networking/`: how a Service reaches a pod |

---

## Spring Version Tags

When covering a Spring feature, always note the version:
- **Spring Boot 3.0 / Spring Framework 6.0** — `jakarta.*` namespace, `AutoConfiguration.imports`, `WebSecurityConfigurerAdapter` removed, lambda DSL required, JDK 17 baseline
- **Spring Boot 3.1+** — Testcontainers support out-of-the-box, service connections
- **Spring Boot 3.2+** — Virtual threads GA (`spring.threads.virtual.enabled=true`), `RestClient`, `@HttpExchange` interface clients
- **Spring Boot 3.3+** — CDS support, service connection improvements
- **Spring Boot 3.4+** — Structured logging (`ecs`/`gelf`/`logstash`), `spring.http.client.factory`, actuator access levels (`read-only`/`unrestricted`/`none`)
- **Spring Boot 3.5+** — `@ServletRegistration`/`@FilterRegistration`, `env:` property imports, `WebClient` config properties, client-side SSL for service connections
- **Spring Boot 4.0 / Spring Framework 7.0** — Jakarta EE 11 baseline (Servlet 6.1, Tomcat 11, JPA 3.2, Hibernate 7), JSpecify null-safety, first-class API versioning, `@Retryable`/`@ConcurrencyLimit`, `BeanRegistrar`, Jackson 3, Undertow support removed, `HttpHeaders` no longer a `MultiValueMap`
- **Spring Boot 4.1** — HTTP service client auto-configuration, `spring.mvc.apiversion.*` / `spring.webflux.apiversion.*`, `spring-boot-starter-opentelemetry`, native gRPC auto-configuration, Micrometer context propagation to `@Async` on the auto-configured executor when `spring.task.execution.propagate-context=true` (a custom executor needs a `ContextPropagatingTaskDecorator`), Gradle 9; runs on Java 17–26 (JDK 25 recommended). Ships Spring Framework 7.0.8, Spring Security 7.1.0, Spring Session 4.1.0, Spring Integration 7.1.0, Micrometer 1.17 / Tracing 1.7, Spring Data BOM 2026.0.0
- **Spring Boot 4.2 / Spring Framework 7.1 (current, GA 2026-11-19)**: ships Spring Security 7.2, Spring Integration 7.2, Spring Kafka 4.2 (kafka-clients 4.4.0), Spring Batch 6.1, Spring Modulith 2.2, Spring AI 2.1, Micrometer 1.18 and HikariCP 7.1. `RestTemplate` is deprecated for removal since Framework 7.1, so new code uses `RestClient`. A line that says a feature arrived in 4.1 stays as written
- **Spring Cloud versions by train, and the train supports a range of Boot generations.** The 2026.0 "Paddington" train supports Spring Boot **4.2.x** (2026.0.0 GA 2026-11-20, 2026.0.1 on 2026-12-18, train modules at 5.1). The 2025.1 "Oakwood" train supports **4.0.x and 4.1.x**, the latter from **2025.1.2** onward. The source is the generations API, `https://api.spring.io/projects/spring-cloud/generations`; the `spring-cloud-release` wiki table and the table on the Spring Cloud project page both lag. `spring-cloud-dependencies` manages no Boot or Framework artifact, so the Boot parent or BOM alone sets the Boot version and the import order of the two does not matter. A Boot version outside the train's range compiles, then the Spring Cloud compatibility verifier stops startup

## Q&A Minimums (Spring-specific)

- **All modules: 15+ Q&As** (absolute floor)
- **Interview-critical modules (20+ required):** `spring_data_jpa`, `spring_transactions`, `spring_security_architecture`, `spring_aop`
- **Deep modules (18+ required):** `spring_security_jwt_oauth`, `spring_webflux`, `spring_caching`, `spring_cloud_patterns`, `spring_proxies`
- Order Q&As by interview frequency: self-invocation/proxy traps first, then propagation/isolation mechanics, then edge cases last

## Adding a New Spring Module

1. Create `<module_name>/<module_name>.md` — 14-section template
2. Meet the Q&A minimum for the module's depth level. Author a `**Short:**` line under
   each question (15–220 chars, no fence) — that line IS the MCQ option. Without one
   `extract.py` derives the option from the answer's first sentence and trims it at a
   clause boundary past 220 chars; nothing is dropped, but a long or fence-opening
   first sentence ships as a mangled option.
3. Add a row to the module table in `README.md` (the Spring master index)
4. Place it in the correct phase in the phase diagram
5. Add cross-references in the Cross-Reference Map in `README.md`
6. Update root `README.md` Phase table under the Spring section
7. Update `spring/CLAUDE.md` module table (this file)
8. **REQUIRED for the game:** add the new module id (`spring/<module_name>`) to
   `STUDY_ORDER.spring` in `game/app.js` at its phase position — a module missing
   from that array sorts to the end and fails `--strict`. (A new **sub-file**
   `<module>/<name>.md` needs no `STUDY_ORDER` entry; it groups under its parent
   module's topic and its Q&As merge into that module's bank — but if a tier should
   carry it, list its filename under the parent module in `README.md`'s
   `<!-- study-paths -->` block with its tiers, which is the only place a sub-file is addressable.)
9. Add the module and EVERY file it owns to the `<!-- study-paths -->` block in
   this section's `README.md`, tagging each file with the tiers it belongs to (`-` for
   Full path only; the module page must carry every tier the module is in; a file tagged `senior` also carries `principal`). **Do NOT put
   a block in the module page — content files hold only content.** Then run
   `python3 game/extract.py --write-paths` to regenerate the README's tier tables.
   Put the module stanza under the `@id  Label` area header that fits its topic.
10. **Re-run `python3 game/extract.py`** to regenerate the question bank.

---

## Diagrams — Appeal-First (Mermaid preferred)

**Owner policy (2026-07-02), supersedes the old ASCII-only rule.** Section 5
(Architecture Diagrams) and any hard-to-picture concept should use the most
visually appealing renderable form that conveys the info accurately. In practice
the **Mermaid family is preferred** — `sequenceDiagram` for actor chains
(`@Transactional` proxy, DispatcherServlet request path, OAuth2/JWT flows, 2PC),
`flowchart` for pipelines (FilterChainProxy, auto-configuration import selection,
gateway filter chain), `stateDiagram-v2` for lifecycles (bean lifecycle,
persistence-context entity states, circuit-breaker), `xychart-beta` for magnitude
comparisons. Run `/mermaid-diagrams` before authoring or converting any diagram —
it has the One-Dark `classDef` palette, supported types, and gotchas.

**Reader contract:** Mermaid renders in the game reader (v11, pitch-black
surface). Colour **every** flowchart node with the One-Dark `classDef` — the reader
auto-tints only the nodes you leave unstyled (authored colours are always respected,
so it degrades per node, never a flat-grey bail), but its order-based hues are
arbitrary, so hand-colour all nodes for semantic consistency. Never set a light
background inside a diagram.

**Keep ASCII only** for shapes Mermaid cannot draw — the `README.md` 8-Phase
learning-path layout map, the `case_studies/case_studies.md` dependency-map trees, the
transaction-propagation REQUIRED/REQUIRES_NEW/NESTED timeline, the N+1
annotated-log, constraint grids, and alignment-critical layout maps. Validate
those with the `/visual-intuition-diagrams` skill's `diagram_tools.py check`
(ASCII only, no tabs/emojis, widest line ≤ 100 cols, caption every diagram). Full
policy in root `CLAUDE.md` → "Mermaid Diagrams" and "Visual Intuition Diagrams".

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
