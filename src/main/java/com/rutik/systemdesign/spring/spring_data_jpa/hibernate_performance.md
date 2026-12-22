# Hibernate Performance

Version baseline: Spring Boot 4.2.1, Spring Framework 7.1.1, Hibernate ORM 7.4.18.Final, HikariCP 7.1.0, JDK 25. Property names and defaults come from those sources.

Lab runs: every count and time marked "lab run" was printed by a Boot 4.2.1 application on one laptop with in-memory H2 2.5.252. `datasource-proxy` 1.11.2 counted the JDBC executions. H2 runs inside the JVM, so there is no network round trip. Read the counts as portable and the milliseconds as a comparison between rows of the same table. A remote database makes each extra execution more expensive.

---

## 1. Concept Overview

[Spring Data JPA](spring_data_jpa.md) covers repositories, fetch plans, and the N+1 problem. This page covers five costs that remain after the fetch plans are correct:

- JDBC batching, which is off until you set a size, and which some mappings disable without a message
- the persistence context, which makes each flush slower as it grows
- the second-level cache and its invalidation rules
- `open-in-view`, which can hold a pooled connection for the full request
- statement counting in tests, which stops these problems from coming back

Hibernate reports none of them as an error. The code returns correct data and sends too many statements, or holds a connection for too long.

---

## 2. Intuition

**One-line analogy:** the persistence context is a shopping basket that Hibernate checks item by item each time you ask a question at the counter. An empty basket costs nothing to check. A basket with 16,000 items makes each question slow.

**Mental model:** Hibernate queues your changes and turns them into SQL at flush time. Batching groups equal statements from that queue. Anything that forces a statement to run early, or that makes two statements different, breaks the group.

**Why it matters:** in the lab, one property and one ID strategy changed 1,000 inserts from 1,000 JDBC executions to 41.

**Key insight:** count executions, not lines of code. `save()` in a loop can produce 20 executions or 2,000, and only the mapping and the configuration decide which.

---

## 3. Core Principles

1. **Batching needs an explicit size.** Set `hibernate.jdbc.batch_size`. Without it Hibernate sends one execution for each row.
2. **A batch holds one SQL string.** A different table, a different column list, or an early query ends the batch.
3. **An ID from the database at insert time prevents insert batching.** `IDENTITY` needs the row to exist before Hibernate knows the key.
4. **A flush checks every managed entity.** The cost of a flush follows the number of managed entities, not the number of changed ones.
5. **The second-level cache is keyed by entity ID.** JPQL and SQL go to the database unless you also use the query cache.
6. **Hibernate protects its cache only from changes it can see.** Another process or a plain JDBC update leaves stale entries.
7. **A session holds its connection until the session or the transaction policy releases it.** `open-in-view` makes the session as long as the request.

---

## 4. Types / Architectures / Strategies

### Write strategies

| Strategy | Dirty checking | Cascades | Batching | Use |
|---|---|---|---|---|
| `persist` in one transaction | Yes | Yes | With `batch_size` | Normal writes |
| `persist` with periodic flush and clear | Yes, small context | Yes | With `batch_size` | Imports that need entity behaviour |
| `StatelessSession.insertMultiple` | No | No | One batch for each call | Bulk inserts |
| JPQL or SQL bulk statement | No | No | One statement | Set-based updates |
| [JdbcClient or JdbcTemplate](../spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md) | No | No | You control it | Hot paths without entities |

### Cache layers

| Layer | Scope | Key | Default |
|---|---|---|---|
| Persistence context | One session | Entity type and ID | Always on |
| Second-level cache | One `SessionFactory`, or a cluster with a distributed provider | Entity type and ID | Off until you configure a region factory |
| Query cache | Same as second level | Query text and parameters | Off |

### Cache concurrency strategies

| `CacheConcurrencyStrategy` | Behaviour | Use |
|---|---|---|
| `READ_ONLY` | Updates are not allowed | Immutable reference data |
| `NONSTRICT_READ_WRITE` | No locks, a stale read is possible around an update | Rare updates that tolerate a stale read |
| `READ_WRITE` | Soft locks around the update | Data that the application updates |
| `TRANSACTIONAL` | Cache joins a JTA transaction | JTA providers only |

---

## 5. Architecture Diagrams

