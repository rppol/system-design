# Clips, stills and page faults: spring

Source: `src/main/java/com/rutik/systemdesign/spring/`. Paths below are relative to it.
Strength: A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. A clip with an owner elsewhere is only named here.

## bean_lifecycle/bean_lifecycle.md

### Clips
**proxy-comes-after-post-construct** (A)
- Place: 5, state diagram, and 10 Pitfall 4 (also 2 key insight)
- Idea: init code runs on the bare object; the wrapper that opens transactions is put around it one step later.
- Rests on: "The AOP proxy is created at `BPPAfter`, one step before `Ready` — anything that runs earlier (the constructor, `@PostConstruct`) executes on the raw, unproxied bean."
- Steps: 1 constructor makes a bare object, repo empty. 2 fields are filled. 3 `@PostConstruct` calls `migrate()`: no wrapper, no transaction begins. 4 only now a ring (proxy) goes around the object. 5 callers get the ring. 6 start again, `migrate()` on an event listener: the call crosses the ring. 7 transaction opens, then commits.
- Numbers: none.
- Diagram: adds to the first state diagram; keep it.
- One clip for spring_proxies, spring_transactions, spring_aop. lld self-call-skips-the-proxy is the other half (not the same).
- **prototype-forgotten-after-handover** (B): the container hands out three prototypes and keeps none, so at close only the singletons get `@PreDestroy` (the 5 flowchart shows most).
- **drain-and-close-share-one-grace-period** (B): 30 s grace, 25 s drain, 5 s to close 10 connections; with a 30 s drain SIGKILL comes first. Owner: hld finish-before-you-stop. Serves zero_downtime and containers pages.
- Owned elsewhere: lld fresh-bean-handed-over-only-once (6 prototype in singleton, Q3); java one-instance-forever-inside-a-singleton.

### Stills
- 4: timeline of context start: bean definitions loaded, `BeanFactoryPostProcessor`, post-processors registered, singletons (each runs the steps), `SmartInitializingSingleton`, `ContextRefreshedEvent`, `SmartLifecycle.start` by phase, `ApplicationReadyEvent`; then stop in reverse phase, then destroy callbacks.

### Page faults
- 10 Pitfall 4 says of `repo.save` in `@PostConstruct` "Runs WITHOUT a transaction". A Spring Data repository save is transactional by itself (needs source). Only the method-wide transaction is missing.
- 14 Pitfall 3 fix keeps `A @Autowired B b` and B (still with `@Autowired A a`), a cycle, while Q14 says "Spring Boot 2.6 and later reject all circular references unless `spring.main.allow-circular-references=true`". The fix would not start.
- 14 `DataSourceMetricsProcessor`: a `BeanPostProcessor` found by `@Component` that takes `MeterRegistry` in its constructor, which Q "Can a @Configuration class be a BeanPostProcessor" warns makes beans early (doubt).

## case_studies/case_studies.md

No clips and no stills: an index of the case studies with a dependency tree.

## case_studies/cross_cutting/otel_observability_for_spring.md

### Clips
- No new A. Reuse: hld one-number-through-all-services (3.2, 6.4 `traceparent` over HTTP and Kafka), hld choose-the-trace-at-the-end (7 head vs tail sampling), hld one-label-too-many (6.2, 10 Pitfall 1), java trace-id-stays-on-the-first-thread (6.3 `@Async`).

### Stills
- 3.3: chain for an exemplar: histogram bucket keeps one `trace_id`, Prometheus memory buffer (100000, WAL, not in blocks), dot in Grafana, trace in Tempo.

### Page faults
- Sampling. Q "What sampling strategy": "in the app, a `ParentBased(TraceIdRatioBased(0.05))` sampler for the baseline" and "export every span to the OTel Collector and let its `tail_sampling` processor keep traces". With 5% at the head, 95% of errors never reach the collector. Same in 7 and 10 Pitfall 3 ("Use 1–10% head-based sampling in production, and keep every error trace with a `status_code` policy"), and the 4.2 value 0.1.
- 6.2: `try (obs)` on an `Observation`; it is not `AutoCloseable` (needs source), and no scope is opened.
- 6.1 comment: "Starts a span (inherits current traceId from MDC)". The parent comes from the trace context; 4.3 says MDC is filled from the span.

## case_studies/cross_cutting/resilience4j_patterns.md

### Clips
- **own-limit-trips-the-breaker** (B): the rate limiter refuses our own extra calls, the breaker around it counts each refusal as a failure and opens on a healthy service.
- Reuse: hld breaker-opens-and-tests (3.1, 5, Q1, Q2), java retry-knocks-on-an-open-breaker (4.4), java window-drops-the-oldest-call (6 sliding window), hld slow-service-takes-all-threads (7 time limiter arithmetic: 200 threads, 45 s, full in 4 s), hld retry-storm-with-jitter (Q thundering herd).

### Stills
- 6 rate limiter: timeline of 1 s cycles with 100 permits reset at each start, a caller that waits up to 200 ms and is refused.

### Page faults
- Q "What happens when both the circuit breaker and the rate limiter are applied": "The inner RateLimiter fires first" and "(CB outer, RateLimiter inner), the request reaches the RateLimiter first (innermost)". The outer breaker is reached first. The limiter only decides first whether the call goes out.
- 6 heading "`AtomicRateLimiter` token bucket" but the text is "Available permits reset to limitForPeriod (100)" each period, a fixed window (doubt on the name).
- 5 first diagram leaves out RateLimiter, which 1 and 3 put between breaker and TimeLimiter and 4.1 configures.
- 2: "50 callers each retry 3 times ... receives 150 calls". Three retries each is 200 calls; 150 is `maxAttempts: 3`.

## case_studies/cross_cutting/testcontainers_and_test_strategy.md

### Clips
- **wrong-key-test-talks-to-the-laptop** (B): the old `spring.redis.host` binds to nothing, the test uses `localhost:6379`, and it passes wherever Redis runs.
- No A. Lifecycles are a table and a flowchart already.

### Stills
- 3.2: timeline of 2 test classes with 3 methods each, container starts marked: instance field 6, static field 2, singleton 1, reuse 0 on the next run.

### Page faults
- 4.3 `concurrentUpdate_shouldRespectOptimisticLocking`: the "concurrent" write is `UPDATE orders SET status='PROCESSING' WHERE id=?`, which does not change the version, so the later save has no conflict to find. All of it also runs in the one test transaction.
- 6.3: `@DataJpaTest` is transactional, so `seedInventory(1)` is not committed and the two pool threads cannot see the row; `successes` cannot be 1 as written. The comment says "H2 does not enforce REPEATABLE READ correctly", but the test uses `SELECT ... FOR UPDATE`.
- 14 stampede test: `dbCallCount` is never incremented (only the comment "Inject a spy"), so `isEqualTo(1)` fails.
- 10 Pitfall 2: "5–10s per method for PostgreSQL". Q on startup: "1–2 seconds from a cached image" and "50 test classes × 1.5s = 75s".
- 8 table: "Testcontainers + WireMock ... Provider-side contract tests". A WireMock stub stands in for the provider, so it tests the consumer (doubt).

## case_studies/cross_cutting/zero_downtime_deploys_and_config.md

### Clips
- **pool-keeps-the-old-password** (B): Vault has the new password and Spring refreshes properties, but the Hikari pool is not refreshed; push it in, evict soft, keep the old one valid for `maxLifetime` (30 min). Serves spring_cloud_config and secrets pages.
- **schedule-stays-on-the-old-bean** (B): refresh builds a new `@RefreshScope` bean and the scheduler is left with the old one.
- Reuse: database rename-column-two-versions (3.1, 4.3, 5, 6.1), database keep-serving-until-the-news-arrives (4.2 preStop, 5 shutdown timeline, Pitfall 3), hld finish-before-you-stop (3.3), backend database-down-restarts-every-pod (3.2, Pitfall 2), database check-new-rows-first-old-rows-later (Pitfall 6), database ghost-table-catch-up-swap (7 gh-ost), devops rolling-update (5).

### Page faults
- 4.3, 5 and 6.1: v1 pods write only `status` while v2 reads `order_status` "with NULL fallback to status". A v1 update after the backfill leaves a non-null old value in `order_status`, and v2 reads it. Needs a trigger or a second backfill.
- 6.1: v2.0 "writes both 'status' AND 'order_status'", then v2.1 drops `status` ("safe: no code reads it"). v2.0 pods still write it during the v2.1 rollout and will fail. 3.1 has the same gap for "Drop old column".
- 10 Pitfall 4: "5 + 30 + 10 = 45s minimum". Q on `server.shutdown`: "With `preStop sleep 5s` and `timeout 30s`, set `terminationGracePeriodSeconds: 60` minimum".
- 6.2: `conn.isValid(2);` the result is thrown away, so a dead connection that returns false still reports UP.
- 6.1 and 14 run `SET NOT NULL` with no `CHECK ... NOT VALID` first, which Pitfall 6 says locks and scans a large table.
- 10 Pitfall 5: that a refresh stops and restarts the listener container, 100 to 200 ms (needs source).

## case_studies/design_api_gateway.md

### Clips
- **breaker-never-sees-a-500** (B): a 500 is a normal answer, not an exception, so the breaker stays closed until the filter is told which status codes count (Q on 4xx).
- **hung-redis-holds-every-request** (B): Redis drops packets, each limited request waits 60 s before the built-in fail-open; with a 50 ms timeout it passes and a counter rises.
- Reuse: devops/pilot event-loop-freeze (4.3, or the spring_webflux clip if one is made), hld idempotency-key-retry (4.7, War Story 5), backend forged-user-id-is-removed (4.2, Q strip the JWT), backend each-gate-gets-a-small-share (War Story 3), hld breaker-opens-and-tests (4.6).

### Page faults
- 3 diagram numbers TracingFilter 1, AuthFilter 2 (order 0), MetricsFilter 3 (order HIGHEST+1). HIGHEST+1 runs before order 0.
- 5 table: "Backend services also validate JWTs". Last Q on JWT: "The design here uses gateway-only auth (strips JWT, adds headers)". With gateway-only auth, the fail-open branch of 4.2 lets a request in unchecked, with any `X-User-ID` the client sent. 4.2 does not remove incoming headers or the JWT.
- 2: "~10,000 EVAL ... ops/sec" from unique users. The limiter runs one script per request, so 50,000/s at peak on limited routes.
- 8 Runbook 2: "3 allowed calls" for `payment-service-cb`; 4.6 sets 2 for payments (3 is the order breaker).
- War Story 1 is about `/api/health`, its fix test is `GET /actuator/health`. 8 Runbook 3 says to add `/actuator/health` to `PUBLIC_PATHS`, which already has it.
- War Story 5: a slow response or "connection timeout treated as `BAD_GATEWAY`". A response timeout gives 504, which the retry statuses do not list (needs source).
- 8 Runbook 6: a rotation is "visible for up to 5 minutes". The cache is read by `kid`, so a new `kid` is a miss and is fetched at once (doubt).

## case_studies/design_batch_pipeline.md

### Clips
**new-run-id-forgets-the-progress** (A)
- Place: 4.5 (also War Story 2, Q on unique `run.id`)
- Idea: the saved progress belongs to the job's identifying values; a value that is new each launch makes a new job that knows nothing.
- Rests on: "A unique `run.id` (e.g., `System.currentTimeMillis()`) on every launch creates a brand-new instance each time"
- Steps: 1 a launch with `run.date` opens a record. 2 8 partitions, 6 COMPLETED, 2 stop at 7.5 of 10 million rows. 3 relaunch with a new `run.id`: a second empty record. 4 all 8 start at row 0, committed rows are written again. 5 start again: same `run.date`. 6 the old record is found. 7 6 partitions are skipped, 2 go on from their count.
- Numbers: 10 and 7.5 million, 8 partitions (page). The 6 and 2 split is `example`.
- Diagram: none for this, new.
- One clip with the spring_batch page.
- Reuse: backend bookmark-saved-with-the-chunk (chunk commit and step state, Q exactly-once), java all-hold-one-and-want-one-more (War Story 3), lld shared-strategy-field-overwritten (4.2).

### Page faults
- 4.1 `.skipLimit(100_000)` sits on `workerStep`, and the limit counts per step execution. With 8 partitions of 1.25M rows the job can skip 800,000 (8%), not the "1% of total" of section 1.
- War Story 5: "`OutOfMemoryError` in partition 3 at 1:47 AM", but the job starts at 2 AM (`0 0 2 * * *`). 160 MB of chunk data on `-Xmx8g` also does not explain an OOM. "68 minutes of SLA breach" and "missed its 5 AM SLA by 40 minutes".
- War Story 2 "writing 7.5 million duplicate rows"; 4.5 comment "double-writes 750,000 already-committed rows".
- War Story 3: with 8 connections and 8 partitions that each want one more, the threads wait until the pool times out, they do not run "serially". "6 hours instead of 45 minutes" against the design's 23 minutes.
- 5 table: "250 countries × 10M lookups = 250M DB reads". One lookup per record is 10M reads (and the product is 2.5 billion).
- 10 growth: "buying back a decade of the same 40%/year growth". 53 minutes into a 3 h window is 3.4 times, under 4 years at 40%.
- Q chunk size: 10,000-row batches "triple rollback scope"; 10 benchmark says "+10× rollback cost".
- 2 connection budget: 2 for metadata, "Total minimum ... 10"; 10 formula: 4, "12 minimum".

## case_studies/design_boot4_fleet_upgrade.md

### Clips
**new-producer-old-consumer-cannot-read** (A)
- Place: 4.6 Jackson 3 across a mixed fleet (also Scenario 1)
- Idea: each service passes its own tests, but the new one writes an enum in a new form, the old reader drops the message, and the producer's canary stays green.
- Rests on: "When a 4.2 service writes `\"Paid in full\"`, a 3.5 consumer cannot read it."
- Steps: 1 `payments` and `ledger` on 3.5, `"PAID_IN_FULL"` passes. 2 `payments` moves to 4.2. 3 its own tests are green. 4 it writes `"Paid in full"`. 5 `ledger` cannot read it: dead-letter topic. 6 `payments` shows no errors. 7 14,000 messages in 35 minutes. 8 start again with `use-jackson2-defaults`: the old form, all read.
- Numbers: 14,000 and 35 (Scenario 1).
- Diagram: none, new.
- One clip with spring_boot_4_migration.
- **catch-lets-the-parse-error-through** (B): a bad file was logged and skipped, after the upgrade its error passes `catch (IOException)` and ends the loop (4.7).
- **same-starter-name-other-protocol** (B): the service starts and reports UP with no RabbitMQ consumer, and the queue grows to 90,000.

