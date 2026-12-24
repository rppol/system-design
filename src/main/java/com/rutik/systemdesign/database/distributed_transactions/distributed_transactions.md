# Distributed Transactions

> **See also:** [DynamoDB Deep Dive](../dynamodb_deep_dive/dynamodb_deep_dive.md) (partitions, capacity arithmetic, single-table design and Global Tables); [Design a DynamoDB Single-Table Order Service](../case_studies/design_dynamodb_single_table_order_service/design_dynamodb_single_table_order_service.md) (case study: access-pattern-first keys, hot partition keys, idempotent order placement).

## 1. Concept Overview

A distributed transaction is an atomic operation spanning multiple independent services, databases, or nodes. ACID guarantees (atomicity, consistency, isolation, durability) that are trivially enforced within a single database become fundamentally hard when data lives across service boundaries. The core challenge: no single node controls all the resources, so "commit or abort together" requires coordination, and coordination introduces failure scenarios that cannot be fully eliminated.

Distributed transactions are not a feature to add — they are a design constraint that forces architectural choices. The primary patterns are 2PC (strong consistency, high coupling), Saga (eventual consistency, loose coupling), and the outbox pattern (reliable messaging with at-least-once delivery).

For idempotent money movement across payment rails and the double-entry model behind it, see [Idempotency and Exactly-Once Money Movement](../../fintech/idempotency_and_exactly_once_money_movement/idempotency_and_exactly_once_money_movement.md) and [Double-Entry Ledger Design](../../fintech/double_entry_ledger_design/double_entry_ledger_design.md) in `fintech/`.

---

## 2. Intuition

Imagine a hotel booking: reserve a flight (airline system), a hotel (hotel system), and a car (rental system). Either all three succeed or you want none to commit. With a single database, a transaction rolls back if any step fails. Across three independent companies' systems, there is no shared transaction manager. 2PC is like getting all three companies on a phone call and making them all say "ready" before any of them confirm — but if the call drops mid-confirmation, nobody knows whether to proceed or cancel. Sagas say: book each independently, but have a cancellation protocol for each step. If the car rental fails, call the airline and hotel to cancel.

---

## 3. Core Principles

**Atomicity across boundaries requires coordination**: Any protocol that guarantees all-or-nothing across independent systems must involve communication between those systems. Communication can fail.

**The two generals problem**: It is impossible to achieve guaranteed agreement between two parties over an unreliable network. Every distributed commit protocol has a window where a crash can leave the system uncertain.

<!-- clip last-letter-may-be-lost -->

**Idempotency is the foundation**: Retry-safe operations are the prerequisite for any distributed transaction pattern. If an operation can be safely repeated without side effects, the system can recover from partial failures by retrying.

**Design for compensation over prevention**: Instead of preventing failure (impossible at scale), design each operation to have a compensating transaction that semantically reverses it.

---

## 4. Types / Architectures / Strategies

| Pattern | Consistency | Coupling | Failure Handling |
|---------|-------------|----------|-------------------|
| 2PC | Strong (ACID) | Tight | Coordinator SPOF, blocking |
| 3PC | Strong | Tight | Non-blocking, but not partition-safe |
| XA Transactions | Strong | Tight | Performance overhead, SPOF |
| Saga (Choreography) | Eventual | Loose | Compensating transactions |
| Saga (Orchestration) | Eventual | Medium | Orchestrator manages rollback |
| Outbox Pattern | Eventual | Loose | At-least-once, idempotent consumer |
| TCC (Try-Confirm-Cancel) | Strong | Medium | Reserve → confirm/cancel lifecycle |

---

## 5. Architecture Diagrams

**Two-Phase Commit (2PC)**

```mermaid
sequenceDiagram
    participant C as Coordinator
    participant A as Participant A
    participant B as Participant B

    Note over C,B: Phase 1 — Prepare
    C->>A: Prepare?
    C->>B: Prepare?
    A-->>C: Yes (ready)
    B-->>C: Yes (ready)

    Note over C,B: Phase 2 — Commit
    C->>A: Commit
    C->>B: Commit
    A-->>C: Done
    B-->>C: Done

    Note over C,B: Failure a — coordinator crashes after Phase 1
    Note over A,B: Both hold locks and block until the coordinator recovers

    Note over C,B: Failure b — B crashes during Phase 2 (A already committed)
    C->>B: retry Commit
    B-->>C: Done (recovers, replays commit)
```

Phase 1 collects a unanimous vote before Phase 2 commits; a coordinator crash between the two phases leaves both participants holding locks until the coordinator recovers — typically 30s–5min (see Section 6).

<!-- clip coordinator-dies-after-votes -->

**Saga Pattern (Orchestration)**

```mermaid
sequenceDiagram
    participant O as Orchestrator<br/>Order Service
    participant P as Payment Service
    participant I as Inventory Service
    participant S as Shipping Service

    O->>P: 1. reserve $100
    P-->>O: SUCCESS
    O->>I: 2. reserve 2 units
    I-->>O: SUCCESS
    O->>S: 3. create shipment
    S-->>O: FAILURE (warehouse closed)

    Note over O: Rollback — compensate in reverse order
    O->>I: C2. release 2 units
    O->>P: C1. release $100
```

Each step and its compensating action must be idempotent.

<!-- clip saga-undoes-backwards -->

**Outbox Pattern**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    txn[("Order DB<br/>1 txn: order + outbox<br/>status PENDING")] --> relay("Relay / CDC<br/>Debezium tails WAL<br/>or polls")
    relay -->|"publish, mark<br/>PUBLISHED"| topic@{ icon: "logos:kafka", form: "square", label: "Kafka topic<br/>order-events", pos: "b", h: 44 }
    topic --> inv("Inventory Service<br/>dedup by event_id")
    topic --> notif("Notification Service<br/>dedup by event_id")

    class txn base
    class relay mathOp
    class inv,notif io
```

The order row and its outbox event commit in the same local transaction, so the relay only ever ships events that truly happened — a broker outage just delays the publish, it never loses or fabricates one.

<!-- clip outbox-one-transaction -->

**TCC (Try-Confirm-Cancel)**

```mermaid
stateDiagram-v2
    state "Try<br/>reserve, no commit" as Try
    state "Confirm<br/>capture + decrement" as Confirm
    state "Cancel<br/>release all holds" as Cancel

    [*] --> Try
    Try --> Confirm: all reservations succeed
    Try --> Cancel: any reservation fails
    Confirm --> [*]
    Cancel --> [*]
```

TCC trades 2PC's cross-service row locks for an explicit reservation phase: Try holds a soft reservation per resource, then a single all-or-nothing decision either Confirms every resource or Cancels every hold.

---

## 6. How It Works — Detailed Mechanics

### Two-Phase Commit Deep Dive

```
2PC Protocol:

