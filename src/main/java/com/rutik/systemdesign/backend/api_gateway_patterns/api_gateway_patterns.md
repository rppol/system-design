# API Gateway Patterns

---

## 1. Concept Overview

An API gateway is a server that acts as the single entry point for all client requests in a microservices architecture. Instead of clients calling individual services directly, all traffic flows through the gateway, which routes requests, enforces policies, and aggregates responses.

The gateway externalizes cross-cutting concerns — authentication, rate limiting, SSL termination, logging — that would otherwise be duplicated in every service. It also abstracts the internal topology of the backend: clients see a stable surface while services can be split, merged, or relocated behind the gateway.

> **See also:** [Modular Monolith & Service Boundaries](../modular_monolith_and_service_boundaries/modular_monolith_and_service_boundaries.md) for API composition across modules and services, and where composition code may live.

---

## 2. Intuition

One-line analogy: the API gateway is the lobby of a large office building — every visitor enters through it, shows credentials, gets directed to the right floor, and the security desk logs every entry. The individual offices do not need their own security desks.

Mental model: without a gateway, a mobile app calling a product page must call catalog service, inventory service, pricing service, and review service separately — four round trips, four auth checks, four rate limit implementations. With a gateway, one call, one auth check, one rate limit, one aggregated response.

Why it matters: in a 50-service backend, without a gateway, cross-cutting concerns duplicate 50 times. A security vulnerability in JWT validation must be patched in 50 places. A new rate limiting policy must be configured in 50 services. The gateway centralizes this.

Key insight: the gateway trades a potential single point of failure for massive simplification of the client contract and cross-cutting concerns. The SPOF risk is mitigated by running multiple gateway instances behind a load balancer.

---

## 3. Core Principles

**Single Entry Point**
All client traffic enters through the gateway. Services are not directly reachable from the internet. This enables centralized policy enforcement.

**Thin Gateway, Smart Services**
The gateway handles routing and policy enforcement, not business logic. Business logic belongs in services. A gateway that contains business logic becomes a bottleneck and a deployment coordination point.

**Client-Specific Aggregation**
Different clients (mobile, web, partner) have different data needs. The gateway can tailor responses to each client type rather than forcing all clients to make multiple calls.

**Stateless Gateway**
The gateway itself holds no session state. Session state lives in downstream services or a distributed cache (Redis). This allows horizontal scaling of gateway instances.

**Fail Fast at the Edge**
Auth failures, rate limit violations, and malformed requests are rejected at the gateway before consuming service resources. A single invalid JWT check at the edge prevents 50 services from doing the same check.

---

## 4. Types / Architectures / Strategies

### Standard API Gateway

One gateway for all clients. Routes `/api/v1/users/**` to the User Service, `/api/v1/orders/**` to the Order Service. Handles JWT validation, rate limiting, SSL termination, and logging centrally.

### Backend For Frontend (BFF)

Separate gateway per client type:
- Mobile BFF: returns compact payloads, handles push notification tokens, mobile-specific auth flows.
- Web BFF: returns richer payloads, handles cookie-based sessions, CSRF tokens.
- Partner BFF: enforces partner-specific rate limits, API key auth, usage metering.

Each BFF is owned by the team that builds the client. The mobile team owns the Mobile BFF. This prevents the "mega-gateway" problem where the gateway team becomes a bottleneck for every client team's needs.

### API Composition Gateway

The gateway aggregates responses from multiple services and returns a single response to the client. Analogous to what GraphQL does at the query layer, but applied at the HTTP routing layer. Useful when a single client view (product detail page) requires data from catalog, inventory, pricing, and reviews.

### GraphQL Gateway

A federated GraphQL router (Apollo Federation / Apollo Router) acts as the gateway. Services expose GraphQL subgraphs — Spring for GraphQL implements the *subgraph* side via its `federation-jvm` integration, not the federating router itself. The gateway federates the subgraphs into a single unified schema. Clients specify exactly the fields they need; the gateway fetches only the required data from the relevant services.

---

## 5. Architecture Diagrams

### Standard Gateway vs BFF

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph SG["Standard Gateway"]
        m1(["Mobile"]) --> gw("API Gateway<br/>one for all")
        w1(["Web"]) --> gw
        p1(["Partner"]) --> gw
    end

    subgraph BFF["BFF Pattern"]
        m2(["Mobile"]) --> mbff("Mobile BFF<br/>compact payload")
        w2(["Web"]) --> wbff("Web BFF<br/>rich payload")
        p2(["Partner"]) --> pbff("Partner BFF<br/>metered, keyed")
        mbff --> ds(["Downstream<br/>Services"])
        wbff --> ds
        pbff --> ds
    end

    class m1,w1,p1,m2,w2,p2 io
    class gw,mbff,wbff,pbff req
    class ds base
```

A single shared gateway routes every client type through identical logic, while the BFF pattern gives each client its own tailored gateway instance — owned by that client's team — that still calls the same downstream services.

### Spring Cloud Gateway Internals

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    req1(["Incoming Request"]) --> pred

    subgraph SCG["Spring Cloud Gateway"]
        pred{"Route Predicate<br/>Matching"} --> auth("AuthFilter")
        auth --> rl("RateLimiterFilter")
        rl --> log("LoggingFilter")
        log --> up("HTTP call to upstream<br/>lb://USER-SERVICE")
        up --> hdr("AddResponseHeader")
        hdr --> metrics("MetricsFilter")
    end

    metrics --> resp(["Response to client"])

    class req1,resp io
    class pred,auth,rl,log,hdr,metrics mathOp
    class up base
```

Every request passes through predicate matching, an ordered pre-filter chain (Auth, RateLimiter, Logging), the proxied call to the upstream service, and a post-filter chain before the response returns to the client.

