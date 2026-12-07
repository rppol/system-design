# Zero-Downtime Deployments and Configuration for Spring Services

> **A deployment that requires downtime is a deployment that destroys revenue.**  
> Zero-downtime deployment is not just a DevOps concern — it is a database schema and API
> contract discipline. The key constraint: during any rolling deploy, old and new versions of
> your service run simultaneously against the same database. Every change must be backward
> compatible across that transition window.

---

## 1. Concept Overview

Zero-downtime deployment (ZDD) requires that:
1. Old and new instances can run simultaneously against the same database
2. New instances can handle requests during startup before they are ready
3. Old instances can finish in-flight requests before shutdown
4. Database schema migrations are backward compatible across the deploy window
5. External configuration changes are propagated without restart

In Spring Boot + Kubernetes, the standard ZDD stack is:
- **Rolling deploy** — Kubernetes replaces pods one at a time; old pods coexist with new ones
- **Readiness probe** — Kubernetes only routes traffic to ready pods
- **Graceful shutdown** — Spring Boot 2.3+ finishes in-flight requests before shutting down
- **Flyway/Liquibase** — database migrations run at startup; must be backward compatible
- **Spring Cloud Config / `@RefreshScope`** — configuration changes without pod restart

---

## 2. Intuition

Think of a zero-downtime deploy as changing the tyres on a moving car. The car (your service)
cannot stop; passengers (requests) are in-flight. The constraint:

- You can change one tyre at a time (rolling deploy)
- The car must work with mixed tyres (old + new code versions in parallel)
- You cannot change the axle geometry while passengers are sitting (non-backward-compatible DB migration)

The Expand-Contract pattern is the "mixed-tyre" rule: add new capabilities alongside old ones
first, then remove the old ones only after all instances have moved to new.

**Key insight:** The most dangerous deploy is the one that works in isolation but fails when
old and new code share the same database table for 5–10 minutes during rollout. Every
`ALTER TABLE` must be tested with both old and new application code running against it.

---

## 3. Core Principles

### 3.1 Expand-Contract pattern (the only safe schema migration approach)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph P1["PHASE 1: EXPAND (new DB schema, old code still works)"]
        e1["Add nullable column"]
        e2["Add new table"]
        e3["Create new index CONCURRENTLY on PostgreSQL\nno table lock"]
    end
    subgraph P2["PHASE 2: MIGRATE (deploy new code; old code still compatible)"]
        m1["Deploy new app version\nwrites new column, reads with null fallback"]
        m2["Backfill existing rows (batch UPDATE)"]
        m3["Old instances still running: ignore the new column"]
    end
    subgraph P3["PHASE 3: CONTRACT (final cleanup; old code is gone)"]
        c1["Add NOT NULL constraint\nafter all instances run new code"]
        c2["Drop old column"]
        c3["Remove compatibility logic from new code"]
    end

    P1 --> P2 --> P3

    class e1,e2,e3 train
    class m1,m2,m3 mathOp
    class c1,c2,c3 frozen
```

### 3.2 Readiness vs Liveness probes

- **Readiness probe**: "am I ready to receive traffic?" — used by Kubernetes to gate traffic.
  Return `200 OK` only when DB connections are established, Kafka consumer is ready, and cache
  is warmed. Return `503` during startup or graceful shutdown.
- **Liveness probe**: "am I alive?" — used by Kubernetes to restart a stuck pod.
  Return `200 OK` unless the application is in a deadlock or unrecoverable state. Must not
  call external dependencies (a DB outage should not cause your pod to be killed).

**Critical mistake:** using the same implementation for both. A liveness probe that checks DB
connectivity will kill your pods when the DB is slow — creating a cascade of restarts that
makes the outage worse.

### 3.3 Graceful shutdown sequence

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a

    term(["Pod marked Terminating"]) --> ep(["Endpoint removal starts<br/>kube-proxy and load balancers update"])
    term --> pre(["preStop sleep 5s<br/>pod still serves traffic"])
    pre --> sig(["SIGTERM to the JVM"])
    sig --> s2(["Readiness set to REFUSING_TRAFFIC"])
    s2 --> s3(["Web server stops accepting<br/>and drains in-flight requests<br/>timeout-per-shutdown-phase"])
    s3 --> s4(["Other SmartLifecycle phases stop<br/>Kafka listener containers<br/>commit offsets and close"])
    s4 --> s5(["Beans destroyed<br/>HikariCP closes the pool"])
    s5 --> s7(["JVM exits with code 0"])

    class term,s7 io
    class ep req
    class pre,sig,s2,s3,s4,s5 mathOp
```

---

## 4. Types / Architectures / Strategies

Four mechanisms combine for a zero-downtime release: graceful shutdown and probes in Spring Boot
(§4.1), probe and termination settings in the pod spec (§4.2), backward-compatible Flyway
migrations (§4.3), and runtime configuration refresh (§4.4). The rollout strategy itself
(rolling, blue-green or canary) is compared in §8.

### 4.1 Spring Boot graceful shutdown + readiness probe configuration

```yaml
server:
  shutdown: graceful                        # the DEFAULT since Boot 3.4 (was 'immediate'
                                            # before that, so older configs had to set it)
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s         # the drain budget. NOTE: there is no
                                            # 'server.shutdown.timeout' property -- this is
                                            # the only knob, and it applies per phase.

management:
  endpoint:
    health:
      probes:
        enabled: true                       # default true: /actuator/health/liveness and /readiness
      show-details: when-authorized
  health:
    livenessstate:
      enabled: true
    readinessstate:
      enabled: true
```

### 4.2 Kubernetes pod spec — probes and terminationGracePeriodSeconds

