# Design: Extract One Module from a Spring Modulith Monolith

> Cutting a service out of a modular monolith is like moving one shop out of a department store while the store stays open. The staff learn to pass notes instead of shouting across the floor, the stock is copied to the new address, and for a few seconds nobody sells anything from that counter.

**Key insight:** the code moves last. The boundary, the event contract, and the data ownership all move first, inside the monolith, where each step is one ordinary deploy with an ordinary rollback. When the service takes its first write, the only new thing in that minute is which database accepts the write.

Mental model: three switches, thrown in this order and never together.

1. **Events:** the module's inputs and outputs also go to Kafka, while the in-process listeners still do the work.
2. **Reads:** a weighted gateway route sends a growing share of reads to the service, which serves them from a replicated copy.
3. **Writes:** a fence in PostgreSQL stops the monolith writing, the copy catches up, and the service becomes the only writer.

Why it matters: "split this monolith" is a common principal-level question. Weak answers draw the final boxes. Strong answers describe the month in the middle, when both systems hold the data and exactly one of them may write it.

See also: [Spring Modulith](../spring_modulith/spring_modulith.md) for modules and the event publication registry, and [Design an Event-Driven Microservice](design_event_driven_microservice.md) for the outbox and idempotent consumers this design relies on.

---

## Intuition

> A module in a monolith gets three things for free: a shared transaction, a shared clock, and a call that cannot time out. An extraction takes all three away. The work is to find every place that relied on them before production finds it for you.

The system is a shop (`com.acme.shop`) on Spring Boot 4.2 and Spring Modulith 2.2. It has the modules `orders`, `inventory`, `payments`, `notifications`, and `shipping`. The team wants `shipping` out. It renders labels, which burns CPU, and it absorbs carrier webhook bursts, which take database connections away from checkout.

Spring Modulith makes this extraction smaller than a normal strangler project:

- `ApplicationModules.verify()` has already kept other modules out of the internals of `shipping`.
- `orders` publishes `OrderPlaced` and does not know who listens.
- The event publication registry stores each event in the same transaction as the order, so sending it to Kafka needs no new outbox.

It does not make these parts smaller:

- Tables that other modules join to, and foreign keys that cross the module line.
- Synchronous calls, such as the shipping quote on the checkout page.
- Rows in the registry that name a listener class you are about to delete.

The last item is the trap that is specific to Modulith, and section 4.8 covers it.

---

## 1. Requirements Clarification

| Question | Answer in this scenario | What it changes |
|---|---|---|
| Why extract at all? | Label CPU and webhook bursts hurt checkout | Isolation is the goal, so success is measured on checkout |
| Is the module boundary already clean? | `verify()` passes, but SQL joins cross it | Phase 1 is needed before any new service |
| May writes stop briefly? | Yes, 30 seconds for shipping writes, zero for checkout | Allows a fence instead of dual writes |
| May the two sides disagree for a while? | Reads may be 5 seconds stale | Allows replicated reads before the write cutover |
| Who owns the service afterwards? | The existing fulfilment team | One team, so the contract can be small |
| Same database engine? | PostgreSQL on both sides | Native logical replication is enough |

### Functional requirements

1. Every placed order produces exactly one shipment, before, during, and after the move.
2. The API under `/api/shipments/**` keeps its paths, payloads, and status codes.
3. `orders` and `notifications` still react when a shipment is dispatched.
4. Checkout still shows a shipping quote.
5. Each phase has a rollback that loses no shipment and buys no label twice.

### Non-functional requirements

| Requirement | Target |
|---|---|
| Checkout availability during the project | No planned downtime |
| Shipping write pause at cutover | 30 seconds at most |
| Replica staleness for reads | 5 seconds at most, halt the ramp above that |
| Shadow mismatch rate before cutover | 0 unexplained mismatches over 7 days |
| Rollback time in any phase | 5 minutes at most |
| Lost or duplicated shipments | 0 |

**Out of scope:** changing the shipping data model. If a move and a redesign share a project, a difference between the two sides no longer means a bug.

### When the right answer is "do not extract"

Ask this first in an interview. Two cheaper options solve many of the same problems:

- **Run the same artifact twice.** Deploy the monolith a second time with only the shipping worker and webhook routes enabled. CPU is isolated, and there is no data split. Connection pools are separate, but the database is still shared.
- **Move only the hot function.** Label rendering is a pure function from shipment to PDF. A stateless renderer behind an HTTP call moves the CPU and leaves every table where it is.

This design goes further because the fulfilment team also needs its own release schedule, and because webhook bursts load the shared database and not only the pods. If neither of those were true, the second deployment would be the better answer.

---

## 2. Scale Estimation

### Traffic

```
Orders:            400,000 / day          = 4.6 / s average, 23 / s at a 5x peak
Parcels:           1.3 per order          = 520,000 / day,   30 / s at peak
Label rendering:   0.4 CPU-seconds each   = 30 x 0.4 = 12 cores at peak
Carrier webhooks:  8 updates per parcel   = 4.16 M / day,    48 / s average
Webhook bursts:    carriers send batches  = 1,200 / s for a few minutes
Tracking reads:    600 / s at peak
```

### What the bursts do to the monolith

```
Webhook transaction holds a connection for 25 ms
1,200 / s x 0.025 s = 30 connections busy
Monolith pool: 6 pods x 20 connections = 120
Share taken by webhooks in a burst = 25 percent
```

The label math is the stronger argument. The monolith uses 32 cores at peak, and 12 of them render labels.

### Data to move

| Table | Rows | Bytes per row | Size |
|---|---|---|---|
| `shipping.shipment` (400 days) | 208 M | 600 | 125 GB |
| `shipping.tracking_event` (90 days) | 374 M | 250 | 94 GB |
| `shipping.rate_card` | 40,000 | 200 | 8 MB |
| Total | | | about 219 GB |

```
Initial copy at 50 MB/s:       219,000 MB / 50 = 4,380 s = 73 minutes
WAL written during the copy:   6 MB/s x 4,380 s = 26 GB held by the replication slot
```

The 26 GB matters because the primary keeps that WAL on its own disk until the subscriber has read it. Section 8 sets the limit.

### Events

```
order-placed:        400,000 / day x 1.2 KB = 480 MB / day
shipment-dispatched: 520,000 / day x 0.8 KB = 416 MB / day
Kafka storage:       0.9 GB x 7 days x replication factor 3 = 19 GB
Registry rows:       OrderPlaced has 4 listeners (inventory, notifications, shipping, externalizer)
                     400,000 x 4 = 1.6 M rows / day
```

One registry row exists per listener per event. Adding Kafka externalization therefore adds one row for each order, and it changes nothing for the other three.

---

## 3. High-Level Architecture

