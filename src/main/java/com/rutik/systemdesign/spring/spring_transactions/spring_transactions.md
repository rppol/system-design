# Spring Transactions — Deep Dive

---

## 1. Concept Overview

Spring's transaction management provides a unified abstraction over multiple underlying transaction mechanisms: JDBC DataSource transactions, JPA/Hibernate, JTA (XA across multiple resources), and others. The programming model is the same regardless of the underlying technology: annotate a method with @Transactional and Spring wraps it in a proxy that begins, commits, or rolls back a transaction around the method invocation.

Spring transactions encompass:
- **Declarative transactions**: @Transactional annotation processed by AOP proxies
- **Programmatic transactions**: TransactionTemplate and PlatformTransactionManager for fine-grained control
- **Propagation**: how a transaction relates to an existing outer transaction
- **Isolation**: the degree of visibility a transaction has into uncommitted work by other transactions
- **Rollback rules**: which exceptions trigger rollback
- **Synchronization**: TransactionSynchronizationManager callbacks (afterCommit, beforeCompletion, etc.)
- **Distributed transactions**: JTA for XA across multiple resources; Saga pattern as a modern alternative

The central abstraction is PlatformTransactionManager. Spring Boot auto-configures the appropriate implementation based on what is on the classpath:
- JDBC only: DataSourceTransactionManager
- JPA on classpath: JpaTransactionManager (wraps EntityManager/Session lifecycle)
- JTA: JtaTransactionManager (delegates to a Jakarta EE container's transaction manager, or to a standalone coordinator such as Narayana or Atomikos wired through that vendor's own Spring Boot starter)

For the ledger invariants that a payment transaction must keep, see [Double-Entry Ledger Design](../../fintech/double_entry_ledger_design/double_entry_ledger_design.md) in `fintech/`.

---

## 2. Intuition

One-line analogy: @Transactional is the lock on a bank vault door — it ensures all operations inside either all complete together or none do, regardless of what goes wrong in the middle.

Mental model: think of a transaction as a temporary scratch pad. All reads and writes happen on the scratch pad. At commit, the scratch pad is written to the real store atomically. On rollback, the scratch pad is discarded. Other transactions cannot see your scratch pad until you commit (depending on isolation level).

Why it matters: without transaction management, a multi-step business operation (debit account A, credit account B, write audit log) can leave data in an inconsistent half-state if an exception occurs between steps. ACID guarantees prevent this.

Key insight: Spring transactions work via AOP proxies. The proxy only intercepts calls that come through the proxy — internal calls within the same class bypass the proxy entirely. This is the single most common Spring transaction gotcha and a nearly universal interview question.

---

## 3. Core Principles

1. **ACID**: Atomicity (all or nothing), Consistency (constraints preserved), Isolation (concurrent transactions do not interfere), Durability (committed data survives failures).
2. **Proxy-based interception**: @Transactional is processed by Spring AOP. The bean you inject is a proxy, not the real class. The real class is the proxy's delegate.
3. **Declarative over programmatic**: prefer @Transactional for standard cases; use TransactionTemplate for programmatic control only when needed.
4. **Explicit rollback rules**: the default commits on a checked exception. Since Framework 6.2, `@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)` makes every exception roll back app-wide; without that switch, declare `rollbackFor` on business-critical methods.
5. **Shortest possible transaction**: hold transactions open for the minimum time necessary to reduce lock contention and connection pool pressure.
6. **Read-only optimizations**: readOnly=true is a hint to the provider and the database. Hibernate skips dirty checking, and a routing DataSource can send the transaction to a read replica.

---

## 4. Types / Architectures / Strategies

### Propagation Levels

| Propagation | Behavior | Use Case |
|---|---|---|
| REQUIRED (default) | Join existing tx; create new if none | Standard service methods |
| REQUIRES_NEW | Suspend existing tx; always create new | Audit logging (must persist even if outer tx rolls back) |
| NESTED | Create savepoint within existing tx; rollback to savepoint on failure | Sub-operations that can fail independently |
| SUPPORTS | Join existing tx if present; run non-transactionally if none | Read-only queries that work with or without tx |
| NOT_SUPPORTED | Suspend existing tx; run non-transactionally | Operations that must not run in a tx (e.g., expensive reports) |
| MANDATORY | Must join existing tx; throw if none | DAO methods that require caller to manage tx |
| NEVER | Must NOT run in a tx; throw if one exists | Non-transactional operations that must not be wrapped |

### Isolation Levels and Anomalies

| Isolation Level | Dirty Read | Non-Repeatable Read | Phantom Read | DB Default |
|---|---|---|---|---|
| READ_UNCOMMITTED | Possible | Possible | Possible | No major DB |
| READ_COMMITTED | Prevented | Possible | Possible | PostgreSQL, Oracle, SQL Server |
| REPEATABLE_READ | Prevented | Prevented | Possible | MySQL (InnoDB) |
| SERIALIZABLE | Prevented | Prevented | Prevented | Strict compliance |

- **Dirty read**: reading uncommitted data from another transaction (sees data that may roll back)
- **Non-repeatable read**: reading the same row twice in a transaction yields different values (another tx committed an update between reads)
- **Phantom read**: a query returns different sets of rows on two executions within the same transaction (another tx inserted/deleted rows matching the WHERE clause)

The table shows what the SQL standard permits at each level. A database may prevent more. PostgreSQL implements `REPEATABLE_READ` as snapshot isolation, so it blocks phantom reads too, and fails a conflicting write with a serialization error instead. MySQL InnoDB also avoids most phantoms at `REPEATABLE_READ`: plain reads use a snapshot, and locking reads take next-key locks.

### Transaction Management Strategies

| Strategy | API | When to Use |
|---|---|---|
| Declarative (@Transactional) | Annotation | 95% of cases — clean, readable, AOP-managed |
| TransactionTemplate | Programmatic | Need fine-grained control, partial commits, custom rollback logic |
| PlatformTransactionManager direct | Low-level | Infrastructure code, batch frameworks |
| ReactiveTransactionManager (`@Transactional` on `Mono`/`Flux`, `TransactionalOperator`) | Reactive | WebFlux + R2DBC or reactive MongoDB; transaction bound to the Reactor `Context`, not a thread |
| JTA / XA | Distributed | Two-phase commit across multiple DBs or DB + JMS |
| Saga (choreography/orchestration) | Distributed | Microservices where XA is impractical; eventual consistency |

---

## 5. Architecture Diagrams

### @Transactional Proxy Mechanism

```mermaid
sequenceDiagram
    participant Ctx as Spring ApplicationContext
    participant Proxy as UserService (JDK/CGLIB proxy)
    participant TI as TransactionInterceptor (AOP advice)
    participant PTM as PlatformTransactionManager
    participant Real as real UserService.createUser()

    Ctx->>Proxy: bean lookup / method call
    Proxy->>TI: intercept invocation
    TI->>PTM: getTransaction(definition)
    PTM-->>TI: transaction begun
    TI->>Real: invoke createUser() (only reachable through proxy)
    Real-->>TI: return / exception
    TI->>PTM: commit() or rollback()
```

### Self-Invocation Problem

```mermaid
flowchart TD
    classDef req   fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef train fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef lossN fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold

    subgraph Correct["Correct call path (through proxy)"]
        C1["Controller"] --> C2["UserService PROXY"]
        C2 --> C3["TransactionInterceptor"]
        C3 --> C4["real UserService.methodA()"]
    end

    subgraph SelfInvoke["Self-invocation (bypasses proxy entirely)"]
        S1["real UserService.methodA()"] --> S2["calls this.methodB()\n('this' is the real object, not the proxy)"]
        S2 -.-> S3["TransactionInterceptor NEVER invoked"]
        S3 -.-> S4["@Transactional on methodB() is IGNORED"]
    end

    class C1,C2 req
    class C3,C4 train
    class S1,S2 req
    class S3,S4 lossN
```

### Propagation: REQUIRED vs REQUIRES_NEW vs NESTED

```
REQUIRED:
  Outer Tx ──────────────────────────────── commit/rollback
      └─ Inner (REQUIRED) ─── joins outer ─┘
         (same tx; inner rollback = outer rollback)

REQUIRES_NEW:
  Outer Tx ──── suspended ──────────────── resumed ── commit/rollback
                    └─ Inner (REQUIRES_NEW) ── commit ─┘
                       (own tx; inner commit even if outer rolls back)

NESTED:
  Outer Tx ──────────────────────────────────────────── commit/rollback
      └─ Inner (NESTED) ── savepoint ── rollback to savepoint
         (inner rollback only to savepoint; outer can still commit)
```

### Transaction Lifecycle with JpaTransactionManager

```mermaid
sequenceDiagram
    participant Caller as Proxy caller
    participant JTM as JpaTransactionManager
    participant EMF as EntityManagerFactory
    participant EM as EntityManager (thread-local)
    participant DB as JDBC Connection

    Caller->>JTM: @Transactional method invoked
    JTM->>JTM: getTransaction()
    alt No existing transaction
        JTM->>EMF: createEntityManager()
        EMF-->>JTM: EntityManager
        JTM->>EM: bind to thread-local
        JTM->>DB: begin tx (setAutoCommit(false))
    else Existing tx (REQUIRED)
        JTM->>EM: reuse bound EntityManager
    end
    Caller->>EM: method executes (reads/writes)
    alt No exception
        JTM->>EM: flush() (dirty checking, SQL sent)
        JTM->>DB: commit()
        JTM->>EM: close() (unbind thread-local)
    else Exception thrown
        JTM->>DB: rollback()
        JTM->>EM: close()
    end
```

### Distributed Transaction: Two-Phase Commit (XA)

