# Spring Framework — Senior Engineer & Interview Prep Guide

A comprehensive, one-stop reference for mastering **Spring Framework internals**, Spring Boot auto-configuration, Spring Security, Spring Data, Spring Cloud, and production-grade patterns — targeting senior engineers and interview preparation.

---

## 1. Section Overview

Spring Framework is the most widely deployed Java application framework in enterprise software. Senior engineers are expected to understand not just the API surface but the underlying mechanics: how the IoC container resolves dependencies, how proxies implement AOP and transactions, how Spring Boot conditions drive auto-configuration, and how Spring Security's filter chain protects endpoints.

This section covers:
- IoC container internals (BeanFactory, ApplicationContext, bean scopes, lifecycle)
- Proxy mechanisms (JDK dynamic proxies, CGLIB, interface vs. class proxies)
- AOP (AspectJ pointcuts, advice types, proxy self-invocation limitations)
- Spring Boot auto-configuration, conditional annotations, custom starters, Actuator
- Spring MVC request lifecycle, DispatcherServlet, handler mappings, argument resolvers
- Spring WebFlux (reactive stack, Project Reactor, Netty event loop)
- Spring Data JPA (repositories, query derivation, N+1, custom queries)
- Spring Transactions (propagation, isolation, proxy limitations, distributed transactions)
- Spring Security (filter chain, authentication manager, authorization, JWT/OAuth2)
- Spring Cloud (config server, service discovery, circuit breakers, gateway)
- Spring Messaging (Kafka/RabbitMQ integration, message converters)
- Testing (MockMvc, WebTestClient, Testcontainers, slice tests)
- Performance tuning (connection pool sizing, caching, virtual threads)

---

## 2. Module Table

| # | Module Directory | Phase | Difficulty | Key Topics |
|---|-----------------|-------|------------|------------|
| 1 | [ioc_container](ioc_container/ioc_container.md) | 1 - Core Container | Intermediate | BeanFactory vs. ApplicationContext, bean scopes, component scan, bean post-processors |
| 2 | [bean_lifecycle](bean_lifecycle/bean_lifecycle.md) | 1 - Core Container | Intermediate | Instantiation, populate properties, BeanPostProcessor, init/destroy, @PostConstruct |
| 3 | [dependency_injection](dependency_injection/dependency_injection.md) | 1 - Core Container | Beginner | Constructor vs. field vs. setter injection, circular deps, @Qualifier, @Primary |
| 4 | [spring_configuration](spring_configuration/spring_configuration.md) | 1 - Core Container | Beginner | @Configuration, @Bean, @ComponentScan, @PropertySource, @Profile, @Conditional |
| 5 | [spring_proxies](spring_proxies/spring_proxies.md) | 2 - Proxies & AOP | Advanced | JDK dynamic proxy, CGLIB, proxyTargetClass, self-invocation bypass, proxy order |
| 6 | [spring_aop](spring_aop/spring_aop.md) | 2 - Proxies & AOP | Advanced | Pointcut expressions, advice types, AspectJ weaving, @Around, proxy limitations, with 1 deep-dive sub-file ([pointcut designators](spring_aop/pointcut_designators.md)) |
| 7 | [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) | 3 - Spring Boot | Intermediate | @EnableAutoConfiguration, AutoConfiguration.imports, @Conditional* |
| 8 | [spring_boot_configuration](spring_boot_configuration/spring_boot_configuration.md) | 3 - Spring Boot | Beginner | @ConfigurationProperties, relaxed binding, config server, secrets management |
| 9 | [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md) | 3 - Spring Boot | Intermediate | Health indicators, metrics (Micrometer), custom endpoints, security, Prometheus |
| 10 | [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md) | 4 - Spring Web | Intermediate | DispatcherServlet, HandlerMapping, HandlerAdapter, ViewResolver, message converters |
| 11 | [request_handling](request_handling/request_handling.md) | 4 - Spring Web | Intermediate | @RequestMapping, argument resolvers, @ControllerAdvice, exception handling, with 1 deep-dive sub-file ([i18n and localization](request_handling/i18n_and_localization.md)) |
| 12 | [validation_and_error_handling](validation_and_error_handling/validation_and_error_handling.md) | 4 - Spring Web | Intermediate | Jakarta Validation 3.1, @Valid/@Validated, custom ConstraintValidator, ProblemDetail (RFC 9457) |
| 13 | [filters_and_interceptors](filters_and_interceptors/filters_and_interceptors.md) | 4 - Spring Web | Intermediate | Servlet Filter vs. HandlerInterceptor, Filter order, OncePerRequestFilter |
| 14 | [spring_webflux](spring_webflux/spring_webflux.md) | 4 - Spring Web | Advanced | Reactor, Mono/Flux, Netty, RouterFunction, backpressure, WebClient, with 1 deep-dive sub-file ([RSocket](spring_webflux/rsocket_reactive_messaging.md)) |
| 15 | [spring_http_clients](spring_http_clients/spring_http_clients.md) | 4 - Spring Web | Intermediate | RestClient vs WebClient vs @HttpExchange, `@ImportHttpServices` groups, connection pooling, timeouts, error handling, MockRestServiceServer |
| 16 | [spring_hateoas_rest_maturity](spring_hateoas_rest_maturity/spring_hateoas_rest_maturity.md) | 4 - Spring Web | Advanced | Richardson Maturity Model L0-L3, Spring HATEOAS (EntityModel/Link/assemblers), HAL/HAL-FORMS, @HttpExchange/RestClient, ProblemDetail |
| 17 | [spring_graphql](spring_graphql/spring_graphql.md) | 4 - Spring Web | Advanced | Schema-first @QueryMapping/@MutationMapping/@SchemaMapping, @BatchMapping/DataLoader (N+1), subscriptions, cursor pagination, error handling |
| 18 | [spring_grpc](spring_grpc/spring_grpc.md) | 4 - Spring Web | Advanced | @GrpcService beans, server/channel autoconfig, Server/ClientInterceptor, Status↔exception mapping, deadlines, streaming, security + tracing |
| 19 | [spring_data_jpa](spring_data_jpa/spring_data_jpa.md) | 5 - Data & Transactions | Intermediate | JpaRepository, query derivation, JPQL, native queries, projections, N+1 problem, with 1 deep-dive sub-file ([hibernate performance](spring_data_jpa/hibernate_performance.md)) |
| 20 | [spring_data_jdbc_and_jdbcclient](spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) | 5 - Data & Transactions | Advanced | JdbcClient, JdbcTemplate, aggregates, AggregateReference, save() semantics, upsert, when to drop JPA |
| 21 | [spring_data_nosql](spring_data_nosql/spring_data_nosql.md) | 5 - Data & Transactions | Intermediate | Spring Data MongoDB (MongoTemplate, aggregation, transactions) + Redis (RedisTemplate, @RedisHash, pub/sub) + reactive repositories; NoSQL vs JPA |
| 22 | [database_migrations](database_migrations/database_migrations.md) | 5 - Data & Transactions | Intermediate | Flyway (versioned/repeatable, checksums) + Liquibase (changesets, rollback), expand-contract zero-downtime, Boot integration, Testcontainers |
| 23 | [spring_transactions](spring_transactions/spring_transactions.md) | 5 - Data & Transactions | Advanced | Propagation, isolation, @Transactional internals, proxy limits, distributed TX |
| 24 | [spring_caching](spring_caching/spring_caching.md) | 5 - Data & Transactions | Intermediate | @Cacheable, @CacheEvict, CacheManager, Redis integration, cache stampede |
| 25 | [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) | 6 - Security | Advanced | SecurityFilterChain, AuthenticationManager, SecurityContext, CSRF, CORS, passkeys/WebAuthn, one-time-token login, factor-aware MFA, with 1 deep-dive sub-file ([authorization at scale](spring_security_architecture/authorization_at_scale.md)) |
| 26 | [spring_security_jwt_oauth](spring_security_jwt_oauth/spring_security_jwt_oauth.md) | 6 - Security | Advanced | JWT validation, OAuth2 resource server, PKCE, DPoP, OAuth 2.1, Spring Authorization Server |
| 27 | [spring_session](spring_session/spring_session.md) | 6 - Security | Advanced | SessionRepositoryFilter, Redis and JDBC backends (Boot 4.0 dropped Hazelcast/MongoDB), session fixation, concurrent-session control, WebSession, JWT vs stateful tradeoff |
| 28 | [spring_events_and_scheduling](spring_events_and_scheduling/spring_events_and_scheduling.md) | 7 - Cloud & Messaging | Intermediate | ApplicationEventPublisher, @EventListener, @TransactionalEventListener, @Scheduled, ShedLock |
| 29 | [spring_concurrency_and_context_propagation](spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md) | 7 - Cloud & Messaging | Advanced | TaskExecutor, @Async resolution, virtual threads and HikariCP, @ConcurrencyLimit, SecurityContext, MDC and Observation propagation |
| 30 | [spring_cloud_config](spring_cloud_config/spring_cloud_config.md) | 7 - Cloud & Messaging | Intermediate | Config server, refresh scope, Vault integration, config encryption |
| 31 | [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) | 7 - Cloud & Messaging | Advanced | Eureka, Resilience4j, Spring Cloud Gateway, load balancer, circuit breaker, with 1 deep-dive sub-file ([gateway server webmvc](spring_cloud_patterns/gateway_server_webmvc.md)) |
| 32 | [spring_messaging](spring_messaging/spring_messaging.md) | 7 - Cloud & Messaging | Intermediate | @KafkaListener, @RabbitListener, message converters, DLQ, idempotency, with 1 deep-dive sub-file ([Spring Kafka](spring_messaging/spring_kafka.md)) |
| 33 | [spring_websocket_stomp](spring_websocket_stomp/spring_websocket_stomp.md) | 7 - Cloud & Messaging | Advanced | WebSocket handshake, STOMP over WebSocket, simple vs external broker relay, SockJS, per-user destinations, scaling |
| 34 | [spring_batch](spring_batch/spring_batch.md) | 7 - Cloud & Messaging | Advanced | Job/Step/chunk model, ItemReader/Processor/Writer, @StepScope, JobOperator, JobRepository, ChunkOrientedStep, partitioning, skip/retry (Batch 6) |
| 35 | [spring_integration](spring_integration/spring_integration.md) | 7 - Cloud & Messaging | Advanced | EIP: channels, adapters/gateways, router/splitter/aggregator/transformer, Java DSL; contrast with spring_messaging |
| 36 | [spring_modulith](spring_modulith/spring_modulith.md) | 7 - Cloud & Messaging | Advanced | Modular monolith: @ApplicationModule, ArchUnit verification, @ApplicationModuleListener, event publication registry, module tests, docs |
| 37 | [spring_ai](spring_ai/spring_ai.md) | 7 - Cloud & Messaging | Advanced | ChatClient fluent API, prompt templates, structured output, VectorStore + RAG advisors, ToolCallingAdvisor, MCP server/client, model routing via beans (Spring AI 2.x) |
| 38 | [spring_testing](spring_testing/spring_testing.md) | 8 - Testing & Production | Intermediate | @SpringBootTest, @WebMvcTest, MockMvc, WebTestClient, Testcontainers, slice tests |
| 39 | [spring_performance](spring_performance/spring_performance.md) | 8 - Testing & Production | Advanced | Startup time, lazy init, CDS, JDK AOT cache (Leyden), CRaC, virtual threads, GraalVM native, connection pools |
| 40 | [observability_and_tracing](observability_and_tracing/observability_and_tracing.md) | 8 - Testing & Production | Advanced | Micrometer Observation API, Micrometer Tracing + OTLP, W3C traceparent, structured logging, exemplars |
| 41 | [spring_native_graalvm](spring_native_graalvm/spring_native_graalvm.md) | 8 - Testing & Production | Advanced | AOT processing, reachability metadata/hints, build-time vs runtime init, tracing agent, startup/memory vs peak-throughput tradeoff |
| 42 | [spring_boot_containers_and_kubernetes](spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md) | 8 - Testing & Production | Advanced | Layered jars, build-image, AOT cache in the image, heap in a container, graceful shutdown, Spring Cloud Kubernetes, Eureka |
| 43 | [spring_boot_4_migration](spring_boot_4_migration/spring_boot_4_migration.md) | 8 - Testing & Production | Advanced | Boot 3.5 to 4.x: modular starters, package relocations to `org.springframework.boot.<technology>`, Jackson 3, JSpecify null-safety, `@MockitoBean`, OpenRewrite recipes, Spring Cloud compatibility, with 1 deep-dive sub-file ([support timelines and CVE response](spring_boot_4_migration/support_timelines_and_cve_response.md)) |