### Target state

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client([Clients and<br/>carriers]) --> gw(Gateway<br/>WebMVC)
    gw -->|"/api/shipments"| ship(Shipping<br/>service)
    gw -->|"all other paths"| shop(Shop monolith)
    shop -->|"quote over HTTP"| ship
    shop --> k1@{ icon: "logos:kafka", form: "square", label: "order-placed", pos: "b", h: 44 }
    k1 --> ship
    ship --> k2@{ icon: "logos:kafka", form: "square", label: "shipment-dispatched", pos: "b", h: 44 }
    k2 --> shop
    shop --> db1@{ icon: "logos:postgresql", form: "square", label: "shop DB", pos: "b", h: 44 }
    ship --> db2@{ icon: "logos:postgresql", form: "square", label: "shipping DB", pos: "b", h: 44 }

    class client io
    class gw mathOp
    class shop base
    class ship train
```

Each side owns one database, and no arrow crosses from one side to the other's tables. The quote is the only synchronous call left between them.

### The middle state, before the write cutover

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    reads([Reads]) --> gw(Gateway<br/>weights)
    writes([Writes]) --> gw
    gw -->|"75 percent of reads"| mod(shipping module<br/>in monolith)
    gw -->|"25 percent of reads"| svc(Shipping service<br/>read only)
    gw -->|"all writes"| mod
    mod --> old(shipping schema<br/>in shop DB)
    old -->|"logical replication"| copy(shipping DB<br/>copy)
    copy --> svc
    mod -->|"order-placed"| bus(Kafka)
    bus -->|"shadow group"| svc
    svc --> diff(shadow.decision<br/>table)

    class reads,writes io
    class gw mathOp
    class mod,old base
    class svc,copy train
    class bus,diff frozen
```

The monolith is still the only writer. The service reads the copy, and in shadow mode it also computes what it would have done for each order, without acting on it.

### Phases and exits

| Phase | Change in production | Exit check | Rollback |
|---|---|---|---|
| Tighten | Schema per module, no cross-module SQL | `verify()` green, query log shows no cross-schema join | Revert the deploy |
| Externalize | `OrderPlaced` also goes to Kafka | Kafka count equals order count for 7 days | Turn externalization off |
| Shadow | Service consumes and compares | 0 unexplained mismatches for 7 days | Stop the service |
| Ramp reads | 5, 25, 50, 100 percent of reads | Error rate and staleness inside limits | Set the weight to 0 |
| Move writes | Fence, catch up, switch owner | Every order in the window has one shipment | Reverse fence |
| Delete | Remove listener, code, old tables | No incomplete registry rows | None, so it comes last |

---

## 4. Component Deep Dives

### 4.1 Tighten the module inside the monolith

`verify()` checks Java types. It cannot see SQL, so a module can pass while another module joins its tables. Look for three leaks:

1. A foreign key from `shipping.shipment.order_id` to `orders.orders.id`.
2. A reporting query in `orders` that joins `shipment`.
3. A shared table, such as `address`, that both modules update.

```java
// shop: com/acme/shop/shipping/package-info.java
@org.springframework.modulith.ApplicationModule(
        displayName = "Shipping",
        allowedDependencies = "orders")
package com.acme.shop.shipping;
```

Give the module its own schema and its own migration history. With `spring.modulith.runtime.flyway-enabled=true`, Spring Modulith runs Flyway per module and keeps one history table for each, so the shipping migrations already sit in `db/migration/shipping` when the time comes to move them.

Drop the foreign key, and keep `order_id` as a plain value with a unique constraint. That constraint carries the whole design: it is what makes a second delivery of the same order harmless.

```sql
-- db/migration/shipping/V3__drop_fk_to_orders.sql
ALTER TABLE shipping.shipment DROP CONSTRAINT shipment_order_id_fkey;
ALTER TABLE shipping.shipment ADD CONSTRAINT shipment_order_uk UNIQUE (order_id);
```

On a table with 208 million rows, build the unique index with `CREATE UNIQUE INDEX CONCURRENTLY` first, then attach it with `ADD CONSTRAINT ... USING INDEX`. See [Zero-Downtime Database Migrations](../../database/database_migrations_zero_downtime/database_migrations_zero_downtime.md).

Copy the address into the shipment when it is created. A shipment should keep the address it was sent to even if the customer later moves, so this duplication is correct in its own right.

Then enforce the rule in the database. Each module's queries run under one application role today, so add a check in staging: run the test suite with a role per module and let PostgreSQL refuse the cross-schema reads.

### 4.2 Publish the contract to Kafka

The internal event and the published message are two different types. The internal record can be renamed on any afternoon. The published one has readers you do not deploy.

```java
// shop: com/acme/shop/orders/OrderPlaced.java
@Externalized("orders.order-placed.v1::#{#this.orderId()}")
public record OrderPlaced(
        UUID orderId,
        UUID customerId,
        Address shipTo,
        List<Line> lines,
        Instant placedAt) {

    public record Address(String name, String street, String city, String postcode, String country) {}

    public record Line(String sku, int quantity, int grams) {}
}
```

```java
// shop: com/acme/shop/orders/OrderPlacedV1.java
public record OrderPlacedV1(String orderId, String country, String postcode, String recipient,
                            String street, String city, int parcelGrams, Instant placedAt) {

    static OrderPlacedV1 from(OrderPlaced e) {
        int grams = e.lines().stream().mapToInt(l -> l.quantity() * l.grams()).sum();
        return new OrderPlacedV1(e.orderId().toString(), e.shipTo().country(), e.shipTo().postcode(),
                e.shipTo().name(), e.shipTo().street(), e.shipTo().city(), grams, e.placedAt());
    }
}
```

```java
// shop: com/acme/shop/orders/ExternalizationConfig.java
@Configuration
class ExternalizationConfig {

    @Bean
    EventExternalizationConfiguration eventExternalization() {
        return EventExternalizationConfiguration.externalizing()
                .select(EventExternalizationConfiguration.annotatedAsExternalized())
                .mapping(OrderPlaced.class, OrderPlacedV1::from)
                .build();
    }
}
```

`customerId` is absent from the contract on purpose. Shipping does not need it, and a field that is never published never has to be protected or retired.

The dependency is `spring-modulith-events-kafka` next to `spring-modulith-starter-jdbc`. The routing expression after `::` becomes the Kafka key, and it is evaluated on the original event.

```yaml
spring:
  modulith:
    events:
      completion-mode: delete          # keep only work that is still open
      staleness:
        processing: 5m                 # a row stuck in processing is marked failed
        published: 5m
        resubmitted: 5m
        check-interval: 1m
      jdbc:
        schema-initialization.enabled: false   # Flyway owns this table
```

The staleness limits are off by default. Without them, a pod that dies in the middle of a listener leaves a row in `PROCESSING`, and nothing marks it as failed.

Failed rows need a job that retries them:

```java
// shop: com/acme/shop/ResubmitFailedEvents.java
@Component
record ResubmitFailedEvents(FailedEventPublications failed) {

    @Scheduled(fixedDelay = 60_000)
    void resubmit() {
        failed.resubmit(ResubmissionOptions.defaults()
                .withBatchSize(100)
                .withMinAge(Duration.ofMinutes(1)));
    }
}
```

Run it on one pod at a time, for example with ShedLock.

**Ordering.** Externalization runs in async listeners, and a retry can be minutes late. Two events for the same order can therefore reach Kafka in the wrong order, even though they share a key. The property `spring.modulith.events.externalization.serialize-externalization=true` does not fix that across pods, because it is a semaphore inside one JVM. This design makes the consumer independent of order instead, as section 4.4 shows.

**Default mode or outbox mode.** The Modulith reference documentation says the default listener-based mode lacks features that people expect from an outbox. For one event type at 23 per second, with a retry job and a daily count check, the default is enough. Section 5 has the comparison.

### 4.3 BROKEN then FIX: publish the internal class

```java
// BROKEN: no mapping, so the internal record is the wire format
@Externalized("orders.order-placed.v1::#{#this.orderId()}")
public record OrderPlaced(UUID orderId, UUID customerId, Address shipTo,
                          List<Line> lines, Instant placedAt) { }
```

Three things go wrong later:

- A rename of `shipTo` in the monolith breaks the service at runtime, and no build in either repository fails.
- The record carries the producer's class name in the `__TypeId__` header. A consumer that trusts the header needs a class at `com.acme.shop.orders.OrderPlaced`, so it copies the monolith's package.
- Every reader of the topic receives the customer id and the line items.

The fix is the `mapping(...)` call in section 4.2, plus a test that pins the JSON:

```java
// shop-test: com/acme/shop/orders/OrderPlacedContractTests.java
class OrderPlacedContractTests {

    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void publishedShapeIsStable() throws Exception {
        var event = new OrderPlaced(
                UUID.fromString("7d0c1c0e-5a51-4d52-9d3a-0a4f0f8f9b11"),
                UUID.randomUUID(),
                new OrderPlaced.Address("A. Shah", "1 Canal St", "Pune", "411001", "IN"),
                List.of(new OrderPlaced.Line("SKU-1", 2, 350)),
                Instant.parse("2026-12-01T10:15:30Z"));

        JSONAssert.assertEquals("""
                {"orderId":"7d0c1c0e-5a51-4d52-9d3a-0a4f0f8f9b11","country":"IN","postcode":"411001",
                 "recipient":"A. Shah","street":"1 Canal St","city":"Pune",
                 "parcelGrams":700,"placedAt":"2026-12-01T10:15:30Z"}
                """, json.writeValueAsString(OrderPlacedV1.from(event)), JSONCompareMode.STRICT);
    }
}
```

The service keeps its own copy of the record and its own copy of this JSON as a consumer fixture. It does not import a shared jar from the monolith, because a shared jar turns every contract change into a joint release.

### 4.4 The service: one intake, two modes

The service has two Kafka listeners for the same topic. The listener id is also the consumer group, so their offsets are independent.

```java
// shipping: com/acme/shipping/OrderPlacedListener.java
@Component
class OrderPlacedListener {

    private final ShipmentPlanner planner;
    private final ShipmentIntake intake;
    private final ShadowLog shadow;

    OrderPlacedListener(ShipmentPlanner planner, ShipmentIntake intake, ShadowLog shadow) {
        this.planner = planner;
        this.intake = intake;
        this.shadow = shadow;
    }

    @KafkaListener(id = "shipping-shadow", topics = "orders.order-placed.v1",
            autoStartup = "${shipping.shadow.enabled:false}")
    void compareOnly(OrderPlacedMessage order) {
        shadow.record(order.orderId(), planner.plan(order));
    }

    @KafkaListener(id = "shipping", topics = "orders.order-placed.v1",
            autoStartup = "${shipping.live.enabled:false}")
    void handle(OrderPlacedMessage order) {
        intake.accept(order, planner.plan(order));
    }
}
```

```java
// shipping: com/acme/shipping/ShipmentIntake.java
@Service
class ShipmentIntake {

    private final JdbcClient jdbc;

    ShipmentIntake(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    boolean accept(OrderPlacedMessage order, ShipmentPlan plan) {
        int inserted = jdbc.sql("""
                INSERT INTO shipping.shipment
                    (id, order_id, carrier, service_level, parcels, status, recipient, street, city, postcode, country)
                VALUES
                    (:id, :orderId, :carrier, :serviceLevel, :parcels, 'LABEL_PENDING',
                     :recipient, :street, :city, :postcode, :country)
                ON CONFLICT (order_id) DO NOTHING
                """)
                .param("id", UUID.randomUUID()).param("orderId", UUID.fromString(order.orderId()))
                .param("carrier", plan.carrier()).param("serviceLevel", plan.serviceLevel())
                .param("parcels", plan.parcels()).param("recipient", order.recipient())
                .param("street", order.street()).param("city", order.city())
                .param("postcode", order.postcode()).param("country", order.country())
                .update();
        return inserted == 1;
    }
}
```

`ON CONFLICT DO NOTHING` does three jobs. It absorbs a Kafka redelivery. It absorbs the overlap at cutover, where the live group starts reading before the fence time. It also makes a cancellation safe in either order: the cancel handler inserts a row with status `CANCELLED` if none exists, and a late `order-placed` then finds the row and stops.

The listener takes `OrderPlacedMessage`, the service's own record. With a `JacksonJsonMessageConverter` bean, Spring Kafka infers the type from the method parameter and ignores the producer's type header. A `DefaultErrorHandler` with a `DeadLetterPublishingRecoverer` keeps one bad message from blocking its partition; [Spring Messaging](../spring_messaging/spring_messaging.md) shows that setup.

The label worker picks up rows, not events. A shipment the monolith created but had not labelled is just another `LABEL_PENDING` row in the copy, so the service finishes it without a special case.

```sql
UPDATE shipping.shipment SET claimed_until = now() + interval '2 minutes'
 WHERE id IN (SELECT id FROM shipping.shipment
               WHERE status = 'LABEL_PENDING'
                 AND (claimed_until IS NULL OR claimed_until < now())
               ORDER BY id LIMIT 20
               FOR UPDATE SKIP LOCKED)
RETURNING id;
```

The claim commits before the carrier call, so no transaction is open during it. The claim expires after two minutes, so a pod that dies does not keep its rows. The shipment id is the carrier's idempotency key, so a repeated call returns the same label.

### 4.5 Copy the data with logical replication

Both sides are PostgreSQL and the table shapes are the same, so native logical replication does the copy and keeps it current. The publisher needs `wal_level = logical`.