### API Composition

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    c(["GET /products/123/detail"]) --> agg("Gateway<br/>AGG")

    agg --> cat("Catalog Service<br/>name, images")
    agg --> price("Pricing Service<br/>price, discounts")
    agg --> inv("Inventory Service<br/>stock count")
    agg --> rev("Review Service<br/>rating, count")

    cat --> merge((" + "))
    price --> merge
    inv --> merge
    rev --> merge

    merge --> out(["Merged response:<br/>name, price, inStock, rating"])

    class c,out io
    class agg,merge mathOp
    class cat,price,inv,rev base
```

The gateway fans out to four services in parallel (`Mono.zip`) and merges their responses into one payload — cutting client round trips from four to one.

### Single Point of Failure Mitigation

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    net(["Internet"]) --> lb{"Load Balancer<br/>AWS ALB / Nginx"}

    subgraph GWT["Gateway Tier (3+ instances)"]
        gw1("GW1")
        gw2("GW2")
        gw3("GW3")
        gw4("GW4")
    end

    lb --> gw1
    lb --> gw2
    lb --> gw3
    lb --> gw4

    gw1 --> mesh{"Service Mesh /<br/>Internal LB"}
    gw2 --> mesh
    gw3 --> mesh
    gw4 --> mesh

    subgraph SVC["Downstream Services"]
        sa("SvcA")
        sb("SvcB")
        sc("SvcC")
        sd("SvcD")
    end

    mesh --> sa
    mesh --> sb
    mesh --> sc
    mesh --> sd

    class net io
    class lb,mesh mathOp
    class gw1,gw2,gw3,gw4 req
    class sa,sb,sc,sd base
```

A single gateway instance is a SPOF; running a minimum of three behind a load balancer, with an internal mesh routing to redundant service instances, removes the single point of failure.

---

## 6. How It Works — Detailed Mechanics

### Spring Cloud Gateway Configuration

```yaml
# application.yml — Spring Cloud Gateway (spring-cloud-starter-gateway-server-webflux)
spring:
  cloud:
    gateway:
      server:
        webflux:
          routes:
            - id: user-service
              uri: lb://USER-SERVICE
              predicates:
                - Path=/api/v1/users/**
              filters:
                - StripPrefix=2
                - name: CircuitBreaker
                  args:
                    name: userServiceCB
                    fallbackUri: forward:/fallback/users
                - name: RequestRateLimiter
                  args:
                    redis-rate-limiter.replenishRate: 100
                    redis-rate-limiter.burstCapacity: 200
                    key-resolver: "#{@userKeyResolver}"

            - id: order-service
              uri: lb://ORDER-SERVICE
              predicates:
                - Path=/api/v1/orders/**
                - Header=X-API-Version, 2
              filters:
                - StripPrefix=2
                - AddRequestHeader=X-Internal-Request, true
                - name: Retry
                  args:
                    retries: 3
                    statuses: SERVICE_UNAVAILABLE
                    methods: GET
                    backoff:
                      firstBackoff: 50ms
                      maxBackoff: 500ms
                      factor: 2

          default-filters:
            - AddResponseHeader=X-Gateway-Version, 1.0
            - name: RequestSize
              args:
                maxSize: 5MB
```

The `server.webflux` segment in the prefix names which gateway you are configuring. Spring Cloud Gateway ships one module (and one property namespace) per web stack: `spring.cloud.gateway.server.webflux.*` for the reactive Netty-based server used throughout this module, and `spring.cloud.gateway.server.webmvc.*` for the blocking servlet one.

**In plain terms.** "Every caller gets 100 requests per second forever, plus a one-time 200-request cushion for bursts — and a failed GET is retried three times with the wait doubling each round."

The two rate-limiter numbers are not redundant: `replenishRate` sets the sustainable budget, `burstCapacity` sets how much a client may spend faster than it earns. Sizing them independently is what lets a mobile app fire a burst of calls on cold start without being throttled, while still capping its long-run cost.

| Symbol | What it is |
|--------|------------|
| `replenishRate: 100` | Tokens added per second. The steady-state ceiling, in requests/second per key |
| `burstCapacity: 200` | Maximum tokens the bucket can hold. The largest instantaneous burst allowed |
| `key-resolver` | What the bucket is keyed by — here user ID, so limits are per user, not per IP |
| `retries: 3` | Extra attempts after the first one fails. Total attempts = `1 + 3 = 4` |
| `firstBackoff: 50ms` | Wait before retry 1 |
| `factor: 2` | Each subsequent wait doubles |
| `maxBackoff: 500ms` | Ceiling on any single wait, so doubling cannot run away |

**Walk one example.** One client that opens with a burst, then settles into steady traffic:

```
  bucket starts full : 200 tokens

  t = 0.0s   client fires 200 requests at once
             200 tokens spent, bucket = 0   -> all 200 admitted
  request 201 at t = 0.0s                   -> 429, bucket is empty

  refill rate = 100 tokens/s
    time to refill the full 200-token cushion = 200 / 100 = 2.0s

  next 10 seconds of steady traffic:
    earned  = 100 x 10 = 1000 requests
    total admitted over the 10.0s window = 200 (burst) + 1000 = 1200
```

Now the retry ladder on a failing GET to `order-service`, with a 200ms service call:

```
  attempt 1  -> 503        wait  50ms   (firstBackoff)
  attempt 2  -> 503        wait 100ms   (50 x 2)
  attempt 3  -> 503        wait 200ms   (100 x 2, still under the 500ms cap)
  attempt 4  -> final

  added wait      =  50 + 100 + 200          =  350ms
  worst-case call = (200 x 4 attempts) + 350 = 1150ms
```

