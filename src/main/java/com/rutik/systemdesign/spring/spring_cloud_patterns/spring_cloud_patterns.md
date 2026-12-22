# Spring Cloud Patterns — Gateway, Resilience, Service Discovery, Observability

## Deep Dive Files

| File | Topic | Q&As |
|------|-------|------|
| [gateway_server_webmvc.md](gateway_server_webmvc.md) | The servlet flavour of Spring Cloud Gateway: WebMvc.fn routes, `HandlerFilterFunction` filters, why blocking is legal here and fatal in WebFlux, virtual threads after JEP 491, and migrating a route set between the flavours | 19 |

---

## 1. Concept Overview

Spring Cloud provides a curated suite of tools for building distributed systems on top of Spring Boot. Where a monolith handles cross-cutting concerns (routing, fault tolerance, load balancing, observability) inside a single process, microservices must handle them at the network layer. Spring Cloud externalizes these concerns into composable, declaratively configured components.

The version this module is written against is the **Spring Cloud 2026.0 "Paddington"** release train (2026.0.0 GA on 2026-11-20, train modules at 5.1.0), which is based on Spring Boot 4.2.0 and Spring Framework 7.1. Spring Cloud versions by *train*, not per artifact, so the one coordinate that matters is `spring-cloud-dependencies` imported as a BOM. Every starter below then goes in without a version, and the train keeps them in step with each other and with your Boot version.

**Pick the train from the Boot minor.** Paddington (2026.0.x) goes with Boot 4.2. The previous train, Oakwood (2025.1.x), supports Boot 4.0.x and, from 2025.1.2, 4.1.x. The train does not set your Boot version: `spring-cloud-dependencies` manages no Boot or Framework artifact, so the Boot parent or `spring-boot-dependencies` alone sets it, and the order of the two BOMs does not matter. A Boot minor outside the train's range is never a compile error. At startup the Spring Cloud compatibility verifier stops the context and names the supported versions. If you turn it off with `spring.cloud.compatibility-verifier.enabled=false`, the mismatch shows up later as `NoSuchMethodError` or a changed auto-configuration.