```sql
-- On the shop database
CREATE PUBLICATION shipping_out
    FOR TABLE shipping.shipment, shipping.tracking_event, shipping.rate_card;

-- On the shipping database, after Flyway has created the same tables
CREATE SUBSCRIPTION shipping_in
    CONNECTION 'host=shop-db dbname=shop user=replicator sslmode=verify-full'
    PUBLICATION shipping_out
    WITH (copy_data = true, disable_on_error = true);
```

Limits to plan for:

- DDL is not replicated. Freeze shipping migrations between the first copy and the cutover, or apply each one to both databases, subscriber first when it adds a column.
- Sequence values are not kept current. `shipment` uses UUIDs, so only `tracking_event` has an identity column to advance at cutover. PostgreSQL 19 adds `ALTER SUBSCRIPTION ... REFRESH SEQUENCES`; on earlier versions set the value by hand.
- `disable_on_error` stops the subscription on a conflict instead of retrying forever. Pair it with an alert.
- An idle subscription holds WAL on the shop database. Set `max_slot_wal_keep_size` so a broken copy cannot fill the disk that checkout uses.

While the copy runs, the service's application role has `SELECT` only on the `shipping` schema. The replication worker writes the rows, and the application cannot.

Verify the copy with counts and a checksum per day, not with a single total:

```sql
SELECT date_trunc('day', created_at) AS day,
       count(*)                      AS n,
       sum(hashtextextended(id::text || status || coalesce(tracking_no, ''), 0)) AS checksum
  FROM shipping.shipment
 WHERE created_at < now() - interval '10 minutes'
 GROUP BY 1 ORDER BY 1;
```

Run it on both sides and compare. Older days should match exactly. A day whose rows are still changing can differ for a moment, so run that day twice before you raise an alarm.

If the shapes differed, or the target were another engine, use change data capture and transform in between. See [Debezium](../../technologies/debezium_change_data_capture/debezium_change_data_capture.md).

### 4.6 Shadow comparison

`ShadowLog` inserts the plan into `shadow.decision`, one row per order. A query then compares it with what the monolith did.

```sql
SELECT count(*)                                               AS compared,
       count(*) FILTER (WHERE s.order_id IS NULL)             AS missing_in_monolith,
       count(*) FILTER (WHERE s.carrier <> d.carrier)         AS carrier_differs,
       count(*) FILTER (WHERE s.service_level <> d.service_level) AS level_differs,
       count(*) FILTER (WHERE s.parcels <> d.parcels)         AS parcels_differ
  FROM shadow.decision d
  LEFT JOIN shipping.shipment s USING (order_id)
 WHERE d.decided_at < now() - interval '10 minutes';
```

Run the reverse join too. Orders that have a shipment and no shadow decision mean that an event never reached Kafka, and that is the failure that would lose shipments after the cutover.

Shadow mode covers the decision only. It must not buy labels, and it cannot test the carrier path. A small number of test shipments on a carrier sandbox account cover that part.

### 4.7 Strangler routing at the gateway

The gateway is Spring Cloud Gateway Server WebMVC, starter `spring-cloud-starter-gateway-server-webmvc`, from the 2026.0 release train. Reads and writes get separate routes, because they move at different times.

```yaml
shipping:
  read-weight:
    monolith: 95
    service: 5
  write-uri: http://shop:8080

spring:
  cloud:
    gateway:
      server:
        webmvc:
          routes:
            - id: shipments-write
              uri: ${shipping.write-uri}
              predicates:
                - Path=/api/shipments/**
                - Method=POST,PUT,PATCH,DELETE
            - id: shipments-read-service
              uri: http://shipping:8080
              predicates:
                - Path=/api/shipments/**
                - Method=GET
                - Weight=shipments-read, ${shipping.read-weight.service}
            - id: shipments-read-monolith
              uri: http://shop:8080
              predicates:
                - Path=/api/shipments/**
                - Method=GET
                - Weight=shipments-read, ${shipping.read-weight.monolith}
            - id: shop
              uri: http://shop:8080
              predicates:
                - Path=/**
```

Order matters. The specific routes come before the catch-all route.

The weight is chosen at random for each request, so one user can hit both sides on two page loads. That is acceptable here because staleness is bounded at 5 seconds. If it were not, route by a stable key such as a customer header, or hold the ramp until staleness is lower.

Change the weights with a normal rolling deploy of the gateway. During that rollout, old and new weights are live together, and for reads that is harmless. The write route is different, because during a rollout some gateway pods still send writes to the monolith. Section 4.8 makes that safe by letting the database decide.

For the predicates and filters, see [Gateway Server WebMVC](../spring_cloud_patterns/gateway_server_webmvc.md).

### 4.8 The write cutover

One table row says who owns shipping writes. The fence changes that row, waits for running writers, and removes the write permission, all in one transaction.

```sql
-- On the shop database, run by the migration role
BEGIN;
SET LOCAL lock_timeout = '2s';
LOCK TABLE shipping.shipment, shipping.tracking_event IN SHARE MODE;
UPDATE shipping_control.ownership SET owner = 'service', changed_at = now();
REVOKE INSERT, UPDATE, DELETE ON shipping.shipment, shipping.tracking_event FROM shop_app;
COMMIT;

SELECT pg_current_wal_lsn() AS fence_lsn;
```

`SHARE` mode conflicts with every writer and with no reader. The lock therefore waits until open write transactions finish, and no new one starts. After the commit, `shop_app` can still read. If the lock is not granted within 2 seconds, the transaction fails, nothing has changed, and you try again.

The permission is the real guard. The ownership row exists so that the monolith can answer politely:

```java
// shop: com/acme/shop/shipping/OrderPlacedToShipment.java
@Component
class OrderPlacedToShipment {

    private final ShippingOwnership ownership;
    private final MonolithShipmentIntake intake;

    OrderPlacedToShipment(ShippingOwnership ownership, MonolithShipmentIntake intake) {
        this.ownership = ownership;
        this.intake = intake;
    }

    @ApplicationModuleListener
    void on(OrderPlaced event) {
        if (ownership.isService()) {
            return;               // the same event reached Kafka through its own registry row
        }
        intake.accept(event);
    }
}
```

The HTTP controller makes the same check and answers `503` with `Retry-After: 5`. Carriers retry webhooks, so a pause of some seconds becomes a delay for them.

The rest of the sequence:

```mermaid
sequenceDiagram
    participant Op as Cutover job
    participant Shop as Shop DB
    participant Ship as Shipping DB
    participant Svc as Shipping service
    participant Gw as Gateway

    Op->>Shop: stop label worker, wait for open carrier calls
    Op->>Shop: fence, ownership = service
    Op->>Shop: read fence LSN
    loop until caught up
        Op->>Shop: confirmed_flush_lsn past the fence?
    end
    Op->>Ship: drop forward subscription
    Op->>Ship: advance identity value, create reverse publication
    Op->>Shop: create reverse subscription, no initial copy
    Op->>Ship: grant writes to shipping_app
    Op->>Svc: start live consumer group
    Op->>Gw: write route to shipping
    Note over Shop,Ship: shop copy now follows the service
```