### Stills
- 4.3: the two BOM orders, Maven (first wins) and Gradle with the Spring plugin (last wins), with the gRPC versions 1.84.1 and 1.85.1 that each picks. The table covers the rule, so low need.

### Page faults
- 4.1: "Resilience4j, for example, ships `resilience4j-spring-boot4`; see Resilience4j Patterns". That page says "no `spring-boot4` artifact exists" (needs source).
- 4.10: the canary query ends each ratio with `or vector(0)`, so missing data gives 0 minus 0 and passes. The text below says "\"no data\" must count as a failure".

## case_studies/design_distributed_caching.md

### Clips
**every-instance-drops-its-own-copy** (A)
- Place: 3, write path, and 4.4 (also Q1)
- Idea: each instance keeps its own copy in memory, so a write must tell all of them; one that misses the message serves the old value until its timer ends.
- Rests on: "Instances stop receiving invalidation messages. L1 caches serve stale data until Caffeine's `expireAfterWrite` TTL (5 minutes) expires naturally."
- Steps: 1 five instances, each with price 10 in memory, Redis has 10. 2 one instance writes 12 to the database, then Redis. 3 then it publishes on `cache-invalidation`. 4 four drop their copy. 5 one has lost its connection, it keeps 10. 6 the four read 12 from Redis. 7 after 5 minutes the fifth drops 10 too.
- Numbers: 5 instances, 5 minutes (page). 10 and 12 are `example`.
- Diagram: adds to the write path. The page code publishes too early (see faults), fix it first.
- One clip with spring_caching.
- **one-loader-per-instance** (B): `sync=true` lets one of 500 threads load in each JVM, so 5 instances make 5 database loads (Q2).
- **missing-id-reaches-the-database-every-time** (B): an exception is never cached, so each repeat of a missing ID goes to the database until a marker value is stored (4.8).
- Reuse: backend cache-aside-first-read (3 read path), backend cache-gone-small-database (War Story 3), hld cache-stampede-one-refill (4.3), cs_fundamentals maybe-here-or-surely-not (4.9).

### Stills
- 10 or War Story 4: keys all written at 9:00 with one TTL fall at 10:00, with plus or minus 10% they spread over 12 minutes (bars over time).

### Page faults
- 4.3: `publishInvalidation` runs inside the method, and `@CachePut` and `@CacheEvict` write Redis after it returns. Another instance can drop its copy, read the old value from Redis, and keep it for 5 minutes.
- 4.8: `if (p == MISS)` compares references. A marker read back from Redis is a new object, so it is returned as a real product.
- 3 diagram: `@CachePut` L2, then `@CacheEvict` L1, then publish. The code's `put` writes both levels and publishes first.
- War Story 3: "L1 Caffeine ... absorbs the hot 50%" then "At L1 hit rate = 70%". With 50% the database gets 10,000/s, not 6,000.
- 8 Runbook 5: "`ApplicationRunner` failures do not block startup by default". An exception from a runner fails the startup; only one caught inside it is silent.
- Q Bloom filter: it "offers no protection" against random UUIDs. A filter rejects any ID it never saw, of any form.
- 1 puts Redis Cluster out of scope (single instance, `maxmemory=256m`), 10 sizes 500,000 objects on 3 shards (1 says 50,000 hot).

## case_studies/design_distributed_rate_limiter_spring.md

### Clips
- No new A. Reuse: database lost-update-last-item (4.2, two pods both pass the check), backend tokens-fill-the-bucket (4.1), hld minute-edge-lets-double-through (Pitfall 1), backend old-window-fades-out (6, Cloudflare sum 49.5).
- **each-pod-lets-its-own-burst-through** (B): in the fallback each of 20 pods divides the rate but keeps the full capacity, so the burst is 20 times the limit (5, Decision 3).

### Stills
- Pitfall 3 or 4.1: none needed, the script reads in order.

### Page faults
- Pitfall 5: says `getRequestURI()` included the query string. It does not (servlet API). (needs source)
- 4.4 builds the key from the full `getRequestURI()`. Pitfall 5 says to use an endpoint group "not the full URI", so `/export/1` and `/export/2` get separate buckets.
- 3 diagram: "/api/search 10 req/s", default "100 req/min". 4.6 YAML: search 2 tokens/s, default 10 tokens/s.
- 4.3: the comment says "local fallback kicks in", the code returns `allowed` and calls no fallback.
- 5, Decision 3: the fallback divides the rate by `podCount` but passes the full `config.capacity()`.
- Pitfall 2: one fixed spoofed address still has one bucket, so it cannot give "50×". The value must change each time.
- Pitfall 3: "5% more requests" and "108 req/s against a 100 req/s limit" do not agree.

## case_studies/design_event_driven_microservice.md

### Clips
- No new A. Reuse: backend outbox-one-transaction (4.2, War Story 1), database skip-locked-workers (4.3), backend crash-before-offset-saved (4.4, War Story 2), backend bad-message-steps-aside (4.4, `@RetryableTopic`), backend second-relay-overtakes-the-first (Q SKIP LOCKED), backend more-consumers-than-partitions and same-key-same-partition (War Story 3), backend rebalance-stops-the-group (War Story 4), hld saga-undoes-backwards (4.5).
- **stock-says-no-before-the-money-arrives** (B): `inventory.failed` comes first, the order goes to FAILED, then the charge succeeds and nobody refunds it (4.5, doubt: the page does not tell this, fix the code first).

### Stills
- 1 or 4.1: state diagram of an order. PENDING, PAYMENT_CONFIRMED, COMPENSATION_IN_PROGRESS, FAILED, SHIPPED. The page calls `canTransitionTo` and never shows the allowed moves.

### Page faults
- 4.5 and Q simultaneous failure: "receiving either event in any order leads to the correct terminal FAILED state". The code refunds only from PAYMENT_CONFIRMED. If `payment.completed` comes after FAILED, `transitionTo` throws and the charge stays.
- 4.2 and War Story 1 FIX: `paymentService.charge(req)` still runs inside the transaction, so a failed commit leaves a charge with no order. It also breaks "no synchronous inter-service calls" (1).
- War Story 2: lost `payment.completed` events leave orders "stuck in PAYMENT_CONFIRMED". The handler of that event sets this state, so they stay PENDING.
- 2: "330 GB total across Kafka cluster". 10: "987 GB of stored log, i.e. ~330 GB per broker".
- 2 lag budget: "70 events/sec × 60s = 4,200". The peak is 280 events/s, 70 is orders/s. Same line in 10.
- 2 lists 8 topics. The code and diagram also use `order.failed` and `fulfillment.shipped`.
- 10: "5 services consume order.created". The diagram shows 2.

## case_studies/design_idempotent_payment_api.md

### Clips
- No new A. Reuse: backend same-key-at-same-time (4.4), backend idempotency-key-retry (3), backend outbox-one-transaction (4.5, Decision 2), lld rollback-stops-at-the-network (Q crash before commit), backend slow-call-holds-the-connection (Pitfall 6).
- **lock-goes-back-to-the-pool** (B): a session advisory lock outlives the commit, the connection returns to the pool with it, and another connection that asks waits without end (4.8, same mechanics as backend setting-stays-on-the-connection).
- **try-lock-turns-the-second-caller-away** (B): the blocking lock keeps a connection for each retry, the try lock returns 409 at once (4.9).

### Stills
- none. The sequence diagram and the SQL cover the structure.

### Page faults
- 4.9: the controller calls `tryAcquireAdvisoryLock` on a `@Transactional` service, with no transaction of its own. The `_xact_` lock is released when the method returns, so it blocks nothing.
- 8 Runbook 4: "call provider first ... then begin transaction". The lock and the stored-key check then come after the charge, against 1 "without re-charging".
- 1: "different client ID, same key" must return `IDEMPOTENCY_KEY_CONFLICT`. The primary key is `(client_id, idempotency_key)`, so these are two rows. 4.7 and 11 use the error for a different body.
- Decision 3 drops time partitions. A unique key on a partitioned PostgreSQL table must include the partition key, and 4.1 has `(client_id, idempotency_key)` only.
- 8 alerts on `payment.in_progress.stale_count` and a stale job. 4.5 writes IN_PROGRESS in the same transaction, so no such row is ever visible after a crash.

## case_studies/design_mcp_tool_platform.md

### Clips
- No new A. Reuse: backend each-hop-asks-for-a-smaller-token (4.5, token passthrough), hld login-lost-on-other-server (4.7, war story 5).
- **each-step-up-drops-the-last-grant** (B): a client that asks only for the challenged scope loses the other grant each time, the union keeps both (4.6).
- **runbook-text-becomes-a-tool-call** (B): text in a resource reaches the model and starts an action that nobody asked for (Runbook 4). The llm section can own it.

### Stills
- 2, catalogue tokens: 3 bars, 85,000 (340 tools), 15,500 (62), 2,250 (9), with the 6,000 budget line.

### Page faults
- 4.8: the audit aspect runs "inside the scope aspect", so a refused call never reaches it. Its `denied` outcome and requirement 7 (full audit) then fail for refused calls.
- 4.3 and 2: the 2,250 tokens come from `ToolSearchToolCallingAdvisor` in the client. 1 says the platform ships no host. Other hosts get 15,500, above the "< 6,000" target.
- 4.6: a `@ControllerAdvice` returns the 403. An MCP tool error does not pass through MVC controller advice. (doubt, needs source)
- War story 2: the log names "the MCP server rather than the human". A forwarded caller token still carries the human as subject. (doubt)
- 10: "30 connections per service, 3 replicas = 90. Sized 3x headroom". 90 over 15.2 concurrent calls is 6 times.

## case_studies/design_modulith_to_microservices_extraction.md

### Clips
**deleted-listener-strands-its-rows** (A)
- Place: 4.9 BROKEN then FIX (also 1 Intuition, Q delete the listener)
- Idea: a stored event row names its listener, so if the code goes while a row is open, nobody runs it and nothing throws.
- Rests on: "It does not find it, logs `Listener ... not found! Skipping invocation and leaving event publication ... failed.`, and leaves the row in place."
- Steps: 1 an order commits with a row that names `OrderPlacedToShipment`. 2 the row is still open. 3 the class is deleted. 4 the retry job looks for the name. 5 no listener: a log line, the row stays. 6 health is green, the order gets no shipment. 7 start again: the listener stays and returns early, the retry completes the row. 8 the gauge is 0 for 24 hours, then delete.
- Numbers: 24 hours (page).
- Diagram: none, new.
- One clip with spring_modulith.
- Reuse: hld split-shard-while-live (4.8, fence, catch up, switch), hld no-way-back-after-the-switch (4.8 reverse copy), hld old-system-loses-one-route-at-a-time (4.7), database replication-slot-fills-disk (Scenario 2), backend second-relay-overtakes-the-first (4.2 ordering).
- **fence-waits-for-the-open-writer** (B): a SHARE lock waits for the open write, then one transaction changes the owner and takes the write permission away (4.8).
- **cancel-arrives-before-the-order** (B): the cancel handler inserts a CANCELLED row, so the late `order-placed` finds it and stops (4.4).

### Stills
- none.

### Page faults
- 4.8 and 8(d): the reverse copy brings `tracking_event` rows back, but no step moves the identity value on the shop side before rollback. 4.5 says sequence values are not copied, so new inserts can clash.
- 8(c): the cutover runbook starts the live consumer group and has no offset reset, which 4.8 says must come first.

## case_studies/design_multitenant_api.md

### Clips
- No new A. Reuse: backend name-tag-left-on-the-worker (4.2, War story 2), backend setting-stays-on-the-connection (2, `search_path` behind PgBouncer transaction mode).
- **migration-queues-live-requests** (B): 500 DDL tasks borrow the serving pool, live requests wait behind them and fail at 30 s. A pool of its own keeps them apart (2, 4.6).

### Stills
- 2 tier table: one app with 10 dedicated pools, 6 shared pools and 1 free pool in front of one database. The table states it, so low need.

### Page faults
- 2 and 10: 20 connections serve 10,000 requests/s only if each holds one for 2 ms. 10 takes 20 ms for a request and 8(b) shows a 45 ms query.
- 2 tier table: 265 connections. 1: "single-tier max 50". 10: "3 pools × 20 connections = 60".
- War story 1: "tenant identity always comes from the signed JWT, never request input". 4.2 takes it from the `X-Tenant-ID` header first.
- 3 and 5 verify a JWT for each tenant. 4.5 builds `DaoAuthenticationProvider`, which checks a username and password.
- War story 2: "writing tenant A's data into tenant B's schema", then the code comment "saves to tenant A's schema, not B's".
- 4.5 and 3: for an unknown tenant, `factory.createForTenant` calls `.schemaName()` on null before the interceptor can return 404. (doubt, only with credentials)

## case_studies/design_oauth2_authorization_server.md

### Clips
- No new A. Reuse: backend stolen-code-is-useless (3, PKCE, Pitfall 5), backend refresh-token-used-twice (Decision 2, Runbook 2, Pitfall 2), hld two-keys-until-the-mail-is-through (4.3, Runbook 1, same idea for signing keys; add the "publish before you sign" step).
- **stolen-token-fails-without-the-key** (B): a bearer token works from anywhere, a DPoP token also needs a fresh proof signed with the client's key (4.7). `spring_security_jwt_oauth` can own it.
- **two-pods-two-keys-one-name** (B): each pod makes its own key under one `kid`, so a token from pod-1 fails against the key set from pod-2 (4.3).
- **prefix-match-sends-the-code-away** (B): `startsWith` accepts `callback.attacker-controlled.io` and the code goes there (4.8).

### Stills
- Runbook 1: time bars for the two keys. New key published, 5 minutes, it starts to sign, 15 minutes, old key removed.

### Page faults
- 2 and 3 keep refresh tokens in Redis ("60 MB in Redis"). Decision 4 keeps them in PostgreSQL. 4.5 wires one Redis service for all, and one `OAuth2AuthorizationService` bean cannot split them.
- Runbook 1 waits "at least one JWKS cache TTL (5 minutes)". Pitfall 3 sets `max-age=3600` and publishes each key 1 hour ahead.
- 2: 3 sessions a day and a 7 day TTL, but only 100,000 × 3 = 300,000 live refresh tokens. That is one day of sessions. (doubt)
- Decision 2: with rotation off a stolen refresh token "can be reused indefinitely". 1 ends it after 7 days.
- Runbook 4: "revoke all active tokens" with a delete in the database. Issued JWTs stay valid to expiry (Decision 1).
- 10: the formula `Tn x (Cm - 1) + 1` is HikariCP's rule to avoid deadlock, not to size a pool. (needs source)

## case_studies/design_rag_service_spring_ai.md