### Insert batching decision

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    p([persist]) --> s{batch_size<br/>2 or more?}
    s -->|"no"| one(One execution<br/>for each row)
    s -->|"yes"| g{IDENTITY or a<br/>generated column?}
    g -->|"yes"| one
    g -->|"no"| q{Same SQL as<br/>the open batch?}
    q -->|"no"| f(Execute batch,<br/>start a new one)
    q -->|"yes"| b(Add to batch)
    f --> b

    class p io
    class s,g,q mathOp
    class one lossN
    class f,b train
```

Two of the three checks depend on configuration and mapping, so the same service code can take either exit.

### Flush cost and persistence-context size

```mermaid
xychart-beta
    title "Import with one JPQL query per row, H2 lab run"
    x-axis "Rows" [2000, 4000, 8000, 16000]
    y-axis "Milliseconds" 0 --> 7000
    line "all entities managed" [958, 1293, 1529, 6475]
    line "flush and clear per 50" [151, 75, 92, 145]
```

The upper line keeps all entities managed. The lower line calls `flush()` and `clear()` after each 50 rows. Both runs send the same number of statements.

### Connection use with open-in-view

```mermaid
sequenceDiagram
    participant R as Request thread
    participant S as Session
    participant P as HikariCP pool
    R->>S: open-in-view opens the session
    R->>P: @Transactional begins, take connection
    R->>S: queries, commit
    Note over R,P: open-in-view on: the session keeps the connection
    R->>R: map to JSON, call another service
    R->>S: request ends, session closes
    S->>P: connection returns
```

The commit ends the transaction but not the connection hold. The time spent on JSON mapping and remote calls also occupies the pool.

---

## 6. How It Works: Detailed Mechanics

### 6.1 JDBC batching

```properties
spring.jpa.properties.hibernate.jdbc.batch_size=50
spring.jpa.properties.hibernate.order_inserts=true
spring.jpa.properties.hibernate.order_updates=true
```

**BROKEN:** the entity uses `IDENTITY`, or the application has no `batch_size`.

```java
@Id
@GeneratedValue(strategy = GenerationType.IDENTITY)
private Long id;
```

**FIX:** use a sequence with an allocation size, and set the three properties.

```java
@Id
@GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "order_seq")
@SequenceGenerator(name = "order_seq", sequenceName = "order_seq", allocationSize = 50)
private Long id;
```

Lab run, 1,000 rows in one transaction, JDBC executions:

| Case | No `batch_size` | `batch_size=50` |
|---|---|---|
| `IDENTITY` | 1,000 | 1,000 |
| `SEQUENCE`, `allocationSize = 50` | 1,021 | 41 |
| `SEQUENCE`, `allocationSize = 1` | 2,000 | 1,020 |
| Entity with a `@Generated` column | 1,021 | 1,021 |
| Assigned UUID, `persist` | 1,000 | 20 |
| Assigned UUID, `repository.saveAll` | 2,000 | 1,020 |
| `save()` for each row, no outer transaction | 1,020 | 1,020 |
| Update of 1,000 managed rows | 1,001 | 21 |
| `@DynamicUpdate`, changed columns alternate | 1,001 | 1,001 |

Each row has a cause in the source:

- **`IDENTITY` and `@Generated` columns.** Hibernate must read a value back after each insert, so it assigns no batch key.
- **`allocationSize = 1`.** The inserts batch, but each row still needs a sequence call. The 41 executions of the second row are 21 sequence calls and 20 batches.
- **`saveAll` with an assigned ID.** `SimpleJpaRepository.save` sees a non-null ID, treats the entity as existing, and calls `merge`. That adds one SELECT for each row. Implement `Persistable`, add a `@Version` wrapper field, or call `persist`.
- **`save()` without an outer transaction.** Each call is its own transaction and flush. Put `@Transactional` on the service method.
- **`@DynamicUpdate`.** The SQL depends on the changed columns. Hibernate disables update batching for the entity.

A versioned entity does batch. The lab run updated 1,000 `@Version` rows with 21 executions.

**Ordering.** A parent with two children alternates between two INSERT statements and breaks each batch. The lab run saved 500 parents and 1,000 children:

| Setting | INSERT executions |
|---|---|
| `batch_size=50` | 1,000 |
| `batch_size=50`, `order_inserts=true` | 30 |

`allocationSize` must equal the `INCREMENT BY` of the database sequence. Hibernate compares them at startup and throws an exception on a mismatch by default.

**PostgreSQL driver.** pgJDBC still sends a batch as separate INSERT commands in one round trip. `reWriteBatchedInserts=true` in the JDBC URL merges them into multi-row INSERT statements. The driver documentation states a 2 to 3 times improvement for that rewrite. It was not measured here.

[JDBC and Database](../../java/jdbc_and_database/jdbc_and_database.md) explains `addBatch` and `executeBatch` themselves.

### 6.2 StatelessSession for bulk inserts

`hibernate.jdbc.batch_size` has no effect on a `StatelessSession` in Hibernate 7. `insertMultiple` sends the whole list as one batch, so cut the list into chunks. This version joins the Spring transaction because it uses the connection of the current session:

```java
private static final int CHUNK = 1_000;