That 1150ms is the number that matters: a client timeout set below it will fire *while the gateway is still retrying*, so the client gives up on a request the gateway was about to satisfy. Retry budgets must always be smaller than the caller's timeout.

### JWT Authentication Global Filter

```java
@Component
public class JwtAuthenticationFilter implements GlobalFilter, Ordered {

    private final JwtValidator jwtValidator;

    // paths that do not require authentication
    private static final Set<String> PUBLIC_PATHS = Set.of(
        "/api/v1/auth/login",
        "/api/v1/auth/register",
        "/actuator/health"
    );

    @Override
    public Mono<Void> filter(ServerWebExchange original, GatewayFilterChain chain) {
        // Strip client-supplied identity headers first, or a caller can forge X-User-Id
        ServerWebExchange exchange = original.mutate()
            .request(r -> r.headers(h -> { h.remove("X-User-Id"); h.remove("X-User-Roles"); }))
            .build();
        String path = exchange.getRequest().getPath().value();

        if (PUBLIC_PATHS.stream().anyMatch(path::startsWith)) {
            return chain.filter(exchange);
        }

        String authHeader = exchange.getRequest()
            .getHeaders()
            .getFirst(HttpHeaders.AUTHORIZATION);

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
            return exchange.getResponse().setComplete();
        }

        String token = authHeader.substring(7);
        return jwtValidator.validate(token)
            .flatMap(claims -> {
                // Services trust these headers only because the gateway set them
                ServerHttpRequest mutatedRequest = exchange.getRequest()
                    .mutate()
                    .header("X-User-Id", claims.getSubject())
                    .header("X-User-Roles", String.join(",", claims.getRoles()))
                    .build();
                return chain.filter(exchange.mutate().request(mutatedRequest).build());
            })
            .onErrorResume(e -> {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            });
    }

    @Override
    public int getOrder() {
        return -100; // run before routing
    }
}
```

### Rate Limiter Key Resolver

```java
// Rate limit per user ID (extracted from JWT-populated header)
@Bean
public KeyResolver userKeyResolver() {
    return exchange -> Mono.justOrEmpty(
        exchange.getRequest().getHeaders().getFirst("X-User-Id")
    ).defaultIfEmpty("anonymous");
}

// Rate limit per API key (for partner APIs)
@Bean
public KeyResolver apiKeyResolver() {
    return exchange -> Mono.justOrEmpty(
        exchange.getRequest().getHeaders().getFirst("X-API-Key")
    ).switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.UNAUTHORIZED)));
}
```

### API Composition Example

```java
@RestController
@RequestMapping("/api/v1/products")
public class ProductCompositionController {

    private final CatalogServiceClient catalogClient;
    private final PricingServiceClient pricingClient;
    private final InventoryServiceClient inventoryClient;
    private final ReviewServiceClient reviewClient;

    @GetMapping("/{id}/detail")
    public Mono<ProductDetailResponse> getProductDetail(@PathVariable String id) {
        // Parallel calls — all four execute concurrently
        Mono<CatalogData> catalog = catalogClient.getProduct(id);
        Mono<PricingData> pricing = pricingClient.getPrice(id);
        Mono<InventoryData> inventory = inventoryClient.getStock(id);
        Mono<ReviewSummary> reviews = reviewClient.getSummary(id);

        return Mono.zip(catalog, pricing, inventory, reviews)
            .map(tuple -> ProductDetailResponse.builder()
                .name(tuple.getT1().getName())
                .description(tuple.getT1().getDescription())
                .price(tuple.getT2().getPrice())
                .discount(tuple.getT2().getDiscount())
                .inStock(tuple.getT3().getQuantity() > 0)
                .rating(tuple.getT4().getAverageRating())
                .reviewCount(tuple.getT4().getCount())
                .build());
    }
}
```

**What this actually says.** "Ask all four services at the same time, then wait for whichever one is slowest — the other three cost you nothing."

`Mono.zip` is the whole reason composition is worth doing. Fan out sequentially and the aggregate latency is the *sum* of the four calls; fan out in parallel and it is the *max*. Everything else in this controller is plumbing.

| Symbol | What it is |
|--------|------------|
| `Mono<T>` | A promise of one future value. Creating it does not start waiting |
| `Mono.zip(a,b,c,d)` | Runs all four concurrently, completes when the last one completes |
| `tuple.getT1()..getT4()` | The four results, positionally, once all have arrived |
| sequential latency | `L1 + L2 + L3 + L4` — the cost of `await`-ing one at a time |
| parallel latency | `max(L1, L2, L3, L4)` — the cost of `Mono.zip` |

**Walk one example.** Four real downstream p99s behind `/products/123/detail`:

```
  catalog    :  40ms
  pricing    :  25ms
  inventory  :  15ms
  reviews    :  90ms   <- the straggler

  sequential : 40 + 25 + 15 + 90        = 170ms
  parallel   : max(40, 25, 15, 90)      =  90ms
  saved                                   80ms   (170 / 90 = 1.89x faster)
```

Note what parallelism does *not* buy you: the aggregate can never be faster than `reviews` at 90ms. Speeding up catalog, pricing, and inventory changes nothing at all. Once you fan out, the only latency work that pays is on the slowest branch — which is also why one slow service silently sets the p99 of every composed endpoint that touches it.

### Fallback Controller

```java
@RestController
@RequestMapping("/fallback")
public class FallbackController {

    @GetMapping("/users")
    public ResponseEntity<ErrorResponse> userServiceFallback() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
            .body(new ErrorResponse("USER_SERVICE_UNAVAILABLE",
                "User service is temporarily unavailable. Please try again."));
    }

    @GetMapping("/orders")
    public ResponseEntity<CachedOrderResponse> orderServiceFallback(
            ServerWebExchange exchange) {
        // Return cached/degraded response instead of error when possible
        String userId = exchange.getRequest().getHeaders().getFirst("X-User-Id");
        return ResponseEntity.ok(CachedOrderResponse.degraded(userId));
    }
}
```

