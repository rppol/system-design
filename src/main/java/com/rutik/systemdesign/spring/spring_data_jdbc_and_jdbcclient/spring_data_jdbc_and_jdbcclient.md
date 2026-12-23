# Spring Data JDBC and JdbcClient

---

## 1. Concept Overview

Spring gives you three ways to reach a relational database without JPA. All three run on the same `DataSource`, join the same `@Transactional` transaction, and throw the same `DataAccessException` hierarchy.

- **`JdbcTemplate`** and `NamedParameterJdbcTemplate`: the classic callback API over JDBC. They open and close resources, translate exceptions, and leave the SQL and the row mapping to you.
- **`JdbcClient`**: a fluent facade over those two templates, added in Spring Framework 6.1. Framework 7.0 added per-statement fetch size, row limit, and query timeout. Framework 7.1 added fluent batches.
- **Spring Data JDBC**: repositories for whole **aggregates**. It maps an object tree to tables, but it has no session, no dirty check, and no lazy load.

The versions in this page are Spring Boot 4.2, Spring Framework 7.1, and Spring Data JDBC 4.2 (artifact `spring-data-jdbc`, in the Spring Data Relational project). The starters are `spring-boot-starter-jdbc` for the two templates and `JdbcClient`, and `spring-boot-starter-data-jdbc` for repositories, which includes the first one.

This page owns the choice between these APIs and JPA. For entity states, N+1, and fetch plans in JPA, read [Spring Data JPA](../spring_data_jpa/spring_data_jpa.md). For raw JDBC, `PreparedStatement`, and driver-level batching, read [JDBC and Database Access](../../java/jdbc_and_database/jdbc_and_database.md).

---

## 2. Intuition

One-line analogy: JPA is an assistant who watches your objects and writes the changes later. Spring Data JDBC is a filing clerk who stores the whole folder when you hand it over. `JdbcClient` is a pen.

Mental model: ask who decides when SQL runs. With JPA, the persistence context decides at flush time. With Spring Data JDBC, you decide: one `save()` call means one fixed set of statements, and they run before `save()` returns. With `JdbcClient`, you also write the statement.

Why it matters: most hard JPA incidents come from SQL that nobody asked for at the place where it ran. Examples are a lazy load in a serializer, an update from a dirty check, and an N+1 loop. If SQL runs only where the code calls for it, those incidents have no mechanism.

Key insight: Spring Data JDBC does not know the previous state of an aggregate. So an update deletes all child rows and inserts them again. That one design fact explains its best property (no hidden state) and its worst cost (write amplification). It also tells you how to draw aggregate boundaries: small.

---

## 3. Core Principles

1. **SQL runs when you call for it.** There is no session, no write-behind, no first-level cache, and no lazy proxy.
2. **The aggregate is the unit of load and save.** Everything reachable from the root by object reference belongs to the aggregate. It is loaded with the root and deleted with the root.
3. **Refer to other aggregates by id.** Use `AggregateReference<Customer, Long>` or a plain id, never an object reference.
4. **New or existing is part of the entity's state.** `save()` picks INSERT or UPDATE from the `@Version` value if there is one, else from the id.
5. **`save()` returns the saved instance.** For a record or another immutable type, the returned object holds the generated id and the next version. The argument is stale.
6. **The transaction is still Spring's.** All these APIs get the connection bound to the current transaction. Propagation and rollback rules are in [Spring Transactions](../spring_transactions/spring_transactions.md).
7. **Reads and writes may use different tools.** Use a repository to change an aggregate, and `JdbcClient` for a list screen or a report.

---

## 4. Types / Architectures / Strategies

### The API ladder

| API | You write | You get | Best for |
|-----|-----------|---------|----------|
| `JdbcTemplate` | SQL with `?`, row mapping | Resource handling, exception translation, `batchUpdate`, `ConnectionCallback` | Existing code, stored procedures, driver features |
| `NamedParameterJdbcTemplate` | SQL with `:name` | The above plus named parameters and `IN` list expansion | Existing code that uses named parameters |
| `JdbcClient` | SQL with `?` or `:name` | Both of the above in one fluent API, record mapping, `optional()`, `stream()`, `batch()` | New SQL-first code |
| `SimpleJdbcInsert` / `SimpleJdbcCall` | Table or procedure name | Generated INSERT or CALL from database metadata | Stored procedures, wide inserts |
| `JdbcAggregateTemplate` | Nothing | `insert`, `update`, `save`, `upsert`, `findAll(Query, ...)` on aggregates | Client-assigned ids, upsert |
| Spring Data JDBC repository | An interface | CRUD, derived queries, `@Query`, paging, auditing, callbacks | Aggregates with invariants |
| Spring Data JPA | An interface and entity mapping | Sessions, dirty check, lazy load, cascades, caches | Rich graphs that change in many places |

`JdbcClient` delegates to the two templates. It is not a second engine, so you can mix it with old `JdbcTemplate` code in one transaction.

### Mapping relations in Spring Data JDBC

| Relation | Map it as | Table shape |
|----------|-----------|-------------|
| 1:1 owned | A reference to an entity without its own repository | Child table with a back reference to the root |
| 1:n owned, order matters | `List<Child>` | Back reference column plus a key column (`<parent>_key`) that holds the list index |
| 1:n owned, no order | `Set<Child>` | Back reference column only |
| 1:n owned, keyed | `Map<K, Child>` | Back reference column plus a key column |
| Value object | `@Embedded` | Columns in the owner's table |
| n:1 | `AggregateReference<T, ID>` | Foreign key column |
| n:m | A `Set` of small link entities, each with an `AggregateReference` | Join table owned by one side |

### How Spring Data JDBC loads an aggregate