@PersistenceContext
private EntityManager em;

@Transactional
public void importRows(List<Row> rows) {
    try (StatelessSession session = em.unwrap(Session.class)
            .statelessWithOptions().connection().open()) {
        for (int from = 0; from < rows.size(); from += CHUNK) {
            session.insertMultiple(rows.subList(from, Math.min(from + CHUNK, rows.size())).stream()
                    .map(row -> new Order(row.name())).toList());
        }
    }
}
```

In the lab run, a rollback of the Spring transaction removed the rows.

The sequence allocation limits the batch here. A stateless insert reads the next ID when it reaches the row, and that SELECT closes the open batch. For 1,000 rows:

| `allocationSize` | Sequence calls | INSERT executions |
|---|---|---|
| 50 | 20 | 21 |
| 500 | 3 | 3 |

A stateless session has no dirty checking and no cascades. It does use the second-level cache by default in Hibernate 7. Call `setCacheMode(CacheMode.IGNORE)` for a large import into a cached entity.

### 6.3 Persistence-context size

`FlushModeType.AUTO` flushes before a JPQL query when the queried table has pending changes. The flush compares every managed entity with its loaded state.

**BROKEN:** an import checks for a duplicate before each insert.

```java
@Transactional
public void importRows(List<Row> rows) {
    for (Row row : rows) {
        if (repository.countByExternalId(row.externalId()) == 0) {
            em.persist(new Order(row));
        }
    }
}
```

At row 16,000 the flush checks 15,999 entities to write one. The total work grows with the square of the row count.

**FIX:** clear the context at the batch boundary.

```java
for (int i = 0; i < rows.size(); i++) {
    ...
    if ((i + 1) % 50 == 0) {
        em.flush();
        em.clear();
    }
}
```

| Rows | Context grows | Flush and clear each 50 | No query in the loop |
|---|---|---|---|
| 2,000 | 958 ms | 151 ms | 26 ms |
| 4,000 | 1,293 ms | 75 ms | 13 ms |
| 8,000 | 1,529 ms | 92 ms | 14 ms |
| 16,000 | 6,475 ms | 145 ms | 28 ms |

The small rows include JIT warm-up. The last column is the better design. The query per row also prevents batching: the 16,000-row run needed 32,320 executions with the query and 640 without it. Load the existing external IDs in one query for each chunk, or let a unique constraint reject duplicates.

After `clear()`, every entity you still hold is detached. Reload parents with `getReference` in the next chunk.

**Reads.** A `readOnly` transaction in Spring sets the flush mode to manual and marks loaded entities read-only. The lab run loaded 50,000 entities: the read-write transaction did one flush at commit, and the read-only transaction did none. Retained heap was nearly equal, 74 MB against 73 MB with a 58 MB baseline. For large reads the bigger gain comes from a DTO projection, which leaves nothing in the persistence context. In the third repetition the DTO query took 9 ms and the entity query 26 ms. [Spring Transactions](../spring_transactions/spring_transactions.md) covers the other effects of `readOnly`.

### 6.4 Second-level cache

Add `hibernate-jcache` and a JCache provider, then name the region factory:

```properties
spring.jpa.properties.hibernate.cache.region.factory_class=jcache
spring.jpa.properties.hibernate.javax.cache.missing_cache_strategy=fail
```

`fail` stops the startup when a region has no configured size or expiry. Mark each cached entity:

```java
@Entity
@Cacheable
@Cache(usage = CacheConcurrencyStrategy.READ_WRITE, region = "country")
public class Country { ... }
```

Lab run, statements sent to the database:

| Step | SELECT | Cache result |
|---|---|---|
| `find(Country, 1)`, cold | 1 | miss, put |
| `find(Country, 1)` in a new transaction | 0 | hit |
| JPQL `from Country where name = 'c1'` | 1 | not used for the lookup |
| Cacheable query, first call | 1 | query miss, put |
| Cacheable query, second call | 0 | query hit |
| `find` after an entity update | 0 | hit with the updated value |
| Cacheable query after that update | 1 | query miss |

One changed `Country` invalidates every cached query on the `Country` table. The query cache therefore suits tables that almost never change.

**Bulk statements evict.** The lab filled both regions with 100 entities and then ran one update:

| Statement | `Country` entries left | `Product` entries left |
|---|---|---|
| JPQL `update Country ... where id = 1` | 0 | 100 |
| Native `update some_other ...` | 0 | 0 |
| Native update with `addSynchronizedQuerySpace("some_other")` | 100 | 100 |

Hibernate cannot tell which table a native update touches, so it clears every region. Name the table:

```java
em.createNativeQuery("update some_other set x = 1")
        .unwrap(NativeQuery.class)
        .addSynchronizedQuerySpace("some_other")
        .executeUpdate();
