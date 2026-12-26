# Distributed Transactions

## 1. Concept Overview

A **distributed transaction** is a unit of work that spans multiple independent data stores, services, or even organizations, and that must appear to either fully succeed or fully fail — even though no single component can see or control the whole operation. A single-node ACID transaction gets atomicity for free from the database's write-ahead log and lock manager. The moment that "transaction" crosses a network boundary — Order Service writes to its own Postgres while Payment Service charges a card via Inventory Service's database — atomicity is no longer free. It must be engineered.

This module is the architectural decision layer for that problem: **when do you need cross-service consistency at all, and which mechanism — Two-Phase Commit, Saga, TCC, or the Outbox pattern — fits the failure modes and latency budget of the system you're designing?** It deliberately stays at the "what and why" level. The "how" — XA drivers, Kafka transactional producers, Debezium CDC connectors, `@Transactional` propagation — lives in the deep-dive companions linked from §13.

The central tension every design in this module navigates is the same one CAP describes at the data layer: **you can have strong cross-service atomicity, or you can have availability and low coupling during partial failures, but distributed systems make it very expensive to have both.** Two-Phase Commit chooses the first; Saga chooses the second; TCC and the Outbox pattern are pragmatic middle grounds that narrow the window of inconsistency without paying 2PC's blocking cost.

For the idempotency key chain across payment rails and the ledger these transactions protect, see [Idempotency and Exactly-Once Money Movement](../../fintech/idempotency_and_exactly_once_money_movement/idempotency_and_exactly_once_money_movement.md) and [Double-Entry Ledger Design](../../fintech/double_entry_ledger_design/double_entry_ledger_design.md) in `fintech/`.

---

## 2. Intuition

> **One-line analogy**: Booking a vacation — flight, hotel, and rental car — from three different companies. You want "all three or none," but no single company can lock the others' inventory while you decide. Either you call all three, get a tentative hold from each, then confirm all three (Two-Phase Commit / TCC) — or you book the flight first, and if the hotel falls through, you cancel the flight afterward (Saga with compensation).

**Mental model**: A distributed transaction coordinator is a meeting organizer trying to schedule a call across people in different time zones who don't share a calendar. Two-Phase Commit is "everyone, hold this slot and don't book anything else until I confirm" — it works, but if the organizer disappears after asking, everyone sits frozen holding their slot. Saga is "book it, and if something later falls through, send a cancellation" — nobody is frozen, but for a window of time the world is in an inconsistent state (your flight is booked, your hotel isn't yet), and the cancellation has to actually be possible (you can't "uncancel" a non-refundable fee).

**Why it matters**: This is the single most common point where microservices architectures fail in production. The decomposition in `microservices/` (§4.4 Data Management) creates the *need* for this module — once each service owns its own database, "atomically update Order and Inventory" is no longer a single SQL transaction. Get this wrong and you get double-charged customers, oversold inventory, or — in the case of a mishandled 2PC coordinator crash — a production database with tables locked for 45 minutes (see §10).

**Key insight**: Idempotency is not optional — it is the load-bearing assumption underneath every pattern in this module. Saga retries a failed step; the Outbox relay redelivers a message after a crash; a client retries a timed-out request. Every one of these "retry" mechanisms means **the same operation can be executed more than once**, and if "charge $50" isn't idempotent, "retry-safe" silently becomes "double-charge-prone." Idempotency keys (§4.6) are the single highest-leverage pattern in this entire module.

---

## 3. Core Principles

**1. Atomicity does not survive a network hop for free.**
A local ACID transaction is atomic because one process holds the locks and writes one WAL. The instant two processes are involved, "commit" on one and "commit" on the other are two separate events that can be arbitrarily far apart in time — and the network between them can fail in the gap.

**2. Every distributed transaction protocol is a tradeoff between blocking and consistency.**
2PC achieves strong consistency by making participants block (hold locks) until the coordinator decides. Saga achieves non-blocking participants by accepting a window of visible inconsistency. There is no protocol that gives you both strong consistency *and* non-blocking participants *and* tolerance of arbitrary failures. The precise result is the atomic-commitment one — Skeen and Stonebraker (1983) showed no atomic commit protocol can be non-blocking in the presence of network partitions — which sits alongside FLP (no deterministic consensus in an asynchronous system with even one crash failure) and the same forces behind CAP.

**3. Compensation is not the inverse of an action — it is a separate action with its own failure modes.**
"Refund the charge" is not "un-charge the card" — it's a new transaction that itself can fail, can have side effects (a non-refundable processing fee), and can itself need to be retried idempotently.

**4. The "dual write" problem is the root cause of most distributed-transaction bugs.**
Any time a service does "write to my database" AND "publish an event / call another service" as two separate operations, there is a window where one succeeds and the other doesn't. The Outbox pattern (§4.5) exists specifically to collapse these two writes into one local ACID transaction.

**5. Prefer narrowing the inconsistency window over eliminating it.**
In practice, almost no production system achieves true cross-service atomicity. The realistic goal is: make the inconsistency window short, make it observable (so reconciliation jobs can find and fix it), and make every operation in that window idempotent and retry-safe.

---

## 4. Types / Architectures / Strategies

### 4.1 Two-Phase Commit (2PC)

A coordinator asks every participant to **prepare** (acquire locks, write to its log, vote yes/no) in phase 1. Only if *all* participants vote yes does the coordinator tell everyone to **commit** in phase 2; if any vote no (or time out), it tells everyone to **abort**. This is the XA standard implemented by JTA transaction managers (Atomikos, Bitronix, Narayana).

- **Guarantee**: strong, all-or-nothing atomicity across participants.
- **Cost**: every participant holds locks (and connections) from "prepare" until "commit/abort" arrives — potentially forever if the coordinator crashes mid-protocol. This is the **blocking problem** (§6.1, §10).

### 4.2 Three-Phase Commit (3PC)

Adds a **pre-commit** phase between prepare and commit, plus per-step timeouts, so that participants can independently decide to commit if the coordinator disappears *after* pre-commit (since pre-commit means "everyone has already voted yes"). This removes the indefinite-blocking failure mode of 2PC *under non-partitioned failures*.

- **Guarantee**: non-blocking under coordinator crash (no network partition).
- **Cost**: an extra network round trip on every transaction; still vulnerable to inconsistency under network partitions (a partitioned-off participant can independently commit while the rest of the cluster aborts). **3PC is rarely used in practice** — it's covered here because it appears in interviews as "what 2PC is missing," but real systems jump straight to Saga or TCC instead.

<!-- clip pre-commit-message-lets-the-voters-finish -->

### 4.3 Saga Pattern (Orchestration vs. Choreography)

A saga is a sequence of **local transactions**, each committing independently, where each step *i* has a corresponding **compensating transaction** *C(i)* that semantically undoes step *i* if a later step fails. There is no global lock and no coordinator that blocks participants.

- **Orchestration**: a central Saga Orchestrator explicitly calls each service and, on failure, calls compensations in reverse order.
- **Choreography**: each service publishes an event on completion; the next service reacts to that event. No central coordinator — failure handling is distributed across event listeners.

> This module owns the saga. §5.5 shows choreography and orchestration as sequence diagrams, §6.4 shows why a compensation is not an inverse, and §14 walks a funds transfer with its compensations. [Long-Running Tasks and Workflows](../long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) §4.7 covers how to make the orchestrator durable. Optional: [Event Sourcing & CQRS](../event_sourcing_cqrs/event_sourcing_cqrs.md) §4.4 shows a saga whose state lives in an event store.

### 4.4 TCC — Try / Confirm / Cancel

TCC splits each participant's work into three explicit operations instead of relying on database locks:

- **Try**: reserve resources without committing them (e.g., place a hold on inventory, authorize — but don't capture — a card).
- **Confirm**: make the reservation permanent (capture the payment, decrement the reserved stock).
- **Cancel**: release the reservation (void the authorization, release the inventory hold).

TCC is "2PC at the application layer" — the "Try" phase is the prepare/vote, and "Confirm"/"Cancel" are the commit/abort, except the resource being reserved is a *business resource* (an inventory unit, a card authorization), not a database row lock. This means a Try can have a TTL ("this hold expires in 15 minutes") — something a database lock cannot safely do. TCC is the dominant pattern in payment and travel-booking systems for exactly this reason.

### 4.5 Outbox Pattern

Solves the dual-write problem (§3, principle 4) by writing the "event to publish" into an `outbox` table **in the same local database transaction** as the business write. A separate relay process (CDC tool like Debezium tailing the WAL, or a polling publisher) reads unpublished rows from the outbox and publishes them to the message broker, then marks them published.

- **Guarantee**: at-least-once delivery of the event, with the event's existence atomically tied to the business write.
- **Cost**: an extra table, a relay process to operate, and "at-least-once" means **consumers must be idempotent** (§4.6) because the relay can crash after publishing but before marking the row sent, causing a redelivery.

### 4.6 Idempotency Keys

A client generates a unique key (a UUID) for a logical operation ("charge this customer $50 for order #123") and sends it with every attempt — including retries. The server stores `(idempotency_key -> result)` and, on seeing a repeated key, **returns the stored result without re-executing the operation**.

- **Guarantee**: "at most once" *effect* on top of "at-least-once" *delivery* — the combination that 2PC tries to achieve structurally, achieved here at the application layer.
- **Cost**: a key-value store with TTL (Redis, DynamoDB), and a race condition to handle (two concurrent requests with the same new key — §6.5).

### 4.7 Coordination and Contention — When Many Writers Want the Same Row

Everything above coordinates writes that span *different* resources. The mirror-image problem
is many writers converging on **one** resource: 50,000 buyers on the last 200 concert seats,
every checkout decrementing the same SKU, two schedulers noticing the same job is due. The
transaction patterns do not solve this; a contention strategy does, and it is the whole
flash-sale / ticketing class of interview question.

**Pessimistic vs. optimistic — the choice is set by the collision rate, not by taste.**

| | Pessimistic (`SELECT ... FOR UPDATE`, advisory lock) | Optimistic (version column, compare-and-set) |
|---|---|---|
| Mechanism | Take the lock first, then do the work | Read a version, do the work, write only if the version is unchanged |
| Cost when uncontended | A held lock and a round trip, always paid | Nothing |
| Cost when contended | Waiting, and a queue that forms behind the lock | Wasted work plus a retry, and retries add load exactly when load is the problem |
| Fails as | Timeouts and deadlocks | A retry storm — a livelock where everyone keeps losing |
| Right when | Collisions are common (single-row inventory), or the work is expensive to redo | Collisions are rare (a user editing their own profile), or the transaction is short |

The rule of thumb: **optimistic below roughly 10% collision, pessimistic above it.** Under real
contention, optimistic concurrency degrades worse than pessimistic, because failed attempts
generate more load rather than waiting quietly.

**Push the decision into the storage layer, not the application.** The single most common
contention bug is check-then-act:

```sql
-- BROKEN: two requests both read 1, both decide "yes", both decrement.
SELECT available FROM inventory WHERE sku = 'X';   -- returns 1
-- application decides it is safe
UPDATE inventory SET available = 0 WHERE sku = 'X';  -- oversold

-- FIXED: the check and the decrement are one atomic statement.
UPDATE inventory SET available = available - 1
 WHERE sku = 'X' AND available >= 1;
-- 0 rows updated means "sold out" -- the database, not the application, decided
```

The same shape in DynamoDB is a conditional write (`ConditionExpression:
attribute_exists(...) AND available >= :n`), and in object storage it is
`If-None-Match: *` on a `PUT`. Whenever a resource is contended, the enforcement point must be
the thing that owns the data — anything decided in application memory can be decided twice.

**The toolkit, cheapest first.**

- **Atomic conditional update** (above). No lock, no coordination, and correct by construction. Reach for this first; most "we need a distributed lock" problems are this in disguise.
- **Optimistic version column.** `UPDATE ... SET v = v + 1 WHERE id = ? AND v = ?`, retry on zero rows. Good for entity edits with occasional collisions.
- **Pessimistic row lock.** `SELECT ... FOR UPDATE`, ideally with `NOWAIT` or a short `lock_timeout` so a wait fails fast instead of piling up. Always lock rows in a consistent order to avoid deadlocks, and **never hold a lock across a network call** — see §10.
- **Hold-with-TTL reservation.** Convert contention into a two-phase claim: `Try` marks the seat held for 10 minutes, `Confirm` makes it permanent, `Cancel` or expiry releases it. This is exactly TCC (§4.4), and it is why booking systems show a countdown timer.
- **Idempotency key** (§4.6). Does not reduce contention but makes the retries that contention causes safe.
- **Single-flight / request coalescing.** N concurrent requests for the same expensive computation collapse into one in-flight call whose result is shared. This is the cache-stampede fix, applied to any duplicated work.
- **Lease with a fencing token.** When you genuinely need mutual exclusion across processes, a lock alone is not enough — a holder can pause past its TTL and resume. The lock service issues a monotonically increasing token and the *storage layer* rejects writes carrying a stale one. Derived in full in [Coordination and Contention](../coordination_and_contention/coordination_and_contention.md) §4.3 and §6.1, which also walk the GC-pause split-brain that motivates it.
- **Queue as the lock.** Serialize by construction: partition the work by the contended key and give each partition a single consumer. Now there is exactly one writer per key and no lock exists at all. This is how a matching engine and a per-account ledger avoid the problem rather than managing it.
- **Virtual waiting room.** For a scheduled onsale, admission control *in front of* the system: issue queue tokens at the edge, admit at the rate the inventory tier can actually serve, and show everyone else a position. It converts an unbounded stampede into a known arrival rate, which is the only variable that makes the rest of the design sizable.

**The best contention fix is usually to remove the contention.** A global counter that every
request increments is one row; shard it into 100 counters and sum on read, and contention drops
by 100x. Seats, unlike a counter, are naturally partitionable by seat id. Ask "why is this one
row" before asking "which lock".

### Summary Table

| Pattern | Coordinator? | Participants Block? | Consistency | Typical Use |
|---------|-------------|---------------------|-------------|-------------|
| 2PC | Yes (single point) | Yes, until commit/abort | Strong | Single-DC, low-latency, few participants (Spanner cross-shard) |
| 3PC | Yes | No (under crash, not partition) | Strong-ish | Rarely used in production |
| Saga (orchestration) | Yes (orchestrator, non-blocking) | No | Eventual | Long-running cross-service workflows |
| Saga (choreography) | No | No | Eventual | Loosely-coupled event-driven services |
| TCC | No (each service self-coordinates) | No (TTL-bounded reservation) | Strong-ish, eventual | Payments, inventory holds, bookings |
| Outbox + idempotency | No | No | Eventual, exactly-once *effect* | Any service publishing events from a DB write |

---

## 5. Architecture Diagrams

### 5.1 Two-Phase Commit — Happy Path and the Blocking Failure

```mermaid
sequenceDiagram
    participant Co as Coordinator
    participant A as Participant A<br/>(Order DB)
    participant B as Participant B<br/>(Payment DB)
    participant C as Participant C<br/>(Inventory DB)

    Note over Co,C: Phase 1 - PREPARE (vote)
    Co->>A: PREPARE
    Co->>B: PREPARE
    Co->>C: PREPARE
    A-->>Co: VOTE_YES (locks held, logged)
    B-->>Co: VOTE_YES (locks held, logged)
    C-->>Co: VOTE_YES (locks held, logged)

    alt All participants voted YES
        Note over Co,C: Phase 2 - COMMIT (decision)
        Co->>A: COMMIT (release locks)
        Co->>B: COMMIT
        Co->>C: COMMIT
    else Coordinator crashes before Phase 2
        Note over Co: X - crashes here,<br/>never sends the decision
        Note over A,C: A, B, C stay BLOCKED holding<br/>locks + connection-pool slots until<br/>the coordinator recovers - up to<br/>45 minutes, see Sec 10 War Story 1
    end
```

The happy path (all three vote YES, then commit) versus the blocking failure: a coordinator crash after collecting votes but before broadcasting the decision leaves every participant stuck holding locks, unable to either commit or abort on its own.

<!-- clip coordinator-dies-after-votes -->

### 5.2 TCC — Try / Confirm / Cancel (Flight Booking Example)

```mermaid
sequenceDiagram
    participant O as Orchestrator
    participant F as Flight Service
    participant P as Payment Service
    participant H as Hotel Service

    Note over O,H: TRY (reserve, with TTL = 15 min)
    O->>F: hold seat 14C
    O->>P: authorize $450 (not captured)
    O->>H: hold room 412

    alt All Try calls succeeded
        Note over O,H: CONFIRM (make permanent)
        O->>F: convert hold to booked seat
        O->>P: capture the $450 authorization
        O->>H: convert hold to confirmed reservation
    else Hotel Try failed (room 412 sold out)
        Note over O,H: CANCEL (release reservations so far)
        O->>F: release seat 14C hold
        O->>P: void $450 authorization<br/>(no capture, no fee)
    end

    Note over F: If the orchestrator crashes mid-flow, the<br/>TTL expires seat 14C automatically after<br/>15 min - no permanent lock, unlike 2PC
```

All three Try calls succeed and Confirm makes them permanent, or any Try fails and Cancel unwinds the reservations made so far; the 15-minute TTL on each Try means a crashed orchestrator self-heals without a permanent lock.

### 5.3 Outbox Pattern — Collapsing the Dual Write

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    subgraph broken["WITHOUT OUTBOX (broken - dual write)"]
        direction LR
        b1(["1. INSERT INTO orders<br/>(commits)"]) --> b2["2. kafka.publish<br/>(separate network call)"]
        b2 -.->|"crash between 1 and 2"| b3{{"event never published -<br/>Inventory never reserves stock"}}
    end

    subgraph fixed["WITH OUTBOX"]
        direction LR
        f1(["BEGIN"]) --> f2["INSERT order<br/>+ INSERT outbox row"] --> f3(["COMMIT"])
        f3 -.->|"relay polls or<br/>CDC-tails outbox"| f4["SELECT unpublished<br/>FOR UPDATE SKIP LOCKED"]
        f4 --> f5["kafka.publish<br/>(row.payload)"]
        f5 --> f6["UPDATE outbox<br/>published_at = now()"]
    end

    class b1 train
    class b2 req
    class b3 lossN
    class f1,f3 io
    class f2,f6 train
    class f4 mathOp
    class f5 req
```

Without the outbox, the INSERT and the `kafka.publish` are two separate operations that can diverge on a crash; with the outbox, they collapse into one local transaction and a relay delivers the event at-least-once (a crash after publish but before the `UPDATE` just republishes it, which is why consumers must be idempotent per §4.6).

<!-- clip outbox-one-transaction -->

### 5.4 Where This Fits in a Microservices Checkout Flow

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client([Client]) --> gw
    gw("API<br/>Gateway")
    gw --> orch

    subgraph orch["Saga Orchestrator<br/>(Temporal / Camunda / custom)"]
        direction LR
        s1["1. CreateOrder<br/>(Order Service)"] --> s2["2. ReserveInventory<br/>(Inventory Svc, TCC)"] --> s3["3. ChargePayment<br/>(Payment Svc, TCC)"] --> s4["4. ConfirmOrder<br/>(Order Service)"]
        s4 -.->|"failure at step N"| comp["run compensations<br/>N-1 .. 1, reverse order"]
    end

    orch --> orderDb[("Order DB<br/>+ outbox")]
    orch --> invDb[("Inventory DB<br/>+ outbox")]
    orch --> payDb[("Payment DB<br/>+ outbox")]

    orderDb --> kafka
    invDb --> kafka
    payDb --> kafka
    kafka@{ icon: "logos:kafka", form: "square", label: "Kafka", pos: "b", h: 44 }
    kafka --> consumers["idempotent consumers"]

    class client io
    class s1,s2,s3,s4 mathOp
    class comp mathOp
    class orderDb,invDb,payDb base
    class consumers req
```

The orchestrator drives four steps across three services, each writing to its own database plus outbox; all three converge on Kafka for idempotent downstream consumers, and a failure at any step unwinds the prior steps' compensations in reverse order.

<!-- clip saga-undoes-backwards -->

### 5.5 Saga: Choreography vs Orchestration

**Choreography** (no central coordinator) — each service reacts only to the event immediately before it; no single component sees the whole flow, so failure handling depends on the right service happening to listen:

```mermaid
sequenceDiagram
    participant O as Order
    participant P as Payment
    participant I as Inventory
    participant S as Shipment

    O->>P: OrderPlaced
    P->>I: PaymentCharged
    I->>S: StockReserved
    S->>O: Shipped (updates status)

    opt Inventory reservation fails
        I->>P: StockFailed
        P->>P: refund payment
    end
```

**Orchestration** (central coordinator) — a dedicated OrderSaga owns the state machine, issuing commands and waiting for replies; easier to trace and monitor, at the cost of the orchestrator becoming a coordination bottleneck if overloaded:

```mermaid
sequenceDiagram
    participant Saga as OrderSaga
    participant Pay as PaymentSvc
    participant Inv as InventorySvc
    participant Ship as ShipmentSvc

    Note over Saga: owns the state machine
    Saga->>Pay: Command: PayOrder
    Pay-->>Saga: Reply: Success
    Saga->>Inv: Command: ReserveInventory
    Inv-->>Saga: Reply: Success
    Saga->>Ship: Command: ShipOrder
```

In the choreography diagram the refund path exists only because PaymentService happens to listen for `StockFailed`. With orchestration, the same failure is one branch in the OrderSaga state machine: the saga gets a failure reply and sends the refund command itself. Choose with [Long-Running Tasks and Workflows](../long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) §4.7, which covers the same choice for any multi-step job.

---

## 6. How It Works — Detailed Mechanics

### 6.1 2PC Protocol — Step by Step

```mermaid
sequenceDiagram
    participant Co as Coordinator
    participant P as Participant<br/>(e.g., Payment DB)

    Co->>P: 1. send PREPARE(txn_id)
    Note over P: 2. acquire all locks needed<br/>3. write PREPARED,txn_id to durable<br/>redo log (survives crash)
    P-->>Co: 4. VOTE_YES<br/>(or VOTE_NO on lock/constraint failure)
    Note over Co: 5. collect votes from all participants<br/>6. write GLOBAL_COMMIT if ALL YES,<br/>else GLOBAL_ABORT, to durable log
    Co->>P: 7. send decision
    Note over P: 8. apply decision - commit = durable<br/>writes + release locks,<br/>abort = discard + release locks
    P-->>Co: 9. ACK
    Note over Co: 10. once all ACKs received,<br/>discard log entry for txn_id
```

**The blocking window** is the gap between step 4 (participant has voted YES, is holding locks, has written PREPARED to its log) and step 8 (participant receives the decision). If the coordinator crashes in this window, the participant is in **doubt**: it cannot commit (coordinator may have decided ABORT after seeing another participant's NO) and cannot abort (coordinator may have decided COMMIT). It must wait for the coordinator to recover and re-send the decision from its durable log — or for an operator to manually intervene.

### 6.2 TCC Implementation Sketch

```java
public interface TccParticipant<T> {
    ReservationId tryReserve(T request, Duration ttl); // Phase 1
    void confirm(ReservationId id);                     // Phase 2 (success)
    void cancel(ReservationId id);                      // Phase 2 (failure)
}

public class InventoryService implements TccParticipant<ReserveStockRequest> {

    @Override
    public ReservationId tryReserve(ReserveStockRequest req, Duration ttl) {
        // Decrement "available" but increment "reserved" — NOT a hard lock.
        // A background job releases reservations whose TTL has expired.
        return reservationRepo.create(req.sku(), req.qty(), Instant.now().plus(ttl));
    }

    @Override
    public void confirm(ReservationId id) {
        // Move "reserved" -> "sold". Idempotent: if already confirmed, no-op.
        reservationRepo.markConfirmed(id);
    }

    @Override
    public void cancel(ReservationId id) {
        // Move "reserved" back to "available". Idempotent: if already
        // cancelled or expired, no-op.
        reservationRepo.markCancelled(id);
    }
}

// Background sweeper — the safety net that makes TCC non-blocking even
// if the orchestrator never calls confirm/cancel:
@Scheduled(fixedDelay = 60_000)
void releaseExpiredReservations() {
    reservationRepo.findExpiredAndPending()
        .forEach(r -> reservationRepo.markCancelled(r.id()));
}
```

### 6.3 Outbox Relay — Polling Implementation

```sql
-- Outbox table, written in the SAME transaction as the business write
CREATE TABLE outbox (
    id            BIGSERIAL PRIMARY KEY,
    aggregate_type VARCHAR(50)  NOT NULL,   -- 'Order'
    aggregate_id   VARCHAR(50)  NOT NULL,   -- order id
    event_type     VARCHAR(100) NOT NULL,   -- 'OrderCreated'
    payload        JSONB        NOT NULL,
    created_at     TIMESTAMPTZ  DEFAULT now(),
    published_at   TIMESTAMPTZ
);
CREATE INDEX idx_outbox_unpublished ON outbox (id) WHERE published_at IS NULL;
```

```python
# Relay process — runs continuously, one or more instances for throughput.
# FOR UPDATE SKIP LOCKED lets multiple relay instances run concurrently
# without double-publishing the same row.
def relay_loop():
    while True:
        rows = db.execute("""
            SELECT id, aggregate_type, aggregate_id, event_type, payload FROM outbox
            WHERE published_at IS NULL
            ORDER BY id LIMIT 100
            FOR UPDATE SKIP LOCKED
        """)
        for row in rows:
            # One topic per aggregate type and key = order id: the events of one order
            # share a partition. A topic per event type would lose their order.
            kafka.send(topic=row.aggregate_type, key=row.aggregate_id, value=row.payload,
                       headers={"id": row.id,  # consumers deduplicate on this
                                "event_type": row.event_type})
            db.execute("UPDATE outbox SET published_at = now() WHERE id = %s",
                       row.id)
        sleep(0.1)  # ~10 polls/sec; CDC (Debezium) eliminates this entirely
```

> In production, **Debezium** tailing the Postgres WAL (or MySQL binlog) replaces this poll loop entirely — sub-second latency, zero polling load on the database. The table schema is identical either way.

**In plain terms.** "One relay instance can publish at most `batch size / poll interval` events per second — everything above that line needs more relay instances, or CDC."

The poll loop's two literals (`LIMIT 100` and `sleep(0.1)`) are not style choices; together they set a hard throughput ceiling on the entire outbox. Knowing the ceiling is what tells you whether polling is enough or whether you must move to Debezium.

| Symbol | What it is |
|--------|------------|
| `LIMIT 100` | Batch size — the most rows one poll can claim and publish |
| `sleep(0.1)` | Pause between polls, in seconds. `0.1s` = 10 polls per second |
| `FOR UPDATE SKIP LOCKED` | Lets a second relay instance grab a *different* 100 rows instead of blocking. Two instances can then send the events of one order out of order, so give each instance its own share of `aggregate_id` when order matters |
| relay instances | Horizontal multiplier — each one independently runs the same loop |
| publish lag | Worst-case wait before an unpublished row is picked up: one full poll interval |

<!-- clip second-relay-overtakes-the-first -->

**Walk one example.** One relay instance, then the same loop scaled out:

```
  batch size          = 100 rows per poll
  poll interval       = 0.1 s   ->  1 / 0.1 = 10 polls/sec

  ceiling (1 relay)   = 100 x 10        = 1,000 events/sec
  ceiling (3 relays)  = 1,000 x 3       = 3,000 events/sec

  Worst-case publish lag for a row written just after a poll:
      0.1 s poll interval  (plus the batch's own publish time)

  PaySwift peak (Section 14) = 150 transfers/sec
      150 / 1,000 = 15% of a single relay's ceiling  -> one instance is plenty
```

The ceiling is why the batch size and sleep must be tuned together: halving the sleep to `0.05s` doubles the ceiling to 2,000/sec but also doubles the number of queries hitting the database, which is exactly the polling load Debezium exists to remove.

### 6.4 Saga Compensation — Why "Inverse" Is the Wrong Mental Model

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    f1(["ReserveInventory<br/>(sku, qty)"]) --> c1(["ReleaseInventory(sku, qty)<br/>true inverse - safe"])
    f2(["ChargeCard $50<br/>(+ $1.50 processing fee)"]) --> c2["RefundCard $50 only -<br/>fee is NON-REFUNDABLE,<br/>a design decision"]
    f3(["SendConfirmationEmail"]) --> c3["SendCancellationEmail -<br/>a different action,<br/>not an inverse at all"]

    class f1,f2,f3 io
    class c1 train
    class c2,c3 lossN
```

Only `ReleaseInventory` is a true inverse of its forward step (green); refunding a card and un-sending an email are separate actions with their own costs and edge cases (red) — never assume a compensation is a free undo.

### 6.5 Idempotency Key — Race Condition and Fix

```mermaid
sequenceDiagram
    participant A as Request A
    participant B as Request B
    participant D as Key table (DB)

    Note over A,D: BROKEN - two concurrent requests, same NEW key
    A->>D: SELECT WHERE key='abc123'
    D-->>A: not found
    B->>D: SELECT WHERE key='abc123'
    D-->>B: not found (race: A hasn't inserted yet)
    A->>D: charge card $50,<br/>INSERT (key, result)
    B->>D: charge card $50,<br/>INSERT (key, result)
    Note over A,B: CUSTOMER CHARGED TWICE
```

Two concurrent requests for the same new key both see "not found" before either has inserted — the race that charges the customer twice.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    start(["INSERT ... ON CONFLICT<br/>DO NOTHING RETURNING key"]) --> rows{"rows<br/>returned?"}
    rows -->|"0 rows"| claimed{"existing key's<br/>status?"}
    rows -->|"1 row"| own["own the key,<br/>do the work"]
    claimed -->|"IN_PROGRESS"| retry["return 409<br/>retry shortly / poll"]
    claimed -->|"COMPLETED"| cached["return stored result,<br/>do not re-execute"]
    own --> complete["UPDATE status = COMPLETED,<br/>store result"]

    class start,rows,claimed mathOp
    class own,complete,cached train
    class retry lossN
```

Claiming the key atomically before doing the work closes the race: only the request that successfully inserts proceeds, the other either waits on the in-progress attempt or reuses the already-stored result.

---

## 7. Real-World Examples

- **Google Spanner**: cross-shard (cross-Paxos-group) transactions use **Two-Phase Commit** between participant leaders, with **TrueTime** providing globally-ordered commit timestamps. The commit wait is bounded by TrueTime's uncertainty interval ε, which the OSDI 2012 paper describes as "a sawtooth function of time, varying from about 1 to 7 ms over each poll interval" on GPS/atomic-clock-disciplined masters — so ~7ms is the *peak* of that sawtooth, not the typical value, and single-digit milliseconds of commit wait is the price paid for external consistency. This is 2PC done right, because the coordinator and every participant is a Paxos-replicated group inside one trust domain: a leader crash fails over to another replica instead of leaving the other participants in doubt.
- **AWS DynamoDB Transactions** (`TransactWriteItems`): a 2PC-like protocol limited to **100 unique items / 4 MB per transaction, single AWS region**. The limits exist precisely because 2PC's blocking cost grows with participant count and network distance — AWS bounds both.
- **Stripe Idempotency Keys**: every `POST` to the Stripe API accepts an `Idempotency-Key` header; Stripe saves the status code and body of the first request under that key and retains it for **at least 24 hours**, after which keys become eligible for automatic removal, returning that saved response — including `500`s — on a repeated key. Stripe recommends a V4 UUID or another random string with sufficient entropy. This is §4.6 in production at massive scale.
- **Uber Trip Lifecycle Saga**: "Request Trip -> Match Driver -> Start Trip -> Complete Trip -> Charge Rider -> Pay Driver" is a long-running (minutes to hours) saga. A failure at "Charge Rider" triggers compensations that can include "Cancel Trip" and "Notify Driver of Cancellation" — exactly the choreography pattern in §4.3.
- **Travel and airline booking flows**: the consumer-visible "we're holding this fare for 15 minutes" is a textbook Try with a TTL, and reservation-then-ticketing is the canonical shape TCC models. Treat this as a *pattern match* rather than a claim about any particular operator's internals — GDS and OTA implementations are not publicly documented at that level.

**What this actually says.** DynamoDB's "100 items / 4 MB per transaction" is one limit stated twice: "you may lock at most 100 rows, and those rows must average no more than 40 KB each."

The two numbers are a deliberate pair. The item count bounds how many participants the 2PC-like protocol must coordinate; the byte cap bounds how long each one holds its lock while the payload moves over the wire.

| Symbol | What it is |
|--------|------------|
| 100 items | Maximum unique rows in one `TransactWriteItems` call — the participant count |
| 4 MB | Maximum total payload across all items in the transaction |
| 4 MB / 100 | Implied average item budget if you use the full item count |
| single region | No cross-region hop, so each round trip stays in the low milliseconds |
| lock-hold time | Roughly (round trips) x (per-hop latency) — what both caps are really bounding |

**Walk one example.** Push both limits to their edges:

```
  byte budget per item, at the full item count:
      4 MB / 100 items = 4 x 1024 KB / 100 = 40.96 KB per item

  So the caps bind in whichever order your data hits them first:
      100 items x  1 KB each =   100 KB   -> item count binds
      100 items x 41 KB each = 4,100 KB   -> byte cap binds FIRST (over 4 MB)
       10 items x 400 KB each = 4,000 KB  -> byte cap binds at only 10 items

  Compare 2PC round trips at 100 participants vs 2:
      messages = 4 x participants  (PREPARE, VOTE, DECISION, ACK)
      100 participants -> 4 x 100 = 400 messages per transaction
        2 participants -> 4 x   2 =   8 messages per transaction
```

That 400-vs-8 message count is the whole reason AWS bounds the participant count at all: every one of those messages is a window in which the coordinator can crash and leave the remaining participants in doubt (Section 6.1).

---

## 8. Tradeoffs

Every pattern in this module sits somewhere on the same plane: how much it blocks participants versus how strong a consistency guarantee it buys. No pattern reaches the top-left — that combination (strong, non-blocking, and tolerant of arbitrary failures) is exactly what §3's Core Principle 2 says is impossible.

```mermaid
quadrantChart
    title Blocking Cost vs Consistency Strength
    x-axis Non-blocking --> Blocking
    y-axis Eventual --> Strong
    quadrant-1 Strong but blocking
    quadrant-2 Strong and non-blocking — rare
    quadrant-3 Eventual and non-blocking
    quadrant-4 Eventual but blocking — avoid
    "2PC": [0.92, 0.95]
    "3PC": [0.55, 0.78]
    "TCC": [0.3, 0.68]
    "Saga (orchestration)": [0.24, 0.29]
    "Saga (choreography)": [0.16, 0.12]
    "Outbox + Idempotency": [0.12, 0.43]
```

2PC buys strong consistency by blocking every participant until the coordinator decides (top-right); Saga and Outbox give up strong consistency to stay non-blocking (bottom-left); TCC and 3PC sit in between, trading a bounded amount of blocking for a stronger guarantee.

| Dimension | 2PC | Saga | TCC | Outbox + Idempotency |
|-----------|-----|------|-----|----------------------|
| Consistency | Strong (ACID across participants) | Eventual | Strong-ish (bounded by TTL) | Eventual, "exactly-once effect" |
| Participant blocking | Yes — locks held until decision | No | Bounded by reservation TTL | No |
| Coordinator required | Yes (single point of failure) | Orchestration: yes (non-blocking); Choreography: no | No (each service self-manages TTLs) | No |
| Latency overhead | High (extra round trip + lock hold) | Low per step, but end-to-end can be slow (long-running) | Medium (Try + Confirm/Cancel = 2 calls per participant) | Low (one extra local INSERT) |
| Cross-organization feasible? | No — can't force a 3rd party to hold locks | Yes | Yes (3rd party exposes Try/Confirm/Cancel APIs) | Yes |
| Failure recovery complexity | High (in-doubt transactions need manual/coordinator recovery) | Medium (compensation logic per step) | Medium (TTL sweeper as safety net) | Low (relay redelivers; consumer dedupes) |
| Best fit | Single-DC, few participants, strong-consistency requirement (Spanner) | Long-running cross-service business processes | Reservation-style operations (inventory, payments, bookings) | Any service that publishes events as a side effect of a write |

---

## 9. When to Use / When NOT to Use

A quick routing view of the rules below: the first fork is latency/participant count, the second is whether the resource supports a TTL-bounded reservation — and Outbox + Idempotency sits underneath all three, because nearly every service also has to publish an event as a side effect of its write.

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    q1{"same DC/AZ, sub-ms latency,<br/>2-5 known participants,<br/>strong consistency required?"}
    q1 -->|"yes"| twopc(["2PC"])
    q1 -->|"no"| q2{"is the resource a business<br/>reservation (inventory, seat,<br/>funds) with a natural TTL?"}

    q2 -->|"yes, participants expose<br/>Try / Confirm / Cancel"| tcc(["TCC"])
    q2 -->|"no - spans orgs or<br/>long-running (secs to days)"| saga(["Saga<br/>(orchestration or choreography)"])

    twopc -.->|"also publishing<br/>events downstream?"| outbox(["+ Outbox + Idempotency<br/>underneath, always"])
    tcc -.-> outbox
    saga -.-> outbox

    class q1,q2 mathOp
    class twopc frozen
    class tcc,saga train
    class outbox base
```

### Use 2PC When
- All participants are in the **same datacenter / availability zone** with sub-millisecond network latency.
- The number of participants is small (2-5) and well-known at design time.
- Strong consistency is a hard business requirement and brief lock contention is acceptable (e.g., a distributed SQL engine's internal cross-shard commit).

### Use Saga When
- The transaction spans **multiple services or organizations** that cannot share a coordinator or hold locks for each other.
- The business process is **long-running** (seconds to days) — holding locks for that duration is never acceptable.
- Eventual consistency is acceptable to the business, and every step has a meaningful compensating action.

### Use TCC When
- You need the strong-consistency *feel* of 2PC (a guaranteed reservation) without indefinite locks — e.g., "hold this seat/room/item for 15 minutes."
- Each participant can expose three operations (Try/Confirm/Cancel) and run a TTL-expiry sweeper.

### Always Use Outbox + Idempotency When
- A service **publishes an event or calls another service as a side effect of a database write** — this is true of nearly every microservice in an event-driven architecture, making this the single most universally-applicable pattern in this module.

### Avoid / Be Cautious When
- **2PC across a WAN or multiple cloud regions** — latency makes the lock-holding window large enough that contention becomes a throughput bottleneck, and cross-region network partitions turn "blocked" into "blocked for a long time."
- **Saga without idempotent steps and compensations** — a saga that retries a non-idempotent step on transient failure will corrupt state in a way that's *harder* to debug than a 2PC deadlock, because there's no lock to inspect — just silently-wrong data.
- **Treating "eventual consistency" as "we'll fix it never"** — a saga or outbox-based system needs a reconciliation job (§13) that finds and repairs the inconsistency window; without one, "eventual" becomes "permanent" for edge cases.

---

## 10. Common Pitfalls

> **How to read these**: the four war stories below are **composite, illustrative incidents**. The failure mechanisms, and the fixes, are real and recurring; the specific durations, customer counts, fees, and percentages are constructed so the arithmetic that follows each one is concrete. They are archetypes to reason from, not citable post-mortems of any named company — the same convention as the explicitly fictional PaySwift case study in §14.

**War Story 1 — The 2PC Coordinator That Took Down Checkout for 45 Minutes**

A payments platform used a JTA transaction manager (2PC) to atomically update an `orders` table and a `ledger` table across two Postgres instances on every checkout. The transaction manager's host had a disk failure mid-recovery after a routine restart. Both Postgres instances had participants sitting in the `PREPARED` state — row locks held, connections held — for **45 minutes** while the on-call team manually inspected the transaction manager's recovery log to determine the correct decision (commit, in this case, since both had voted yes). During those 45 minutes, the connection pool (size 50) on both databases was exhausted by blocked transactions, and **all checkout traffic returned 503s** — not just the original transaction's traffic.
*Fix*: migrated to Saga + Outbox. Order creation and ledger update became two independent local transactions, each publishing an event via outbox; a saga coordinated "ledger entry created" as the trigger for "mark order paid." A coordinator crash now means "an event is delayed," not "every database connection pool is exhausted."

```
time_to_exhaustion = pool_size / arrival_rate
```

**Read it like this.** "A stuck 2PC does not exhaust the pool slowly over 45 minutes — it exhausts it in seconds, and the remaining 44 minutes are pure downtime."

The 45-minute figure is the recovery time, not the time to failure. The number that actually explains the 503s is much smaller, and it is just pool size divided by arrival rate.

| Symbol | What it is |
|--------|------------|
| pool size | Connections available to the database, `50` here |
| arrival rate | New transactions per second wanting a connection |
| hold time | How long a stuck `PREPARED` transaction keeps its connection — unbounded on coordinator crash |
| time-to-exhaustion | `pool size / arrival rate` when hold time exceeds the outage window |
| blast radius | Everything sharing the pool — here, balance reads too, not just transfers |

**Walk one example.** Using Section 14's PaySwift volumes against the pool of 50:

```
  average arrival rate = 2,000,000 transfers/day / 86,400 s = 23.1 transfers/sec
  peak arrival rate    = 150 transfers/sec

  time to exhaust a 50-connection pool once nothing is released:
      at average:  50 / 23.1  = 2.16 seconds
      at peak   :  50 / 150   = 0.33 seconds

  coordinator recovery time = 45 min = 2,700 seconds

  fraction of the incident spent already-exhausted, at average rate:
      (2,700 - 2.16) / 2,700 = 99.92%
```

The lesson the ratio makes concrete: there is no "degraded but coping" phase to alert on. The pool is gone inside one to two seconds, so the only useful lever is bounding the hold time itself — which is exactly what Saga plus Outbox does by never holding a connection across a remote call.

**War Story 2 — The Non-Idempotent Retry That Double-Charged 12,000 Customers**

A payment service's HTTP client had a 5-second timeout and retried on timeout with no idempotency key. During a brief network blip, ~12,000 charge requests timed out *after* the downstream payment processor had actually completed the charge — the response just never made it back. The client retried all 12,000, and the payment processor (which itself had no idempotency protection on this endpoint) processed them again.
*Fix*: every charge request now includes a client-generated `Idempotency-Key` (UUID per logical charge attempt, reused across retries of the *same* attempt). The payment processor stores `(key -> result)` for 24 hours and returns the cached result on a repeat — turning "at-least-once delivery" into "at-most-once effect" per §4.6/§6.5.

**War Story 3 — The Dual Write That Silently Dropped 0.3% of Inventory Updates**

`OrderService` wrote the order to Postgres, then called `kafka.send("OrderCreated", ...)` as a separate step. Under normal load this worked fine. During a Kafka broker rolling upgrade, ~0.3% of `kafka.send` calls threw exceptions *after* the Postgres `COMMIT` had already succeeded. The exceptions were logged but the orders were never retried — Inventory Service never received the event, never decremented stock, and the discrepancy was discovered three weeks later during a manual stock audit, by which point ~400 SKUs were oversold.
*Fix*: Outbox pattern (§4.5/§6.3). The `OrderCreated` event is now written to the `outbox` table in the same transaction as the order — if Postgres commits, the event WILL eventually be published, full stop. Debezium relays it within ~200ms under normal conditions.

**War Story 4 — The Saga Compensation That Wasn't a True Inverse**

A travel-booking saga's compensation for "ChargeCard" was implemented as "RefundCard(amount)". What the team missed: the payment processor deducted a $1.50 non-refundable processing fee on the *original* charge, and `RefundCard` only refunded the $450 booking amount — not the fee. When a downstream "HotelUnavailable" failure triggered the compensation chain, customers received a "Booking Cancelled — Refunded" email but were quietly out $1.50 each. At ~3,000 cancellations/month, this generated a steady stream of confused support tickets and, eventually, a regulatory complaint about "hidden fees."
*Fix*: the compensation was redesigned to be **explicit about partial recovery** — `RefundCard` now refunds `amount - nonRefundableFee` and the cancellation email explicitly states the fee was retained, with a link to the fee policy. The lesson generalizes: **every compensating transaction must be designed and reviewed as its own operation with its own edge cases — never assume "compensate" means "undo."**

**What it means.** "A compensation that recovers 99.67% of the charge is not a rounding error — multiplied by the cancellation rate, the missing 0.33% is a five-figure annual liability."

The reason this bug survived review is that the per-customer gap looks negligible next to the booking amount. Compensation shortfalls only become visible when you multiply by volume, so that multiplication belongs in the design review, not the incident review.

| Symbol | What it is |
|--------|------------|
| forward amount | What the forward step charged: `$450` booking + `$1.50` fee |
| compensated amount | What `RefundCard` actually returned: `$450` |
| shortfall per event | `forward - compensated` = the non-refundable `$1.50` |
| cancellation rate | How often the compensation fires: `~3,000/month` |
| exposure | `shortfall x rate` — the number that decides whether this is a bug or a policy |

**Walk one example.** The stated booking, fee, and cancellation rate, carried out to a year:

```
  charged to customer  = $450.00 booking + $1.50 fee = $451.50
  refunded on compensate = $450.00
  shortfall per customer = $451.50 - $450.00 = $1.50

  shortfall as a share of the booking:
      1.50 / 450.00 = 0.333%     <- looks like noise per customer

  scaled by the compensation rate:
      monthly  : $1.50 x  3,000            = $4,500
      annually : $4,500 x 12               = $54,000
      customers affected annually: 3,000 x 12 = 36,000
```

Thirty-six thousand customers each told "Refunded" while being out $1.50 is what turned an accounting detail into a regulatory complaint. The generalizable check: for every compensation, compute `shortfall x expected firing rate` before shipping it.

**Contention pitfalls (§4.7)**

These four are the recurring ways a contended resource goes wrong, and every one of them
passes code review:

- **Check-then-act.** `SELECT available`, decide in application code, then `UPDATE ... SET available = 0`. Two requests both read 1, both decide yes, and you have oversold. The fix is to make the check part of the write: `UPDATE ... WHERE available >= 1`, and treat "0 rows updated" as the rejection. Anything decided in application memory can be decided twice.
- **A lock held across a network call.** Acquire the lock, call a payment provider that takes 400 ms (or times out at 30 s), then release. The lock's hold time is now the p99 of somebody else's service, and throughput on that key collapses to `1 / hold_time`. Do the remote call outside the lock and reconcile with an idempotency key.
- **A TTL shorter than the work.** A 10-second lock lease on an operation that occasionally takes 15 seconds means the lease expires mid-work, a second holder starts, and both write. This is invisible until it is a data-corruption incident, and no amount of lock-service reliability prevents it — only a fencing token enforced at the storage layer does.
- **Retry storms amplifying contention.** Optimistic concurrency under heavy collision generates *more* traffic per failure, so load rises exactly when the system is struggling. Cap attempts, back off with full jitter, and switch to a pessimistic lock or a queue-per-key when the measured collision rate goes past roughly 10%.

---

## 11. Technologies & Tools

| Category | Tools | Notes |
|----------|-------|-------|
| 2PC / XA transaction managers | Atomikos, Bitronix, Narayana (JTA) | Coordinate commits across multiple `XAResource`-compliant drivers (e.g., two JDBC datasources) |
| Saga orchestration engines | Temporal, Camunda, AWS Step Functions, Conductor OSS | Durable workflow execution — survive process crashes, replay from event history. Note Conductor was built at Netflix but Netflix archived its repo in Dec 2023; the live project is Conductor OSS, maintained primarily by Orkes |
| CDC / Outbox relays | Debezium, AWS DMS | Tail the database WAL/binlog; near-zero added write latency vs. polling |
| Message brokers with transactional semantics | Kafka (transactional producer / EOS), RabbitMQ (publisher confirms) | Kafka EOS combines with the outbox pattern for end-to-end exactly-once *processing* |
| Idempotency key stores | Redis (`SET key val NX EX ttl`), DynamoDB (with TTL attribute) | Sub-millisecond claim-and-check; TTL handles automatic key expiry |
| Distributed SQL with built-in 2PC | Google Spanner, CockroachDB, YugabyteDB | 2PC + a global clock (TrueTime / hybrid logical clocks) used internally — application code doesn't implement 2PC itself |
| Local transaction frameworks | Spring `@Transactional` (see [Spring Transactions](../../spring/spring_transactions/spring_transactions.md)) | The "local transaction" half of every pattern in this module |
| Distributed locks / leases (§4.7) | etcd (lease + `mod_revision` as the fencing token), ZooKeeper (znode version), Postgres advisory locks, Redlock | Redlock's safety is disputed for correctness-critical use — Kleppmann's critique is that it assumes bounded clock drift and bounded pauses. Use it for efficiency (avoiding duplicate work), not for correctness, unless a fencing token is enforced downstream |
| Atomic conditional writes (§4.7) | DynamoDB `ConditionExpression`, S3 `If-None-Match` / `If-Match`, Postgres `UPDATE ... WHERE`, Valkey / Redis | The cheapest contention primitive: no lock, no coordination, enforcement inside the store that owns the data |
| Admission control / waiting rooms (§4.7) | Queue-It, Cloudflare Waiting Room, AWS WAF rate-based rules plus a token-issuing edge worker | Converts an unbounded onsale stampede into a known arrival rate, which is what makes the inventory tier sizable at all |

---

## 12. Interview Questions with Answers

**Q: Why does Two-Phase Commit "block," and why is that a problem in practice?**
**Short:** 2PC blocks because a participant that voted YES must hold locks until the coordinator's decision arrives.

A: After a participant votes YES in the prepare phase, it must hold all acquired locks until the coordinator's commit/abort decision arrives. It cannot unilaterally decide either way, because the coordinator might have received a NO from another participant. If the coordinator crashes after collecting votes but before broadcasting the decision, every participant is stuck holding locks (and database connections) indefinitely until the coordinator recovers. In production this can exhaust connection pools and cause an outage far larger than the original transaction (see §10, War Story 1).

**Q: What is the "dual write" problem, and how does the Outbox pattern solve it?**
**Short:** The dual-write problem is unatomic DB-write-plus-message-send; the Outbox pattern makes it one local transaction.

A: The dual write problem is a service updating its database AND publishing a message as two separate operations that cannot be made atomic. There is no way to make "commit the DB transaction" and "send the message" atomic across two different systems, so a crash between them leaves one done and the other not. The Outbox pattern solves this by writing the message as a row in an `outbox` table within the *same local database transaction* as the business write — now there's only one atomic operation (a single-database transaction), and a separate relay process (often Debezium reading the WAL) asynchronously publishes outbox rows to the message broker.

**Q: What's the difference between Saga orchestration and choreography, and what are the tradeoffs?**
**Short:** Saga orchestration centralizes control and is traceable; choreography decouples services but hides the overall flow.

A: In orchestration, a central coordinator explicitly invokes each step and, on failure, invokes compensations in reverse order. That is easy to understand and trace, but the orchestrator is a new component that must itself be highly available and is a central point of business-logic coupling. In choreography, each service publishes an event when it completes its step, and other services react to events they care about — fully decoupled, but the overall flow is implicit (spread across N services' event handlers), making it hard to answer "what state is order #123 in right now?" without aggregating events from everywhere.

**Q: Why is idempotency described as "the foundation" for distributed transactions rather than just a nice-to-have?**
**Short:** Idempotency is foundational because every retry-based resilience pattern relies on retries not duplicating side effects.

A: Every pattern that provides resilience — Saga step retries, Outbox at-least-once delivery, client request retries on timeout — works by re-attempting an operation that *might* have already succeeded. If that operation isn't idempotent, "retry for resilience" becomes "duplicate side effects" (double charges, duplicate emails, oversold inventory). Idempotency keys turn "at-least-once delivery" into "at-most-once effect," which is what callers actually want and what 2PC tries (at much higher cost) to guarantee structurally.

**Q: When would you actually choose 2PC in a modern system, given its downsides?**
**Short:** 2PC still fits when all participants share one trust domain and datacenter and strong consistency is mandatory.

A: Choose 2PC only when all participants sit in one trust domain and one datacenter, are few and fixed in number, and strong consistency is a hard requirement. The canonical case is a distributed SQL database's internal cross-shard commit (Spanner, CockroachDB), where sub-millisecond latency keeps the lock-hold window small. Those engines also make the coordinator and each participant a Paxos or Raft group, so a node crash fails over instead of leaving participants in doubt. You would essentially never hand-roll 2PC across independently-deployed microservices over a WAN; you'd use it (if at all) as an internal mechanism inside a single data platform with a global clock.

**Q: How does TCC differ from a plain Saga, and when would you prefer it?**
**Short:** TCC reserves a resource in a Try phase instead of finalizing it, avoiding the visibility gap a plain Saga leaves.

A: A Saga's compensations run *after* a later step has already failed — there's a window where step 1's effect (e.g., inventory decremented) is fully visible to other transactions before it's compensated. TCC's "Try" phase creates a *reservation* (with a TTL) rather than a final effect — inventory is marked "reserved," not "sold," so other transactions see accurate availability immediately. TCC is preferred whenever the resource being manipulated has a meaningful "held but not finalized" state — inventory holds, payment authorizations, seat/room reservations.

**Q: A saga's compensation for "ChargeCard $50" is "RefundCard $50" — what's wrong with this, potentially?**
**Short:** A saga's RefundCard compensation can be wrong if the processor keeps its fee, since a refund is not a true inverse.

A: If the processor keeps its fee on refund, refunding the full $50 makes the business eat that fee, while refunding only the net leaves the customer with an unexplained discrepancy. This is the normal case, not an exotic one: Stripe, for example, does not return the original processing fee when a charge is refunded, and card-scheme fees are typically percentage-plus-fixed (Stripe's standard US online rate is 2.9% + $0.30), so the retained amount scales with the charge rather than being a flat $1.50. Compensations are not automatic inverses — they are separate operations that must be explicitly designed, including how partial costs (fees, restocking charges, non-refundable deposits) are handled and communicated. See §10, War Story 4.

**Q: How do you handle a saga step that fails permanently (not transiently) partway through?**
**Short:** A permanently failed saga step triggers compensations for all prior steps in reverse, with manual intervention as fallback.

A: First, distinguish transient failures (retry the step itself with backoff) from permanent failures (the step cannot succeed no matter how many times it's retried — e.g., "card declined"). For a permanent failure, the orchestrator runs compensations for all *previously completed* steps, in reverse order. If a *compensation itself* fails permanently, the saga enters a "needs manual intervention" state — this is why production saga systems (Temporal, Camunda) expose a dashboard of stuck workflows and page an on-call engineer; there is no fully-automatic recovery from "the compensation also failed."

**Q: What is the race condition with idempotency keys, and how do you fix it?**
**Short:** Idempotency keys race unless the key is atomically claimed first, e.g. via an INSERT ... ON CONFLICT DO NOTHING.

A: If two requests with the same *new* idempotency key arrive concurrently, both can check "does this key exist?", both see "no," and both proceed to execute the operation — defeating the purpose. The fix is to atomically *claim* the key before doing any work: `INSERT ... ON CONFLICT (key) DO NOTHING RETURNING key` (or `SET key val NX` in Redis). Only the request that successfully inserts/sets the key proceeds; the other sees 0 rows affected and either waits for the in-progress result or returns the already-completed result.

**Q: Why does the Outbox pattern require idempotent consumers, even though it "solves" the dual-write problem?**
**Short:** The Outbox pattern gives at-least-once delivery, not exactly-once, so consumers still must deduplicate events.

A: The outbox relay provides *at-least-once* delivery, not *exactly-once* — if the relay crashes after publishing to Kafka but before marking the outbox row as published, it will republish that row on restart. The Outbox pattern guarantees the event is *never lost*; it does not (and cannot, without distributed transactions of its own) guarantee it's delivered exactly once. Consumers must therefore deduplicate (e.g., by tracking processed event IDs), which is itself an application of the idempotency-key pattern.

**Q: How would you design reconciliation for a saga-based system to catch the "stuck in inconsistent state" cases?**
**Short:** Saga reconciliation runs a periodic job that finds stuck in-progress records and resumes or compensates them.

A: Run a periodic batch job that queries for records whose state implies an in-progress saga that's older than the maximum expected duration (e.g., "orders in `PAYMENT_PENDING` for > 1 hour"). For each, check the actual state of all participants (did the payment actually go through? is inventory actually reserved?) and either resume the saga from the correct step or trigger compensations. This job is the safety net for the eventual-consistency window — without it, "eventual" consistency for edge cases becomes "never."

**Q: Can you achieve "exactly-once" processing in a distributed system at all?**
**Short:** True exactly-once processing is impossible without global coordination; systems instead combine retries with idempotency.

A: Not in the sense of "the operation runs exactly one time, period" — that's provably impossible to guarantee without global coordination (which is 2PC, with its costs). What's achievable, and what production systems actually mean by "exactly-once," is **"at-least-once delivery + idempotent processing" = exactly-once *effect***. Kafka's "exactly-once semantics" (EOS) is itself this combination internally (idempotent producers + transactional offset commits), not a violation of the impossibility result.

**Q: What does Three-Phase Commit fix that Two-Phase Commit doesn't, and why is it rarely used in production despite that?**
**Short:** Three-Phase Commit removes 2PC's indefinite blocking but breaks under network partitions, so production avoids it.

A: 3PC adds a pre-commit phase so participants can independently commit if the coordinator crashes after that phase. Pre-commit means every participant has already voted yes, which removes 2PC's indefinite-blocking failure mode under a coordinator crash. The catch, per Section 4.2, is that this guarantee only holds "under non-partitioned failures": if the network partitions a participant away from the rest of the cluster after pre-commit, that isolated participant can independently commit while the majority aborts (or vice versa), producing a genuine inconsistency rather than just a delay. Combined with the extra network round trip on every transaction, this means 3PC trades a real latency cost for a guarantee that silently breaks under exactly the failure mode — network partitions — that distributed systems most need to tolerate; production systems facing this problem jump straight to Saga or TCC instead.

**Q: Why is no atomic commit protocol both strongly consistent and non-blocking?**
**Short:** A participant cannot tell a crashed coordinator from a slow one or a partitioned one, so to stay consistent it must wait, which is blocking.

A: That combination is provably impossible to achieve alongside tolerance of arbitrary failures. Section 3's Core Principle 2 ties this to the atomic-commitment impossibility result (Skeen and Stonebraker, 1983: no atomic commit protocol is non-blocking under network partitions), which sits alongside FLP and the same forces behind CAP. The Section 8 quadrant chart shows this empirically: 2PC sits at strong-but-blocking, Saga and Outbox sit at non-blocking-but-eventual, and nothing occupies the "strong and non-blocking" quadrant, because achieving it would require participants to know the global outcome before the coordinator finishes collecting votes — exactly what an arbitrary node or network failure can prevent. TCC and 3PC sit in between not because they've cheated the impossibility result, but because they narrow the blocking window (a bounded TTL instead of an indefinite lock) rather than eliminating it. Treat any vendor or design that claims "strong consistency with zero blocking, tolerant of any failure" as suspect — it has almost certainly narrowed the failure model rather than solved the general problem.

**Q: Why does DynamoDB cap `TransactWriteItems` at 100 items, 4MB, and a single AWS region?**
**Short:** DynamoDB caps transactions at 100 items and one region to keep its 2PC-like coordination window predictably small.

A: 2PC-style blocking cost grows with both the number of participants and the network distance between them, and AWS bounds both to keep that window predictable. Section 7 frames DynamoDB's transaction API as "a 2PC-like protocol" for exactly this reason: more items means more partitions that must all agree before any can proceed, and a cross-region transaction would add tens to hundreds of milliseconds of coordination latency per operation, multiplying the blocking window. These limits are a direct, productized expression of Section 9's "avoid 2PC across a WAN or multiple regions" guidance — AWS chose to enforce the boundary at the API level rather than let a customer discover it as a production incident. When a workload needs more than 100 items or spans regions, treat that as a signal to redesign around Saga or the Outbox pattern rather than looking for a way around the limit.

**Q: In the PaySwift redesign, why does the external payment network call happen completely outside any database transaction?**
**Short:** PaySwift's external payment call runs outside the database transaction since a WAN round-trip cannot hold local locks.

A: A third-party network call can take 200-400ms and fail for reasons unrelated to PaySwift's own databases, so wrapping it inside a transaction would hold wallet or ledger locks for that entire round trip. Key Design Decision #3 isolates it as its own retryable step specifically so it can be retried with exponential backoff on transient failure without blocking anything else — made safe to retry via the payment processor's own idempotency-key support (the same mechanism Stripe uses, per Section 7), not by any database mechanism. This is also why 2PC never could have covered this call in the original architecture: you cannot ask an external payment network to participate in your prepare/commit protocol and hold a lock on your behalf, so the original design's "call the external network after the 2PC commits" gap was structural, not a bug — 2PC was the wrong shape for a step involving a party outside your trust domain. Any step that crosses an organizational boundary belongs outside the local transaction, coordinated instead through an idempotent, retryable call plus a saga step that reacts to its outcome.

**Q: Under heavy contention, would you use optimistic or pessimistic concurrency control?**
**Short:** Pessimistic under heavy contention, because optimistic control turns every collision into extra load exactly when the system is already struggling.

A: Pessimistic, and the reason is that the two degrade in opposite directions. Optimistic control reads a version, does the work, and writes only if the version is unchanged — so when collisions are rare it costs nothing at all, which is why it is right for a user editing their own profile. But every collision means the work was wasted and must be retried, so at high contention the failure mode is a retry storm: N writers all lose, all retry, and generate more load than the original attempt. Pessimistic control takes the lock first, so the losers wait quietly instead of amplifying; the cost is a lock held on every operation whether or not anyone else wanted it, plus timeout and deadlock handling. The practical threshold is around a 10% collision rate — below it optimistic wins, above it pessimistic. The better answer in an interview, though, is to reject the premise: the highest-contention cases usually have a third option, either collapsing the check and the write into one atomic conditional statement so no lock exists, or partitioning the resource so the writers stop colliding at all (§4.7).

**Q: 50,000 people hit "buy" on 200 concert seats at the same instant — how do you prevent overselling?**
**Short:** Make the inventory decrement an atomic conditional write, hold seats with a TTL, and put a waiting room in front so arrivals are rate-limited.

A: Three layers, and the first one is the correctness fix while the other two make it survivable. **Correctness:** never read inventory, decide in application code, then write — that check-then-act race is exactly how systems oversell. Make the decrement conditional and atomic, `UPDATE seats SET state = 'held' WHERE seat_id = ? AND state = 'available'`, and treat zero affected rows as "someone beat you". The database decides, not the application. **Reservation:** a buyer needs minutes to enter payment details, so the seat moves to a `held` state with a TTL rather than being sold instantly — TCC's Try/Confirm/Cancel (§4.4), with a sweeper releasing expired holds. This is why every ticketing site shows a countdown. **Admission:** 50,000 simultaneous arrivals against 200 seats means 99.6% of the traffic exists only to be told no, so put a virtual waiting room at the edge that issues queue tokens and admits at the rate the inventory tier can actually serve. That converts an unbounded stampede into a known arrival rate — the only variable that makes the rest sizable. Two supporting details worth volunteering: partition by seat id so contention spreads across rows rather than one, and give the whole onsale its own isolated capacity so it cannot take down the rest of the site.

**Q: A seat hold expires after 10 minutes if the buyer never pays. Which commit protocol is that, and what does the expiry replace?**
**Short:** A seat hold with a TTL is TCC: the hold is the Try, payment is the Confirm, and expiry is a Cancel the participant runs alone, with no coordinator.

A: It is TCC (§4.4) on one participant. The hold is the Try: the seat moves from `available` to `held` and nobody else can take it. Payment is the Confirm: the seat moves to `sold`. The 10-minute expiry is the Cancel, and it replaces the coordinator's abort message. In 2PC a prepared participant must wait for the coordinator, and if the coordinator crashes the row lock is held until it returns. A hold with a TTL cannot block like that: when the timer runs out, the inventory service releases the seat by itself, and a sweeper job removes the expired holds. This is why a business-level reservation can carry a TTL and a database lock cannot.

The cost is a race between Confirm and expiry. The buyer pays at 9 minutes 59 seconds, the payment takes two seconds, and the hold has expired when the Confirm arrives. So the Confirm must be a conditional write, `UPDATE seats SET state = 'sold' WHERE seat_id = ? AND hold_id = ? AND state = 'held' AND expires_at > now()`. Zero affected rows means the hold is gone, and the saga must void the card authorization. It must not sell a seat that someone else may now hold.
---

## 13. Best Practices

**1. Default to local transactions + Outbox; reach for Saga only when a workflow genuinely spans services.** Many "distributed transaction" problems are actually a single service's local transaction plus an asynchronous notification — solve those with Outbox, not with a saga framework.

**2. Make every operation idempotent before making it distributed.** If a service's `chargeCard` endpoint isn't safely retryable on its own, no amount of saga/outbox/2PC machinery on top of it will be safe either.

**3. Give every saga step a bounded compensating action — and design the compensation, don't assume it.** Review each compensation as if it were a new feature: what does "Cancel" actually do, what does it cost, and what does the user see?

**4. Build the reconciliation job before you need it.** Every eventually-consistent system needs a background process that finds and resolves "stuck" or "inconsistent" records — treat this as a first-class deliverable, not an afterthought.

**5. Use TTL-bounded reservations (TCC) instead of indefinite locks (2PC) wherever the "resource" is business-level (inventory, seats, funds), not a database row.**

**6. Instrument the inconsistency window.** Emit metrics for "time between step N committing and step N+1 committing" in a saga, and alert if it exceeds expected bounds — this is your only visibility into the "eventual" part of eventual consistency.

**7. Treat the idempotency key store as critical infrastructure.** A Redis outage that causes idempotency checks to fail-open (allow duplicates) can cause the exact double-charge incident the keys exist to prevent — decide explicitly whether to fail-open or fail-closed (reject the request) and document it.

**Cross-references:** [Microservices](../microservices/microservices.md) (§4.4 Data Management, §6.2 Saga summary — where this module's patterns are applied across service boundaries), [Event Sourcing & CQRS](../event_sourcing_cqrs/event_sourcing_cqrs.md) (full Saga choreography/orchestration deep-dive with code), [Distributed Transactions and Consistency](../../backend/distributed_transactions_and_consistency/distributed_transactions_and_consistency.md) (production implementation: XA drivers, Kafka transactional producers, Spring `@Transactional` boundaries), [Distributed Transactions](../../database/distributed_transactions/distributed_transactions.md) (database-internals view: how Spanner/CockroachDB implement 2PC with a global clock), [Spring Transactions](../../spring/spring_transactions/spring_transactions.md) (local transaction propagation that underlies every saga step), [Messaging Patterns](../../backend/messaging_patterns/messaging_patterns.md) (outbox, inbox, DLQ, schema evolution in depth). Related HLD pages: [Long-Running Tasks and Workflows](../long_running_tasks_and_workflows/long_running_tasks_and_workflows.md) (multi-step processes: orchestration vs. choreography), [Search Systems](../search_systems/search_systems.md) (keeping a search index in step without dual writes), [Time, Clocks and Ordering](../time_clocks_and_ordering/time_clocks_and_ordering.md) (commit timestamps and ordering across rows), [Design a Local Delivery Service](../case_studies/design_local_delivery_service.md) (why to avoid cross-shard carts), [Design an Online Judge](../case_studies/design_online_judge.md) (persist-then-enqueue vs. outbox for submissions).

---

## 14. Case Study: Cross-Service Funds Transfer — From 2PC to Saga + Outbox + Idempotency Keys

### Problem Statement

**PaySwift** (fictional, composite of common fintech architectures) lets users transfer funds between their **Wallet** (held in `wallet-service`'s Postgres) and an external bank account via a **Payments Processor** integration (`payments-service`). The original implementation used a JTA-coordinated 2PC transaction across `wallet-service`'s database and `payments-service`'s database, both Postgres, in the same AWS region.

Scale:
- 2M transfers/day (~23 transfers/sec average, ~150/sec peak during evening hours)
- Each transfer: debit wallet balance, create a ledger entry, call the external payment network, record the payment network's reference ID
- p99 latency target: 800ms end-to-end (the external payment network call itself is 200-400ms)
- Availability target: 99.95% (~4.4 hours downtime/year budget)
- Regulatory requirement: every wallet debit must have a corresponding ledger entry — no "phantom debits"

```
average_rate = daily_volume / 86,400

  peak_factor  = peak_rate / average_rate
  error_budget = (1 - target) x 8,760 hours
```

**Put simply.** "Two divisions turn this bullet list into a design brief: daily volume over seconds-in-a-day gives the sustained rate, and the availability target over a year gives the entire error budget."

Every number below is derived from something already stated. Doing the derivation up front is what makes "150/sec peak" and "99.95%" comparable to each other instead of two unrelated targets.

| Symbol | What it is |
|--------|------------|
| daily volume | `2,000,000` transfers/day, the stated business number |
| `86,400` | Seconds in a day — `60 x 60 x 24`, the constant that converts daily to per-second |
| average rate | `daily volume / 86,400` — the sustained load |
| peak factor | `peak rate / average rate` — how much headroom the fleet must carry |
| availability target | `99.95%`, i.e. `0.05%` of the year may be downtime |
| error budget | `(1 - target) x 8,760 hours` — total allowed downtime per year |

**Walk one example.** Both derivations, end to end:

```
  average rate = 2,000,000 / 86,400 = 23.15 transfers/sec   (matches the "~23/sec")

  peak factor  = 150 / 23.15 = 6.5x       <- evening peak is 6.5x the daily mean

  error budget:
      unavailable fraction = 1 - 0.9995 = 0.0005
      hours per year       = 365 x 24   = 8,760
      budget               = 0.0005 x 8,760 = 4.38 hours/year   (the "~4.4 hours")

  what one 2PC incident costs against that budget:
      45-minute incident = 0.75 h
      0.75 / 4.38 = 17.1% of the ENTIRE YEAR's budget, in one event
```

That last line is the argument for the migration in one number: roughly six such coordinator crashes would consume the whole annual availability budget, and War Story 1 shows they are a routine consequence of the architecture rather than a rare event.

### Original Architecture (2PC) and Its Failure

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    wallet["wallet-service<br/>wallet_balances<br/>PREPARE: lock row,<br/>debit, write redo log"] -->|"2PC (XA/JTA)<br/>coordinator: Atomikos"| payments["payments-service<br/>payment_ledger<br/>PREPARE: lock row,<br/>insert ledger entry,<br/>write redo log"]
    payments -->|"after COMMIT"| ext(["External Payment Network<br/>(NOT part of the 2PC -<br/>can't 2PC a 3rd party)"])

    class wallet,payments frozen
    class ext frozen
```

The external payment network call happens **after** the 2PC commits — meaning the design already had a gap (what if the wallet is debited, the ledger entry created, but the external call fails?) that was "handled" with a manual reconciliation spreadsheet. On top of that gap, the 2PC itself caused the incident in §10 War Story 1 of this module: an Atomikos coordinator crash left both databases' rows locked for 45 minutes, during which `wallet-service`'s connection pool (size 50) was exhausted and **all wallet reads** (balance checks) failed across the platform — not just transfers.

### Target Architecture (Saga + Outbox + Idempotency)

```mermaid
flowchart TD
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    client(["Client<br/>POST /transfers<br/>Idempotency-Key, amount, destAccount"])

    subgraph walletSvc1["wallet-service"]
        direction TB
        w1["1. claim idempotency key"] --> w2["2. debit wallet balance"] --> w3["3. INSERT outbox row<br/>'FundsDebited'"]
    end

    client --> walletSvc1
    walletSvc1 -.->|"Debezium CDC<br/>tails outbox"| kafka
    kafka@{ icon: "logos:kafka", form: "square", label: "Kafka topic<br/>wallet.funds-debited", pos: "b", h: 44 }

    subgraph paymentsSvc["payments-service (Saga step 2 - choreography)"]
        direction TB
        p1["on FundsDebited:<br/>INSERT ledger entry<br/>(status = PENDING)"] --> p2["INSERT outbox row<br/>'LedgerCreated'"]
        p2 --> p3{"call External Payment Network<br/>(idempotency key = transfer_id)"}
        p3 -->|"success"| p4["ledger.status = COMPLETED"]
        p3 -->|"permanent failure"| p5["publish 'TransferFailed'"]
    end

    kafka --> paymentsSvc

    subgraph walletSvc2["wallet-service (compensation)"]
        direction TB
        w4["on TransferFailed:<br/>CREDIT wallet balance back<br/>(true inverse, no fees here)"]
    end

    p5 -.->|"TransferFailed"| w4

    class client io
    class w1,w2,w3 train
    class p1,p2 train
    class p3 mathOp
    class p4 train
    class p5,w4 lossN
```

The wallet debit commits locally in single-digit milliseconds; Kafka carries the event to payments-service, which drives the external call and, on permanent failure, triggers a compensating credit back on the wallet — a true inverse here because PaySwift's internal debit carries no fee.

### Key Design Decisions

1. **Wallet debit happens first, locally, with the outbox** — `wallet-service` never waits on `payments-service` or the external network inside its transaction. Its local transaction (debit + outbox insert) commits in single-digit milliseconds.

2. **Idempotency key on the client request becomes the saga's `transfer_id`** — the same ID is threaded through every step (`outbox` payload, `payment_ledger` row, and the external network's idempotency header). Any retry at any layer — client retry, Kafka redelivery, payments-service crash-and-restart — converges on the same `transfer_id` and is deduplicated at each hop.

3. **The external payment network call is isolated in its own retryable step**, *outside* any database transaction. It's the one step that can take 200-400ms and can fail for reasons unrelated to PaySwift's databases (network timeout, processor downtime). Because it's idempotent (via the processor's own idempotency-key support, same as Stripe in §7), it can be retried with exponential backoff without risk.

4. **Compensation (`FundsCredited`) is a true inverse here** — unlike the payment-fee example in §10 War Story 4, PaySwift's internal wallet debit has no associated fee, so crediting the exact debited amount back is correct. This was explicitly verified during design review (per Best Practice #3) — the team documented *why* this compensation is safe, rather than assuming it.

5. **Ledger entries have a `PENDING` -> `COMPLETED` / `FAILED` state machine**, satisfying the regulatory "no phantom debits" requirement: a `PENDING` ledger entry *is* the audit record that a debit occurred and is being processed — there's never a window where the debit exists with zero record of it.

6. **A reconciliation job runs every 15 minutes**, querying for `payment_ledger` rows that have been `PENDING` for > 20 minutes — the external network's documented 12-minute worst-case timeout plus buffer, a threshold arrived at the hard way in Pitfall #3 below — and either re-driving the external call (if not yet attempted due to a crash) or triggering the `TransferFailed` compensation (if the external call's idempotency key shows it never succeeded).

