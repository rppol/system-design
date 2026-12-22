# Spring Case Studies — Learning Path

End-to-end case studies covering senior Spring engineer and backend system design interview scenarios. All of them use the 11-section principal template (requirements → scale → architecture → deep dives → design decisions → real world → tools → playbook → pitfalls → capacity → interview). Four cross-cutting shared-primitive files in `cross_cutting/` cover operational patterns referenced by multiple case studies.

---

## Quick Start

If you have time for three case studies before an interview, read these:

1. **[API Gateway](design_api_gateway.md)** — covers routing, rate limiting, auth delegation, circuit breaking, and observability at the gateway layer; the most broadly applicable Spring Cloud architecture question.
2. **[Event-Driven Microservice](design_event_driven_microservice.md)** — covers Kafka producer/consumer, transactional outbox, idempotent consumption, and choreography-based saga compensation; asked at virtually every company using microservices.
3. **[Idempotent Payment API](design_idempotent_payment_api.md)** — covers exactly-once semantics, an idempotency-key table in PostgreSQL, advisory locks, and the outbox as an alternative to 2PC; the canonical fintech design question.

---

## Full Learning Path

Studies are grouped by primary engineering concern, not product category. The groups run in dependency order: each study comes after the studies it builds on (see the Dependency Map). The game's Case Studies track uses this order.

### Group 1: Caching and Data Integrity

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Distributed Caching](design_distributed_caching.md) | Cache consistency, stampede prevention | Spring Cache abstraction, `RedisCacheManager`, cache-aside vs write-through, `@Cacheable(sync=true)` and its per-JVM limits, per-entry TTL jitter, multi-tier L1+L2 topology with Redis Pub/Sub invalidation |
| [Idempotent Payment API](design_idempotent_payment_api.md) | Exactly-once semantics, distributed locks | Idempotency-key table keyed on (client_id, key), request-body hashing to catch key reuse, PostgreSQL `pg_advisory_xact_lock`, transactional outbox to Kafka, provider-side idempotency keys |

### Group 2: Security and Identity

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [OAuth2 Authorization Server](design_oauth2_authorization_server.md) | OAuth2 / OIDC issuer, token lifecycle | Spring Authorization Server setup, PKCE flow, refresh token rotation, opaque vs JWT tokens, client credentials and authorization_code flows side by side |

### Group 3: API Layer and Gateway

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [API Gateway](design_api_gateway.md) | Request routing, cross-cutting concerns | Spring Cloud Gateway predicates and filters, Resilience4j circuit breakers, JWT validation at the edge, dynamic routes from a database-backed `RouteDefinitionRepository` reloaded by `RefreshRoutesEvent` |
| [Distributed Rate Limiter](design_distributed_rate_limiter_spring.md) | Token bucket, Redis sliding window | Lua scripting for atomic Redis operations, leaky-bucket vs sliding-window comparison, per-tenant and per-endpoint limits, Resilience4j RateLimiter integration |
| [Multi-Tenant API](design_multitenant_api.md) | Tenant isolation, schema-per-tenant | TenantContext via ThreadLocal, Hibernate `MultiTenantConnectionProvider` switching `search_path`, `AbstractRoutingDataSource` for per-tier pools, JWT claim extraction, RLS compared as the cheaper alternative, per-tenant `AuthenticationManagerResolver` |

### Group 4: Messaging and Events

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Event-Driven Microservice](design_event_driven_microservice.md) | Transactional outbox, saga | Spring Kafka producer/consumer, outbox table drained by a `@Scheduled` poller using `FOR UPDATE SKIP LOCKED`, choreography saga with compensating events, `@RetryableTopic` + DLT handling, idempotent consumers |
| [Real-Time Notification Service](design_realtime_notification_service.md) | Fan-out, WebSocket at scale | Raw `TextWebSocketHandler` with a per-pod session registry (STOMP contrasted, not used), Kafka as the durable source, Redis ZSET for replay-on-reconnect, Redis Pub/Sub per user for cross-pod routing, backpressure via `ConcurrentWebSocketSessionDecorator` |
| [Modulith to Microservices Extraction](design_modulith_to_microservices_extraction.md) | Moving one module and its data out of a live monolith | Event registry to Kafka, shadow consumer, weighted gateway routes, logical replication, write fence, listener drain before deletion |