```

**External writes stay invisible.** In the lab run a plain JDBC update changed a name, and `find` still returned the old one with zero statements. The same happens between pods when each pod has a local cache. Set an expiry that the business accepts, or use a distributed provider. [Spring Caching](../spring_caching/spring_caching.md) covers caching of service results, which is often the simpler choice for DTOs.

### 6.5 open-in-view and connection hold time

`spring.jpa.open-in-view` defaults to `true` in a servlet application, and Boot logs a warning when you have not set it. Lab run, connections in use after the `@Transactional` service method returned to the controller:

| Setting | Connections in use |
|---|---|
| Default (`true`) | 1 |
| `spring.jpa.open-in-view=false` | 0 |
| `true` with `hibernate.connection.handling_mode=DELAYED_ACQUISITION_AND_RELEASE_AFTER_TRANSACTION` | 0 |

Spring's Hibernate adapter selects `DELAYED_ACQUISITION_AND_HOLD`, so the session keeps its connection until it closes. Set `open-in-view=false` as the first choice. It also turns a hidden lazy load in the controller into a `LazyInitializationException` that a test can catch. The third row is a migration step for an application that still depends on lazy loads in the view: each such load then takes a connection again.

A separate setting changes the start of the hold. By default a transaction takes a connection when it begins, before the first statement. With `spring.datasource.connection-fetch=lazy`, the lab run showed zero connections in use until the first SQL. That helps a method that validates input or reads a cache first. It does not shorten the hold at the end: with `open-in-view` on, one connection was still in use after the service returned.

[Spring Performance](../spring_performance/spring_performance.md) owns pool sizing and the throughput arithmetic for hold time.

### 6.6 Statement counting in tests

Hibernate's `Statistics` needs no extra dependency:

```java
@DataJpaTest
class OrderRepositoryTest {

    @Autowired EntityManagerFactory emf;
    @Autowired EntityManager em;
    @Autowired OrderRepository orders;

    @Test
    void loadsOrdersWithLinesInOneStatement() {
        em.flush();
        em.clear();
        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();

        orders.findRecentWithLines().forEach(order -> order.getLines().size());

        assertThat(stats.getPrepareStatementCount()).isEqualTo(1);
    }
}
```

The `flush` and `clear` matter. Without them the entities from the test setup are still managed, and a lazy collection that is already loaded hides the N+1. In the lab run, 10 parents with a lazy collection gave 11 statements.

`getPrepareStatementCount()` counts prepared statements, not executions. The batched insert from section 6.1 prepared 22 statements and executed 41. Use a DataSource proxy when the test is about batching:

```java
@TestConfiguration
class CountingDataSourceConfig {