The writes stop between the fence and the last step. Reads continue through the whole sequence.

The catch-up check runs on the shop database:

```sql
SELECT confirmed_flush_lsn >= :fence_lsn AS caught_up
  FROM pg_replication_slots
 WHERE slot_name = 'shipping_in';
```

**Where the live group starts reading.** Do not try to find the exact offset. Start early and let the unique constraint drop the repeats. The start time is the older of these two:

- one hour before the fence
- the `publication_date` of the oldest incomplete registry row for the shipping listener

```bash
kafka-consumer-groups.sh --bootstrap-server "$BROKERS" \
  --group shipping --topic orders.order-placed.v1 \
  --reset-offsets --to-datetime 2026-12-08T03:00:00.000 --execute
```

Kafka only resets offsets for a group with no active members, so do this before the live listener starts.

**Reverse replication is the rollback.** After the switch, the shop copy follows the service. To go back, run the same fence in the other direction. The reverse subscription must exist before the service accepts its first write, or the first rows never reach the shop copy.

```sql
-- On the shipping database, before the grant
CREATE PUBLICATION shipping_back FOR TABLE shipping.shipment, shipping.tracking_event;

-- On the shop database
CREATE SUBSCRIPTION shipping_back_in
    CONNECTION 'host=shipping-db dbname=shipping user=replicator sslmode=verify-full'
    PUBLICATION shipping_back
    WITH (copy_data = false, origin = none, disable_on_error = true);
```

### 4.9 BROKEN then FIX: delete the module's listener

After two quiet weeks, someone removes the dead code:

```java
// BROKEN: the class goes away while the registry still has rows that name it
// - deleted: com.acme.shop.shipping.OrderPlacedToShipment
```

Each registry row stores the listener id, which by default is the full method signature, and the event's class name. On the next resubmission, Modulith looks for that listener. It does not find it, logs `Listener ... not found! Skipping invocation and leaving event publication ... failed.`, and leaves the row in place. If you move the event class to another package instead, the row is skipped with a warning about an unknown type.

Nothing throws, and no health check changes. Any order whose row was still open is never processed by that listener.

The fix is to make the empty registry a condition of the release:

```sql
-- Open rows for every listener in the shipping package. Safe to delete at zero.
SELECT count(*) FROM event_publication
 WHERE listener_id LIKE 'com.acme.shop.shipping.%'
   AND completion_date IS NULL;
```

Expose the number as a gauge, and delete in this order:

1. Leave the listener in place. It returns early because the service is the owner, so each retry completes its row.
2. Wait until the gauge has been zero for 24 hours.
3. Run the order reconciliation query from section 8.
4. Delete the listener. Keep `OrderPlaced` in its package, because other listeners' rows name it.

### 4.10 The module that stays behind

`com.acme.shop.shipping` does not disappear. It shrinks to an adapter, so the other modules keep the types they already use.

Outbound events come back through a bridge:

```java
// shop: com/acme/shop/shipping/ShipmentDispatchedBridge.java
@Component
class ShipmentDispatchedBridge {

    private final JdbcClient jdbc;
    private final ApplicationEventPublisher events;

    ShipmentDispatchedBridge(JdbcClient jdbc, ApplicationEventPublisher events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    @KafkaListener(groupId = "shop-shipping-bridge", topics = "shipping.shipment-dispatched.v1")
    @Transactional
    void on(ShipmentDispatchedMessage message) {
        int isNew = jdbc.sql("""
                INSERT INTO shipping_control.bridged_message (message_id) VALUES (:id)
                ON CONFLICT DO NOTHING
                """).param("id", UUID.fromString(message.messageId())).update();
        if (isNew == 1) {
            events.publishEvent(new ShipmentDispatched(
                    UUID.fromString(message.orderId()), message.trackingNo(), message.dispatchedAt()));
        }
    }
}
```

The dedupe row, the internal event, and its registry rows commit together. `orders` and `notifications` keep their `@ApplicationModuleListener` methods without a change.

The quote call becomes HTTP. The interface stays the same for its callers:

```java
// shop: com/acme/shop/shipping/ShippingQuotes.java
@Service
public class ShippingQuotes {

    private static final Logger log = LoggerFactory.getLogger(ShippingQuotes.class);

    private final QuoteApi api;          // @HttpExchange interface, group "shipping"
    private final FlatRates flatRates;

    ShippingQuotes(QuoteApi api, FlatRates flatRates) {
        this.api = api;
        this.flatRates = flatRates;
    }

    public Quote quote(String country, String postcode, int grams) {
        try {
            return api.quote(country, postcode, grams);
        } catch (RestClientException e) {
            log.warn("Shipping quote failed, using the flat rate for {}", country, e);
            return flatRates.forCountry(country);
        }
    }
}
```

Register the client with `@ImportHttpServices(group = "shipping", types = QuoteApi.class)`, and set `base-url`, `connect-timeout: 200ms`, and `read-timeout: 400ms` under `spring.http.serviceclient.shipping`. A checkout that waits for shipping has moved the coupling to the network without removing it, so the timeout and the flat rate are part of the design. Add a circuit breaker so that an outage costs a fast failure instead of 400 ms per checkout. See [Resilience4j Patterns](cross_cutting/resilience4j_patterns.md) and [HTTP Clients](../spring_http_clients/spring_http_clients.md).

### 4.11 Tests that hold the seam

- **Monolith:** `verify()` for the Java boundary, and `@ApplicationModuleTest` with a `Scenario` that publishes `OrderPlaced` and waits for a shipment.
- **Both repositories:** the contract JSON, as producer output and as consumer fixture.
- **Service:** Testcontainers with PostgreSQL and Kafka. Deliver the same order twice and assert one shipment.
- **Staging:** a cutover rehearsal on a copy of production size, to prove that the write pause fits in 30 seconds.

See [Testcontainers and Test Strategy](cross_cutting/testcontainers_and_test_strategy.md) for container reuse and CI setup, and [Spring Data JDBC and JdbcClient](../spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) for the client used here.

---

## 5. Design Decisions & Tradeoffs

### How the data moves

| Option | Write pause | Consistency risk | Work | Verdict |
|---|---|---|---|---|
| Logical replication plus fence | Seconds | Low, one writer at all times | Low, no application code | Chosen |
| Dual write from the application | None | High, one of the two writes can fail | High, every write path changes | Rejected |
| CDC through Debezium and Kafka | Seconds | Low | Medium, a Connect cluster and a sink | Use when shapes or engines differ |
| Dump and restore | Hours | Low | Low | Only if the business can stop |