- **Default**: one SELECT for the roots, then one SELECT per collection property per root.
- **Single Query Loading**: one SELECT with window functions for the full aggregates. You turn it on with `JdbcMappingContext.setSingleQueryLoadingEnabled(true)`. The reference documentation calls it experimental. It does not support nested collections, `AggregateReference`, embedded entities, H2, or HSQLDB, and it applies only to the `CrudRepository` find methods. When a condition fails, the default load runs.

---

## 5. Architecture Diagrams

### Which layer calls which

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    svc([Service<br/>Transactional]) --> repo(Repository<br/>ListCrudRepository)
    svc --> client(JdbcClient)
    svc --> jpa(Repository<br/>JpaRepository)
    repo --> agg(Aggregate mapping<br/>JdbcAggregateTemplate)
    agg --> named(Named parameters<br/>:name becomes ?)
    client --> named
    named --> jt(JdbcTemplate)
    jpa --> em(EntityManager<br/>session + cache)
    jt --> db@{ icon: "logos:postgresql", form: "square", label: "PostgreSQL<br/>HikariCP pool", pos: "b", h: 44 }
    em --> db

    class svc io
    class repo,client,agg train
    class jpa,em frozen
    class named,jt mathOp
```

Spring Data JDBC and `JdbcClient` end in the same `JdbcTemplate`, and both reach it through `NamedParameterJdbcTemplate`. Only the JPA path holds state between calls, in the `EntityManager`.

### What one save() of an existing aggregate runs

```mermaid
sequenceDiagram
    participant S as OrderService
    participant R as OrderRepository
    participant DB as Database

    S->>R: save(order with 2 lines, version 0)
    R->>DB: UPDATE purchase_order SET ... version = 1 WHERE id = 1 AND version = 0
    alt 0 rows updated, OptimisticLockingFailureException
        DB-->>R: 0
        R-->>S: throw the exception
    else 1 row updated
        DB-->>R: 1
        R->>DB: DELETE FROM order_line WHERE purchase_order = 1
        R->>DB: batch INSERT INTO order_line (2 rows)
        R-->>S: new instance, version 1
    end
```

The root UPDATE runs first and takes the row lock. The version check there protects the full aggregate, so child rows need no version column.

### Aggregate boundary

```mermaid
flowchart LR
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a

    subgraph A1["PurchaseOrder aggregate"]
        root(PurchaseOrder<br/>root + version) --> line(OrderLine<br/>no repository)
        root --> addr(Address<br/>Embedded)
    end
    subgraph A2["Customer aggregate"]
        cust(Customer root)
    end
    subgraph A3["Product aggregate"]
        prod(Product root)
    end
    root -.->|"id only"| cust
    line -.->|"id only"| prod

    class root train
    class line,addr base
    class cust,prod req
```

Solid arrows are object references: loaded, saved, and deleted together. Dotted arrows are ids: a different transaction may change the target.

---

## 6. How It Works: Detailed Mechanics

### 6.1 JdbcClient queries

Boot creates the `JdbcClient` bean from the auto-configured `NamedParameterJdbcTemplate`, so `spring.jdbc.template.*` settings (fetch size, max rows, query timeout) apply to it as well.

```java
public record OrderRow(long id, String customerName, BigDecimal total) {}

@Repository
class OrderQueries {

    private final JdbcClient jdbc;