```yaml
spec:
  terminationGracePeriodSeconds: 60        # must be > spring.lifecycle.timeout-per-shutdown-phase
  containers:
    - name: order-service
      image: order-service:1.2.0
      readinessProbe:
        httpGet:
          path: /actuator/health/readiness
          port: 8080
        initialDelaySeconds: 10
        periodSeconds: 5
        failureThreshold: 3                # remove from traffic after 3 consecutive failures
      livenessProbe:
        httpGet:
          path: /actuator/health/liveness
          port: 8080
        initialDelaySeconds: 30            # give the app time to fully start
        periodSeconds: 10
        failureThreshold: 5                # restart after 5 consecutive failures (high bar)
      lifecycle:
        preStop:
          exec:
            command: ["sleep", "5"]        # wait 5s for endpoint removal to propagate BEFORE SIGTERM
          # Kubernetes 1.30+ also accepts a built-in action that needs no sleep binary in the image:
          # preStop:
          #   sleep:
          #     seconds: 5
```

The `preStop: sleep 5` is the most commonly missed ZDD detail: Kubernetes sends SIGTERM and
removes the pod from Endpoints almost simultaneously, but the removal takes 1–3s to propagate
through `kube-proxy` to all nodes. Without the `preStop` sleep, some requests still arrive
at the pod after it starts shutting down, causing connection-refused errors.

---

### 4.3 Flyway backward-compatible migration examples

```sql
-- V2__add_email_verified_column.sql
-- SAFE: nullable column is backward compatible with old code that doesn't know about it
ALTER TABLE users ADD COLUMN email_verified BOOLEAN;  -- nullable, old code ignores it

-- NOT SAFE (deploy later, after all instances on new code):
-- ALTER TABLE users ALTER COLUMN email_verified SET NOT NULL;

-- V3__index_email_verified.sql   <- a SEPARATE migration, and a non-transactional one
CREATE INDEX CONCURRENTLY idx_users_email_verified ON users(email_verified);
```

```properties
# V3__index_email_verified.sql.conf  <- sidecar script config: same folder, migration
#                                       filename + ".conf". This is the ONLY per-migration
#                                       mechanism -- there is no "-- flyway:" comment syntax
#                                       inside the SQL, however often it is written that way.
executeInTransaction=false
```

`CREATE INDEX CONCURRENTLY` is the reason V3 is split out and carries that sidecar: PostgreSQL
refuses to run it inside a transaction block, and Flyway wraps every migration in one by default
(`executeInTransaction` defaults to `true`) — so leaving it in V2 fails with `CREATE INDEX
CONCURRENTLY cannot run inside a transaction block`.

On PostgreSQL that is only half the fix, and the missing half hangs rather than fails. Since
Flyway 9.1.2 the schema-history lock is a **transactional** advisory lock taken on a separate
connection, so a migration excused from its own transaction still blocks behind that one
indefinitely — a Spring Boot app that never finishes starting, with no error to read. Add
`spring.flyway.postgresql.transactional-lock=false` (Flyway's own
`flyway.postgresql.transactional.lock=false`) to switch to a session-level lock.

Recovery is the part that gets skipped. A failed `CREATE INDEX CONCURRENTLY` leaves an **invalid**
index behind — the worst of both states, since PostgreSQL ignores it for reads (it may be
incomplete) while every INSERT, UPDATE and DELETE still pays to maintain it. Find it, drop it
concurrently, and re-run the migration:

```sql
SELECT c.relname
  FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
 WHERE i.indisvalid = false;

DROP INDEX CONCURRENTLY idx_users_email_verified;   -- also cannot run in a transaction block
```

```sql
-- V4__rename_status_column.sql
-- WRONG: renames the column; old code that reads 'status' will fail immediately
-- ALTER TABLE orders RENAME COLUMN status TO order_status;  -- BREAKING!

-- CORRECT: add new column, backfill, then drop old (3-phase Expand-Contract)
-- Phase 1 migration:
ALTER TABLE orders ADD COLUMN order_status VARCHAR(50);
UPDATE orders SET order_status = status;  -- backfill (use batch if millions of rows)

-- Phase 2: app code reads order_status with NULL fallback to status
-- Phase 3 migration (after all pods on new code):
ALTER TABLE orders DROP COLUMN status;
```

### 4.4 `@RefreshScope` for runtime configuration changes

```java
// Config bean updated without restart via Spring Cloud Config + /actuator/refresh.
// No @RefreshScope: ConfigurationPropertiesRebinder rebinds @ConfigurationProperties beans
// in place on every refresh.
@ConfigurationProperties("payment")
public class PaymentConfig {
    private int maxRetries = 3;
    private Duration timeout = Duration.ofSeconds(5);
    private String apiKey;
    // getters + setters
}

// Spring Cloud Bus: broadcasts refresh to all instances via Kafka/RabbitMQ
// POST /actuator/busrefresh → all instances receive message → properties rebound,
// @RefreshScope beans recreated
```

**`@RefreshScope` pitfalls:**
- Beans in `@RefreshScope` are proxied; beans that inject them get a new instance on refresh.
  Any cached state in a `@RefreshScope` bean is lost on refresh.
- `@Scheduled` methods in a `@RefreshScope` bean are not re-scheduled after refresh — the
  scheduler holds a reference to the old bean.
- Use `@RefreshScope` for a bean that reads `@Value` fields or builds an object from config in
  its constructor; a `@ConfigurationProperties` bean is rebound on refresh without it.

---

## 5. Architecture Diagrams

### Rolling deploy with database compatibility window