```mermaid
sequenceDiagram
    participant App as Application
    participant Coord as JtaTransactionManager (coordinator)
    participant A as DataSource A (DB)
    participant B as DataSource B (JMS)

    App->>Coord: begin distributed transaction
    Note over Coord: Phase 1 - PREPARE
    Coord->>A: ready to commit?
    A-->>Coord: YES
    Coord->>B: ready to commit?
    B-->>Coord: YES
    Note over Coord: Phase 2 - COMMIT
    Coord->>A: COMMIT
    Coord->>B: COMMIT
    Note over Coord,B: If any resource votes NO in Phase 1, ROLLBACK is sent to all instead
```

---

## 6. How It Works — Detailed Mechanics

### 6.1 @Transactional Attributes

```java
@Transactional(
    propagation  = Propagation.REQUIRED,        // default
    isolation    = Isolation.DEFAULT,           // DB default (READ_COMMITTED on PostgreSQL)
    readOnly     = false,                       // default
    rollbackFor  = {RuntimeException.class},    // default: RuntimeException + Error
    noRollbackFor = {},                         // override rollback for specific exceptions
    timeout      = -1                           // seconds; -1 = no timeout
)
public void processPayment(PaymentRequest request) { ... }
```

### 6.2 Rollback Rules

```java
// DEFAULT — only RuntimeException and Error trigger rollback
// Checked exceptions do NOT roll back by default

// BROKEN — checked exception silently commits the transaction
@Transactional
public void transferFunds(Long fromId, Long toId, BigDecimal amount) throws InsufficientFundsException {
    debit(fromId, amount);   // DB row updated
    credit(toId, amount);    // DB row updated
    auditService.log(fromId, toId, amount); // throws checked InsufficientFundsException
    // Transaction COMMITS although the method failed: debit and credit persist, the audit row does not
}

// FIX — explicitly include checked exception in rollbackFor
@Transactional(rollbackFor = {InsufficientFundsException.class, Exception.class})
public void transferFunds(Long fromId, Long toId, BigDecimal amount) throws InsufficientFundsException {
    // now any exception (checked or unchecked) rolls back
}

// Alternative: wrap checked exception in RuntimeException
@Transactional
public void transferFunds(Long fromId, Long toId, BigDecimal amount) {
    try {
        debit(fromId, amount);
        credit(toId, amount);
    } catch (InsufficientFundsException e) {
        throw new TransferFailedException("Insufficient funds", e); // your own RuntimeException subclass
    }
}

// GLOBAL FIX (Framework 6.2+): change the default for the whole application
@Configuration
@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)
class TxConfig { }
// Now a checked exception rolls back unless a method opts out with
// @Transactional(noRollbackFor = InsufficientFundsException.class).
```

`rollbackOn = ALL_EXCEPTIONS` changes the default only; a method's own `rollbackFor` and
`noRollbackFor` rules still win for the exceptions they name. The Framework reference
recommends this switch unless the code relies on EJB-style business exceptions that commit,
and especially for Kotlin, which has no checked exceptions at the language level. In a Boot
app, `@EnableTransactionManagement` on your own configuration class takes over from Boot's
auto-configured one, so put the attribute there once.

### 6.3 REQUIRES_NEW for Independent Transactions

```java
@Service
public class AuditService {

    // REQUIRES_NEW: this transaction is independent of the caller's transaction
    // Even if the caller rolls back, the audit log entry is committed
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logEvent(String event, String userId) {
        AuditLog log = new AuditLog(event, userId, Instant.now());
        auditLogRepository.save(log);
    }
}

@Service
public class PaymentService {

    @Autowired
    private AuditService auditService;

    @Transactional
    public void processPayment(PaymentRequest req) {
        paymentRepository.save(buildPayment(req));
        auditService.logEvent("PAYMENT_INITIATED", req.getUserId()); // runs in its own tx
        // Even if the outer tx rolls back later, the audit log entry is already committed
        if (fraudDetected(req)) {
            throw new FraudException("Payment rejected"); // rolls back payment, not audit log
        }
    }
}
```

### 6.4 NESTED Propagation with Savepoints

```java
@Transactional
public void processOrder(Order order) {
    orderRepository.save(order); // step 1

    try {
        notificationService.sendEmail(order); // step 2 — NESTED
    } catch (EmailException e) {
        // rollback to savepoint before sendEmail; order save is intact
        log.warn("Email failed, continuing without notification", e);
    }

    inventoryService.reserve(order); // step 3
}

// Requires savepoint support: DataSourceTransactionManager enables it by default;
// with JpaTransactionManager you must call setNestedTransactionAllowed(true) yourself,
// and the savepoint rolls back JDBC state only, not the persistence context.
// EmailException is checked, so rollbackFor is needed: without it the savepoint is
// released, not rolled back, and the EmailRecord row commits with the order.
@Transactional(propagation = Propagation.NESTED, rollbackFor = EmailException.class)
public void sendEmail(Order order) throws EmailException {
    // if this throws, only this NESTED block rolls back to savepoint
    emailRepository.save(new EmailRecord(order));
    smtpClient.send(order.getCustomerEmail()); // may throw
}
```

### 6.5 readOnly=true Optimization

```java
// readOnly=true instructs:
// 1. Hibernate: skip dirty checking on flush (significant CPU saving for large entity graphs)
// 2. JpaTransactionManager: sets FlushMode.MANUAL — Hibernate won't auto-flush
// 3. Some JDBC drivers and connection pools: mark connection read-only
// 4. Routing: LazyConnectionDataSourceProxy.setReadOnlyDataSource (6.1.2+) or an
//    AbstractRoutingDataSource can send the transaction to a read replica

@Transactional(readOnly = true)
public Page<UserDTO> findActiveUsers(Pageable pageable) {
    return userRepository.findByStatus(ACTIVE, pageable)
                         .map(UserMapper::toDTO);
}

// Hibernate with readOnly skips:
// - Snapshot comparison (dirty checking) on flush
// - Entity state tracking for managed entities
// The saving scales with how many entities the persistence context holds; measure it
// on your own workload rather than assuming a fixed percentage.
```

### 6.6 TransactionSynchronizationManager — afterCommit

```java
// Common use case: send an event/email ONLY after the transaction commits
// Sending inside the transaction risks sending the event before the DB is durable

@Transactional
public User registerUser(RegistrationRequest req) {
    User user = userRepository.save(new User(req));

    // Register a callback to run AFTER this transaction commits
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {          // all methods have defaults
            @Override
            public void afterCommit() {
                // DB row is durable here; safe to publish event
                eventPublisher.publishEvent(new UserRegisteredEvent(user.getId()));
            }
        }
    );

    return user;
}
```

### 6.7 TransactionTemplate (Programmatic)

```java
@Service
public class BatchProcessor {

    private final TransactionTemplate txTemplate;

    public BatchProcessor(PlatformTransactionManager txManager) {
        this.txTemplate = new TransactionTemplate(txManager);
        this.txTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.txTemplate.setTimeout(30); // 30 seconds
    }

    public void processBatch(List<Item> items) {
        for (List<Item> chunk : partition(items, 100)) {
            txTemplate.execute(status -> {
                try {
                    itemRepository.saveAll(chunk);
                } catch (Exception e) {
                    status.setRollbackOnly(); // programmatic rollback signal
                    log.error("Chunk failed", e);
                }
                return null;
            });
            // Each chunk commits independently; failure in one chunk does not affect others
        }
    }
}
```

**Put simply.** "Chunk size is the dial between how much work one failure destroys and how much bookkeeping you pay — and it also decides how long a single database connection stays hostage."

Chunking looks like a loop-tidiness choice. It is really three constraints traded against each other at once, and they pull in opposite directions, so there is no chunk size that is best on all three.

| Symbol | What it is |
|--------|------------|
| `100` | Chunk size — rows inside one `REQUIRES_NEW` transaction |
| `REQUIRES_NEW` | Suspends any outer transaction and starts a fresh one per chunk |
| `setTimeout(30)` | Seconds one chunk's transaction may run before being rolled back |
| commits | Round-trips to the DB for transaction bookkeeping: `total_rows / chunk_size` |
| work-at-risk | Rows lost and re-done when a chunk fails: at most `chunk_size` |

**Walk one example.** 10,000 items at 2 ms per row, one failure somewhere in the middle:

```
  chunk   commits           rows at risk    connection held per txn      first-level
  size    = 10000/size      per failure     = size x 2 ms                cache entries
  ------  ----------------  --------------  ---------------------------  -------------
      1       10,000              1          0.002 s                          1
    100          100            100          0.200 s                        100
   1000           10          1,000          2.000 s                      1,000
  10000            1         10,000         20.000 s  (near the 30 s cap) 10,000

  chunk 100 vs chunk 1 : 100x fewer commits, 100 rows re-done instead of 1.
  chunk 100 vs 10000   : 100x more commits, but 0.2 s of connection hold, not 20 s.
```

Now put chunk 100 next to the single-transaction version the Best Practices section warns about:

```
  one transaction around all 10,000 rows
    connection held   : 10000 x 0.002 s = 20 s
    rows at risk      : 10,000  (any failure rolls back everything)
    entities in the persistence context : 10,000  -> OOM risk

  chunked at 100
    connection held   : 0.2 s per chunk, released 100 times
    rows at risk      : 100
    entities per context : 100 (cleared each commit)
```

The connection-hold column is the one that reaches outside this method: with a 10-connection pool, a 20 s hold caps the whole service at `10 / 20 = 0.5` transactions per second, while a 0.2 s hold supports `10 / 0.2 = 50`. Chunk size is quietly a throughput setting for every other caller of the database.