Phase 1 (Voting/Prepare):
  1. Coordinator sends PREPARE to all participants
  2. Each participant:
     a. Writes prepare log to durable storage (WAL)
     b. Acquires all necessary locks
     c. Replies VOTE-YES (ready to commit) or VOTE-NO (abort)

Phase 2 (Decision):
  3. If all VOTE-YES: coordinator writes COMMIT to its log, sends COMMIT to all
     If any VOTE-NO: coordinator writes ABORT to its log, sends ABORT to all
  4. Each participant commits/aborts, releases locks, sends ACK
  5. Coordinator completes transaction, releases coordinator log entry

Blocking problem:
  If coordinator crashes after recording COMMIT but before sending COMMIT to participants:
  - Participants are in "prepared" state with locks held
  - They cannot decide independently (coordinator decision is unknown)
  - They block until coordinator recovers (typically 30s–5min timeout)
  - During this window: locks are held, other transactions waiting on those resources are blocked

3PC adds a "pre-commit" phase to make the decision known to participants before commit:
  Phase 1: Prepare
  Phase 2: Pre-commit (participants know decision is COMMIT)
  Phase 3: Commit
  Non-blocking for coordinator crash after Phase 2
  But: not partition-safe. During a network partition, participants that time out
  on each side can decide differently (one side commits, the other aborts)
```

Two formulas explain why 2PC gets worse — not linearly, but structurally — as participants are added:

```
commit_latency  = 2 x RTT_slowest + prepare_fsync + commit_fsync
lock_hold_time  = commit_latency          (normal case)
                = coordinator_recovery    (crash case: 30s to 5min)

P(all N vote yes)     = p^N            (p = per-participant availability)
P(abort)              = 1 - p^N        (one missing "yes" is enough)
P(blocked)            = P(the coordinator dies after the votes, before it sends the decision)
```

**What the formula is telling you.** "Every participant is a serial multiplier on your failure rate and a parallel bound on your latency — you wait for the slowest one, and the whole transaction aborts if any one of them fails." The `p^N` term is the part that surprises teams: adding a third database to a 2PC transaction does not add a third of the risk, it multiplies the survival probability again.

| Symbol | What it is |
|--------|------------|
| `RTT_slowest` | Round trip to the furthest participant. Both phases pay it, hence the `2 x` |
| `prepare_fsync` | Each participant durably logging its PREPARE vote before answering |
| `p` | Probability a single participant is reachable and healthy for the whole protocol |
| `N` | Participant count. Appears as an exponent, which is the entire problem |
| `p^N` | All-must-succeed: the AND of `N` independent events |
| `lock_hold_time` | How long each participant's rows stay locked. Equals commit latency, or recovery time on a coordinator crash |

**Walk one example.** Same per-participant availability, growing the participant list:

```
  N participants   p = 0.999 each   P(all yes) = p^N   P(abort) = 1 - p^N
  --------------   --------------   ----------------   ------------------
        1              0.999            0.999000              0.1000%
        2              0.999            0.998001              0.1999%
        3              0.999            0.997003              0.2997%
        5              0.999            0.995010              0.4990%
       10              0.999            0.990045              0.9955%

  at the Section 14 volume of 5,000 orders/min = 300,000/hour:
    N = 2  ->  0.001999 x 300,000 =   600 transactions/hour abort and need a retry
    N = 3  ->  0.002997 x 300,000 =   899 transactions/hour
    N = 5  ->  0.004990 x 300,000 = 1,497 transactions/hour

  and the latency, with prepare/commit fsync = 0.5 ms each:
    all participants on one LAN, RTT = 1 ms
      2 x 1 + 0.5 + 0.5 = 3.0 ms       locks held 3.0 ms
    one participant in another region, RTT = 50 ms
      2 x 50 + 0.5 + 0.5 = 101.0 ms    locks held 101.0 ms      (34x longer)
```

**The number that actually causes the outage is none of the above.** An abort releases the locks at once, so it costs one retry. Look at the crash row of `lock_hold_time` instead. Normally locks are held for 3ms; when the coordinator dies between phases they are held for the full recovery timeout, 30s to 5min. At 300,000 transactions/hour that is 5,000 transactions/minute arriving at rows that are locked for up to 5 minutes — the queue does not drain, it grows, and every service touching those rows stalls behind it. A coordinator crash is much rarer than an abort, but one crash holds every prepared row for up to 300 seconds. That gap between the average case and the tail case is why Section 9 says to avoid 2PC across services you do not control.

### XA Transactions in Java

```java
// JTA (Java Transaction API) — standard XA interface
@Transactional  // JTA transaction manager coordinates 2PC
public void transferMoney(long fromAccount, long toAccount, BigDecimal amount) {
    // XA resource 1: main database
    accountRepository.debit(fromAccount, amount);

    // XA resource 2: audit database
    auditRepository.logTransfer(fromAccount, toAccount, amount);

    // XA resource 3: a JMS broker with XA support (for example ActiveMQ Artemis).
    // Kafka has no XA support, so it cannot join this transaction: that gap is why
    // the outbox pattern exists.
    jmsTemplate.convertAndSend("transfers", new TransferEvent(fromAccount, toAccount, amount));

    // JTA coordinates 2PC across all three XA resources
    // If any fails in prepare phase, all are rolled back
}
// Performance cost: 2-3x overhead vs single-resource transaction
// Each XA resource holds locks during prepare phase
// Network failure during phase 2 → blocking
```

### Saga Pattern — Choreography vs Orchestration

**Choreography**: Each service publishes events; downstream services react to events and publish their own. No central coordinator.

```mermaid
sequenceDiagram
    participant O as Order Service
    participant P as Payment Service
    participant I as Inventory Service
    participant S as Shipping Service

    O->>P: OrderCreated
    Note over P: charges card
    P->>I: PaymentProcessed
    Note over I: reserves stock
    I->>S: StockReserved
    Note over S: creates shipment

    Note over S: Failure — shipment creation fails
    S->>I: ShipmentFailed
    S->>P: ShipmentFailed
    S->>O: ShipmentFailed
    Note over I: releases stock
    Note over P: refunds card
    Note over O: marks order Failed
```

Tradeoff: no single place to see the saga state; harder to debug; cyclic event dependencies.

**Orchestration**: A central orchestrator service drives the saga.

```java
// Saga orchestrator state machine
public class OrderSagaOrchestrator {

    public void execute(CreateOrderCommand cmd) {
        SagaState state = sagaRepository.create(cmd.orderId());

        try {
            // Step 1: Payment
            PaymentResult payment = paymentService.reserve(cmd.userId(), cmd.amount());
            state.recordStep("PAYMENT_RESERVED", payment.reservationId());

            // Step 2: Inventory
            InventoryResult inventory = inventoryService.reserve(cmd.items());
            state.recordStep("INVENTORY_RESERVED", inventory.reservationId());

            // Step 3: Shipping
            ShipmentResult shipment = shippingService.createShipment(cmd.address());
            state.recordStep("SHIPMENT_CREATED", shipment.trackingId());

            // All succeeded
            state.complete();

        } catch (StepFailedException e) {
            // Compensate in reverse order
            compensate(state);
        }
    }