```
t=0: All pods on v1.0; DB has column 'status'
+--------+   +--------+   +--------+
|  v1.0  |   |  v1.0  |   |  v1.0  |
|  pod1  |   |  pod2  |   |  pod3  |
+--------+   +--------+   +--------+
                                |
                            DB: [status col only]

t=5min: Pod3 replaced; Flyway adds nullable 'order_status'
+--------+   +--------+   +--------+
|  v1.0  |   |  v1.0  |   |  v2.0  |
|  pod1  |   |  pod2  |   |  pod3* |  ← v2.0 writes BOTH status + order_status
+--------+   +--------+   +--------+
                                |
                            DB: [status col + order_status col (nullable)]
v1.0 pods: read 'status' (ignores order_status) ← BACKWARD COMPATIBLE
v2.0 pods: read 'order_status' with null-fallback to 'status'

t=10min: All pods on v2.0
+--------+   +--------+   +--------+
|  v2.0  |   |  v2.0  |   |  v2.0  |
|  pod1  |   |  pod2  |   |  pod3  |
+--------+   +--------+   +--------+
                                |
                            DB: [status + order_status (both populated)]

t+1 day: Phase 3 migration — DROP status column (separate deployment)
```

### Graceful shutdown timeline

```
t=0s    Pod marked Terminating; endpoint removal and preStop hook start
t=0s    preStop: sleep 5s                      ← wait for endpoint propagation
t=5s    preStop completes; SIGTERM delivered to JVM
t=5s    Spring sets readiness = REFUSING (503)
t=5s    Tomcat stops accepting new connections
t=5s    In-flight requests continue processing
t=20s   All in-flight requests complete (or timeout-per-shutdown-phase reached)
t=20s   Kafka consumers commit offsets + close
t=22s   HikariCP drains + closes all connections
t=25s   Spring context destroys all beans
t=26s   JVM exits (clean)

terminationGracePeriodSeconds = 60 → Kubernetes force-kills at t=60s if JVM hasn't exited
```

---

## 6. How It Works — Detailed Mechanics

### 6.1 Broken migration — additive AND restrictive change in one deployment

**Broken — two breaking changes in one migration:**
```sql
-- V3__order_processing_refactor.sql  (BROKEN — multiple breaking changes at once)
ALTER TABLE orders RENAME COLUMN status TO order_status;   -- breaks v1 code reading 'status'
ALTER TABLE orders ALTER COLUMN total SET NOT NULL;         -- breaks v1 code inserting null total
DROP TABLE order_temp;                                      -- breaks v1 code if it still writes temp

-- If v1 and v2 coexist for 5 minutes: v1 pods fail to read 'status' → 500 errors
```

**Fixed — three separate deployments:**
```
Deployment A (v2.0 migration):
  ALTER TABLE orders ADD COLUMN order_status VARCHAR(50);   -- safe: nullable, additive
  UPDATE orders SET order_status = status WHERE order_status IS NULL;  -- backfill

Deployment B (v2.0 code):
  App reads 'order_status' with null coalesce to 'status'
  App writes both 'status' AND 'order_status' during transition

Deployment C (v2.1 cleanup, after v2.0 fully deployed):
  ALTER TABLE orders DROP COLUMN status;                    -- safe: no code reads it
  ALTER TABLE orders ALTER COLUMN order_status SET NOT NULL; -- safe: all rows backfilled
  ALTER TABLE orders ALTER COLUMN total SET NOT NULL;        -- safe: all rows have total
```

---

### 6.2 Custom readiness indicator that checks business dependencies

A plain `HealthIndicator` lands in the *default* health group, not the readiness group — so on
its own the class below has no effect whatsoever on the readiness probe. It must be named in
`management.endpoint.health.group.readiness.include`, alongside the built-in `readinessState`.
The id is the bean name minus the `HealthIndicator` suffix, so the class below, bean
`orderServiceReadinessHealthIndicator`, has the id `orderServiceReadiness`. Omit that one line
and the probe keeps returning UP while the database is unreachable.

```yaml
management:
  endpoint:
    health:
      group:
        readiness:
          include: readinessState,orderServiceReadiness
```

```java
@Component
public class OrderServiceReadinessHealthIndicator implements HealthIndicator {

    private final DataSource dataSource;
    private final KafkaAdmin kafkaAdmin;

    public OrderServiceReadinessHealthIndicator(DataSource dataSource, KafkaAdmin kafkaAdmin) {
        this.dataSource = dataSource;
        this.kafkaAdmin = kafkaAdmin;
    }

    @Override
    public Health health() {
        try (Connection conn = dataSource.getConnection()) {
            conn.isValid(2);   // 2-second timeout
        } catch (SQLException e) {
            // Return DOWN: pod will be removed from traffic
            return Health.down()
                .withDetail("database", "connection failed: " + e.getMessage())
                .build();
        }

        // Check that required Kafka topics exist
        Map<String, TopicDescription> topics;
        try {
            topics = kafkaAdmin.describeTopics("order.events", "order.dlq");
        } catch (Exception e) {
            return Health.down()
                .withDetail("kafka", "topic check failed: " + e.getMessage())
                .build();
        }
        if (!topics.containsKey("order.events")) {
            return Health.down().withDetail("kafka", "topic order.events missing").build();
        }

        return Health.up().build();
    }
}
```

**Liveness (must not check external dependencies):** do not write a liveness
`HealthIndicator`. The liveness group contains only `livenessState`, so a new indicator would
not reach the probe anyway. Change the state Spring Boot already tracks:

```java
@Component
public class DeadlockWatchdog {

    private final ApplicationEventPublisher events;

    public DeadlockWatchdog(ApplicationEventPublisher events) {
        this.events = events;
    }

    // Called when a deadlock or unrecoverable error is detected
    public void markBroken() {
        AvailabilityChangeEvent.publish(events, this, LivenessState.BROKEN);
        // /actuator/health/liveness now returns 503 and Kubernetes restarts the pod
    }
}
```

---

### 6.3 Canary deployment with Spring Cloud Gateway routing