### Clips
- No new A. Reuse: database filter-after-search-leaves-four (4.2, small tenant gets 0 of 8 rows, iterative scan gets 8), hld hold-money-until-the-bill (4.5, reserve then settle), database lost-update-last-item (4.5, parallel requests pass on one reading).
- **switch-model-only-before-the-first-word** (B): before any text a second model can start over, after it the answer would have two halves that do not fit (4.6, the state diagram shows most of it).
- **request-filter-throws-out-the-tenant** (B): a filter sent with the request replaces the retriever's own filter, so another tenant's rows come back (4.1).

### Stills
- none. The diagrams and tables cover the structure.

### Page faults
- none found. The cost, size and pod sums check out.

## case_studies/design_realtime_notification_service.md

### Clips
- No new A. Reuse: hld missed-messages-after-reconnect (4.2, Pitfall 1, save before publish), hld one-comment-one-publish (5 Decision 3), hld slow-phone-blocks-all (4.6), hld retry-storm-with-jitter (Pitfall 3), backend same-key-same-partition (Pitfall 6), old-line-clears-the-new-one (4.1).
- **second-message-overtakes-the-first** (B): the listener container gives each message to its own task, so two messages for one user can reach the socket swapped (11 ordering).
- **promo-flood-holds-back-order-alerts** (B): a retried batch fills the shared topic and order messages wait behind it (Pitfall 7).

### Stills
- none. The sequence diagram covers the delivery path.

### Page faults
- 4.1: `afterConnectionClosed` checks `isEmpty()` and then removes the user. A new session added between the two steps is lost, and the pod unsubscribes.
- 4.4 and 4.7: only the WebSocket handler subscribes to Redis and receives messages. Nothing calls `SseController.deliverToUser`, so SSE clients get no live messages.
- 4.6 adds the decorator to the map, 4.1 removes the raw session. The decorator has no `equals` for that, so the entry stays. (needs source)
- 4.9: each of five Redis calls takes 200 ms (500 s a poll). The fix limits only PUBLISH to 200 ms, so the time does not change.
- Pitfall 4: the sets are per user (1 or 2 sessions), so copy on write copies tiny arrays. It cannot give "arrays of growing sizes" or 800 ms pauses as told.
- 2: history is sized for "100,000 active users", but 500,000 connections are open at once. 500,000 × 50 × 500 B = 12.5 GB, not 2.5 GB.
- 11 read receipts: `ZCARD - SCARD` goes wrong because the ZSET is cut to 50 and the read set is not. `getUnread` also returns read items, and the repository has no `markRead`.
- 11 slow consumer: "the consumer group falls behind in Kafka" when delivery blocks. Delivery runs behind Pub/Sub, not on the consumer thread.
- Runbook 3: "500,000+ channels" is the symptom, and 2 gives 500,000 channels as normal.
- Intuition: "§5 Decision 2 shows why it costs 17×". The 17× is in Decision 3.

## database_migrations/database_migrations.md

### Clips
- No new A. Reuse: database rename-column-two-versions (6.11, Pitfall 1), check-new-rows-first-old-rows-later (6.11, V22 to V22.2), index-build-while-writes-go-on (Pitfall 5), backend new-pods-lock-each-other-out (4.3, 8).
- **killed-pod-leaves-the-lock-row** (B): the migrating pod dies, `LOCKED` stays true and each next deploy fails until `releaseLocks` (Pitfall 4, the state diagram shows it).
- **renamed-field-grows-an-empty-column** (B): `ddl-auto=update` adds `total_amount` beside `amount`, new code reads nulls (Pitfall 2).

### Stills
- none.

### Page faults
- 6.11: an old pod can change `customer_phone` after a new pod filled `customer_phone_e164`. The backfill takes only NULL rows, so the stale value stays.
- 6.11: Deploy 3 pods stop writing `customer_phone` while old pods still read it. Phase 2 says new pods "read e164", but no Deploy 2 code changes the read.
- 6.11 says `lastId` is a "Resumable cursor. A crashed job restarts from here". It is a local variable and starts at 0.
- 6.11: 400 s of work in 13,200 s is 3%, so idle time is 97%, not "99%".
- 6.12 and Q: a test from an empty database cannot find checksum drift. It records and checks the same files. 14 counts "2 checksum drift" caught this way.
- 6.5 runs `REFRESH MATERIALIZED VIEW CONCURRENTLY customer_ltv_summary`. 6.2 creates that name as a plain view.
- 6.10 and 11 use `spring.liquibase.labels`. Boot names it `label-filter`. (needs source)

## dependency_injection/dependency_injection.md

### Clips
**early-reference-closes-the-circle** (A)
- Place: 6, "Circular References and the Three-Level Singleton Cache", and the Q on the three caches.
- Idea: A is handed to B before A is finished, and if A needs a proxy it is made at that moment.
- Rests on: "`B` needs `A`. `getSingleton(\"a\")` misses `singletonObjects`, misses `earlySingletonObjects`, finds the factory, calls it, and moves the result to `earlySingletonObjects`."
- Steps: 1 three empty boxes: finished, early, factories. 2 A's constructor runs, a factory for A goes in box 3. 3 A's fields need B, B is built. 4 B needs A, boxes 1 and 2 miss. 5 the factory runs, A with its proxy ring moves to box 2. 6 B gets it and goes to box 1. 7 A gets B and goes to box 1. 8 again with constructor injection: no A exists yet, so the start fails.
- Numbers: none.
- Diagram: none, new.
- One clip for ioc_container and spring_proxies. java.md names spring as its owner.
- **qualifier-removes-before-primary-picks** (B): the qualifier cuts the candidate list first, so the primary bean is gone before `@Primary` is read (4, the flowchart shows most).
- Reuse: lld fresh-bean-handed-over-only-once (6 ObjectProvider).

### Stills
- none.

### Page faults
- 6 `@Resource(name = "stripePaymentService")` comment: "by name first, then type". With a name given there is no type fallback. (needs source)

## filters_and_interceptors/filters_and_interceptors.md

### Clips
**body-can-be-read-only-once** (A)
- Place: 4.4, 6.4 and 10 Pitfall 2.
- Idea: a filter that reads the body leaves nothing for the controller; the wrapper keeps a copy of what the controller reads, so the filter can see it only afterwards.
- Rests on: "the body is available for inspection only after the chain completes, not before, because the wrapper caches bytes as they are read — not upfront."
- Steps: 1 body bytes wait in a pipe: filter, then controller. 2 the filter reads them all, the pipe is empty. 3 the controller gets nothing: "Required request body is missing". 4 again with the wrapper, its copy box empty. 5 the filter looks too early, sees nothing. 6 the controller reads, each byte also drops in the box. 7 after the chain the filter reads the box.
- Numbers: cap 64 KB (6.4). The body text is an example.
- Diagram: none, new.
- Reuse: lld/backend name-tag-left-on-the-worker (Pitfall 1 tenant leak), hld littles-law-shop (6.5).

### Stills
- none.

### Page faults
- 14: `TraceIdFilter` has `@Order(-100)` and must run "before Spring Security". 12 gives Security the order -100 too.
- 14: the filter sets `X-Trace-Id` after `chain.doFilter`. A committed response drops a late header.
- 5 exception flowchart: `@ExceptionHandler` comes after `afterCompletion`, and `ex` is "non-null". A resolver runs first, and a handled exception is not passed in `ex`. The Q on `postHandle` repeats it. (needs source)
- 14 last pitfall fix: on an unhandled exception the `finally` block reads status 200, before the error dispatch sets 500.
- 12 Q filter too early: `addFilterBefore(..., UsernamePasswordAuthenticationFilter.class)` is already after `SecurityContextHolderFilter`, so it is not the case the answer describes.
- 4.5 says `postHandle` and `afterCompletion` run on the async thread. 12 says `afterCompletion` runs on another thread than "`preHandle` and `postHandle`".

## ioc_container/ioc_container.md

### Clips
**early-bean-misses-the-wrapper** (A)
- Place: 14 Pitfall 1 and Q "Why does instantiating a bean inside a BFPP break proxying".
- Idea: a bean asked for before the post-processors are registered is built without them, and stays without its proxy.
- Rests on: "A bean created during BFPP execution bypasses those BPPs, so it never gets wrapped — `@Transactional`, `@Async`, and caching advice silently do nothing on it."
- Steps: 1 startup line: read definitions, run factory post-processors, register bean post-processors, build singletons. 2 a factory post-processor calls `getBean`. 3 the bean is built now, the wrapper station is still empty. 4 the station fills. 5 other beans are built and get a ring. 6 the early one is already finished, no ring. 7 a call to it opens no transaction. 8 mended: only its definition is changed, and it gets a ring.
- Numbers: none.
- Diagram: adds to the refresh flowchart.
- One clip with proxy-comes-after-post-construct kept apart: there the proxy comes later, here it never comes.
- **config-class-built-to-reach-one-method** (B): a non-static `@Bean` BFPP forces its class to exist early, so its `@Value` fields stay null (12).
- Reuse: lld fresh-bean-handed-over-only-once (14 Pitfall 3), dependency_injection early-reference-closes-the-circle (12).

### Stills
- none.

### Page faults
- 14 Pitfall 2: `@Autowired` on a BFPP "forces early creation of dependencies". The processor for it is not registered yet, so the field stays null, as the Q on `static` BFPP methods says.
- 14: the connection sum holds 50 pools against one Postgres `max_connections = 100`. Each tenant connects "its own warehouse", so the pools do not share one limit.
- 14 diagram runs the post-processor after each `getBean`. It runs once, at creation. `HikariDataSource` is not `TenantAware`.
- 6 and 12: after the JVM exits, "schedulers still running" and "scheduled tasks continue in background threads". No thread runs after exit.
- 14 `forTenant` checks and then registers with no lock, so two first requests of a tenant can both register. (doubt)

## observability_and_tracing/observability_and_tracing.md

### Clips
- No new A. Reuse: hld choose-the-trace-at-the-end (4 head and tail, Pitfall 4), hld one-label-too-many (Pitfall 1), hld one-number-through-all-services (5 propagation), java trace-id-stays-on-the-first-thread (6.7).
- **trace-stops-at-the-producer** (B): HTTP spans show, but with the Kafka observation switches off no `traceparent` rides the record (Pitfall 5).
- **exemplar-pushed-out-of-the-ring** (B): the sample stays 15 days, its trace link is overwritten in a small memory ring (6.6).

### Stills
- none.

### Page faults
- 9 and 13: app sampling at 0.1 "plus a tail-based rule" that keeps all errors. Traces dropped at the head never reach the collector, so the tail rule cannot keep them. The app has to sample at 1.0.
- 14: the index on `(productId, warehouseId)` is "only used when `warehouseId` was also in the WHERE clause". A B-tree serves its leading column alone.
- 14: the trace shows `WHERE productId=?`, and the root cause talks about `productId IN :ids`.
- 6.3 comment: auto-instrumentation is on by default "for HTTP, JDBC, Kafka". 3 says JDBC needs a starter and Kafka spans default to false. 8.1 and Pitfall 6 repeat the claim.

## request_handling/i18n_and_localization.md

### Clips
- none. Resolver, holder, and bundle lookup are a path, and the two diagrams show it.

### Stills
- none.

### Page faults
- 10 Pitfall 1: title "silently does nothing" and comment "?lang=fr no-op", but the same text says `setLocale` throws `UnsupportedOperationException`. The request fails, so it is not silent. 14 also says the locale "fell back" to the header.
- 4 table says `ResourceBundleMessageSource` never reloads. 6 sets `cache-duration: 10s` on it as "reloadable-like". (doubt)

## request_handling/request_handling.md

### Clips
- No new A. Reuse: spring body-can-be-read-only-once (10 Pitfall 1, owner filters page), hld same-version-no-body (6 conditional GET), database version-check-retry (7, If-Match).
- **large-part-spills-to-disk** (B): a part stays on the heap up to 2 MB and then goes to a temp file, so 200 uploads hold 400 MB and not 5 GB (14).

### Stills
- 6, API versioning: a version line 1.0 to 1.6 with a bar over the range each handler serves (`get` 1.0, `get11` 1.1, `get12` 1.2 to 1.4, `get15` 1.5, 1.6 none). Shows why fixed 1.5 leaves 1.6 with a 400.

### Page faults
- 10 Pitfall 3: the limits "OR: limit payload size" are `multipart.max-request-size` and `max-http-form-post-size`. Neither limits the 500 MB JSON body in the example.
- 10 Pitfall 1 uses `new ContentCachingRequestWrapper(request)`. The filters page says Framework 7 has only the two-argument constructor.
- 6 `ResponseBodyAdvice`: the comment excludes "ResponseEntity with ProblemDetail". `getParameterType()` is then `ResponseEntity`, so it is wrapped.
- 14: the CSV body is "parsed incrementally", but the handler takes a `List`, so all rows are in memory. (doubt)

## spring_ai/spring_ai.md

### Clips
- No new A. The tool round trip has a sequence diagram, and RAG has two flow diagrams. Reuse: spring request-filter-throws-out-the-tenant (6.4 tenant isolation).
- **tool-call-comes-back-unrun** (B): `ChatModel.call` returns the tool call and nothing runs it, `ChatClient` loops until there is text (6.5).
- **call-forty-one-ends-the-turn** (B): a 60-record agent hits the 40 per tool cap and returns a partial answer, with no error (12).

### Stills
- 12 chat memory: nested boxes `SessionTurnAdvisor` > `ToolCallingAdvisor` > `SessionMemoryAdvisor` > model. Facts: the memory advisor runs inside the tool loop, the turn advisor outside it, compaction after the call.

### Page faults
- 6.4 says the case study fixes the problem "by moving `0.7` to `0.75`". The broken code in 14 has no threshold at all.
- 14 puts `@TimeLimiter` on a method that returns `String`. Resilience4j needs a future or reactive return type. (needs source)
- 11 and 8: commercial support for 1.0.x ends 2027-06-30 but for 1.1.x ends 2032-06-30. (doubt, needs source)

## spring_aop/pointcut_designators.md

### Clips
- No new A. The two-phase decision, the cost chart, and `this` against `target` are all drawn.
- **at-args-wraps-every-bean** (B): the class filter cannot say no, about 1,100 beans get a proxy, `within` cuts it to 47 (14).

### Stills
- none.

### Page faults
- 5: "every dynamic designator costs three to six times that" (bare proxy 27 ns). The chart gives 107 to 237 ns, which is 4 to 8.8 times. 6, 8 and 12 repeat "3-6x".
- 14: about 40 ms more p99 from the dynamic check. At about 0.2 us per check that needs 200,000 checks in one request. (doubt)
- 14 fixed pointcut matches a PII entity only as the first parameter, but the rule was "every method operating on" such an entity. (doubt)