**Why `REQUIRES_NEW` and not `REQUIRED` here.** With `REQUIRED` each chunk would join the caller's transaction, so nothing commits until the loop ends — you would get every cost of chunking and none of its benefit. `REQUIRES_NEW` is what makes "failure in one chunk does not affect others" true; it is also why each chunk temporarily needs a *second* connection while the outer one is suspended, so a pool of 10 supports fewer concurrent batch jobs than it appears to.
### 6.8 @Async + @Transactional Interaction

```java
// @Async creates a new thread; the original transaction context is NOT propagated
// Each @Async invocation runs in a fresh thread with no active transaction

@Async
@Transactional
public CompletableFuture<Void> processAsync(Long orderId) {
    // This runs in a thread pool thread — no transaction from the caller
    // Spring creates a NEW transaction here (Propagation.REQUIRED → new tx since none exists)
    Order order = orderRepository.findById(orderId).orElseThrow();
    order.process();
    return CompletableFuture.completedFuture(null);
    // Transaction commits when this method returns, independently of the caller
}
```

### 6.9 JTA / XA Distributed Transactions

```java
// XA spans multiple resources — DB + JMS broker atomically
// Spring Boot auto-configures a JtaTransactionManager when a jakarta.transaction.TransactionManager
// bean is present. That bean comes either from a Jakarta EE container or from a coordinator's own
// starter (e.g. narayana-spring-boot-starter, or the Atomikos-published starter), which also
// contributes the XA DataSource and its configuration properties.

@Configuration
public class JtaConfig {
    // The XA DataSource is declared by the coordinator's starter, e.g.
    // narayana.dbcp.* / the vendor's xa-data-source-class-name property pointing at
    // org.postgresql.xa.PGXADataSource
}

@Transactional  // uses JtaTransactionManager — spans DB + JMS atomically
public void placeOrder(Order order) {
    orderRepository.save(order);       // PostgreSQL XA resource
    jmsTemplate.convertAndSend("orders", order);  // ActiveMQ XA resource
    // Both commit atomically; if JMS fails, DB also rolls back
}
```

### 6.10 Reactive Transactions: `TransactionalOperator` and `R2dbcTransactionManager`

A `ThreadLocal` cannot hold a reactive transaction, because one `Mono` chain may run its
operators on several Netty event-loop threads. Spring's reactive stack uses
`ReactiveTransactionManager` (Framework 5.2+) and binds the transaction to the Reactor
subscriber `Context`, which travels with the subscription instead of the thread:

```
  imperative                                  reactive
  ----------                                  --------
  thread T1: begin -> SQL -> SQL -> commit    subscribe() -> Context{tx=R2DBC conn}
  TransactionSynchronizationManager           op1 on loop-2 -+
    (ThreadLocal on T1)                       op2 on loop-5 -+-- each reads tx from Context
                                              onComplete -> commit
                                              onError    -> rollback
                                              cancel     -> rollback (since 5.3)
```

Boot auto-configures an `R2dbcTransactionManager` (`org.springframework.r2dbc.connection`)
with `spring-boot-starter-data-r2dbc`, plus a `TransactionalOperator` bean when exactly one
`ReactiveTransactionManager` exists. `@Transactional` on a method that returns `Mono`,
`Flux`, or a Kotlin `Flow` picks the reactive manager automatically:

```java
@Service
class TransferService {

    private final TransactionalOperator tx;
    private final AccountRepository accounts;   // ReactiveCrudRepository over R2DBC

    TransferService(TransactionalOperator tx, AccountRepository accounts) {
        this.tx = tx;
        this.accounts = accounts;
    }

    // Declarative: works because the return type is a Publisher
    @Transactional
    public Mono<Void> transfer(long from, long to, BigDecimal amount) {
        return accounts.debit(from, amount)
            .then(accounts.credit(to, amount));
    }

    // Programmatic: operator style
    public Mono<Void> transferProgrammatic(long from, long to, BigDecimal amount) {
        return accounts.debit(from, amount)
            .then(accounts.credit(to, amount))
            .as(tx::transactional);
    }
}
```

Three rules differ from the imperative stack. A blocking call (`.block()`, JDBC, JPA)
inside the chain does not join the R2DBC transaction, because JPA's `EntityManager` uses
the thread-bound `JpaTransactionManager`. A cancel signal rolls the transaction back, so a
downstream `next()`, `take(n)`, or `timeout(...)` on a transactional `Flux` aborts work that
already ran; consume the full output or apply `take` inside the transactional boundary.
And nothing happens until subscription: a `@Transactional` method whose returned `Mono` is
never subscribed opens no transaction and writes nothing.

<!-- clip first-element-cancels-the-writes -->

---

## 7. Real-World Examples

**Banking transfer**: REQUIRED propagation on the outer transfer method; debit and credit sub-operations join the same transaction. If credit fails, the debit rolls back atomically. Optimistic locking with @Version prevents double-debit under concurrent requests.

**Audit logging that must survive rollback**: AuditService.log() uses REQUIRES_NEW. When a business transaction rolls back due to fraud detection, the audit record of the rejected transaction still persists. This is a regulatory requirement in financial systems.

**Order processing with optional notification**: NESTED propagation in email notification step. Email SMTP failure should not prevent order creation. NESTED saves a savepoint, the email service rolls back to the savepoint on failure, and the outer order creation transaction still commits.

**E-commerce inventory reservation**: READ_COMMITTED isolation does not stop two transactions from reading the same last unit and both decrementing it. For flash-sale inventory decrement, pessimistic locking (SELECT FOR UPDATE) ensures only one transaction decrements the last unit.

**Event-driven architecture with outbox pattern**: afterCommit callback publishes events to Kafka only after the DB transaction commits. Prevents the dual-write problem where the event fires but the DB rolls back (or vice versa).

**Multi-datasource batch job**: TransactionTemplate with REQUIRES_NEW creates one transaction per chunk of 100 records. A failing chunk rolls back its 100 records only; previous chunks remain committed. The job resumes from the failed chunk on retry.

---

## 8. Tradeoffs

### Propagation Trade-offs

| Propagation | Pro | Con |
|---|---|---|
| REQUIRED | Simple; minimal connection overhead | Inner failure rolls back outer |
| REQUIRES_NEW | Complete isolation; audit always persists | Two connections held simultaneously; deadlock risk if inner accesses same rows |
| NESTED | Partial rollback capability; one connection | Savepoint-based: on by default only with DataSourceTransactionManager; JpaTransactionManager and JTA reject it unless nestedTransactionAllowed is switched on |
| SUPPORTS | Works in and out of tx context | Inconsistent behavior (may or may not be transactional) |

### Isolation Trade-offs

| Isolation | Anomaly Protection | Concurrency Impact |
|---|---|---|
| READ_UNCOMMITTED | None | Highest throughput; dangerous |
| READ_COMMITTED | Dirty reads | Minimal locks; most databases' default |
| REPEATABLE_READ | Dirty + non-repeatable | Lock-based engines (SQL Server) hold shared row locks until commit; MVCC engines (PostgreSQL, InnoDB) read one snapshot and take no read locks |
| SERIALIZABLE | All anomalies | Lowest throughput; lock-based engines take range locks, PostgreSQL SSI aborts conflicting transactions with SQLSTATE 40001, so callers must retry |

### Declarative vs Programmatic

| | @Transactional | TransactionTemplate |
|---|---|---|
| Boilerplate | None | Moderate |
| Granularity | Method-level | Arbitrary code block |
| Testability | Harder to control boundary | Explicit control |
| Pitfalls | Self-invocation, private methods | Forgetting setRollbackOnly |

### XA vs Saga

| | XA / JTA | Saga (Choreography/Orchestration) |
|---|---|---|
| Consistency | Strong (ACID) | Eventual |
| Complexity | High (XA driver support, coordinator) | High (compensating transactions) |
| Performance | 2-phase commit overhead (~2-5x vs local) | Asynchronous; high throughput |
| Failure handling | Coordinator handles atomicity | Application must implement compensations |
| Use case | Monolith or tightly coupled services | Microservices, high scale |

---

## 9. When to Use / When NOT to Use

**Use @Transactional(readOnly=true) when:**
- Service method only reads data
- Hibernate dirty checking overhead is measurable (large entity graphs)
- Database routing to read replicas is configured

**Use REQUIRES_NEW when:**
- The inner operation must commit regardless of the outer transaction outcome
- Audit logging, event recording, metrics writes
- Never use REQUIRES_NEW when the inner operation reads the same rows as the outer — deadlock risk

**Use NESTED when:**
- You want partial rollback within a larger operation
- The sub-operation is optional (email, push notification) and should not fail the main operation
- NESTED is savepoint-based and enabled by default only on `DataSourceTransactionManager`. `JpaTransactionManager` ships with `nestedTransactionAllowed=false` (savepoints apply to the JDBC connection, not the persistence context), and JTA has no savepoint concept — both raise `NestedTransactionNotSupportedException`

**Use Saga over XA when:**
- Services are deployed independently (microservices)
- XA drivers are unavailable for your data stores (most NoSQL, most cloud-native DBs)
- Throughput requirements exceed what 2-phase commit can support

**Do NOT use @Transactional when:**
- The method is private (proxy cannot intercept)
- The method is called from within the same class (self-invocation bypasses proxy)
- The method is on a class not managed by Spring (no proxy created)
- You need sub-millisecond latency and the lock acquisition overhead matters

---

## 10. Common Pitfalls

### Pitfall 1: Self-Invocation Bypasses Proxy (Most Common)