```yaml
# Spring Cloud Gateway: route 5% of traffic to canary (v2) pods
spring:
  cloud:
    gateway:
      server:
        webflux:                            # Gateway 5 namespaces routes by server flavour
          routes:
            - id: order-service-canary
              uri: lb://order-service-canary  # canary deployment (v2, separate K8s Deployment)
              predicates:
                - Weight=group1, 5          # 5% of traffic to canary
            - id: order-service-stable
              uri: lb://order-service         # stable deployment (v1)
              predicates:
                - Weight=group1, 95         # 95% to stable
```

Monitor canary error rate and P99 latency via Micrometer gauges (see
[otel_observability_for_spring.md](./otel_observability_for_spring.md)); promote to 100%
only when canary metrics are within 5% of stable.

---

### 6.4 Blue-green deployment with feature flags

```java
// Feature flag: controlled via Spring Cloud Config without restart.
// Rebound in place on refresh; @RefreshScope is not needed on @ConfigurationProperties.
@ConfigurationProperties("features")
public class FeatureFlags {
    private boolean newCheckoutFlow = false;  // default off

    public boolean isNewCheckoutFlowEnabled() { return newCheckoutFlow; }
    // setter required for @ConfigurationProperties
    public void setNewCheckoutFlow(boolean v) { this.newCheckoutFlow = v; }
}

@Service
public class CheckoutService {

    @Autowired
    private FeatureFlags flags;

    public CheckoutResult checkout(Cart cart) {
        if (flags.isNewCheckoutFlowEnabled()) {
            return newCheckoutFlow(cart);
        }
        return legacyCheckoutFlow(cart);
    }
}
```

**Enable new flow without deployment:**
```bash
# Update config server (e.g., Git-backed Spring Cloud Config)
# Set features.new-checkout-flow=true in config repo
# Trigger Spring Cloud Bus refresh:
curl -X POST http://config-server/actuator/busrefresh
# All instances rebind features.* from the config server; new checkout flow enabled
```

---

### 6.5 Database migration dry-run in CI (Flyway validate)

```java
@SpringBootTest
@Testcontainers
class FlywayMigrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void allMigrations_shouldApplyCleanly() {
        // Flyway auto-runs on Spring Boot startup; if it fails, this test fails
        MigrationInfoService info = flyway.info();
        assertThat(info.pending()).isEmpty();
        assertThat(info.failed()).isEmpty();
    }

    @Test
    void migration_shouldBeBackwardCompatible_withOldCode() {
        // Simulate v1.0 schema + v2.0 migration: verify v1.0 queries still work
        // after the migration runs
        jdbcTemplate.query("SELECT id, status FROM orders LIMIT 1", rs -> null);
        // If the migration dropped 'status', this throws SQLException → test fails
    }
}
```

---

## 7. Real-World Examples

### Stripe — "Online migrations at scale" (2017)

Stripe's engineering blog post "Online migrations at scale" (2017) describes moving subscription
data out of its customer objects into a separate table while the API stayed live. The pattern is
four steps, each deployed and verified on its own: dual-write to the old and new stores, change
every read path to the new store, change every write path to write only the new store, then
remove the old data. Each step is reversible until the last one, which is what makes it the
expand-contract pattern applied to a data model, not only to a column.

### GitHub gh-ost — online schema change for MySQL

GitHub released `gh-ost` in 2016 to run MySQL `ALTER TABLE` on large production tables without
locking them. It creates an empty "ghost" table with the new schema, copies rows across in small
chunks, and applies ongoing changes by reading the binary log, not by adding triggers. Because
no triggers fire on the original table, the copy can be throttled or paused when replicas lag.
The final cut-over is an atomic table rename that takes a short lock. The PostgreSQL equivalent
of the same idea is the expand-contract sequence in §4.3: add, backfill in batches, switch.

### Kubernetes endpoint propagation — why the preStop sleep exists

When a pod is deleted, the kubelet starts the termination and the endpoints controller removes
the pod from the Service at the same time. The removal then has to reach `kube-proxy` on every
node, plus any external load balancer or ingress controller, and that takes from under a second
to several seconds. A pod that gets SIGTERM and closes its listener at once refuses the requests
still routed to it during that window. The `preStop` sleep keeps the pod serving until the
routing has caught up, and graceful shutdown then drains what is in flight.

### PostgreSQL 11 — `ADD COLUMN` with a constant `DEFAULT` became metadata-only

Before PostgreSQL 11, `ALTER TABLE ... ADD COLUMN x INT DEFAULT 0` rewrote every row under an
`ACCESS EXCLUSIVE` lock, so on a large table it was an outage. Since PostgreSQL 11, a non-volatile
default is stored in the catalog and returned for old rows on read, so the statement only needs a
brief lock and no rewrite. A volatile default such as `DEFAULT clock_timestamp()` still rewrites
the table. Know which version production runs before you plan the expand phase.

### Netflix Archaius — dynamic properties without restart

Netflix built Archaius so that services read configuration as dynamic properties: the library
polls its configuration sources and updates property values in a running JVM, and code reads the
current value on each use. Spring Cloud Config with refresh applies the same idea to Spring
beans, with one difference that matters: a Spring bean that copied a value at construction time
keeps the old value until it is rebound or recreated, which is why §4.4 separates
`@ConfigurationProperties` rebinding from `@RefreshScope`.

### Amazon — "Automating safe, hands-off deployments"

The Amazon Builders' Library article "Automating safe, hands-off deployments" describes how
Amazon pipelines release to production. A change goes first to one box, then to one Availability
Zone, then to waves of increasing size across Regions. Each stage has a bake time, and alarms on
the service's own metrics roll the change back automatically if they fire. The point for a
Spring service is that readiness probes are only the first gate: the rollout tool must also
watch error rate and latency after the pods are ready (see the Argo Rollouts answer in §12).

---

## 8. Tradeoffs