## spring_aop/spring_aop.md

### Clips
- No new A. Advice nesting is in the two sequence diagrams. Reuse: lld self-call-skips-the-proxy (10, 14), hld minute-edge-lets-double-through (14 fixed window, 200 calls in two seconds).

### Stills
- none.

### Page faults
- 14 BROKEN says "`@Transactional` wraps `@Audited`", so the audit row rolls back. The interview point below says "your `@Audited` aspect runs outside the transaction" (`AuditAspect` is order 2, transactions are lowest precedence).
- 14 same point: "use `Propagation.MANDATORY`" to save the audit row in the same transaction. Outside a transaction `MANDATORY` throws.
- 12 performance: pointcuts are matched once and cached "rather than re-evaluated per call". The sub-file says `@annotation` and `@within` run a check on every call.
- 6 `RetryAspect`: comment "exponential backoff", but `delay * attempt` grows in a straight line.
- 14 heading "Redis token bucket". The script and the text below it say fixed window.
- 14 "(outermost first, highest `@Order` first)": order 1, the lowest number, is outermost.
- 12 says a JDK proxy costs about 1 ns. The sub-file chart says a bare proxy costs 27 ns. (doubt)

## spring_batch/spring_batch.md

### Clips
**bad-item-found-one-at-a-time** (A)
- Place: 4.3 retry and skip, 6.2 "skipLimit" note, 12 skip and retry.
- Idea: a failed chunk is rolled back, tried again, then replayed item by item until the one bad item is found and skipped.
- Rests on: "Items that succeed in isolation are committed one-by-one; the single offending item is skipped."
- Steps: 1 chunk of items goes to the writer. 2 write fails, whole chunk rolls back. 3 retry, fails again, limit reached. 4 items replay one at a time. 5 good ones commit. 6 bad one fails, goes to the skip pile. 7 skip count goes up by one.
- Numbers: chunk 500, retry limit 3, skip limit 100 (6.1). Draw about 8 items.
- Diagram: replaces the "binary search" box in the 4.3 flowchart.

**tied-sort-key-drops-the-rest** (A)
- Place: 10 Pitfall 3, 12 JdbcPagingItemReader.
- Idea: the next page starts after the last sort value, so rows that share that value are never read.
- Rests on: "If the sort key is not unique (e.g., `status` column), page boundaries may overlap or gap"
- Steps: 1 rows sorted by status. 2 page one ends in the middle of the PENDING rows. 3 bookmark says PENDING. 4 next query asks for rows after PENDING. 5 the other PENDING rows are passed over. 6 add `id` to the key, bookmark is (PENDING, id), nothing is lost.
- Numbers: page size 500 (6.3). Draw pages of 3.
- Diagram: none on the page.
- One clip with any database keyset paging text. Differs from database offset-counts-keyset-seeks.

- Reuse: spring new-run-id-forgets-the-progress (10 Pitfall 2), backend bookmark-saved-with-the-chunk (2, 6.4).
- **old-checkpoint-unreadable-after-upgrade** (B): a job fails on Batch 5, the estate moves to 6, the restart is refused (14).
- **dead-job-still-says-started** (B): the pod dies, the row stays STARTED, `recover` marks it FAILED, then restart (14).
- **sparse-ids-leave-one-worker-running** (B): equal id ranges hold unequal row counts, so the step waits for the densest one (6.5).

### Stills
- none. 6.5 has the range table and 14 has a flowchart.

### Page faults
- 4.3 chart and 12: "binary search" to isolate the bad item. The same 12 answer and 6.2 say each item is processed one at a time.
- 14 gate query returns every execution that is not COMPLETED or ABANDONED. An old FAILED execution of an instance that later completed stays in the result, so it can never reach 0 rows.
- 14 outcome table: actual times 70 + 20 + 15 + 420 + 60 = 585 minutes, under 10 hours. The text says eleven hours.
- 14: the window is on Saturday, the restart fails on Monday, yet that re-run is counted inside the eleven-hour window.
- 10 Pitfall 4: `REQUIRES_NEW` "for external calls". A new database transaction does not undo or protect an HTTP call.
- 6.2 comment "`@StepScope` = prototype-scoped". Step scope is its own scope, as 12 says.
- 6.5: ranges are 0 to 9,999,999. If ids start at 1, id 10,000,000 is never read. (doubt)

## spring_boot_4_migration/spring_boot_4_migration.md

### Clips
- No new A. The jar split and the sequencing are drawn. Reuse: spring new-producer-old-consumer-cannot-read (Jackson 3, owner fleet upgrade), spring same-starter-name-other-protocol (4.3), spring old-checkpoint-unreadable-after-upgrade (6.8, pitfall 9).
- **app-is-up-and-never-migrates** (B): no Flyway starter, health is UP, then `V37` is added and never applied (6.2). The diagram already shows the dead end.

### Stills
- 6.4 Jackson property: a three-column timeline for `spring.jackson.read.*` in 3.5 (JSON read), 4.0 (moved to `json.read`), 4.1 (same key back, format-neutral).

### Page faults
- 8 chart: "Engineer-days per service, median across a 200-service estate", bars add to 10.3 days. 7 and 14 give a median of under two hours (1.8). The bars look like the one hand-migrated service (9 days).
- 8 chart against 14 table: lost starters 2.0 against 1.0, removals 0.5 against 0.2.
- 6.4, 12, 14: the example key `spring.jackson.read.accept-single-value-as-array` uses a deserialization feature, whose prefix is `spring.jackson.deserialization`. The "silently means something else" story rests on it. (needs source)

## spring_boot_4_migration/support_timelines_and_cve_response.md

### Clips
- No new A. Dates, a runbook, and two drawn chains. A still or table shows each point.
- **merge-says-done-two-still-run-old** (B): 45 services merged by Friday, the running SBOMs show 43, a pinned CronJob and a stopped rollout remain (14).
- **property-override-changes-nothing** (B): with an imported BOM the version property is ignored and the jar keeps 7.0.11 (6.5).

### Stills
- 6.4: one date line, fix released November 19, advisory December 17, databases still empty December 22. Low need.

### Page faults
- none. Day counts in the chart and the 14 service counts add up.

## spring_boot_actuator/spring_boot_actuator.md

### Clips
- No new A. Reuse: backend database-down-restarts-every-pod (probe groups).
- **degraded-dropped-from-the-roll-up** (B): a status that is not in the order list is thrown away, so a slow gateway reads UP (12, 14 properties).
- **one-gateway-empties-the-load-balancer** (B): the shared gateway fails, all 40 pods turn unready together, no endpoint is left (14). The page does not state this outcome.

### Stills
- none.

### Page faults
- 6 security config permits only `/actuator/health` and `/actuator/info`. `/actuator/health/liveness` and `/readiness` then need `ACTUATOR_ADMIN`, so probes get 401.
- 10 Pitfall 3 FIXED uses `request.getRequestURI()` as a tag, commented "limited set of endpoints". The URI holds path ids, so it is high cardinality too.
- 14 Pitfall 1: `env` "dumps every property, including spring.datasource.password". 6 and 12 say values are `******` by default.
- 14 table: gateway outage detected in 20 s by "readiness flip". The probe is `periodSeconds: 5`, `failureThreshold: 6`, which is 30 s.
- 14 says outages must be visible "without taking the whole pod down", then puts `gateway` in the readiness group of all 40 pods.
- 6 `OrderService`: `orders.active` goes up in `placeOrder`, and nothing calls the private `completeOrder`, so the gauge only rises.
- 14: Little's Law uses the p99 budget as the mean time, and "65 of them are waiting on the pool" assumes each request holds a connection all the time. (doubt)

## spring_boot_autoconfiguration/spring_boot_autoconfiguration.md

### Clips
**default-checks-before-the-other-bean-exists** (A)
- Place: 14 Pitfall 2, 12 `@ConditionalOnBean` ordering.
- Idea: a back-off condition sees only what is registered so far, so between two auto-configurations the order decides whether you get one bean or two.
- Rests on: "It fails between two auto-configurations, where relative order is undefined unless declared"
- Steps: 1 empty registry. 2 user classes register first, a user `Tracer` would be seen. 3 `TracingAutoConfiguration` checks: no `Tracer`, adds one. 4 the other auto-configuration adds its own `Tracer`. 5 two beans. 6 start again with `after =` the other one. 7 its `Tracer` lands first, the check sees it, the default backs off.
- Numbers: none needed.
- Diagram: replaces nothing, 5 and 14 draw only one configuration.

- **stale-name-excludes-nothing** (B): the class moved package in Boot 4, the string in `spring.autoconfigure.exclude` matches nothing and the configuration comes back (6).

### Stills
- none.

### Page faults
- 12: `@ConditionalOnMissingBean` is evaluated "after all `BeanDefinition`s are loaded". The same page's ordering trap and Pitfall 2 say a later auto-configuration's definition is not there yet.
- 6 `ObservabilityAutoConfiguration`: `healthIndicator` needs the reporter, but only the reporter has the `enabled` condition. `observability.enabled=false` then fails startup.
- 14 Pitfall 1: a consumer's component scan picks up a listed auto-configuration and registers it twice. `@SpringBootApplication` excludes listed auto-configurations from the scan. (needs source)

## spring_boot_configuration/spring_boot_configuration.md

### Clips
- No new A: priority order, relaxed binding and the case study are fixed lookups that a still shows.
- **env-var-quietly-wins** (B): the developer edits `application.properties` and nothing changes, because an env var above it holds the key (2). Low value.

### Stills
- 12 list binding: a list in a higher source replaces the whole lower list, maps merge key by key. Two small side-by-side tables, facts in the `my.servers[0]` paragraph.

### Page faults
- 4 table puts command line (1) above `SPRING_APPLICATION_JSON` and system properties, and starts at priority 1. The 5 diagram starts at "priority 0". Low.
- 14 expanded case: the list puts Kubernetes env vars above Config Server and Vault. Config Server data loaded by `spring.config.import` also needs `spring.cloud.config.override-*` rules, and `application-{profile}.yml` uses `${DATASOURCE_URL}`, not an override. (needs source)
- 14 `application.yml` sample puts `spring.kafka.brokers`, and `KafkaProperties` binds prefix `kafka` while the Boot key is `spring.kafka.bootstrap-servers`.
- 14 `application-prod.yml` is shown as a `---` document with `on-profile: prod` under a second file name, mixing the two styles. Low.
- 4 table and 8 table: `@ConfigurationProperties` refresh "no `@RefreshScope` needed" vs 8 "With `@RefreshScope`".
- 14 Pitfall 1: "Spring Cloud Config + Vault prevents this" for secrets in git. It prevents nothing by itself. (doubt)

## spring_boot_containers_and_kubernetes/spring_boot_containers_and_kubernetes.md

### Clips
**cached-list-outlives-the-sleep** (A)
- Place: 6.9, Q on connection errors, 6.9 FIX B.
- Idea: a `preStop` sleep protects nothing if the caller keeps its own list of pods longer than the sleep.
- Rests on: "A caller with a list cached just before t = 0 still selects pod B."
- Steps: 1 caller holds a list with A and B. 2 t=0, B leaves the EndpointSlice, the sleep starts, the list keeps B. 3 calls to B still succeed. 4 t=10, B closes its port. 5 calls to B fail until t=35. 6 start again with a 5 s cache. 7 the list drops B before t=10, no call fails.
- Numbers: cache 35 s, sleep 10 s, fixed cache 5 s (page).
- Diagram: adds to the 5 shutdown sequence, replaces the 6.9 text time line.
- Cluster side of the same story: backend **keep-serving-until-the-news-arrives**. `spring_cloud_patterns` can use this one.

- Reuse: backend keep-serving-until-the-news-arrives (5 sequence, 6.7), backend database-down-restarts-every-pod (pitfall 5), devops push-sends-only-new-layers (6.1).
- **rejected-cache-starts-anyway** (B): a changed flag makes the JVM drop the AOT cache, pods pass probes, only startup time shows it (pitfall 1). A still shows it too.

### Stills
- 6.7: time bar, 45 s grace period holding the 10 s sleep and the 25 s phase. Low need.

### Page faults
- none found. The calculator sums, sizes and times check.

## spring_caching/spring_caching.md

### Clips
**cache-keeps-the-rolled-back-row** (A)
- Place: 10 Pitfall 4, 12 `@Cacheable` and `@Transactional`.
- Idea: the cache is written when the method returns, the database decides later, so a rollback leaves a row only in the cache.
- Rests on: "If the transaction rolls back, the cache contains data that was never persisted to the database."
- Steps: 1 cache empty, table empty. 2 the method saves a user, the row is pending. 3 the method returns, the cache takes the user. 4 the commit fails, the row goes. 5 the next call gets the user from the cache. 6 start again with `TransactionAwareCacheManagerProxy`: the put waits. 7 rollback, the put is dropped. 8 the next call asks the database.
- Numbers: none needed.
- Diagram: adds to 10, the page has no picture of it. Note: the result depends on which advice wraps which, and the page does not say.

- Reuse: lld self-call-skips-the-proxy (10, 14), hld cache-stampede-one-refill (6, 12), one-loader-per-instance (7, this list), hld early-refresh-by-chance (14), every-instance-drops-its-own-copy (12 Caffeine on four replicas, this list), database delete-first-lets-the-old-value-back (10 evict before commit), backend two-companies-one-cache-key (pitfall 5 is the same shape).
- **one-rebuild-locks-the-whole-cache** (B): the Redis writer lock is per cache, so one slow key stops the other keys (7, 12).
- **caller-edits-the-cached-object** (B): a local cache hands out the reference, one caller's `setPrice` changes what the next caller reads (12).

### Stills
- 14 "Miss-rate leverage": xychart of mean latency at hit rates 98.5, 97.5, 95, 90, giving 0.86, 1.04, 1.47, 2.34 ms.

### Page faults
- 12: `@Cacheable` and `@CachePut` on one method: "on a hit, `@Cacheable` skips the method". Spring runs the method when a `@CachePut` is present. (needs source)
- 14 XFetch walk: at 139 ms left, readers with `rand <= 0.50` are elected, so about 500 of 1000. The text says the point is that "exactly one" reader refreshes.
- 14 extra example: `key = "#id"` vs `key = "#updated.id"` is called a mismatch. Both give the same id, so the eviction works.
- 5 diagram and 6, 7: `products` TTL is 10 min in the diagram and `PX 600000`, 5 min in the 6 code.
- 5 flowchart puts the `@CacheEvict` step before the `@CachePut` store. Spring applies puts first, then late evictions. (needs source)
- 14: "past about 95% the misses still dominate that sum". At 98.5% they are 31%, by the page's own sum.
- 14: "~65x" fewer DB reads. 25,000 / 375 is about 67. Low.