    private void compensate(SagaState state) {
        // Compensation must be idempotent and retryable
        if (state.hasStep("INVENTORY_RESERVED")) {
            inventoryService.release(state.get("INVENTORY_RESERVED"));
        }
        if (state.hasStep("PAYMENT_RESERVED")) {
            paymentService.refund(state.get("PAYMENT_RESERVED"));
        }
        state.markFailed();
    }
}
```

**Idempotent compensating transactions**: Every compensation must be idempotent. A refund called twice must not refund twice. Store a compensation ID and check for its presence before executing:

```sql
-- Idempotent compensation in Payment Service
INSERT INTO refunds (order_id, compensation_id, amount)
VALUES (12345, 'comp-abc-123', 100.00)
ON CONFLICT (compensation_id) DO NOTHING;
-- If called twice, the second call is a no-op
```

### Sagas Are ACD — There Is No Isolation

The single most under-taught property of a saga: each step commits locally, so every
*other* transaction in the system can see the half-finished saga. A saga gives you
Atomicity (eventually, via compensation), Consistency and Durability — but not
Isolation. The literature calls this **ACD**, and the anomalies are the familiar
ANSI ones, arriving from a direction SQL isolation levels cannot defend against:

| Anomaly | How a saga produces it |
|---------|------------------------|
| Lost update | Saga A reads a balance at step 1, a concurrent write changes it, saga A overwrites at step 3 |
| Dirty read | Another transaction reads the inventory reservation that step 2 made and step 3 is about to compensate away |
| Fuzzy / non-repeatable read | The saga reads the same row at step 1 and step 4 and gets different values |

The dirty read is the expensive one, because it can escape the system: a customer is
emailed "order confirmed" off a state that is compensated thirty seconds later.

Because no database can help here, the fixes are application-level **countermeasures**.
Get the lineage right, because it is a common interview mis-citation: the saga itself is
Hector Garcia-Molina and Kenneth Salem, "Sagas", SIGMOD 1987, and that paper does *not*
name these four. The countermeasures come from Lars Frank and Torben U. Zahle, "Semantic
ACID properties in multidatabases using remote procedure calls and update propagations"
(*Software: Practice and Experience* 28(1), 1998), and are catalogued under these names in
Chris Richardson's *Microservices Patterns*, §4.3:

- **Semantic lock** — the saga sets an in-band flag (`order.status = PENDING`,
  `payment.state = AUTHORIZED`) that tells every other reader "this row is mid-saga."
  Readers must then decide: block, fail, or show the pending state honestly. This is
  the workhorse; the `PENDING` status in the Section 14 code IS a semantic lock.
- **Commutative updates** — design steps so order does not matter. `balance = balance - 100`
  commutes with its own compensation `balance = balance + 100`; `balance = 400` does not.
  This eliminates lost updates outright.
- **Pessimistic view** — reorder the saga so the risky step runs last, shrinking the
  window in which a dirty read can be observed.
- **Reread value** — before writing, re-read the row and verify it has not changed
  since the saga read it; abort and restart the saga if it has. This is optimistic
  concurrency control applied across the saga rather than inside one transaction.

The design rule that falls out: **never expose a saga's intermediate state as if it
were final.** Model the in-progress state explicitly in the domain (`PENDING`,
`AWAITING_PAYMENT`) rather than letting a half-applied saga masquerade as a completed one.

Sagas and 2PC add up their latency in opposite ways, and the comparison decides which one is actually faster for a given workflow:

```
saga_latency        = sum(step_1 .. step_k)              (strictly sequential)
compensation_cost   = sum(step_j .. step_1)  for j = failed step - 1
worst_case          = saga_latency + compensation_cost
inconsistency_window = time from step failure to last compensation acknowledged

2PC_latency         = 2 x RTT_slowest                    (participants run in parallel)
```

**In plain terms.** "A saga pays for each step one after another because each step depends on the last one succeeding; 2PC asks everyone at once and waits for the slowest reply." That means 2PC is often the *lower-latency* option, and sagas are chosen despite being slower — for failure isolation, not for speed.

| Symbol | What it is |
|--------|------------|
| `step_i` | Latency of one saga step: the service call plus its local commit |
| `k` | Number of forward steps in the saga |
| `j` | Index of the last step that succeeded; compensations run from `j` back to `1` |
| `RTT_slowest` | The furthest participant in 2PC; the parallel fan-out waits only for this one |
| `inconsistency_window` | How long the system is visibly half-committed. The real cost of choosing saga |
| Backoff sum | `base x (2^n - 1)` for `n` doublings — how long a retrying compensation runs |

**Walk one example.** The Section 5 saga — payment, inventory, shipping — where shipping fails:

```
  step                latency   cumulative
  -----------------   -------   ----------
  1. reserve payment    40 ms       40 ms
  2. reserve stock      60 ms      100 ms
  3. create shipment    50 ms      150 ms   <- FAILS here

  forward path total  = 40 + 60 + 50 = 150 ms
  compensations (reverse, steps 2 then 1):
    C2. release stock   60 ms
    C1. release payment 40 ms
  compensation_cost   = 60 + 40 = 100 ms

  worst case          = 150 + 100 = 250 ms
  inconsistency window= 100 ms  (payment held while stock is being released)

  same three services under 2PC, slowest participant RTT = 60 ms:
    2 x 60 = 120 ms       -> 150 / 120 = 1.25x FASTER than the saga's happy path
```

2PC wins the stopwatch and still loses the argument. During those 120ms it holds locks in all three databases, and if the coordinator dies the locks stay held for minutes (previous section); the saga holds no cross-service lock at any instant, so a shipping-service outage delays one order rather than freezing the inventory table.

**The 100ms inconsistency window is the optimistic number.** It assumes both compensations succeed on the first try. When a compensation target is down, the retry schedule sets the real window:

```
  exponential backoff from 100 ms, doubling:
    attempt   wait      elapsed
    -------   -------   -------
       1      0.1 s      0.1 s
       3      0.4 s      0.7 s
       5      1.6 s      3.1 s
       8     12.8 s     25.5 s

  a payment service down for 5 minutes leaves the order in a compensating state
  for 5 minutes -- 3,000x the 100 ms happy-path window
```

That distribution — a tight median with a very long tail — is why Section 13 says compensations must be retryable *indefinitely*, and why Section 12's answer on stuck sagas is about dashboards and dead-letter queues rather than about tuning the retry count.

### Outbox Pattern

```java
@Service
@Transactional  // Single database transaction
public class OrderService {