```java
// BROKEN — internal call to @Transactional method bypasses proxy
@Service
public class UserService {

    @Transactional
    public void createUser(UserRequest req) {
        User user = userRepository.save(new User(req));
        sendWelcomeEmail(user);  // direct call — 'this' is the real object, NOT the proxy
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void sendWelcomeEmail(User user) {
        // REQUIRES_NEW has NO effect — no proxy involved
        // runs in the SAME transaction as createUser()
        emailRepository.save(new EmailRecord(user));
    }
}

// FIX A — inject the service into itself (not recommended; circular dependency)
@Service
public class UserService {
    @Autowired
    @Lazy
    private UserService self;  // inject proxy reference

    @Transactional
    public void createUser(UserRequest req) {
        User user = userRepository.save(new User(req));
        self.sendWelcomeEmail(user);  // goes through proxy — REQUIRES_NEW works
    }
}

// FIX B — extract sendWelcomeEmail into a separate Spring bean
@Service
public class EmailService {
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void sendWelcomeEmail(User user) { ... }  // works — called via proxy
}

// FIX C — use ApplicationContext.getBean() (least preferred)
```

### Pitfall 2: @Transactional on Private Methods (Silently Ignored)

```java
// BROKEN — Spring AOP (CGLIB and JDK proxy) cannot override private methods
@Service
public class OrderService {

    @Transactional  // SILENTLY IGNORED — Spring cannot proxy private methods
    private void createOrderInternal(Order order) {
        orderRepository.save(order);
        inventoryRepository.reserve(order);
    }

    public void createOrder(OrderRequest req) {
        createOrderInternal(buildOrder(req));  // no transaction
    }
}

// FIX — make the method public (or package-private with CGLIB)
@Service
public class OrderService {

    @Transactional
    public void createOrderInternal(Order order) {  // call it from another bean: a call from
                                                    // createOrder() is still self-invocation
        orderRepository.save(order);
        inventoryRepository.reserve(order);
    }
}
```

### Pitfall 3: Swallowing Exception Prevents Rollback

```java
// BROKEN — exception is caught and swallowed; Spring sees clean return → commits
@Transactional
public void processPayment(PaymentRequest req) {
    try {
        paymentRepository.save(buildPayment(req));
        externalPaymentGateway.charge(req);  // throws RuntimeException on failure
    } catch (Exception e) {
        log.error("Payment failed", e);  // exception swallowed — tx commits!
        // Payment record saved to DB even though external charge failed
    }
}

// FIX A — rethrow the exception
@Transactional
public void processPayment(PaymentRequest req) {
    try {
        paymentRepository.save(buildPayment(req));
        externalPaymentGateway.charge(req);
    } catch (Exception e) {
        log.error("Payment failed", e);
        throw e;  // rethrow — tx rolls back
    }
}

// FIX B — programmatic rollback signal (when you need to handle the exception)
@Transactional
public void processPayment(PaymentRequest req) {
    try {
        paymentRepository.save(buildPayment(req));
        externalPaymentGateway.charge(req);
    } catch (Exception e) {
        log.error("Payment failed", e);
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        // returns normally but transaction is marked for rollback only
    }
}
```

### Pitfall 4: @Transactional on @Async Methods — Misleading Behavior

```java
// BROKEN (misleading) — developer expects caller's transaction to extend into async method
@Service
public class ReportService {

    @Transactional
    public void generateReport(Long reportId) {
        Report report = reportRepository.findById(reportId).orElseThrow();
        report.setStatus(IN_PROGRESS);
        // reportRepository.save(report) — dirty check will flush this

        processAsync(reportId);  // launches in new thread — caller's tx is NOT inherited
    }

    @Async
    @Transactional  // new transaction on the async thread — does NOT see IN_PROGRESS status
    public void processAsync(Long reportId) {
        // This runs after generateReport's transaction may or may not have committed
        // Race condition: processAsync may run before generateReport commits → sees OLD_STATUS
        Report report = reportRepository.findById(reportId).orElseThrow();
        // report.getStatus() might be the OLD value if tx hasn't committed yet
    }
}

// FIX — commit the outer transaction before launching async work
// OR ensure async method does not depend on data written in the caller's uncommitted transaction
@Transactional
public void generateReport(Long reportId) {
    Report report = reportRepository.findById(reportId).orElseThrow();
    report.setStatus(IN_PROGRESS);
    reportRepository.saveAndFlush(report); // flush to DB before tx commits

    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                reportWorker.processAsync(reportId); // separate bean, so @Async and
                                                     // @Transactional apply; runs after commit
            }
        }
    );
}
```

### Pitfall 5: Checked Exception Does Not Roll Back

```java
// BROKEN — OrderCreationException is checked; does NOT roll back by default
@Transactional
public void createOrder(OrderRequest req) throws OrderCreationException {
    Order order = orderRepository.save(buildOrder(req));
    inventoryService.reserve(order);  // throws checked OrderCreationException
    // Transaction COMMITS — order saved, inventory not reserved — inconsistent state
}

// FIX — add rollbackFor
@Transactional(rollbackFor = OrderCreationException.class)
public void createOrder(OrderRequest req) throws OrderCreationException {
    Order order = orderRepository.save(buildOrder(req));
    inventoryService.reserve(order);
    // Now throws → transaction rolls back correctly
}

// FIX for every method at once (Framework 6.2+)
@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)
```

### Pitfall 6: Long Transactions Holding DB Connections

```java
// BROKEN — long-running HTTP call inside a transaction holds a DB connection for its duration
// With HikariCP default pool size 10 and 10 concurrent slow requests → pool exhaustion
@Transactional
public OrderResult placeOrder(OrderRequest req) {
    Order order = orderRepository.save(buildOrder(req));
    PaymentResult payment = externalPaymentService.charge(req);  // 2-3 second HTTP call
    // DB connection held during the entire HTTP call — connection pool starvation
    order.setPaymentId(payment.getId());
    return buildResult(order, payment);
}

// FIX — do external calls outside the transaction boundary
@Service
public class OrderService {

    public OrderResult placeOrder(OrderRequest req) {
        // External call BEFORE transaction starts
        PaymentResult payment = externalPaymentService.charge(req);  // 2-3 seconds, no DB conn held

        return saveOrderTransactionally(req, payment);  // short transaction
    }

    @Transactional
    public OrderResult saveOrderTransactionally(OrderRequest req, PaymentResult payment) {
        Order order = orderRepository.save(buildOrder(req));
        order.setPaymentId(payment.getId());
        return buildResult(order, payment);
    }
}
```

<!-- clip slow-call-holds-the-connection -->

### Pitfall 7: Virtual Threads Move the Queue, They Do Not Remove It

On a Boot 4.2 / Java 25 baseline, `spring.threads.virtual.enabled=true` is a one-line
change with a large second-order effect on transactions. `@Transactional` binds the
`EntityManager` and the JDBC `Connection` to the current thread through
`TransactionSynchronizationManager`, which uses a `ThreadLocal`. That still works
correctly under virtual threads — each virtual thread is a distinct thread with its own
`ThreadLocal` map, so nothing about propagation, suspension, or `REQUIRES_NEW` changes.
What changes is how many of them there are.

```java
// The code is unchanged. The failure mode is not.
@Transactional
public OrderResult placeOrder(OrderRequest req) {
    Order order = orderRepository.save(buildOrder(req));
    return buildResult(order);
}
```

```
BROKEN mental model: "virtual threads remove the thread-pool bottleneck"
  Tomcat, platform threads, 200 max
    -> 200 concurrent requests max; request 201 queues at the connector
    -> at most 200 threads ever contend for HikariCP's 10 connections

  Tomcat, virtual threads, no thread cap
    -> up to 8,192 connections (the max-connections default) admitted and all running
    -> up to 8,192 threads contend for the SAME HikariCP 10 connections
    -> the queue did not disappear; it MOVED from the connector to the pool,
       and it is now invisible in your thread metrics

FIXED mental model: the pool is the real admission control
    -> size HikariCP to what the database can serve, not to the thread count
    -> set spring.datasource.hikari.connection-timeout so waiters fail fast
       instead of piling up behind a 30s default
    -> keep transactions short: with thousands of concurrent virtual threads, every
       millisecond a connection is held is multiplied by the arrival rate
    -> put an explicit concurrency limit in front of the endpoint
       (@ConcurrencyLimit, a bulkhead, or a bounded executor)
```

<!-- clip queue-moves-to-the-connection-pool -->

The practical rule: enabling virtual threads makes long transactions **worse**, not
better. Every pitfall above — the external HTTP call inside a transaction, the
`REQUIRES_NEW` that opens a second connection while holding the first — was previously
rate-limited by the 200-thread ceiling, and virtual threads remove that accidental
protection. Audit connection-hold time before you flip the flag, not after.

The one genuine mechanical caveat is gone: `synchronized` blocks stopped pinning
virtual threads in JDK 24 (JEP 491), so an older driver's `synchronized` internals no
longer freeze a carrier thread mid-transaction. Watch the `jdk.VirtualThreadPinned`
JFR event, which fires at a 20 ms threshold, rather than the removed
`jdk.tracePinnedThreads` property.

---

## 11. Technologies & Tools

| Tool | Role |
|---|---|
| Spring TX 7.x | Core transaction abstraction: PlatformTransactionManager, TransactionTemplate, @Transactional |
| `R2dbcTransactionManager` / `TransactionalOperator` | Reactive transactions over R2DBC, bound to the Reactor `Context` |
| Spring AOP | Proxy creation for @Transactional interception |
| HikariCP | Default connection pool; default max-pool-size=10 (tune for workload) |
| Narayana | Red Hat JTA implementation; ships its own Spring Boot starter, also used in Quarkus and WildFly |
| Atomikos | Commercial JTA (XA) coordinator; integrated through the vendor's own Spring Boot starter |
| P6Spy / datasource-proxy | Logs SQL with parameters and transaction boundaries |
| Spring Framework resilience (`@Retryable`) | Built-in retry for ObjectOptimisticLockingFailureException; enabled with `@EnableResilientMethods` |
| Testcontainers | Integration tests with real DB; tests actual transaction isolation behavior |
| Micrometer | Metrics on transaction commit/rollback rates |
| Zipkin / Jaeger | Distributed tracing that spans transaction boundaries |