## spring_cloud_config/spring_cloud_config.md

### Clips
**refresh-changes-the-map-not-the-field** (A)
- Place: 10 Pitfall 4, 12 `@RefreshScope`, 14 Pitfall 3.
- Idea: a refresh changes the `Environment` at once, but a value copied into a singleton stays until something builds that bean again.
- Rests on: "`/actuator/refresh` updates the Environment, but taxRate keeps its startup value."
- Steps: 1 Git says 0.18, `Environment` and the bean field hold 0.18. 2 Git changes to 0.20. 3 refresh: `Environment` shows 0.20. 4 the singleton still uses 0.18. 5 start again with `@RefreshScope`: callers hold a proxy. 6 refresh, the proxy drops the instance. 7 the next call builds a new one with 0.20.
- Numbers: example rates.
- Diagram: adds to the 5 bus picture, which stops at "beans re-created".

- Reuse: pool-keeps-the-old-password (10 Pitfall 1, 14, this list), schedule-stays-on-the-old-bean (this list), env-var-quietly-wins (12 priority, this list).
- **refresh-pulls-the-pool-from-under-a-query** (B): a refresh-scoped `DataSource` is destroyed while a query holds one of its connections (10, 12, 14).

### Stills
- 6 and 12 layering: the four files of `order-service` with profile `prod`, in override order. Low need.

### Page faults
- 5 priority diagram: Config Server, then env vars, then command-line args, highest first. 12 says the reverse: args, system properties, env vars, then Config Server.
- 14 `DataSourceConfig` puts `@RefreshScope` on the `DataSource`. 10 Pitfall 1, 12, and 13 item 2 say never.
- 14 setup and Pitfall 2 use `optional:configserver:` and call it the fix. 10 Pitfall 3 and 13 item 1 say required, not optional.
- 12 encryption: "the public key can be distributed to Config Clients for client-side decryption". Decryption needs the private key.
- 4, 6, 12: `spring.config.import` "introduced in Boot 3.0". It is Boot 2.4, as the config page says.
- 4 table: rolling restart "causes downtime".
- 14 Pitfall 1: "backoff with jitter". The YAML sets no jitter. (needs source for whether the property exists)
- 10 Pitfall 1 "FIXED option 2" says a routing wrapper that swaps a delegate, the code is `LazyConnectionDataSourceProxy`, which swaps nothing.
- 14 flowchart draws `svc --> kafka`, the 14 sequence has Kafka deliver to the services. Low.

## spring_cloud_patterns/gateway_server_webmvc.md

### Clips
- No new A: every motion idea here has an owner. Reuse: python event-loop-freeze (2, 5, pitfall 1), backend waiting-thread-leaves-its-carrier (6, virtual threads), backend slow-service-takes-all-threads (14 incident), body-can-be-read-only-once (pitfall 5 FormFilter, this list), each-pod-lets-its-own-burst-through (6 and 13 Caffeine bucket, this list), backend forged-user-id-is-removed (12 trusted-proxies).
- **strip-runs-on-the-resolved-url** (B): `lb()` declared before `stripPrefix` writes the target first, the later rewrite breaks it (pitfall 3).

### Stills
- none. The two 5 diagrams and 6 arithmetic carry it.

### Page faults
- 14: a saturated `boundedElastic` pool raised p99 on all nine routes, "including the six that never touch that filter". Routes that do not use that pool do not wait for it. (doubt)
- 6: the sum is headed "concurrency ceiling = threads / service time". That is a throughput, its results are req/s. Low.

## spring_cloud_patterns/spring_cloud_patterns.md

### Clips
- No new A: every motion idea has an owner. Reuse: hld breaker-opens-and-tests (4, 5, 6), java window-drops-the-oldest-call (6 walk), lld retry-outside-the-breaker (6 aspect order), hld minute-edge-lets-double-through (6 limit-for-period lump refill), python event-loop-freeze (10 pitfall 1), java trace-id-stays-on-the-first-thread (10 pitfall 6), hld retry-storm-with-jitter (14 retry fix), backend dead-address-lives-in-three-copies (5, 6 Eureka caches), cached-list-outlives-the-sleep (6 LoadBalancer cache 35 s, this list).
- **forty-percent-failing-is-let-back-in** (B): 3 of 5 probes pass, the rate is 40 under 50, the breaker closes (6). The table on the page shows it.
- **registry-keeps-the-dead-half** (B): self-preservation stops eviction, callers keep picking dead instances (pitfall 5).

### Stills
- none. State diagrams, tables and walks are there.

### Page faults
- 5 state diagram: "HALF_OPEN --> OPEN: test call fails". 6 says 1 or 2 failures of 5 probes still close the breaker.
- 6 `canary-route`: only it has a `Weight` predicate, and the earlier `order-service-route` matches the same path with none. v2 gets no traffic, not "10% of traffic to v2".
- 14 expanded: a hung service gives "thread pool exhaustion -> the entire gateway goes unresponsive", and the table has "800 (thread exhaustion)". The gateway is `server-webflux`, with no thread per request.
- 14 expanded: the diagram runs RateLimiter then CircuitBreaker, the YAML lists CircuitBreaker first. Low.

## spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md

### Clips
**queue-moves-to-the-connection-pool** (A)
- Place: 6.4 broken and fixed, 2 key insight, 10 Pitfall 2.
- Idea: virtual threads take away the thread cap, so the waiting moves to the connection pool, where waiting has a time limit.
- Rests on: "10 connections at 100 ms each serve 100 tasks per second. In 2 seconds about 200 tasks finish, and the others time out."
- Steps: 1 500 tasks, 8 threads, 10 connections: tasks wait at the executor, no clock runs on them. 2 all 500 finish in 6.6 s. 3 virtual threads: all 500 start at once. 4 10 hold a connection, 490 wait with a 2 s clock. 5 the clock ends, 302 fail, 198 done. 6 limit of 10 at the door: the rest wait before the pool. 7 500 done in 5.3 s.
- Numbers: 500, 10, 100 ms, 2 s and the 6.4 table.
- Diagram: adds to the 5 "Where the queue forms", which shows no time and no timeouts.
- java **thread-cap-hid-the-pool-size** (B) is close, one clip can serve both.

**worker-looks-before-the-commit** (A)
- Place: 6.8, 12 transaction question.
- Idea: work started inside a transaction runs at once, and the row it needs is not committed yet.
- Rests on: "the worker may read before the commit, and does not see the order."
- Steps: 1 `place` saves the order, the transaction is open. 2 the `@Async` mail starts on a second thread. 3 the worker reads, no row. 4 the commit comes too late. 5 start again: `place` publishes an event. 6 commit. 7 only now the listener runs, it finds the row.
- Numbers: none needed.
- Diagram: new. `spring_transactions` and `spring_events_and_scheduling` can use this one.

- Reuse: lld queue-fills-before-the-pool-grows (4, max-size), lld name-tag-left-on-the-worker (10 Pitfall 3), lld parents-wait-for-children-in-the-queue (10 Pitfall 6), java trace-id-stays-on-the-first-thread (6.5), java pinned-carriers-stall-the-rest (7 Netflix).
- **queued-task-loses-its-user** (B): the snapshot holds the context object, so a logout before the task starts empties it (6.6, 12).
- **second-bean-moves-every-async-method** (B): one more executor bean, and plain `@Async` falls to a new thread per call (5, pitfall 1). The 5 flowchart covers it.

### Stills
- 14: time bars, four calls 460 ms in sequence against about 200 ms overlapped.

### Page faults
- none found. The lab table and the case study sums check.

## spring_configuration/spring_configuration.md

### Clips
- No new A: the page is rules and lookups. Reuse: default-checks-before-the-other-bean-exists (10 Pitfall 2, this list).
- **lite-mode-opens-a-second-pool** (B): `dataSource()` called inside a `@Component` builds a second pool of 10, the proxy in `@Configuration` hands back the first (5, 10, 14). The 5 picture shows the end state.
- **any-profile-removes-the-default-beans** (B): set an unrelated profile and every `@Profile("default")` bean is gone (12).

### Stills
- none.

### Page faults
- Extra pitfall, circular `@Bean` methods: the FIX says "Spring resolves the cycle via CGLIB proxy". The fixed code removes one side of the cycle, `new ServiceB()` takes nothing.
- Extra pitfall, `@Profile` in tests: offers `@ConditionalOnMissingBean` as a fix in user config. 10 Pitfall 2 says it does not belong there.
- 14 Pitfall 3: a static `@Value` setter "yielding the literal placeholder". The page gives no path to that result. (doubt)

## spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md

### Clips
**sql-goes-around-the-session** (A)
- Place: 6.8, 12 "JdbcClient reads data that JPA changed".
- Idea: JPA keeps the change in memory, and plain SQL in the same transaction reads the table without it.
- Rests on: "Hibernate flushes before its own queries that touch changed tables. It cannot see a statement that goes around it."
- Steps: 1 invoice in the table and a copy in the session. 2 `addLine` changes only the copy. 3 `JdbcClient` sum reads the table: old total. 4 commit sends the line, too late. 5 start again with `flush()`. 6 the line reaches the table first, the sum is right. 7 reverse case: a raw UPDATE leaves the copy old.
- Numbers: shipping line 4.90, from the code.
- Diagram: new, 5 has no such flow.

- Reuse: lld n-plus-one-round-trips (6.6, pitfall 6), database lost-update-last-item (14 conditional update), database deadlock-two-transfers (14 sorted locks).
- **every-line-gets-a-new-id** (B): save replaces the child rows, so a shipment that stored a line id points at nothing (10 pitfall 2, 6.4).
- **save-updates-a-row-that-is-not-there** (B): client id, no version: UPDATE matches 0 rows, no error, table stays empty (6.5).
- **open-stream-keeps-the-connection** (B): each unclosed stream holds one of 10 connections (10 pitfall 5). Close to backend slow-call-holds-the-connection.

### Stills
- 6.6: two trees, customer that owns 4,000 orders and 20,000 lines against customer alone with orders by id.

### Page faults
- 10 pitfall 5: "the tenth open stream stopped the service" with a pool of 10. The tenth takes the last connection, the next request is the one that waits. (small)

## spring_data_jpa/hibernate_performance.md

### Clips
**every-query-checks-every-entity** (A)
- Place: 6.3, 2, 12 "An import get slower".
- Idea: a query in a write loop flushes, and each flush checks all entities held so far.
- Rests on: "At row 16,000 the flush checks 15,999 entities to write one."
- Steps: 1 empty context. 2 row 1: query, persist. 3 row 2: the flush checks 1 entity. 4 the pile grows, each query walks all of it. 5 row 16,000: 15,999 checks for 1 write. 6 start again with `flush` and `clear` each 50. 7 the pile never passes 50.
- Numbers: 6,475 ms against 145 ms (table).
- Diagram: adds to the 5 xychart, which shows time and not the cause.

**child-breaks-every-batch** (A)
- Place: 6.1 "Ordering", 12 `order_inserts`.
- Idea: a batch holds one SQL string, so parents and children in turn close it again and again.
- Rests on: "A graph of parent, child, child, parent produces alternating statements, and each change closes the open batch."
- Steps: 1 queue: parent, child, child, parent, child, child. 2 parent goes in a batch. 3 a child comes: send it, open a new one. 4 next parent: send again. 5 1,000 sends for 1,500 rows. 6 start again with `order_inserts`: queue sorted by type. 7 batches of 50 fill up, 30 sends.
- Numbers: 500 parents, 1,000 children, 1,000 and 30.
- Diagram: adds to the 5 flowchart "Insert batching decision".

- Reuse: spring every-instance-drops-its-own-copy (6.4 external writes, this list), backend slow-call-holds-the-connection (6.5 open-in-view).
- **identity-sends-rows-one-by-one** (B): the key exists only after the INSERT, so no row can wait for a batch (6.1).
- **native-update-empties-every-region** (B): unknown SQL, so Hibernate clears all cache regions (6.4, pitfall 3).
- **old-entity-writes-back-over-bulk-update** (B): the bulk statement changes the row, the held copy stays old and a later flush writes it back (12).

### Stills
- none. 14 round-trip table and loop diagram cover the import.

### Page faults
- 6.1 table: "`save()` for each row, no outer transaction" gives 1,020, the other sequence-50 rows give 1,021 without batching. (doubt, small)

## spring_data_jpa/spring_data_jpa.md

### Clips
**merge-writes-blanks-over-the-row** (A)
- Place: 10 Pitfall 3, 12 "save() on an entity with an ID".
- Idea: `save()` of a new object with an id copies every empty field over the stored row.
- Rests on: "an UPDATE that copies EVERY field of the new object, so unset fields become NULL"
- Steps: 1 row 7 with name, phone, email. 2 new object: id 7 and new email, the rest empty. 3 `save` sees an id and calls `merge`. 4 SELECT brings the row into memory. 5 each field of the new object goes on top, blanks too. 6 UPDATE: name and phone are NULL. 7 start again: load, set the email only, commit.
- Numbers: none needed.
- Diagram: new.

- Reuse: lld n-plus-one-round-trips (5, 10 Pitfall 2), database offset-counts-keyset-seeks (6.7), database version-check-retry (6.6), database lost-update-last-item (14 inventory), spring sql-goes-around-the-session (10 Pitfall 4, this list).
- **limit-cuts-a-parent-in-half** (B): a row limit would cut one order's lines, so Hibernate loads all rows and pages in memory (12).
- **change-is-dropped-at-commit** (B): in a read-only transaction the setter runs, no flush, no error (14 pitfall 3).
- **proxy-fails-far-from-the-call** (B): `getReferenceById` of a missing id raises the error later (12).

### Stills
- 12 JOIN FETCH with paging: a row table, two parents with their lines, the LIMIT line through the middle of one.

### Page faults
- 10 Pitfall 6 loads two EAGER `List` collections and gets "150 rows returned, hydrated to 10 Order objects". Pitfall 5 says two bags "throws MultipleBagFetchException". needs source.
- 14 pitfall 2 FIX pages 50M rows by `PageRequest` 5,000. By 6.7 each OFFSET page reads all skipped rows: 10,000 pages read about 250 billion rows, plus a COUNT per page.
- 5 state diagram: "Managed --> [*]: flush/commit". A flush does not end the managed state.
- 8 FetchType table: "1 + N (subselect)". A subselect fetch is one more query, not N. (doubt)

## spring_data_nosql/spring_data_nosql.md