    public Order createOrder(CreateOrderRequest req) {
        // Main business operation
        Order order = orderRepository.save(new Order(req));

        // Outbox entry in SAME transaction — atomic with order creation
        outboxRepository.save(OutboxEvent.builder()
            .id(UUID.randomUUID())
            .aggregateType("Order")
            .aggregateId(order.getId().toString())
            .eventType("OrderCreated")
            .payload(objectMapper.writeValueAsString(order))
            .status(OutboxStatus.PENDING)
            .createdAt(Instant.now())
            .build());

        return order;  // Both committed or both rolled back
    }
}
```

**Outbox relay options**:

1. **Polling relay**: A background thread queries `WHERE status = 'PENDING'` every 100–500ms, publishes to Kafka, marks as PUBLISHED. Simple but 100–500ms latency, polling overhead.

2. **CDC relay (Debezium)**: Tails the database WAL, detects `INSERT INTO outbox`, publishes to Kafka. Near-zero latency (< 100ms), no polling overhead, but requires Debezium infrastructure.

```
Debezium outbox setup:
  debezium-connector configured to monitor: outbox table
  transforms:
    - io.debezium.transforms.outbox.EventRouter
  Event router maps: aggregate_type → Kafka topic, payload → message value
  Message key = aggregate_id (ensures ordering for same aggregate)
```

### Inbox (Idempotent Consumer) Pattern

The receiving service may receive the same event twice (Kafka at-least-once delivery). The inbox pattern deduplicates:

```sql
-- Inbox table in Inventory Service
CREATE TABLE processed_events (
    event_id UUID PRIMARY KEY,
    processed_at TIMESTAMPTZ DEFAULT now()
);

-- Inventory Service consumer: claim the event and apply it in ONE statement.
-- A data-modifying CTE keeps claim and effect atomic without a stored procedure.
WITH claimed AS (
    INSERT INTO processed_events (event_id) VALUES (:event_id)
    ON CONFLICT (event_id) DO NOTHING
    RETURNING event_id
)
UPDATE inventory
SET reserved = reserved + :quantity
WHERE sku = :sku
  AND EXISTS (SELECT 1 FROM claimed);
-- On a redelivery the INSERT conflicts, `claimed` is empty, the UPDATE matches
-- zero rows, and the statement is a no-op → idempotent
```

### Distributed Locks

```
Implementation options:
  Redis Redlock:     SET key value NX PX ttl (or Redlock with N/2+1 Redis nodes)
  PostgreSQL:        SELECT pg_advisory_lock(lock_id)
  ZooKeeper:         Ephemeral sequential nodes (lowest node = lock holder)
  etcd:              Lease-based locks with TTL

Redlock controversy (Kleppmann critique):
  Problem: If lock TTL expires while holder is doing work (GC pause, slow disk),
  a second client acquires the lock. Both clients now hold the lock simultaneously.
  Solution: Fencing tokens
    - Lock server issues monotonically increasing token with each lock grant
    - Clients include token in every write
    - Storage layer rejects writes with token < last seen token
    - Guarantees only the latest lock holder's writes succeed

PostgreSQL advisory lock (session-scoped):
  SELECT pg_advisory_lock(42);     -- blocks if held by another session
  -- ... critical section ...
  SELECT pg_advisory_unlock(42);   -- must unlock or session close releases
  -- Risk: if connection dies, lock is auto-released (safe)
  -- If server crashes with lock held, it is auto-released on recovery

PostgreSQL advisory lock (transaction-scoped):
  SELECT pg_advisory_xact_lock(42);  -- auto-released at transaction end
  -- Better: no forget-to-unlock bug
```

```mermaid
sequenceDiagram
    participant A as Client A
    participant B as Client B
    participant L as Lock Server
    participant St as Storage

    A->>L: acquire lock (ttl)
    L-->>A: granted, token 33
    Note over A: GC pause / slow disk —<br/>A stalls past ttl

    Note over L: TTL expires
    B->>L: acquire lock (ttl)
    L-->>B: granted, token 34

    B->>St: write (token 34)
    St-->>B: accepted, highest token is now 34

    Note over A: A resumes, unaware<br/>lock was reassigned
    A->>St: write (token 33)
    St-->>A: rejected, 33 is below 34