| Strategy | Downtime | Rollback speed | DB migration constraint | Cost |
|----------|---------|---------------|------------------------|------|
| Rolling deploy | Zero | Slow (roll forward then back) | Must be backward compatible | Low (existing infra) |
| Blue-green | Zero | Instant (flip LB) | Both versions need to share DB | 2× infra cost temporarily |
| Canary | Zero | Instant (route 0% to canary) | Same as rolling (canary + stable coexist) | Minimal extra cost |
| Recreate | Full downtime | N/A (always forward) | Can make breaking changes | Simplest |
| Shadow deploy | Zero | N/A (no traffic) | No constraint | 2× infra + complex |

| Config change strategy | Restart required | Risk | Use case |
|----------------------|-----------------|------|---------|
| `@RefreshScope` + Bus | No | Bean state lost; potential startup side effects | Feature flags, rate limits |
| Pod restart (new ConfigMap) | Yes | Brief downtime if no rolling | Sensitive config (DB URL, secrets) |
| Spring Cloud Config pull | No (with @RefreshScope) | Same as @RefreshScope | Any dynamic config |
| Kubernetes Secrets rotation | No (with volume-mounted secrets) | Application must re-read the file | Credential rotation |

---

## 9. When to Use / When NOT to Use

### Use rolling deploy when:
- Your migration is backward compatible (additive changes: add nullable column, new index)
- You can accept 1–3 minute transition windows where old and new code coexist
- Infrastructure is already Kubernetes-based

### Use blue-green when:
- Instant rollback is required (financial systems, payment processing)
- The migration is too complex for backward-compatible rolling deploy
- You can afford 2× infrastructure cost for the deployment window

### Use canary when:
- You want to validate new code against real production traffic before full rollout
- The service has high enough traffic that a 5% canary sample is statistically significant

### Avoid rolling deploy when:
- The schema migration is NOT backward compatible (column rename, NOT NULL addition, type change)
  — use blue-green or plan a 3-phase Expand-Contract before attempting rolling

---

## 10. Common Pitfalls

### Pitfall 1 — Non-backward-compatible migration in same deploy as code change

**Broken:**
```
Deploy v2.0 (contains Flyway migration + new code in one artifact):
Flyway: ALTER TABLE orders RENAME COLUMN status TO order_status;  -- breaking!
Code: reads 'order_status'

During rolling deploy: v1.0 pods still running → read 'status' → column not found → 500 errors
```

**Fixed:** Deploy the Flyway migration (additive only) first, then deploy the code change.
The migration must run forward-compatible with the OLD code still running.

---

### Pitfall 2 — Liveness probe checking external dependencies

```yaml
# BROKEN: liveness probe calls /actuator/health which checks DB
# When DB is slow, health returns DOWN → Kubernetes kills pod → cascade restart
livenessProbe:
  httpGet:
    path: /actuator/health   # checks DB, Kafka, Redis — ALL external deps
```

**Fixed:**
```yaml
livenessProbe:
  httpGet:
    path: /actuator/health/liveness   # only checks LivenessState (internal JVM state)
readinessProbe:
  httpGet:
    path: /actuator/health/readiness  # checks DB, Kafka, etc.
```

---

### Pitfall 3 — Missing preStop sleep causes deployment-time errors

Without `preStop: sleep 5`, pods receive SIGTERM while still receiving traffic (Kubernetes
endpoint removal takes 2–3s to propagate). New connections to the pod get ECONNREFUSED.
Always include `preStop: exec: sleep 5` in production pod specs.

---

### Pitfall 4 — `terminationGracePeriodSeconds` shorter than `timeout-per-shutdown-phase`

```yaml
# BROKEN: SIGKILL arrives before Spring Boot finishes shutdown
terminationGracePeriodSeconds: 20
spring.lifecycle.timeout-per-shutdown-phase: 30s
# After 20s, Kubernetes SIGKILL kills the JVM mid-shutdown → in-flight requests aborted
```

**Fixed:** `terminationGracePeriodSeconds = preStop + spring.lifecycle.timeout-per-shutdown-phase + 10s buffer`
= 5 + 30 + 10 = 45s minimum.

---

### Pitfall 5 — `@RefreshScope` on a `@KafkaListener` bean

`@RefreshScope` proxies the bean and re-creates it on `/actuator/refresh`. If a `@KafkaListener`
bean is in `@RefreshScope`, its Kafka container (the listener thread) is stopped and a new one
is started on each refresh. During the 100–200ms restart, messages are not consumed — causing
consumer lag spikes. Fix: keep `@KafkaListener` beans in non-`@RefreshScope` beans and inject
the `@RefreshScope` config via a non-proxied accessor method.

---

### Pitfall 6 — Flyway migration locks table during peak traffic

`ALTER TABLE ... ALTER COLUMN ... SET NOT NULL` on a large table takes an `ACCESS EXCLUSIVE`
lock and scans every row while holding it, blocking all reads and writes for the migration
duration. On a 10M-row table, this can take 30–60 seconds, causing a 500-error spike. Fix:
(1) add the column as nullable first (a brief lock, no scan); (2) backfill in small batches at
off-peak hours; (3) add `CHECK (col IS NOT NULL) NOT VALID`, which needs only a brief
`ACCESS EXCLUSIVE` lock and no scan; (4) `VALIDATE CONSTRAINT`, which scans under a
`SHARE UPDATE EXCLUSIVE` lock, so reads and writes continue; (5) on PostgreSQL 12+,
`SET NOT NULL` then uses the valid CHECK and skips the scan. Set `lock_timeout` on each DDL step
so a queued lock cannot stall traffic behind it.

---

## 11. Technologies & Tools