### Clips
- No new A: the page is API choice and mapping rules. The key layout picture covers `@RedisHash`. Reuse: database version-check-retry (6.5, pitfall 6), database offset-counts-keyset-seeks (12 `skip`).
- **message-gone-while-the-worker-restarts** (B): pub/sub drops what is sent during a restart, a stream keeps it until the ack (6.8, 10 pitfall 5).
- **renamed-field-breaks-every-session** (B): JDK bytes written by the old version fail to read after the deploy (10 pitfall 2, 14). Close to spring new-producer-old-consumer-cannot-read.

### Stills
- none.

### Page faults
- 14 Scale says "average session size 4KB". 14 Metrics says "Redis memory per session 1.9 KB (JDK serialization overhead) | 0.6 KB (JSON)".
- 14 stores sessions with `@RedisHash`, which by 1 uses `MappingRedisConverter` and a hash. The JSON value serializer of `RedisTemplate` does not change that format, but the memory and deploy rows credit it.
- 5 and pitfall 3 say a query on a field without `@Indexed` "fails". needs source.

## spring_events_and_scheduling/spring_events_and_scheduling.md

### Clips
**free-lock-lets-the-late-pod-run-again** (A)
- Place: 14 incident and fix, 10 pitfall 4.
- Idea: the lock is freed when the job ends, and a pod whose trigger fires later takes it and runs the same job again.
- Rests on: "Neither fault is sufficient alone. With a correct `lockAtLeastFor`, the skewed clock is harmless."
- Steps: 1 one lock row, two pods. 2 02:00:00 pod 1 takes the lock. 3 the job runs 40 s. 4 02:00:40 the lock is freed. 5 the late pod fires, finds it free. 6 second payout file. 7 start again with `lockAtLeastFor` 5 min. 8 the late pod is turned away.
- Numbers: 40 s job, 5 min and 10 min. Do NOT use 4.1 s as the skew (see faults). Show the late tick at 02:00:44.
- Diagram: adds to the 14 sequence diagram, which has no time scale.

- Reuse: lld slow-run-fixed-rate-against-fixed-delay (4), lld email-leaves-before-the-rollback (6.2), java trace-id-stays-on-the-first-thread (6.8), spring worker-looks-before-the-commit (4.1, 12).
- **event-with-no-transaction-is-dropped** (B): published outside a transaction, the after-commit listener never runs (10 pitfall 1).
- **slow-job-holds-back-the-health-check** (B): one scheduler thread, one long task, each other task waits (10 pitfall 3).

### Stills
- 4 fixedDelay against fixedRate: two time bars for a 7 s task and 5 s interval.

### Page faults
- 14: "a node whose NTP sync was 4.1 seconds behind" cannot make the tick fire "at what Pod-1 already considered `02:00:44`". 4.1 s behind gives about 02:00:04, when pod 1 still holds the lock. Also "two payout files for the same date, 4.3 seconds apart".
- 4 and 12: fixedRate on a pool "can actually run multiple instances simultaneously". `ScheduledExecutorService` does not run one fixed-rate task twice at once. needs source.
- 4.1 table: `@Async @EventListener` runs "After publisher returns", and the 5 diagram sends it after the commit. It starts at `publishEvent`, so it can run before both.
- 12 `@Async` + `@Transactional`: "the caller's transaction commits before the async method starts". Not so without an after-commit listener. The concurrency page says "the worker may read before the commit".

## spring_graphql/spring_graphql.md

### Clips
- No new A. Reuse: backend ten-asks-share-one-trip (5, 6.3, 6.4, 14), hld offset-page-shifts (10 pitfall 7, 12 cursor).

### Stills
- 14: two query trees for one screen, 1 + 20 + 120 against one call for each association.

### Page faults
- 14: "`@BatchMapping` for `Order.items`, `Order.shipment`, `Order.payment`, and `OrderItem.product`, each issuing one `IN (...)` batched call" gives 1 + 4 = 5 queries. The page says "total 4" with shipment and payment on one line.
- 14 naive count "141" has no shipment or payment queries, which would add 20 + 20.

## spring_grpc/spring_grpc.md

### Clips
- No new A. Reuse: hld time-budget-shrinks (6 deadlines, 7, 12), hld slow-service-takes-all-threads (10 pitfall 1).
- **answer-sent-but-never-closed** (B): `onNext` without `onCompleted`, the client waits for its own deadline and reports a timeout (10 pitfall 2).

### Stills
- none. The 6 worked budget covers deadline against timeout.

### Page faults
- 6 walk: "sees remaining 140 ms, already short -> DEADLINE_EXCEEDED". With 140 ms left the deadline is not expired, so `isExpired()` is false and the work starts.
- 7 and 14: a service in a GC pause "returned `DEADLINE_EXCEEDED` in microseconds". A paused JVM answers nothing. The client's own deadline ends the call.
- 10 pitfall 4: "The server side has no dedicated Boot property" for the message size limit. needs source.

## spring_hateoas_rest_maturity/spring_hateoas_rest_maturity.md

### Clips
- No new A: the two sequence diagrams carry the state and link flow.
- **moved-route-breaks-only-the-built-url** (B): the server moves `/pay`, the client that reads `_links` follows, the client that builds the URL gets 404 (14).

### Stills
- none.

### Page faults
- 14 metrics: illegal transitions are rejected "before touching the domain service". 14 Q&A: "the service still enforces the rule server-side by throwing `IllegalStateTransitionException`".

## spring_http_clients/spring_http_clients.md

### Clips
- No new A: the three windows have a sequence diagram and a walk. Reuse: hld slow-service-takes-all-threads (5, 10 pitfall 1, 14), hld idempotency-key-retry (10 pitfall 5).
- **bigger-pool-feeds-the-sick-service** (B): raising the pool sends more calls into a slow dependency and it falls over (12, 13 item 11).

### Stills
- none.

### Page faults
- 6.1: "the pool caps concurrent in-flight calls to that partner at 100". The code sets `setDefaultMaxPerRoute(20)`, and the same section says `maxPerRoute` is "the real ceiling for any single partner". So 20, not 100.
- 14: the code puts `@Retry` on the card authorization POST with no idempotency key. 13 item 7: "Treat retries and idempotency keys as a pair, never one without the other."
- 14: "Within 40 seconds, all 200 Tomcat threads were parked". At 1,200 requests/s that all block, 200 / 1,200 = 0.17 s. (doubt)
- 10 pitfall 2: an unset `connectionRequestTimeout` "defaults to an indefinite wait". Apache HttpClient 5 has a finite default, 3 minutes as far as known. needs source.

## spring_integration/spring_integration.md

### Clips
**restart-wipes-the-half-filled-group** (A)
- Place: 6.4 aggregator store and timeout, 14 broken and fixed.
- Idea: an aggregator that keeps its group in memory forgets the whole order on a restart, one with a database store keeps it and reports it later.
- Rests on: "without it, an in-flight group lives only in memory and is lost on restart."
- Steps: 1 one order splits into 3 items. 2 two reach the aggregator, group 2 of 3. 3 the app restarts. 4 memory group gone, the order is never sent and nothing says so. 5 again with `JdbcMessageStore`: 2 of 3 sit in a table. 6 restart, still 2 of 3. 7 the third never comes, the timeout ends. 8 the partial order goes out, marked.
- Numbers: 3 items, seq 1/3 to 3/3 (5). Timeout 30 min (14).
- Diagram: adds to the splitter and aggregator flowchart, which shows only the case where all 3 arrive.

- **copy-flagged-but-still-handled** (B): the idempotent receiver marks a duplicate and still calls the handler until a discard channel is set (6.5, 10 pitfall 8).
- Reuse: backend lock-pause-fencing-token idea is near the lock TTL text at 6.5, no clip needed there.

### Stills
- none.

### Page faults
- 14: "Never publish an order with missing line items". The fixed code sets `sendPartialResultOnExpiry(true)` in front of the JMS and HTTP outbound steps, so an incomplete order goes out.
- 6.1 and 14: the aggregator correlates on the `orderId` header, and no shown step sets it. The splitter sets `correlationId`, not `orderId`. (doubt)
- 14 broken code: `.aggregate()` with defaults, "a race occasionally released a group early". The default releases at the full sequence size. needs source.

## spring_messaging/spring_kafka.md

### Clips
**one-bad-record-drags-the-batch-to-the-dlt** (A)
- Place: 6.4 batch listeners, 10, 12.
- Idea: a plain exception does not say which record failed, so healthy records are redone and dead-lettered with the bad one.
- Rests on: "With `FixedBackOff(500, 2)` and a dead-letter recoverer, the lab run processed r0 and r1 three times and sent five healthy records to the dead-letter topic."
- Steps: 1 batch r0 to r5, r2 is bad. 2 r0, r1 done, r2 throws. 3 the whole batch runs again, twice. 4 all six go to the DLT. 5 again, the exception names r2. 6 r0, r1 are committed, the retry starts at r2. 7 only r2 goes to the DLT. 8 r3 to r5 run once.
- Numbers: 6 records, 3 tries (6.4).
- Diagram: replaces the two text traces in 6.4.

**failed-tries-leave-their-rows** (A)
- Place: 6.5 transactions.
- Idea: with a Kafka transaction id set, `@Transactional` picks the Kafka manager, so each failed try keeps its database row while its message is dropped.
- Rests on: "In the lab run the two failed attempts left two extra rows. No warning appeared."
- Steps: 1 `@Transactional` points at the Kafka manager. 2 try 1: insert commits at once, send, fail, Kafka aborts. 3 the row stays. 4 try 2: the same, 2 rows. 5 try 3 works: 3 rows, 1 message. 6 declare a `@Primary` JDBC manager. 7 now 1 row, 1 message.
- Numbers: ledger m1#1 to m1#3, out m1-out#3 (6.5).
- Diagram: adds to the commit order sequence, which shows only the correct wiring.

- Reuse: hld retry-overtakes-the-next-message (6.3, lab times 5,467 and 12,504 ms), backend many-workers-on-one-line (6.6 share lock), backend bad-message-steps-aside (6.2).
- **offset-moves-but-the-row-is-lost** (B): `acknowledge()` inside `@Transactional`, the database commit fails, the offset is already past the record (6.5).

### Stills
- none.

### Page faults
- none.

## spring_messaging/spring_messaging.md

### Clips
- No new A. Reuse: hld rebalance-stops-the-group (10 pitfall 1), backend bad-message-steps-aside (DLX and DLT, 10 pitfall 4), backend first-worker-takes-the-whole-queue (Q prefetchCount), hld retry-overtakes-the-next-message (Q ordering), backend many-workers-on-one-line (6 share consumer), backend outbox-one-transaction (6 outbox, pitfall 5), lld self-call-skips-the-proxy (10 pitfall 2), lld queue-fills-before-the-pool-grows (6 `@Async` pool), java a-new-thread-each-time-no-brake (6 virtual threads).

### Stills
- none.

### Page faults
- 14 Little's Law: 24 threads, 45 ms an event, "19.1 events in flight per thread" and 10,200 events/s. One thread handles one record at a time, so 24 / 0.045 = 533 events/s.
- 4: "**AUTO**: broker removes message immediately on delivery. At-most-once." Q on AcknowledgeMode: "In AUTO mode, Spring AMQP automatically acknowledges the message when the listener method returns without exception".
- 6 `publishOutboxEvents`: the relay calls `send`, which is asynchronous, and sets `PUBLISHED` without waiting. A failed send loses the event.
- 6 `OrderConsumer` comment: "do NOT ack — message will be redelivered after rebalance or restart". The default error handler retries 10 times and skips the record, as spring_kafka.md 6.2 says, and a later ack moves the offset past it.
- 4, 13 and 14 pitfall 1: auto-commit can commit "before processing completes" on a timer. The Java consumer commits inside `poll()`, on the listener thread. needs source.

## spring_modulith/spring_modulith.md

### Clips
**killed-pod-leaves-the-row-stuck** (A)
- Place: 6.4 publication lifecycle, 10 pitfall 4, Q on a pod killed mid-listener.
- Idea: a publication claimed by a pod that dies stays in `PROCESSING` and nothing retries it until a staleness time is set.
- Rests on: "A pod killed mid-listener leaves its row in `PROCESSING` forever unless a staleness duration is set"
- Steps: 1 order commits with its row, `PUBLISHED`. 2 the listener claims it, `PROCESSING`, attempt 1. 3 the pod is killed. 4 time passes, the row does not move. 5 set `staleness.processing`, 5 min. 6 the monitor marks it `FAILED`. 7 one job resubmits, `PROCESSING`, attempt 2. 8 `COMPLETED`.
- Numbers: 5m, check every 1 min (6.4).
- Diagram: replaces the ascii lifecycle, or adds to it.

- **three-replicas-republish-one-row** (B): republish on restart on every instance picks the same row up to three times (6.4).
- Reuse: backend outbox-one-transaction (6.4 registry), own list deleted-listener-strands-its-rows (`case_studies/design_modulith_to_microservices_extraction`).

### Stills
- none.

### Page faults
- 14: the design uses "one scheduled job" to resubmit "so replicas do not race at startup", and the outcomes say "unfinished sends replay on startup".
- 14 broken code comment: "notification reached into order internals". The code shows `OrderService` autowiring `EmailRepository` from `notification.internal`.

## spring_mvc_architecture/spring_mvc_architecture.md

### Clips
- No new A: the pipeline has a flowchart and a sequence diagram. Reuse: hld slow-service-takes-all-threads (8, latency 35 to 350 ms), own list queue-moves-to-the-connection-pool (8 virtual threads).
- **servlet-thread-goes-back-while-the-answer-waits** (B): with `DeferredResult` the request stays open and its thread serves others (6, Q async).

### Stills
- none.

### Page faults
- 5 flowchart: `HttpMessageConverter.write()` comes after `postHandle()`. For `@ResponseBody` the write is inside `HandlerAdapter.handle()`, as the pipeline list in 14 says (4c inside 4).
- 8: "platform: 200 / 0.035 = 5,714 req/sec per instance (thread-bound)" with the same 10-connection pool. The pool caps platform threads at 10 / 0.020 = 500 too, so virtual threads do not lower the ceiling.
- 8: "the next 100 connections sit in the TCP backlog and the 301st is refused". Tomcat's `max-connections` (8192 by default) comes first, `acceptCount` applies after it. needs source.
- 14 war story: "your custom resolver never fires". The same case study registers `CurrentUserArgumentResolver` with `addArgumentResolvers` and it works. The fix bean also calls `ctx.getBean(RequestMappingHandlerAdapter.class)` inside the bean of that type. (doubt)

## spring_native_graalvm/spring_native_graalvm.md

### Clips
- No new A: the startup flowchart and the closed-world diagram carry the ideas.
- **rare-request-finds-the-missing-class** (B): the build and the start pass, the first dispute webhook weeks later finds no metadata (10 pitfall 1, 14).
- **build-time-value-frozen-in-every-pod** (B): a static value set during the build is the same in all deployments (6.5, 10 pitfall 3).