---

## 7. Real-World Examples

**Netflix Zuul / Spring Cloud Gateway**: Netflix built Zuul as their first-generation gateway. Zuul 1 used a thread-per-connection model and became a bottleneck at high concurrency. Zuul 2 (and Spring Cloud Gateway) uses a non-blocking reactive model (Netty) that handles thousands of concurrent connections with far fewer threads.

**AWS API Gateway**: used by companies running serverless architectures. Lambda authorizers validate custom tokens. Usage plans and API keys enforce per-client rate limits (REST APIs only — HTTP APIs have no usage plans). The default account-level throttle is 10,000 requests per second per Region across HTTP, REST and WebSocket APIs, with a 5,000-request burst bucket; it is raisable through Service Quotas, and per-stage and per-method throttling are configured separately.

**Kong**: Kong Gateway is built on Nginx/OpenResty. Rate limiting, JWT validation, and request transformation are all Kong plugins — the bundled ones are written in Lua, with Go, Python and JavaScript PDKs available for custom plugins. Declarative configuration via the decK CLI allows infrastructure-as-code for gateway config.

**Uber's API Gateway**: Uber built its gateway in-house. The second generation, RTAPI (Real Time-API), communicated with ~400+ downstream services owned by 100+ teams; the current generation is Edge Gateway, Uber's API lifecycle management platform. It handles service discovery, protocol translation (external HTTP/JSON down to Uber's internal multiplexed bidirectional transport, later gRPC), and dynamic routing based on request attributes.

---

## 8. Tradeoffs

| Dimension | With API Gateway | Without API Gateway |
|---|---|---|
| Cross-cutting concerns | Centralized (auth, rate limiting once) | Duplicated in every service |
| Client simplicity | One endpoint, aggregated responses | Multiple service calls per page |
| Operational complexity | Additional component to deploy and monitor | Simpler topology |
| Latency | One extra proxy hop per request. Kong markets sub-millisecond processing latency; its own published Gateway 3.6 benchmark (Kubernetes on AWS) records 3.82ms p95 at 137,850 RPS for a basic proxy config, and 96,290 RPS once rate limiting and key auth are enabled. A managed gateway adds more | Direct service calls are faster |
| SPOF risk | High if gateway is single instance | No gateway = no gateway SPOF |
| Service discoverability | Hidden behind gateway (good for security) | Services directly exposed |
| BFF flexibility | Per-client tailoring possible | All clients hit same APIs |
| Protocol translation | HTTP to gRPC, WebSocket, etc. | Each client handles protocols |

```
tax % = (gateway hop / direct p99) x 100
```

**Read it like this.** "The gateway hop costs you something on every single request — the only question is whether it saves the client more round trips than it costs."

The latency row is the line the decision actually turns on. Treat the hop as a tax charged per request, then check whether aggregation refunds it. The hop cost below is a deliberately pessimistic **assumed 20ms** so the tax is not understated; measure your own before using it in a budget.

| Symbol | What it is |
|--------|------------|
| gateway hop | Added latency: TLS termination, filter chain, upstream connect. Assumed `20ms` here |
| direct p99 | What the client would see calling the service itself |
| tax % | `hop / direct p99` — how much of the budget the gateway eats |
| round trips saved | Client calls collapsed into one composed call |

**Walk one example.** A single service call, then the same page built two ways, reusing the four service latencies from Section 6:

```
  one route, no aggregation
    direct p99          = 60ms
    through the gateway = 60 + 20 = 80ms
    tax = 20 / 60 = 33.3% slower for zero benefit

  a product page needing the 4 services from Section 6,
  client on mobile at 60ms network RTT per round trip
    client calls them itself : 4 x 60 RTT              = 240ms network
                             + 40 + 25 + 15 + 90       = 170ms service
                                                         ------
                                                          410ms

    gateway composes them    : 60 RTT + 20 hop         =  80ms
                             + 90 (slowest, parallel)  =  90ms
                                                         ------
                                                          170ms
                                                         ------
    net win                                              240ms
```

That is the rule the latency bullet in Section 9 is really stating: a gateway that only *proxies* is pure tax, and a gateway that *aggregates* pays for itself several times over. Route-by-route, not gateway-wide, is the level at which this should be decided.

### Gateway Products Comparison

| Feature | Spring Cloud Gateway | Kong | AWS API GW |
|---|---|---|---|
| Model | Reactive (Project Reactor / Netty) | Nginx-based (lua plugins) | Managed SaaS |
| Config | Java/YAML, code | declarative YAML / admin API / deck | Console / Terraform / CDK |
| Auth | Custom filters, Spring Security | JWT, OAuth2, basic-auth plugins | Lambda authorizer, Cognito |
| Rate limiting | Redis-backed token bucket | Redis-backed, per consumer | Usage plans per API key |
| Service discovery | Eureka, Kubernetes, Consul | Consul, DNS | VPC links to ALB/NLB; AWS Cloud Map for HTTP API private integrations |
| Cost | Open source | Open source (EE paid) | Per-request, tiered (REST $3.50/M for the first 333M; HTTP APIs $1.00/M) |
| Best for | Spring Boot shops, full control | Polyglot, plugin ecosystem | AWS-native, serverless |

**Put simply.** "Managed gateways bill per request, so their cost grows with your traffic while a self-hosted gateway's cost grows with your instance count — and those two curves cross."

The `$3.50/million` figure looks trivially small per request and stops looking small the moment you multiply it by a production request rate. This is the single arithmetic that decides the "Cost" row — and it is **tiered**, so a flat multiply overstates the bill.

| Symbol | What it is |
|--------|------------|
| `$3.50/million` | AWS API Gateway REST-API price (us-east-1) for the **first 333M** requests/month; then `$2.80/M` for the next 667M, `$2.38/M` from 1B to 20B, and `$1.51/M` above 20B. HTTP APIs are cheaper: `$1.00/M` for the first 300M, `$0.90/M` after. Rates from the AWS Price List API, `AmazonApiGateway` offer published 2026-07-24 |
| requests/month | `rps x 86,400 seconds/day x 30 days` |
| managed cost | The **tiered sum**, not `requests/month / 1,000,000 x 3.50` |
| self-hosted cost | Roughly flat: instance hours + the engineer-time to operate it |

**Walk one example.** A steady 500 rps, which is a mid-sized service, not a giant:

```
  requests/day   = 500 x 86,400              =    43,200,000
  requests/month = 43,200,000 x 30           = 1,296,000,000  (1,296M)

  tiered, NOT 1,296 x $3.50:
    first  333M x $3.50 = $1,165.50
    next   667M x $2.80 = $1,867.60
    last   296M x $2.38 =   $704.48
                          ----------
  cost                    $3,737.58 / month

  at the 10,000 rps default account throttle ceiling (25,920M/month):
    first    333M x $3.50 =  $1,165.50
    next     667M x $2.80 =  $1,867.60
    next  19,000M x $2.38 = $45,220.00   (the 1B-20B tier)
    last   5,920M x $1.51 =  $8,939.20   (the over-20B tier)
                            -----------
                            $57,192.30 / month
```

$3,738/month buys a lot of Spring Cloud Gateway instances, which is why high-volume shops self-host and low-volume or spiky serverless shops do not. The break-even is not about features — both gateways do the same job — it is about whether your traffic is high enough that a per-request price beats a per-instance one.

---

## 9. When to Use / When NOT to Use

**Use an API gateway when:**
- You have multiple microservices that clients need to call.
- You want to centralize JWT/OAuth2 validation instead of duplicating it.
- Different client types (mobile vs web) need tailored response shapes.
- You need rate limiting, SSL termination, or request logging at the edge.
- You want to hide internal service topology from external clients.

**Do NOT use an API gateway when:**
- You have a monolith or very few services — overhead is not justified.
- You need to put business logic in the gateway — it will become a bottleneck.
- You need the tightest achievable latency — every gateway hop adds a proxy round trip on top of the service call (Kong markets sub-millisecond processing, and its published benchmark shows ~3.8ms at p95 under saturation; managed gateways add more).
- You are building an internal service mesh — a service mesh handles internal traffic better than a gateway.

**BFF when:**
- Mobile and web clients have fundamentally different data shapes.
- Client teams are large enough to own their BFF.
- You want to prevent the API gateway team from becoming a bottleneck for every feature.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["Start"]) --> q1{"Multiple<br/>microservices?"}

    q1 -->|"no"| skip("Skip the gateway<br/>monolith, few services")
    q1 -->|"yes"| q2{"Need sub-ms<br/>latency?"}

    q2 -->|"yes"| mesh("Use a service mesh<br/>for internal traffic")
    q2 -->|"no"| q3{"Client shapes diverge<br/>and teams can own it?"}

    q3 -->|"no"| standard("Standard API Gateway<br/>one team, one gateway")
    q3 -->|"yes"| bff("BFF per client type<br/>mobile / web / partner")

    class start io
    class q1,q2,q3 mathOp
    class skip,mesh frozen
    class standard,bff train