Dual writes look attractive because nothing stops. The two writes are not atomic, so each failure leaves a difference that someone must find and repair. A 30 second pause on a path that carriers retry is much cheaper than that.

### How events leave the monolith

| Option | Delivery | Order per key | Extra parts | Fits when |
|---|---|---|---|---|
| Modulith default, module listener | At least once, with a retry job | Not kept on concurrency or retry | None | Low rate, consumer does not depend on order |
| Modulith outbox mode, Namastack or JobRunr | At least once | Depends on the outbox engine | One starter, its tables | Many event types, or a team that wants outbox controls |
| Debezium on an outbox table | At least once | Commit order | Kafka Connect | Order matters, or a CDC platform exists |

The default was chosen because the consumer tolerates any order, and because it can be replaced later without a contract change. To move to outbox mode, add the starter and set `spring.modulith.events.externalization.mode=outbox`.

### Who decides the writer

| Option | Failure mode |
|---|---|
| Feature flag in each pod | Pods disagree during a rollout, and two writers exist |
| Gateway route only | Kafka and scheduled jobs do not pass through the gateway |
| Database permission | One place, one transaction, and it covers every path |

The permission wins because it holds even for the write path that everyone forgot.

### What the team gave up

- Shipping and orders no longer share a transaction. A shipment appears after the order, usually within a second.
- A join across the two becomes an API call or a copied column.
- One more service to page for, with its own database, backups, and upgrades.
- Total compute grows slightly, as section 10 shows. The gain is isolation and an independent release schedule.

---

## 6. Real-World Implementations