```

The lock's TTL expires mid-pause, so both clients briefly believe they hold it. The storage layer resolves this, not the lock: it accepts client B's token 34, and when client A wakes up, its token 33 is lower than one that the storage has seen, so the write is rejected.

<!-- clip lock-pause-fencing-token -->

### How Real Distributed Databases Actually Commit — Percolator, Spanner, CockroachDB, Calvin

Everything above is the *application-level* view: your services own separate databases and you
choose between 2PC, a saga, and an outbox. A distributed SQL engine solves the same problem one
layer down, inside a single logical database, and the four canonical designs are worth knowing
because each one attacks a different weakness of textbook 2PC. This is the database-internals
counterpart to [`../../hld/distributed_transactions/distributed_transactions.md`](../../hld/distributed_transactions/distributed_transactions.md)'s
system-design view; product-level detail lives in
[`newsql_and_distributed_sql`](../newsql_and_distributed_sql/newsql_and_distributed_sql.md).

**Percolator (Google, 2010)** runs 2PC as a *client-side* protocol over Bigtable, with no
dedicated coordinator process at all. Each row carries `lock`, `write` and `data` column
families. The client picks one of its writes as the **primary**; prewrite places a lock on
every row, then the commit point is a single atomic write of the primary's commit record.
Every other row's lock is cleaned up lazily — a later reader that finds a secondary lock
walks to the primary to learn whether the transaction committed. Timestamps come from a
central **timestamp oracle (TSO)**. The weakness it removes is the coordinator as a separate
failure domain; the weakness it keeps is the TSO as a central dependency. TiDB's transaction
model is directly Percolator-derived.

**Spanner (Google, 2012)** keeps 2PC but makes each participant a **Paxos group** rather than a
single node. One of these groups is also the coordinator. That is the whole trick: classic 2PC blocks when
one machine dies between the votes and the decision, and a Paxos group elects a new leader and continues. On top of that, Spanner
uses **TrueTime commit-wait** for external consistency: after choosing commit timestamp `T`, the
leader waits until `TT.now().earliest > T` (roughly 1–7 ms) so no later transaction can be
assigned an earlier timestamp. So Spanner pays 2PC's round trips but not its blocking risk.

**CockroachDB** has no TrueTime, so it uses hybrid logical clocks plus an **uncertainty
interval**: a read that lands inside another transaction's uncertainty window restarts at a
higher timestamp rather than returning a possibly-stale value. Its commit protocol is
**Parallel Commits**, which collapses 2PC's two sequential consensus round trips into one. The
coordinator writes the transaction record in a `STAGING` state listing every in-flight write key,
and issues all the writes concurrently. A transaction is *implicitly committed* the moment its
record is `STAGING` **and** every listed write has achieved consensus — no second round trip is
needed to say so. A reader that encounters a `STAGING` record runs the recovery procedure: check
each listed write, mark the transaction `COMMITTED` if all succeeded and `ABORTED` if any is
missing. That slow path only runs when the original coordinator died, so the common case costs
one consensus round trip instead of two.

**Calvin (Yale, 2012)** removes 2PC entirely by making execution **deterministic**. A sequencing
layer establishes a single global order of transactions *before* anything executes; every replica
then runs that same order and, because execution is deterministic, arrives at the same state
without any agreement protocol at commit time. The cost is that a transaction's full read/write
set must be known up front, which makes interactive, multi-round transactions awkward. FaunaDB was
the best-known Calvin-derived system; Fauna shut down its hosted service in 2025.

| Design | Commit mechanism | What it removes | What it costs |
|---|---|---|---|
| Percolator | client-driven 2PC, primary-lock commit point | the coordinator as a failure domain | a central timestamp oracle; lazy lock cleanup |
| Spanner | 2PC where every participant is a Paxos group | 2PC's blocking when one machine dies | commit-wait latency bounded by clock uncertainty |
| CockroachDB | Parallel Commits (`STAGING` + implicit commit) | one of 2PC's two consensus round trips | read restarts from clock uncertainty; recovery path |
| Calvin | deterministic pre-ordering, no commit-time agreement | 2PC altogether | read/write set must be known before execution |

---

## 7. Real-World Examples

**Uber** (orchestrated saga): Uber built and open-sourced Cadence, a durable workflow engine, precisely because a ride spans driver assignment, trip lifecycle, payment and rating across many services and databases. Uber's own write-up names the saga pattern as the way to standardize the compensation APIs a workflow rolls back with.

**Conductor OSS** (orchestration engine): Originally built at Netflix for microservice workflow orchestration; Netflix archived its repository in December 2023 and the project is now maintained by Orkes and the Conductor OSS community. Each workflow step is a task; the orchestrator retries failed steps and runs compensations.

**E-commerce order flows** (choreographed saga): The canonical choreography shape — payment, warehouse pick, and shipping as separate services, with failures publishing compensating events (payment release, warehouse unwind). Treat this as the archetype rather than a specific retailer's published architecture.

**Debezium + Outbox** (Red Hat): Debezium ships an Outbox Event Router single-message transform, the reference implementation for CDC-based reliable messaging without polling.

---

## 8. Tradeoffs

| Pattern | Consistency | Latency | Complexity | Rollback | Use case |
|---------|-------------|---------|------------|----------|----------|
| 2PC | Strong ACID | High | Medium | Automatic | Same-org services |
| Saga | Eventual | Low | High | Compensating | Microservices |
| Outbox | Eventual | ~100ms | Medium | N/A (events) | Reliable messaging |
| TCC | Strong | Medium | High | Cancel phase | Financial reserves |

---

## 9. When to Use / When NOT to Use

**Use 2PC when**: Operations span multiple databases owned by the same team/org, latency tolerance is high, blocking on coordinator failure is acceptable, and dataset is small enough that lock contention during prepare is manageable.

**Use Saga when**: Operations cross service boundaries in a microservices architecture, services are owned by different teams, long-running workflows (minutes to hours), and eventual consistency is acceptable for the business operation.

**Use outbox when**: A service must reliably publish events after committing a local transaction. The outbox guarantees that if the transaction commits, the event will eventually be published, even if the broker is temporarily unavailable.

**Avoid 2PC across microservices**: Network failures, independent deployments, and service-specific databases make 2PC impractical across microservice boundaries. The blocking failure mode is unacceptable for distributed systems at scale.

---

## 10. Common Pitfalls

**2PC coordinator is a single point of failure**: Team uses JTA/XA for a "simple" distributed transaction. The transaction manager crashes mid-commit. All participants are stuck in prepared state with locks held for the timeout period (5 minutes). All services that need those rows are blocked. Fix: never use 2PC across services you don't fully control; use saga + outbox instead.

**Non-idempotent compensating transactions**: Saga's payment refund service has a bug — it does not check if a refund already exists. A network retry causes the refund to fire twice: the customer receives a double refund. Fix: always store and check a compensation/idempotency key before executing compensation.

**Outbox table not cleaned up**: The outbox table grows without bound. A background poller publishes events and marks them PUBLISHED but never deletes them. After 6 months, the outbox table has 500M rows. Reads slow to a crawl. Fix: add a periodic cleanup job (`DELETE FROM outbox WHERE status = 'PUBLISHED' AND created_at < now() - interval '7 days'`).

**Saga stuck in intermediate state**: The orchestrator crashes mid-saga. The saga state is stored in memory, not database. On restart, no record of in-progress sagas. Reservations are held indefinitely. Fix: saga state must be persisted durably (database) with each step result before proceeding to the next step. Resume from last checkpoint on restart.

**Inbox table unbounded growth**: The inbox (processed events) table grows without bound. After a year: 1B rows. The primary-key lookup is still O(log N), but the tree gains a level and the index stops fitting in the buffer pool, so what used to be a cached probe becomes a physical read on every consumed message. Fix: expire inbox entries after the message delivery window (typically 7 days, matching Kafka retention), using a TTL or periodic cleanup.

---

## 11. Technologies & Tools

| Tool               | Purpose                                         |
|--------------------|-------------------------------------------------|
| Debezium           | CDC-based outbox relay from DB WAL to Kafka     |
| Apache Kafka       | Message broker for saga events                  |
| Conductor OSS      | Saga orchestration engine (Orkes / community)    |
| Temporal.io        | Durable workflow execution (saga as code)       |
| Apache Camel       | Saga pattern integration                        |
| Spring Integration | Outbox pattern with Spring Data                 |
| Eventuate Tram     | Framework for saga + outbox pattern (Java)      |
| Seata              | Distributed transaction framework (Java/Go)     |
| JTA / Atomikos     | XA/2PC transaction manager for Java             |

---

## 12. Interview Questions with Answers

**Q: Why is 2PC considered an anti-pattern in microservices?**
**Short:** After the yes votes each participant holds its locks until it hears the decision, so a dead coordinator blocks all of them until it recovers.

2PC requires all participants to hold locks during the prepare phase. In a microservices architecture, services have independent deployment cycles and can be unreachable for valid operational reasons (deployment, crash, network partition). An unreachable participant in phase 1 aborts the whole transaction. A coordinator that dies after the votes is worse: all participants block with locks held until it recovers. This makes 2PC incompatible with the independent failure domain requirement of microservices. Additionally, 2PC requires all participants to implement the XA interface, which constrains technology choices. Sagas with compensating transactions are the preferred alternative.

**Q: How does the Saga pattern handle partial failures?**
**Short:** A saga compensates by running reverse-order compensating transactions for every step that already completed before the failure.

The saga executes each step as a local transaction. If a step fails, the saga triggers compensating transactions for all previously completed steps, in reverse order. Compensation is designed to semantically undo each step (e.g., release a payment reservation). The critical requirements: (1) each step must be atomic within its service, (2) each compensating transaction must be idempotent (safe to retry on failure), (3) the orchestrator or event choreography must track saga state durably so it can resume after crashes. Sagas accept that there is a window of inconsistency (between step failure and completion of all compensations).

**Q: What is the outbox pattern and how does it guarantee at-least-once delivery?**
**Short:** The outbox pattern commits the domain event and business change in one transaction, so a relay can retry publishing without ever losing the event.

The outbox pattern stores domain events in an `outbox` table within the same database transaction as the business operation. Since both the business data change and the outbox row are committed atomically, there is no possibility of committing the order without recording the event, or recording the event without the order. A relay process (polling or CDC via Debezium) reads the outbox table and publishes events to the message broker. At-least-once delivery is guaranteed because if publishing fails, the relay retries until the broker acknowledges. The consumer must be idempotent (inbox pattern) to handle duplicate deliveries.

**Q: How do you implement idempotent compensating transactions?**
**Short:** Idempotent compensations use a unique compensation ID with an INSERT ... ON CONFLICT DO NOTHING so retries have no extra effect.

Every compensating transaction must be idempotent: calling it multiple times has the same effect as calling it once. Implementation: include a unique compensation ID (derived from the saga ID and step number) in each compensation request. The compensated service stores this ID when executing and returns success without re-executing if it has already processed this ID. Example: `INSERT INTO refunds (compensation_id, amount) VALUES (:id, :amount) ON CONFLICT (compensation_id) DO NOTHING`. The conflict is a no-op, not an error. This pattern makes compensating transactions safe to retry unconditionally.

**Q: What is the TCC (Try-Confirm-Cancel) pattern?**
**Short:** TCC reserves resources in a Try phase, then either Confirms or Cancels all of them, giving strong consistency without holding cross-service locks.

TCC is a distributed transaction pattern with three phases per resource: (1) Try: reserve resources tentatively (hold payment authorization, reserve inventory quantity) without actually committing. (2) Confirm: if all Tries succeed, confirm all resources (capture payment, decrement inventory). (3) Cancel: if any Try fails, cancel all tried resources (release payment authorization, release reserved inventory). TCC provides strong consistency (either all Confirm or all Cancel) without holding database row locks across service calls. The trade-off: each resource must implement all three operations explicitly, which is more development effort than saga compensation.

**Q: What is Temporal.io and how does it simplify distributed transactions?**
**Short:** Temporal persists workflow execution as events so orchestration state survives crashes and resumes automatically without custom recovery code.

Temporal is a durable workflow engine that makes saga orchestration reliable by persisting the execution state of workflow code as events. If the workflow (orchestrator) crashes mid-execution, it replays from the last recorded event, resuming exactly where it left off without the developer writing explicit state recovery logic. Each "activity" (service call) is retried automatically with configurable policies. Workflows are written as plain code (Go, Java, TypeScript, Python, .NET) but execute with durable state, making saga orchestration look like sequential code rather than complex state machines. Compensation is implemented as explicit cancel activities triggered on workflow failure.

**Q: How does the Redlock algorithm work and why is it controversial?**
**Short:** Redlock is controversial because a paused lock holder can miss its TTL and let two clients both believe they hold the same lock.

Redlock acquires a lock across N totally independent Redis masters — the reference algorithm uses N=5, but N is a deployment choice, not a fixed requirement. The client sends `SET key value NX PX ttl` to all N nodes in parallel and starts a timer. The lock counts as acquired only if N/2+1 or more nodes replied success AND the elapsed acquisition time is still less than the lock validity time. The remaining validity is `ttl - elapsed_time`, minus a small allowance for clock drift between nodes. Martin Kleppmann's critique: if the lock holder pauses (JVM GC, OS preemption) for longer than the TTL, the lock expires and another client acquires it. Both clients now believe they hold the lock. Redlock cannot prevent this without fencing tokens because it relies on wall-clock time across nodes with independent clocks. The safe alternative is to pair distributed locks with fencing tokens that the protected resource can validate.

**Q: What is a fencing token and how does it prevent split-brain writes?**
**Short:** A fencing token is a monotonically increasing number that lets the protected resource reject writes from an older, expired lock holder.

A fencing token is a monotonically increasing number issued by the lock server each time a lock is granted. The client includes the token in every write request to the protected resource. The storage layer (database, file system) tracks the highest token it has seen and rejects writes with a lower token. If client A holds lock token 33 but pauses, token 34 is issued to client B. When A resumes and sends a write with token 33, the storage rejects it because token 34 is already known. This guarantees that even if two clients simultaneously believe they hold the lock, only the most recent lock holder's writes succeed.

**Q: What is the difference between saga choreography and saga orchestration?**
**Short:** Choreography has services react to each other's events with no coordinator, while orchestration uses a central process to drive and track each step.

In choreography, there is no central coordinator. Each service reacts to events published by previous services and publishes its own events. Services are decoupled — no service knows about the others. Trade-off: event dependencies form implicit workflows that are hard to visualize and debug. Adding a new step requires modifying event handlers in multiple services. In orchestration, a central orchestrator drives the workflow, calling each service in sequence and tracking state. The workflow is visible in one place and easier to debug and modify. Trade-off: the orchestrator becomes a bottleneck and single point of deployment. For simple, stable workflows: orchestration. For complex event-driven ecosystems with many independent teams: choreography.

**Q: What isolation guarantee does a saga give, and how do you compensate for what it lacks?**
**Short:** A saga is ACD, not ACID, because every step commits locally and becomes visible before the saga finishes, so it gives no isolation guarantee.

A saga is ACD, not ACID — it gives atomicity, consistency and durability, but no isolation, because every step commits locally and is immediately visible to everyone else. That exposes the classic anomalies from an angle no isolation level can block: lost updates, dirty reads of state a compensation is about to undo, and non-repeatable reads across steps. The dirty read is the one that escapes the system — a confirmation email sent off an order that gets compensated away thirty seconds later. Because the database cannot help, you apply application-level countermeasures: a semantic lock (an explicit `PENDING` / `AUTHORIZED` status that warns every other reader the row is mid-saga), commutative updates (`balance = balance - 100` rather than `balance = 400`, so order stops mattering and lost updates vanish), a pessimistic view (reorder steps so the risky one runs last and the exposure window shrinks), and reread-value checks (verify the row is unchanged before writing, abort the saga if not). The design rule is to model the in-progress state explicitly in the domain rather than let a half-applied saga look like a finished one.

**Q: How do you handle a saga that gets stuck in a partially completed state?**
**Short:** A stuck saga is recovered by retrying compensations with backoff, escalating to a dead-letter queue, and eventually allowing manual intervention.

Sagas can get stuck when the compensating transaction itself fails (e.g., the payment service is down when the inventory compensation triggers a payment release). Recovery strategies: (1) Retry compensations with exponential backoff — eventually the downstream service recovers. (2) Dead-letter queue: after N retries, send the stuck saga to a dead-letter topic for manual review. (3) Manual intervention: an operations dashboard shows stuck sagas with their last step and error; an operator can trigger retry or force-complete. (4) Timeout-based compensation: if a saga is in a partial state for longer than a business-defined SLA, automatically trigger full compensation. Always monitor the count of stuck sagas in production.

**Q: What are idempotency keys and how do you implement them?**
**Short:** An idempotency key is a client-supplied UUID the server stores with its result so a retried request returns the cached response instead of re-executing.

An idempotency key is a client-provided UUID that uniquely identifies a specific operation attempt. The server stores the idempotency key and its result on first execution; subsequent requests with the same key return the cached result without re-executing. Implementation:
```sql
CREATE TABLE idempotency_keys (
    key UUID PRIMARY KEY,
    request_hash TEXT NOT NULL,
    response_body JSONB,
    status INT,
    created_at TIMESTAMPTZ DEFAULT now(),
    expires_at TIMESTAMPTZ DEFAULT now() + interval '24 hours'
);
```
On receiving a request: (1) Claim the key atomically with `INSERT ... ON CONFLICT (key) DO NOTHING RETURNING key`. A separate "check, then execute" lets two concurrent retries both see no key and both execute. (2) If the insert returned a row, this request owns the key: execute the operation, store the response and status on that row, and return it. (3) If it returned nothing, the key exists: return the stored response, or 409 while the first attempt is still running, and reject the request if its `request_hash` differs from the stored one. The key expires after 24 hours (or business-appropriate window). Client generates the key (UUID v4) and retries with the same key on network errors.

**Q: How does the outbox pattern differ from direct Kafka publishing?**
**Short:** The outbox pattern avoids the dual-write problem because the event row persists in the database even if the broker publish briefly fails.

Direct publishing: write to DB, then publish to Kafka as two separate operations. If the DB commit succeeds but Kafka publish fails (Kafka down, network error, process crash), the event is lost — the DB change happened but the event was never delivered. This is the dual-write problem. Outbox pattern: write to DB and outbox table in one transaction, then separately publish from outbox. If Kafka publish fails, the outbox row is still there; the relay retries until successful. The event is guaranteed to be published eventually as long as the relay is running, because the outbox row persists across crashes.

**Q: What is the XA transaction protocol and what are its performance characteristics?**
**Short:** XA coordinates two-phase commit across resource managers but holds row locks through an extra network round trip, roughly doubling transaction overhead.

XA is the standard system-level interface between a transaction manager and multiple resource managers such as databases and message queues. It is defined by the X/Open CAE Specification "Distributed Transaction Processing: The XA Specification" (Document C193, published 1991, now maintained by The Open Group) — not by ISO/IEC 10026, which is the separate OSI TP standard for how transaction-processing systems talk to each other. The transaction manager coordinates 2PC using XA calls: `xa_start`, `xa_end`, `xa_prepare`, `xa_commit`/`xa_rollback`. Performance characteristics: each participant holds row locks from xa_prepare until xa_commit is received — typically an additional network RTT. With 2 participants on LAN: +2–5ms per transaction. With participants across data centers: +50–200ms. XA also requires stateful connections (each resource must be addressed by the same connection that called xa_start), reducing connection pool effectiveness. Overhead typically 2–3x compared to single-resource transactions.

**Q: How do you detect and handle saga compensation failures?**
**Short:** Compensation failures are logged per saga step and alerted after repeated retries, escalating to a dead-letter state for manual resolution.

Compensation failures must be logged with the saga ID, step, attempt number, and error. An alert fires when compensations exceed N retries (e.g., 10 retries over 30 minutes). The compensation enters a dead-letter state visible in a dashboard. Resolution: (1) Automated: fix the downstream service, then trigger saga retry from the compensation step (saga resumes rather than starts over). (2) Manual: operator reviews the stuck compensation, determines if it can be safely skipped (e.g., the resource was already cleaned up externally), and marks it complete in the saga state store. Key metric: number of sagas in compensation failure state — alert if non-zero for > 30 minutes.

**Q: How does Debezium relay the outbox pattern with CDC?**
**Short:** Debezium reads outbox inserts from the PostgreSQL WAL via logical replication and publishes them to Kafka only after the broker acknowledges.

Debezium connects to PostgreSQL as a logical replication client using the `pgoutput` plugin. It receives WAL change events, including inserts to the outbox table. The Debezium Outbox Event Router transformation inspects each insert, extracts the `aggregate_type` (maps to Kafka topic), `aggregate_id` (maps to Kafka message key, ensuring ordering), `event_type` and `payload` (message content). The event is published to the corresponding Kafka topic. Debezium commits its WAL position only after Kafka acknowledges the message — guaranteeing at-least-once delivery. The outbox row's status can optionally be marked PUBLISHED by a second operation, but this is not strictly required if Debezium handles idempotency via the event ID.

**Q: What happens when an outbox relay fails for an extended period?**
**Short:** An extended outbox relay outage lets unprocessed rows or WAL accumulate, so both row age and replication slot growth must be monitored.

The outbox table accumulates unprocessed rows. Depending on the relay implementation: (1) Polling relay: new rows pile up; when the relay recovers, it catches up by replaying all pending rows in order. (2) Debezium CDC: the WAL is held by the replication slot until Debezium processes it — risk of WAL accumulation causing primary disk fill (same replication slot danger as regular replicas). Monitor: outbox table row count and age of oldest PENDING row. Alert if oldest PENDING row is > 5 minutes old. Set `max_slot_wal_keep_size` to cap WAL retention. Prioritize outbox relay uptime in SLAs.

**Q: How do distributed locks differ from optimistic concurrency control?**
**Short:** Distributed locks block a critical section for its duration, while optimistic concurrency control checks for conflicts only at commit time.

Distributed locks (Redis, ZooKeeper, PostgreSQL advisory): a lock is acquired before entering a critical section, preventing concurrent access. The lock is held for the duration of the operation and released afterward. Suitable when the critical section has side effects that cannot be easily undone (external API call, messaging). Optimistic concurrency control (OCC): no lock is acquired; the operation proceeds and, at commit time, checks whether the data was modified by another transaction since the read began. If so, the transaction is retried. Suitable for low-contention scenarios where conflicts are rare — OCC has no lock overhead on the happy path but requires retry logic. Distributed locks are preferable for high-contention resources; OCC for low-contention with retriable operations.

**Q: If 2PC blocks when a machine fails, how does Spanner use 2PC in production?**
**Short:** Spanner makes the coordinator and each participant a Paxos group, so a dead machine means a leader election and not a stuck transaction.

Spanner does not fix 2PC's blocking problem, it removes the condition that causes it. Textbook 2PC blocks because the coordinator is one machine: when it crashes after the YES votes, every participant holds its locks and does not know the outcome until it returns. A participant that crashes after its YES keeps only its own rows locked. Spanner makes every participant a **Paxos group** spanning multiple replicas, and one of these groups is the coordinator. So one failed machine removes neither: the group elects a new leader from the surviving majority and continues with the prepared state intact. The 2PC round trips are still paid, they simply no longer carry the risk. Layered on top is **TrueTime commit-wait** for external consistency: after choosing commit timestamp `T`, the leader waits until `TT.now().earliest > T` (roughly 1–7 ms) before releasing locks, guaranteeing no later transaction gets an earlier timestamp. The general lesson transfers to application-level design too — 2PC's real problem is a role on a single node, so the question to ask about any 2PC deployment is "what happens when the coordinator dies mid-transaction," not "is 2PC allowed."

**Q: What does CockroachDB's Parallel Commits protocol change about two-phase commit?**
**Short:** Parallel Commits collapses 2PC's two sequential consensus round trips into one by committing implicitly once a STAGING record's listed writes have all replicated.

It removes one of 2PC's two sequential consensus round trips, roughly halving commit latency. Standard 2PC waits for all writes to replicate, and only then writes the commit record — two round trips, one after the other. Parallel Commits writes the transaction record in a **`STAGING`** state that lists every in-flight write key, and issues all the writes concurrently with it. The transaction is **implicitly committed** the instant its record is `STAGING` and every listed write has achieved consensus; no separate round trip is needed to declare it. The subtlety is that no single record says "committed" at that moment, so a reader encountering a `STAGING` record runs a recovery procedure: check each listed write, mark the transaction `COMMITTED` if all succeeded and `ABORTED` if any is missing. That slow path only executes when the original coordinator has died, so the common case pays one consensus round trip. Compare Percolator, which instead removes the coordinator process entirely by making 2PC client-driven with a primary-lock commit point, and Calvin, which removes commit-time agreement altogether by pre-ordering transactions deterministically.

---

## 13. Best Practices

- **Make all service operations idempotent from day one** — idempotency keys are not optional in distributed systems.
- **Prefer saga over 2PC for cross-service operations** — 2PC's blocking failure mode is incompatible with independent service deployments.
- **Persist saga state durably after every step** — saga state in memory is lost on orchestrator crash; always write to database before proceeding.
- **Design compensations as always-retryable** — compensation must succeed eventually; make it idempotent and retry indefinitely with backoff.
- **Monitor outbox table health** — alert on oldest pending event age > 5 minutes and row count > 10K.
- **Use Debezium CDC for outbox relay** over polling when possible — near-zero latency and no polling overhead.
- **Include fencing tokens with any distributed lock** — TTL-based locks alone cannot prevent split-brain in the presence of GC pauses.
- **Test saga failure scenarios** — simulate each step's failure in integration tests to verify compensation fires correctly.
- **Expire idempotency keys** — keys older than the retry window (typically 24h) can be safely deleted.

---

## 14. Case Study

**Scenario**: An e-commerce platform processes 5K orders/minute. Order creation involves: (1) create order in Order DB, (2) reserve payment in Payment Service, (3) reserve stock in Inventory Service, (4) send confirmation email via Notification Service. Initially implemented with direct DB writes + REST calls. Payment and inventory are separate microservices with separate databases. Failures cause inconsistent state: orders with no payment reservation, double-charged customers on retry.

**Before: Dual-write hell**
```java
public Order createOrder(CreateOrderRequest req) {
    Order order = orderRepo.save(new Order(req));     // DB 1
    paymentService.charge(req.userId(), req.amount()); // REST call — may fail
    inventoryService.reserve(req.items());             // REST call — may fail after payment charged
    emailService.send(order.getId());                 // may double-send on retry
    return order;
}
// If inventory fails after payment: customer charged, no stock reserved
// If retry: customer double-charged
```

**After: Saga + Outbox**

```java
@Transactional
public Order createOrder(CreateOrderRequest req) {
    // 1. Create order + outbox event atomically
    Order order = orderRepo.save(new Order(req).withStatus(PENDING));
    outboxRepo.save(OutboxEvent.orderCreated(order, req.idempotencyKey()));
    return order;
    // Nothing else in this method — single DB transaction
}