```

A monolith or a handful of services rarely justifies the added proxy hop; once services multiply, the remaining choice is whether client needs diverge enough to warrant a BFF per client type instead of one shared gateway.

---

## 10. Common Pitfalls

**The Smart Gateway Anti-Pattern**
Teams gradually add business logic to the gateway: "let's validate stock availability at the gateway level." Now the gateway calls the inventory service to check stock before routing to the order service. The gateway has business logic. A change in inventory rules requires a gateway deployment. The gateway team is on the critical path for every feature. Keep the gateway thin: routing, auth, rate limiting, logging only.

Production war story (illustrative composite, not a published incident): a large e-commerce company's gateway team became a 12-person team maintaining 4,000 lines of routing rules, coupon validation, A/B test routing, and personalization logic. A gateway deployment caused a 40-minute outage during peak hours. The gateway had become the most complex and fragile component in the system.

```mermaid
stateDiagram-v2
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    [*] --> Thin
    state "Thin Gateway<br/>routing + auth only" as Thin
    state "One Small Check<br/>added to routing" as Creep
    state "Business Logic<br/>lives in the gateway" as Smart
    state "Bottleneck<br/>12 devs, 4000 lines" as Bottleneck
    state "40-Minute Outage<br/>at peak hours" as Outage

    Thin --> Creep: team adds a stock check
    Creep --> Smart: pattern repeats per feature
    Smart --> Bottleneck: every feature waits on gateway team
    Bottleneck --> Outage: routine deployment

    class Thin train
    class Creep mathOp
    class Smart mathOp
    class Bottleneck lossN
    class Outage lossN