    OrderQueries(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // Column customer_name maps to the record component customerName.
    Optional<OrderRow> findRow(long id) {
        return jdbc.sql("""
                select o.id, c.name as customer_name,
                       coalesce(sum(l.quantity * l.unit_price), 0) as total
                from purchase_order o
                join customer c on c.id = o.customer_id
                left join order_line l on l.purchase_order = o.id
                where o.id = :id
                group by o.id, c.name
                """)
            .param("id", id)
            .query(OrderRow.class)
            .optional();
    }

    List<Long> idsByStatus(Collection<String> statuses) {
        if (statuses.isEmpty()) {
            return List.of();              // "in ()" is a syntax error in PostgreSQL
        }
        return jdbc.sql("select id from purchase_order where status in (:statuses)")
            .param("statuses", statuses)   // expands to in (?, ?, ...)
            .query(Long.class)
            .list();
    }
}
```

The terminal methods have different contracts:

| Method | 0 rows | 1 row | 2+ rows |
|--------|--------|-------|---------|
| `single()` | `EmptyResultDataAccessException` | The value | `IncorrectResultSizeDataAccessException` |
| `optional()` | `Optional.empty()` | The value | `IncorrectResultSizeDataAccessException` |
| `list()` | Empty list | List of 1 | List of all rows |
| `stream()` | Empty stream | Lazy | Lazy, holds a connection until you close it |

`single()` and `optional()` read the full result into a list first. So add `limit` to the SQL if the query can match many rows.

One statement takes positional parameters or named parameters, never both. A mix throws `IllegalStateException`.

### 6.2 Large results

```java
@Transactional(readOnly = true)
public void export(Writer out) {
    try (Stream<OrderRow> rows = jdbc.sql("select id, customer_name, total from order_report order by id")
            .withFetchSize(500)              // this statement only, Framework 7.0+
            .withQueryTimeout(120)           // seconds
            .query(OrderRow.class)
            .stream()) {
        rows.forEach(row -> write(out, row));
    }   // close() releases the ResultSet and the statement
}
```

The PostgreSQL driver uses a cursor only when autocommit is off. So the transaction is a condition for real streaming: without it the driver reads all rows into memory and ignores the fetch size.

### 6.3 Batches

```java
int[] counts = jdbc.sql("""
        insert into order_line (purchase_order, purchase_order_key, sku, quantity, unit_price)
        values (:orderId, :position, :sku, :quantity, :unitPrice)
        """)
    .batch()                 // Framework 7.1+
    .entries(lines)          // one record per row, matched by component name
    .update();
```

`batch()` collects all entries and sends them as one JDBC batch, so split a very large input into chunks yourself. `NamedParameterJdbcTemplate.batchUpdate` does the same thing in older code. For PostgreSQL, add `reWriteBatchedInserts=true` to the JDBC URL. The driver then folds the batch into multi-row inserts. The Java page has [the numbers for batch against single inserts](../../java/jdbc_and_database/jdbc_and_database.md).

### 6.4 An aggregate in Spring Data JDBC

```java
public enum OrderStatus { OPEN, PAID, SHIPPED }

@Table("purchase_order")
public record PurchaseOrder(
        @Id Long id,
        AggregateReference<Customer, Long> customerId,   // column customer_id, no join
        OrderStatus status,
        List<OrderLine> lines,                           // table order_line
        @Version Long version) {

    public static PurchaseOrder open(long customerId, List<OrderLine> lines) {
        if (lines.isEmpty()) {
            throw new IllegalArgumentException("an order needs one line or more");
        }
        return new PurchaseOrder(null, AggregateReference.to(customerId),
                OrderStatus.OPEN, List.copyOf(lines), null);
    }

    public PurchaseOrder pay() {
        if (status != OrderStatus.OPEN) {
            throw new IllegalStateException("cannot pay an order in state " + status);
        }
        return new PurchaseOrder(id, customerId, OrderStatus.PAID, lines, version);
    }
}

public record OrderLine(String sku, int quantity, BigDecimal unitPrice) {}   // no id, no repository

interface OrderRepository extends ListCrudRepository<PurchaseOrder, Long> {
    List<PurchaseOrder> findByStatus(OrderStatus status);
}
```

```sql
create table purchase_order (
    id          bigint generated by default as identity primary key,
    customer_id bigint not null references customer(id),
    status      varchar(20) not null,
    version     bigint not null
);
create table order_line (
    purchase_order     bigint not null references purchase_order(id),  -- back reference
    purchase_order_key int not null,                                   -- List index
    sku                varchar(40) not null,
    quantity           int not null,
    unit_price         numeric(19,4) not null,
    primary key (purchase_order, purchase_order_key)
);
```

`OrderLine` has no back reference field and no id. Its identity is its position in the root. The default column names come from the parent's table name. Override them with `@MappedCollection(idColumn = "...", keyColumn = "...")`.

This is the SQL log for `save()` of a new order with two lines, then `save()` after `pay()`. The run used Boot 4.2.1 with H2, and the quotes are removed here:

```
save(new)      INSERT INTO purchase_order (customer_id, status, version) VALUES (?, ?, ?)
               batch INSERT INTO order_line (...) VALUES (?, ?, ?, ?, ?)
save(existing) UPDATE purchase_order SET status = ?, version = ?, customer_id = ?
                 WHERE id = ? AND version = ?
               DELETE FROM order_line WHERE purchase_order = ?
               batch INSERT INTO order_line (...) VALUES (?, ?, ?, ?, ?)
deleteById     SELECT id FROM purchase_order WHERE id = ? FOR UPDATE
               DELETE FROM order_line WHERE purchase_order = ?
               DELETE FROM purchase_order WHERE id = ?
```

`pay()` changed one column of one row. The save still wrote each root column and replaced both lines.

### 6.5 BROKEN -> FIX: a save() that writes nothing

```java
// BROKEN: the id is assigned by the client and there is no @Version.
public record Coupon(@Id String code, int percent) {}

interface CouponRepository extends ListCrudRepository<Coupon, String> {}

couponRepository.save(new Coupon("X10", 10));
couponRepository.count();     // 0. No exception.
```

The id is not null, so Spring Data JDBC decides that the coupon exists. It runs `UPDATE coupon SET percent = ? WHERE code = ?`, which matches zero rows. Without a version column it does not treat that as an error. The call returns the coupon, and the table stays empty.

```java
// FIX 1: a version column. null means new, so save() runs an INSERT.
public record Coupon(@Id String code, int percent, @Version Long version) {}
couponRepository.save(new Coupon("X10", 10, null));

// FIX 2: say what you mean. insert() skips the is-new check.
jdbcAggregateTemplate.insert(new Coupon("X10", 10));

// FIX 3: insert or update in one statement (Spring Data JDBC 4.1+).
jdbcAggregateTemplate.upsert(new Coupon("X10", 15));
```

`upsert` uses `INSERT ... ON CONFLICT` or `MERGE`, as the dialect permits. It does not support optimistic locking. Prefer fix 1 for an aggregate that users edit, and fix 3 for an import job. An entity can also implement `Persistable<ID>` and answer `isNew()` itself.

### 6.6 BROKEN -> FIX: an aggregate that is too large

```java
// BROKEN: a customer owns every order it ever placed.
public record Customer(@Id Long id, String email, Set<PurchaseOrder> orders, @Version Long version) {}

// Change one email address:
customerRepository.save(customer.withEmail("new@example.com"));
```

For a customer with 4,000 orders and 5 lines each, that save deletes and inserts 24,000 child rows to change one column. The load before it runs 1 query for the orders and then 4,000 queries for their lines.

```java
// FIX: orders are their own aggregate and point back by id.
public record Customer(@Id Long id, String email, @Version Long version) {}
// PurchaseOrder keeps AggregateReference<Customer, Long> customerId, as in 6.4.

interface OrderRepository extends ListCrudRepository<PurchaseOrder, Long> {
    // Single column change with no aggregate load. Runs no callbacks and no version check
    // unless the SQL has them.
    @Modifying
    @Query("""
           update purchase_order set status = 'SHIPPED', version = version + 1
           where id = :id and status = 'PAID'
           """)
    boolean markShipped(long id);
}
```

The test for the boundary: put two things in one aggregate only if a rule must hold for both in the same transaction. "The total equals the sum of the lines" is such a rule. "A customer has orders" is not.

### 6.7 Queries in repositories

- **Derived queries** work on simple properties of the root. They cannot join, so `findByLinesSku` is not possible.
- **`@Query`** takes SQL, not JPQL, with named parameters only. It accepts no `Pageable`, `Sort`, or `Limit` parameter, because the framework does not rewrite your SQL.
- Each root that a query returns still loads its collections. For a list screen, return a record from `JdbcClient` or a DTO projection.
- `@Lock(LockMode.PESSIMISTIC_WRITE)` works on derived queries only. On `@Query` it is ignored with a warning, so write `for update` in the SQL.
- A repository query method that loads an aggregate runs more than one statement. The inherited CRUD methods are transactional, but your own query methods are not. Put `@Transactional(readOnly = true)` on the interface or on the service, or each statement can take a different connection.

### 6.8 JPA and JdbcClient in one transaction

`JpaTransactionManager` exposes its JDBC connection to Spring's JDBC code for the same `DataSource`. So `JdbcClient` joins the JPA transaction. The persistence context does not know about it, and two gaps follow.

```java
// BROKEN: Hibernate has not sent the change yet, so the SQL reads the old total.
@Transactional
public BigDecimal closeInvoice(long id) {
    Invoice invoice = invoiceRepository.findById(id).orElseThrow();
    invoice.addLine(new InvoiceLine("SHIPPING", new BigDecimal("4.90")));
    return jdbc.sql("select sum(amount) from invoice_line where invoice_id = :id")
        .param("id", id).query(BigDecimal.class).single();
}

// FIX: flush before raw SQL reads, and clear after raw SQL writes.
@Transactional
public BigDecimal closeInvoice(long id) {
    Invoice invoice = invoiceRepository.findById(id).orElseThrow();
    invoice.addLine(new InvoiceLine("SHIPPING", new BigDecimal("4.90")));
    entityManager.flush();
    return jdbc.sql("select sum(amount) from invoice_line where invoice_id = :id")
        .param("id", id).query(BigDecimal.class).single();
}
```

Hibernate flushes before its own queries that touch changed tables. It cannot see a statement that goes around it.

### 6.9 Exceptions

All these APIs translate `SQLException` to `DataAccessException` subclasses, so a service can catch `DuplicateKeyException` and stay independent of the driver.

```java
try {
    jdbc.sql("insert into idempotency_key (key, created_at) values (:key, now())")
        .param("key", key).update();
} catch (DuplicateKeyException e) {
    throw new DuplicateRequestException(key, e);
}
```

In PostgreSQL a failed statement aborts the transaction. Later statements in it fail until a rollback, so do not catch the exception and continue. Use `insert ... on conflict do nothing` and read the update count if a duplicate is a normal case.

### 6.10 Configuration and tests

```yaml
spring:
  jdbc:
    template:
      query-timeout: 5s       # applies to JdbcTemplate and JdbcClient
  data:
    jdbc:
      dialect: postgresql     # skips the startup connection for dialect detection
logging:
  level:
    org.springframework.jdbc.core.JdbcTemplate: debug   # prints each statement
```

```java
@DataJdbcTest                                    // repositories, JdbcClient, transactions, rollback
@Import(TestcontainersConfig.class)              // a @ServiceConnection PostgreSQL container
class OrderRepositoryTest {