    @Bean
    static BeanPostProcessor countingDataSource() {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String name) {
                return bean instanceof HikariDataSource ds
                        ? ProxyDataSourceBuilder.create(ds).countQuery().build() : bean;
            }
        };
    }
}
```

```java
QueryCountHolder.clear();
importService.importRows(rows);
assertThat(QueryCountHolder.getGrandTotal().getInsert()).isLessThanOrEqualTo(20);
```

`QueryCountHolder` is thread-local, so it misses work on other threads. `Statistics` belongs to the `SessionFactory`, so parallel tests on one context add to the same counters.

---

## 7. Real-World Examples

- **Spring Boot.** Issue [#7107](https://github.com/spring-projects/spring-boot/issues/7107), opened on October 5, 2016, asked the project to turn `open-in-view` off by default. The project kept the default and added the startup warning in 2.0. The default still exists in 4.2.1, so each application must make the choice.
- **Hibernate ORM 7.** The project documents that `hibernate.jdbc.batch_size` applies only to stateful sessions, and it offers `insertMultiple`, `updateMultiple`, and `deleteMultiple` for explicit batches. An import job that moved to `StatelessSession` and relied on the property needs a review.

---

## 8. Tradeoffs

### ID strategy

| Criterion | `IDENTITY` | `SEQUENCE` with allocation | Assigned UUID |
|---|---|---|---|
| Insert batching | No | Yes | Yes |
| Extra calls | None | One for each allocation | None |
| Gaps in values | Few | Many, after each restart | Not applicable |
| `save()` in Spring Data | `persist` | `persist` | `merge` with a SELECT unless `Persistable` |

### Allocation size

| `allocationSize` | Sequence calls for 100,000 rows | Cost |
|---|---|---|
| 1 | 100,000 | One round trip for each row |
| 50 | about 2,000 | Small gaps |
| 1,000 | about 100 | Up to 1,000 lost values for each restart of each pod |

### Second-level cache against a service cache

| Criterion | Second-level cache | Spring Cache on the service |
|---|---|---|
| Unit | Entity by ID | Method result |
| Invalidation | Automatic for changes through Hibernate | You write `@CacheEvict` |
| Saves mapping work | No | Yes |
| Fits | `find` and lazy to-one loads | Assembled DTOs and query results |

---

## 9. When to Use / When NOT to Use

**Use JDBC batching when:**
- a transaction writes more than a few rows of the same type
- the database is across a network, where each round trip counts

**Use `StatelessSession` when:**
- the job inserts many rows and needs no cascades or entity listeners on associations
- you want entity mapping without the persistence context

**Use the second-level cache when:**
- the code loads the same few entities by ID in many transactions
- the data changes rarely, and all writes go through Hibernate or a stale window is acceptable

**Do NOT use:**
- the second-level cache to hide an N+1 query, because a cold or evicted cache brings it back
- the query cache on a table with steady writes
- `@DynamicUpdate` on an entity that a bulk job updates
- entities at all for a report over many rows. Use a projection.

---

## 10. Common Pitfalls

**`batch_size` is set and nothing changes.** Check the ID strategy first, then `@Generated` columns, then the transaction boundary. `SessionFactoryOptions` can report a dialect value such as 15 although no batching happens, so do not trust that number. Count executions.

**`hibernate.jdbc.batch_size` under the wrong prefix.** Boot passes only keys below `spring.jpa.properties` to Hibernate. `spring.jpa.hibernate.jdbc.batch_size` has no effect.

**A native update clears the cache each minute.** A scheduled native statement on an unrelated table evicts all regions. The hit ratio falls at a fixed interval. Add the synchronized query space.

**A batch fails and the message names no row.** The driver reports a batch exception for the group. Keep an external key in the log for each chunk, and repeat a failed chunk row by row to find the bad one.

**A long `open-in-view` request with a remote call.** The pool shows all connections active while the database is idle. Compare HikariCP usage time with SQL time. A large difference points to connection hold, and a larger pool only moves the limit.

**Statement-count tests without `clear()`.** The test passes because the first-level cache answers. Production starts with an empty context and sends the N+1.

---

## 11. Technologies & Tools

| Tool | Role |
|---|---|
| Hibernate ORM 7.4 | Batching, persistence context, cache integration |
| `hibernate-jcache` with Ehcache or another JCache provider | Second-level cache storage |
| Hibernate `Statistics` | Counts of statements, flushes, and cache hits |
| datasource-proxy | Counts and logs JDBC executions, including batch size |
| P6Spy | Logs SQL with parameter values |
| HikariCP metrics | Active connections, usage time, pending threads |
| Hibernate Micrometer metrics | Exports `Statistics` when `generate_statistics` is on |

`hibernate.log_slow_query` logs statements above a threshold in milliseconds without full statistics.

---

## 12. Interview Questions with Answers

**Q: You set hibernate.jdbc.batch_size=50 and inserts still go one by one. What do you check first?**
**Short:** The ID strategy: GenerationType.IDENTITY disables insert batching, because Hibernate needs each generated key at once.

An `IDENTITY` key exists only after the INSERT runs, so Hibernate executes each one immediately. A lab run with 1,000 rows gave 1,000 executions with `IDENTITY` and 41 with a sequence and `allocationSize = 50`. A `@Generated` column has the same effect. Move to a sequence, or insert through JDBC when the schema must keep identity columns.

**Q: Does Hibernate batch JDBC statements by default?**
**Short:** No. Without hibernate.jdbc.batch_size it sends one execution per row, even if the session factory reports a dialect value.

The mutation code reads the configured property and falls back to a size of 1. The dialect can still report a value such as 15 in `SessionFactoryOptions`, which misleads people who inspect it. A lab run with no property sent 1,000 INSERT executions for 1,000 rows. Set the size explicitly, usually between 20 and 100, and verify it with an execution count.

**Q: Why does an import get slower with every row although each row does the same work?**
**Short:** A query in the loop triggers a flush, and each flush dirty-checks every managed entity, so total work grows quadratically.

`AUTO` flush mode writes pending changes before a query that could read them. The flush walks through the full persistence context. In a lab run, 16,000 rows took 6,475 ms with a growing context and 145 ms with `flush()` and `clear()` after each 50 rows. Move the lookup out of the loop as well, because it also prevents batching.

**Q: What does open-in-view cost besides hidden lazy loads?**
**Short:** The session keeps its database connection after commit until the request ends, so slow rendering or remote calls occupy the pool.

Spring configures Hibernate to hold the connection for the life of the session, and `open-in-view` makes the session last for the request. A lab run showed one connection in use after the service method returned with the default, and zero with `open-in-view=false`. A 5 ms query followed by a 200 ms remote call then holds the connection for about 205 ms. Disable the setting and load all data in the service layer.

**Q: Why does repository.saveAll run a SELECT before each INSERT for entities with assigned UUIDs?**
**Short:** Spring Data sees a non-null ID, assumes the entity exists, and calls merge, which loads the row first.

`SimpleJpaRepository.save` calls `persist` only for an entity it considers new. An assigned ID looks like an existing entity. A lab run of 1,000 rows gave 1,000 extra SELECT statements. Implement `Persistable` with an `isNew` flag, use a nullable `@Version` field, or call `EntityManager.persist` directly.

**Q: What does order_inserts do, and when does it matter?**
**Short:** It groups queued inserts by entity type at flush, so parents and children no longer break each other's batches.

A batch holds one SQL string. A graph of parent, child, child, parent produces alternating statements, and each change closes the open batch. With 500 parents and 1,000 children, a lab run used 1,000 INSERT executions without ordering and 30 with it. Enable `order_inserts` and `order_updates` with `batch_size`. Ordered updates also lower the deadlock risk, because transactions lock rows in a more consistent order.

**Q: Does the second-level cache help a JPQL query that filters on a name?**
**Short:** No. The second-level cache is keyed by ID, so JPQL goes to the database unless the query cache is on for that query.

`find` and lazy to-one loads can use the entity cache because they know the ID. A JPQL query must ask the database which rows match. The query cache stores the result for the text and parameters, and any change to the table invalidates it. For a frequent lookup by a unique business key, use `@NaturalId` with `@NaturalIdCache`, or cache at the service level.

**Q: A scheduled native UPDATE on an unrelated table empties the second-level cache. Why?**
**Short:** Hibernate cannot see which table a native statement changes, so it evicts all regions unless you name the query space.

The safe assumption for unknown SQL is that it changed everything. In a lab run, a native update of an unrelated table removed all entries from both cached regions. Call `addSynchronizedQuerySpace` with the table name on the native query. A JPQL bulk update needs no hint, because Hibernate knows the entity and evicts only that region.

**Q: How do you write a test that fails when someone introduces an N+1?**
**Short:** Flush and clear the context, reset Hibernate Statistics, call the code, and assert getPrepareStatementCount().

The clear step is necessary because entities from the setup would answer from memory. Touch the lazy associations that the real caller uses, or the test proves nothing. A lab run with 10 parents gave 11 statements for the N+1 version. Assert an exact small number for a repository method, and use more than one parent so the difference is visible.

**Q: Why can Statistics report fewer statements than the database receives?**
**Short:** getPrepareStatementCount counts prepared statements, and one prepared statement can execute many batches.

Hibernate reuses the same prepared statement for consecutive batches. In a lab run, 1,000 inserts prepared 22 statements and executed 41. The count is right for N+1 detection, where each query is prepared again. For batching tests, use datasource-proxy, which counts executions and records the batch size.

**Q: When do you use StatelessSession instead of persist with flush and clear?**
**Short:** For bulk writes without cascades or dirty checking, where insertMultiple sends an explicit batch and keeps no persistence context.

A stateless session writes at once and tracks nothing, so memory stays flat. It ignores `hibernate.jdbc.batch_size` in Hibernate 7, so chunk the list yourself. Raise the sequence allocation too: a lab run of 1,000 rows used 21 INSERT executions with an allocation of 50 and 3 with 500. Open it on the current session's connection so that the Spring transaction covers it.

**Q: What does @Transactional(readOnly = true) change in Hibernate?**
**Short:** Spring sets manual flush mode and marks loaded entities read-only, so there is no dirty check at commit.

A lab run that loaded 50,000 entities did one flush in a read-write transaction and none in a read-only one. The entities still occupy the persistence context, and heap use was almost the same. A change to a loaded entity is lost without an error, which surprises people who add `readOnly` to a class. Use a DTO projection when the result is large.

**Q: Why does @DynamicUpdate hurt a bulk update job?**
**Short:** Each UPDATE contains only the changed columns, so the SQL varies and Hibernate disables update batching for that entity.

With a static update, all rows share one statement that sets every column. A lab run with alternating columns used 21 executions for the static mapping and 1,001 for `@DynamicUpdate`. The annotation helps for wide tables with expensive indexes on columns that rarely change. For the job itself, consider one JPQL bulk statement.

**Q: How do two pods with local second-level caches become inconsistent?**
**Short:** Each pod evicts only its own copy on update, so the other pod serves the old value until its entry expires.

A local provider such as Ehcache on the heap has no knowledge of other JVMs. The same problem occurs after a manual SQL fix or a write from another service. A lab run confirmed that `find` returned the old name after an external JDBC update. Use a short expiry, a distributed provider, or no cache for data that must be current. `@Version` still protects writes from a stale read.

**Q: How do you choose allocationSize?**
**Short:** Match the rows one transaction inserts, and keep it equal to the sequence increment in the database.

Each allocation costs one round trip and reserves a block of IDs. A value of 50 suits normal traffic. An import of 100,000 rows makes about 2,000 calls with 50 and about 100 with 1,000. A restart loses the unused part of the block, so gaps grow. Change the database sequence and the annotation in the same release, because Hibernate refuses to start when they differ.

**Q: Does a transaction take a connection before its first query?**
**Short:** By default yes, at transaction start, and spring.datasource.connection-fetch=lazy delays it until the first SQL statement.

Spring prepares the JDBC connection when the transaction begins, so validation or a cache lookup at the top of the method occupies the pool. A lab run showed one active connection before the first SQL with the default and zero with lazy fetch. The setting wraps the DataSource in a `LazyConnectionDataSourceProxy`. Keep slow non-database work outside the transaction even with this setting.

**Q: A JPQL bulk update ran, but the entity in memory shows the old value. Why?**
**Short:** Bulk statements bypass the persistence context, so managed entities keep their loaded state until you clear or refresh.

The statement goes straight to the database. It evicts the second-level region but does not touch objects in the current session. A later flush can write the old value back if the entity is dirty. Use `@Modifying(clearAutomatically = true, flushAutomatically = true)` in Spring Data, or run the bulk update before you load entities.

**Q: What does reWriteBatchedInserts do on PostgreSQL, and does Hibernate batching replace it?**
**Short:** It makes pgJDBC merge batched rows into multi-row INSERTs, and it works on top of Hibernate batching, not in place of it.

Hibernate decides which rows form a batch. The driver decides how the batch travels. By default pgJDBC sends each row as its own command inside one round trip. With `reWriteBatchedInserts=true` it combines them, and the driver documentation states a 2 to 3 times improvement. Measure it on your schema, because triggers and indexes can dominate the insert cost.

---

## 13. Best Practices

1. Set `batch_size`, `order_inserts`, and `order_updates` in the shared configuration of every service.
2. Use sequences with an allocation size for tables that receive bulk inserts.
3. Set `spring.jpa.open-in-view=false` in a new service on the first day.
4. Keep queries out of write loops. Load lookup data for each chunk.
5. Call `flush()` and `clear()` together at the batch boundary in long imports.
6. Give each cache region a size and an expiry, and set `missing_cache_strategy=fail`.
7. Add the query space to each native update in an application with a second-level cache.
8. Put a statement-count assertion on each repository method that loads associations.
9. Use an execution counter, not `Statistics`, to test batching.
10. Watch HikariCP usage time next to SQL time. The difference shows connection hold.

---

## 14. Case Study

### Scenario: nightly import of 100,000 orders

This is a worked design exercise. It applies the measured statement counts to an assumed network round trip of 0.5 ms. The times cover round trips only and leave out the work inside the database.

The first version uses `IDENTITY`, checks for duplicates with a query for each row, and runs in one transaction.

| Version | Round trips | Time at 0.5 ms each |
|---|---|---|
| Query and `IDENTITY` insert for each row | 200,000 | 100 s |
| Duplicate check for each chunk of 1,000, `IDENTITY` | 100,100 | 50 s |
| Same, `SEQUENCE` with 50, `batch_size=50` | 100 + 2,000 + 2,000 = 4,100 | about 2 s |
| Same, `allocationSize = 1000` | 100 + 100 + 2,000 = 2,200 | about 1.1 s |

The first version also suffers from the growing context. Its flush work at 100,000 rows would exceed the round-trip time.

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff

    f([Order file]) --> c(Chunk of 1,000)
    c --> k(Load existing keys<br/>1 query)
    k --> p(Persist new rows<br/>20 batches of 50)
    p --> x(Flush, clear,<br/>commit chunk)
    x -->|"next chunk"| c
    p --> db(Orders table<br/>unique external ID)

    class f io
    class c,x mathOp
    class k,p train
    class db frozen
```