### Key Spring Boot Properties

```properties
# JPA transaction manager is auto-configured when JPA is on classpath
# DataSourceTransactionManager is used for JDBC-only setups

# Connection pool sizing (tune based on DB max_connections and thread count)
spring.datasource.hikari.maximum-pool-size=20
spring.datasource.hikari.minimum-idle=5
spring.datasource.hikari.connection-timeout=30000
spring.datasource.hikari.idle-timeout=600000
spring.datasource.hikari.max-lifetime=1800000

# JTA — enable only when multi-resource XA is required. Spring Boot picks up a
# jakarta.transaction.TransactionManager bean contributed by the coordinator's own starter
# (e.g. narayana-spring-boot-starter); configure the XA DataSource with that starter's properties.

# Transaction logging (debug only)
logging.level.org.springframework.transaction=DEBUG
logging.level.org.springframework.orm.jpa=DEBUG
```

---

## 12. Interview Questions with Answers

**Q: What does @Transactional actually do at runtime?**
**Short:** A proxy intercepts the method call and delegates transaction begin, commit, and rollback to the transaction manager.

Spring creates a CGLIB (or JDK) proxy around the bean class at ApplicationContext startup. When a method annotated with @Transactional is invoked through the proxy, the TransactionInterceptor AOP advice runs before and after the method. It calls PlatformTransactionManager.getTransaction() to begin or join a transaction, invokes the real method, then calls commit() or rollback() based on whether an exception was thrown and whether it matches the rollbackFor rules. The proxy approach means any call not going through the proxy — such as a direct internal call using this — will not be intercepted.

**Q: Explain the self-invocation problem and all the ways to fix it.**
**Short:** Self-invocation bypasses the proxy entirely, so extracting the called method into another bean is the cleanest fix.

Self-invocation occurs when a method in a Spring bean calls another method in the same object using this. The call goes directly to the real object, bypassing the AOP proxy entirely, so any @Transactional annotation on the called method has no effect. Fix options: (A) Extract the called method into a separate Spring bean — cleaner, preferred. (B) Inject the bean into itself using @Autowired @Lazy on the same field, then call via the injected reference (the proxy). (C) Use ApplicationContext.getBean() to retrieve the proxy reference at runtime. (D) Use AspectJ compile-time or load-time weaving instead of Spring AOP proxies — weaving modifies the bytecode directly, so internal calls are intercepted. For most production codebases, option A (extraction) is the right answer.

**Q: What is the difference between REQUIRES_NEW and NESTED propagation?**
**Short:** REQUIRES_NEW suspends and starts a fully independent transaction; NESTED creates a savepoint inside the same one.

REQUIRES_NEW suspends the current transaction entirely and starts a completely independent new transaction with its own connection. The inner transaction commits or rolls back independently of the outer. The outer transaction resumes after the inner completes. NESTED creates a savepoint within the current transaction rather than starting a new one. If the nested block rolls back, it rolls back only to the savepoint — the outer transaction remains intact. NESTED uses the same connection and shares the outer transaction, so the inner rollback does not prevent an eventual outer commit. A critical limitation: NESTED requires JDBC savepoint support, which only `DataSourceTransactionManager` enables by default — `JpaTransactionManager` defaults `nestedTransactionAllowed` to false (a savepoint rolls back the connection, not the persistence context) and JTA has no savepoint concept, so both throw `NestedTransactionNotSupportedException`. REQUIRES_NEW works everywhere, including JTA.

**Q: Why is `@Transactional(readOnly = true)` more than a hint, and what does it actually change?**
**Short:** Hibernate switches to flush mode MANUAL and skips dirty checking, so entity changes made inside it are silently never written.