### Implementation — Idempotency Key Claim + Debit (wallet-service)

```java
@Transactional
public TransferResult initiateTransfer(String idempotencyKey, TransferRequest req) {
    // Step 1: atomically claim the key (see §6.5)
    int claimed = jdbc.update("""
        INSERT INTO idempotency_keys (key, status, created_at)
        VALUES (?, 'IN_PROGRESS', now())
        ON CONFLICT (key) DO NOTHING
        """, idempotencyKey);

    if (claimed == 0) {
        return idempotencyKeyRepo.findCompletedResult(idempotencyKey)
            .orElseThrow(() -> new ConflictException("Transfer already in progress"));
    }

    // Step 2: debit wallet balance — fails fast if insufficient funds
    int rows = jdbc.update("""
        UPDATE wallet_balances SET balance = balance - ?
        WHERE wallet_id = ? AND balance >= ?
        """, req.amount(), req.walletId(), req.amount());
    if (rows == 0) throw new InsufficientFundsException();

    // Step 3: outbox event, SAME transaction as the debit
    jdbc.update("""
        INSERT INTO outbox (aggregate_type, aggregate_id, event_type, payload)
        VALUES ('Wallet', ?, 'FundsDebited', ?)
        """, req.walletId(), toJson(new FundsDebitedEvent(
            idempotencyKey, req.walletId(), req.destAccount(), req.amount())));

    jdbc.update("""
        UPDATE idempotency_keys SET status = 'COMPLETED',
          result = ? WHERE key = ?
        """, toJson(TransferResult.accepted(idempotencyKey)), idempotencyKey);

    return TransferResult.accepted(idempotencyKey);
}
```