Each chunk commits on its own, so a failure at row 70,000 keeps the first 69,000 rows. A rerun skips them through the key lookup.

### Decisions

- **Unique constraint.** The key lookup reduces failures. The constraint is what protects the data when two imports run together.
- **`persist` or `StatelessSession`.** The team keeps `persist`, because orders cascade to their lines. A flat table would use `insertMultiple`.
- **Cache.** Orders are not cached. The lookup of currencies uses the second-level cache with `READ_ONLY`.
- **Framework.** Restart, skip, and progress records are needed for a job of this kind. [Spring Batch](../spring_batch/spring_batch.md) provides them around the same chunk size.

### Tests that protect the result

1. Import 1,000 rows and assert at most 20 INSERT executions with datasource-proxy.
2. Import the same file twice and assert 1,000 rows.
3. Fail in the third chunk and assert that the first two chunks remain.

---

## Related / See Also

- [Spring Data JPA](spring_data_jpa.md): the parent module, with fetch plans, N+1 fixes, and locking
- [Spring Transactions](../spring_transactions/spring_transactions.md): `readOnly`, propagation, and transaction boundaries
- [Spring Performance](../spring_performance/spring_performance.md): HikariCP sizing and connection hold arithmetic
- [Spring Caching](../spring_caching/spring_caching.md): caching above the persistence layer
- [Spring Data JDBC and JdbcClient](../spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md): the choice without a persistence context
- [Spring Testing](../spring_testing/spring_testing.md): `@DataJpaTest` and Testcontainers
- [Spring Batch](../spring_batch/spring_batch.md): chunked jobs with restart
- [JDBC and Database](../../java/jdbc_and_database/jdbc_and_database.md): JDBC batches at the driver level
- [Query Optimization](../../backend/query_optimization/query_optimization.md): plans and query shape across databases