readOnly=true acts on three layers. Hibernate: the session flush mode becomes `MANUAL`, so there is no dirty checking and no automatic flush at commit. That skips the per-entity snapshot comparison, which is a real CPU cost when a transaction loads 500 entities. The trap: changes to managed entities inside a readOnly transaction are silently not persisted, so a developer who "updates" an entity in a read-only method sees nothing change and no error. JDBC: Spring calls `Connection.setReadOnly(true)`; the PostgreSQL driver turns that into a read-only transaction, so an explicit flush or a native `INSERT` fails with `cannot execute INSERT in a read-only transaction`. Routing: an `AbstractRoutingDataSource` that checks `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, wrapped in a `LazyConnectionDataSourceProxy` so the connection is fetched after the flag is set, can send these transactions to a read replica. Use readOnly for every pure-read service method and never for one that writes.

**Q: By default, which exceptions trigger a rollback in @Transactional?**
**Short:** Only RuntimeExceptions and Errors roll back by default; since Framework 6.2, @EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS) makes checked ones roll back too.

By default, Spring rolls back for RuntimeException (and its subclasses) and java.lang.Error. Checked exceptions (those that extend Exception but not RuntimeException) do NOT trigger rollback by default. This default was inherited from EJB semantics and reflects the philosophy that checked exceptions represent expected business conditions, not unexpected failures. In practice, this default is dangerous for business operations. Since Framework 6.2 the default is configurable once per application: `@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)` rolls back on any exception, including checked ones from third-party libraries, while a method's explicit `rollbackFor`/`noRollbackFor` rules still override it for the exceptions they name. The Framework reference recommends that switch unless the code relies on business exceptions that commit, and especially for Kotlin. Without that switch, declare `rollbackFor = Exception.class` on any service method that performs multiple DB writes.

**Q: How does Spring determine which PlatformTransactionManager to use when multiple are configured?**
**Short:** Spring auto-selects a sole transaction manager, or needs @Primary or an explicit named reference when several exist.

If only one PlatformTransactionManager bean exists in the context, Spring uses it automatically. If multiple exist (e.g., DataSourceTransactionManager for one DB and JpaTransactionManager for another), you must either: (A) declare one as @Primary, which Spring picks by default; or (B) reference a specific manager by name in the annotation: @Transactional("secondaryTransactionManager"). TransactionManagementConfigurer interface can also programmatically designate the default. In tests, @Transactional picks up the single transaction manager in the test context unless overridden.

**Q: What happens if a @Transactional method throws an exception that is listed in noRollbackFor?**
**Short:** The exception still propagates to the caller, but the transaction commits instead of rolling back.

The exception propagates normally to the caller, but Spring does NOT roll back the transaction — it commits instead. This is the reverse of rollbackFor. Use noRollbackFor for specific RuntimeException subclasses that represent non-fatal conditions: for example, an inventory warning that is a RuntimeException but should not roll back the entire order creation. Example: @Transactional(noRollbackFor = InventoryWarningException.class). This is used rarely; most engineers should default to committing on success and rolling back on any exception.

**Q: What is the difference between TransactionTemplate and using @Transactional?**
**Short:** @Transactional declaratively wraps a whole method, while TransactionTemplate gives programmatic, fine-grained boundaries.

@Transactional is declarative — Spring wraps the entire method in a transaction via AOP proxy. It is the right choice for service layer methods where the entire method should be transactional. TransactionTemplate is programmatic — you define a code block and pass it as a lambda/callback. The advantage is fine-grained control: you can have multiple transaction boundaries within a single method, set rollback-only programmatically via TransactionStatus, vary timeouts or propagation per block, and use it in contexts where AOP proxies are unavailable (e.g., abstract base classes with overriding edge cases). TransactionTemplate is also useful in batch processing where you want to commit per chunk within a loop.

**Q: How does Spring transaction management integrate with JPA's EntityManager, and how does JpaTransactionManager differ from DataSourceTransactionManager?**
**Short:** JpaTransactionManager binds an EntityManager to the current thread and flushes it during commit, on top of the connection handling DataSourceTransactionManager does for plain JDBC.

JpaTransactionManager bridges Spring transactions and JPA. When a @Transactional method is entered, JpaTransactionManager calls EntityManagerFactory.createEntityManager(), binds it to the current thread through TransactionSynchronizationManager (a ThreadLocal keyed by the EntityManagerFactory), and begins a JDBC transaction on the underlying connection. Repositories hold a shared EntityManager proxy that looks up this bound EntityManager through EntityManagerFactoryUtils on each call. On commit, JpaTransactionManager calls EntityManager.flush() (runs dirty checking, sends SQL), then the JDBC commit, then closes the EntityManager. This means the EntityManager lifecycle is tied to the transaction — entity managed state is valid only within the transaction boundary. DataSourceTransactionManager manages raw JDBC transactions: it sets connection.setAutoCommit(false), binds the connection to the thread via TransactionSynchronizationManager, and calls connection.commit() or connection.rollback(). It knows nothing about entities or persistence contexts. The two are siblings, not subclass and superclass: both extend AbstractPlatformTransactionManager. If you use Spring Data JPA repositories, JpaTransactionManager is required, because repositories need a bound EntityManager. If you mix JdbcTemplate with JPA in the same transaction, JpaTransactionManager handles both by exposing the underlying connection to JdbcTemplate via DataSourceUtils.

**Q: What is TransactionSynchronizationManager and when would you use afterCommit?**
**Short:** afterCommit fires only once the database transaction has durably committed, making it safe for publishing events.

TransactionSynchronizationManager is a Spring infrastructure class that maintains thread-local state about the current transaction — bound resources (EntityManagers, connections), transaction name, read-only status, and registered synchronizations. Synchronizations are callbacks that fire at transaction lifecycle points: beforeCommit, afterCommit, beforeCompletion, afterCompletion. The most useful is afterCommit, which fires only after the DB transaction successfully commits. Use it to publish events, send messages to Kafka/RabbitMQ, or trigger external API calls only after you are certain the DB write is durable. This prevents the dual-write problem where you send an event but the DB later rolls back, leaving downstream consumers with data that does not exist in the source of truth.

**Q: How do you handle the case where a @Transactional service method calls another @Transactional method in a different service bean?**
**Short:** Cross-bean calls pass through the proxy, so the called method's propagation setting is correctly honored.

When the second service bean is a separate Spring-managed bean, the call goes through the proxy. The propagation behavior is determined by the @Transactional annotation on the called method. With default REQUIRED, the called method joins the existing transaction — both methods share the same transaction, commit, and rollback. With REQUIRES_NEW, the called method gets its own transaction (current one suspended). With NESTED, a savepoint is created. The key is that cross-bean calls respect propagation correctly because both beans are proxied, unlike same-bean self-invocation. However, both methods sharing a REQUIRED transaction means any unhandled exception in the inner call rolls back the entire transaction including the outer method's work.

**Q: Describe the Outbox Pattern and how it relates to Spring transactions.**
**Short:** The Outbox Pattern writes an event row in the same DB transaction, then a separate process publishes it reliably.

The Outbox Pattern solves the dual-write problem: you need to write to the DB and publish a message to a broker atomically. The Spring part is one rule: save the business entity and the OutboxEvent row in the same @Transactional method, so both commit or neither does, and let a separate relay publish the row. [Spring Messaging](../spring_messaging/spring_messaging.md) owns the relay options (polling, Debezium CDC), ordering, and duplicate handling.

**Q: What happens to @Transactional when used with @Async?**
**Short:** @Async runs on a new thread with no bound transaction, so a @Transactional async method starts its own independent one.

Spring's transaction infrastructure uses ThreadLocal to bind transaction state to the current thread, and @Async runs the method on an executor thread that has none. With @Transactional on the async method, Propagation.REQUIRED finds no transaction and starts a new, independent one. Data the caller has not committed yet is invisible to it, which is a race when the async method reads what the caller just wrote. [Spring Events and Scheduling](../spring_events_and_scheduling/spring_events_and_scheduling.md) owns @Async and shows the fix: start the async work from an @TransactionalEventListener after commit.

**Q: How do isolation levels map to database locking behavior in PostgreSQL?**
**Short:** PostgreSQL uses MVCC snapshots instead of read locks, so isolation levels govern snapshot timing, not blocking.

PostgreSQL uses MVCC (Multi-Version Concurrency Control) rather than read locks. READ_UNCOMMITTED behaves the same as READ_COMMITTED in PostgreSQL — the engine never returns dirty reads. READ_COMMITTED (default) takes a new snapshot at the start of each statement; non-repeatable reads are possible. REPEATABLE_READ takes its snapshot at the first statement of the transaction; the same query returns identical results within the transaction, and PostgreSQL's implementation is stronger than the SQL standard requires — it prevents phantom reads outright, leaving only serialization anomalies. SERIALIZABLE uses Serializable Snapshot Isolation (SSI) — no locks for reads, but tracks read/write dependencies and aborts transactions with serialization conflicts. PostgreSQL's implementation means SERIALIZABLE has less throughput impact than traditional range-locking databases, but serialization failures (40001 error code) must be handled with retry logic.

**Q: How do you test transaction boundaries and rollback behavior in Spring Boot tests?**
**Short:** Testcontainers with a real database plus TestTransaction.flagForRollback verifies rollback and propagation accurately.

Use @DataJpaTest or @SpringBootTest with a real database (Testcontainers). @Transactional on the test class wraps each test in a transaction that rolls back at the end, keeping tests isolated. To test rollback behavior: remove @Transactional from the test, call the service method that should roll back, then assert the DB state using a separate non-transactional read. For testing REQUIRES_NEW (inner tx must persist even if outer rolls back), use TestTransaction.flagForRollback() programmatically. For testing afterCommit callbacks, use a TransactionSynchronizationManager test spy or verify side effects (events fired, emails sent). Testing with embedded H2 misses PostgreSQL-specific isolation behaviors — always run isolation tests against a real Postgres instance via Testcontainers. [Spring Testing](../spring_testing/spring_testing.md) covers `@DataJpaTest`, `@ServiceConnection`, and the test-managed transaction.

**Q: Explain a scenario where a deadlock can occur in Spring transactions and how to prevent it.**
**Short:** Deadlocks arise from opposite lock-acquisition ordering across transactions; consistent ordering and timeouts prevent them.

Classic deadlock scenario: Thread A holds a lock on Row 1 and waits for Row 2. Thread B holds a lock on Row 2 and waits for Row 1. The database finds the cycle and aborts one of them: PostgreSQL checks after `deadlock_timeout` (1 s by default) and fails the victim with SQLSTATE 40P01, which Spring translates to a `PessimisticLockingFailureException` or one of its subclasses. In Spring: if two concurrent REQUIRES_NEW transactions update the same rows in different order, a deadlock is possible. For example, TransferService.transfer(A→B) locks account A then B; simultaneously, TransferService.transfer(B→A) locks account B then A — deadlock. Prevention strategies: (A) consistent lock ordering — always acquire locks in the same order (e.g., by ascending account ID). (B) timeout: spring.jpa.properties.jakarta.persistence.lock.timeout=5000 (ms) — Hibernate throws LockTimeoutException instead of waiting indefinitely. (C) reduce lock scope: use optimistic locking with @Version to avoid DB locks entirely at low contention. (D) narrow the transaction: hold the pessimistic lock for the shortest time possible.

**Q: How does the Saga pattern differ from XA transactions and when should each be used?**
**Short:** XA gives strong synchronous ACID consistency; Sagas trade that for eventual consistency with no coordinator single point of failure.

XA (two-phase commit) provides ACID consistency across multiple resources within a single distributed transaction. The transaction coordinator (JtaTransactionManager) ensures all resources commit or all roll back. It is synchronous, strongly consistent, but has high latency (two round trips), requires XA-capable drivers (not all NoSQL/cloud DBs support XA), and the coordinator is a single point of failure. The Saga pattern decomposes a distributed business transaction into a sequence of local transactions, each publishing an event or message to trigger the next step. On failure, compensating transactions undo previous steps (e.g., release inventory reservation if payment fails). Sagas provide eventual consistency, not ACID. They have no coordinator SPoF and work with any data store. Use XA when ACID is non-negotiable and the resource set is small and XA-capable (e.g., DB + JMS in a monolith). Use Saga for microservices, high-scale systems, or when using non-XA data stores (Kafka, DynamoDB, MongoDB). Eventuate Tram Sagas provides saga orchestration on Spring, and Spring Modulith's event publication registry gives the outbox half of the pattern. (See [../../java/microservices_patterns/](../../java/microservices_patterns/microservices_patterns.md) for the saga/outbox mechanics.)

**Q: What happens to a transaction when an exception is caught inside a nested `REQUIRES_NEW` call, and what is the "marked rollback-only" trap?**
**Short:** Catching an exception inside a shared REQUIRED transaction cannot clear its rollback-only mark, so commit later fails.

If an inner method runs in a *new* physical transaction (`REQUIRES_NEW`), its rollback is independent: it rolls back its own transaction and the outer one can catch the exception and continue/commit normally. But if the inner method participates in the *same* transaction (default `REQUIRED`) and throws a rollback-triggering exception, Spring marks the shared transaction `rollback-only`; even if the outer method catches the exception and tries to proceed, the eventual commit fails with `UnexpectedRollbackException` ("Transaction silently rolled back because it has been marked as rollback-only"). The lesson: catching an exception does not un-mark a transaction for rollback within the same physical transaction — to truly isolate a failing sub-operation so the caller can recover, run it in `REQUIRES_NEW`, or do not let it mark the shared transaction rollback-only.

<!-- clip caught-inner-failure-still-cannot-commit -->

**Q: A WebFlux endpoint returns `transactionalFlux.next()` and the row it inserted is gone afterwards. Why?**
**Short:** next() cancels the upstream after the first element, and since Framework 5.3 a cancel signal rolls back the reactive transaction.
Reactive transactions commit on `onComplete` and roll back on `onError`, and since Framework 5.3 they also roll back on `cancel`, because a `Subscription` cancel carries no reason and the manager cannot tell lost interest from failure. Operators such as `next()`, `take(n)`, `timeout(...)`, and a client disconnect all send cancel upstream, so a transactional `Flux` that wrote rows before emitting its first element is rolled back once `next()` has its value. Fix by consuming the full output inside the transactional boundary (`.collectList()`, or `take(n)` applied before `.as(tx::transactional)`), or by returning a `Mono` from the transactional method. The same rule makes a client that closes a streaming response early roll back the work behind it.

**Q: How does Spring manage a transaction for a reactive `Mono` pipeline when there is no thread to bind it to?**
**Short:** A ReactiveTransactionManager such as R2dbcTransactionManager stores the transaction in the Reactor subscriber Context, which follows the subscription across threads.
Imperative transactions live in `TransactionSynchronizationManager` ThreadLocals, which break when one `Mono` chain hops between Netty event-loop threads. Spring's reactive support (Framework 5.2+) uses `ReactiveTransactionManager`, with `R2dbcTransactionManager` for R2DBC, and stores the transaction and its connection in the Reactor `Context` written at subscription time, so every operator in that subscription reads the same connection whatever thread it runs on. `@Transactional` applies it automatically when the method returns `Mono`, `Flux`, or a Kotlin `Flow`; `TransactionalOperator` (auto-configured by Boot when there is one reactive manager) gives `mono.as(tx::transactional)` or `tx.execute(status -> ...)` for programmatic use. Blocking JDBC or JPA inside the chain does not join it, and a returned `Mono` that is never subscribed opens no transaction.

**Q: Does `@Transactional` still work correctly when you enable virtual threads?**
**Short:** Yes — each virtual thread has its own ThreadLocal, so transaction binding is unaffected; what changes is how many threads contend for the pool.

Yes, and the reason is worth stating precisely: `@Transactional` binds the `EntityManager` and JDBC `Connection` to the current thread via `TransactionSynchronizationManager`, which uses a `ThreadLocal`, and a virtual thread is a real thread with its own `ThreadLocal` map. Propagation, suspension and `REQUIRES_NEW` behave identically. The mechanical caveat that used to exist is also gone: `synchronized` blocks stopped pinning virtual threads to their carrier in JDK 24 (JEP 491), so an older driver's `synchronized` internals no longer freeze a carrier thread mid-transaction — monitor the `jdk.VirtualThreadPinned` JFR event at its 20 ms threshold rather than the removed `jdk.tracePinnedThreads` property. What genuinely changes is scale: the 200-thread Tomcat ceiling was quietly limiting how many requests could contend for HikariCP's ten connections, and virtual threads remove that ceiling. The transaction semantics are fine; the capacity model is not.

**Q: Why can enabling virtual threads make an application with long transactions worse?**
**Short:** It removes the thread-pool ceiling that was accidentally protecting the connection pool, moving the queue into HikariCP where metrics do not show it.

Because the thread pool was doing admission control you were not accounting for. With 200 platform threads, request 201 queued at the connector where it was visible, and at most 200 threads ever competed for a ten-connection HikariCP pool. Switch to virtual threads and ten thousand requests are all admitted and all running, competing for the same ten connections — the queue did not disappear, it moved from the connector into the pool, where your thread metrics cannot see it and every waiter sits on the default 30-second `connection-timeout` before failing. Every transaction anti-pattern gets multiplied: an external HTTP call inside a transaction, or a `REQUIRES_NEW` that holds a second connection while the first is open, was previously rate-limited by the thread ceiling. The fixes are to size HikariCP to what the database can actually serve rather than to the thread count, shorten `connection-timeout` so waiters fail fast instead of piling up, audit connection-hold time before flipping the flag, and put explicit concurrency limiting in front of the endpoint — `@ConcurrencyLimit`, a bulkhead, or a bounded executor — since something must perform admission control and it is no longer the thread pool.

---

## 13. Best Practices

1. **Annotate @Transactional at the service layer, not the repository layer.** Repository methods already have Spring Data's own transaction management. Service-layer transactions group multiple repository calls into one atomic operation.

2. **Always specify rollbackFor = Exception.class for business-critical multi-step operations.** Never rely on the RuntimeException-only default for financial, inventory, or user data operations.

3. **Keep transactions short.** Do all input validation, object construction, and external API calls BEFORE entering a transaction. The transaction scope should be only the DB writes.

4. **Never call external services (HTTP, gRPC, SMTP) inside a transaction.** External calls hold the DB connection open for the duration of the call, starving the connection pool under load.

5. **Use afterCommit callbacks for event publishing.** Publish Kafka/RabbitMQ messages only after the transaction commits to avoid publishing events whose corresponding DB data may not yet exist.

6. **Use REQUIRES_NEW for audit logging and idempotency records.** These must persist even when the business transaction rolls back.

7. **Avoid NESTED unless you specifically need savepoints and are certain JTA is not in use.** The semantics are subtle and the production behavior is harder to reason about.

8. **Use @Transactional(readOnly=true) consistently on all read-only service methods.** It is a free performance optimization with Hibernate's dirty check skip.

9. **Extract self-invoked @Transactional methods into separate Spring beans.** Self-invocation is the most common Spring transaction bug and is invisible at compile time.

10. **Monitor transaction metrics.** Export commit rate, rollback rate, and transaction duration via Micrometer. A rising rollback rate often signals a production bug before user complaints arrive.

11. **Set a sensible timeout.** Long-running transactions under lock contention cause cascading failures. @Transactional(timeout=30) prevents runaway transactions from blocking the system.

12. **Use TransactionTemplate in batch jobs, not @Transactional on the loop method.** A single transaction around a 10,000-row loop holds a connection for the entire duration and risks OOM from the first-level cache accumulating all loaded entities. Commit per-chunk with TransactionTemplate.

---

## 14. Case Study

### Scenario: Payment Processing Service with Transaction Boundary Bugs

**Context**: A fintech startup reports intermittent data inconsistencies: payments appear in the DB without corresponding audit records; occasionally, audit records exist for payments that were rejected. User balances show stale values after concurrent updates. The engineering team has been adding @Transactional annotations liberally but the bugs persist.

**Bug 1: Self-invocation hiding REQUIRES_NEW**

```java
// ORIGINAL BROKEN CODE
@Service
public class PaymentService {