### Group 5: Batch Processing

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Batch Pipeline](design_batch_pipeline.md) | Chunk-oriented processing, partitioning | Spring Batch Job/Step/chunk model, local `TaskExecutor` partitioning across 8 threads (remote partitioning explicitly out of scope), skip/retry policies, JobRepository on PostgreSQL, restart via stable identifying job parameters |

### Group 6: AI and Tool Platforms

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Multi-Tenant RAG Service](design_rag_service_spring_ai.md) | Tenant-safe retrieval, token cost control | Explicit tenant in the advisor context plus PostgreSQL RLS, stream advisors for no-evidence, routing, budget and fallback, SSE streaming, retrieval gate and judged answers in CI |
| [MCP Tool Platform](design_mcp_tool_platform.md) | Model-facing tool APIs, OAuth 2.1 resource server | `@McpTool`/`@McpResource`/`@McpPrompt` on ordinary beans, scope-filtered `tools/list`, RFC 8693 token exchange instead of passthrough, progressive disclosure for large catalogues, handle-based state. |

### Group 7: Fleet Migration

| Study | Primary Concern | What It Teaches |
|---|---|---|
| [Boot 4 Fleet Upgrade](design_boot4_fleet_upgrade.md) | Running one breaking upgrade across 180 services | Dependency ceiling, order against other BOMs such as `libraries-bom`, OpenRewrite pinning, golden JSON for Jackson 3, auto-configuration snapshot, wave halt rules |

---

## Cross-Cutting / Shared Primitives

These files in `cross_cutting/` cover infrastructure patterns used across multiple case studies. Consume each file just before (or alongside) the case studies that rely most heavily on it.

| File | Best Read With | What It Covers |
|---|---|---|
| [OTel Observability for Spring](cross_cutting/otel_observability_for_spring.md) | API Gateway, Event-Driven Microservice, Batch Pipeline, Modulith Extraction | Micrometer Observation API, OTel SDK auto-instrumentation, W3C traceparent propagation across Kafka and HTTP, structured logging with trace correlation |
| [Resilience4j Patterns](cross_cutting/resilience4j_patterns.md) | API Gateway, Distributed Rate Limiter, Multi-Tenant RAG Service | Circuit breaker state machine, bulkhead (semaphore + thread pool), retry with exponential backoff, TimeLimiter, combining decorators correctly |
| [Testcontainers and Test Strategy](cross_cutting/testcontainers_and_test_strategy.md) | All case studies (read early); its database-role setup matters for the RLS tests in Multi-Tenant RAG Service | `@SpringBootTest` vs slice strategy, `@ServiceConnection` wiring for Postgres/Redis/Kafka, WireMock for external HTTP, container reuse and its CI caveat |
| [Zero-Downtime Deploys and Config](cross_cutting/zero_downtime_deploys_and_config.md) | Multi-Tenant API, Idempotent Payment API, Batch Pipeline, Modulith Extraction, Boot 4 Fleet Upgrade | Rolling deploy with schema migration sequencing, @RefreshScope + Spring Cloud Config Bus, feature flags via environment properties, graceful shutdown drain |

---

## Dependency Map

Read from top to bottom; an arrow means "the lower study builds on patterns introduced above."

```
design_distributed_caching
    |
    +---> design_idempotent_payment_api  (Redis patterns: atomic check-and-set, locks)
    |
    +---> design_realtime_notification_service
                                         (Redis pub/sub for WebSocket fan-out)

design_oauth2_authorization_server
    |
    +---> design_api_gateway             (JWT validation delegated to auth server)
    |         |
    |         +---> design_distributed_rate_limiter_spring
    |                                    (rate limiting embedded at gateway layer)
    |
    +---> design_multitenant_api         (tenant identity encoded in JWT claims)
    |         |
    |         +---> design_rag_service_spring_ai
    |                                    (tenant isolation and RLS applied to retrieval)
    |
    +---> design_mcp_tool_platform       (OAuth 2.1 resource server, RFC 8693 token exchange)

design_event_driven_microservice
    |
    +---> design_realtime_notification_service
                                         (Kafka topic as fan-out source for push notifications)
    |
    +---> design_modulith_to_microservices_extraction
                                         (outbox and idempotent consumers; also needs the
                                         routes from design_api_gateway)

design_batch_pipeline                    (standalone; no direct upstream dependency)

design_boot4_fleet_upgrade               (standalone; no direct upstream dependency)
```

---

## Interview Prep Shortcuts