| Tool | Role | Notes |
|------|------|-------|
| Flyway / Liquibase | Schema migrations | Flyway: SQL-first; Liquibase: XML/YAML/JSON; both support Spring Boot auto-run |
| Spring Boot Actuator probes | `/health/liveness` + `/health/readiness` | Separate endpoints since Spring Boot 2.3 |
| Spring Cloud Config | Centralised config + `@RefreshScope` | Git-backed or Vault-backed; Spring Boot auto-configures |
| Spring Cloud Bus | Broadcast refresh to all instances | Kafka or RabbitMQ backed |
| Kubernetes `rollingUpdate` strategy | Rolling deploy | `maxUnavailable: 0, maxSurge: 1` for zero-downtime |
| Spinnaker | Advanced deploy pipelines (canary, blue-green) | Netflix OSS; integrates with GKE, EKS |
| Argo Rollouts | Progressive delivery (canary, blue-green) | Kubernetes-native; analysis + promotion |
| Spring Cloud Gateway `WeightRoutePredicateFactory` | Canary routing | Weighted traffic split to canary pods |
| Testcontainers Flyway test | Verify migration backward compatibility | See [testcontainers_and_test_strategy.md](./testcontainers_and_test_strategy.md) |
| `pg_repack` (PostgreSQL) | Online table and index rebuild | Removes bloat while reads and writes continue; takes `ACCESS EXCLUSIVE` only briefly at the start and end. Does not add constraints |

---

## 12. Interview Questions with Answers

**Q: What is a zero-downtime deployment and what are the key requirements to achieve it in Spring Boot?**
**Short:** A deployment that drops no requests, which needs graceful shutdown, readiness probes, a preStop sleep and backward-compatible schema changes.

A zero-downtime deployment is a rolling replacement of running instances where no requests
are dropped or return errors during the transition. In Spring Boot + Kubernetes, four requirements
must be met: (1) Graceful shutdown — `server.shutdown=graceful` ensures in-flight requests
complete before the pod exits. (2) Readiness probe — Kubernetes only routes traffic to pods
reporting `/actuator/health/readiness` as UP, preventing new traffic from reaching pods during
startup. (3) `preStop` sleep — a `preStop: sleep 5` hook delays shutdown by 5 seconds, giving
Kubernetes time to remove the pod from load balancer routing before SIGTERM is delivered.
(4) Backward-compatible DB migrations — since old and new pods coexist for 1–5 minutes, all
schema changes must be readable by both versions simultaneously.

**Q: What is the Expand-Contract pattern for database schema migrations?**
**Short:** Add the new structure beside the old, migrate code and data while both work, and remove the old structure only after every instance has moved.

Expand-Contract (also called Parallel Change) is a three-phase approach to making
non-backward-compatible schema changes without downtime. Phase 1 (Expand): add the new
structure alongside the old one — add nullable columns, new tables, new indexes. Deploy code
that writes to both old and new structures. Phase 2 (Migrate): backfill existing data from
the old to the new structure; both old and new code versions continue working. Phase 3 (Contract):
once all instances run the new code and data is fully migrated, remove the old structure —
drop the old column, add NOT NULL constraints, remove the compatibility code. The key constraint
is that each phase is a separate deployment, separated by time: Phase 1 must complete on all
instances before Phase 2 is deployed, and Phase 2 must run everywhere before Phase 3.

**Q: Why must liveness and readiness probes use separate implementations?**
**Short:** A failed liveness probe restarts the pod, so it must check only internal state, while readiness only removes the pod from traffic and can check dependencies.

A readiness probe answers "am I ready to receive traffic?" and should check that all
dependencies (DB, Kafka, cache) are healthy. If Redis is down, returning `503` from readiness
is correct — the pod should stop receiving traffic. A liveness probe answers "am I alive?"
and should check only internal JVM state (no external calls). If a liveness probe checks DB
health and the DB is slow, Kubernetes kills and restarts the pod — creating a cascade of
restarts that makes the outage worse: all pods restart simultaneously, none are ready, 100%
downtime. Spring Boot 2.3+ provides `/actuator/health/liveness` and
`/actuator/health/readiness` as separate endpoints. By default the readiness group contains only
`readinessState`, so a dependency check reaches the readiness probe only when you add it with
`management.endpoint.health.group.readiness.include`. Always use the appropriate endpoint for
each probe type.

**Q: What does `server.shutdown=graceful` do and what are the related configuration values to set?**
**Short:** It stops new requests and lets in-flight ones finish, bounded by timeout-per-shutdown-phase, and the pod grace period must cover preStop plus that timeout.

`server.shutdown=graceful` (Spring Boot 2.3+, and the default since 3.4) configures Tomcat/Jetty/Netty to stop accepting new
requests immediately on shutdown but allow in-flight requests to complete before the server
shuts down. This is controlled by `spring.lifecycle.timeout-per-shutdown-phase` (default 30s):
Spring waits up to this duration for each `SmartLifecycle` shutdown phase (the web server
drain first, then later phases such as Kafka listener containers); beans such as the HikariCP
pool are destroyed after the phases end. If requests don't complete within the timeout, they are forcibly terminated.
Related settings: `terminationGracePeriodSeconds` in the Kubernetes pod spec must be set to
at least `preStop sleep time + spring.lifecycle.timeout-per-shutdown-phase + 10s buffer`.
With `preStop sleep 5s` and `timeout 30s`, set `terminationGracePeriodSeconds: 60` minimum.
Without this coordination, Kubernetes sends SIGKILL before Spring finishes graceful shutdown.

**Q: How do you handle configuration changes that must propagate to all instances without a restart?**
**Short:** Use Spring Cloud Config with Spring Cloud Bus, which tells every instance to refresh, rebinding properties and recreating @RefreshScope beans.