    @Transactional
    public void processPayment(PaymentRequest req) {
        Payment payment = paymentRepository.save(new Payment(req));
        recordAudit(payment, "INITIATED");  // self-invocation — REQUIRES_NEW ignored

        if (fraudService.isFraudulent(req)) {
            throw new FraudException("Rejected");  // outer tx rolls back → audit lost
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    private void recordAudit(Payment payment, String status) {  // private + self-invocation
        auditRepository.save(new AuditEntry(payment, status));
    }
}
```

Fix: extract AuditService into its own bean with public @Transactional(REQUIRES_NEW) method.

**Bug 2: Checked exception swallowed, balance debit committed without credit**

```java
// ORIGINAL BROKEN CODE
@Transactional
public void transfer(Long fromId, Long toId, BigDecimal amount) {
    try {
        accountService.debit(fromId, amount);
        accountService.credit(toId, amount);  // throws InsufficientFundsException (checked)
    } catch (InsufficientFundsException e) {
        log.warn("Transfer failed: {}", e.getMessage());
        // exception swallowed — transaction commits — debit persisted, credit not
    }
}

// FIX
@Transactional(rollbackFor = InsufficientFundsException.class)
public void transfer(Long fromId, Long toId, BigDecimal amount) throws InsufficientFundsException {
    accountService.debit(fromId, amount);
    accountService.credit(toId, amount);  // exception now propagates → rollback
}
```

**Bug 3: Optimistic locking failures on concurrent balance reads**

Concurrent debit operations read the same balance (1000), both deduct 200, both write 800 — net balance should be 600. Fix: add @Version to Account entity and @Retryable on the service method.

```java
@Entity
public class Account {
    @Version
    private Long version;
    private BigDecimal balance;
}

// Spring Framework's built-in retry; the @Configuration class carries @EnableResilientMethods
@Retryable(value = ObjectOptimisticLockingFailureException.class, maxRetries = 2,
           delay = 50, multiplier = 2)
@Transactional
public void debit(Long accountId, BigDecimal amount) {
    Account account = accountRepository.findById(accountId).orElseThrow();
    if (account.getBalance().compareTo(amount) < 0) throw new InsufficientFundsException();
    account.setBalance(account.getBalance().subtract(amount));
}
```

**Bug 4: External HTTP call inside transaction depletes connection pool**

The fraud service HTTP call averages 800ms. With 10 concurrent transactions each holding a DB connection during the fraud check, the HikariCP pool (default 10) is exhausted. New requests queue and timeout.

```java
// FIX — move fraud check outside transaction
public void processPayment(PaymentRequest req) {
    // External call BEFORE transaction — no DB connection held
    boolean isFraud = fraudService.isFraudulent(req);  // 800ms HTTP call
    if (isFraud) throw new FraudException("Rejected");  // fail fast, no DB interaction

    savePaymentTransactionally(req);  // short transaction, <5ms
}

@Transactional(rollbackFor = Exception.class)
public void savePaymentTransactionally(PaymentRequest req) {
    Payment payment = paymentRepository.save(new Payment(req));
    auditService.recordAudit(payment, "COMPLETED");  // REQUIRES_NEW via separate bean
}
```

**Outcome after fixes**: Zero data inconsistencies in a 30-day post-fix monitoring window. P99 transaction duration dropped from 950ms to 12ms. Connection pool exhaustion incidents eliminated. Audit record integrity at 100% (REQUIRES_NEW correctly isolates audit writes from payment rollbacks).

---

**Expanded Case Study: Transactional Integrity in a Multi-Step Payment Settlement Pipeline**

**Scenario:** A fintech platform settles 50,000 payment transactions per hour across 4 sequential steps: (1) validate payment, (2) debit customer account, (3) credit merchant account, (4) publish settlement event to Kafka. Each step touches a different aggregate. A partial failure (debit succeeds, credit fails) causes real money imbalance. The existing code used a single `@Transactional` method wrapping all four steps — but step 4 (Kafka publish) is non-transactional and fires before the DB commits, causing duplicate events on retry.

**Scale:** 50k tx/hr = ~14 TPS sustained, peak 80 TPS during business hours. Settlement SLA: < 2s end-to-end. Postgres with `READ_COMMITTED` isolation.

```
Settlement pipeline — transactions and boundaries:

  [SettlementService.settle()]
        │
        │── TX_1 (REQUIRED) ─────────────────────────────────────────────┐
        │   validate(payment)         -- read-only check                  │
        │   accountService.debit()    -- write to accounts table          │
        │   accountService.credit()   -- write to accounts table          │
        │   outbox.record()           -- write to outbox table (same tx!) │
        └─────────────────────────────────────────────────────────────────┘
                                              │
                                              │  TX commits
                                              │
        [OutboxPoller @Scheduled]             │
              │── TX_2 (REQUIRES_NEW) ────────┘
              │   publish to Kafka
              │   mark outbox row SENT
              └──────────────────────────────────

Invariants:
  - If TX_1 rolls back: outbox row also rolls back → no Kafka event
  - If Kafka publish fails: TX_2 rolls back → outbox row stays PENDING → retried
  - Debit + credit + outbox: atomic — all succeed or all roll back
```

**Settlement service — correct transactional boundaries:**

```java
@Service
@Transactional                        // default: REQUIRED, READ_COMMITTED
public class SettlementService {

    private final AccountRepository accounts;
    private final OutboxRepository outbox;
    private final ValidationService validation;

    public SettlementResult settle(Payment payment) {
        // Step 1: validate (read-only — same tx, no separate tx overhead)
        validation.validate(payment);

        // Step 2+3: debit + credit in one atomic write
        accounts.debit(payment.customerId(), payment.amount());
        accounts.credit(payment.merchantId(), payment.amount());

        // Step 4: write to outbox table (same tx — committed atomically with above)
        outbox.record(new OutboxEvent("payment.settled", payment.id(), payment));

        return SettlementResult.success(payment.id());
    }
}
```

**Outbox poller — REQUIRES_NEW for independent retry:**

```java
@Component
public class OutboxPoller {

    private final OutboxRepository outbox;
    private final KafkaTemplate<String, Object> kafka;
    private final OutboxPublisher publisher;

    @Scheduled(fixedDelay = 500)       // poll every 500ms
    @Transactional(readOnly = true)
    public void poll() {
        outbox.findByStatus("PENDING").forEach(publisher::publish);
    }
}

@Component
public class OutboxPublisher {

    @Transactional(propagation = Propagation.REQUIRES_NEW)  // independent tx per event
    public void publish(OutboxEvent event) {
        kafka.send(event.topic(), event.payload()).get(2, SECONDS);
        outbox.markSent(event.id());
        // If kafka.send() throws, REQUIRES_NEW tx rolls back → row stays PENDING → retried
    }
}
```

**BROKEN→FIX: Kafka publish inside the settlement transaction**

```java
// BROKEN: KafkaTemplate.send() fires before DB commits
// If DB commit fails after Kafka, consumers see the event but DB has no record
@Service
@Transactional
public class SettlementService {
    public void settle(Payment p) {
        accounts.debit(p.customerId(), p.amount());
        accounts.credit(p.merchantId(), p.amount());
        // DANGER: Kafka publish here fires BEFORE the enclosing @Transactional commits!
        // On DB commit failure → Kafka already has the event → duplicate/phantom event
        kafka.send("payment.settled", p);
    }
}

// FIX: Transactional Outbox pattern (shown above)
// Publish to outbox table inside tx, then poll and publish to Kafka separately
```

**BROKEN→FIX: a REQUIRES_NEW audit reads stale balances because it cannot see the suspended transaction**

```java
// BROKEN: AuditService uses REQUIRES_NEW → suspends the outer tx and starts an
// independent one, which by definition cannot see the outer tx's uncommitted writes.
// The audit therefore records the PRE-settlement balance, not the settled one.
// Raising isolation does not help; it makes the stale snapshot stricter, not fresher.
@Transactional(propagation = Propagation.REQUIRES_NEW, isolation = Isolation.SERIALIZABLE)
public void auditSettlement(Payment p) {
    // reads accounts that the suspended tx hasn't committed yet
    BigDecimal balance = accounts.getBalance(p.customerId());  // stale!
}

// FIX: audit after the outer tx commits using @TransactionalEventListener
// Fired AFTER_COMMIT, so it sees committed state. The committed tx is still bound to the
// thread here: without REQUIRES_NEW the save joins it and is never committed.
@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
@Transactional(propagation = Propagation.REQUIRES_NEW)
public void onSettlementCommitted(SettlementCommittedEvent event) {
    auditRepository.save(new AuditEntry(event.paymentId(), Instant.now()));
}

// In SettlementService: publish event (handled AFTER_COMMIT, not immediately)
applicationEventPublisher.publishEvent(new SettlementCommittedEvent(payment.id()));
```

**BROKEN→FIX: Optimistic locking for concurrent settlement attempts**

```java
// BROKEN: two threads settle the same payment concurrently → double-debit
@Entity
public class Account {
    private BigDecimal balance;
    // No version field → last-write-wins → balance incorrect
}

// FIX: @Version for optimistic locking — second committer gets ObjectOptimisticLockingFailureException
@Entity
public class Account {
    @Version
    private Long version;

    public void debit(BigDecimal amount) {
        if (balance.compareTo(amount) < 0) throw new InsufficientFundsException();
        this.balance = balance.subtract(amount);
    }
}

// Caller retries on OptimisticLockException (Spring Framework's @Retryable + @EnableResilientMethods)
@Retryable(value = ObjectOptimisticLockingFailureException.class, maxRetries = 2)
public SettlementResult settle(Payment p) { ... }
```

**Isolation levels chosen per operation:**

| Operation | Isolation | Reason |
|---|---|---|
| Debit/credit | READ_COMMITTED (default) | Sees committed balances; performance |
| Balance check for approval | REPEATABLE_READ | Re-read must see same balance within single tx |
| Settlement audit query | READ_COMMITTED + readOnly | Read-only report; on PostgreSQL READ_UNCOMMITTED is silently treated as READ_COMMITTED, so asking for it buys nothing |
| Idempotency check | SERIALIZABLE | Must not allow two concurrent new records for same payment_id |

**Metrics and results:**
- Pre-fix: 12 duplicate settlement events per day (Kafka publish before DB commit)
- Post-fix: 0 duplicate events in 90 days (transactional outbox pattern)
- Settlement latency p99: 180ms (vs. 450ms with distributed 2PC attempt)
- Optimistic lock conflicts: 0.3% of settlements (retried successfully, max 2 attempts)
- Outbox poll lag: < 600ms from commit to Kafka delivery (500ms poll interval + 100ms Kafka)

**Interview discussion points:**

**Why is the Transactional Outbox pattern better than publishing to Kafka inside the settlement transaction?** Kafka's `KafkaTemplate.send()` is not part of the database transaction. Firing it inside `@Transactional` means the Kafka message can be sent before the DB commits (false positive) or after a partial failure (orphaned event). The outbox pattern writes a record to a DB table inside the same ACID transaction as the business data, then a separate poller reads and publishes committed records, guaranteeing at-least-once Kafka delivery only after DB commit.

**What is the difference between @TransactionalEventListener(AFTER_COMMIT) and a regular @EventListener?** A regular `@EventListener` fires synchronously within the current transaction — if the tx rolls back, the listener has already executed (side effects are permanent). `@TransactionalEventListener(AFTER_COMMIT)` fires only if the enclosing transaction successfully commits, making it ideal for sending notifications, publishing events, or triggering async workflows that must reflect committed state.

**How do you handle a Kafka publish failure in the outbox poller?** The `publish()` method runs in `REQUIRES_NEW`. If `kafka.send().get()` throws, the transaction rolls back — the outbox row stays `PENDING`. The next poll cycle retries it. After N retries (configurable), move the row to a `DEAD_LETTER` table and alert ops. This gives you exactly-once delivery semantics on the DB side with at-least-once on Kafka (consumers must be idempotent).

**When should you use REQUIRES_NEW vs NESTED propagation?** `REQUIRES_NEW` suspends the current transaction and starts a completely independent one — fully isolated, commits and rolls back independently. Use for audit writes that must persist even if the outer tx rolls back. `NESTED` uses a savepoint within the current transaction — rolls back to the savepoint on failure but the outer tx can still commit. Use when you want partial rollback within one transaction (e.g., retry a sub-step without losing all prior work). Postgres supports savepoints, but the gate is the transaction manager: `DataSourceTransactionManager` allows nesting by default, `JpaTransactionManager` does not until you set `nestedTransactionAllowed=true`, and JTA never does.

**What is the risk of REQUIRES_NEW with high transaction volume?** Each `REQUIRES_NEW` opens a new connection from the pool. If 80 settlement threads each fire a `REQUIRES_NEW` audit, that's 160 total connections — doubling HikariCP pool pressure. Size the pool accounting for nested transactions. An `@TransactionalEventListener(AFTER_COMMIT)` does not fix this by itself: it runs before the outer connection goes back to the pool, so its `REQUIRES_NEW` write still needs a second connection unless the listener is also `@Async`.

---

## Related / See Also

- [Concurrency and Context Propagation](../spring_concurrency_and_context_propagation/spring_concurrency_and_context_propagation.md): why a transaction does not follow work to another thread
- [Spring Data JDBC and JdbcClient](../spring_data_jdbc_and_jdbcclient/spring_data_jdbc_and_jdbcclient.md): SQL in the same transaction without JPA
- [Spring Data JPA](../spring_data_jpa/spring_data_jpa.md) — @Transactional on repositories
- [Spring Proxies](../spring_proxies/spring_proxies.md) — self-invocation issue
- [Case Study: Idempotent Payment API](../case_studies/design_idempotent_payment_api.md) — transactional outbox
- [Concurrency Control & Locking (Database)](../../database/concurrency_control_and_locking/concurrency_control_and_locking.md) — MVCC, gap locks, SELECT FOR UPDATE at the DB engine level
- [Consistency Models & Consensus (Database)](../../database/consistency_models_and_consensus/consistency_models_and_consensus.md) — linearizability, Raft, distributed locks, fencing tokens
- [Distributed Transactions (HLD)](../../hld/distributed_transactions/distributed_transactions.md) — 2PC/3PC coordinator failure modes, Saga orchestration/choreography, the distributed-systems view behind JTA/XA vs Saga