```

The anti-pattern is a slow drift, not one bad decision: each "just one small check" compounds until the gateway team owns 4,000 lines of business logic and sits on the critical path for every feature — exactly what caused the 40-minute peak-hour outage above.

**Single Point of Failure with One Instance**
Running a single gateway instance. A gateway crash or misconfiguration takes down all traffic. Always run a minimum of 3 gateway instances behind a load balancer. Use circuit breakers on gateway routes so a failing service does not cascade to the gateway becoming unresponsive.

**Missing Fallback Routes**
A downstream service fails and the gateway returns 502 to the client with no context. Define fallback URIs for every route: return a cached response, a degraded response, or a clear error message. This is especially important for mobile clients that may display a crash rather than handle a 502 gracefully.

**Propagating Internal Headers to External Clients**
The gateway adds X-User-Id and X-User-Roles headers for downstream services. If the gateway also reflects these headers back to the external client, clients can read (and potentially spoof) internal headers on subsequent requests. Strip internal headers from client responses. Validate and re-generate internal headers from the JWT on each request, never trust X-User-Id from the incoming request.

**No Request Size Limits**
Without request size limits, a client can send a 500MB body to any service. Add `RequestSize` filters (the Spring Cloud Gateway default is 5 MB when `maxSize` is omitted; over-limit requests get 413 Payload Too Large plus an `errorMessage` header) at the gateway default-filters level. Without this, a single large upload can exhaust memory on a downstream service.

**Rate Limiting Without User-Level Keys**
Rate limiting per IP allows a single malicious user with many IPs to bypass limits, while legitimate users on shared IPs (corporate NAT) get unfairly throttled. Rate limit by authenticated user ID for logged-in endpoints, by API key for partner endpoints, and by IP only for public unauthenticated endpoints.

---

## 11. Technologies & Tools

| Category | Tools |
|---|---|
| Spring-native gateway | Spring Cloud Gateway (reactive, Netty-based) |
| Nginx-based | Kong (open source / enterprise), Nginx Plus |
| Managed cloud | AWS API Gateway, Azure API Management, GCP Apigee |
| Service mesh with gateway | Istio Ingress Gateway, Envoy as edge proxy — see [`technologies/envoy_proxy`](../../technologies/envoy_proxy/envoy_proxy.md) for the data plane underneath both |
| GraphQL federation | Apollo Federation / Apollo Router (router side); Spring for GraphQL + federation-jvm (subgraph side) |
| Rate limiting backend | Redis (token bucket / sliding window) |
| Auth | Spring Security OAuth2, Keycloak, Auth0, Okta |
| Circuit breaker | Resilience4j (integrated with Spring Cloud Gateway) |
| API design / contract | OpenAPI 3.x (3.2.0, September 2025, is current; Swagger tooling), AsyncAPI for event-driven |

---

## 12. Interview Questions with Answers

**Q: What is an API gateway and what responsibilities does it typically handle?**
**Short:** An API gateway is the single entry point for external traffic, centralizing routing, auth, and rate limiting.

An API gateway is the single entry point for all external traffic in a microservices architecture. It handles routing (directing requests to the correct service), authentication and authorization offloading (JWT validation before the request reaches a service), rate limiting, SSL termination, request and response transformation, logging, and metrics collection. The key benefit is centralizing cross-cutting concerns that would otherwise be duplicated across every service.

**Q: What is the BFF (Backend For Frontend) pattern and when do you use it?**
**Short:** BFF gives each client type its own gateway instance, tailored to that client's data shape and needs.

BFF creates a separate gateway instance tailored to each client type. A Mobile BFF returns compact payloads optimized for bandwidth-constrained devices; a Web BFF returns richer payloads; a Partner BFF enforces API key auth and usage metering. Use BFF when different clients have fundamentally different data shape requirements and when client teams are large enough to own their gateway tier. It prevents the single-gateway team from becoming a bottleneck, as each BFF is owned by the team that builds its corresponding client.

**Q: How does Spring Cloud Gateway differ from Zuul 1?**
**Short:** Spring Cloud Gateway is reactive and non-blocking on Netty, while Zuul 1 uses a blocking thread-per-connection model.

Spring Cloud Gateway is fully reactive, built on Project Reactor and Netty, using non-blocking I/O. It handles thousands of concurrent connections with a small, fixed thread pool. Zuul 1 uses a blocking, thread-per-connection model: each request ties up a thread for the duration of the call. Under high concurrency (thousands of concurrent slow upstream services), Zuul 1 exhausts the thread pool and backs up. Spring Cloud Gateway scales better under high concurrency and integrates naturally with reactive Spring WebFlux.

**Q: Explain Spring Cloud Gateway predicates and filters.**
**Short:** Predicates decide which requests match a route, and filters transform the request or response along that route.

Predicates are conditions that a request must match for a route to apply. Examples are `Path=/api/v1/users/**`, `Header=X-API-Version, 2`, `Method=GET` and `Host=api.example.com` — note that the Header predicate separates name from value-regexp with a comma, not a colon. Filters transform the request before routing or the response after: `StripPrefix` removes path segments, `AddRequestHeader` injects headers, `CircuitBreaker` wraps the route with a circuit breaker, `RequestRateLimiter` enforces rate limits via Redis, `RewritePath` transforms the URL. `GlobalFilter` beans apply to every route, while per-route filters apply only to matching routes.

**Q: How do you prevent the API gateway from becoming a single point of failure?**
**Short:** Run multiple stateless gateway instances behind a load balancer with health checks and circuit breakers on every route.

Run multiple gateway instances (minimum 3) behind a load balancer (AWS ALB, Nginx). Each instance is stateless — rate limit state and session state live in Redis. Use circuit breakers on every route so a failing upstream service returns a fallback response rather than causing the gateway to hang. Health checks on each gateway instance allow the load balancer to route around a failed instance. Use rolling deployments so gateway updates do not cause downtime.

**Q: How does JWT authentication work at the gateway level?**
**Short:** The gateway validates the JWT and injects trusted internal headers like X-User-Id for downstream services.

The gateway intercepts every request, extracts the Bearer token from the Authorization header, and validates the JWT signature against the authorization server's JWKS public key. It then checks expiry and claims. On success, the gateway extracts user identity from the JWT claims and injects it as trusted internal headers (X-User-Id, X-User-Roles) before forwarding to the downstream service. Downstream services trust these headers because they are inside the network perimeter and never exposed to external clients. This removes the need for each service to validate JWTs independently.

**Q: What is API composition at the gateway level?**
**Short:** API composition lets the gateway call multiple services in parallel and merge their responses into one client reply.

API composition aggregates responses from multiple services into a single response for the client. For a product detail page, the gateway calls catalog, pricing, inventory, and review services in parallel using reactive composition (Mono.zip), merges the responses, and returns one JSON object to the client. This reduces client round trips from 4 to 1. The tradeoff: the gateway now calls multiple services per request, and the gateway's response time is the maximum of all upstream calls.

**Q: How do you implement rate limiting in Spring Cloud Gateway?**
**Short:** Spring Cloud Gateway rate-limits with a Redis-backed token bucket filter, keyed per request by a KeyResolver bean.

Spring Cloud Gateway uses the `RequestRateLimiter` filter backed by Redis. The token bucket algorithm allows a `replenishRate` (steady-state tokens added per second) and a `burstCapacity` (maximum tokens in the bucket, allowing short bursts). A `KeyResolver` bean determines the rate limit key: by user ID for authenticated endpoints (extracted from the JWT-populated X-User-Id header), by API key for partner endpoints, or by IP for public unauthenticated endpoints. When the bucket is empty, the gateway returns 429 Too Many Requests.

**Q: What is the difference between a circuit breaker at the gateway level versus at the service level?**
**Short:** A gateway-level breaker protects the gateway itself, while a service-level breaker protects a service from a failing dependency.

A gateway-level circuit breaker stops the gateway waiting on a failing downstream service and returns a fallback to the client instead. It also keeps in-flight requests from piling up and exhausting the gateway's upstream connections and heap — a reactive gateway has no per-request thread to exhaust, but its connection pools and memory are finite. A service-level circuit breaker (Resilience4j in the calling service) protects a service from a failing dependency. Both are necessary for defense in depth: gateway-level catches client-facing degradation early; service-level handles internal service-to-service failures. Configure both with appropriate timeouts and fallback behaviors.

**Q: How do you handle versioning at the API gateway?**
**Short:** Route predicates select routes by URL path or header, letting multiple API versions run side by side.

Route predicates select routes based on URL path (`Path=/api/v2/**`) or headers (`Header=X-API-Version, 2`). Version 1 routes to the old service; version 2 routes to a new service or to the same service with a rewritten path. The gateway allows running multiple API versions simultaneously during migration without requiring all clients to upgrade at once. Deprecate old versions by returning a `Deprecation` response header (RFC 9745) and a `Sunset` header (RFC 8594) that carries the removal date.

**Q: What is Kong and how does it differ from Spring Cloud Gateway?**
**Short:** Kong is a plugin-based, language-agnostic gateway on Nginx, while Spring Cloud Gateway is JVM-native and Spring-integrated.

Kong is an Nginx-based API gateway with a plugin architecture. Core functionality (rate limiting, JWT auth, OAuth2, request transformation, logging) is provided by plugins — the bundled ones are written in Lua, and custom plugins can also use the Go, Python or JavaScript PDKs. Configuration is declarative via YAML files managed by the decK CLI. Kong is language-agnostic — it sits in front of any backend technology. Spring Cloud Gateway is JVM-native, configured in Java and YAML, integrates deeply with the Spring ecosystem (Eureka, Spring Security, Micrometer), and is better suited for Spring Boot shops that want full programmatic control. Kong is better for polyglot environments where the gateway team wants plugin-based configuration without writing Java code.

**Q: How does AWS API Gateway work with Lambda authorizers?**
**Short:** A Lambda authorizer runs before the backend, returning a cacheable IAM policy that allows or denies access.

A Lambda authorizer is a Lambda function that runs before the backend Lambda (or HTTP endpoint). It receives the request token (JWT, API key, or custom header) and returns an IAM policy document that allows or denies access to the API resource. AWS API Gateway caches the authorizer response for a configurable TTL (`authorizerResultTtlInSeconds` defaults to 300 seconds, maximum 3600; 0 disables caching). Usage plans and API keys enforce rate limits and quotas per client on REST APIs. This model is fully serverless — no always-on gateway instances to manage.

**Q: How do you propagate correlation IDs through the gateway?**
**Short:** A global filter generates or reuses an X-Correlation-ID header and propagates it through logs and downstream calls.

A Global filter checks for an X-Correlation-ID header. If absent (i.e., the request originates from an external client), the filter generates a UUID and sets it. If present (internal service-to-service call relayed through the gateway), it reuses the existing ID. The filter adds the correlation ID to the outgoing request headers (forwarded to downstream services), adds it to the response headers (returned to the client for support tickets), and writes it to the MDC for structured logging. All downstream services must propagate this header to their own outbound calls.

**Q: What are the security risks of an API gateway and how do you mitigate them?**
**Short:** Key risks include DDoS, header injection, and internal header spoofing, mitigated with a WAF and header stripping.

The gateway is a high-value attack target. Risks: DDoS (mitigate with rate limiting and WAF), injection via headers or query params (validate and sanitize at the gateway), internal header spoofing (strip X-User-Id and X-User-Roles from incoming external requests before JWT validation; re-set them from validated JWT claims), JWT algorithm confusion attacks (explicitly specify allowed algorithms, reject "none" alg). Always run the gateway behind a WAF (AWS WAF, Cloudflare) for layer 7 protection. Run the gateway in a private subnet; expose it only via a load balancer with HTTPS.

**Q: How do you implement graceful degradation when a downstream service is unavailable?**
**Short:** Configure a CircuitBreaker filter's fallbackUri to return a cached or degraded response instead of failing outright.

Configure a `CircuitBreaker` filter with a `fallbackUri` for every route. The fallback endpoint returns either a cached response (from Redis or an in-memory cache), a degraded response (indicating reduced functionality), or a clear error message. For example, if the recommendation service is down, return an empty recommendations list rather than failing the product page. Design fallback responses with the client's user experience in mind: which features can be silently degraded versus which require explicit error messaging.

---

## 13. Best Practices

- Keep the gateway thin: routing, auth, rate limiting, logging, and SSL termination only. No business logic.
- Run a minimum of 3 gateway instances behind a load balancer. Never a single instance in production.
- Define circuit breakers and fallback URIs for every route. Test fallback paths explicitly in load tests.
- Rate limit by authenticated user ID, not by IP, for authenticated endpoints.
- Strip internal headers (X-User-Id, X-User-Roles) from incoming external requests and re-populate them only from validated JWT claims.
- Log every request at the gateway with correlation ID, service name, HTTP method, path, status code, and latency. Ship logs to a central aggregator.
- Use the BFF pattern when client types diverge significantly in data shape requirements.
- Version APIs via path prefixes or headers. Support at least two versions simultaneously during client migration.
- Implement request size limits as default filters to protect all downstream services from large body attacks.
- Health check all gateway instances and configure the load balancer to route around unhealthy instances.
- Test gateway configuration changes in a staging environment with traffic replay before production deployment.

---

## 14. Case Study

### API Gateway Migration: From Nginx Routing Table to Spring Cloud Gateway

**Context** (illustrative composite — the company, numbers and timings below are a teaching scenario, not a published case): A fintech company running 35 microservices with a hand-maintained Nginx configuration file of 2,300 lines for routing. JWT validation was implemented in 20 out of 35 services (inconsistently). Rate limiting existed for 3 services. No circuit breakers. A security audit found that 8 services were accepting requests without JWT validation.

**Problem**: every new service required an Nginx config PR reviewed by the ops team. JWT validation was duplicated and inconsistently implemented. A JWT library vulnerability required patching 20 services. No rate limiting on 32 services meant one abusive client could starve others.

**Solution: Spring Cloud Gateway**

Phase 1: Deploy Spring Cloud Gateway behind existing AWS ALB. Mirror 10% of traffic to the gateway while Nginx handles the rest. Validate routing behavior.

Phase 2: Implement global JWT authentication filter. Strip auth code from 20 services over 6 weeks. All auth now centralized.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph OLD["Old Flow — duplicated auth (20 services)"]
        oc(["Client"]) --> nginx@{ icon: "logos:nginx", form: "square", label: "Nginx", pos: "b", h: 44 }
        nginx --> ou("UserService<br/>validates JWT")
        nginx --> oo("OrderService<br/>validates JWT")
        nginx --> op("PaymentService<br/>validates JWT")
        nginx --> omore("...17 more<br/>each validates JWT")
    end

    subgraph NEW["New Flow — centralized auth"]
        nc(["Client"]) --> alb2@{ icon: "logos:aws-elb", form: "square", label: "ALB", pos: "b", h: 44 }
        alb2 --> scg("Spring Cloud Gateway<br/>validates JWT once")
        scg --> nu("UserService<br/>trusts X-User-Id")
        scg --> no("OrderService<br/>trusts X-User-Id")
        scg --> np("PaymentService<br/>trusts X-User-Id")
    end

    class oc,nc io
    class ou,oo,op,omore lossN
    class scg req
    class nu,no,np train
```

Twenty services each re-implementing JWT validation (red) become three lines that trust a single gateway-injected header (green) — the same fix that let a JWT library patch ship in 2 hours instead of an estimated 3 weeks.

Phase 3: Implement Redis-backed rate limiting. All 35 services now rate-limited by user ID. 100 requests/second per user, burst to 200.

Phase 4: Add circuit breakers with fallback routes for all 35 services. Fallback responses designed with product team.

Phase 5: Introduce Mobile BFF and Web BFF. Mobile BFF returns compact payloads (no descriptions, reduced image URLs, pagination at 20 items). Web BFF returns full payloads with API composition for product detail pages.

**Architecture after migration**:
```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    alb@{ icon: "logos:aws-elb", form: "square", label: "AWS ALB<br/>HTTPS", pos: "b", h: 44 }

    subgraph GWT["Gateway Tier (SCG instances)"]
        mbff("Mobile BFF<br/>50 req/s/user")
        wbff("Web BFF<br/>100 req/s")
        pbff("Partner BFF<br/>API key + quota")
    end

    alb --> mbff
    alb --> wbff
    alb --> pbff

    net("Internal Network<br/>Redis rate limits")

    mbff --> net
    wbff --> net
    pbff --> net

    subgraph SVC["35 Downstream Services"]
        us("UserSvc")
        os("OrderSvc")
        ps("PaySvc")
        cs("CatalogSvc")
        more("...32 more")
    end

    net --> us
    net --> os
    net --> ps
    net --> cs
    net --> more

    class mbff,wbff,pbff req
    class net base
    class us,os,ps,cs,more base
```

All three BFFs share one ALB entry point and one Redis-backed rate-limit store — each setting its own per-key limit, tightening or matching the global 100 req/s/user established in Phase 3 — then fan out to the same 35 downstream services — the end state of the migration described above.

**Results**:
- JWT patching: 1 gateway deployment instead of 20 service deployments. Patch delivered in 2 hours vs estimated 3 weeks.
- Rate limiting coverage: 3/35 services to 35/35 in 2 weeks.
- Circuit breaker coverage: 0/35 to 35/35. First month: 12 circuit breaker trips, all returned fallback responses instead of cascading failures.
- New service onboarding: add 4 lines of YAML to gateway config. No ops team involvement.
- Mobile app load time: reduced 340ms average (4 sequential API calls) to 95ms (1 gateway call with parallel composition).