**GitHub** split its main MySQL database by "schema domains", groups of tables that are used together. A YAML file listed which table belonged to which domain. One linter flagged queries that crossed domains, and another flagged transactions that crossed them, sampled in production. Only domains with no violations could move. For the move itself GitHub used Vitess, and also its own write cutover: put the source in read-only mode, read the last transaction id, wait for the replica to reach it, stop replication, route traffic to the new primary, and allow writes. The team reported that the process took "only a few tens of milliseconds", and that it once moved 130 of its busiest tables in one operation. The fence in section 4.8 has the same shape. ([Partitioning GitHub's relational databases to handle scale](https://blog.github.com/engineering/infrastructure/partitioning-githubs-relational-databases-scale/), 2021)

**Shopify** described a strangler refactor of its `Shop` class, which had grown past 3,000 lines, in seven steps. They define an interface, redirect callers to it, create the new data source, write to both, backfill, switch the reads, and then stop the old writes. Shopify did use dual writes. Both tables were in reach of one transaction there, and that is the condition that makes dual writes safe. ([Refactoring Legacy Code with the Strangler Fig Pattern](https://shopify.engineering/refactoring-legacy-code-strangler-fig-pattern), 2020)

**Khan Academy** moved a Python monolith to Go services behind a GraphQL gateway. Each field had a migration state. In the "side-by-side" state the gateway called both implementations, logged differences, and returned the Python answer. In the "canary" state a configurable share of traffic used the Go answer. Mutations were left out of side-by-side, for the reason given in section 5. ([Incremental Rewrites with GraphQL](https://blog.khanacademy.org/incremental-rewrites-with-graphql/)) Its follow-up on the same project says that each service was solely responsible for its own data, and that other services reached it only through GraphQL. ([Technical choices behind a successful rewrite project](https://blog.khanacademy.org/technical-choices-behind-a-successful-rewrite-project/), 2021)

**Spring Modulith** itself documents the first half of this path. Its reference guide presents `@Externalized` as the way to let other systems consume application module events, and it states the limits of the listener-based mode. ([Spring Modulith reference: working with application events](https://docs.spring.io/spring-modulith/reference/events.html))

---

## 7. Technologies & Tools

| Tool | Version line | Role here | Notes |
|---|---|---|---|
| Spring Boot | 4.2.x | Both applications | Keep monolith and service on one line during the project |
| Spring Modulith | 2.2.x | Boundary checks, registry, externalization | 2.2 pairs with Boot 4.2 |
| `spring-modulith-events-kafka` | 2.2.x | Sends `@Externalized` events to Kafka | JSON through Jackson 3 |
| Spring for Apache Kafka | 4.2.x | Consumers in both applications | Add `spring-boot-starter-kafka` |
| Spring Cloud Gateway | 5.1.x, train 2026.0 | Weighted strangler routes | WebMVC flavour, fits virtual threads |
| PostgreSQL logical replication | 15 or later for the options used | Copy, catch-up, reverse copy | `origin` needs a version 16 subscriber or later |
| Flyway | 12.x, managed by Boot | Migrations per module, then per service | The folder moves with the module |
| Debezium | 3.8 | Alternative copy path | Needs Kafka Connect |
| Testcontainers | 2.0.x | Intake and redelivery tests | `@ServiceConnection` wires both containers |

---

## 8. Operational Playbook

### (a) Dashboards for the project

| Signal | Source | Alert |
|---|---|---|
| Open registry rows by listener | SQL gauge on `event_publication` | More than 500 for 5 minutes |
| Orders without a Kafka message | Hourly count comparison | Any difference older than 10 minutes |
| Shadow mismatches | Query in section 4.6 | Any new mismatch category |
| Replication lag in bytes | `pg_stat_replication` | Above 64 MB for 2 minutes |
| WAL held by the slot | `pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)` on `pg_replication_slots` | Above 50 GB |
| Live group lag | Kafka exporter | More than 60 seconds of traffic |
| 5xx rate per route | Gateway metrics, tag by route id | Service route above monolith route by 0.5 points |
| Shipments per order | Reconciliation query below | Any order with none after 10 minutes |

A trace must cross Kafka for these signals to be useful in an incident. See [OTel Observability for Spring](cross_cutting/otel_observability_for_spring.md) for context propagation through message headers.

### (b) Reconciliation

Every order that is not cancelled must have one shipment. The two tables are in different databases after the cutover, so export the order ids for a time window from the shop database, load them into a temporary table on the shipping side, and list the ids with no match on `order_id`. Run it every 10 minutes for the first day, then daily until the old tables are dropped.

### (c) Cutover runbook

Before the day:

1. Rehearse in staging with a copy of production size, and record the duration of each step.
2. Freeze shipping migrations in both repositories.
3. Confirm that the checksums match for every closed day.
4. Confirm that reads have been at 100 percent on the service for 7 days.

On the day, in a low-traffic hour:

1. Stop the monolith's label worker, and wait 30 seconds for open carrier calls.
2. Run the fence. If the lock times out three times, stop and find the long transaction.
3. Wait for the catch-up check. Abort if it takes longer than 20 seconds.
4. Drop the forward subscription, and advance the `tracking_event` identity value.
5. Create the reverse publication and subscription.
6. Grant writes to `shipping_app`.
7. Start the live consumer group and the label worker.
8. Point the write route at the service.
9. Place a test order, and follow it to a label.
10. Run the reconciliation query for the last two hours.

Expected timing:

| Step | Duration | Writes blocked |
|---|---|---|
| Stop label worker, drain | 30 s | No |
| Fence | under 1 s | From here |
| Catch-up | 2 s | Yes |
| Subscriptions and identity value | 5 s | Yes |
| Grant and live consumer start | 5 s | Until the grant, for events |
| Write route rollout | 15 s | Until each gateway pod updates, for HTTP |
| Total write pause | about 28 s | |

### (d) Rollback by phase

| Phase | Action | Data effect |
|---|---|---|
| Externalize | Remove the `@Externalized` selection | None, extra messages stay in Kafka |
| Shadow | Stop the shadow listener | None |
| Ramp reads | Set the service weight to 0 | None |
| Before the grant | `GRANT` writes back to `shop_app`, set owner to `monolith` | None |
| After the grant | Reverse fence on the shipping database, wait for the reverse copy, grant to `shop_app` | None, because of reverse replication |
| After old tables are dropped | Restore from backup | Treat this as not reversible |

After a rollback that follows the grant, the monolith's listener has skipped some events. Their shipments exist, because the service created them and the reverse copy brought them back. Drain the live group to zero lag before the reverse fence, so no event is in Kafka only.

### (e) Runbook: replication stopped during the soak

- **Symptom:** the slot shows growing `wal_held`, and the subscription is disabled.
- **Diagnose:** read the subscriber's log. The usual causes are a missing column or a unique violation.
- **Mitigate:** set the read weight to 0, because the copy is now stale. Apply the missing DDL, then run `ALTER SUBSCRIPTION shipping_in ENABLE`.
- **If the slot is lost:** `wal_status` shows `lost` when the size limit was reached. Drop the subscription, truncate the copy, and start the initial copy again. That is 73 minutes of copying with no customer impact.

---

## 9. Common Pitfalls & War Stories

These scenarios use the numbers of this design.

### Scenario 1: both listeners did the work

**What happened.** The team enabled the live consumer group a day early to "warm it up", while the in-process listener was still active. In that build, the service had its own empty table and not yet the replicated copy.

**Impact.** At 4.6 orders per second for 40 minutes, about 11,000 orders got two shipments and two purchased labels.

**Cause.** The unique constraint existed on each side. It could not see across two databases.

**Fix.** The service role gets write permission only at the cutover, so an early start fails on its first insert.

### Scenario 2: the slot filled the checkout database

**What happened.** A developer added a column to `shipping.shipment` in the monolith on a Friday. The subscriber did not have the column, so the apply worker stopped. The slot kept WAL for the whole weekend.

**Impact.** At 6 MB/s the primary collected about 1 TB in 48 hours. The disk reached 95 percent, and the database that runs checkout was minutes from stopping.

**Fix.** `max_slot_wal_keep_size = 100GB`. At 6 MB/s that is about 4.6 hours of delay before PostgreSQL gives up on the slot and protects the primary. The alert fires at 50 GB. A CI rule rejects migrations under `db/migration/shipping` while the freeze flag is set.

### Scenario 3: orders that never reached Kafka

**What happened.** Kafka was unavailable for 12 minutes in the externalize phase. The externalization rows for that window failed. No resubmission job existed, because the in-process listeners had never needed one.

**Impact.** About 3,300 orders were missing from the topic. Nothing broke that day, because the monolith still created the shipments. After the cutover the same outage would have meant 3,300 orders that never shipped.

**Fix.** The resubmission job in section 4.2, the staleness limits, and the hourly comparison of orders and messages. The exit check for the phase is 7 days with equal counts, and an outage restarts the clock.

### Scenario 4: the report that nobody owned

**What happened.** Finance had a nightly query that joined `orders` and `shipment` directly in the shop database. It kept working after the cutover, because the reverse copy kept the old table fresh.

**Impact.** The query failed 30 days later, when the old tables were dropped, and the month-end report was two days late.

**Fix.** Before the drop, revoke `SELECT` on the old tables from every role for 7 days. A revoke fails in the same way as a drop, and it can be undone in a second. `pg_stat_user_tables` shows scans on the old tables as an early sign.

### Scenario 5: a quote timeout became a checkout timeout

**What happened.** The first version of the quote client had no timeout set. A slow deploy of the service held checkout threads.

**Impact.** Checkout P99 went from 300 ms to 9 seconds for 4 minutes. The extraction existed to protect checkout from shipping, and for those 4 minutes it did the opposite.

**Fix.** The 200 ms and 400 ms limits, the flat rate, and a circuit breaker. A test in CI stops the service and asserts that checkout answers in under 1 second.

---

## 10. Capacity Planning

### Compute before and after

```
Before:  monolith 6 pods x 8 vCPU             = 48 vCPU
         peak use: 20 cores shop + 12 labels  = 32 cores, 67 percent

After:   monolith 4 pods x 8 vCPU             = 32 vCPU, peak 20 cores, 63 percent
         shipping 5 pods x 4 vCPU             = 20 vCPU, peak 12 cores, 60 percent
         total                                = 52 vCPU
```

Compute grows from 48 to 52 vCPU. The extraction buys isolation, and it does not lower the bill. Say so in the design review, before someone asks for the savings.

### Connection pools

```
Shipping service:
  webhook burst   1,200 / s x 0.025 s = 30 connections
  reads           600 / s x 0.004 s   = 2.4 connections
  label worker    5 pods x 1          = 5 connections
  intake          23 / s x 0.010 s    = under 1 connection
  total about 38, so 5 pods x 12      = 60 connections in the pool, 63 percent used

Monolith after the move: 4 pods x 20 = 80 connections, with no webhook load
```

Virtual threads do not change this. They let the service accept 1,200 requests at once, and the pool still decides how many reach PostgreSQL. See [Concurrency and Context Propagation](../spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md).

### Kafka

```
Partitions for order-placed: 12
Intake time per message:     10 ms, so one thread handles 100 / s
Peak:                        23 / s, one thread is enough
Replay of 7 days:            2.8 M messages / (12 x 100 / s) = 39 minutes
```

The 12 partitions exist for replay, not for normal traffic. With one partition, a 7-day replay takes about 8 hours.

### Read ramp and how long to wait

At 5 percent the service gets 30 requests per second, so 10 minutes gives 18,000 requests. An error rate of 0.1 percent is 18 errors, and 0.5 percent is 90. That is enough to see a fivefold rise. It is not enough to see a slow leak or a daily job, so each step stays for at least one full day.

---

## 11. Interview Discussion Points

**Q: How do you decide that a module should leave the monolith at all?**
**Short:** Extract only when the module needs its own scaling, release schedule, or failure isolation, and a second deployment of the same artifact cannot provide it.

Start with the cheaper options. A second deployment of the monolith isolates CPU, and a stateless helper service moves one hot function. Neither needs a data split. Extraction is justified when the shared database is part of the problem or when a team is blocked by the monolith's release schedule. Here both hold: carrier webhook bursts take a quarter of the connection pool, and fulfilment wants to deploy on its own. Name the metric that should improve, which is checkout latency in this case, and check it afterwards.

**Q: Why does the event publication registry make this extraction easier?**
**Short:** The registry already stores each event in the business transaction, so the monolith can send it to Kafka without a new outbox table or a dual write.

One row is written per listener per event, in the same transaction as the order. Kafka externalization is one more listener, so it gets the same protection: if the order commits, the row exists, and a failed send can be retried. The gotcha is that retry is not automatic. You need a scheduled call to `FailedEventPublications.resubmit(...)` and staleness limits, or a row that failed once stays failed.

**Q: What happens if you delete the old module's event listener right after the cutover?**
**Short:** Any open registry row that names the deleted listener is stranded: Modulith logs that the listener was not found and leaves the publication failed.

The row stores the listener id, by default the full method signature. A resubmission that cannot resolve it logs an error and moves on. No exception reaches a caller. Keep the listener as an early return, let retries complete the rows, wait for zero open rows for that listener, reconcile orders against shipments, and only then delete it. The same care applies to moving the event class, because the row also stores its type name.

**Q: Why use a write fence instead of dual writes?**
**Short:** Two databases cannot commit atomically without a distributed transaction, so dual writes drift on every partial failure, while a fence keeps one writer at all times.

With dual writes you need a repair process, and you must decide which side is right for each difference. A fence costs a short pause. Here the pause is under 30 seconds on a path where carriers retry and events wait in Kafka, so no work is lost. Dual writes are reasonable when both tables are in one database and share a transaction, which was Shopify's published case.

**Q: How do you make sure the old writers have really stopped?**
**Short:** Take a SHARE lock on the tables to wait out open writers, revoke the write permission in the same transaction, and record the log position after the commit.

A feature flag is not enough, because pods read it at different times and some paths ignore it. The lock waits for transactions that have already written. The revoke covers every later one, including a cron job nobody remembered. The WAL position read after the commit is then a true upper bound: once the replica has confirmed it, the copy holds every write the monolith ever made.

**Q: Where should the new consumer group start reading at the cutover?**
**Short:** Start well before the fence time and let a unique constraint on the order id discard the repeats, because an exact offset is hard to find and easy to get wrong.

Go back at least an hour, and further if the registry holds an older open row for the shipping listener. Rows that were replicated already satisfy the constraint, so replaying them inserts nothing. Reset the offsets while the group has no members, since Kafka refuses otherwise. The general rule is to prefer an overlap with an idempotent consumer over an exact handover.

**Q: Does the order id as Kafka key mean that events for one order arrive in order?**
**Short:** No. The key keeps the order in which records were sent, and Modulith's async externalization and later retries can send them out of order.

Kafka preserves order within a partition from the moment of the send. Two externalization listeners can run at the same time, and a resubmission can be minutes late. `serialize-externalization` is a semaphore in one JVM, so several pods still interleave. Either make the consumer independent of order, as the cancelled-row approach does, or carry a version number and drop older ones. If strict order is required, read the outbox from the database log with CDC.

**Q: How do you roll back after the new service has accepted writes?**
**Short:** Replicate from the new database back to the old one from the first write, so a rollback is the same fence run in the opposite direction.

Create the reverse subscription before you grant write access to the service, with no initial copy and `origin = none`. During the soak, the monolith's tables stay current. To go back, stop the consumer at zero lag, fence the service's database, wait for the reverse copy, grant writes to the monolith, and switch the route. This works until the old tables are dropped, so that step waits for weeks.

**Q: What does shadow mode prove, and what does it miss?**
**Short:** Shadow mode proves that the service makes the same decision from the same event, but it cannot test side effects such as buying a label from a carrier.

The service computes a plan for each real order and stores it in a separate schema. A join against the replicated shipments shows every difference. It also shows missing events, which is the more dangerous failure. Side effects need a carrier sandbox and test orders. Load is only partly covered, because webhooks and label rendering are not part of the shadow path.

**Q: How do you handle a synchronous call that used to be a method call?**
**Short:** Keep the same interface, put an HTTP client behind it, and give it a short timeout, a fallback value, and a circuit breaker.

The caller now has a failure mode that it never had before. For a shipping quote, a flat rate per country is a business-approved answer, so checkout never depends on the service being up. If no fallback is acceptable, copy the data the caller needs through events, or ask whether the boundary is in the wrong place. Never make the call inside a database transaction, because a slow response then holds a connection.

**Q: The gateway sends 5 percent of reads to the service. What do you watch before you raise it?**
**Short:** Watch the error rate and latency for each route, plus replication lag, and hold each step for at least a day so that daily jobs are included.

Compare the two routes with each other and not with a fixed number, because both see the same traffic mix at the same time. At 30 requests per second, 10 minutes gives 18,000 samples, which is enough to separate 0.1 percent errors from 0.5 percent. Replication lag is specific to this phase: above 5 seconds the service returns stale shipments, and the weight should go down.

**Q: Why keep a small shipping module in the monolith after the extraction?**
**Short:** The remaining module is an adapter that turns Kafka messages into the internal events and HTTP calls into the old interface, so other modules do not change.

`orders` and `notifications` still listen for `ShipmentDispatched` as an application event. The bridge consumes the topic, removes duplicates, and publishes that event inside one transaction, so the registry covers the rest. The wire format is then known in one place. If the service changes its message, one class changes in the monolith.

---

## Related / See Also

- [Spring Modulith](../spring_modulith/spring_modulith.md): module verification, the registry schema, completion modes, and outbox starters.
- [Design an Event-Driven Microservice](design_event_driven_microservice.md): outbox, idempotent consumers, and sagas.
- [Design an API Gateway](design_api_gateway.md): the gateway that hosts the strangler routes.
- [Spring Messaging](../spring_messaging/spring_messaging.md): listener containers, error handlers, and dead-letter topics.
- [Spring Kafka](../spring_messaging/spring_kafka.md): container concurrency, retry choice, and transaction managers on the consumer side.
- [Zero-Downtime Deploys and Config](cross_cutting/zero_downtime_deploys_and_config.md): rolling deploys with schema changes.
- [Microservices Fundamentals](../../backend/microservices_fundamentals/microservices_fundamentals.md): service boundaries and data ownership.
- [Kafka Deep Dive](../../backend/kafka_deep_dive/kafka_deep_dive.md): consumer groups, offsets, and retention.
- [Building Microservices, 2nd edition](../../book/building_microservices/building_microservices.md): Newman's chapters on splitting a monolith.