**Read the range from the generations API.** The [Spring generations API](https://api.spring.io/projects/spring-cloud/generations) lists each train with its Boot range. The compatibility table on the Spring Cloud project page lags: it has no row for 2026.0. Then settle the question with an integration test that runs your real Gateway, LoadBalancer or Config-client paths, not with a green build.

This module covers the six pillars of production Spring Cloud deployments:

1. **Spring Cloud Gateway** — API gateway; edge routing, filtering, rate limiting. Ships in two flavours: `gateway-server-webflux` (reactive, Netty) and `gateway-server-webmvc` (blocking, ideal with virtual threads). Every code sample in this module is the reactive flavour — for the servlet flavour's route DSL, filter signature and threading model, -> Deep dive: [gateway_server_webmvc.md](gateway_server_webmvc.md).
2. **Resilience4j** — fault tolerance library; circuit breaker, retry, rate limiter, bulkhead.
3. **Spring Cloud LoadBalancer** — client-side load balancing.
4. **OpenFeign** — declarative HTTP client; integrates with LoadBalancer and Resilience4j.
5. **Service Discovery (Eureka)** — peer-to-peer service registry; self-registration, heartbeat, eviction.
6. **Micrometer Tracing** — vendor-neutral distributed tracing facade; bridges to Brave/Zipkin or OpenTelemetry.

Together these components implement the patterns described in microservices literature (API Gateway, Circuit Breaker, Service Registry) using Spring-idiomatic configuration.

---

## 2. Intuition

One-line analogy: Spring Cloud Gateway is the reception desk of a hotel — every guest (request) checks in there and is directed to the correct floor (service); if an elevator is broken (service down), the circuit breaker redirects them to the stairs (fallback).

Mental model: in a distributed system, the failure of one service must not cascade to all callers. Resilience4j wraps outbound calls with state machines that detect failure and stop calling a broken dependency, giving it time to recover. The gateway enforces rate limits and authentication before requests reach business services, centralizing cross-cutting concerns.

Why it matters: without these patterns, a slow downstream service causes upstream thread pool exhaustion (the "thread starvation cascade"), a single unavailable service makes the entire application unresponsive, and debugging failures across 20 services without correlation IDs is effectively impossible.

Key insight: in the WebFlux flavour of Spring Cloud Gateway, reactive programming (Project Reactor) is the foundation. That flavour runs on Netty, and all its filters and predicates are reactive. A single event loop thread handles thousands of concurrent connections, which is why blocking code inside a Gateway filter is catastrophic.

---

## 3. Core Principles

**Edge enforcement.** Cross-cutting concerns (authentication, rate limiting, CORS, request logging) belong at the gateway, not in every downstream service.

**Fail fast, not slow.** A circuit breaker that opens immediately on repeated failures is better than a queue of threads waiting for a timeout. Fail fast preserves resources for healthy requests.

**Client-side load balancing.** Each service instance resolves the physical addresses of its dependencies from the service registry and balances requests locally, without a central load balancer becoming a bottleneck or SPOF.

**Declarative over imperative.** `@FeignClient`, `@CircuitBreaker`, `@Retry` express intent; the framework handles the mechanics. Imperative HTTP client code with manual retry loops is replaced with annotations.

**Observability as a first-class citizen.** Every request carries a trace ID and span ID. Every service propagates these headers. Aggregated traces reveal the full call graph for any request.

---

## 4. Types / Architectures / Strategies

### Spring Cloud Gateway Predicate Types

| Predicate | Example | Description |
|-----------|---------|-------------|
| Path | `Path=/orders/**` | Route by URL path |
| Host | `Host=*.example.com` | Route by Host header |
| Method | `Method=GET,POST` | Route by HTTP method |
| Header | `Header=X-Request-Id, \d+` | Route if header matches regex |
| Query | `Query=version, v2` | Route if query param matches |
| Weight | `Weight=group1, 8` | Canary routing; weights are relative and normalised across the group, so 8 alongside a 2 means 80/20 |

### Spring Cloud Gateway Filter Types

| Filter | Type | Function |
|--------|------|----------|
| AddRequestHeader | GatewayFilter | Adds a header to upstream request |
| AddResponseHeader | GatewayFilter | Adds a header to client response |
| RewritePath | GatewayFilter | Rewrites URL path (regex replacement) |
| CircuitBreaker | GatewayFilter | Integrates Resilience4j CB at gateway level |
| RequestRateLimiter | GatewayFilter | Token bucket rate limiting (Redis-backed) |
| Retry | GatewayFilter | Retry on specified status codes |
| StripPrefix | GatewayFilter | Removes path prefix before forwarding |
| GlobalFilter | Global | Applies to all routes (e.g., auth, logging) |

### Framework 7 Core Resilience — `@Retryable` and `@ConcurrencyLimit`

Spring Framework 7 moved the two simplest resilience primitives into the core
framework, in `org.springframework.resilience.annotation`. Turn them on with
`@EnableResilientMethods` on a `@Configuration` class (or register a
`RetryAnnotationBeanPostProcessor` / `ConcurrencyLimitBeanPostProcessor` bean to
enable them individually):

```java
@Configuration
@EnableResilientMethods
class ResilienceConfig {}

@Service
class NotificationService {

    // At most 4 retries AFTER the initial call -> up to 5 total invocations.
    // Exponential backoff: 100ms, 200ms, 400ms, 800ms, capped at 1000ms, +/- 10ms jitter.
    @Retryable(includes = MessageDeliveryException.class,
               maxRetries = 4, delay = 100, jitter = 10, multiplier = 2, maxDelay = 1000)
    public void send(Notification n) { ... }

    // Never more than 10 threads inside this method at once.
    // @ConcurrencyLimit(1) turns it into an exclusive lock on the bean instance.
    @ConcurrencyLimit(10)
    public void publishToLegacyGateway(Payload p) { ... }
}
```

The programmatic equivalent is `RetryTemplate`, configured from a `RetryPolicy`:

```java
var policy = RetryPolicy.builder()
        .includes(MessageDeliveryException.class)
        .maxRetries(4)
        .delay(Duration.ofMillis(100))
        .jitter(Duration.ofMillis(10))
        .multiplier(2)
        .maxDelay(Duration.ofSeconds(1))
        .build();

var template = new RetryTemplate(policy);
template.invoke(() -> gateway.send(notification));   // rethrows the last original exception
```

`invoke()` propagates the last original exception; `execute()` wraps the history in a
`RetryException`, whose `getExceptions()` and `getLastException()` give you every
attempt — useful when you need to log what actually went wrong across five tries
rather than only the last one. A `RetryListener` (composed via
`CompositeRetryListener`) is the hook for metrics.

**The name-collision trap.** Spring Retry also has a `@Retryable`, in a different
package, with a *different attribute name for the same idea*: Spring Retry says
`maxAttempts` and counts the initial call; Framework 7 says `maxRetries` and counts
only the retries. So `@Retryable(maxAttempts = 3)` means three total invocations and
`@Retryable(maxRetries = 3)` means four. An IDE auto-import picking the wrong
`@Retryable` therefore compiles fine and quietly changes your retry budget. Pick one
per codebase, and check the import when a retry count looks off by one.

**When to use which.** Core `@Retryable` and `@ConcurrencyLimit` cover the common
cases with no extra dependency, and are the right default for a single flaky
dependency. Resilience4j remains the answer when you need a **circuit breaker**,
sliding-window failure and slow-call rate thresholds, a rate limiter, a time limiter,
or a thread-pool bulkhead — none of which the core annotations attempt.

### Resilience4j Patterns

| Pattern | Class | Purpose |
|---------|-------|---------|
| Circuit Breaker | `@CircuitBreaker` | Stop calls to a failing dependency |
| Retry | `@Retry` | Retry transient failures |
| Rate Limiter | `@RateLimiter` | Limit calls per time window |
| Bulkhead | `@Bulkhead` | Limit concurrent calls (thread or semaphore) |
| Time Limiter | `@TimeLimiter` | Timeout for async operations |

### Circuit Breaker States

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: failure rate >= threshold
    OPEN --> HALF_OPEN: wait-duration elapses
    HALF_OPEN --> CLOSED: test calls succeed
    HALF_OPEN --> OPEN: test calls fail
```

### Service Discovery Architectures

| Approach | Registration | Discovery | Example |
|----------|-------------|-----------|---------|
| Client-side (Eureka) | Service registers itself | Client fetches registry, balances locally | Spring Cloud Netflix Eureka |
| Server-side (AWS ALB) | External registrar | Central load balancer | AWS Application Load Balancer |
| DNS-based | Kubernetes DNS | DNS SRV records | Kubernetes Services |

---

## 5. Architecture Diagrams

### Spring Cloud Gateway Architecture

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    clients(["External Clients"]) --> gw
    gw@{ icon: "logos:spring-icon", form: "square", label: "Spring Cloud<br/>Gateway", pos: "b", h: 44 }
    gw --> rpm["1. RoutePredicateHandlerMapping\nmatch request to route"]
    rpm --> gf["2. GlobalFilters (all routes)\nAuthenticationFilter, LoggingFilter, MetricsFilter"]
    gf --> rf["3. GatewayFilters (per route)\nRateLimiter (Redis, 100 req/s), CircuitBreaker,\nRewritePath, AddRequestHeader"]
    rf --> order["order-service\nlb://order-service"]
    rf --> payment["payment-service\nlb://payment-service"]
    rf --> user["user-service\nlb://user-service"]
    order -->|"LoadBalancer resolves from Eureka registry"| pod1["pod-1"]
    order --> pod2["pod-2"]
    order --> pod3["pod-3"]

    class clients req
    class rpm,gf,rf mathOp
    class order,payment,user train
    class pod1,pod2,pod3 io
```

### Resilience4j Circuit Breaker State Machine

```mermaid
stateDiagram-v2
    [*] --> CLOSED

    CLOSED --> OPEN: failure rate >= 50%\n(10-call sliding window)
    OPEN --> HALF_OPEN: wait-duration elapses\n(60s waitDurationInOpenState)
    HALF_OPEN --> CLOSED: success rate >= threshold\n(5 test calls pass)
    HALF_OPEN --> OPEN: test call fails

    note right of CLOSED
        Requests proceed; failures
        counted in sliding window
    end note
    note right of OPEN
        All calls fail fast;
        fallback returned immediately
    end note
    note right of HALF_OPEN
        Limited test calls probe
        the recovering dependency
    end note
```

### Distributed Tracing with Micrometer Tracing

```mermaid
sequenceDiagram
    participant Client
    participant Gateway as Gateway (s1)
    participant Order as order-service (s2)
    participant Inventory as inventory-service (s3)
    participant Zipkin

    Client->>Gateway: [1] Request arrives, no trace context
    Note over Gateway: traceId=abc123, spanId=s1
    Gateway->>Order: [2] traceparent: 00-abc123-s1-01\n(trace id, parent span s1, sampled)
    Note over Order: traceId=abc123, spanId=s2
    Order->>Inventory: [3] traceparent: 00-abc123-s2-01
    Note over Inventory: traceId=abc123, spanId=s3
    par [4] async span export
        Gateway-->>Zipkin: export span s1
        Order-->>Zipkin: export span s2
        Inventory-->>Zipkin: export span s3
    end
    Note over Zipkin: Reconstruct trace tree for traceId=abc123\nGateway(s1) 145ms -> order-service(s2) 120ms -> inventory-service(s3) 80ms
```

### Eureka Service Discovery

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    eureka["Eureka Server (AP system)\nRegistry: order-service (2), payment-service (1)"]
    orderInst["order-service\n(all instances)"]
    paymentInst["payment-service\n(all instances)"]
    fetch["order-service instance\nfetches registry at startup\ncached locally, refreshed every 30s"]
    pick["Spring Cloud LoadBalancer\npicks 192.168.1.20:8082\n(RoundRobin) for payment calls"]

    orderInst -->|"self-register + heartbeat/30s"| eureka
    paymentInst -->|"self-register + heartbeat/30s"| eureka
    eureka --> fetch --> pick

    class eureka base
    class orderInst,paymentInst train
    class fetch mathOp
    class pick io
```

---

## 6. How It Works — Detailed Mechanics

### Spring Cloud Gateway — Route Configuration

```yaml
# application.yml
# NOTE the prefix: routes live under spring.cloud.gateway.server.webflux.*
# (the WebMVC flavour uses spring.cloud.gateway.server.webmvc.*)
spring.cloud.gateway.server.webflux:
  httpclient:
    connect-timeout: 2000               # ms
    response-timeout: 5s                # hard cap; without it a route can hang forever
  routes:
    - id: order-service-route
      uri: lb://order-service           # lb:// triggers LoadBalancer resolution
      predicates:
        - Path=/api/orders/**
      filters:
        - StripPrefix=1                 # /api/orders/123 -> /orders/123
        - AddRequestHeader=X-Gateway-Source, spring-cloud-gateway
        - name: CircuitBreaker
          args:
            name: orderServiceCB
            fallbackUri: forward:/fallback/orders
        - name: RequestRateLimiter
          args:
            redis-rate-limiter:
              replenishRate: 100        # tokens per second
              burstCapacity: 200        # max burst
              requestedTokens: 1
            key-resolver: "#{@ipKeyResolver}"

    - id: canary-route
      uri: lb://order-service-v2
      predicates:
        - Path=/api/orders/**
        - Weight=canary-group, 10       # 10% of traffic to v2
```

```java
// Custom GlobalFilter — authentication verification
@Component
public class AuthenticationGlobalFilter implements GlobalFilter, Ordered {

    private final JwtService jwtService;

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();

        // Skip public paths
        if (isPublicPath(request.getPath().value())) {
            return chain.filter(exchange);
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }

        String token = authHeader.substring(7);
        try {
            Claims claims = jwtService.parseAndValidate(token);
            // Forward user identity downstream
            ServerHttpRequest mutated = request.mutate()
                .header("X-User-Id", claims.getSubject())
                .header("X-User-Roles", String.join(",", extractRoles(claims)))
                .build();
            return chain.filter(exchange.mutate().request(mutated).build());
        } catch (JwtException e) {
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }
    }

    @Override
    public int getOrder() {
        return -100; // Run before all other filters
    }
}

// Rate limiter key resolver — by IP address
@Bean
public KeyResolver ipKeyResolver() {
    return exchange -> Mono.just(
        Objects.requireNonNull(exchange.getRequest().getRemoteAddress())
               .getAddress().getHostAddress()
    );
}
```

### Resilience4j — Circuit Breaker Configuration

```yaml
# application.yml
resilience4j:
  circuitbreaker:
    instances:
      orderServiceCB:
        sliding-window-type: COUNT_BASED    # or TIME_BASED
        sliding-window-size: 10             # evaluate last 10 calls
        failure-rate-threshold: 50          # open if >= 50% fail
        slow-call-rate-threshold: 80        # slow calls also count as failure signal
        slow-call-duration-threshold: 2000ms
        wait-duration-in-open-state: 60s    # wait before entering HALF_OPEN
        permitted-number-of-calls-in-half-open-state: 5
        minimum-number-of-calls: 5          # need at least 5 calls before evaluating
        automatic-transition-from-open-to-half-open-enabled: true

  retry:
    instances:
      orderServiceRetry:
        max-attempts: 3
        wait-duration: 500ms
        retry-exceptions:             # matched against the thrown type, not its cause
          - org.springframework.web.client.ResourceAccessException  # RestClient wraps I/O errors in this
          - feign.RetryableException    # Feign wraps I/O errors (and the 503 mapping below) in this
        ignore-exceptions:
          - com.example.ValidationException   # do not retry client errors

  ratelimiter:
    instances:
      orderServiceRL:
        limit-for-period: 20          # 20 calls per refresh period
        limit-refresh-period: 1s
        timeout-duration: 100ms       # wait this long for a permit before throwing

  bulkhead:
    instances:
      orderServiceBH:
        max-concurrent-calls: 10      # semaphore bulkhead: max 10 concurrent calls
        max-wait-duration: 50ms
```

**What this actually says.** "Do not judge a dependency until you have seen enough calls to judge it fairly — then, if half of a fixed-size recent window failed, stop calling it for a while."

Every one of these numbers is a rate over a *denominator*, and the denominator is the part people forget. `failure-rate-threshold: 50` on its own means nothing; it is `50%` of whatever `sliding-window-size` and `minimum-number-of-calls` decide to count.

| Symbol | What it is |
|--------|------------|
| `sliding-window-size` | How many recent calls (COUNT_BASED) form the denominator |
| `minimum-number-of-calls` | Floor before the rate is evaluated at all; below it the breaker stays CLOSED |
| `failure-rate-threshold` | Percentage of the window that must fail to trip the breaker |
| `slow-call-duration-threshold` | A call slower than this counts as a failure even though it succeeded |
| `permitted-number-of-calls-in-half-open-state` | Probe calls allowed through to test recovery |
| `wait-duration-in-open-state` | How long OPEN lasts before probing |

**Walk one example.** The tuned config (window 10, threshold 50%, minimum 5) meeting a downstream that dies:

```
  call #   outcome    window contents        failures  rate     evaluated?
   1       fail       [F]                      1       100%     no  (1 < min 5)
   2       fail       [F F]                    2       100%     no  (2 < min 5)
   3       ok         [F F S]                  2        67%     no  (3 < min 5)
   4       fail       [F F S F]                3        75%     no  (4 < min 5)
   5       fail       [F F S F F]              4        80%     YES -> 80 >= 50
                                                                 -> OPEN

  5 calls were enough because 4 of those 5 failed: 4 / 5 = 80% >= 50%.
```

Recovery, 60 s later:

```
  OPEN for 60 s        -> every call short-circuits to the fallback, 0 downstream load
  HALF_OPEN            -> 5 probe calls permitted
      5 of 5 succeed   -> 0 / 5 = 0% failure   ->  0 <  50  ->  CLOSED
      3 of 5 succeed   -> 2 / 5 = 40% failure  -> 40 <  50  ->  CLOSED (still!)
      2 of 5 succeed   -> 3 / 5 = 60% failure  -> 60 >= 50  ->  back to OPEN
```

Note the middle row: a 40%-failing dependency is *accepted back*, because the threshold is 50, not 0. That surprises people during incident review.

**Why the broken config trips constantly.** Contrast the two windows on the exact same traffic — one unlucky failure in an otherwise healthy service:

```
  BROKEN: window 2, minimum 1, threshold 50
      one failure, one success -> 1 / 2 = 50% >= 50  ->  OPEN
      a single transient blip takes the dependency out for the full wait duration.

  FIXED : window 20, minimum 10, threshold 50
      one failure in 20        -> 1 / 20 =  5% <  50  ->  stays CLOSED
      needs 10 of the last 20 to fail before it opens.
```

The smaller the window, the higher the variance of the measured rate — with a denominator of 2 the rate can only ever be 0%, 50%, or 100%, so it lands on or above the threshold constantly. `minimum-number-of-calls` exists precisely to stop the breaker from acting on a sample too small to mean anything; set it to 1 and you have disabled the safeguard.

**Reading the sibling limits.** `limit-for-period: 20` over `limit-refresh-period: 1s` is 20 permits per second, refilled in one lump at each second boundary rather than smoothly — so 20 calls can fire in the first millisecond and the 21st waits up to `timeout-duration: 100ms` before throwing. `max-concurrent-calls: 10` is a different currency: not calls per second but calls *at the same instant*. By Little's Law they connect — a bulkhead of 10 with an average call duration of 200 ms sustains `10 / 0.2 = 50` calls/s, which is why a bulkhead sized without reference to latency silently becomes the rate limiter.
```java
@Service
public class OrderClient {

    private final RestClient restClient;

    // Nesting is set by aspect ORDER, not by annotation position. Defaults (outermost first):
    //   Retry ( CircuitBreaker ( RateLimiter ( TimeLimiter ( Bulkhead ( method ) ) ) ) )
    // Consequence: a retry re-enters the circuit breaker, so retried failures are
    // counted again in the breaker window and open it sooner than raw traffic would.
    // Override with resilience4j.<pattern>.<pattern>-aspect-order if you need Retry inside.
    @CircuitBreaker(name = "orderServiceCB", fallbackMethod = "ordersFallback")
    @Retry(name = "orderServiceRetry")
    @Bulkhead(name = "orderServiceBH")
    @RateLimiter(name = "orderServiceRL")
    public List<Order> getOrders(String userId) {
        return restClient.get()
            .uri("http://order-service/orders?userId=" + userId)
            .retrieve()
            .body(new ParameterizedTypeReference<List<Order>>() {});
    }

    // Fallback signature must match original method + Throwable parameter
    public List<Order> ordersFallback(String userId, Throwable ex) {
        log.warn("Circuit breaker open for user={}: {}", userId, ex.getMessage());
        return Collections.emptyList(); // or cached data, or partial response
    }
}
```

### OpenFeign Client

```xml
<dependency>
    <groupId>org.springframework.cloud</groupId>
    <artifactId>spring-cloud-starter-openfeign</artifactId>
</dependency>
```

```java
@SpringBootApplication
@EnableFeignClients(basePackages = "com.example.clients")
public class Application { ... }
```

```java
@FeignClient(
    name = "inventory-service",           // must match spring.application.name in registry
    fallback = InventoryClientFallback.class,
    configuration = InventoryFeignConfig.class
)
public interface InventoryClient {

    @GetMapping("/inventory/{productId}")
    InventoryItem getInventory(@PathVariable String productId);

    @PostMapping("/inventory/reserve")
    ReservationResult reserve(@RequestBody ReservationRequest request);
}

// Fallback — called when circuit breaker is open or call throws
@Component
public class InventoryClientFallback implements InventoryClient {

    @Override
    public InventoryItem getInventory(String productId) {
        // Return cached or default data
        return InventoryItem.unavailable(productId);
    }

    @Override
    public ReservationResult reserve(ReservationRequest request) {
        throw new ServiceUnavailableException("Inventory service unavailable");
    }
}

// Custom error decoder — map HTTP error responses to domain exceptions
@Configuration
public class InventoryFeignConfig {

    @Bean
    public ErrorDecoder errorDecoder() {
        ErrorDecoder defaults = new ErrorDecoder.Default();
        return (methodKey, response) -> {
            if (response.status() == 404) {
                return new ProductNotFoundException("Product not found");
            }
            if (response.status() == 503) {
                // Feign rejects a null Request, and a bare null retryAfter is ambiguous (Long vs Date)
                return new RetryableException(
                    response.status(), "Service unavailable",
                    response.request().httpMethod(), (Long) null, response.request());
            }
            return defaults.decode(methodKey, response);
        };
    }
}
```

```yaml
# Feign timeout and Resilience4j integration.
# Everything lives under spring.cloud.openfeign.*; the old top-level feign.* prefix is gone.
spring:
  cloud:
    openfeign:
      circuitbreaker:
        enabled: true          # off by default; wraps every Feign method in a circuit breaker
      client:
        config:
          inventory-service:
            connect-timeout: 2000  # ms
            read-timeout: 5000     # ms
            logger-level: BASIC    # NONE, BASIC, HEADERS, FULL
          default:                 # applies to every client without a specific block
            read-timeout: 3000
```

### Spring Cloud LoadBalancer

```yaml
spring:
  cloud:
    loadbalancer:
      # default | zone-preference | health-check | request-based-sticky-session |
      # same-instance-preference | weighted | subset
      configurations: zone-preference
      cache:
        ttl: 35s              # default; deliberately > the Eureka heartbeat interval (30s)
        capacity: 256
```

```java
// Custom load balancing strategy — prefer instances in the same availability zone.
// The zone preference is a ServiceInstanceListSupplier, NOT a ReactorLoadBalancer:
// it filters the candidate list, then the (unchanged) RoundRobin balancer picks from it.
@Configuration
@LoadBalancerClient(name = "order-service", configuration = ZoneAwareLoadBalancerConfig.class)
public class LoadBalancerConfig {}

public class ZoneAwareLoadBalancerConfig {

    @Bean
    public ServiceInstanceListSupplier zonePreferenceSupplier(ConfigurableApplicationContext ctx) {
        return ServiceInstanceListSupplier.builder()
            .withDiscoveryClient()
            .withCaching()          // must precede withZonePreference: cache the raw list
            .withZonePreference()   // then filter by spring.cloud.loadbalancer.zone
            .build(ctx);
    }
}
```

### Eureka Server and Client

```java
@SpringBootApplication
@EnableEurekaServer
public class EurekaServerApplication { ... }
```

```yaml
# Eureka Server application.yml
server:
  port: 8761
eureka:
  instance:
    hostname: eureka-server
  client:
    register-with-eureka: false     # don't register itself
    fetch-registry: false
  server:
    enable-self-preservation: true  # do not evict instances during network partitions
    eviction-interval-timer-in-ms: 60000
```

```yaml
# Eureka Client (microservice) application.yml
eureka:
  instance:
    prefer-ip-address: true         # register with IP, not hostname (better for containers)
    instance-id: ${spring.application.name}:${server.port}:${random.uuid}
    lease-renewal-interval-in-seconds: 30   # heartbeat interval (default 30)
    lease-expiration-duration-in-seconds: 90 # removed from registry after 90s without heartbeat
  client:
    service-url:
      defaultZone: http://eureka-server:8761/eureka/
    registry-fetch-interval-seconds: 30     # refresh local registry cache every 30s
    instance-info-replication-interval-seconds: 30
```

### Micrometer Tracing

In a gateway-plus-services setup, tracing matters at each hop: the gateway starts or continues the trace, and every `RestClient`, `WebClient`, Feign, or Kafka call forwards the W3C `traceparent` header so the downstream span joins the same trace. Boot instruments those clients when a tracing bridge is on the classpath, and `management.tracing.propagation.type` switches the header format to B3 for older Zipkin clients. For a Brave-and-Zipkin setup, add `spring-boot-starter-zipkin` and point `management.tracing.export.zipkin.endpoint` at the collector. [Observability and Tracing](../observability_and_tracing/observability_and_tracing.md) owns the setup: the bridge and exporter dependencies, sampling, MDC log correlation, and manual spans.

---

## 7. Real-World Examples

**API Gateway as the single entry point.** A payments platform routes all external traffic through a Spring Cloud Gateway deployment (3 replicas). The gateway handles TLS termination, JWT authentication (GlobalFilter), per-client rate limiting (Redis token bucket, 1000 req/min per API key), and path-based routing to 12 downstream services. Downstream services are fully internal; they trust the `X-User-Id` and `X-User-Roles` headers injected by the gateway.

**Circuit breaker preventing cascade failure.** An inventory service starts responding slowly (GC pause causing 5-second latency). Without Resilience4j, the order service's thread pool fills with threads waiting for the inventory response, causing the order service to become unresponsive within seconds. With a circuit breaker (failure threshold 50%, window 10 calls, wait 60 seconds), the breaker opens after 5 failed calls, returning the fallback (empty inventory assumption) immediately. Order throughput is maintained at full capacity. After 60 seconds, the circuit enters HALF_OPEN, probes inventory with 5 test calls, finds it healthy, and closes.

**Feign client with retry for idempotent operations.** A notification service calls an SMS gateway. The gateway occasionally returns 503 on transient overload. The Feign client is configured with 3 retries, 500ms exponential backoff, retrying only on `ConnectException` and 503. Read timeout is 10 seconds (SMS gateway can be slow). Non-retryable exceptions (400 Bad Request, 401 Unauthorized) are decoded to domain exceptions and surfaced immediately without retry.

**Eureka in a multi-datacenter deployment.** Two AWS regions (us-east-1, eu-west-1) each run a Eureka server cluster. Services in each region register with their local Eureka server. Eureka servers peer-replicate to each other. In a regional failure, local services continue serving from their local registry (AP characteristic) with stale entries — acceptable because the traffic fails over at DNS/Route53 level anyway.

**Distributed tracing for incident investigation.** A customer reports a slow checkout (4 seconds). The team queries Zipkin with the trace ID that a gateway filter copies into an `X-Trace-Id` response header (Boot does not add one by default). The trace shows: Gateway (10ms) -> order-service (3900ms) -> inventory-service (3850ms). Inventory service span shows a slow database query (3800ms). The trace isolates the root cause in under 2 minutes; without tracing, the investigation would have taken hours of log grepping.

---

## 8. Tradeoffs

### Spring Cloud Gateway vs Nginx/Kong

| Dimension | Spring Cloud Gateway | Nginx/Kong |
|-----------|---------------------|-----------|
| Language | Java, integrated with Spring | C (Nginx), Lua plugins (Kong) |
| Latency | ~1–2ms overhead (JVM) | ~sub-millisecond (C) |
| Integration | Native Spring Security, Resilience4j, Actuator | Plugin ecosystem |
| Custom logic | Java code, full Spring context | Lua scripts (Kong), limited (Nginx) |
| Operational familiarity | Java team can maintain | Requires Nginx/Kong expertise |

### Resilience4j vs Hystrix

| Dimension | Resilience4j | Hystrix (Netflix, EOL) |
|-----------|-------------|----------------------|
| Threading model | Semaphore (default), thread pool optional | Thread pool per command |
| API style | Functional decorators, composable independently | One monolithic `HystrixCommand` object |
| Maintenance | Active | Maintenance-only since 2018 |
| Integration | Current Spring Boot, Micrometer metrics | No Jakarta EE path exists, so no Spring Boot 3 or 4 path either |

### Eureka vs Kubernetes Service Discovery

| Dimension | Eureka | Kubernetes Services + CoreDNS |
|-----------|--------|-------------------------------|
| Platform-specific | No (works anywhere) | Yes (K8s only) |
| Client-side load balancing | Yes (Spring Cloud LoadBalancer) | Server-side (kube-proxy) |
| Health checks | Heartbeat-based (self-reported) | Readiness probes (K8s controlled) |
| Recommendation | Non-K8s deployments; mixed environments | Pure K8s deployments; prefer native |

---

## 9. When to Use / When NOT to Use

**Use Spring Cloud Gateway when:**
- You need a programmable gateway with custom Java logic (auth, request transformation, dynamic routing).
- You are already in the Spring ecosystem and want a single operational model.
- You need reactive backpressure propagation from gateway to upstream clients.

**Do NOT use Spring Cloud Gateway when:**
- You need sub-millisecond gateway overhead for ultra-low-latency trading systems (use Nginx or hardware load balancers).
- Your team lacks Java expertise; Nginx/Kong are operationally simpler for non-Java teams.
- You are on Kubernetes and Istio or an AWS API Gateway already handles your routing needs.

**Use Resilience4j circuit breaker when:**
- Any downstream service call has a non-trivial failure rate or latency variance.
- Thread pool exhaustion from slow dependencies is a concern.
- You need a fallback response for degraded operation.

**Do NOT use Resilience4j when:**
- The operation is not idempotent and a retry would cause duplicate side effects (configure `ignore-exceptions` for non-retryable calls, or disable retry).
- The circuit breaker threshold is so low that it opens constantly (misconfiguration) — causing more harm than the underlying failures.

**Use Eureka when:**
- Running services on bare VMs or non-K8s containers where platform-native discovery is unavailable.
- You need client-side load balancing with zone awareness.

---

## 10. Common Pitfalls

### Pitfall 1: Blocking code inside a Gateway filter (thread starvation)

```java
// BROKEN: blocking database call on a Netty event loop thread.
// Reactor Netty has a small, fixed pool: max(4, CPU cores) event-loop threads.
// A single blocking call can stall hundreds of concurrent requests.
@Component
public class ApiKeyFilter implements GlobalFilter {

    private final ApiKeyRepository repo; // JPA repository

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String apiKey = exchange.getRequest().getHeaders().getFirst("X-API-Key");
        // WRONG: repo.findByKey() is a blocking JDBC call
        ApiKeyEntity entity = repo.findByKey(apiKey);
        if (entity == null) {
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }
        return chain.filter(exchange);
    }
}
```

```java
// FIXED: use reactive repository (R2DBC) or offload to a bounded scheduler
@Component
public class ApiKeyFilter implements GlobalFilter {

    private final ReactiveApiKeyRepository repo; // R2DBC reactive repository

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String apiKey = exchange.getRequest().getHeaders().getFirst("X-API-Key");
        return repo.findByKey(apiKey)
            .switchIfEmpty(Mono.error(new UnauthorizedException("Invalid API key")))
            .flatMap(entity -> chain.filter(exchange))
            .onErrorResume(UnauthorizedException.class, ex -> {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            });
    }
}

// Alternative for truly unavoidable blocking calls:
// Mono.fromCallable(() -> blockingRepo.findByKey(apiKey))
//     .subscribeOn(Schedulers.boundedElastic())  // offload to dedicated thread pool
//     .flatMap(entity -> chain.filter(exchange))
```

### Pitfall 2: Circuit breaker open but no fallback defined

```java
// BROKEN: circuit breaker opens, but no fallback method exists.
// Resilience4j throws CallNotPermittedException with a 500 Internal Server Error.
// The caller gets no useful error information and cannot distinguish "service down"
// from "application bug".
@CircuitBreaker(name = "inventoryServiceCB")  // no fallbackMethod
public InventoryItem checkInventory(String productId) {
    return inventoryClient.getInventory(productId);
}
```

```java
// FIXED: always define a fallback; distinguish between circuit-open and other failures
@CircuitBreaker(name = "inventoryServiceCB", fallbackMethod = "inventoryFallback")
public InventoryItem checkInventory(String productId) {
    return inventoryClient.getInventory(productId);
}

public InventoryItem inventoryFallback(String productId, CallNotPermittedException ex) {
    // Circuit is open — return cached data or a safe default
    log.warn("Circuit open for inventory-service, productId={}", productId);
    return InventoryItem.defaultAvailable(productId); // assume available, verify at order time
}

public InventoryItem inventoryFallback(String productId, Throwable ex) {
    // General fallback for all other exceptions
    log.error("Inventory service error for productId={}: {}", productId, ex.getMessage());
    return InventoryItem.unknown(productId);
}
```

### Pitfall 3: Feign client not using LoadBalancer (hardcoded URL)

```java
// BROKEN: hardcoded URL bypasses service discovery and client-side load balancing.
// No circuit breaker, no retry, no LoadBalancer integration.
@FeignClient(name = "inventory-client", url = "http://192.168.1.20:8082")
public interface InventoryClient {
    @GetMapping("/inventory/{id}")
    InventoryItem getInventory(@PathVariable String id);
}
```

```java
// FIXED: use the service name registered in Eureka; Spring Cloud LoadBalancer resolves it
// The 'name' must match spring.application.name of the target service.
// Do NOT specify 'url'; let LoadBalancer resolve from the registry.
@FeignClient(
    name = "inventory-service",          // matches Eureka registration name
    fallback = InventoryClientFallback.class
)
public interface InventoryClient {
    @GetMapping("/inventory/{id}")
    InventoryItem getInventory(@PathVariable String id);
}

// Also ensure @EnableFeignClients is on the main application class
// and spring-cloud-starter-loadbalancer is on the classpath
```

### Pitfall 4: Circuit breaker threshold too sensitive — constant false opens

```yaml
# BROKEN: minimum-number-of-calls too low; circuit opens on the first failure,
# causing production services to flap between CLOSED and OPEN constantly.
resilience4j:
  circuitbreaker:
    instances:
      paymentServiceCB:
        sliding-window-size: 2         # only 2 calls in window -- too small
        failure-rate-threshold: 50     # 1 failure out of 2 = circuit opens
        minimum-number-of-calls: 1     # opens on the very first failure
```

```yaml
# FIXED: meaningful window size and minimum call count
resilience4j:
  circuitbreaker:
    instances:
      paymentServiceCB:
        sliding-window-size: 20        # evaluate last 20 calls
        failure-rate-threshold: 50     # open if >= 10 of last 20 calls fail
        minimum-number-of-calls: 10    # need at least 10 calls before any evaluation
        wait-duration-in-open-state: 30s
        permitted-number-of-calls-in-half-open-state: 5
        slow-call-rate-threshold: 80
        slow-call-duration-threshold: 3000ms
```

### Pitfall 5: Eureka self-preservation mode causing stale instances

```
# SCENARIO: Network partition between Eureka server and 5 out of 10 service instances.
# Eureka server stops receiving heartbeats from 5 instances.
# Self-preservation mode activates: Eureka refuses to evict instances even without heartbeats.
# Result: clients in the healthy partition continue receiving stale instance entries
# for the 5 unavailable instances, causing ~50% of requests to fail.

# This is the AP trade-off: Eureka chose availability (keeping entries) over consistency
# (removing stale entries). This is correct behavior for most network partitions
# (which are transient), but confusing in permanent failure scenarios.
```

```yaml
# For production environments where you prefer faster eviction (accept false negatives):
eureka:
  server:
    enable-self-preservation: false   # WARNING: may evict healthy instances during network blips
    eviction-interval-timer-in-ms: 5000

# Better approach: combine self-preservation with client-side circuit breakers.
# Eureka retains the entry (AP); Resilience4j circuit breaker detects the actual failure
# and stops routing to the bad instance. The two mechanisms complement each other.
```

### Pitfall 6: Missing trace propagation in async/parallel code

```java
// BROKEN: trace context is lost when crossing thread boundaries with CompletableFuture
@Service
public class OrderService {

    public OrderSummary getOrderSummary(String orderId) {
        // Both calls run on a common ForkJoinPool — trace context is NOT propagated
        CompletableFuture<Order> orderFuture =
            CompletableFuture.supplyAsync(() -> orderClient.getOrder(orderId));
        CompletableFuture<Payment> paymentFuture =
            CompletableFuture.supplyAsync(() -> paymentClient.getPayment(orderId));
        // The spans for these calls will appear disconnected in Zipkin
        return new OrderSummary(orderFuture.join(), paymentFuture.join());
    }
}
```

```java
// FIXED: use Micrometer's context-propagating executor wrapper
@Configuration
public class AsyncConfig {

    @Bean
    public ExecutorService tracingExecutor() {
        // Captures ThreadLocal context (current Observation and span) at submit time
        return ContextExecutorService.wrap(
            Executors.newFixedThreadPool(10),
            ContextSnapshotFactory.builder().build()
        );
    }
}

@Service
public class OrderService {

    private final Executor tracingExecutor;

    public OrderSummary getOrderSummary(String orderId) {
        CompletableFuture<Order> orderFuture =
            CompletableFuture.supplyAsync(
                () -> orderClient.getOrder(orderId), tracingExecutor);  // propagates trace
        CompletableFuture<Payment> paymentFuture =
            CompletableFuture.supplyAsync(
                () -> paymentClient.getPayment(orderId), tracingExecutor);
        return new OrderSummary(orderFuture.join(), paymentFuture.join());
    }
}
```

### Pitfall 7: A contract-test suite pinned to the Spring Cloud BOM

A team runs consumer-driven contract tests with `spring-cloud-starter-contract-verifier` and
stubs downstreams with `@AutoConfigureWireMock` from `spring-cloud-contract-wiremock`, all
versioned by `spring-cloud-dependencies`. On 2026-07-06 Spring transferred Spring Cloud
Contract to its original lead, Marcin Grzejszczak, under Stubborn.sh. Spring removed it from
all future Spring Cloud release trains and stopped shipping updates for it in the active ones.
The next train bump leaves these artifacts with no version from the BOM, and the current train
gets no fixes for them, so the test suite has no upgrade path inside Spring Cloud.

Fix: move contract tests to Stubborn.sh with an explicit version, and stub plain downstream
calls with WireMock itself (`org.wiremock:wiremock-standalone`, test scope) through its
JUnit 5 `WireMockExtension`, which does not depend on any Spring Cloud artifact.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|------|------|-------|
| spring-cloud-starter-gateway-server-webflux | API Gateway (reactive, Netty) | Routes under `spring.cloud.gateway.server.webflux.*` |
| spring-cloud-starter-gateway-server-webmvc | API Gateway (blocking, Servlet) | Same filters on Spring MVC; pairs well with virtual threads. -> Deep dive: [gateway_server_webmvc.md](gateway_server_webmvc.md) |
| spring-cloud-starter-circuitbreaker-resilience4j | Circuit breaker, retry, rate limiter | The `CircuitBreaker` gateway filter needs this on the classpath |
| `@Retryable` | Core declarative retry (`org.springframework.resilience.annotation`) | Framework 7, no extra dependency; enable with `@EnableResilientMethods`. `maxRetries` counts retries, unlike Spring Retry's `maxAttempts` |
| `@ConcurrencyLimit` | Core concurrency cap on a method | `@ConcurrencyLimit(1)` acts as an exclusive lock on the bean instance |
| `@EnableResilientMethods` | Enables both core resilience annotations | Or register `RetryAnnotationBeanPostProcessor` and `ConcurrencyLimitBeanPostProcessor` individually |
| `RetryTemplate` | Programmatic core retry | `invoke()` rethrows the original exception, `execute()` wraps history in `RetryException` |
| `RetryPolicy` | Builder for retry rules | `includes`, `excludes`, `maxRetries`, `delay`, `jitter`, `multiplier`, `maxDelay` |
| `RetryListener` | Retry event hook for metrics | Compose several with `CompositeRetryListener` |
| spring-cloud-starter-openfeign | Declarative HTTP client | Integrates with LoadBalancer and Resilience4j |
| spring-cloud-starter-loadbalancer | Client-side load balancing | Resolves `lb://` URIs from any `DiscoveryClient` |
| spring-cloud-starter-netflix-eureka-server | Service registry server | AP system; peer-to-peer replication |
| spring-cloud-starter-netflix-eureka-client | Service registry client | Self-registration, heartbeat |
| spring-boot-starter-zipkin | Boot 4 starter for Brave tracing with Zipkin export | Endpoint under `management.tracing.export.zipkin.*` |
| micrometer-tracing-bridge-brave | Brave tracer behind Micrometer Tracing | Boot produces W3C `traceparent` by default; set `management.tracing.propagation.type` for B3 |
| zipkin-reporter-brave | Zipkin span exporter | Sends spans to Zipkin over HTTP in batches |
| micrometer-tracing-bridge-otel | OpenTelemetry bridge | Use for Jaeger/OTLP export |
| Redis | Rate limiter backend for Gateway | `spring-boot-starter-data-redis-reactive` required |
| Zipkin / Jaeger | Distributed trace UI and storage | Zipkin: simpler; Jaeger: more features, CNCF |
| `org.wiremock:wiremock-standalone` 3.13.x | HTTP stub for downstream services in tests | JUnit 5 `WireMockExtension` with `dynamicPort()`; no Spring Cloud dependency |
| Spring Cloud Contract (Stubborn.sh) | Consumer-driven contract tests | Left the Spring portfolio on 2026-07-06; not in any future Spring Cloud train, so pin its version yourself |

---

## 12. Interview Questions with Answers

**Q: What is the role of Spring Cloud Gateway and how does it differ from a traditional reverse proxy like Nginx?**
**Short:** Spring Cloud Gateway runs Java filters inside a Spring app (WebFlux or WebMVC flavour); Nginx runs static declarative config.
Spring Cloud Gateway is a programmable API gateway that ships in two flavours: a reactive one on Spring WebFlux and Project Reactor, and a servlet one on Spring MVC. Unlike Nginx, which is configured with static declarative rules, Spring Cloud Gateway executes Java code in filters and predicates, enabling dynamic routing, deep Spring Security integration, service-discovery-aware load balancing via `lb://` URIs, and full access to the Spring application context. The tradeoff is performance: Nginx has lower latency (C vs JVM) for simple proxying. Gateway is preferred when routing logic requires custom Java code or deep Spring ecosystem integration.

**Q: What is the difference between GlobalFilter and GatewayFilter in Spring Cloud Gateway?**
**Short:** A GlobalFilter runs on every route; a GatewayFilter applies only to routes that explicitly declare it.
A `GlobalFilter` applies to all routes defined in the gateway. It is implemented as a Spring bean and executes for every matched request. Common uses: authentication, correlation ID injection, request/response logging. A `GatewayFilter` applies only to specific routes where it is declared in the route configuration. Built-in `GatewayFilter` implementations (RewritePath, AddRequestHeader, CircuitBreaker, RequestRateLimiter) are configured per-route in `application.yml` or Java route definitions. Custom `GatewayFilter` implementations can be reused across routes by referencing them by name in the filter configuration.

**Q: What are the circuit breaker states, and what role does the HALF_OPEN state play?**
**Short:** HALF_OPEN lets a limited number of test calls through after OPEN to probe recovery before fully closing.
A Resilience4j circuit breaker has three states. CLOSED is the normal operating state: all calls proceed and results are measured against the sliding window. OPEN means the failure (or slow-call) rate has crossed the configured threshold: all calls fail immediately without reaching the downstream service, and the configured fallback is returned. After `waitDurationInOpenState` elapses, the circuit automatically transitions to HALF_OPEN. In HALF_OPEN, a limited number of test calls (`permittedNumberOfCallsInHalfOpenState`, e.g., 5) are allowed through. If the failure rate among test calls is below the threshold, the circuit closes; otherwise it returns to OPEN. HALF_OPEN implements the probe-and-recover pattern: it avoids thundering herd on a recovering service by limiting test traffic.

**Q: How does Spring Cloud LoadBalancer work and what replaced Netflix Ribbon?**
**Short:** Spring Cloud LoadBalancer replaced Netflix Ribbon, resolving lb:// URIs via a cached service instance list.
Spring Cloud LoadBalancer is the official replacement for Netflix Ribbon (removed in Spring Cloud 2020.0). When a `RestClient`, `WebClient`, or Feign client uses a `lb://service-name` URI, Spring Cloud LoadBalancer intercepts the request, queries the local service instance cache (populated from Eureka, Consul, or Kubernetes), selects an instance using the configured strategy (default: RoundRobin), and substitutes the real host/port. The instance list is cached locally with `spring.cloud.loadbalancer.cache.ttl`, default 35 seconds — deliberately longer than Eureka's 30-second heartbeat so a healthy instance is never briefly missing from the cache. Customisation has two distinct extension points, and picking the wrong one is the usual mistake: to change *which candidates are eligible* (zone preference, health checks, sticky sessions, subsetting) supply a `ServiceInstanceListSupplier` bean, normally via `ServiceInstanceListSupplier.builder()`; only to change *how one is chosen from the candidates* do you supply a `ReactorLoadBalancer<ServiceInstance>` bean. Several are also selectable without code through `spring.cloud.loadbalancer.configurations` (`default`, `zone-preference`, `health-check`, `weighted`, `subset`, and others).

**Q: How do you configure OpenFeign to integrate with Resilience4j circuit breaker?**
**Short:** Set spring.cloud.openfeign.circuitbreaker.enabled=true, which wraps every Feign method in a circuit breaker.
Set `spring.cloud.openfeign.circuitbreaker.enabled=true` — it is false by default. This wraps every `@FeignClient` method in a circuit breaker whose id comes from `Feign.configKey(interfaceType, method)`, then strips every non-alphanumeric character because `spring.cloud.openfeign.circuitbreaker.alphanumeric-ids.enabled` defaults to true. So `InventoryClient#getInventory(String)` becomes the id `InventoryClientgetInventoryString`, and that — not the `@FeignClient` name — is what you must use as the `resilience4j.circuitbreaker.instances.<id>` key. Set `alphanumeric-ids.enabled=false` to get the punctuated form back. Provide a fallback with `fallback = FallbackClass.class` (or `fallbackFactory` when you need the causing `Throwable`); the fallback must implement the Feign interface and be a Spring bean. Timeouts are configured separately via `spring.cloud.openfeign.client.config.<clientName>.connect-timeout` and `read-timeout`.

**Q: Why is Eureka described as an AP system in CAP theorem terms?**
**Short:** Eureka favors Availability and Partition Tolerance, serving stale registry data rather than no data at all.
Eureka prioritizes Availability and Partition Tolerance over Consistency. Each Eureka server node maintains a full copy of the registry and replicates to peers. During a network partition, nodes do not stop serving registry data — they continue serving potentially stale information rather than refusing responses (which would sacrifice Availability). This is the correct trade-off for service discovery: a client that receives a stale (but mostly correct) registry and has a circuit breaker is more resilient than a client that gets no registry data at all. Eureka's self-preservation mode further reinforces the AP stance by refusing to evict instances when heartbeat loss exceeds a threshold, assuming a network issue rather than mass instance failure.

**Q: What is the difference between Micrometer Tracing and Spring Cloud Sleuth?**
**Short:** Micrometer Tracing replaced Spring Cloud Sleuth from Boot 3.0 onward, adding vendor-neutral Brave/OTel support.
Spring Cloud Sleuth (last line 3.1, shipped through the Spring Cloud 2021.0.x train for Boot 2.6 and 2.7) provided distributed tracing by auto-configuring Brave (B3 propagation) and automatically injecting trace and span IDs into log MDC and HTTP headers. From Spring Boot 3.0 and Spring Cloud 2022.0 onward, Sleuth is replaced by Micrometer Tracing. Micrometer Tracing is vendor-neutral: it supports both Brave (Zipkin/B3) and OpenTelemetry bridges. The API (`Tracer`, `Span`, `Observation`) is part of Micrometer core. Auto-configuration is handled by Spring Boot actuator auto-configuration, not a separate Spring Cloud module. Migration from Sleuth to Micrometer Tracing requires changing dependencies and replacing `spring.sleuth.*` properties with `management.tracing.*`.

**Q: How does B3 propagation work and what headers are involved?**
**Short:** B3 propagates trace context via X-B3-TraceId, SpanId, ParentSpanId, and Sampled headers across HTTP calls.
B3 is a trace context propagation format originated by Zipkin. Four headers carry context across HTTP calls: `X-B3-TraceId` — a 64-bit or 128-bit hex string identifying the entire distributed trace (same across all services for one logical request); `X-B3-SpanId` — a 64-bit hex string identifying the current unit of work (changes at each service boundary); `X-B3-ParentSpanId` — the span ID of the caller (used to build the trace tree); `X-B3-Sampled` — 1 or 0, indicating whether this trace should be recorded. Every service must propagate these headers to all downstream calls; missing propagation creates disconnected traces. In async code (CompletableFuture, reactive pipelines), the trace context must be explicitly transferred to the new thread/scheduler. Spring Boot with Micrometer Tracing does not send B3 by default: it produces the W3C `traceparent` header and accepts W3C, B3 and B3 multi-header on input. Set `management.tracing.propagation.type=B3` only when a downstream tracer reads nothing else.

**Q: How would you implement weighted canary routing in Spring Cloud Gateway?**
**Short:** Define two routes sharing a Weight predicate group so Gateway splits traffic by percentage between them.
Use the Weight predicate. Define two routes with the same path predicate but different URIs and weights:
```yaml
routes:
  - id: stable
    uri: lb://order-service-v1
    predicates:
      - Path=/api/orders/**
      - Weight=orders-group, 90
  - id: canary
    uri: lb://order-service-v2
    predicates:
      - Path=/api/orders/**
      - Weight=orders-group, 10
```
Gateway distributes 90% of traffic to v1 and 10% to v2. The weight is resolved per-request using a consistent random selection within the group. This enables incremental rollout: start at 5%, monitor error rates and latency via Micrometer metrics, increase to 50%, then 100%.

**Q: What is a Bulkhead in Resilience4j and when would you use it over a circuit breaker?**
**Short:** A Bulkhead proactively limits concurrent calls to a dependency, while a circuit breaker reacts after failures.
A Bulkhead limits the number of concurrent calls to a dependency. The semaphore bulkhead blocks callers that exceed the limit (up to a configurable wait duration) and rejects them with `BulkheadFullException`. The thread pool bulkhead provides isolation via a dedicated thread pool (similar to Hystrix). A circuit breaker is reactive — it opens after failures are detected. A bulkhead is proactive — it prevents thread pool exhaustion before failures occur. Use both together: the bulkhead prevents the thread pool from being consumed by slow calls; the circuit breaker stops calling a service that has started failing. For services with high latency variance, a bulkhead with a tight concurrency limit (10–20) combined with a circuit breaker provides defense in depth.

**Q: How does the RequestRateLimiter filter work in Spring Cloud Gateway?**
**Short:** RequestRateLimiter uses a Redis-backed token bucket, checked atomically via Lua, returning 429 when exceeded.
The built-in `RequestRateLimiter` filter uses a token bucket algorithm backed by Redis (via `spring-boot-starter-data-redis-reactive`). Configuration: `replenishRate` (tokens added per second), `burstCapacity` (maximum tokens in the bucket), `requestedTokens` (tokens consumed per request, default 1). A `KeyResolver` bean determines the rate limit key (by IP, by user ID, by API key). The filter uses a Lua script in Redis to atomically check and decrement the token count. Requests that exceed the rate return 429 Too Many Requests. Redis ensures consistent rate limiting across multiple Gateway instances sharing the same Redis instance.

**Q: What happens when a Feign client method throws an exception vs. returns an error HTTP response?**
**Short:** FeignException isn't retried by default; a custom ErrorDecoder must map specific statuses to RetryableException.
By default, Feign maps HTTP 4xx/5xx responses to `FeignException` subclasses. This does NOT trigger Resilience4j retry by default because `FeignException` is not in the `retry-exceptions` list. To retry on 503, configure a custom `ErrorDecoder` that maps 503 to a `RetryableException`, and put `feign.RetryableException` in `retry-exceptions`. I/O errors take the same path: Feign catches the `IOException` (a `ConnectException` or a `SocketTimeoutException`) and throws a `RetryableException` that wraps it. Resilience4j matches the thrown type, so listing `java.net.SocketTimeoutException` in `retry-exceptions` never matches a Feign call. The gotcha: if you configure retry on `FeignException`, ALL Feign errors trigger retry, including 400 Bad Request — which is never retryable and will just waste resources. Always configure specific exception types and ignore client-error exceptions explicitly.

**Q: How would you implement rate limiting per user rather than per IP in Spring Cloud Gateway?**
**Short:** Implement a custom KeyResolver bean that extracts the authenticated user id instead of the client IP.
Implement a custom `KeyResolver` bean that extracts the user identifier from the request context. If the gateway validates JWT tokens (via a GlobalFilter), the user ID is available as a request attribute:
```java
@Bean
public KeyResolver userKeyResolver() {
    return exchange -> {
        String userId = exchange.getRequest().getHeaders().getFirst("X-User-Id");
        // X-User-Id injected by the auth GlobalFilter after JWT validation
        return userId != null
            ? Mono.just(userId)
            : Mono.just("anonymous:" +
                exchange.getRequest().getRemoteAddress().getAddress().getHostAddress());
    };
}
```
Configure the `RequestRateLimiter` filter to reference this bean via SpEL: `key-resolver: "#{@userKeyResolver}"`. Authenticated users get per-user limits (e.g., 100 req/s); anonymous requests get per-IP limits.

**Q: How do you test a Spring Cloud Gateway route without starting a real downstream service?**
**Short:** Boot the gateway with `@SpringBootTest`, point the route URI at a WireMock server on a random port, and assert through `WebTestClient`.
Start the full gateway with `@SpringBootTest(webEnvironment = RANDOM_PORT)`, run WireMock (`org.wiremock:wiremock-standalone`, test scope) on a dynamic port through its JUnit 5 `WireMockExtension`, and inject that port into the route URI with `@DynamicPropertySource`. The request then goes through the real predicates and filter chain and lands on the stub. Do not reach for `@AutoConfigureWireMock` from `spring-cloud-contract-wiremock`: Spring Cloud Contract moved to Stubborn.sh on 2026-07-06 and is out of all future Spring Cloud trains. On Boot 4, `@SpringBootTest` alone no longer provides web test client beans, so add `@AutoConfigureWebTestClient`. [Spring Testing](../spring_testing/spring_testing.md) covers `@DynamicPropertySource` and the Boot 4 test client annotations.
```java
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureWebTestClient
class GatewayRouteTest {
    @RegisterExtension
    static WireMockExtension orders = WireMockExtension.newInstance()
        .options(wireMockConfig().dynamicPort()).build();

    @DynamicPropertySource
    static void routes(DynamicPropertyRegistry registry) {
        // the route is declared as uri: ${downstream.orders-uri}
        registry.add("downstream.orders-uri", orders::baseUrl);
    }

    @Autowired WebTestClient webTestClient;

    @Test
    void orderRouteForwardsCorrectly() {
        orders.stubFor(get(urlEqualTo("/orders/123")).willReturn(okJson("{\"id\":\"123\"}")));
        webTestClient.get().uri("/api/orders/123")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + validToken)
            .exchange()
            .expectStatus().isOk()
            .expectBody().jsonPath("$.id").isEqualTo("123");
    }
}
```

**Q: What is slow call circuit breaking, and why does it matter in production?**
**Short:** Resilience4j can count calls exceeding a duration threshold as failures even when they return 200 OK.
In addition to failure rate thresholds, Resilience4j allows configuring a `slowCallRateThreshold` and `slowCallDurationThreshold`. A call is considered "slow" (and counted as a negative signal) if it exceeds the duration threshold (e.g., 2000ms) even if it returns a 200 OK. This matters because a dependency that consistently responds in 3 seconds is effectively a failure from the caller's perspective — it ties up resources, adds latency to the user response, and can exhaust thread pools just as a full failure would. By treating slow calls like failures, the circuit breaker opens before the downstream service fully fails, enabling the fallback to serve fast degraded responses rather than slow partial responses.

**Q: What's the difference between Resilience4j's semaphore bulkhead and thread-pool bulkhead, and which should you default to?**
**Short:** The semaphore bulkhead is cheap but callers can still wait; the thread-pool bulkhead fully isolates callers.
The semaphore bulkhead limits concurrent calls with an in-memory counter, while the thread-pool bulkhead isolates calls onto a dedicated thread pool. The semaphore variant is cheap — no thread creation, sub-microsecond overhead — but the caller's own thread still waits for a permit up to `maxWaitDuration`, so a genuinely hung call can still tie up caller threads once that wait elapses. The thread-pool variant fully decouples the caller from a stuck call: the caller gets a `Future` back immediately and the bulkhead's own pool absorbs the block, at the cost of thread-context-switch overhead and a fixed memory footprint per pool. Resilience4j defaults to the semaphore bulkhead because most Spring MVC/WebFlux call sites are already synchronous or reactive and don't want another thread hop; reserve the thread-pool bulkhead for unavoidable blocking calls (e.g., a legacy JDBC call invoked from a reactive pipeline) where true thread isolation outweighs the extra overhead.

**Q: What is the risk of retrying a non-idempotent operation like a POST that creates an order, and how do you make it safe?**
**Short:** Blind retries of a non-idempotent POST can duplicate side effects; use an idempotency key to make it safe.
Retrying a non-idempotent POST can create duplicate side effects, such as two orders billed for one purchase. Resilience4j's `@Retry` annotation and Spring Cloud Gateway's Retry filter both retry blindly by exception type or HTTP status — neither has any concept of whether the first attempt already reached the server and mutated state before the connection dropped. The safe pattern is to restrict automatic retries to safe methods (`GET`, `HEAD`) by default, and for POST/PUT operations that must be retried, require an idempotency key: the client generates a unique key per logical operation, the server persists `key -> result`, and a retried request carrying the same key returns the cached result instead of re-executing the side effect. In Spring Cloud Gateway, configure the Retry filter's `methods` argument to `GET, HEAD` and only extend it to write methods once the downstream service implements idempotency-key deduplication.

**Q: Why was Netflix Hystrix retired in favor of Resilience4j, and what changed architecturally?**
**Short:** Hystrix entered maintenance mode in 2018; Resilience4j replaced it with lightweight, independently configurable decorators.
Netflix put Hystrix into maintenance-only mode in 2018, and Resilience4j replaced it as the actively maintained standard. Architecturally, Hystrix isolated every command in its own dedicated thread pool by default, giving strong isolation but adding thread-context-switch overhead and memory cost per command; Resilience4j defaults to a lightweight semaphore-based bulkhead and composes circuit breaker, retry, rate limiter, bulkhead, and time limiter as separate, independently configurable decorators instead of one monolithic command object. Resilience4j also builds directly on functional interfaces (`Supplier`, `CompletionStage`) and integrates natively with Micrometer for metrics, whereas Hystrix predates both. In practice Resilience4j is the only option: Hystrix never made the `javax` to `jakarta` transition, so there is no Spring Boot 3 or 4 support path and none is coming. Read it as a lifecycle lesson rather than a library comparison — a dependency that stops shipping releases does not fail on the day it is archived, it fails on the day a platform baseline moves underneath it, which is exactly what the Jakarta namespace change did.

**Q: Framework 7 ships `@Retryable` in core and Spring Retry has one too — what actually goes wrong if you import the wrong one?**
**Short:** Your retry budget silently changes by one, because core counts maxRetries after the first call while Spring Retry's maxAttempts includes it.

Nothing fails to compile, which is the whole problem. The two annotations share a simple name across different packages — core's is `org.springframework.resilience.annotation.Retryable` — and they name the same idea differently: Spring Retry's `maxAttempts` counts total invocations, core's `maxRetries` counts only the retries after the initial call. So `maxAttempts = 3` gives three calls and `maxRetries = 3` gives four. An IDE auto-import that picks the wrong one leaves valid code with a quietly different retry budget, and on a slow downstream that off-by-one is the difference between a tolerable tail and a saturated pool. The core annotation also needs `@EnableResilientMethods` (or a `RetryAnnotationBeanPostProcessor` bean) to do anything at all, so the other failure mode is the reverse: the annotation is correct, nothing enables it, and the method silently never retries. Pick one library per codebase, and check the import first whenever a retry count looks off by one.

**Q: Now that Framework 7 has `@Retryable` and `@ConcurrencyLimit`, when do you still need Resilience4j?**
**Short:** Whenever you need a circuit breaker, rate limiter, time limiter, or thread-pool bulkhead — the core annotations only do retry and a concurrency cap.

Keep Resilience4j for anything with state or a window. The core annotations are deliberately narrow: `@Retryable` re-invokes a failing method with backoff and jitter, and `@ConcurrencyLimit(n)` caps how many threads may be inside a method at once (with `n = 1` acting as an exclusive lock on the bean). Neither remembers anything between calls, so neither can implement a **circuit breaker** — which needs a sliding window of results, a failure-rate and slow-call-rate threshold, and CLOSED/OPEN/HALF_OPEN transitions. The same goes for a rate limiter, a time limiter, and a thread-pool bulkhead that genuinely hands the blocking call to another thread. The practical split: reach for core for a single flaky dependency where a retry and a concurrency cap are the whole answer, and it costs you no dependency at all; reach for Resilience4j the moment you need to stop calling a broken service rather than merely call it more carefully. They compose — a core `@ConcurrencyLimit` around a Resilience4j-wrapped call is perfectly reasonable — but pick per concern, not per project.

**Q: What actually decides which Spring Boot version a Spring Cloud service runs?**
**Short:** Your Boot parent or Boot BOM alone: spring-cloud-dependencies manages no Boot artifact, and an unsupported train stops the application at startup.

The Boot parent or `spring-boot-dependencies` decides it. `spring-cloud-dependencies` manages no `org.springframework.boot` or `org.springframework` artifact, so swapping the order of the two BOMs changes nothing. Each train patch is built against one Boot patch, which is where the belief that the train "pins" Boot comes from. The dependency runs the other way: the Boot minor picks the train. Paddington (2026.0.x, GA 2026-11-20) supports Boot 4.2.x, and Oakwood (2025.1.x) supports Boot 4.0.x and, from 2025.1.2, 4.1.x. A Boot minor outside the range compiles, because versions resolve at build time and Java links classes at run time. The Spring Cloud compatibility verifier then stops startup and lists the supported versions. Import order does matter for a BOM that shares artifacts with Boot, such as Google's `libraries-bom`, where Maven takes the first import. Move Boot and the train in one change, and verify the pair with an integration test that starts your real Gateway or Config-client context.

---

## 13. Best Practices

1. Never write blocking code inside a Spring Cloud Gateway filter. Use reactive repositories (R2DBC), `Mono.fromCallable(...).subscribeOn(Schedulers.boundedElastic())`, or pre-compute and cache the blocking result.
2. Always define a fallback method for every `@CircuitBreaker` annotation. Use overloaded fallback signatures to distinguish between circuit-open exceptions (`CallNotPermittedException`) and other errors.
3. Set `minimum-number-of-calls` to at least 10 for circuit breakers in production. A circuit that opens on 1 failure causes more harm than a slow service.
4. Address services by registry name: `lb://service-name` in Gateway routes and the `name` attribute (with no `url`) in `@FeignClient`. Never hardcode IP addresses or hostnames that bypass service discovery.
5. Size `sliding-window-size` and `minimum-number-of-calls` for circuit breakers from actual traffic volume. Low-traffic services need smaller windows; high-traffic services need larger windows.
6. Use a `KeyResolver` that identifies users (not just IPs) for rate limiting in Gateway. Shared NAT IPs can cause many legitimate users to be rate-limited together.
7. Set sampling probability to 0.1–0.2 (10–20%) in production for Micrometer Tracing. 100% sampling at high traffic volumes can overwhelm the Zipkin/Jaeger collector. Use higher sampling rates for specific services under investigation.
8. Propagate trace context in all async code paths (CompletableFuture, virtual threads, reactive pipelines) using context-propagating executor wrappers.
9. Monitor circuit breaker state transitions as metrics. `resilience4j.circuitbreaker.state` exposed via Micrometer should trigger alerts when any circuit enters OPEN state.
10. Use `@LoadBalancerClient` configuration to implement zone-aware routing in multi-AZ deployments. This reduces cross-AZ network costs and latency.
11. In Kubernetes, consider replacing Eureka with Kubernetes service discovery (`spring-cloud-starter-kubernetes-discoveryclient`). The platform already maintains a service registry; running Eureka duplicates it.
12. Configure Gateway route timeouts explicitly with `spring.cloud.gateway.server.webflux.httpclient.connect-timeout` and `response-timeout` (per-route override: the `response-timeout` route metadata key). Without a response timeout a route holds the connection open indefinitely, and no circuit breaker will help because the call never completes to be counted as a failure.
13. Use structured logging with trace ID and span ID in every log line. Configure `logging.pattern.level` to include `%X{traceId}` and `%X{spanId}` so logs are correlated with traces in Kibana.

---

## 14. Case Study

### Scenario: Building a Resilient API Gateway for a 20-Service E-Commerce Platform

**Context.** A mid-size e-commerce company has 20 microservices serving a mobile app and web frontend. Traffic peaks at 5,000 requests per second during sale events. The previous architecture had each frontend client calling services directly, resulting in: CORS configuration scattered across 20 services, JWT validation logic duplicated in 15 services, three production incidents in 6 months caused by a slow recommendation service cascading to the product service.

**Architecture decision.** Introduce Spring Cloud Gateway as the single entry point. All JWT validation and CORS handling moved to the gateway. Resilience4j circuit breakers added at the gateway level for high-risk dependencies. OpenFeign with Resilience4j used for inter-service calls. Eureka for service discovery. Micrometer Tracing with Zipkin for observability.

**Implementation.**

Gateway routing and circuit breaker for the recommendation service:
```yaml
spring.cloud.gateway.server.webflux:
  routes:
    - id: product-service
      uri: lb://product-service
      predicates:
        - Path=/api/products/**
      filters:
        - StripPrefix=1
        - name: CircuitBreaker
          args:
            name: productServiceCB
            fallbackUri: forward:/fallback/products
        - name: RequestRateLimiter
          args:
            redis-rate-limiter.replenishRate: 500
            redis-rate-limiter.burstCapacity: 1000
            key-resolver: "#{@userKeyResolver}"

    - id: recommendation-service
      uri: lb://recommendation-service
      predicates:
        - Path=/api/recommendations/**
      filters:
        - StripPrefix=1
        - name: CircuitBreaker
          args:
            name: recommendationServiceCB
            fallbackUri: forward:/fallback/recommendations
            statusCodes: 500, 503, 504

resilience4j:
  circuitbreaker:
    instances:
      recommendationServiceCB:
        sliding-window-size: 20
        failure-rate-threshold: 40        # lower threshold: recommendations are non-critical
        slow-call-rate-threshold: 40      # 8 of 20 slow is already enough to trip
        slow-call-duration-threshold: 1500ms  # 1.5s is already too slow for recommendations
        wait-duration-in-open-state: 30s
        minimum-number-of-calls: 10
```

Fallback controller on the gateway:
```java
@RestController
public class FallbackController {

    @GetMapping("/fallback/recommendations")
    public ResponseEntity<List<Object>> recommendationsFallback() {
        // Return empty list; frontend shows "no recommendations" gracefully
        return ResponseEntity.ok()
            .header("X-Fallback", "true")
            .body(Collections.emptyList());
    }

    @GetMapping("/fallback/products")
    public ResponseEntity<Map<String, String>> productsFallback() {
        return ResponseEntity.status(503)
            .body(Map.of("error", "Product service temporarily unavailable", "retryAfter", "30"));
    }
}
```

**Results.**

During a Black Friday sale event:
- Recommendation service became slow (GC pressure, p99 latency: 8 seconds)
- Gateway circuit breaker opened once 8 of the last 20 calls exceeded 1500ms — 40%, exactly the configured `slow-call-rate-threshold`
- All recommendation requests returned empty list from fallback in < 5ms
- Product service and checkout service were completely unaffected (zero cascade)
- Circuit entered HALF_OPEN after 30 seconds; recommendation service had recovered; circuit closed
- Total impact on checkout flow: zero. Recommendation widget showed empty for 35 seconds.

Before this architecture, the equivalent incident took down the product listing page for 12 minutes due to thread exhaustion cascade. The circuit breaker contained the blast radius to a single widget.

**Observability outcome.** Zipkin trace tree showed the circuit-open pattern within 30 seconds of the incident starting. The on-call engineer identified the recommendation service as the root cause in 2 minutes by filtering Zipkin traces by service. Without distributed tracing, the investigation would have involved grep-searching logs across 20 services.

**Lesson learned.** Gateway-level circuit breakers (for external-facing routes) and service-level Resilience4j (for inter-service Feign calls) are complementary and both necessary. A circuit breaker at the gateway protects frontend users; a circuit breaker on the Feign client inside product-service protects product-service from its own downstream dependencies. Defense in depth requires circuit breakers at every layer.

---

**Expanded Case Study: Resilient API Gateway for 100k req/min Across 12 Microservices**

**Scenario:** A logistics SaaS platform routes 100k req/min through a Spring Cloud Gateway in front of 12 downstream microservices. Without resilience patterns, a slow `Inventory` service caused cascading timeouts that took down the entire API for 22 minutes. Goal: implement circuit breaker, rate limiting, retry, and service discovery so a single service degradation never propagates upstream.

**Scale:** 100k req/min = ~1,667 RPS sustained. 12 downstream services, 3 of which are critical path (Orders, Inventory, Shipping). SLA: gateway p99 < 80ms, availability 99.9%.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client"]) --> gw
    gw@{ icon: "logos:spring-icon", form: "square", label: "Spring Cloud<br/>Gateway", pos: "b", h: 44 }

    subgraph filters ["Resilience filter chain"]
        direction LR
        rl["RateLimiter\nRedis token bucket"]
        cb["CircuitBreaker\nResilience4j, per-service"]
        retry["Retry\n3 attempts with backoff"]
    end

    gw --> rl --> cb --> retry --> route["Route to downstream\n(lb://service-name)"]

    route --> orders["Orders\nEureka-registered, 2 instances"]
    route --> inventory["Inventory\nEureka-registered, 3 instances"]
    route --> shipping["Shipping\nEureka-registered, 2 instances"]
    route --> notifications["Notifications\nEureka-registered, 1 instance"]

    class client req
    class route base
    class rl,cb,retry mathOp
    class orders,inventory,shipping,notifications train
```

**Gateway configuration — circuit breaker + rate limiter per route:**

```yaml
# application.yml — Spring Cloud Gateway server-webflux
spring.cloud.gateway.server.webflux:
  routes:
    - id: inventory-route
      uri: lb://inventory-service            # Eureka service ID
      predicates:
        - Path=/api/inventory/**
      filters:
        - name: CircuitBreaker
          args:
            name: inventoryCircuitBreaker
            fallbackUri: forward:/fallback/inventory
        - name: RequestRateLimiter
          args:
            redis-rate-limiter.replenishRate: 500    # tokens/sec
            redis-rate-limiter.burstCapacity: 1000
            key-resolver: "#{@userKeyResolver}"
        - name: Retry
          args:
            retries: 3                       # RETRIES, not attempts: up to 4 calls total
            methods: GET                     # this is also the default
            statuses: BAD_GATEWAY, SERVICE_UNAVAILABLE
            backoff:
              firstBackoff: 50ms
              maxBackoff: 500ms
              factor: 2
              basedOnPreviousValue: false
            jitter:
              randomFactor: 0.5              # the only jitter knob; backoff has none
```

**Resilience4j circuit breaker configuration:**

```java
@Configuration
public class CircuitBreakerConfig {

    @Bean
    public Customizer<ReactiveResilience4JCircuitBreakerFactory> inventoryCbCustomizer() {
        return factory -> factory.configure(builder -> builder
            .circuitBreakerConfig(io.github.resilience4j.circuitbreaker.CircuitBreakerConfig.custom()
                .failureRateThreshold(50)           // open at 50% failure rate
                .waitDurationInOpenState(Duration.ofSeconds(10))
                .slidingWindowSize(20)              // last 20 calls
                .permittedNumberOfCallsInHalfOpenState(5)
                .build())
            .timeLimiterConfig(TimeLimiterConfig.custom()
                .timeoutDuration(Duration.ofMillis(500))   // 500ms max per call
                .build()),
        "inventoryCircuitBreaker");
    }
}
```

**Fallback controller:**

```java
@RestController
@RequestMapping("/fallback")
public class FallbackController {

    @GetMapping("/inventory")
    public ResponseEntity<Map<String, Object>> inventoryFallback(
            ServerWebExchange exchange) {
        // Return stale cache or degrade gracefully
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
            .body(Map.of(
                "status", "degraded",
                "message", "Inventory service unavailable — showing cached availability",
                "cached", true
            ));
    }
}
```

**Feign client with Resilience4j fallback:**

```java
// Downstream service consuming inventory via Feign
@FeignClient(name = "inventory-service", fallbackFactory = InventoryFallbackFactory.class)
public interface InventoryClient {
    @GetMapping("/inventory/{sku}")
    InventoryResponse getStock(@PathVariable String sku);
}

@Component
class InventoryFallbackFactory implements FallbackFactory<InventoryClient> {
    @Override
    public InventoryClient create(Throwable cause) {
        return sku -> InventoryResponse.unavailable(sku, cause.getMessage());
    }
}
```

**BROKEN→FIX: No circuit breaker — slow service cascades**

```java
// BROKEN: direct Feign call with no resilience and no timeout override
@FeignClient(name = "inventory-service")
public interface InventoryClient {
    @GetMapping("/inventory/{sku}")
    InventoryResponse getStock(@PathVariable String sku);
    // Nothing caps the wait, so a hung inventory service parks the caller until the
    // socket dies. By Little's Law, 1,667 RPS x a 12 s wait = ~20,000 requests in
    // flight -> thread pool exhaustion -> the entire gateway goes unresponsive.
}

// FIX: Resilience4j CB + explicit Feign timeouts
// 1. Read timeout 500ms so a slow call fails fast and gets COUNTED as a failure
// 2. CB opens at 50% failure rate, serves the fallback for 10s
// 3. Result: slow inventory = degraded response, not an outage
spring:
  cloud:
    openfeign:
      client:
        config:
          inventory-service:
            read-timeout: 500
            connect-timeout: 200
```

**BROKEN→FIX: Retry amplifies load on unhealthy service**

```java
// BROKEN: 3 retries with no backoff on a service that's down.
// `retries: 3` means 3 RETRIES on top of the original call -> 4 attempts each.
// 1,667 RPS x 4 attempts = 6,668 RPS hitting an already-overwhelmed service.
filters:
  - name: Retry
    args:
      retries: 3
      # no backoff -> all retries immediate -> thundering herd

// FIX: exponential backoff PLUS jitter. These are two separate config blocks --
// basedOnPreviousValue only chooses how the exponential series is computed
// (from the previous delay vs from firstBackoff x factor^n); it adds no randomness.
// Jitter comes solely from jitter.randomFactor.
filters:
  - name: Retry
    args:
      retries: 3
      backoff:
        firstBackoff: 50ms
        maxBackoff: 500ms
        factor: 2
        basedOnPreviousValue: false
      jitter:
        randomFactor: 0.5             # +/- 50% randomisation of each delay
// Result: retry traffic spread over the 50-500ms window and de-synchronised.
```

**Service discovery with Eureka — health check integration:**

```java
@SpringBootApplication
@EnableDiscoveryClient
public class InventoryServiceApplication {
    // The Eureka client returns only UP instances, so lb://inventory-service skips DOWN ones
    // after the next registry fetch (default 30s). The status follows /actuator/health only
    // with eureka.client.healthcheck.enabled=true; otherwise a running instance reports UP.
}
```

**Metrics and results:**

| Metric | Before | After |
|---|---|---|
| Cascading failure duration | 22 min | 0 (circuit opens in ~10s) |
| Gateway p99 latency | 4,200ms (timeout accumulation) | 67ms |
| Error rate during inventory degradation | 100% (full outage) | 8% (fallback served) |
| RPS capacity | 800 (thread exhaustion) | 1,800 |
| CB false positive rate | N/A | 0.2% (10s cooldown) |

**Interview discussion points:**

**What is the difference between a circuit breaker and a timeout, and why do you need both?** A timeout limits how long a single request waits before failing. A circuit breaker tracks the pattern of failures over a window: once the failure rate crosses a threshold, it opens and immediately rejects new requests without trying the downstream service. You need both: timeout prevents indefinite blocking per request; circuit breaker prevents the retry/timeout cost from accumulating across thousands of concurrent requests.

**Gateway server-webflux or server-webmvc — how do you choose?** Both ship the same predicates and filters; they differ in the runtime underneath and in the property prefix (`spring.cloud.gateway.server.webflux.*` vs `...webmvc.*`). The WebFlux flavour runs on Netty with a handful of event-loop threads, so concurrency is bounded by memory rather than threads — but a single blocking call inside a filter stalls every request sharing that loop. The WebMVC flavour is thread-per-request on the Servlet stack; with virtual threads enabled its concurrency ceiling is comparable, and blocking JDBC or a blocking SDK inside a filter is simply allowed. Choose WebFlux when the team already writes reactive code and filters are pure; choose WebMVC when filters must call blocking libraries, which is the common case for JWT introspection or a JDBC-backed API key lookup.

**What is the risk of retrying on non-idempotent operations?** Retrying a POST that creates an order can create duplicate orders. The Retry filter should only retry on safe HTTP methods (GET, HEAD) or explicitly idempotent operations guarded by an idempotency key. In the gateway, configure `methods: GET, HEAD` to restrict retries, or require upstream services to implement idempotent write APIs.

**How do you choose a circuit breaker sliding window size?** The window size (20 in the example) must be large enough to distinguish transient from persistent failures: too small (5) and a single burst of failures opens the circuit; too large (200) and the circuit opens slowly, allowing more damage. A good heuristic: window = (expected RPS to this service) × (desired detection window in seconds). For 100 RPS to inventory and a 200ms detection window: 100 × 0.2 = 20 calls.

**How does the rate limiter key resolver affect fairness?** The key resolver determines who shares a rate limit bucket. Using the user's JWT subject (`@userKeyResolver`) gives each user their own 500 req/sec bucket — fair per-user limiting. Using the IP address shares a bucket across users behind a NAT. Using a global key (same bucket for all) is a single choke point: one high-volume user starves others. Choose based on your billing model and fair-use policy.

---

## Related / See Also

- [Containers and Kubernetes](../spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md): Spring Cloud Kubernetes and Kubernetes DNS against Eureka
- [Gateway Server Web MVC](gateway_server_webmvc.md): the servlet Gateway flavour on virtual threads
- [Spring HTTP Clients](../spring_http_clients/spring_http_clients.md): `RestClient`, `@HttpExchange` interfaces, timeouts, and connection pools behind Feign-style calls
- [Spring Cloud Config](../spring_cloud_config/spring_cloud_config.md): Config Server, `@RefreshScope`, and Spring Cloud Bus (Principal path)
- [Observability and Tracing](../observability_and_tracing/observability_and_tracing.md): Micrometer Tracing setup and propagation
- [Spring Messaging](../spring_messaging/spring_messaging.md) — Kafka + Spring Cloud Stream
- [Case Study: API Gateway](../case_studies/design_api_gateway.md) — Spring Cloud Gateway
- [Case Study: Resilience4j Patterns](../case_studies/cross_cutting/resilience4j_patterns.md) — CB, retry, bulkhead
- [Fault Tolerance Patterns](../../backend/fault_tolerance_patterns/fault_tolerance_patterns.md) — circuit breaker, retry, bulkhead theory outside the Spring wrapper
- [Resilience Patterns (HLD)](../../hld/resilience_patterns/resilience_patterns.md) — cascading failure and blast-radius containment at the system level
- [Service Mesh & Service Discovery](../../backend/service_mesh_and_service_discovery/service_mesh_and_service_discovery.md) — sidecar-based alternative to Eureka + client-side LoadBalancer