    @Autowired OrderRepository orders;
    @Autowired JdbcClient jdbc;

    @Test
    void savingAgainReplacesTheLines() {
        PurchaseOrder saved = orders.save(PurchaseOrder.open(7, twoLines()));
        orders.save(saved.pay());

        int lines = jdbc.sql("select count(*) from order_line where purchase_order = :id")
            .param("id", saved.id()).query(Integer.class).single();
        assertThat(lines).isEqualTo(2);
    }
}
```

No flush or clear is necessary in this test. `save()` ran the SQL, and there is no cache between the two calls. Container setup is in [Testcontainers and Test Strategy](../case_studies/cross_cutting/testcontainers_and_test_strategy.md).

---

## 7. Real-World Examples

**Spring's own projects use the template layer for their tables.** The Spring Batch job repository (`JdbcJobInstanceDao`), the Spring Session JDBC store (`JdbcIndexedSessionRepository`), and the Spring Modulith JDBC event publication registry (`JdbcEventPublicationRepositoryV2`) all run hand-written SQL on `JdbcOperations`. The tables are small and fixed, and the write paths are hot, so an ORM would add a dependency for no gain. See [Spring Batch](../spring_batch/spring_batch.md), [Spring Session](../spring_session/spring_session.md), and [Spring Modulith](../spring_modulith/spring_modulith.md).

**ShedLock** takes its lock through `JdbcTemplateLockProvider` with an INSERT or a conditional UPDATE. An update count above zero means that the lock is yours. That pattern (one statement, read the count) suits `JdbcClient.update()` and is awkward with an entity.

**Order service, command and query split.** Commands load `PurchaseOrder`, call a method on it, and save it. The order history page reads flat rows with `JdbcClient` and keyset pagination. The two sides share tables but not classes.

**Module data after an extraction.** When a team cuts a module out of a monolith, ids between aggregates survive the split, and object references do not. [Extracting a service from a Modulith](../case_studies/design_modulith_to_microservices_extraction.md) shows the data split.

---

## 8. Tradeoffs

### JPA, Spring Data JDBC, and JdbcClient

| Dimension | Spring Data JPA | Spring Data JDBC | JdbcClient |
|-----------|-----------------|------------------|------------|
| When SQL runs | At flush, commit, or lazy access | Inside the repository call | Inside the terminal method |
| Change one field of the root | UPDATE of the root row | UPDATE of the root plus replace all children | One UPDATE that you write |
| Change one of 200 children | 1 UPDATE | 1 UPDATE, 1 DELETE, 1 batch of 200 INSERTs | One UPDATE that you write |
| Load 50 roots with a collection | 1 to 51 queries, depends on the fetch plan | 51 queries by default | One join, you map the rows |
| Identity | One instance per row per session | New instance per load | None |
| Immutable records as entities | Not supported (`@Embeddable` records only) | Supported | Supported for rows |
| Memory per transaction | Entity plus a loaded-state copy | The objects | The rows |
| Lazy load errors | Possible | Not possible | Not possible |
| Compile-time SQL check | No | No | No |
| Learning cost | High | Medium: aggregate design | Low: SQL |

### JdbcTemplate against JdbcClient

| Question | JdbcTemplate | JdbcClient |
|----------|--------------|------------|
| Named and positional parameters | Two classes | One API |
| No row found | `queryForObject` throws | `optional()` |
| Record mapping | `new DataClassRowMapper<>(X.class)` | `query(X.class)` |
| Stored procedures | `call`, `SimpleJdbcCall` | Not supported |
| Several statements on one connection | `ConnectionCallback` | Use a transaction |

---

## 9. When to Use / When NOT to Use

### Use Spring Data JDBC when
- Aggregates are small: one root and at most some tens of child rows.
- You want invariants in the domain class and immutable records.
- The team loses time to lazy loads, flush order, or detached entities.
- A module owns its tables and refers to other modules by id.

### Use JdbcClient when
- The query is a report, a list page, or a search.
- One statement does the job: a conditional update, a counter, a queue poll with `for update skip locked`.
- You need database features such as window functions, CTEs, or `returning`.

### Stay on JPA when
- One use case changes many entities in a deep graph, and a dirty check saves real code.
- Large child collections change one element at a time.
- You need a second-level cache, inheritance mapping, or entity graphs.
- The code works and the team knows Hibernate. A rewrite for taste is not a good reason.

### When to drop JPA
Drop it for one module at a time, and only when one or more of these are true:
- More than half of the queries in the module are native SQL or DTO projections already.
- Incidents name the same causes again: N+1, `LazyInitializationException`, an unexpected flush.
- Entities are used as plain carriers: load, copy to a DTO, discard.

Do not start with the writes. Move the read side to `JdbcClient` first, which gives most of the gain and leaves the mapping in place.

### Do NOT
- Do not map one table as a JPA entity and as a Spring Data JDBC aggregate with writes on both sides.
- Do not use Spring Data JDBC for bulk loads. Use `batch()`, `COPY`, or [Spring Batch](../spring_batch/spring_batch.md).

---

## 10. Common Pitfalls

### Pitfall 1: use of the argument after save()

```java
// BROKEN: the record is immutable. "order" still has id = null and version = null.
orderRepository.save(order);
events.publishEvent(new OrderPlaced(order.id()));     // null id

// FIX
PurchaseOrder saved = orderRepository.save(order);
events.publishEvent(new OrderPlaced(saved.id()));
```

A second `save(order)` in the same method is worse. It inserts a duplicate order, because the argument still looks new.

### Pitfall 2: child ids used as public keys

A team gave `OrderLine` an identity column and stored that id in a shipment table. Each save of an order deleted and inserted its lines, so each line got a new id. The shipment rows pointed at ids that no longer existed. Where a foreign key was in place, the save failed instead. Nothing outside the aggregate may refer to a non-root row. If something must, the child is a root.

### Pitfall 3: @Column names are quoted

`@Column("customer_id")` produces the quoted identifier `"customer_id"`. PostgreSQL stores unquoted names in lower case, so it matches. H2 and Oracle store them in upper case, so the same mapping fails there with `Column "customer_id" not found`. This shows up as a test suite on H2 that fails while production works. Leave the name to the naming strategy, or test on the real database.

### Pitfall 4: no transaction around a loop

```java
// BROKEN: each save commits alone. A failure at order 500 leaves 499 orders changed.
public void closeAll(List<PurchaseOrder> orders) {
    orders.forEach(o -> orderRepository.save(o.pay()));
}
```

Add `@Transactional` to the service method. The CRUD methods are transactional one by one, which hides the gap in tests with one order.

### Pitfall 5: stream() without close

A `JdbcClient` stream holds its connection until `close()`. A controller that returned the stream to the serializer kept one connection per request. HikariCP's default pool has 10 connections, so the tenth open stream stopped the service. Use try-with-resources, and finish the work inside the transaction.

### Pitfall 6: findAll() on a repository

`findAll()` loads each root and then runs one query per collection per root. A table with 20,000 orders gives 20,001 queries. There is no lazy collection to save you. Page the roots, or write the join with `JdbcClient`.

### Pitfall 7: two Spring Data modules on the classpath

With JPA and JDBC both present, Spring Data uses strict assignment. A repository belongs to JDBC only if its entity has the Spring Data `@Table` annotation. An entity without an annotation gets no repository bean. Put `@Table` on each JDBC aggregate, and give each module its own base package in `@EnableJdbcRepositories` and `@EnableJpaRepositories`.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| `spring-boot-starter-jdbc` | HikariCP, `JdbcTemplate`, `JdbcClient`, transaction manager |
| `spring-boot-starter-data-jdbc` | Spring Data JDBC repositories on top of the JDBC starter |
| `JdbcAggregateTemplate` | `insert`, `update`, `upsert`, and `Query` based reads for aggregates |
| `@DataJdbcTest` / `@JdbcTest` | Test slices for repositories and for plain JDBC code |
| Flyway / Liquibase | Own the schema. Spring Data JDBC does not create tables at startup |
| jOOQ | Typed SQL DSL generated from the schema, for compile-time checks |
| Testcontainers | Real database in tests, which removes dialect and quoting surprises |
| HikariCP 7.1 | Connection pool, managed by Boot 4.2 |

---

## 12. Interview Questions with Answers

**Q: What does Spring Data JDBC do to child rows when you save an existing aggregate?**
**Short:** It updates the root, deletes all child rows, and inserts them again, because it does not know which children changed.
Spring Data JDBC keeps no copy of the loaded state, so it cannot compute a difference. A `save()` of an existing order with 200 lines runs one UPDATE for the root, one DELETE for `order_line`, and one batch of 200 INSERTs. This happens even if only the status changed. The result is correct but costly for large collections. Keep aggregates small, and use a `@Modifying @Query` or `JdbcClient` for a hot single-column change.

**Q: How do you choose between Spring Data JPA, Spring Data JDBC, and JdbcClient?**
**Short:** Use JPA for deep graphs with many scattered changes, Spring Data JDBC for small aggregates with invariants, and JdbcClient for reads and single statements.
JPA pays off when a dirty check and lazy loads remove code, for example when one use case edits many related entities. Spring Data JDBC fits when an aggregate is loaded, changed through its root, and saved in one place. `JdbcClient` fits list pages, reports, and conditional updates where you want to control the SQL. The three share the transaction and the pool, so one service can use a repository for commands and `JdbcClient` for queries. Decide per module, not per company.

**Q: Why can save() on a Spring Data JDBC repository return normally and write nothing?**
**Short:** An entity with a client-assigned id and no version looks existing, so save() runs an UPDATE that matches zero rows and raises no error.
The is-new check reads the `@Version` property if there is one, else the id. A non-null id such as a coupon code means "exists". The UPDATE then affects zero rows, and without a version column the framework does not check the count. Add a `@Version` property, call `JdbcAggregateTemplate.insert()`, use `upsert()` (4.1+), or implement `Persistable`. Always cover the first insert of such an entity with a test that reads the row back.

**Q: What is an aggregate in Spring Data JDBC, and how do you find its boundary?**
**Short:** It is the root plus every entity reachable by object reference, and the boundary should enclose only data whose rules must hold in one transaction.
Everything inside is loaded, saved, and deleted with the root, and only the root has a repository. The boundary test is the invariant: an order total and its lines must agree at commit, so they belong together. A customer and its orders have no such rule, so the order stores the customer id. If two users often edit different parts of one aggregate and get version conflicts, it is too large.

**Q: Why does Spring Data JDBC have no lazy loading, and what replaces it?**
**Short:** There is no session to load from later, so an aggregate is always complete, and small aggregates plus separate read queries replace lazy loading.
A lazy proxy needs an open session behind the object, and that is the state Spring Data JDBC leaves out. So a `LazyInitializationException` is not possible, and a getter never runs SQL. The price is that you load all children even if you need one root column. The replacement is design: refer to other aggregates by id, and read list screens with a DTO query through `JdbcClient`.

**Q: What does JdbcClient add over JdbcTemplate?**
**Short:** One fluent API for positional and named parameters, direct mapping to records, optional() for zero-or-one results, streams, and batches.
It delegates to `JdbcTemplate` and `NamedParameterJdbcTemplate`, so the transaction, exception, and pool behavior are the same. `query(OrderRow.class)` maps `customer_name` to `customerName` without a mapper class. Framework 7.0 added `withFetchSize`, `withMaxRows`, and `withQueryTimeout` per statement, and 7.1 added `batch()`. Stored procedures and connection callbacks still need the older classes. Use `JdbcClient` in new code and leave working `JdbcTemplate` code alone.

**Q: What is the difference between single(), optional(), and list() in JdbcClient?**
**Short:** single() requires exactly one row, optional() accepts zero or one, and both throw IncorrectResultSizeDataAccessException on two or more rows.
`single()` throws `EmptyResultDataAccessException` for zero rows, which is a common cause of a 500 where a 404 was correct. Both methods read the full result into a list before the check, so an unbounded query costs memory even if it then fails. `list()` never throws for the row count. Use `optional()` for lookups by a unique key, and put `limit 1` in the SQL when "any one row" is what you mean.

**Q: How does optimistic locking work in Spring Data JDBC?**
**Short:** A @Version property on the root adds "and version = ?" to the root UPDATE, and zero updated rows raise OptimisticLockingFailureException.
The version covers the full aggregate, because all changes go through the root and the root UPDATE runs before the child statements. So a change to one line also raises the version, and child tables need no version column. The version also answers the is-new question: null means insert. Deletes with an entity argument check the version too. An `upsert()` does not support it, so do not use `upsert()` for data that users edit concurrently.

**Q: How do you model a many-to-one or many-to-many relation in Spring Data JDBC?**
**Short:** Store an id: AggregateReference for many-to-one, and a collection of small link entities that each hold an AggregateReference for many-to-many.
Both relations cross an aggregate boundary by definition, since the target is shared. `AggregateReference<Customer, Long>` maps to one foreign key column and records the target type for the reader. For many-to-many, pick the side that owns the links, such as an `Article` with a `Set<ArticleTag>`, and the join table belongs to that aggregate. To show the target's data, join in a `JdbcClient` query or load by a set of ids with `findAllById`.

**Q: Does Spring Data JDBC have an N+1 problem?**
**Short:** Yes: the default load runs one query for the roots and one more per collection per root, and it cannot be switched off with a fetch plan.
`findAll()` over 50 orders with lines runs 51 queries. In JPA you would fix this with a join fetch or an entity graph, and neither exists here. Single Query Loading can load supported aggregates in one statement, but it is experimental and excludes nested collections and `AggregateReference`. The usual fix is to page the roots to a small number, or to skip aggregates for list reads and write one join with `JdbcClient`.

**Q: What happens when JdbcClient reads data that JPA changed in the same transaction?**
**Short:** It can read the old rows, because Hibernate delays its SQL until a flush and cannot see a query that bypasses it.
Both use the same connection when `JpaTransactionManager` manages the transaction, so isolation is not the problem. The change is still only in the persistence context. Call `entityManager.flush()` before the raw read. In the other direction, a raw UPDATE leaves loaded entities stale, so call `clear()` or `refresh()` before you use them again. If a service needs this often, move the full use case to one of the two APIs.

**Q: Do JdbcTemplate, JdbcClient, and Spring Data JDBC take part in @Transactional?**
**Short:** Yes, all three get the connection bound to the current transaction, so one @Transactional method can mix them and commits once.
They obtain connections through Spring's `DataSourceUtils`, which returns the connection that the transaction manager bound to the thread. Boot configures a `JdbcTransactionManager` when there is no JPA. Without a transaction, each statement takes a connection from the pool and commits alone. The connection is bound to a thread, so work that you hand to another thread leaves the transaction. See [Spring Concurrency and Context Propagation](../spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md).

**Q: When should a team drop JPA from a service?**
**Short:** When most queries are already native SQL or DTOs, entities are only carriers, and incidents repeat N+1 or lazy-load causes, one module at a time.
Those signs mean the team pays for the persistence context but does not use it. Start with the read side: replace projections and native queries with `JdbcClient`, and keep the entities for writes. Then move one bounded aggregate to Spring Data JDBC and compare its statement count. Stop if the remaining writes need deep graphs, since JPA is good at that. A full rewrite with no incident behind it seldom pays for the regression risk.

**Q: How do you insert 100,000 rows with Spring without JPA?**
**Short:** Use JdbcClient batch() in chunks of about 1,000 rows, or COPY for the largest loads, and let the driver rewrite the batch.
`batch().entries(chunk).update()` sends one JDBC batch per chunk. On PostgreSQL, `reWriteBatchedInserts=true` folds a batch into multi-row INSERTs and removes most round trips. Do not pass all rows in one batch, because the entries sit in memory until the call. Commit per chunk if a restart must continue where it stopped. For a job with restart, skip, and metrics needs, use Spring Batch instead of a loop.

**Q: Why should a repository query method in Spring Data JDBC be transactional even for reads?**
**Short:** One query method can run several SELECTs to fill the collections, and without a transaction they can use different connections and see different data.
The inherited CRUD methods carry `@Transactional(readOnly = true)`, but methods that you declare do not. The reference documentation warns that the extra connections can strain the pool and even deadlock when methods hold one connection and ask for another. Put `@Transactional(readOnly = true)` on the repository interface and override it on `@Modifying` methods. At READ COMMITTED each statement still sees its own snapshot, so use REPEATABLE READ if the root and children must agree exactly.

**Q: What are the limits of derived queries and @Query in Spring Data JDBC?**
**Short:** Derived queries reach only root properties without joins, and @Query takes plain SQL with named parameters but no Pageable, Sort, or Limit.
`findByStatusOrderByIdDesc` works, and a condition on a child table does not. In `@Query` you write `limit :size` yourself, since the framework does not rewrite the string. The SELECT must return the columns that the entity constructor needs, and collections still load with extra queries. A `@Modifying` query runs no callbacks, no auditing, and no version check. When these limits hurt, the query usually belongs in a `JdbcClient` class.

**Q: Can Java records be Spring Data JDBC entities, and what is the trap?**
**Short:** Yes, records work as aggregates, but save() returns a new instance with the id and version, and code that keeps the old instance saves it twice.
Spring Data builds a new record when it sets a generated id or the next version. If the code ignores the return value, a later `save()` of the old instance inserts a duplicate or fails the version check. JPA entities cannot be records, because Hibernate needs a no-argument constructor and mutable state for proxies. Make it a habit: `order = repository.save(order.pay())`.

**Q: How do you generate the primary key in Spring Data JDBC when it is not an identity column?**
**Short:** Use @Sequence for a database sequence, or set the id in a BeforeConvertCallback, which runs after the is-new decision and before the SQL is built.
With an identity column, the driver returns the key and Spring Data sets it. `@Sequence(sequence = "order_seq")` on the id reads the sequence where the dialect supports one. For UUIDs, a `BeforeConvertCallback<PurchaseOrder>` returns a copy with the id. The new-or-existing decision is already made at that point, so the insert is correct. Do not do this in `BeforeSaveCallback`, because the SQL plan is fixed by then.

**Q: What does jdbcAggregateTemplate.upsert() do, and when is it the wrong tool?**
**Short:** It writes the root with one native upsert and then replaces the children, and it is wrong where concurrent edits must be detected.
Spring Data JDBC 4.1 added it for PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, DB2, H2, and HSQLDB. The entity must have an id. It fits imports and projections, where the last write wins and a retry must be harmless. It does not support optimistic locking, so it can overwrite a user's change without notice. Child rows are still deleted and inserted, so it is not a cheap patch for a large aggregate.

**Q: How do you test Spring Data JDBC repositories, and why is it simpler than JPA?**
**Short:** Use @DataJdbcTest with a Testcontainers database, and assert directly, because there is no first-level cache that hides missing SQL.
In a JPA test you must flush and clear, or a read can return the cached instance and the test proves nothing. Here `save()` has run its SQL when it returns, and the next `findById()` reads the tables. Run on the production database type: H2 differs in identifier case, locking, and upsert syntax. To protect the statement count, log `JdbcTemplate` at debug or wrap the `DataSource` with a counting proxy.

---

## 13. Best Practices

1. **Name the aggregate root and its invariant first.** Write the mapping second.
2. **Put `@Version` on each root.** It gives optimistic locking and a correct is-new check for assigned ids.
3. **Assign the result of `save()`.** Treat the argument as used up.
4. **Refer to other aggregates by id** with `AggregateReference`.
5. **Read lists with `JdbcClient` and a record per screen.** Do not load aggregates to fill a table.
6. **Use named parameters** when a statement has more than two.
7. **Guard empty collections** before an `in (:ids)` clause.
8. **Make repository query methods transactional** with `readOnly = true` at the interface.
9. **Set `spring.jdbc.template.query-timeout`.** The default is the driver's, which is often no limit.
10. **Close each `stream()`** in try-with-resources, inside a transaction.
11. **Chunk batches** and turn on the driver's batch rewrite.
12. **Own the schema with [Flyway or Liquibase](../database_migrations/database_migrations.md).**
13. **Move off JPA by module, reads first.** Measure the statement count before and after.

---

## 14. Case Study

### Problem: checkout service with an unpredictable statement count

A checkout service on Boot 4.2 and PostgreSQL has 38 JPA entities. The numbers here are a worked example, not a published benchmark. An audit of one busy endpoint, `POST /orders/{id}/pay`, finds 64 statements per request:

| Source | Statements |
|--------|-----------|
| Load the order | 1 |
| Lazy load of 12 lines, then the product of each line | 1 + 12 |
| Customer, address, and loyalty account through eager `@ManyToOne` | 3 |
| JSON serialization that touches lazy associations | 45 |
| Dirty check updates at commit | 2 |

The team could fix each fetch plan. The deeper cause is that the entity graph has no boundary, so each new feature adds a path from the order to the rest of the model.

### Decision

| Part | Before | After | Reason |
|------|--------|-------|--------|
| Order commands | JPA entity graph | Spring Data JDBC aggregate | Small (12 lines on average), with a real invariant |
| Order history and search | JPQL plus projections | `JdbcClient` with keyset pagination | Pure reads |
| Catalog administration | JPA | JPA | Deep graph with edits in many places |
| Stock decrement | Pessimistic lock on an entity | `JdbcClient` conditional update | One statement is enough |

### Implementation

```java
@Service
class PaymentService {