### Stills
- none.

### Page faults
- 5 build time chart: bars 2 and 28 share one scale, and the axis labels are "JVM (seconds)" and "native (minutes)".
- 14: cold starts of 3 to 5 s were "blowing the payment provider's 10 s webhook timeout". The walk has 6.5 s "left for work" in that case.
- 14 cost walk: 29.2 x 2.84 = 83x. It bills only the cold start, and it takes 90 MB "measured" as the billed memory, while its own table says configured memory is billed. Lambda's smallest setting is 128 MB (needs source).

## spring_performance/spring_performance.md

### Clips
- No new A. Reuse: backend slow-call-holds-the-connection (4, 5, 10 pitfall 3, Q open-in-view, 14), backend new-pods-lock-each-other-out or database many-clients-one-server-connection (4, pool times instances), hld quiet-line-is-cut (10 pitfall 5), lld self-call-skips-the-proxy (10 pitfall 4), own list queue-moves-to-the-connection-pool (virtual threads).
- **warm-cache-saves-the-first-wave** (B): the same first requests after a deploy, with an empty cache and with a pre-filled one (7).

### Stills
- none. The page has charts and walks for its numbers.

### Page faults
- 14 fix 4: `warmUp()` calls `getProduct` on the same bean, so it skips the proxy and fills nothing. 10 pitfall 4 says so.
- 14 step 2: 1 + 20 + 20 + 1 + 1 = 43 queries, the text says 47.
- 14: step 3 gives a ceiling of 12.5 transactions/s, and the results table has "~120 RPS" before the fix.
- 14 lessons: caching alone "provided a 6x throughput increase". The table's 120 to 600 is for all four fixes.
- 14 expanded: the pie labels are "GPS API (80ms avg)" and "Redis (5ms avg)" with shares 25 and 15. The walk adds them as 25 ms and 15 ms.
- 14 expanded: 196 of 200 threads blocked at 180 TPS. At 80 ms a request that is 180 x 0.08 = 14 threads.
- 14 expanded: throughput is 200, 400, 380 TPS in the trade-off block and 180, 420, 400 in the benchmark table.
- 14 expanded: "(8×2) + 0 = 16" uses the app pod's 8 cores. 4 says the cores are those of the database host.
- 5 walk: "wait to drain 190 waiters : 190 / 12.5 = 15.2 s   >  30 s timeout is close". 15.2 is under 30.
- 10 pitfall 1: the routing `DataSource` reads the read-only flag when the connection is taken. Spring's transaction managers take it before they set the flag unless `LazyConnectionDataSourceProxy` wraps the router. needs source.

## spring_proxies/spring_proxies.md

### Clips
- No new A. Reuse: lld self-call-skips-the-proxy (5 self-invocation, 10 pitfall 3, Q self-invocation, 14), own list proxy-comes-after-post-construct (Q self-injection) and early-reference-closes-the-circle (same Q).
- **final-method-runs-on-the-empty-proxy** (B): a call to a `final` method stays on the proxy object, reads a null field and throws (6, Q final method).

### Stills
- **where each call runs on a CGLIB proxy** (place: 6 final classes, or Q final method): proxy object with null fields and bean object with its fields set. A normal method goes proxy, advice, bean. A `final` method runs on the proxy object and hits the null `repo`.

### Page faults
- 4: "Spring 4+ includes Objenesis, so no-arg constructor restriction is mostly lifted" is fine. The line above it still says "Cannot proxy classes with no default (no-arg) constructor".
- 5 CGLIB diagram: "super.doWork() / target.doWork()". 6 uses `invokeSuper(proxy, args)`, which runs on the proxy object. Q final method says the proxy's fields are null, so Spring must call the target.
- Q "InfrastructureAdvisorAutoProxyCreator": "It is registered first and handles Spring's built-in AOP" and then "It replaces" it. Both are registered under one bean name, so only one exists. (doubt)
- Q CGLIB `@Bean` prototype: answer and "Short:" speak of a call from another `@Bean` method, the question speaks of the proxy of the target class. Minor.
- 14: "a near-0% cache hit rate and missing transactions". The code shows only `@Cacheable`, and only `getOrders` self-calls, so direct `getOrder` calls would still hit the cache. A hit rate of 0% and 22,000 DB reads/s need all reads to go through `getOrders`.
- 14: the metrics give `getOrders p99`, the walk uses it as the DB time of one `getOrder`.
- 14 diagram: "Proxy->>Target: applies @Transactional, @Cacheable". The advice runs in the proxy, and a cache hit never reaches the target.
- 14 pitfall 3: "CGLIB proxy isn't Serializable". Spring AOP proxies can be serialized when the target can. needs source.

## spring_security_architecture/authorization_at_scale.md

### Clips
**refused-caller-after-the-commit** (A)
- Place: 6.5 and Q "@PostAuthorize method commit a write".
- Idea: the transaction commits inside the security check, so the caller gets 403 and the row stays changed.
- Rests on: "The client gets 403, but the row has changed."
- Steps: 1 caller who does not own account asks to close it. 2 security layer outside, transaction inside, both around the method. 3 method marks the row closed. 4 transaction commits. 5 check runs on the returned object, refuses. 6 403 goes back, row is still closed. 7 fix: check first, then write, nothing changes.
- Numbers: none needed (403 from the Q).
- Diagram: adds, the page has code only.

**second-dispatch-turns-503-into-403** (A)
- Place: 6.2, below the results table, and Q "sendError(503)".
- Idea: `sendError` sends the request round a second time, and `denyAll` refuses that second trip.
- Rests on: "`sendError` starts an error dispatch to `/error`. Spring Security applies the URL rules to that dispatch as well, so `anyRequest().denyAll()` refused it, and the client received 403 in the lab."
- Steps: 1 request passes the scope check. 2 engine gives no answer in 200 ms, decision EngineUnavailable. 3 handler calls sendError(503). 4 a new dispatch to /error starts. 5 the URL rules run again, /error matches only denyAll. 6 client gets 403. 7 with setStatus(503) there is no second trip, client gets 503.
- Numbers: 200 ms, 503, 403.
- Diagram: adds.

- **timeout-read-as-no-objection** (B): the manager returns null after its timeout and the user with no relation gets 200 (6.2, 10 pitfall 1, 3 s engine, lab 200).
- **revoked-user-still-gets-a-yes** (B): a grant is removed, a cached yes keeps the file open until the cache ends (6.7).

### Stills
- none. The section 5 charts and the 6.2 results table cover it.

### Page faults
- 10 pitfall 2 and Q "scope check and relation check": the relation manager returns a denial for an unauthenticated user before it calls the engine (6.2 code). So "protects the engine from unauthenticated scans" holds in both orders. The order only matters for authenticated callers with no scope.

## spring_security_architecture/spring_security_architecture.md

### Clips
**planted-session-id-gets-logged-in** (A)
- Place: 12 Q "session fixation", 6 configuration (`migrateSession`).
- Idea: the attacker picks the session ID before the victim logs in, so a new ID at login leaves the attacker with a dead one.
- Rests on: "Session fixation is an attack where an attacker establishes a known session ID (e.g., via URL parameter or pre-authentication), tricks the victim into authenticating with that ID, and then uses the now-authenticated session."
- Steps: 1 attacker gets session ID A. 2 gets the victim to use A. 3 victim logs in, the server marks A as logged in. 4 attacker sends A and is the victim. 5 start again with the defence: at login the server moves the session to ID B. 6 attacker sends A, nothing there.
- Numbers: none.
- Diagram: new, the page has none. spring_session can use this one.

**preflight-stops-before-the-cors-rules** (A)
- Place: 10 pitfall 1, 6 CORS configuration.
- Idea: the OPTIONS request has no credentials, so the security chain refuses it before it reaches the CORS rules inside MVC.
- Rests on: "The browser's OPTIONS pre-flight carries no credentials, so Spring Security rejects it with 401 before MVC can add the CORS headers, and the browser blocks the call."
- Steps: 1 browser sends OPTIONS with no credentials. 2 the security chain comes first. 3 no login, 401, no CORS headers. 4 DispatcherServlet with the CORS rules is never reached. 5 browser does not send the real call. 6 fix: CorsFilter in the chain ahead of the login filters. 7 OPTIONS gets its headers, the real call goes with its token.
- Numbers: 401.
- Diagram: adds to the 5 filter pipeline, which has no CorsFilter.

- Reuse: lld self-call-skips-the-proxy (10 pitfall 3), backend revoked-list-empties-itself (8 session or JWT, revocation), backend name-tag-left-on-the-worker is the opposite case and does not fit pitfall 5.
- **passkey-lives-on-one-pod** (B): registered on pod 1, the next login lands on pod 2 and fails (6, last passkey Q).

### Stills
- none.

### Page faults
- 6 `SecurityConfig` bean is `createDelegatingPasswordEncoder()`. `RegistrationService` says "BCrypt with cost factor 12" and `{bcrypt}$2a$12$...`. That factory uses cost 10. 13.4 asks for 12.
- 14 admin chain: `securityMatcher("/admin/**")` with `oneTimeTokenLogin`. The endpoints are `/ott/generate` and `/login/ott` (6), outside `/admin/**`. They fall to the stateless chain, so the second factor cannot be done.
- 14: "Tenant isolation is enforced at the service layer via `@PreAuthorize`". `update(document)` compares the tenantId that the caller sent in the object, not the tenant of the stored row, then saves it.
- 12 session fixation: "Spring Security's default `sessionFixation().migrateSession()`". The default on Servlet 3.1 and later is `changeSessionId`. needs source.

## spring_security_jwt_oauth/spring_security_jwt_oauth.md

### Clips
**stolen-token-fails-without-the-key** (A)
- Place: 6 DPoP, Q "What does DPoP actually change".
- Idea: a copied bearer token works for anyone, a DPoP token also needs a fresh proof from the client's private key.
- Rests on: "An attacker who lifts the token from a log or a proxy now has an object they cannot present, because they cannot sign a matching proof."
- Steps: 1 bearer token copied from a log, the API says yes to the thief. 2 start again with DPoP: the client makes a key pair. 3 the token stores the thumbprint of the public key (`cnf.jkt`). 4 client sends token plus a signed proof, accepted. 5 thief sends the token alone, refused. 6 thief signs a proof with own key, thumbprint does not match, refused.
- Numbers: none needed.
- Diagram: new, DPoP has JSON and code only.
- case_studies/design_oauth2_authorization_server lists this as B for this page. One clip.

**three-tabs-one-refresh-token** (A)
- Place: 14, "Refresh token rotation race condition with multiple tabs".
- Idea: rotation cannot tell a second tab from a thief, so three tabs that refresh at once log the user out.
- Rests on: "Tabs 2 and 3 present the now-invalid old refresh token → forced logout"
- Steps: 1 three tabs hold RT1, the access token ends in all of them. 2 tab 1 sends RT1, gets RT2, RT1 is dead. 3 tabs 2 and 3 send RT1. 4 server reads it as reuse. 5 all sessions are removed, user sees the login page. 6 start again with a 30 s grace window: tabs 2 and 3 get the same new pair. 7 after 30 s an old token is refused.
- Numbers: 3 tabs, 30 s.
- Diagram: adds to the 5 rotation diagram, which has one client.
- backend notes a different race on the same code (read, then delete).

- Reuse: hld refresh-token-used-twice (5 rotation, Q), backend stolen-code-is-useless (5 PKCE flow), hld two-keys-until-the-mail-is-through (7 Keycloak, 14 `kid` miss), backend revoked-list-empties-itself (14 blocklist).
- **logout-leaves-the-access-token-alive** (B): the refresh token is deleted at 09:00, the access token works until 09:05 (6).
- **one-proof-used-once-on-every-pod** (B): per-pod replay caches let one proof pass 12 times on 12 pods (10 pitfall 7).

### Stills
- none.

### Page faults
- 6 `RefreshTokenService` is `@Transactional`. On reuse it calls `revokeAllByFamily` and then throws `SecurityException`, a runtime exception. The rollback undoes the revocation.
- 14: the validator "asserts the `tenant_id` claim matches the routed tenant". The code only checks that the claim is not null. Q "tenant isolation" repeats the claim, so a token of tenant A passes for tenant B.
- 14 diagram: every pod goes to the Redis revocation list, on an arrow that says "(<1ms, no network)". The metrics give a Redis lookup of 0.3 ms and "zero network on hot path", and the configuration has no blocklist check.
- Q "revocation without a blacklist lookup on every request": strategy 2 compares a version in the database on each use of the token. That is a lookup on every request.

## spring_session/spring_session.md

### Clips
- No new A. Reuse: hld login-lost-on-other-server (1, 5 before and after, 10 pitfalls 1 and 2, first Q, 14), own list planted-session-id-gets-logged-in (5 login sequence, 6, fixation Q).
- **rolling-deploy-empties-every-server** (B): 12 sticky servers restart one by one, each step loses 1/12, at the end all sessions are gone (14).
- **events-go-quiet-after-failover** (B): the replica that takes over has no `notify-keyspace-events` flag, sessions still expire and the listener hears nothing (6, 10 pitfall 3).
- **restored-copy-fails-the-identity-check** (B): the object comes back from Redis as a new copy, `==` with the constant is false, user verification is skipped (10 pitfall 7).

### Stills
- **two keys, two lifetimes of one indexed session** (place: 6 key layout, last Q but one). Shape: two bars on a time axis. `expires:<id>` ends at 30 min and fires the event. `sessions:<id>` ends at 35 min, so the listener can still read the data. The cleanup set is the backup.

### Page faults
- 14 diagram: the session traffic goes `RedisIndexedSessionRepository` to Sentinel to primary. Sentinel is not a proxy, the client asks it for the primary and then connects to it. One Sentinel node is drawn, a quorum needs three.
- 10 pitfall 4: `CartV1` and `CartV2` are two class names. JDK data says `CartV1`, so it cannot fail on reading "into CartV2". The case needs one class that changed.
- 5 and 6: the id change is shown as delete the old key and write a new one. Spring Session's Redis repository renames the key. needs source.

## spring_testing/spring_testing.md

### Clips
**test-transaction-hides-the-commit** (A)
- Place: 10 pitfall 3, Q "verify that it actually commits", 14 "@Transactional service with @Rollback".
- Idea: the service joins the test's transaction, so nothing is ever committed and the test still passes.
- Rests on: "The data appears in the EntityManager cache during the test but is never committed."
- Steps: 1 the test opens a transaction. 2 the service joins it. 3 the order is saved, the test reads it back, green. 4 a second connection looks, no row. 5 end of test, rollback. 6 the outbox row never left, no event. 7 start again with no test transaction: the service commits, the second connection sees the row.
- Numbers: none needed.
- Diagram: new, code only.