**Deep-dive sub-files: 8 total** (group under their parent module's game topic; no separate `STUDY_ORDER` entry): [spring_aop/pointcut_designators.md](spring_aop/pointcut_designators.md): every pointcut designator, `javap`-backed proxy analysis, benchmarked matching cost; [spring_cloud_patterns/gateway_server_webmvc.md](spring_cloud_patterns/gateway_server_webmvc.md): the servlet Gateway flavour's route DSL, filter signature and threading model; [spring_webflux/rsocket_reactive_messaging.md](spring_webflux/rsocket_reactive_messaging.md): RSocket 4 interaction models, protocol-level backpressure, `@MessageMapping`/`RSocketRequester`; [request_handling/i18n_and_localization.md](request_handling/i18n_and_localization.md): `MessageSource`, `LocaleResolver`/`LocaleChangeInterceptor`, locale-aware formatting; [spring_data_jpa/hibernate_performance.md](spring_data_jpa/hibernate_performance.md): JDBC batching, persistence-context size, second-level cache, `open-in-view`, statement counting in tests; [spring_messaging/spring_kafka.md](spring_messaging/spring_kafka.md): the listener container, `DefaultErrorHandler` against `@RetryableTopic`, transactions, batch listeners, share consumers; [spring_security_architecture/authorization_at_scale.md](spring_security_architecture/authorization_at_scale.md): `AuthorizationManager` composition, method-security cost, external policy engines; [spring_boot_4_migration/support_timelines_and_cve_response.md](spring_boot_4_migration/support_timelines_and_cve_response.md): support end dates, the SBOM endpoint, the CVE runbook.

---

## 3. 8-Phase Learning Path

```
Phase 1: Core Container
+----------------------------------+
| ioc_container                    |
| bean_lifecycle                   |
| dependency_injection             |
| spring_configuration             |
+----------------+-----------------+
                 |
                 v
Phase 2: Proxies & AOP
+----------------------------------+
| spring_proxies                   |
| spring_aop                       |
+----------------+-----------------+
                 |
        +--------+---------+
        |                  |
        v                  v
Phase 3:              Phase 4:
Spring Boot           Spring Web
+----------------+    +-------------------------------+
| autoconfig     |    | spring_mvc_architecture       |
| configuration  |    | request_handling              |
| actuator       |    | validation_and_error_handling |
+-------+--------+    | filters_and_interceptors      |
        |             | spring_webflux                |
        |             | spring_http_clients           |
        |             | spring_hateoas_rest_maturity  |
        |             | spring_graphql                |
        |             | spring_grpc                   |
        |             +---------------+---------------+
        |                             |
        +--------------+--------------+
                       |
                       v
Phase 5: Spring Data & Transactions
+----------------------------------+
| spring_data_jpa                  |
| spring_data_jdbc_and_jdbcclient  |
| spring_data_nosql                |
| database_migrations              |
| spring_transactions              |
| spring_caching                   |
+----------------+-----------------+
                 |
                 v
Phase 6: Spring Security
+----------------------------------+
| spring_security_architecture     |
| spring_security_jwt_oauth        |
| spring_session                   |
+----------------+-----------------+
                 |
                 v
Phase 7: Spring Cloud & Messaging
+----------------------------------+
| spring_events_and_scheduling     |
| spring_concurrency_and_context   |
| spring_cloud_config              |
| spring_cloud_patterns            |
| spring_messaging                 |
| spring_websocket_stomp           |
| spring_batch                     |
| spring_integration               |
| spring_modulith                  |
| spring_ai                        |
+----------------+-----------------+
                 |
                 v
Phase 8: Testing & Production
+----------------------------------+
| spring_testing                   |
| spring_performance               |
| observability_and_tracing        |
| spring_native_graalvm            |
| spring_boot_containers_and_k8s   |
| spring_boot_4_migration          |
+----------------------------------+
```

The 43 modules in eight phases, in `STUDY_ORDER` order. Phases 3 and 4 both need only Phases 1 and 2, so you can read them in parallel.

Dependencies to note:
- Phase 2 (Proxies & AOP) must come before Phase 5 (Transactions) and Phase 6 (Security), both of which rely on proxy mechanics.
- Phase 3 (Boot) and Phase 4 (Web) can be studied in parallel after Phase 1.
- Phase 7 (Cloud) assumes Phase 5 knowledge (transactions, caching in distributed systems).
- `spring_concurrency_and_context_propagation` needs the `SecurityContext` from Phase 6 and the connection-hold rules from `spring_transactions`.
- `spring_boot_containers_and_kubernetes` builds on the startup options in `spring_performance` and `spring_native_graalvm`.
- Phase 7 opens with in-process events, because `spring_integration` and `spring_modulith` build on `@EventListener` and `@TransactionalEventListener`.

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
@core  Core container and AOP
ioc_container
  ioc_container.md  senior, principal
bean_lifecycle
  bean_lifecycle.md  senior, principal
dependency_injection
  dependency_injection.md  senior, principal
spring_configuration
  spring_configuration.md  senior, principal
spring_proxies
  spring_proxies.md  senior, principal
spring_aop
  spring_aop.md            senior, principal
  pointcut_designators.md  senior, principal
@boot  Spring Boot
spring_boot_autoconfiguration
  spring_boot_autoconfiguration.md  senior, principal
spring_boot_configuration
  spring_boot_configuration.md  senior, principal
spring_boot_actuator
  spring_boot_actuator.md  senior, principal
spring_modulith
  spring_modulith.md  principal
@web  Web
spring_mvc_architecture
  spring_mvc_architecture.md  senior, principal
request_handling
  request_handling.md       senior, principal
  i18n_and_localization.md  -
validation_and_error_handling
  validation_and_error_handling.md  senior, principal
filters_and_interceptors
  filters_and_interceptors.md  senior, principal
spring_webflux
  spring_webflux.md              senior, principal
  rsocket_reactive_messaging.md  -
spring_http_clients
  spring_http_clients.md  senior, principal
spring_hateoas_rest_maturity
  spring_hateoas_rest_maturity.md  principal
spring_graphql
  spring_graphql.md  -
spring_grpc
  spring_grpc.md  -
@data  Data and transactions
spring_data_jpa
  spring_data_jpa.md  senior, principal
  hibernate_performance.md  senior, principal
spring_data_jdbc_and_jdbcclient
  spring_data_jdbc_and_jdbcclient.md  senior, principal
spring_data_nosql
  spring_data_nosql.md  -
database_migrations
  database_migrations.md  senior, principal
spring_transactions
  spring_transactions.md  senior, principal
spring_caching
  spring_caching.md  senior, principal
@security  Security
spring_security_architecture
  spring_security_architecture.md  senior, principal
  authorization_at_scale.md        principal
spring_security_jwt_oauth
  spring_security_jwt_oauth.md  senior, principal
spring_session
  spring_session.md  principal
@integration  Cloud and messaging
spring_events_and_scheduling
  spring_events_and_scheduling.md  senior, principal
spring_concurrency_and_context_propagation
  spring_concurrency_and_context_propagation.md  senior, principal
spring_cloud_config
  spring_cloud_config.md  principal
spring_cloud_patterns
  spring_cloud_patterns.md  senior, principal
  gateway_server_webmvc.md  principal
spring_messaging
  spring_messaging.md  senior, principal
  spring_kafka.md      senior, principal
spring_websocket_stomp
  spring_websocket_stomp.md  -
spring_batch
  spring_batch.md  senior, principal
spring_integration
  spring_integration.md  -
spring_ai
  spring_ai.md  principal
@operations  Testing and production
spring_testing
  spring_testing.md  senior, principal
spring_performance
  spring_performance.md  senior, principal
observability_and_tracing
  observability_and_tracing.md  senior, principal
spring_native_graalvm
  spring_native_graalvm.md  principal
spring_boot_containers_and_kubernetes
  spring_boot_containers_and_kubernetes.md  senior, principal
spring_boot_4_migration
  spring_boot_4_migration.md  principal
  support_timelines_and_cve_response.md  principal
case_studies
  design_distributed_caching.md              senior, principal @data
  design_idempotent_payment_api.md           senior, principal @data
  design_oauth2_authorization_server.md      senior, principal @security
  design_api_gateway.md                      senior, principal @web,integration
  design_distributed_rate_limiter_spring.md  senior, principal
  design_event_driven_microservice.md        senior, principal @integration
  design_realtime_notification_service.md    senior, principal @integration
  design_modulith_to_microservices_extraction.md  principal @boot,integration
  design_batch_pipeline.md                   senior, principal @integration
  design_multitenant_api.md                  principal
  design_rag_service_spring_ai.md            principal @integration
  design_mcp_tool_platform.md                principal @integration
  design_boot4_fleet_upgrade.md              principal @operations
-->
## Learning Paths

The section has 43 modules, 8 deep-dive sub-files and 13 case studies. The browser learning game's **Study** view offers three paths through it as a **Full / Senior / Principal** toggle (Full is the default). The paths nest. Principal holds every Senior file, and Full holds every file.

### Full Path (43 modules)

Every file in the section, from the container basics to the principal material, in the order of the [8-Phase Learning Path](#3-8-phase-learning-path). Use it for complete coverage. It adds the files no interview tier needs: GraphQL, gRPC, Spring Data NoSQL, WebSocket and STOMP, Integration (EIP), and the i18n and RSocket deep dives.

<!-- study-path-table senior -->
### Senior Path (31 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [ioc_container](ioc_container/ioc_container.md) | module page only |
| 2 | [bean_lifecycle](bean_lifecycle/bean_lifecycle.md) | module page only |
| 3 | [dependency_injection](dependency_injection/dependency_injection.md) | module page only |
| 4 | [spring_configuration](spring_configuration/spring_configuration.md) | module page only |
| 5 | [spring_proxies](spring_proxies/spring_proxies.md) | module page only |
| 6 | [spring_aop](spring_aop/spring_aop.md) | 2 files |
| 7 | [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) | module page only |
| 8 | [spring_boot_configuration](spring_boot_configuration/spring_boot_configuration.md) | module page only |
| 9 | [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md) | module page only |
| 10 | [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md) | module page only |
| 11 | [request_handling](request_handling/request_handling.md) | module page only |
| 12 | [validation_and_error_handling](validation_and_error_handling/validation_and_error_handling.md) | module page only |
| 13 | [filters_and_interceptors](filters_and_interceptors/filters_and_interceptors.md) | module page only |
| 14 | [spring_webflux](spring_webflux/spring_webflux.md) | module page only |
| 15 | [spring_http_clients](spring_http_clients/spring_http_clients.md) | module page only |
| 19 | [spring_data_jpa](spring_data_jpa/spring_data_jpa.md) | 2 files |
| 20 | [spring_data_jdbc_and_jdbcclient](spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) | module page only |
| 22 | [database_migrations](database_migrations/database_migrations.md) | module page only |
| 23 | [spring_transactions](spring_transactions/spring_transactions.md) | module page only |
| 24 | [spring_caching](spring_caching/spring_caching.md) | module page only |
| 25 | [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) | module page only |
| 26 | [spring_security_jwt_oauth](spring_security_jwt_oauth/spring_security_jwt_oauth.md) | module page only |
| 28 | [spring_events_and_scheduling](spring_events_and_scheduling/spring_events_and_scheduling.md) | module page only |
| 29 | [spring_concurrency_and_context_propagation](spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md) | module page only |
| 31 | [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) | module page only |
| 32 | [spring_messaging](spring_messaging/spring_messaging.md) | 2 files |
| 34 | [spring_batch](spring_batch/spring_batch.md) | module page only |
| 38 | [spring_testing](spring_testing/spring_testing.md) | module page only |
| 39 | [spring_performance](spring_performance/spring_performance.md) | module page only |
| 40 | [observability_and_tracing](observability_and_tracing/observability_and_tracing.md) | module page only |
| 42 | [spring_boot_containers_and_kubernetes](spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md) | module page only |

**Not in this path** (12 of 43): `spring_hateoas_rest_maturity`, `spring_graphql`, `spring_grpc`, `spring_data_nosql`, `spring_session`, `spring_cloud_config`, `spring_websocket_stomp`, `spring_integration`, `spring_modulith`, `spring_ai`, `spring_native_graalvm`, `spring_boot_4_migration`
<!-- /study-path-table -->

Everything a senior engineer needs for a Spring interview and for production work: the container internals, the proxy mechanics behind `@Transactional` and `@Cacheable`, the MVC request pipeline, the data and security stack, and the tools to debug a service at 3am. It is the Full Path in the same order, with the narrow modules removed.

| Phase | Why it is in the Senior Path |
|-------|------------------------------|
| Core Container | ApplicationContext refresh, bean scopes, circular deps + the three-level cache, `@Configuration` full-vs-lite, the standard openers |
| Proxies & AOP | JDK vs CGLIB and the self-invocation trap that silently disables `@Transactional`/`@Cacheable` — a near-universal gotcha |
| Spring Boot | `@EnableAutoConfiguration`/`AutoConfiguration.imports`/`@Conditional`, health probes and Micrometer metrics |
| Spring Web | DispatcherServlet pipeline, Filter vs Interceptor, Mono/Flux + backpressure, `@ControllerAdvice`/ProblemDetail |
| Data & Transactions | N+1 and fetch strategies, propagation/isolation/rollback rules, cache stampede, Flyway expand-contract migrations that ship with every schema change, Hibernate batching and statement counts, and `JdbcClient` or Spring Data JDBC where JPA does not fit |
| Security | SecurityFilterChain, authN vs authZ, JWT validation, OAuth2 resource server, PKCE |
| Cloud & Messaging | `@TransactionalEventListener` and `@Scheduled` with ShedLock, executors and the context that must cross threads, Gateway + Resilience4j circuit breakers, Kafka `@KafkaListener` with idempotency and DLQ, Spring Batch chunk restart and `@StepScope` |
| Testing & Production | `@SpringBootTest` vs slice tests, `@MockitoBean`, MockMvc, Testcontainers, HikariCP and virtual-thread tuning, Micrometer traces and metrics to find a slow call, and container images that start fast and stop without failed requests |

<!-- study-path-table principal -->
### Principal Path (38 modules)

| # | Module | Files |
|---|--------|-------|
| 1 | [ioc_container](ioc_container/ioc_container.md) | module page only |
| 2 | [bean_lifecycle](bean_lifecycle/bean_lifecycle.md) | module page only |
| 3 | [dependency_injection](dependency_injection/dependency_injection.md) | module page only |
| 4 | [spring_configuration](spring_configuration/spring_configuration.md) | module page only |
| 5 | [spring_proxies](spring_proxies/spring_proxies.md) | module page only |
| 6 | [spring_aop](spring_aop/spring_aop.md) | 2 files |
| 7 | [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) | module page only |
| 8 | [spring_boot_configuration](spring_boot_configuration/spring_boot_configuration.md) | module page only |
| 9 | [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md) | module page only |
| 10 | [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md) | module page only |
| 11 | [request_handling](request_handling/request_handling.md) | module page only |
| 12 | [validation_and_error_handling](validation_and_error_handling/validation_and_error_handling.md) | module page only |
| 13 | [filters_and_interceptors](filters_and_interceptors/filters_and_interceptors.md) | module page only |
| 14 | [spring_webflux](spring_webflux/spring_webflux.md) | module page only |
| 15 | [spring_http_clients](spring_http_clients/spring_http_clients.md) | module page only |
| 16 | [spring_hateoas_rest_maturity](spring_hateoas_rest_maturity/spring_hateoas_rest_maturity.md) | module page only |
| 19 | [spring_data_jpa](spring_data_jpa/spring_data_jpa.md) | 2 files |
| 20 | [spring_data_jdbc_and_jdbcclient](spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) | module page only |
| 22 | [database_migrations](database_migrations/database_migrations.md) | module page only |
| 23 | [spring_transactions](spring_transactions/spring_transactions.md) | module page only |
| 24 | [spring_caching](spring_caching/spring_caching.md) | module page only |
| 25 | [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) | 2 files |
| 26 | [spring_security_jwt_oauth](spring_security_jwt_oauth/spring_security_jwt_oauth.md) | module page only |
| 27 | [spring_session](spring_session/spring_session.md) | module page only |
| 28 | [spring_events_and_scheduling](spring_events_and_scheduling/spring_events_and_scheduling.md) | module page only |
| 29 | [spring_concurrency_and_context_propagation](spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md) | module page only |
| 30 | [spring_cloud_config](spring_cloud_config/spring_cloud_config.md) | module page only |
| 31 | [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) | 2 files |
| 32 | [spring_messaging](spring_messaging/spring_messaging.md) | 2 files |
| 34 | [spring_batch](spring_batch/spring_batch.md) | module page only |
| 36 | [spring_modulith](spring_modulith/spring_modulith.md) | module page only |
| 37 | [spring_ai](spring_ai/spring_ai.md) | module page only |
| 38 | [spring_testing](spring_testing/spring_testing.md) | module page only |
| 39 | [spring_performance](spring_performance/spring_performance.md) | module page only |
| 40 | [observability_and_tracing](observability_and_tracing/observability_and_tracing.md) | module page only |
| 41 | [spring_native_graalvm](spring_native_graalvm/spring_native_graalvm.md) | module page only |
| 42 | [spring_boot_containers_and_kubernetes](spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md) | module page only |
| 43 | [spring_boot_4_migration](spring_boot_4_migration/spring_boot_4_migration.md) | 2 files |

**Not in this path** (5 of 43): `spring_graphql`, `spring_grpc`, `spring_data_nosql`, `spring_websocket_stomp`, `spring_integration`
<!-- /study-path-table -->

The Senior Path plus the judgment material a principal engineer needs: which abstraction at what cost, how a service is migrated and rolled back safely, and which framework features to tell a team not to use. The additions are Spring Modulith (module boundaries in one deployable), HATEOAS and REST maturity, Spring Session against stateless JWT, Cloud Config and its refresh failure modes, the servlet Gateway flavour against the reactive one, Spring AI model routing and MCP tool authorization, native image against the JDK AOT cache, the Boot 3.5 to 4.x migration, the support dates and CVE response that drive it, and authorization rules that live in an external policy engine.

---

## Knowledge-Question Map

The highest-frequency Spring *knowledge* questions mapped to the file that answers them. For *system design* ("design X") questions, use [case_studies/case_studies.md](case_studies/case_studies.md).

| Interview question | Where the answer lives |
|--------------------|------------------------|
| Why does an internal `@Transactional`/`@Cacheable` call silently do nothing? | [Spring Proxies](spring_proxies/spring_proxies.md), [Spring Transactions](spring_transactions/spring_transactions.md) |
| JDK dynamic proxy vs CGLIB — when does Spring use each? | [Spring Proxies](spring_proxies/spring_proxies.md) |
| Walk through the bean lifecycle; BeanPostProcessor vs BeanFactoryPostProcessor. | [Bean Lifecycle](bean_lifecycle/bean_lifecycle.md) |
| How does Spring resolve a circular dependency? When does it fail? | [Dependency Injection](dependency_injection/dependency_injection.md) |
| `@Transactional` propagation — REQUIRED vs REQUIRES_NEW vs NESTED. | [Spring Transactions](spring_transactions/spring_transactions.md) |
| Which exceptions roll back a transaction by default, and why? | [Spring Transactions](spring_transactions/spring_transactions.md) |
| Diagnose and fix N+1 in Spring Data JPA. | [Spring Data JPA](spring_data_jpa/spring_data_jpa.md) |
| How does `@EnableAutoConfiguration` actually work? | [Boot Autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) |
| Trace a request through the DispatcherServlet. | [Spring MVC Architecture](spring_mvc_architecture/spring_mvc_architecture.md) |
| Servlet Filter vs HandlerInterceptor — ordering and use cases. | [Filters & Interceptors](filters_and_interceptors/filters_and_interceptors.md) |
| Centralized exception handling with `@ControllerAdvice` and ProblemDetail. | [Request Handling](request_handling/request_handling.md), [Validation & Error Handling](validation_and_error_handling/validation_and_error_handling.md) |
| Explain the SecurityFilterChain; authentication vs authorization. | [Security Architecture](spring_security_architecture/spring_security_architecture.md) |
| How do you validate a JWT? OAuth2 resource server and PKCE. | [JWT & OAuth2](spring_security_jwt_oauth/spring_security_jwt_oauth.md) |
| WebFlux Mono/Flux and backpressure — when reactive vs MVC + virtual threads? | [Spring WebFlux](spring_webflux/spring_webflux.md) |
| `@Cacheable` and preventing cache stampede. | [Spring Caching](spring_caching/spring_caching.md) |
| Bean scopes — the prototype-in-singleton injection trap. | [Bean Lifecycle](bean_lifecycle/bean_lifecycle.md), [IoC Container](ioc_container/ioc_container.md) |
| `@Configuration` full vs lite mode — what is `@Bean` method interception? | [Spring Configuration](spring_configuration/spring_configuration.md) |
| `@SpringBootTest` vs slice tests; `@MockitoBean`; Testcontainers. | [Spring Testing](spring_testing/spring_testing.md) |
| Resilience4j circuit breaker + retry in Spring Cloud. | [Spring Cloud Patterns](spring_cloud_patterns/spring_cloud_patterns.md) |
| `@KafkaListener` — idempotency, manual ack, and DLQ. | [Spring Messaging](spring_messaging/spring_messaging.md) |
| Does a failed record block its Kafka partition? `DefaultErrorHandler` or `@RetryableTopic`? | [Spring Kafka](spring_messaging/spring_kafka.md) |
| Why does `saveAll()` still send one INSERT for each row? | [Hibernate Performance](spring_data_jpa/hibernate_performance.md) |
| When do you choose `JdbcClient` or Spring Data JDBC over JPA? | [Spring Data JDBC and JdbcClient](spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) |
| Why is the user or the trace ID missing in an `@Async` method? | [Concurrency and Context Propagation](spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md) |
| Why do requests fail during a rolling deployment with graceful shutdown on? | [Containers and Kubernetes](spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md) |

---

## Study Plan

A 6-week plan over the Senior Path. It covers every Senior module and all 8 Senior case studies. Case studies live in [case_studies/](case_studies/case_studies.md) and rehearse the "design X" format. The Principal Path adds its 7 modules, 3 sub-files ([servlet Gateway](spring_cloud_patterns/gateway_server_webmvc.md), [authorization at scale](spring_security_architecture/authorization_at_scale.md), [support timelines and CVE response](spring_boot_4_migration/support_timelines_and_cve_response.md)), and 5 case studies ([Modulith Extraction](case_studies/design_modulith_to_microservices_extraction.md), [Multi-Tenant API](case_studies/design_multitenant_api.md), [Multi-Tenant RAG Service](case_studies/design_rag_service_spring_ai.md), [MCP Tool Platform](case_studies/design_mcp_tool_platform.md), [Boot 4 Fleet Upgrade](case_studies/design_boot4_fleet_upgrade.md)) on top of this plan.

| Week | Focus | Modules | Case study |
|------|-------|---------|------------|
| 1 | Core Container + AOP | IoC Container, Bean Lifecycle, Dependency Injection, Spring Configuration, Spring Proxies, Spring AOP | None |
| 2 | Boot + Web | Boot Autoconfiguration, Boot Configuration, Boot Actuator, Spring MVC Architecture, Request Handling, Validation & Error Handling, Filters & Interceptors | [API Gateway](case_studies/design_api_gateway.md), [Distributed Rate Limiter](case_studies/design_distributed_rate_limiter_spring.md) |
| 3 | Data + Transactions | Spring Data JPA (with Hibernate Performance), Spring Data JDBC and JdbcClient, Database Migrations, Spring Transactions, Spring Caching | [Distributed Caching](case_studies/design_distributed_caching.md) |
| 4 | Security + Reactive | Security Architecture, JWT & OAuth2, Spring WebFlux, HTTP Clients | [OAuth2 Authorization Server](case_studies/design_oauth2_authorization_server.md) |
| 5 | Cloud + Messaging | Spring Events & Scheduling, Concurrency and Context Propagation, Spring Cloud Patterns, Spring Messaging (with Spring Kafka), Spring Batch | [Event-Driven Microservice](case_studies/design_event_driven_microservice.md), [Real-Time Notification Service](case_studies/design_realtime_notification_service.md), [Batch Pipeline](case_studies/design_batch_pipeline.md) |
| 6 | Testing + Production + drills | Spring Testing, Spring Performance, Observability & Tracing, Containers and Kubernetes | [Idempotent Payment API](case_studies/design_idempotent_payment_api.md) |

---

## 4. Spring Version Matrix

The current generation is **Spring Framework 7.1 / Spring Boot 4.2** (Boot 4.2.0, GA 2026-11-19, ships Framework 7.1.0 and Spring Security 7.2). Spring Framework 6.2 / Boot 3.5 is the final 6th-generation line and is what most existing codebases still run, so the matrix contrasts the two.

| Feature | Spring 6.2 / Boot 3.5 | Spring 7.1 / Boot 4.2 (current) |
|---------|----------------------|----------------------------------|
| Baseline JDK | Java 17–25 | Java 17 minimum, **JDK 25 recommended** |
| Jakarta EE baseline | EE 10 — Servlet 6.0, JPA 3.1, Bean Validation 3.0 | EE 11 — Servlet 6.1, JPA 3.2, Bean Validation 3.1 (Tomcat 11+, Jetty 12.1+) |
| Spring Security | 6.5 | 7.2 |
| Security config style | `SecurityFilterChain` bean, lambda DSL | `SecurityFilterChain` bean, lambda DSL; `AuthorizationManager` is the only authorization SPI |
| Auto-config SPI | `AutoConfiguration.imports` | `AutoConfiguration.imports` |
| JSON | Jackson 2.x (`com.fasterxml.jackson`) | **Jackson 3.x default** (`tools.jackson`), 2.x support deprecated |
| Starter naming | `spring-boot-starter-web` | Modular starters — `spring-boot-starter-webmvc`, `spring-boot-starter-security-oauth2-resource-server`, each with a `-test` companion |
| Synchronous HTTP client | `RestClient` | `RestClient` (`RestTemplate` is deprecated for removal since Framework 7.1) |
| HTTP interface clients | `@HttpExchange` + `HttpServiceProxyFactory` | `@ImportHttpServices` group registration + Boot auto-configuration |
| API versioning | Hand-rolled (URI segment / custom header) | First-class: `@RequestMapping(version = "1.2")`, `spring.mvc.apiversion.*` |
| Resilience | Spring Retry (separate project) | `@Retryable` (`maxRetries`) / `@ConcurrencyLimit` in `org.springframework.resilience.annotation`, enabled by `@EnableResilientMethods` — taught in [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) |
| Proxying | CGLIB in Boot, JDK interface proxies in plain Framework | Same split of defaults; Framework 7 adds `@Proxyable` for a per-bean override in either direction (`INTERFACES` / `TARGET_CLASS`) |
| Observability | Micrometer Tracing + OTLP | Micrometer 1.18, `spring-boot-starter-opentelemetry` |
| Native image support | GraalVM native (stable) | GraalVM 25 required; unified `reachability-metadata.json`, improved `--exact-reachability-metadata` |
| Virtual threads | `spring.threads.virtual.enabled=true` | `spring.threads.virtual.enabled=true` |
| Startup options | Plain JVM, CDS | Adds the **JDK AOT cache** (Leyden, `-XX:AOTCache`, Java 25+) as the cheap step before native image — see [spring_performance](spring_performance/spring_performance.md) |
| Modern authentication | Password, OAuth2/OIDC, SAML | Adds passkeys (`webAuthn()`), one-time-token login, factor-aware MFA (`@EnableMultiFactorAuthentication`), DPoP — see [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) |
| AI / agents | Spring AI 1.0 | **Spring AI 2.1**: tool loop in the advisor chain, MCP server and client (`@McpTool`) — see [spring_ai](spring_ai/spring_ai.md) |
| Problem Details (RFC 9457) | `ProblemDetail` | `ProblemDetail` |
| Testing | `MockMvc`, `WebTestClient`, `@ServiceConnection` | Adds `RestTestClient` (non-reactive `WebTestClient`), JUnit 6 |

---

## 5. Top Interview Topics by Category

### Core Container
1. **How does Spring resolve circular dependencies?** — Constructor injection fails. Since Boot 2.6 a field or setter cycle also fails at startup unless `spring.main.allow-circular-references=true`; with that flag set, Spring resolves it through an early reference (three-level cache: singletonObjects, earlySingletonObjects, singletonFactories).
2. **What is the difference between BeanFactory and ApplicationContext?** — ApplicationContext extends BeanFactory adding event publishing, i18n, AOP auto-proxying, and eager initialization of singletons.
3. **What are the bean scopes?** — singleton (default), prototype, request, session, application, websocket; prototype means a new instance on every getBean().
4. **What does a BeanPostProcessor do?** — Intercepts every bean after instantiation; `postProcessBeforeInitialization` and `postProcessAfterInitialization`; used by AOP auto-proxy creator.
5. **When is @Lazy useful and when does it break things?** — Delays initialization until first use; breaks circular dependency detection and can hide misconfiguration until runtime.

### AOP & Proxies
1. **Why does self-invocation bypass @Transactional / @Cacheable?** — Spring AOP uses a proxy; calling a method on `this` bypasses the proxy, so the advice is never triggered.
2. **When does Spring use JDK dynamic proxy vs. CGLIB?** — JDK proxy when the target implements at least one interface and `proxyTargetClass=false`; CGLIB subclasses the target class otherwise.
3. **What is the proxy order when multiple aspects are applied?** — Controlled by `@Order` on `@Aspect` classes or `Ordered` interface; lower value = higher precedence (outer wrapper).
4. **Can you advise final classes or final methods with Spring AOP?** — No; CGLIB cannot subclass a final class or override a final method. Use AspectJ compile-time weaving instead.
5. **What pointcut expression matches all service-layer methods?** — `execution(* com.example.service..*.*(..))`; `within(com.example.service..*)` is an alternative.

### Transactions
1. **What are the transaction propagation types?** — REQUIRED (default), REQUIRES_NEW (suspends outer), NESTED (savepoint), MANDATORY (must exist), SUPPORTS, NOT_SUPPORTED, NEVER.
2. **What isolation level prevents phantom reads?** — SERIALIZABLE. The SQL standard lets REPEATABLE_READ permit phantoms, but PostgreSQL is stricter: its REPEATABLE_READ is snapshot isolation and blocks phantom reads.
3. **Why does @Transactional on a private method not work?** — Proxy-based AOP cannot intercept private methods; the proxy calls the concrete class method directly.
4. **What happens when a checked exception is thrown inside @Transactional?** — By default, Spring only rolls back on unchecked exceptions (RuntimeException/Error); set `rollbackFor = Exception.class` to include checked exceptions.
5. **How do you test transactional rollback behavior?** — Use `@Transactional` on the test method (Spring rolls back after each test by default) or use `TransactionTemplate` in the test body.

### Security
1. **What is the SecurityFilterChain and how many can you have?** — An ordered list of servlet filters processing every request; multiple chains can be registered with different `securityMatcher` patterns (e.g., one for API, one for UI).
2. **How does Spring Security store the authenticated user?** — `SecurityContextHolder` uses `ThreadLocal` (or `InheritableThreadLocal`) to hold a `SecurityContext` containing the `Authentication` object.
3. **What is the difference between authentication and authorization in Spring Security?** — Authentication verifies identity (who); authorization decides what the authenticated principal can do; handled by `AuthenticationManager` and `AuthorizationManager` respectively.
4. **How does CSRF protection work in Spring Security?** — Synchronizer token pattern: server stores a token in the session; every mutating request must include the token in a header or form field; stateless APIs typically disable CSRF.
5. **How do you validate a JWT in Spring Security?** — Register a `JwtDecoder` bean and use `oauth2ResourceServer().jwt()`; Spring calls the decoder on every request and populates the `SecurityContext` with a `JwtAuthenticationToken`.

### Spring Boot
1. **How does @SpringBootApplication work?** — Combines `@Configuration`, `@EnableAutoConfiguration`, and `@ComponentScan`; triggers class-path scanning and loads auto-configuration classes.
2. **How does auto-configuration know which classes to load?** — From `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`; each entry is a configuration class loaded if its `@Conditional` gates are met.
3. **What is the difference between @ConditionalOnMissingBean and @ConditionalOnClass?** — `@ConditionalOnMissingBean` backs off if a bean of the given type is already defined (allows user override); `@ConditionalOnClass` activates only when a class is present on the classpath.
4. **How do you write a custom Spring Boot starter?** — Create an auto-configuration class annotated with `@AutoConfiguration`, register it in `AutoConfiguration.imports`, package as `my-spring-boot-autoconfigure` + `my-spring-boot-starter` (thin POM).
5. **How does the Actuator health endpoint work?** — Aggregates all `HealthIndicator` beans; each returns `Health.up()` / `Health.down()`; the composite health is `UP` only if all indicators report `UP`; expose via `management.endpoints.web.exposure.include=health`.

---

## 6. Cross-Reference Map

| Module | Also See |
|--------|----------|
| [ioc_container](ioc_container/ioc_container.md) | [bean_lifecycle](bean_lifecycle/bean_lifecycle.md), [spring_proxies](spring_proxies/spring_proxies.md), [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) |
| [bean_lifecycle](bean_lifecycle/bean_lifecycle.md) | [ioc_container](ioc_container/ioc_container.md), [spring_aop](spring_aop/spring_aop.md) |
| [dependency_injection](dependency_injection/dependency_injection.md) | [ioc_container](ioc_container/ioc_container.md), [spring_configuration](spring_configuration/spring_configuration.md) |
| [spring_configuration](spring_configuration/spring_configuration.md) | [dependency_injection](dependency_injection/dependency_injection.md), [spring_boot_configuration](spring_boot_configuration/spring_boot_configuration.md) |
| [spring_proxies](spring_proxies/spring_proxies.md) | [spring_aop](spring_aop/spring_aop.md), [spring_transactions](spring_transactions/spring_transactions.md), [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) |
| [spring_aop](spring_aop/spring_aop.md) | [spring_proxies](spring_proxies/spring_proxies.md), [spring_transactions](spring_transactions/spring_transactions.md), [spring_caching](spring_caching/spring_caching.md) |
| [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) | [ioc_container](ioc_container/ioc_container.md), [spring_boot_configuration](spring_boot_configuration/spring_boot_configuration.md), [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md) |
| [spring_boot_configuration](spring_boot_configuration/spring_boot_configuration.md) | [spring_configuration](spring_configuration/spring_configuration.md), [spring_cloud_config](spring_cloud_config/spring_cloud_config.md) |
| [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md) | [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md), [spring_performance](spring_performance/spring_performance.md) |
| [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md) | [request_handling](request_handling/request_handling.md), [filters_and_interceptors](filters_and_interceptors/filters_and_interceptors.md) |
| [request_handling](request_handling/request_handling.md) | [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md), [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) |
| [filters_and_interceptors](filters_and_interceptors/filters_and_interceptors.md) | [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md), [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) |
| [spring_webflux](spring_webflux/spring_webflux.md) | [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md), [spring_data_jpa](spring_data_jpa/spring_data_jpa.md) |
| [spring_data_jpa](spring_data_jpa/spring_data_jpa.md) | [spring_transactions](spring_transactions/spring_transactions.md), [spring_caching](spring_caching/spring_caching.md) |
| [spring_transactions](spring_transactions/spring_transactions.md) | [spring_data_jpa](spring_data_jpa/spring_data_jpa.md), [spring_aop](spring_aop/spring_aop.md), [spring_proxies](spring_proxies/spring_proxies.md) |
| [spring_caching](spring_caching/spring_caching.md) | [spring_aop](spring_aop/spring_aop.md), [spring_data_jpa](spring_data_jpa/spring_data_jpa.md), [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) |
| [spring_security_architecture](spring_security_architecture/spring_security_architecture.md) | [filters_and_interceptors](filters_and_interceptors/filters_and_interceptors.md), [spring_security_jwt_oauth](spring_security_jwt_oauth/spring_security_jwt_oauth.md), [spring_proxies](spring_proxies/spring_proxies.md) |
| [spring_security_jwt_oauth](spring_security_jwt_oauth/spring_security_jwt_oauth.md) | [spring_security_architecture](spring_security_architecture/spring_security_architecture.md), [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) |
| [spring_cloud_config](spring_cloud_config/spring_cloud_config.md) | [spring_boot_configuration](spring_boot_configuration/spring_boot_configuration.md), [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) |
| [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) | [spring_cloud_config](spring_cloud_config/spring_cloud_config.md), [spring_messaging](spring_messaging/spring_messaging.md) |
| [spring_messaging](spring_messaging/spring_messaging.md) | [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md), [spring_transactions](spring_transactions/spring_transactions.md) |
| [spring_testing](spring_testing/spring_testing.md) | All modules — slice tests isolate specific layers |
| [spring_performance](spring_performance/spring_performance.md) | [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md), [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md), [spring_webflux](spring_webflux/spring_webflux.md) |
| [spring_batch](spring_batch/spring_batch.md) | [spring_transactions](spring_transactions/spring_transactions.md), [spring_messaging](spring_messaging/spring_messaging.md), [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md) |
| [spring_ai](spring_ai/spring_ai.md) | [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md), [spring_webflux](spring_webflux/spring_webflux.md) (streaming), [../../llm/advanced_rag/](../llm/advanced_rag/advanced_rag.md), [../../llm/embeddings_and_similarity_search/](../llm/embeddings_and_similarity_search/embeddings_and_similarity_search.md) |
| [spring_native_graalvm](spring_native_graalvm/spring_native_graalvm.md) | [spring_performance](spring_performance/spring_performance.md), [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md), [../../java/annotation_processing/](../java/annotation_processing/annotation_processing.md), [../../java/jvm_internals/](../java/jvm_internals/jvm_internals.md) |
| [spring_integration](spring_integration/spring_integration.md) | [spring_messaging](spring_messaging/spring_messaging.md), [spring_events_and_scheduling](spring_events_and_scheduling/spring_events_and_scheduling.md), [../../backend/event_driven_fundamentals/](../backend/event_driven_fundamentals/event_driven_fundamentals.md), [../../java/microservices_patterns/](../java/microservices_patterns/microservices_patterns.md) |
| [spring_modulith](spring_modulith/spring_modulith.md) | [spring_events_and_scheduling](spring_events_and_scheduling/spring_events_and_scheduling.md), [spring_integration](spring_integration/spring_integration.md), [../../lld/solid_principles/](../lld/solid_principles/solid_principles.md), [../../java/microservices_patterns/](../java/microservices_patterns/microservices_patterns.md) |
| [spring_graphql](spring_graphql/spring_graphql.md) | [request_handling](request_handling/request_handling.md), [spring_data_jpa](spring_data_jpa/spring_data_jpa.md) (N+1), [spring_webflux](spring_webflux/spring_webflux.md), [../../backend/graphql/](../backend/graphql/graphql.md) |
| [spring_events_and_scheduling](spring_events_and_scheduling/spring_events_and_scheduling.md) | [spring_transactions](spring_transactions/spring_transactions.md), [spring_messaging](spring_messaging/spring_messaging.md), [spring_aop](spring_aop/spring_aop.md) |
| [spring_hateoas_rest_maturity](spring_hateoas_rest_maturity/spring_hateoas_rest_maturity.md) | [request_handling](request_handling/request_handling.md), [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md), [../../backend/rest_api_design/](../backend/rest_api_design/rest_api_design.md), [../../hld/api_design/](../hld/api_design/api_design.md) |
| [spring_grpc](spring_grpc/spring_grpc.md) | [../../java/grpc_protobuf/](../java/grpc_protobuf/grpc_protobuf.md) (wire format), [../../backend/grpc_and_protobuf/](../backend/grpc_and_protobuf/grpc_and_protobuf.md), [spring_webflux](spring_webflux/spring_webflux.md), [observability_and_tracing](observability_and_tracing/observability_and_tracing.md) |
| [spring_session](spring_session/spring_session.md) | [spring_security_architecture](spring_security_architecture/spring_security_architecture.md), [spring_security_jwt_oauth](spring_security_jwt_oauth/spring_security_jwt_oauth.md), [../../backend/auth_and_authorization_systems/](../backend/auth_and_authorization_systems/auth_and_authorization_systems.md), [../../database/key_value_stores/](../database/key_value_stores/key_value_stores.md) |
| [spring_webflux → rsocket_reactive_messaging.md](spring_webflux/rsocket_reactive_messaging.md) (sub-file) | [../../java/reactive_programming/](../java/reactive_programming/reactive_programming.md), [spring_messaging](spring_messaging/spring_messaging.md), [spring_grpc](spring_grpc/spring_grpc.md) |
| [request_handling → i18n_and_localization.md](request_handling/i18n_and_localization.md) (sub-file) | [validation_and_error_handling](validation_and_error_handling/validation_and_error_handling.md), [ioc_container](ioc_container/ioc_container.md), [../../java/java_time_datetime/](../java/java_time_datetime/java_time_datetime.md) |
| [validation_and_error_handling](validation_and_error_handling/validation_and_error_handling.md) | [request_handling](request_handling/request_handling.md), [spring_mvc_architecture](spring_mvc_architecture/spring_mvc_architecture.md), [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) |
| [observability_and_tracing](observability_and_tracing/observability_and_tracing.md) | [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md), [spring_cloud_patterns](spring_cloud_patterns/spring_cloud_patterns.md), [spring_performance](spring_performance/spring_performance.md) |
| [spring_data_jdbc_and_jdbcclient](spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) | [spring_data_jpa](spring_data_jpa/spring_data_jpa.md), [spring_transactions](spring_transactions/spring_transactions.md), [spring_modulith](spring_modulith/spring_modulith.md), [../../java/jdbc_and_database/](../java/jdbc_and_database/jdbc_and_database.md) |
| [spring_concurrency_and_context_propagation](spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md) | [spring_events_and_scheduling](spring_events_and_scheduling/spring_events_and_scheduling.md), [spring_security_architecture](spring_security_architecture/spring_security_architecture.md), [observability_and_tracing](observability_and_tracing/observability_and_tracing.md), [../../java/structured_concurrency_and_loom/](../java/structured_concurrency_and_loom/structured_concurrency_and_loom.md), [../../database/connection_pool_management/](../database/connection_pool_management/connection_pool_management.md) |
| [spring_boot_containers_and_kubernetes](spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md) | [spring_performance](spring_performance/spring_performance.md), [spring_native_graalvm](spring_native_graalvm/spring_native_graalvm.md), [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md), [../../backend/container_and_deployment_patterns/](../backend/container_and_deployment_patterns/container_and_deployment_patterns.md), [../../devops/kubernetes_networking/](../devops/kubernetes_networking/kubernetes_networking.md) |
| [spring_boot_4_migration](spring_boot_4_migration/spring_boot_4_migration.md) | [spring_testing](spring_testing/spring_testing.md), [spring_batch](spring_batch/spring_batch.md), [spring_boot_autoconfiguration](spring_boot_autoconfiguration/spring_boot_autoconfiguration.md) |
| [spring_data_jpa → hibernate_performance.md](spring_data_jpa/hibernate_performance.md) (sub-file) | [spring_performance](spring_performance/spring_performance.md), [spring_caching](spring_caching/spring_caching.md), [../../backend/query_optimization/](../backend/query_optimization/query_optimization.md) |
| [spring_messaging → spring_kafka.md](spring_messaging/spring_kafka.md) (sub-file) | [spring_transactions](spring_transactions/spring_transactions.md), [../../backend/kafka_deep_dive/](../backend/kafka_deep_dive/kafka_deep_dive.md) |
| [spring_security_architecture → authorization_at_scale.md](spring_security_architecture/authorization_at_scale.md) (sub-file) | [spring_security_jwt_oauth](spring_security_jwt_oauth/spring_security_jwt_oauth.md), [../../backend/auth_and_authorization_systems/](../backend/auth_and_authorization_systems/auth_and_authorization_systems.md) |
| [spring_boot_4_migration → support_timelines_and_cve_response.md](spring_boot_4_migration/support_timelines_and_cve_response.md) (sub-file) | [spring_boot_actuator](spring_boot_actuator/spring_boot_actuator.md), [../../devops/devsecops_and_supply_chain_security/](../devops/devsecops_and_supply_chain_security/devsecops_and_supply_chain_security.md) |

---

## 7. Case Studies

For a guided learning path through the case studies, see [case_studies/case_studies.md](case_studies/case_studies.md).

| Case Study | Core Concepts | Difficulty |
|------------|---------------|------------|
| [Design a Multi-Tenant API](case_studies/design_multitenant_api.md) | IoC container customization, request-scoped beans, per-tenant data sources, dynamic routing, security context propagation | Advanced |
| [Design a Spring Boot Event-Driven Microservice](case_studies/design_event_driven_microservice.md) | Spring Kafka, transactional outbox pattern, idempotent consumers, dead-letter topics, Saga orchestration | Advanced |
| [Design an API Gateway](case_studies/design_api_gateway.md) | Spring Cloud Gateway, WebFlux, global filters, circuit breaker integration, rate limiting, JWT relay | Advanced |
| [Design a Spring Batch ETL Pipeline](case_studies/design_batch_pipeline.md) | Spring Batch chunk model, Job/Step orchestration, ItemReader/Processor/Writer, restartability, partitioning | Advanced |
| [Design a Distributed Caching Layer](case_studies/design_distributed_caching.md) | Spring Cache abstraction, Redis CacheManager, cache stampede prevention, multi-level caching, eviction policies | Advanced |
| [Design a Distributed Rate Limiter](case_studies/design_distributed_rate_limiter_spring.md) | Redis Lua token bucket, atomic check-and-decrement, OncePerRequestFilter, fail-open fallback | Advanced |
| [Design an OAuth2 Authorization Server](case_studies/design_oauth2_authorization_server.md) | Spring Authorization Server 7.1 (inside Spring Security), PKCE, refresh token rotation, dual-key JWKS rollover | Advanced |
| [Design an Idempotent Payment API](case_studies/design_idempotent_payment_api.md) | Idempotency keys, pg_advisory_xact_lock, outbox pattern, exactly-once semantics | Advanced |
| [Design a Real-Time Notification Service](case_studies/design_realtime_notification_service.md) | WebSocket fan-out, Redis Pub/Sub, ZSET history, virtual threads, backpressure | Advanced |
| [Design an Internal MCP Tool Platform](case_studies/design_mcp_tool_platform.md) | Spring AI 2.0 `@McpTool`/`@McpResource`/`@McpPrompt`, scope-filtered `tools/list`, RFC 8693 token exchange, progressive disclosure for large catalogues | Advanced |
| [Extract a Module from a Modulith](case_studies/design_modulith_to_microservices_extraction.md) | Spring Modulith event publication registry to Kafka, weighted strangler routes, logical replication, PostgreSQL write fence, reverse replication for rollback | Advanced |
| [Design a Multi-Tenant RAG Service](case_studies/design_rag_service_spring_ai.md) | Spring AI 2.1 `ChatClient` and stream advisors, pgvector with row-level security, model routing, reserve-and-settle token budget, provider fallback, evaluation in CI | Advanced |
| [Upgrade a Fleet from Boot 3.5 to 4.2](case_studies/design_boot4_fleet_upgrade.md) | Platform BOM and its order against other BOMs, Spring Cloud train range, pinned OpenRewrite recipes, Jackson 3 wire compatibility, canary waves, exception register | Advanced |

**Cross-cutting shared primitives** (consumed by the case studies above):

| Primitive | What it covers |
|-----------|---------------|
| [OTel Observability for Spring](case_studies/cross_cutting/otel_observability_for_spring.md) | @Observed, W3C traceparent, Kafka context propagation, exemplars, @Async fix |
| [Resilience4j Patterns](case_studies/cross_cutting/resilience4j_patterns.md) | CB state machine, Retry/CB composition, SemaphoreBulkhead vs ThreadPoolBulkhead |
| [Testcontainers & Test Strategy](case_studies/cross_cutting/testcontainers_and_test_strategy.md) | @ServiceConnection, Replace.NONE, transaction isolation test, Kafka idempotency test |
| [Zero-Downtime Deploys & Config](case_studies/cross_cutting/zero_downtime_deploys_and_config.md) | Expand-Contract, readiness/liveness separation, preStop sleep, @RefreshScope pitfalls |

---

## Getting Started

Follow the [Study Plan](#study-plan) for a week-by-week order over the Senior Path. Then work through every case study end to end. [case_studies/case_studies.md](case_studies/case_studies.md) gives the recommended order.