### Tradeoffs

| Approach | Lock duration on wallet row | Cross-org reach | Phantom-debit risk | Operational complexity |
|----------|------------------------------|------------------|---------------------|-------------------------|
| 2PC (original) | Until coordinator decides (unbounded on crash) | No (can't 2PC the external network) | Yes — gap after 2PC commit, before external call | High (XA drivers, manual recovery) |
| Saga + Outbox + Idempotency (target) | Single local UPDATE (~1-2ms) | Yes | No — `PENDING` ledger entry is the audit record | Medium (Debezium, reconciliation job, Kafka) |

### Metrics & Results (post-migration)

- p50 transfer initiation latency (client-perceived, wallet debit + 202 Accepted): 8ms (down from 340ms under 2PC, which waited for the full 2PC round trip)
- p99 end-to-end completion (debit -> external network confirmation): 650ms (within the 800ms target)
- Outbox-to-Kafka relay lag (Debezium): p99 180ms
- Wallet-service connection pool utilization during a simulated payments-service outage: stayed under 15% (vs. 100% / exhausted under the old 2PC design, per War Story 1)
- Reconciliation job: handles ~40 stuck transfers/day (0.002% of volume), all auto-resolved within one 15-minute cycle
- Zero phantom debits across 18 months post-migration (audited quarterly)

**The idea behind it.** "0.002% is not a quality score — it is the sizing input that tells you the reconciliation job can be a single small worker rather than a pipeline."

A reconciliation job is the safety net that turns "eventual" into "bounded." Its cost is set entirely by how many rows it has to repair per cycle, which is why the stuck-transfer rate is worth converting into an absolute per-cycle number.

| Symbol | What it is |
|--------|------------|
| stuck transfers | Rows still `PENDING` past the threshold: `~40/day` |
| daily volume | `2,000,000` transfers/day, from the Problem Statement |
| stuck rate | `stuck / volume`, expressed as a percentage |
| cycle interval | How often the job runs: every `15 minutes` |
| per-cycle load | `stuck per day / cycles per day` — the job's actual working-set size |

**Walk one example.** Turning the rate into a per-cycle workload:

```
  stuck rate = 40 / 2,000,000 = 0.00002 = 0.002%   (matches the stated figure)

  cycles per day = (24 x 60) / 15 = 96 cycles

  rows to repair per cycle = 40 / 96 = 0.42 rows

  annual repair volume = 40 x 365 = 14,600 transfers
```

Under half a row per cycle means the job is effectively idle and can afford an expensive per-row check — re-querying the external network's idempotency key before deciding to compensate. Had the rate been 100x worse (4,000/day, ~42 rows per cycle), that per-row external call would itself become a load source and the job would need batching. The rate does not just report health; it picks the implementation.

### Common Pitfalls / Lessons Learned

1. **Initial design forgot the external network call needed its OWN idempotency key, separate from the saga's `transfer_id` format.** The payment processor required keys matching a specific format (`^[a-zA-Z0-9]{1,32}$`); the team's 36-character hyphenated UUIDs caused silent validation failures on first deploy, treated as permanent failures and triggering unnecessary compensations for ~200 legitimate transfers before being caught in canary.

2. **Debezium's initial snapshot phase replayed the entire `outbox` table's history** on first deployment, causing payments-service to receive ~3 months of historical `FundsDebited` events. Because consumers were already idempotent (by design, per Best Practice #2), this was a non-event operationally — but it did spike Kafka consumer lag alerts for ~20 minutes, which the on-call team initially mistook for an incident. **Lesson: idempotent consumers turn potential incidents into noisy-but-harmless events — but document the expected noise so on-call doesn't page unnecessarily.**

3. **The reconciliation job's 10-minute "stuck" threshold was initially too aggressive** relative to the external payment network's documented (but rarely hit) 12-minute worst-case timeout — a transfer still legitimately in flight looked abandoned, so the job occasionally fired compensations for transfers that were about to succeed. Widened the threshold to 20 minutes (worst-case timeout + buffer) while leaving the 15-minute scan interval alone, eliminating false-positive compensations entirely. **Lesson: a reconciliation job's staleness threshold must exceed the slowest legitimate path it is watching, or the safety net becomes the failure source.**

<!-- clip the-credit-beats-the-bank-payment -->