    private final OrderRepository orders;
    private final JdbcClient jdbc;

    PaymentService(OrderRepository orders, JdbcClient jdbc) {
        this.orders = orders;
        this.jdbc = jdbc;
    }

    @Transactional
    public PurchaseOrder pay(long orderId) {
        PurchaseOrder order = orders.findById(orderId)
            .orElseThrow(() -> new OrderNotFoundException(orderId));

        // Fixed order of row locks: two orders with the same products cannot deadlock.
        order.lines().stream()
            .sorted(Comparator.comparing(OrderLine::sku))
            .forEach(this::reserve);

        return orders.save(order.pay());
    }

    private void reserve(OrderLine line) {
        int updated = jdbc.sql("""
                update stock set available = available - :quantity
                where sku = :sku and available >= :quantity
                """)
            .paramSource(line)          // binds :sku and :quantity from the record
            .update();
        if (updated == 0) {
            throw new OutOfStockException(line.sku());
        }
    }
}
```

The update count replaces a read, a lock, and a check in Java. The database evaluates `available >= :quantity` under the row lock, so two buyers cannot take the last item.

### Statement count after the change

For an order with 12 lines, count the statements in the code above:

```
findById            2     root + lines
reserve            12     one conditional update per line
save                3     root UPDATE, lines DELETE, one batch INSERT
                   --
total              17     and the same on each request with 12 lines
```

17 is not the lowest possible number. It is a number that a reader can derive from the source, and that a serializer cannot change. The 12 updates can become one `batch()` call. Then the code must check each element of the returned `int[]` for zero.

### Migration order

1. Move the read endpoints to `JdbcClient`. No schema change, and each endpoint can go back alone.
2. Write the `PurchaseOrder` aggregate beside the JPA entity. Compare both reads for the same ids in a shadow test.
3. Switch the commands in one release. From that release, no code writes `purchase_order` through JPA.
4. Delete the JPA entity, or leave a read-only one if other entities still refer to it.

Step 3 needs an expand-contract schema change if the old table has no `version` column. See [Zero-Downtime Deploys and Config](../case_studies/cross_cutting/zero_downtime_deploys_and_config.md).

### Discussion points

- **What if orders grow to 2,000 lines?** The replace-all save becomes the main cost. Make a line edit a direct `JdbcClient` statement that also raises the root version, or move that use case back to JPA.
- **Why not `JdbcClient` for everything?** You would write the insert, the replace, and the version check by hand for each aggregate. That code is what Spring Data JDBC is.
- **What about Boot upgrades?** Spring Data JDBC and the templates have no Hibernate version to migrate. [Upgrading a fleet to Boot 4](../case_studies/design_boot4_fleet_upgrade.md) covers the services that keep JPA.

---

## Related / See Also

- [Spring Data JPA](../spring_data_jpa/spring_data_jpa.md): entity states, fetch plans, and N+1 fixes
- [Spring Transactions](../spring_transactions/spring_transactions.md): propagation, isolation, and rollback rules
- [Spring Concurrency and Context Propagation](../spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md): what happens to the pool under virtual threads
- [Database Migrations](../database_migrations/database_migrations.md): schema ownership
- [Spring Modulith](../spring_modulith/spring_modulith.md): module boundaries that match aggregate boundaries
- [JDBC and Database Access (Java)](../../java/jdbc_and_database/jdbc_and_database.md): raw JDBC, streaming, and batches
- [SQL Query Optimization (Database)](../../database/sql_query_optimization/sql_query_optimization.md): plans and keyset pagination