- No other A. The context cache flowchart covers the cache key.
- **one-extra-mock-builds-a-new-context** (B): test classes arrive one by one, same key reuses, one more mock pays 8 s (5, 10 pitfall 1, 14).
- **fake-bean-gets-no-proxy** (B): a `@TestBean` replacement has no transaction around it, the spy does (6, `@TestBean` Q).

### Stills
- none.

### Page faults
- 2: "Every @MockitoBean annotation creates a context variation that cannot be shared with other tests". 5, 10 pitfall 1 and the base class Q show that equal mock sets share one context.
- 14 walk: context saving 352 s plus sleep saving 43 s is 395 s, 6.6 min. The "measured end result" saves 17.5 min.
- 14 fix 2: `BaseRepositoryTest` has `@Container` and no `@Testcontainers`, so nothing starts the container.
- 14 expanded table: "180s (3 contexts × 45s)" is 135 s. The note below says `@WebMvcTest` starts in about 1 s, and 45 s is the full context.
- 14 expanded: "~450 tests" but the pyramid has 350 + 120 + 5 = 475. The 5 E2E tests "run nightly" and are still counted in the CI time.
- 6 `MockMvcTester`: `"""{"itemId":"item-1","qty":3}"""` does not compile, a text block needs a new line after the opening quotes.
- 6 `WebTestClient` example has no `@AutoConfigureWebTestClient`, while the `RestTestClient` note says `@SpringBootTest` alone gives no client.
- 10 pitfall 2: the comment says H2 passes because of "JPQL" fallback, the next line says a native query with `->>` that H2 does not support. Such a test would fail on H2. (doubt)

## spring_transactions/spring_transactions.md

### Clips
**one-failure-three-propagations** (A)
- Place: 4 table, 5 propagation block, 6.3, 6.4, Q "REQUIRES_NEW and NESTED".
- Idea: the same inner step fails under three settings, and different rows are left at the end.
- Rests on: "(inner rollback only to savepoint; outer can still commit)"
- Steps: 1 outer writes row A, inner writes row B. 2 REQUIRED: one box, inner fails, A and B both go. 3 REQUIRES_NEW: two boxes, B commits, then outer fails, B stays. 4 NESTED: a savepoint mark, inner fails, only B goes. 5 outer commits A. 6 show the three results side by side.
- Numbers: none.
- Diagram: replaces the ASCII block in 5.

**caught-inner-failure-still-cannot-commit** (A)
- Place: Q "marked rollback-only".
- Idea: the outer method catches the error, but the shared transaction already has a mark, so the commit throws.
- Rests on: "even if the outer method catches the exception and tries to proceed, the eventual commit fails with `UnexpectedRollbackException`"
- Steps: 1 outer and inner share one transaction. 2 inner throws, its proxy stamps "rollback-only". 3 the outer catch takes the error. 4 the outer writes more rows. 5 commit is asked. 6 the stamp is found: all rows go, `UnexpectedRollbackException`. 7 again with REQUIRES_NEW: only the inner rows go.
- Numbers: none.
- Diagram: new.

**first-element-cancels-the-writes** (A)
- Place: 6.10 and Q "`transactionalFlux.next()`".
- Idea: `next()` cancels the stream after one item, and the cancel rolls the transaction back.
- Rests on: "a transactional `Flux` that wrote rows before emitting its first element is rolled back once `next()` has its value."
- Steps: 1 subscribe, transaction opens. 2 rows are written. 3 first item goes to `next()`. 4 cancel travels up. 5 rollback, the rows are gone, the caller still holds the value. 6 again with `collectList()`: complete, commit.
- Numbers: none.
- Diagram: new.

- No other A. Reuse: lld self-call-skips-the-proxy (5, 10 pitfall 1, 14 bug 1), java all-hold-one-and-want-one-more (6.7 and 14, REQUIRES_NEW takes a second connection), own list worker-looks-before-the-commit (10 pitfall 4), own list queue-moves-to-the-connection-pool (10 pitfall 7), backend slow-call-holds-the-connection (10 pitfall 6, 14 bug 4), database snapshot-per-statement (Q isolation), database lost-update-last-item (14 bug 3), database deadlock-two-transfers (Q deadlock), database two-phase-commit-blocks (5 XA), hld saga-undoes-backwards (Q saga), hld outbox-one-transaction (14).
- **caught-error-commits-half-the-work** (B): a catch block eats the error, the proxy sees a clean return and commits (10 pitfalls 3 and 5).
- **transaction-follows-the-subscription** (B): a reactive chain hops threads and each step reads the connection from the Reactor Context (6.10).

### Stills
- none.

### Page faults
- 10 pitfall 4, BROKEN: `processAsync(reportId)` is a self-call, so `@Async` and `@Transactional` do not apply. It runs on the same thread and transaction and does see IN_PROGRESS. The comments say the opposite.
- 10 pitfall 6, FIX: `placeOrder` calls `saveOrderTransactionally` in the same class, so there is no transaction. 14 bug 4 FIX has the same error (`savePaymentTransactionally`).
- 14 bug 4 FIX: the "COMPLETED" audit is REQUIRES_NEW, so it stays if the payment then rolls back. The scenario lists such rows as the bug.
- 14 expanded, poller: `forEach` sends one event at a time and waits. The page gives 100 ms for Kafka, so about 10 events a second, below 14 sustained and 80 peak. The "< 600ms" lag cannot hold.
- 14 expanded, `publish`: `get(2, SECONDS)` throws checked exceptions, with no `throws` or catch, so it does not compile. It also calls a broker inside a transaction, against best practice 4.
- 14 expanded, optimistic lock: the retry runs `settle` again for the same payment and no code checks "already settled", so the double debit can still happen.
- 6.7: with JPA the insert is sent at commit, after the try block. A bad row throws out of `execute` and stops the loop, against "failure in one chunk does not affect others". (doubt: depends on id generation)
- 6.7: 0.5 transactions/s of 10,000 rows and 50 of 100 rows are both 5,000 rows/s, so "throughput setting" is not shown by the sum.
- Q deadlock: `jakarta.persistence.lock.timeout=5000` as a wait limit on PostgreSQL. (needs source)

## spring_webflux/rsocket_reactive_messaging.md

### Clips
- No new A: each motion idea has an owner or a diagram. Reuse: java demand-goes-up-items-come-down (2, 5, Q backpressure, the same credit counter across the network), hld missed-messages-after-reconnect (6 resumption, Q dropped TCP), backend new-pods-get-no-calls (8 load balancing, pitfall 4), python event-loop-freeze (pitfall 1).
- **buffer-buys-seconds-not-rate** (B): 100 in and 10 out fill 1,000 slots in 11 s, then 90 a second drop for ever (pitfall 3, the table shows it).
- **lease-caps-new-requests** (B): the responder grants N requests for T ms, the next one must wait (Q leasing).

### Stills
- none.

### Page faults
- Q metadata push: it lists "a lease update" as a use. RSocket has its own LEASE frame. (needs source)
- 14: "A risk service must see every tick". On buffer overflow the stream errors and the client resubscribes to a hot source, so ticks are lost.
- 14: a 10,000 buffer holds 33 s of a symbol at 300 ticks/s, and the resume session is 2 minutes. A long drop can overflow before it ends. (doubt)

## spring_webflux/spring_webflux.md

### Clips
- No new A: each motion idea has an owner. Reuse: python event-loop-freeze (2, 5 Netty block, pitfall 1, 14), java demand-goes-up-items-come-down (3, 5, Q backpressure), java short-job-passes-the-long-one (4.3, Q flatMap and switchMap), java one-thread-change-per-operator (Q publishOn), backend name-tag-left-on-the-worker (pitfall 5, Q MDC), own list queue-moves-to-the-connection-pool (9 virtual threads).
- **one-error-cancels-the-other-calls** (B): four calls start, one signals an error, `zip` cancels the other three (14).
- **buffer-of-500-fills-in-0.6-seconds** (B): 1,000 in, 200 out, then 800 a second drop (6.6, the sum shows it).

### Stills
- none.

### Page faults
- 14: "if any validation fails, cancel remaining calls immediately", and the flowchart says "any failure cancels the rest". In the code a failed check is a normal value, read after all four have ended. Only an error signal cancels.
- 14: "4 sequential 150ms calls (600ms)", but the table gives the old MVC service a p50 of 180 ms.
- 14: inventory has a 600 ms timeout and `Retry.backoff(2, ...)`, so up to 3 tries and about 1.9 s under a 750 ms total. The text says "2-attempt retry".
- 14 war story: the batch is already a list in memory, and the fix keeps `Flux.fromIterable(kafkaRecords)`. A concurrency cap does not free the list, so "4GB (OOM) → 180MB" does not follow.
- 5 Tomcat block: "[req201] REJECTED (queue full)". With 200 busy threads request 201 waits in the accept queue.
- 9 FIXED: `Semaphore(20)` "sized against the pool", with a pool of 10.

## spring_websocket_stomp/spring_websocket_stomp.md

### Clips
**alert-is-dropped-on-the-wrong-server** (A)
- Place: 6.5, Q `convertAndSendToUser` with three instances, 14.
- Idea: a user alert is looked up only in the local list, so another server's user is lost until the two broadcast settings pass it round.
- Rests on: "finds no session, and `UserDestinationMessageHandler` drops the message before it reaches the broker"
- Steps: 1 three servers, one broker, Alice's tab on server 1. 2 server 3 calls `convertAndSendToUser`. 3 it looks in its own list, no Alice. 4 the alert is gone, the broker never saw it. 5 again with the setting on: the alert goes to the broker topic. 6 each server looks in its list. 7 server 1 finds her and delivers. 8 the second setting shares the lists, so `getUser` answers for all.
- Numbers: 3 instances.
- Diagram: new.

**second-request-lands-on-a-stranger** (A)
- Place: 10 pitfall 5, Q SockJS behind a load balancer.
- Idea: a SockJS fallback session is many HTTP requests, and each must reach the server that holds the session.
- Rests on: "request 2 of that sequence can land on a different instance that has no idea the SockJS session exists"
- Steps: 1 a balancer, two servers, the broker relay is in place. 2 request 1 opens the session on server 1. 3 request 2 goes to server 2. 4 server 2 knows no such session, the client is cut. 5 again with a sticky cookie: all requests go to server 1. 6 a message from server 2 still reaches the client through the broker.
- Numbers: none.
- Diagram: adds to the two scaling concerns block in 5.

**later-bid-is-written-first** (A)
- Place: 14 pitfall 3, 13 `setPreservePublishOrder`.
- Idea: a pool of threads writes to one socket, so the second bid can overtake the first.
- Rests on: "two bids for the same lot, published 50ms apart, can be written to one session out of order"
- Steps: 1 bids 150 then 160 reach the outbound channel. 2 two threads take one each. 3 the first thread is slow. 4 the watcher sees 160, then 150, and the price goes down. 5 again with the flag: one message at a time for this session. 6 150 then 160.
- Numbers: 50 ms; the prices are examples.
- Diagram: new.
- Same idea as own list second-message-overtakes-the-first (B); one clip serves both.

- No other A. Reuse: backend foreign-page-uses-your-cookie (6.5, 10 pitfall 2, the socket form), hld quiet-line-is-cut (3, 6.6 heartbeats), hld slow-phone-blocks-all (6.6 slow client), hld missed-messages-after-reconnect (8 reconnection).
- **broadcast-stops-at-its-own-server** (B): the bid runs on server 2, its list is empty, the watcher on server 1 hears nothing (10 pitfall 1; the two diagrams in 5 show it).
- **check-runs-before-the-token-is-read** (B): Spring Security sees no user because the token interceptor is behind it (6.5, Q SUBSCRIBE denied).

### Stills
- none.

### Page faults
- 14 Q, verify the migration: a bid on the relay instance "is visible to a watcher" on a "still-unchanged instance". The unchanged one runs the simple broker and hears nothing from RabbitMQ.
- 5 heartbeat table and 13: both heartbeats run side by side. Spring turns the SockJS heartbeat off when STOMP heartbeats are agreed, and the 10 s STOMP frames would reset the 25 s timer anyway. (needs source)
- 6.6: the send time limit "trips first" at 40 frames/s. It times one blocked write, so a slow client whose writes end would hit the size limit. (needs source)
- 14 code: the token interceptor rejects each CONNECT with no token, so the cookie clients of `/ws-native` cannot connect. (doubt)
- 14 code: "bid order must match arrival order" with only `setPreservePublishOrder`. Inbound threads and three instances can still swap two bids. (doubt)

## validation_and_error_handling/validation_and_error_handling.md

### Clips
**bad-input-is-accepted-then-logged** (A)
- Place: Q `ConstraintViolationException` with `@Async`, 10 pitfall 4.
- Idea: the async step runs before validation, so the caller has already gone on when the check fails.
- Rests on: "The call is handed to the executor first, and the constraints are checked there."
- Steps: 1 caller sends a bad value to a void method. 2 the async layer hands it to another thread. 3 the caller returns, all looks fine. 4 the other thread validates and fails. 5 only a log line. 6 again with the check in the caller: the error comes back at once.
- Numbers: none.
- Diagram: new.

- No other A: the two flowcharts in 5 show the pipeline and the resolver order.
- **one-constraint-changes-the-exception** (B): add `@Positive` to a path variable and body errors arrive as `HandlerMethodValidationException`, past the old handler (Q 6.1).

### Stills
- none.

### Page faults
- 6.7: a table with no header row is left over (`---|---|---|---|` and the URI, header and query rows). It renders broken.
- 14: the batch job "submits 5,000 orders per run" and gets one round trip, but `place` takes one `OrderRequest`. No endpoint takes the file.
- 14 handler: for method validation, `field` is the parameter name and `code` is `getCodes()[0]`, the long form with object and field. A body error loses the `items[0].quantity` path that the contract shows. (needs source)
- 5: the sample `ProblemDetail` lists the field errors in `detail`. Spring's own detail is "Invalid request content.", and 6.5 adds a `violations` property. (needs source)
- Q custom validator: "runs inside a request transaction if invoked via Spring MVC". An MVC request opens no transaction, and `@Valid` runs before the service.
- 6.3: `UniqueEmail` is check then insert. Two sign-ups can both pass, and the page does not name the unique constraint that stops them.

## TOTALS

- Pages: 69 of 69.
- Clips: 39 A, 101 B lines. `stolen-token-fails-without-the-key` is B on the OAuth case study and A on `spring_security_jwt_oauth`; it is one clip.
- Stills: 26.
- Page faults: 293 lines.