// Saga Orchestrator (driven by Kafka events). It runs on OrderCreated and again on
// each step's success reply, executing exactly one step per call.
@KafkaListener(topics = {"order-events", "saga-replies"})
public void onOrderCreated(OrderCreatedEvent event) {
    SagaState saga = sagaRepo.createOrResume(event.orderId());

    switch (saga.currentStep()) {
        case START:
            paymentService.reserve(
                new PaymentReserveCmd(event.userId(), event.amount(), saga.getId())
            );
            saga.advanceTo(PAYMENT_RESERVED);
            break;

        case PAYMENT_RESERVED:
            inventoryService.reserve(
                new InventoryReserveCmd(event.items(), saga.getId())
            );
            saga.advanceTo(INVENTORY_RESERVED);
            break;

        case INVENTORY_RESERVED:
            orderRepo.updateStatus(event.orderId(), CONFIRMED);
            // Notification via another outbox event in orderRepo transaction
            saga.advanceTo(COMPLETE);
            break;
    }
}

@KafkaListener(topics = "payment-events")  // PaymentReservationFailed
public void onPaymentFailed(PaymentFailedEvent event) {
    SagaState saga = sagaRepo.find(event.sagaId());
    orderRepo.updateStatus(saga.getOrderId(), FAILED);
    saga.markFailed();
    // No compensation needed: payment never reserved
}

@KafkaListener(topics = "inventory-events")  // StockReservationFailed
public void onStockFailed(StockFailedEvent event) {
    SagaState saga = sagaRepo.find(event.sagaId());
    // The payment is reserved already, so release it. The saga ID makes a retry harmless.
    paymentService.release(new PaymentReleaseCmd(saga.getId()));
    orderRepo.updateStatus(saga.getOrderId(), FAILED);
    saga.markFailed();
}
```

**Result**:
- Zero inconsistent states in 3 months of production
- Double-charge rate: 0.12% → 0.00% (idempotency keys on payment service)
- Order failure handling: transparent, with observable saga state in dashboard
- Outbox relay via Debezium: < 100ms event lag from DB commit to Kafka publish