Use Spring Cloud Config (Git-backed) + `@RefreshScope` + Spring Cloud Bus. Configuration values
stored in a Config Server Git repository are fetched by all instances on startup. When a value
changes, `POST /actuator/busrefresh` (or the Bus trigger from a Git webhook) broadcasts a
`RefreshRemoteApplicationEvent` via Kafka or RabbitMQ to all instances. Each instance
re-fetches its config from the Config Server and re-creates all `@RefreshScope` beans. The
refresh propagates in <10 seconds to 1,000+ instances. Key limitations: (1) `@RefreshScope`
beans lose their internal state on refresh (caches, counters); (2) `@Scheduled` methods on
`@RefreshScope` beans stop after refresh; (3) database URLs and connection pool settings should
NOT be `@RefreshScope` — changing them at runtime requires careful connection pool lifecycle
management.

**Q: How do you use a `preStop` hook in Kubernetes to achieve zero-downtime rolling deploys?**
**Short:** Add a preStop sleep of about 5 seconds so the pod keeps serving while endpoint removal reaches every node, before SIGTERM starts the shutdown.

The `preStop` hook runs before Kubernetes sends SIGTERM to the container. The standard ZDD
pattern is `preStop: exec: command: ["sleep", "5"]` — this delays SIGTERM by 5 seconds.
Why: Kubernetes removes the pod from the `Service` endpoints list at the same time it starts
terminating the pod, but the endpoint removal must propagate through `kube-proxy` and iptables on all
nodes (typically 1–3 seconds). During this propagation window, some nodes still route new
connections to the terminating pod. The `preStop` sleep ensures the pod continues accepting
connections for 5 seconds while the endpoint removal propagates, then gracefully shuts down
after SIGTERM. Without this, requests that arrive in that window get ECONNREFUSED. Kubernetes
1.30+ also offers a built-in `preStop: sleep: seconds: 5` action, which works in a distroless
image that has no `sleep` binary.

**Q: What are the risks of using `@RefreshScope` on beans that maintain state?**
**Short:** A refresh recreates the bean, so in-memory state is lost, scheduled methods can stop, and proxy cycles can cause trouble.

`@RefreshScope` proxies the annotated bean; on `/actuator/refresh`, the proxy is cleared and
the bean is re-instantiated. Risks: (1) State loss — any in-memory state (rate limiter counters,
warm caches, circuit breaker state) is reset to initial values. A rate limiter that was tracking
50 in-flight requests resets to 0 — temporarily allowing more than the configured limit.
(2) `@Scheduled` loss — the `TaskScheduler` holds a reference to the old bean instance; after
refresh, the scheduled method is no longer called until the next application restart. Fix: use
`@Scheduled` on a non-`@RefreshScope` bean that reads config from a `@RefreshScope` config
object. (3) Circular proxy issues — if bean A (non-scope) injects bean B (`@RefreshScope`),
bean A gets a proxy reference; calling B's methods always delegates to the current bean
version, which is correct. But if B injects A, the cycle can cause issues with Spring's proxy
creation. Mitigate by keeping `@RefreshScope` on config-only beans, not service beans.

**Q: What is the difference between a canary deploy and a blue-green deploy?**
**Short:** Blue-green switches all traffic between two full environments at once, while canary sends a small share of traffic to the new version and grows it.

Blue-green maintains two complete identical production environments (blue = current, green = new);
traffic is switched all-at-once from blue to green at deploy time via a load balancer update.
Rollback is instant: switch back to blue. Cost: 2× infrastructure during the deploy window.
Canary deploys route a small percentage of traffic (1–5%) to the new version alongside the
full production environment. Canary success is measured by error rate, latency, and business
metrics. Only after validation is the canary promoted to 100%. Canary is slower to complete
(hours vs minutes for blue-green) but provides real-traffic validation with a limited blast
radius. Use blue-green when: instant rollback is required, or the deploy involves stateful
data plane changes. Use canary when: validating algorithmic changes (recommendation, pricing)
with real user behaviour, or when 2× infrastructure cost is not justified.

**Q: How do you add a NOT NULL constraint to a large existing table without downtime?**
**Short:** Add a NOT VALID check constraint, backfill, validate it under a weak lock, then SET NOT NULL, which skips the scan on PostgreSQL 12+.

On PostgreSQL 12+, use the `NOT VALID` + `VALIDATE CONSTRAINT` pattern: (1) `ALTER TABLE orders
ADD CONSTRAINT orders_status_not_null CHECK (status IS NOT NULL) NOT VALID` — this adds the
constraint without checking existing rows: a brief `ACCESS EXCLUSIVE` lock and no scan, and new
writes are checked from then on. (2) Run a
background backfill: `UPDATE orders SET status = 'PENDING' WHERE status IS NULL` in small batches.
(3) `ALTER TABLE orders VALIDATE CONSTRAINT orders_status_not_null` — this acquires a
`SHARE UPDATE EXCLUSIVE` lock and validates all rows. Reads and writes continue; only other DDL
and VACUUM on the table are blocked. (4) After validation, use `ALTER TABLE orders ALTER COLUMN
status SET NOT NULL` — on PostgreSQL 12+, this detects the valid CHECK constraint and skips the
full-table scan, then drop the now-redundant CHECK. Set `lock_timeout` before each DDL step.
For very large tables (>100M rows), Flyway can execute steps 2–3 in a separate migration with
a loop, committing every 10,000 rows.

**Q: How do you test that your Flyway migrations are backward compatible in CI?**
**Short:** Apply the new migration in a Testcontainers database and run the old version's queries and inserts against it, plus a full startup test.

Run three test scenarios using Testcontainers in CI: (1) Forward compatibility: apply all
migrations up to version N-1, then run the new migration V_N, then execute SQL queries from
the OLD application code against the migrated schema — verify no errors. (2) Application
startup test: `@SpringBootTest` with Testcontainers PostgreSQL applies all Flyway migrations at
startup; test failure = broken migration SQL. (3) Dual-version test: apply V_N migration; then
instantiate both the old and new JPA entity classes and verify both can `SELECT` from the
migrated table without errors. This is the key test: it catches the case where the migration
adds a NOT NULL column that the old entity doesn't know about — the old `INSERT` will fail.
Automate these tests in a CI stage that runs between the "build new version" and "deploy to
staging" steps. Reference: [testcontainers_and_test_strategy.md](./testcontainers_and_test_strategy.md).