| "Design X" interview question | Best case study to read |
|---|---|
| Design an API gateway for microservices | [API Gateway](design_api_gateway.md) |
| Design a rate limiter / throttling service | [Distributed Rate Limiter](design_distributed_rate_limiter_spring.md) |
| Design a multi-tenant SaaS platform | [Multi-Tenant API](design_multitenant_api.md) |
| Design an OAuth2 / SSO authorization server | [OAuth2 Authorization Server](design_oauth2_authorization_server.md) |
| Design a payment processing API (idempotency) | [Idempotent Payment API](design_idempotent_payment_api.md) |
| Design a distributed caching layer | [Distributed Caching](design_distributed_caching.md) |
| Design an event-driven order processing system | [Event-Driven Microservice](design_event_driven_microservice.md) |
| Design a real-time notification / push system | [Real-Time Notification Service](design_realtime_notification_service.md) |
| Design a data pipeline / ETL batch system | [Batch Pipeline](design_batch_pipeline.md) |
| How do you handle exactly-once delivery in Kafka? | [Event-Driven Microservice](design_event_driven_microservice.md) |
| How do you prevent cache stampede under load? | [Distributed Caching](design_distributed_caching.md) |
| How do you prevent double-charge in payments? | [Idempotent Payment API](design_idempotent_payment_api.md) |
| How do you isolate tenants in a shared database? | [Multi-Tenant API](design_multitenant_api.md) |
| How do you implement circuit breaking in Spring? | [API Gateway](design_api_gateway.md) + [Resilience4j Patterns](cross_cutting/resilience4j_patterns.md) |
| Design an MCP server / internal tool platform for LLM agents | [MCP Tool Platform](design_mcp_tool_platform.md) |
| How do you stop a service forwarding a caller's token downstream? | [MCP Tool Platform](design_mcp_tool_platform.md) |
| Split a service out of a monolith, or move its data without downtime | [Modulith to Microservices Extraction](design_modulith_to_microservices_extraction.md) |
| Upgrade a framework across hundreds of services | [Boot 4 Fleet Upgrade](design_boot4_fleet_upgrade.md) |
| Design a RAG service / document Q&A over tenant data | [Multi-Tenant RAG Service](design_rag_service_spring_ai.md) |
| How do you cap LLM spend per tenant? | [Multi-Tenant RAG Service](design_rag_service_spring_ai.md) |

---

## Build Manifest

| File | Template | Q&As | Status |
|---|---|---|---|
| [design_multitenant_api.md](design_multitenant_api.md) | 11-section principal | 10 | DONE |
| [design_event_driven_microservice.md](design_event_driven_microservice.md) | 11-section principal | 10 | DONE |
| [design_api_gateway.md](design_api_gateway.md) | 11-section principal | 10 | DONE |
| [design_batch_pipeline.md](design_batch_pipeline.md) | 11-section principal | 10 | DONE |
| [design_distributed_caching.md](design_distributed_caching.md) | 11-section principal | 10 | DONE |
| [design_distributed_rate_limiter_spring.md](design_distributed_rate_limiter_spring.md) | 11-section principal | 10 | DONE |
| [design_oauth2_authorization_server.md](design_oauth2_authorization_server.md) | 11-section principal | 10 | DONE |
| [design_idempotent_payment_api.md](design_idempotent_payment_api.md) | 11-section principal | 10 | DONE |
| [design_realtime_notification_service.md](design_realtime_notification_service.md) | 11-section principal | 10 | DONE |
| [design_mcp_tool_platform.md](design_mcp_tool_platform.md) | 11-section principal | 10 | DONE |
| [design_modulith_to_microservices_extraction.md](design_modulith_to_microservices_extraction.md) | 11-section principal | 12 | DONE |
| [design_rag_service_spring_ai.md](design_rag_service_spring_ai.md) | 11-section principal | 12 | DONE |
| [design_boot4_fleet_upgrade.md](design_boot4_fleet_upgrade.md) | 11-section principal | 13 | DONE |
| [cross_cutting/otel_observability_for_spring.md](cross_cutting/otel_observability_for_spring.md) | 14-section module | 10 | DONE |
| [cross_cutting/resilience4j_patterns.md](cross_cutting/resilience4j_patterns.md) | 14-section module | 10 | DONE |
| [cross_cutting/testcontainers_and_test_strategy.md](cross_cutting/testcontainers_and_test_strategy.md) | 14-section module | 10 | DONE |
| [cross_cutting/zero_downtime_deploys_and_config.md](cross_cutting/zero_downtime_deploys_and_config.md) | 14-section module | 12 | DONE |