**Q: How does Spring Cloud Config with Vault support secret rotation without a restart?**
**Short:** Instances refresh secrets from Vault, but a HikariDataSource is never refreshed, so set the new password through Hikari's MXBean and keep the old one valid.

Spring Cloud Config supports a Vault backend (`spring.cloud.config.server.vault.host`). Application
instances fetch secrets (DB passwords, API keys) from Vault via the Config Server at startup.
When a secret is rotated: (1) The new secret is written to Vault under a new version. (2) A
refresh (`/actuator/refresh`, or a Bus broadcast) makes each instance re-fetch from Vault and
rebind its properties. (3) The `DataSource` does not follow: `com.zaxxer.hikari.HikariDataSource`
is the default value of `spring.cloud.refresh.never-refreshable`, so Spring Cloud never refreshes
or rebinds it. Push the new password into the running pool instead, from a listener on
`EnvironmentChangeEvent`: `dataSource.getHikariConfigMXBean().setPassword(newPassword)`, then
`dataSource.getHikariPoolMXBean().softEvictConnections()` so idle connections are replaced and
busy ones are closed when returned. (4) Keep the old credential valid for at least the pool's
`maxLifetime` (30 minutes by default), because a connection opened with it can live that long.
With Vault dynamic database secrets, the lease overlap gives this window. This achieves
zero-downtime credential rotation without pod restart.

**Q: What is Argo Rollouts and how does it implement canary deployments differently from a rolling update?**
**Short:** Argo Rollouts replaces a Deployment with a Rollout that shifts traffic in steps and promotes or aborts based on metric analysis.

Argo Rollouts is a Kubernetes-native progressive delivery controller that replaces `Deployment`
with a `Rollout` resource supporting canary and blue-green strategies. Unlike a Kubernetes
rolling update (which gradually replaces all pods), Argo Rollouts gives fine-grained control:
route exactly 5% of traffic to canary, wait 30 minutes, check Prometheus `AnalysisTemplate`
metrics (error rate, P99 latency), automatically abort and rollback if metrics fail the gates.
Integration with Spring Boot: the `Rollout`'s pod template carries the usual `readinessProbe`
on `/actuator/health/readiness`; Argo Rollouts only advances the canary when the required number
of canary pods pass that probe. The `AnalysisTemplate` queries Prometheus for Spring Boot's
`http_server_requests_seconds_bucket` (P99) and the error ratio from
`http_server_requests_seconds_count{outcome="SERVER_ERROR"}`; if either
exceeds the configured threshold during the canary window, the rollout is automatically aborted
and old pods restored.

---

## 13. Best Practices

- **Schema migrations must precede code changes** — deploy Flyway migration (additive only)
  before deploying the code that uses the new schema.
- **Use separate liveness and readiness probe endpoints** — never mix external dependency checks
  into the liveness probe.
- **Always include `preStop: sleep 5`** in production pod specs — eliminates deployment-time
  ECONNREFUSED errors.
- **Set `terminationGracePeriodSeconds ≥ preStop + shutdown-timeout + 10s buffer`**.
- **Test migrations with old code before deploying new code** — the migration must not break
  the currently running version.
- **Use `@RefreshScope` only for config beans, not service beans** — avoid state loss on refresh.
- **Use canary deployments for algorithmic or pricing changes** — validate with real traffic
  before 100% rollout; a 5% canary with Prometheus gate is production-safe.
- **Instrument deploy events in Grafana** — annotate deployments on metric dashboards so P99
  changes after deploy are instantly visible.
- **Document the Expand-Contract phases** — track which phase each schema change is in via
  Flyway migration comments; Phase 3 cleanup often gets forgotten.

---

## 14. Case Study

### Zero-downtime migration in design_batch_pipeline.md

Reference case study: [../design_batch_pipeline.md](../design_batch_pipeline.md)

The batch pipeline ETL job reads from a `customers` table and writes to a processed `customers`
table. A schema migration adds a `tier_version` column to support the new tiering algorithm:

**Phase 1 migration (V4__add_tier_version.sql):**
```sql
-- SAFE: nullable column, additive change, backward compatible
ALTER TABLE customers ADD COLUMN tier_version INT;
```
- Old batch job: ignores `tier_version` in SELECT/INSERT (nullable, no default required)
- New batch job: reads `tier_version`, writes it on each processed row

**Phase 2 code change (deployed next):**
```java
// ItemProcessor reads tier_version; null-safe (old rows have null)
@Override
public CustomerOutput process(Customer input) {
    int version = input.getTierVersion() != null ? input.getTierVersion() : 1;
    // ... process with version
    return new CustomerOutput(input, computedTier, version + 1);
}
```

**Phase 3 migration (deployed after 100% rollout of Phase 2):**
```sql
-- SAFE: all rows now have tier_version set by Phase 2 batch runs
UPDATE customers SET tier_version = 1 WHERE tier_version IS NULL;  -- backfill
ALTER TABLE customers ALTER COLUMN tier_version SET DEFAULT 1,
                      ALTER COLUMN tier_version SET NOT NULL;
```

**Key result:** The batch job continued processing during the entire 3-phase migration with no
job failures, no data corruption, and no pause in customer tier updates. Total migration window:
48 hours (Phase 1 to Phase 3); actual downtime: 0 seconds.

See also: [testcontainers_and_test_strategy.md](./testcontainers_and_test_strategy.md) for
testing Flyway migrations for backward compatibility with Testcontainers.
